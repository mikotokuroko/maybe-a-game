import { describe, expect, it } from 'vitest'
import { guide, objective, spot, targets } from '../src/game/encounters'
import { add, go, put, run, state, story } from '../src/game/session'
import { entrance, map, present, traversable, walkable, zones, type Zone } from '../src/game/world'
import { create, emptyBook, remember, type Journey } from '../src/shared/saves'
import { derive } from '../src/shared/story'

const initial = () => create('River', 0, [2, 2, 2, 2])
function at(zone: Zone, events: string[]): Journey {
  return { ...initial(), zone, pos: [...map[zone].spawn], events, visited: ['arrival', zone] }
}
function load(j: Journey) {
  put({ book: remember(emptyBook(), j), mode: 'play', panels: [], dialog: undefined, ready: true })
}
describe('free exploration', () => {
  it('opens every reciprocal exit before any story action', () => {
    const s = derive([], [2, 2, 2, 2])
    for (const zone of zones) {
      expect(present(zone, s)).toBe(true)
      for (const dest of Object.keys(map[zone].exits) as Zone[]) {
        expect(spot('to-' + dest, s, zone), zone + ' to ' + dest).toBeDefined()
        const landing = entrance(zone, dest, s)
        expect(walkable(zone, ...landing, s), zone + ' landing').toBe(true)
        const reverse = entrance(dest, zone, s)
        expect(walkable(dest, ...reverse, s), dest + ' landing').toBe(true)
      }
    }
  })
  it('keeps the bridge gap closed while the southern stones connect both banks', () => {
    const s = derive([], [2, 2, 2, 2])
    expect(walkable('lily', 760, 462, s)).toBe(false)
    expect(traversable('lily', [360, 630], [1100, 630], s)).toBe(true)
    expect(traversable('lily', [1100, 630], [360, 630], s)).toBe(true)
    const solved = derive(
      ['note', 'follow', 'plank1', 'plank2', 'plank3', 'planks1', 'planks2', 'planks'],
      [2, 2, 2, 2],
    )
    expect(walkable('lily', 760, 462, solved)).toBe(true)
  })
  it('records visits only when eligible and permits returning later', () => {
    load(at('arrival', []))
    go('grove')
    go('hollow')
    expect(story().seen.has('hollow')).toBe(false)
    go('grove')
    go('arrival')
    expect(add('note')).toBe(true)
    go('grove')
    go('hollow')
    expect(story().seen.has('hollow')).toBe(true)

    load(at('orchard', ['note', 'orchard']))
    go('village')
    expect(story().seen.has('village')).toBe(false)
    expect(spot('wish', story(), 'village')).toBeUndefined()
    go('orchard')
    for (const e of ['apple', 'kite', 'bell', 'leave']) expect(add(e)).toBe(true)
    go('village')
    expect(story().seen.has('village')).toBe(true)
    expect(spot('wish', story(), 'village')).toBeDefined()
  })
  it('keeps story encounters unavailable during early visits', () => {
    const s = derive([], [2, 2, 2, 2])
    expect(spot('fork', s, 'grove')).toBeUndefined()
    expect(spot('bridge', s, 'lily')).toBeUndefined()
    expect(spot('rescue', s, 'lily')).toBeUndefined()
    expect(spot('moth', s, 'meadow')).toBeUndefined()
    expect(spot('blue', s, 'meadow')).toBeUndefined()
    expect(spot('guardian', s, 'rapids')).toBeUndefined()
    expect(spot('reflection', s, 'spring')).toBeUndefined()
    expect(spot('snail', s, 'hollow')).toBeUndefined()
    expect(spot('choir', s, 'hollow')).toBeUndefined()
    load(at('rapids', []))
    go('spring')
    expect(story().seen.has('reflection')).toBe(false)
    expect(run().events).toEqual([])
    expect(run().zone).toBe('spring')
    go('falls')
    go('rapids')
    expect(run().zone).toBe('rapids')
  })
  it('guides every clearing back to the next action on both branches', () => {
    const cases: string[][] = [
      [],
      ['note'],
      ['note', 'follow'],
      ['note', 'follow', 'plank1'],
      ['note', 'follow', 'plank1', 'plank2', 'plank3', 'planks1', 'planks2', 'planks', 'give'],
      ['note', 'orchard'],
      ['note', 'orchard', 'apple', 'kite', 'bell', 'leave'],
      ['note', 'orchard', 'apple', 'kite', 'bell', 'read', 'moth'],
      ['note', 'orchard', 'apple', 'kite', 'bell', 'read', 'moth', 'home', 'question', 'answer'],
      ['note', 'orchard', 'apple', 'kite', 'bell', 'read', 'moth', 'home', 'skip'],
    ]
    for (const events of cases) {
      const s = derive(events, [2, 2, 2, 2])
      for (const zone of zones) {
        let j = at(zone, events)
        const target = objective(j, s)
        const visited = new Set<Zone>()
        while (j.zone !== target.zone) {
          expect(visited.has(j.zone), events.join(',') + ' from ' + zone).toBe(false)
          visited.add(j.zone)
          const id = guide(j, s)
          expect(id.startsWith('to-')).toBe(true)
          const next = id.slice(3) as Zone
          expect(map[j.zone].exits[next]).toBeDefined()
          expect(spot(id, s, j.zone)).toBeDefined()
          j = { ...j, zone: next, pos: entrance(next, j.zone, s) }
        }
        expect(guide(j, s)).toBe(target.id)
      }
    }
    const s = derive(['note', 'follow'], [2, 2, 2, 2])
    expect(objective(at('spring', ['note', 'follow']), s).id).toBe('plank1')
    expect(targets('lily', s).map((t) => t.id)).toContain('plank1')
    expect(objective(at('lily', ['note', 'follow']), derive(['note', 'follow'], [4, 1, 2, 1])).id).toBe(
      'bridge',
    )
  })
  it('does not replace a useful checkpoint with a premature visit', () => {
    load(at('grove', []))
    go('lily')
    go('meadow')
    go('rapids')
    go('spring')
    const { book } = state()
    expect(book.checkpoints).toEqual([])
    expect(run().zone).toBe('spring')
  })
})
