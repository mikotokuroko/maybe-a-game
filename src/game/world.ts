import raw from '../../art/maps/world.json' with { type: 'json' }
import { matches, ready, type Story } from '../shared/story'

export type Zone = keyof typeof raw
export type XY = [number, number]
export interface Clearing {
  name: string
  walk: number[][]
  water: number[][]
  spawn: XY
  exits: Partial<Record<Zone, XY>>
  spots: Record<string, XY>
}
export const map = raw as unknown as Record<Zone, Clearing>
export const zones = Object.keys(map) as Zone[]
export function contains(px: number, py: number, p: number[]) {
  let hit = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (
      p[i + 1] > py !== p[j + 1] > py &&
      px < ((p[j] - p[i]) * (py - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]
    )
      hit = !hit
  return hit
}
export function walkable(zone: Zone, x: number, y: number, s: Story) {
  const open = zone !== 'lily' || s.crossing || s.route === 'orchard'
  return map[zone].walk.some((p, i) => (open || i === 0) && contains(x, y, p))
}
// Doorways on bends need a little more room than the straight line to the
// centre provides. Keep them on their own bank and outside the exit prompt.
const landings: Partial<Record<Zone, Partial<Record<Zone, XY>>>> = {
  lily: { grove: [218, 724], meadow: [1246, 240] },
  rapids: { meadow: [567, 791], spring: [340, 288] },
  falls: { spring: [748, 270] },
}

export function entrance(zone: Zone, from: Zone, s: Story): XY {
  const landing = landings[zone]?.[from]
  if (landing) return [...landing]
  const door = map[zone].exits[from]
  let pos: XY = [...map[zone].spawn]
  if (door) {
    const [x, y] = door,
      dx = pos[0] - x,
      dy = pos[1] - y,
      len = Math.hypot(dx, dy) || 1
    for (let i = 125; i >= 0; i -= 10) {
      const p: XY = [x + (dx * i) / len, y + (dy * i) / len]
      if (walkable(zone, ...p, s)) {
        pos = p
        break
      }
    }
  }
  return pos
}

export function present(zone: Zone, s: Story) {
  switch (zone) {
    case 'arrival':
      return true
    case 'grove':
    case 'hollow':
      return s.seen.has('note')
    case 'orchard':
    case 'lily':
      return !!s.route
    case 'village':
      return s.letter === 'leave'
    case 'meadow':
      return matches(s, ready)
    case 'rapids':
      return s.seen.has('home')
    case 'falls':
      return s.guardian === 'skip'
    case 'spring':
      return !!s.guardian
  }
}
export const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1])
// Split a segment at every polygon boundary and check the interior of each
// interval. Sampling at a fixed distance missed small concave river corners.
export function traversable(zone: Zone, a: XY, b: XY, s: Story) {
  if (!walkable(zone, ...a, s) || !walkable(zone, ...b, s)) return false
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    ts = [0, 1]
  for (const poly of map[zone].walk) {
    for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
      const ox = poly[j] - a[0],
        oy = poly[j + 1] - a[1]
      const ex = poly[i] - poly[j],
        ey = poly[i + 1] - poly[j + 1]
      const d = dx * ey - dy * ex
      if (!d) continue
      const t = (ox * ey - oy * ex) / d,
        u = (ox * dy - oy * dx) / d
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t)
    }
  }
  ts.sort((p, q) => p - q)
  for (let i = 1; i < ts.length; i++) {
    const t = (ts[i - 1] + ts[i]) / 2
    if (!walkable(zone, a[0] + dx * t, a[1] + dy * t, s)) return false
  }
  return true
}
export function path(zone: Zone, from: XY, to: XY, s: Story): XY[] {
  // Breadth-first grid followed by line-of-sight smoothing. An unreachable
  // target (e.g. a lily on the water) resolves to the nearest safe bank.
  const step = 16,
    width = 96,
    height = 64
  const point = (k: number): XY => [(k % width) * step + 8, Math.floor(k / width) * step + 8]
  const nearest = (p: XY) => Math.floor(p[1] / step) * width + Math.floor(p[0] / step)
  const open = (p: XY) => walkable(zone, p[0], p[1], s)
  const clear = (a: XY, b: XY) => traversable(zone, a, b, s)
  if (clear(from, to)) return [to]
  let best = -1,
    cost = dist(from, to)
  const prev = new Int32Array(width * height).fill(-1),
    q: number[] = []
  const origin = nearest(from)
  for (const offset of [0, 1, -1, width, -width, width + 1, width - 1, -width + 1, -width - 1]) {
    const k = origin + offset
    if (
      k >= 0 &&
      k < prev.length &&
      Math.abs((k % width) - (origin % width)) <= 1 &&
      clear(from, point(k))
    ) {
      prev[k] = k
      q.push(k)
    }
  }
  for (let head = 0; head < q.length; head++) {
    const k = q[head],
      d = dist(point(k), to)
    if (d < cost) {
      cost = d
      best = k
    }
    if (d < 10) break
    for (const offset of [1, -1, width, -width, width + 1, width - 1, -width + 1, -width - 1]) {
      const next = k + offset
      if (
        prev[next] !== -1 ||
        Math.abs((next % width) - (k % width)) > 1 ||
        !open(point(next)) ||
        !clear(point(k), point(next))
      )
        continue
      prev[next] = k
      q.push(next)
    }
  }
  if (best < 0) return []
  const reverse: XY[] = []
  for (let k = best; ; k = prev[k]) {
    reverse.push(point(k))
    if (k === prev[k]) break
  }
  let a = from
  const route: XY[] = []
  while (reverse.length) {
    let i = 0
    while (i < reverse.length - 1 && !clear(a, reverse[i])) i++
    a = reverse[i]
    route.push(a)
    reverse.length = i
  }
  return route
}
export function goal(s: Story, zone: Zone) {
  if (!s.seen.has('note')) return 'Unfold the boat at the landing.'
  if (!s.route)
    return zone === 'arrival'
      ? 'Follow the trail north to the willow.'
      : 'Meet the spirit at the fork beneath the willow.'
  if (!matches(s, ready)) {
    if (s.route === 'follow') {
      if (zone !== 'lily') return 'Take the right path from the willow to Lily Crossing.'
      return s.crossing
        ? 'See who’s calling on the far bank.'
        : 'Inspect the broken bridge. Look for three loose boards.'
    }
    if (s.letter === 'leave')
      return zone === 'village'
        ? 'Help the fairy at the lantern table.'
        : 'Follow the little tracks to the door in the west tree.'
    if (zone !== 'orchard') return 'Take the left path from the willow into the orchard.'
    return !s.seen.has('apple')
      ? 'Start where the path curls past a fallen apple.'
      : !s.seen.has('kite')
        ? 'Look for a red kite by the eastern brook.'
        : !s.seen.has('bell')
          ? 'Find the bell beside the old fence.'
          : 'Find the letter under the northern apple tree.'
  }
  if (!s.seen.has('home'))
    return zone !== 'meadow'
      ? 'Head north from the orchard or crossing to Glasswing Meadow.'
      : !s.seen.has('moth')
        ? 'Look for the lost moth near the south path.'
        : 'Watch the moth’s wings beside the three flowers.'
  if (!s.guardian)
    return zone !== 'rapids'
      ? 'Follow the meadow path north to Silver Rapids.'
      : 'Meet the guardian beside the waterfall.'
  if (zone === 'falls') return 'Climb the steps behind the falls.'
  if (zone !== 'spring')
    return s.guardian === 'skip'
      ? 'Take the waterfall steps above the rapids.'
      : 'Take the upper path to the First Spring.'
  return 'Look into the pool under the flowering willow.'
}
