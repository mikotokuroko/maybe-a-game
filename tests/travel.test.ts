import { describe, it, expect } from 'vitest'
import { create, emptyBook, remember, pack, unpack, submission, type Journey } from '../src/shared/saves'
import { derive } from '../src/shared/story'
import { dist, map, walkable, zones, entrance } from '../src/game/world'
import { shortcuts, teleport, teleportLanding } from '../src/game/travel'
import { put, state, run, story, select } from '../src/game/session'

const events = ['note', 'follow', 'plank1', 'plank2', 'plank3', 'planks1', 'planks2', 'planks']
const journey = () => create('Birch', 0, [2, 2, 2, 2])
function setup(j: Journey) {
  put({ book: remember(emptyBook(), j), ready: true, mode: 'play', panels: ['atlas'], dialog: undefined })
}

describe('map travel', () => {
  it('keeps each bank separate until the bridge is repaired', () => {
    const s = derive(events.slice(0, 2), journey().stats),
      clear = derive(events, journey().stats)
    const from = map.lily.spawn
    const right = entrance('lily', 'meadow', s)
    for (const [a, b] of [
      [from, right],
      [right, from],
    ]) {
      expect(teleportLanding('lily', a, b, s)).toBeUndefined()
      const landing = teleportLanding('lily', a, b, clear)!
      expect(walkable('lily', ...landing, clear)).toBe(true)
      expect(dist(landing, b)).toBeLessThan(122)
    }
    expect(teleportLanding('lily', from, map.lily.spots.plank1, s)).toBeDefined()
    expect(teleportLanding('lily', from, map.lily.spots.save, s)).toBeUndefined()
    expect(teleportLanding('lily', [765, 460], right, s)).toBeUndefined()
    expect(teleportLanding('arrival', map.arrival.spawn, [1400, 300], s)).toBeUndefined()
    const j: Journey = {
      ...journey(),
      zone: 'lily',
      events: events.slice(0, 2),
      pos: from,
      visited: ['arrival', 'grove', 'lily'],
    }
    setup(j)
    expect(teleport('to-meadow')).toBe(false)
    expect(teleport('world:meadow')).toBe(false)
    expect(teleport('rescue')).toBe(false)
    expect(teleport('bridge')).toBe(true)
    expect(story().crossing).toBeFalsy()
    expect(run().events).toEqual(events.slice(0, 2))
  })
  it('requires a real edge or a connected visit history and validates the landing', () => {
    const j = journey()
    const s = derive([], j.stats)
    expect([...shortcuts(j, s).keys()]).toEqual(['grove'])
    expect(shortcuts({ ...j, visited: ['arrival', 'spring'] }, s).has('spring')).toBe(false)
    for (const zone of zones) {
      const from: Journey = { ...j, zone, pos: map[zone].spawn, visited: zones }
      for (const [to, xy] of shortcuts(from, s)) {
        expect(to).not.toBe(zone)
        expect(walkable(to, ...xy, s), zone + ' to ' + to).toBe(true)
      }
    }
    setup(j)
    expect(teleport('world:spring')).toBe(false)
    expect(teleport('world:arrival')).toBe(false)
    expect(teleport('world:grove')).toBe(true)
    expect(run().visited).toEqual(['arrival', 'grove'])
    expect(run().events).toEqual([])
    expect(teleport('world:arrival')).toBe(false)
    put({ panels: ['atlas'] })
    expect(teleport('fork')).toBe(false)
    expect(teleport('to-hollow')).toBe(true)
    expect(run().events).toEqual([])
    put({ panels: ['atlas'] })
    expect(teleport('world:arrival')).toBe(true)
    expect(run().zone).toBe('arrival')
    expect(state().book.checkpoints).toEqual([])
  })
  it('rejects mistimed, invalid or stale actions and opens the normal encounter', () => {
    setup(journey())
    for (const mode of ['fight', 'ride', 'result', 'create', 'title'] as const) {
      put({ mode })
      expect(teleport('note')).toBe(false)
      expect(teleport('world:grove')).toBe(false)
    }
    put({ mode: 'play', ready: false })
    expect(teleport('note')).toBe(false)
    put({ ready: true })
    expect(teleport('to-falls')).toBe(false)
    expect(teleport('guardian')).toBe(false)
    expect(teleport('world:__proto__')).toBe(false)
    expect(run().replay).toBe(false)
    expect(teleport('note')).toBe(true)
    expect(state().dialog?.body).toMatch(/paper boat/i)
    expect(run().events).toEqual([])
    put({ panels: ['atlas'] })
    expect(teleport('world:grove')).toBe(false)
    put({ panels: [] })
    for (let i = 0; i < 4; i++) select(state().dialog!.options![0])
    expect(run().events).toEqual(['note'])
    put({ panels: ['atlas'] })
    expect(teleport('note')).toBe(false)
  })
  it('uses the existing replay score field across saves without changing public records', () => {
    setup(journey())
    expect(teleport('to-grove')).toBe(true)
    const copy = unpack(pack(state().book)).active!
    expect(copy.mapTravel).toBe(true)
    expect(copy.replay).toBe(true)
    expect(submission(copy).replay).toBe(true)
    expect(submission(copy)).not.toHaveProperty('mapTravel')
    expect(() => unpack(pack(remember(emptyBook(), { ...copy, replay: false })))).toThrow()
    expect(unpack(pack(remember(emptyBook(), journey()))).active?.mapTravel).toBeUndefined()
  })
})
