import { type Journey } from '../shared/saves'
import { type Story } from '../shared/story'
import {
  contains,
  dist,
  entrance,
  map,
  path,
  present,
  traversable,
  walkable,
  type Zone,
  type XY,
} from './world'
import { interact, targets } from './encounters'
import { arrive, state, story } from './session'

// A position on the shallow ford is safe to walk through. Teleporting
// between its banks, though, requires an intact bridge.
export function teleportLanding(zone: Zone, from: XY, to: XY, s: Story): XY | undefined {
  if (!walkable(zone, ...from, s)) return
  if (zone === 'lily' && !s.crossing) {
    const banks = [map.lily.walk[0], map.lily.walk[2]]
    if (!banks.some((bank) => contains(...from, bank) && contains(...to, bank))) return
  }
  if (dist(from, to) <= 110) return [...from]
  const route = path(zone, from, to, s)
  const end = route.at(-1)
  if (!end || !walkable(zone, ...end, s) || dist(end, to) >= 122) return
  // Approach from the same side that walking would use. Don't cover an
  // item's sprite or let an out-of-bounds landmark put the player in water.
  const before = route.at(-2) ?? from,
    length = dist(before, end)
  if (length > 72 && dist(end, to) < 30) {
    const p: XY = [
      end[0] + ((before[0] - end[0]) * 72) / length,
      end[1] + ((before[1] - end[1]) * 72) / length,
    ]
    if (traversable(zone, p, end, s) && dist(p, to) < 122) return p
  }
  return [...end]
}

// Carry real landing positions through the visited network. A neighbouring
// clearing may be reached for the first time, but never used as a shortcut
// to somewhere else. Reaching Lily Crossing from opposite sides differs.
export function shortcuts(j: Journey, s: Story) {
  const places = new Map<Zone, XY>()
  const queue: [Zone, XY][] = [[j.zone, j.pos]]
  const used = new Set<string>()
  for (const [zone, from] of queue) {
    for (const [key, door] of Object.entries(map[zone].exits)) {
      const next = key as Zone
      const edge = zone + '/' + next
      if (next === j.zone || used.has(edge) || !present(next, s)) continue
      const visited = j.visited.includes(next)
      if (!visited && zone !== j.zone) continue
      if (!teleportLanding(zone, from, door, s)) continue
      const pos = entrance(next, zone, s)
      if (!walkable(next, ...pos, s)) continue
      used.add(edge)
      if (!places.has(next)) places.set(next, pos)
      if (visited) queue.push([next, pos])
    }
  }
  return places
}

// Check again on activation. The map never mints story flags or resolves
// choices. The normal interaction handler owns all of those transitions.
export function teleport(id: string) {
  const ui = state(),
    j = ui.book.active
  if (!j || ui.mode !== 'play' || !ui.ready || ui.dialog || ui.panels.at(-1) !== 'atlas') return false
  const s = story(j)
  if (s.ending) return false
  if (id.startsWith('world:')) {
    const zone = id.slice(6) as Zone
    const landing = shortcuts(j, s).get(zone)
    if (!landing) return false
    arrive(zone, landing, true)
    return true
  }
  const target = targets(j.zone, s).find((t) => t.id === id)
  if (!target) return false
  const position = teleportLanding(j.zone, j.pos, target.p, s)
  if (!position) return false
  arrive(j.zone, position, true)
  interact(id)
  return true
}
