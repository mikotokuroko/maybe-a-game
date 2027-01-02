import { contains, map, present, walkable, type XY, type Zone } from '../game/world'
import { derive, bloom, graph, verifyRun, type Ending, type Stats, type Submission } from './story'
export type Journey = Submission & {
  zone: Zone
  pos: XY
  facing: number
  began: number
  visited: Zone[]
  companion: XY
  posted?: boolean
  planted?: boolean
  mapTravel?: true
}
export type Memory = { id: string; title: string; at: Journey }
export type Book = {
  active?: Journey
  checkpoints: Memory[]
  gallery: Ending[]
  known: string[]
  best: number
  speed?: number
  performance?: number
}
export const slot = 'willow.journey.v1'
export const emptyBook = (): Book => ({ checkpoints: [], gallery: [], known: [], best: 0 })
export const create = (name: string, avatar: number, stats: Stats): Journey => ({
  id: crypto.randomUUID(),
  name,
  avatar,
  stats: [...stats],
  events: [],
  elapsed: 0,
  replay: false,
  zone: 'arrival',
  pos: [...map.arrival.spawn],
  facing: 6,
  began: 0,
  visited: ['arrival'],
  companion: [1005, 521],
})
export function snapshot(book: Book, id: string, title: string) {
  const at = book.active!
  // An anchor belongs to its first encounter. Revisiting cannot replace it.
  if (book.checkpoints.some((c) => c.id === id)) return book
  return { ...book, checkpoints: [...book.checkpoints, { id, title, at: structuredClone(at) }] }
}
export function rewind(book: Book, id: string): Book {
  const i = book.checkpoints.findIndex((c) => c.id === id)
  if (i < 0) throw Error('Unknown moonflower')
  const copy = structuredClone(book.checkpoints[i].at)
  const active = {
    ...copy,
    id: crypto.randomUUID(),
    replay: true,
    began: Date.now() - copy.elapsed,
    posted: false,
    planted: false,
  }
  return { ...book, active, checkpoints: book.checkpoints.slice(0, i + 1) }
}
export function remember(book: Book, active: Journey) {
  const s = derive(active.events, active.stats)
  return {
    ...book,
    active,
    known: [...new Set([...book.known, ...active.events])],
    ...(s.ending
      ? {
          gallery: [...new Set([...book.gallery, s.ending])],
          best: Math.max(book.best, bloom(s)),
          speed: !active.replay ? Math.min(book.speed ?? Infinity, active.elapsed) : book.speed,
        }
      : {}),
  }
}
function check(v: Journey) {
  verifyRun(v)
  const s = derive(v.events, v.stats)
  if (
    (v.mapTravel !== undefined && (v.mapTravel !== true || !v.replay)) ||
    !Object.hasOwn(map, v.zone) ||
    !present(v.zone, s) ||
    !Array.isArray(v.visited) ||
    !v.visited.every((z) => Object.hasOwn(map, z)) ||
    !Number.isSafeInteger(v.began) ||
    v.began < 0 ||
    ![v.pos, v.companion].every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) ||
    ![0, 3, 6, -6].includes(v.facing) ||
    !walkable(v.zone, v.pos[0], v.pos[1], s)
  )
    throw Error('Invalid snapshot')
}
// Checkpoints share the active event prefix. Store its length instead of
// repeating the same event log at every moonflower.
export function pack(book: Book) {
  const checkpoints = book.checkpoints.map((m) => {
    const events = m.at.events
    if (!book.active || !events.every((e, i) => book.active!.events[i] === e)) return m
    const { events: _events, ...at } = m.at
    return { ...m, at: { ...at, eventCount: events.length } }
  })
  return JSON.stringify({ version: 2, book: { ...book, checkpoints } })
}
// The first save format allowed the orchard route to walk over the middle
// bridge. Move an old position on that now-closed bridge to the nearest safe
// surface while retaining its story, checkpoints and records.
function migratePosition(at: Journey) {
  if (at.zone !== 'lily' || !Array.isArray(at.pos)) return
  const s = derive(at.events, at.stats)
  const [x, y] = at.pos
  if (s.route !== 'orchard' || walkable('lily', x, y, s) || !contains(x, y, map.lily.walk[1])) return
  let best: XY | undefined
  let distance = Infinity
  for (let dx = -360; dx <= 360; dx += 4)
    for (let dy = -200; dy <= 200; dy += 4) {
      const d = Math.hypot(dx, dy)
      if (d >= distance || !walkable('lily', x + dx, y + dy, s)) continue
      best = [x + dx, y + dy]
      distance = d
    }
  if (best) at.pos = best
}
export function unpack(text: string) {
  const { version, book } = JSON.parse(text) as {
    version: number
    book: Book
  }
  if (version === 2 && book && Array.isArray(book.checkpoints)) {
    for (const m of book.checkpoints) {
      const at = m.at as Journey & { eventCount?: number }
      if (at.eventCount === undefined) continue
      const count = at.eventCount
      if (!book.active || !Number.isSafeInteger(count) || count < 0 || count > book.active.events.length)
        throw Error('Invalid checkpoint prefix')
      delete at.eventCount
      at.events = book.active.events.slice(0, count)
    }
  }
  if (version === 1 && book) {
    if (book.active) migratePosition(book.active)
    for (const m of book.checkpoints) migratePosition(m.at)
  }
  if (
    (version !== 1 && version !== 2) ||
    !book ||
    !book.gallery.every((e) => graph['end' + e]) ||
    !book.known.every((e) => graph[e]) ||
    !Number.isFinite(book.best) ||
    !Array.isArray(book.checkpoints)
  )
    throw Error('Missing journey')
  if (book.active) check(book.active)
  for (const m of book.checkpoints) {
    check(m.at)
    if (
      !book.active ||
      !m.at.events.every((e, i) => e === book.active?.events[i]) ||
      m.at.avatar !== book.active.avatar ||
      m.at.name !== book.active.name ||
      m.at.stats.some((n, i) => n !== book.active!.stats[i])
    )
      throw Error('Foreign branch')
  }
  return book
}
export function readBook(storage: Pick<Storage, 'getItem'>) {
  for (const key of [slot, slot + '.previous'])
    try {
      const raw = storage.getItem(key)
      if (raw) return unpack(raw)
    } catch {
      /* interrupted write, try the prior snapshot */
    }
  return emptyBook()
}
export function saveBook(storage: Pick<Storage, 'setItem' | 'getItem'>, book: Book) {
  try {
    const raw = storage.getItem(slot)
    if (raw)
      try {
        unpack(raw)
        storage.setItem(slot + '.previous', raw)
      } catch {
        /* keep the last good copy */
      }
    storage.setItem(slot, pack(book))
    return true
  } catch {
    return false
  }
}
export function submission(j: Journey): Submission {
  const { id, name, avatar, stats, events, elapsed, replay, combat } = j
  return { id, name, avatar, stats, events, elapsed, replay, ...(combat ? { combat } : {}) }
}
