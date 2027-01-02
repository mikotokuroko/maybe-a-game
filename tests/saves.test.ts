import { expect, it } from 'vitest'
import {
  emptyBook,
  create,
  unpack,
  remember,
  snapshot,
  pack,
  rewind,
  readBook,
  saveBook,
  slot,
  submission,
} from '../src/shared/saves'
import { derive, eligible, bloom } from '../src/shared/story'
import {
  map,
  walkable,
  dist,
  zones,
  path,
  present,
  entrance,
  traversable,
  type Zone,
  type XY,
} from '../src/game/world'
const j = create('秋', 2, [2, 2, 2, 2])
const fork = {
  ...j,
  events: ['note', 'wait', 'drawing', 'light0'],
  zone: 'grove' as const,
  pos: map.grove.spawn,
  companion: [732, 760] as XY,
  visited: ['arrival', 'grove'] as typeof j.visited,
}
const b = snapshot(remember(emptyBook(), fork), 'split', 'The old willow')
const a = {
  ...fork,
  events: [
    ...fork.events,
    'follow',
    'plank1',
    'plank2',
    'plank3',
    'planks1',
    'planks2',
    'planks',
    'keep',
    'rest',
    'moth',
    'echo',
    'home',
    'skip',
    'reflection',
    'end04',
  ],
  elapsed: 279000,
}
const complete = remember(b, a)
it('round trips exact state, inventory events, positions and checkpoints', () => {
  const v = unpack(pack(complete))
  expect(v).toEqual(complete)
  expect(Object.keys(submission(v.active!))).not.toContain('pos')
  expect(v.gallery).toEqual(['04'])
})
it('rewinds only the active branch and keeps personal records', () => {
  const v = rewind(complete, 'split'),
    r = v.active!
  expect(r.id).not.toBe(a.id)
  expect(r.events).toEqual(fork.events)
  expect(r.pos).toEqual(fork.pos)
  expect(r.pos).not.toBe(fork.pos)
  expect(r.replay).toBe(true)
  expect(v.speed).toBe(279000)
  expect(v.gallery).toEqual(['04'])
  expect(v.known).toContain('keep')
  expect(bloom(derive(r.events, r.stats))).toBe(70)
  const s = derive(
    [...r.events, 'orchard', 'apple', 'kite', 'bell', 'read', 'moth', 'home', 'surrender', 'reflection'],
    r.stats,
  )
  expect(eligible(s).map((e) => e.id)).toEqual(['01', '03'])
  expect(s.trust).toBe(1)
  expect(s.boat).toBeUndefined()
})
it('falls back after a damaged write and tolerates unavailable storage', () => {
  const saved = new Map<string, string>()
  const storage = {
    getItem: (key: string) => saved.get(key) || null,
    setItem: (key: string, v: string) => {
      saved.set(key, v)
    },
  }
  expect(saveBook(storage, b)).toBe(true)
  expect(saveBook(storage, complete)).toBe(true)
  saved.set(slot, 'incomplete')
  expect(readBook(storage)).toEqual(b)
  expect(
    saveBook(
      {
        ...storage,
        setItem: () => {
          throw Error('quota')
        },
      },
      b,
    ),
  ).toBe(false)
})
it('rejects spliced branches, illegal positions and future saves', () => {
  expect(() =>
    unpack(
      pack({
        ...complete,
        checkpoints: [{ id: 'split', title: 'split', at: { ...fork, events: ['note', 'orchard'] } }],
      }),
    ),
  ).toThrow()
  expect(() => unpack(pack({ ...complete, active: { ...a, pos: [0, 0] } }))).toThrow()
  expect(() => unpack('{"version":72}')).toThrow()
})
it('exposes all ten physical locations, reciprocal doors, and no unsafe paths', () => {
  const stats = j.stats
  const follow = derive(
    [
      'note',
      'follow',
      'plank1',
      'plank2',
      'plank3',
      'planks1',
      'planks2',
      'planks',
      'give',
      'moth',
      'home',
      'skip',
    ],
    stats,
  )
  const orchard = derive(['note', 'orchard', 'apple', 'kite', 'bell', 'leave', 'village', 'wish'], stats)
  const actual = zones.filter((z) => present(z, follow) || present(z, orchard))
  expect(actual).toEqual(zones)
  for (const z of zones) {
    const site = map[z]
    expect(walkable(z, ...site.spawn, follow), z).toBe(true)
    for (const [k, point] of Object.entries({ ...site.exits, ...site.spots })) {
      const way = path(z, site.spawn, point, follow)
      expect(dist(way.at(-1) || site.spawn, point), z + ' / ' + k).toBeLessThan(100)
      expect(way.every((p) => walkable(z, ...p, follow))).toEqual(true)
    }
    for (const dest of Object.keys(site.exits))
      expect(map[dest as keyof typeof map].exits[z]).toBeDefined()
  }
  expect(walkable('lily', 760, 462, derive(['note', 'follow'], stats))).toBeFalsy()
  expect(walkable('lily', 760, 462, follow)).toBeTruthy()
})
it('keeps the route from the lights to the willow inside the concave bank', () => {
  const s = derive(['note'], j.stats)
  for (let x = 466; x <= 612; x += 9)
    for (let y = 330; y < 482; y += 11) {
      let from: XY = [x, y]
      if (!walkable('arrival', ...from, s)) continue
      const dest = map.arrival.exits.grove!
      for (const to of path('arrival', from, dest, s)) {
        const steps = Math.ceil(dist(from, to))
        for (let i = 1; i <= steps; i++)
          if (
            !walkable(
              'arrival',
              from[0] + ((to[0] - from[0]) * i) / steps,
              from[1] + ((to[1] - from[1]) * i) / steps,
              s,
            )
          )
            throw new Error('Unsafe route at ' + from)
        from = to
      }
      expect(dist(from, dest)).toBeLessThan(16)
    }
})

