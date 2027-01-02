import raw from '../../art/maps/world.json' with { type: 'json' }
import { type Story } from '../shared/story'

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
// The southern stones remain usable before the bridge puzzle is solved.
// The central bridge is walkable only after the player completes it.
export const lilySteppingStones = map.lily.walk[3]
export function walkable(zone: Zone, x: number, y: number, s: Story) {
  if (zone !== 'lily') return map[zone].walk.some((p) => contains(x, y, p))
  return (
    contains(x, y, map.lily.walk[0]) ||
    contains(x, y, map.lily.walk[2]) ||
    contains(x, y, lilySteppingStones) ||
    (!!s.crossing && contains(x, y, map.lily.walk[1]))
  )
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

// Every clearing can be entered from the beginning. Story prerequisites
// govern encounters independently of physical access.
export function present(zone: Zone, _s: Story) {
  return Object.hasOwn(map, zone)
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
// A map choice walks through real passages in both directions.
const trails = new Map<string, Zone[]>()
export function routeBetween(from: Zone, to: Zone): Zone[] {
  const key = from + '/' + to
  const cached = trails.get(key)
  if (cached) return cached
  const queue: Zone[][] = [[from]]
  const visited = new Set<Zone>([from])
  for (const trail of queue) {
    const at = trail.at(-1)!
    if (at === to) {
      trails.set(key, trail)
      return trail
    }
    for (const next of Object.keys(map[at].exits) as Zone[]) {
      if (visited.has(next)) continue
      visited.add(next)
      queue.push([...trail, next])
    }
  }
  return []
}
export type Course = { zone: Zone; id?: string }
export function waypoint(zone: Zone, course: Course) {
  const next = routeBetween(zone, course.zone)[1]
  return next ? 'to-' + next : course.id
}
// Compatibility for callers that only need a short hint.
export function goal(s: Story, _zone: Zone) {
  return objectiveFor(s).label
}

export function objectiveFor(s: Story): { zone: Zone; id: string; label: string } {
  const target = (zone: Zone, id: string, label: string) => ({ zone, id, label })
  if (!s.seen.has('note')) return target('arrival', 'note', 'Unfold the paper boat.')
  if (!s.route) return target('grove', 'fork', 'Meet the spirit.')
  if (s.route === 'follow') {
    if (!s.crossing) {
      const needsBoards = !s.stats.some((n) => n >= 3)
      const board = [1, 2, 3].find((n) => !s.seen.has('plank' + n))
      if (needsBoards && board) return target('lily', 'plank' + board, 'Find board ' + board + ' of 3.')
      return target('lily', 'bridge', 'Repair the crossing.')
    }
    if (!s.boat) return target('lily', 'rescue', 'Help the mice.')
  } else {
    if (!s.seen.has('apple')) return target('orchard', 'apple', 'Find the fallen apple.')
    if (!s.seen.has('kite')) return target('orchard', 'kite', 'Untangle the kite.')
    if (!s.seen.has('bell')) return target('orchard', 'bell', 'Ring the bell.')
    if (!s.letter) return target('orchard', 'letter', 'Check the letter.')
    if (s.letter === 'leave' && !s.seen.has('wish'))
      return target('village', 'wish', 'Meet the lamplighter.')
  }
  if (!s.seen.has('moth')) return target('meadow', 'moth', 'Find the glasswing.')
  if (!s.seen.has('home'))
    return target('meadow', 'blue', s.stats[1] === 4 ? 'Find the blue bell.' : 'Match the flower.')
  if (!s.guardian) return target('rapids', 'guardian', 'Meet the guardian.')
  return target(
    'spring',
    'reflection',
    s.seen.has('reflection') ? 'Choose an ending.' : 'Look into the spring.',
  )
}