it('leaves room to walk in every direction at all 22 entrances', () => {
  const arriving = derive(['note', 'follow'], j.stats)
  const full = derive(['note', 'follow', 'log1', 'log', 'give', 'moth', 'home', 'skip'], [4, 1, 2, 1])
  let checked = 0
  for (const zone of zones) {
    for (const from of Object.keys(map[zone].exits) as Zone[]) {
      // The far bank can only be revisited after unlocking the crossing.
      const s = zone === 'lily' && from === 'grove' ? arriving : full
      const at = entrance(zone, from, s)
      expect(dist(at, map[zone].exits[from]!), from + ' to ' + zone).toBeGreaterThan(122)
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8
        const to: XY = [at[0] + Math.cos(a) * 36, at[1] + Math.sin(a) * 36]
        expect(traversable(zone, at, to, s), from + ' to ' + zone + ' direction ' + i).toBe(true)
      }
      checked++
    }
  }
  expect(checked).toBe(22)
  const at = entrance('rapids', 'meadow', full)
  expect(traversable('rapids', at, [at[0], at[1] - 120], full)).toBe(true)
})

it('stores checkpoint event prefixes compactly and restores exact branches', () => {
  const encoded = JSON.parse(pack(complete))
  expect(encoded.version).toBe(2)
  expect(encoded.book.checkpoints[0].at.eventCount).toBe(fork.events.length)
  expect(encoded.book.checkpoints[0].at.events).toBeUndefined()
  expect(unpack(JSON.stringify(encoded))).toEqual(complete)
  encoded.book.checkpoints[0].at.eventCount = complete.active!.events.length + 1
  expect(() => unpack(JSON.stringify(encoded))).toThrow()
})

it('preserves old saves and safely lands an old orchard bridge position', () => {
  const old = {
    ...j,
    zone: 'lily' as const,
    events: ['note', 'orchard'],
    pos: [760, 462] as XY,
    visited: ['arrival', 'grove', 'lily'] as Zone[],
  }
  const legacy = remember(emptyBook(), old)
  const restored = unpack(JSON.stringify({ version: 1, book: legacy }))
  expect(restored.active!.events).toEqual(old.events)
  expect(walkable('lily', ...restored.active!.pos, derive(old.events, old.stats))).toBe(true)
  expect(() => unpack(pack(legacy))).toThrow()
})
