import { describe, expect, it } from 'vitest'
import { Duel, styles, events, phaseTime, type Trigger } from '../src/game/duel'
import { presets } from '../src/shared/story'
import { COMBAT_MAX_EVENTS, combatScore } from '../src/game/round'

function round(avatar: number, build: number, dt: number, delay: number, from = 0.756, skipOne = false) {
  const log: Trigger[] = []
  const d = new Duel(avatar, presets[build], (e) => log.push(e.kind))
  d.x = from
  let responded = -1,
    age = 0,
    turn = -1
  while (!d.done && d.time < 44) {
    if (turn !== d.nextIndex) {
      turn = d.nextIndex
      age = 0
    }
    const cmd = d.command
    const dodge = cmd === 'dash' || (skipOne && turn === 1 && cmd === 'strike')
    if (dodge || cmd === 'strike') age += dt
    const ready = responded !== turn && age >= delay && (cmd === 'strike' || dodge)
    if (ready) responded = turn
    d.update(dt, 0, ready && !dodge, ready && dodge)
  }
  return { d, log }
}
describe('side-on river duel', () => {
  it('returns nine attacks across every build and class with human reaction time', () => {
    const errors: string[] = []
    for (const [i, skill] of styles.entries())
      for (let b = 0; b < presets.length; b++)
        for (const dt of [1 / 60, 1 / 30, 0.055]) {
          const { d, log } = round(i, b, dt, 0.19)
          if (!d.won)
            errors.push([skill.kind, b, dt, d.time, d.result.hits, d.result.dodges, d.lives].join('/'))
          if (!d.won) continue
          expect(d.time).toBeGreaterThanOrEqual(32)
          expect(d.time).toBeLessThan(42)
          expect(d.seals).toBe(3)
          expect(d.result.hits).toBe(9)
          expect(d.result.hits + d.result.dodges).toBeLessThanOrEqual(COMBAT_MAX_EVENTS)
          expect(log.filter((k) => k === 'seal')).toHaveLength(3)
        }
    expect(errors).toEqual([])
  })
  it('accepts an instant counter or a 350 ms response at either end of the causeway', () => {
    for (const [i, skill] of styles.entries())
      for (let b = 0; b < presets.length; b++) {
        for (const from of [0.462, 0.905])
          for (const delay of [0, 0.35]) {
            const { d } = round(i, b, 1 / 30, delay, from)
            expect(d.won, [skill.kind, b, delay, from].join('/')).toBe(true)
          }
      }
  })
  it('standing still loses and wild strikes cannot neutralize geysers', () => {
    for (const spam of [false, true]) {
      const d = new Duel(3, presets[0])
      for (let i = 0; i < 2850 && !d.done; i++) d.update(1 / 60, 0, spam, false)
      expect(d.done).toBe(true)
      expect(d.won).toBe(false)
      expect(d.lives).toBe(0)
    }
  })
  it('horizontal play stays bounded and a new dash always has a direction', () => {
    const d = new Duel(0, presets[2])
    for (let i = 0; i < 60; i++) d.update(1 / 60, -1, false, false)
    const left = d.x
    expect(left).toBeCloseTo(0.462)
    d.update(0.2, 0, false, true)
    expect(d.x).toBeGreaterThan(left)
    expect(d.dashWait).toBeGreaterThan(0)
    d.update(0.25, 1, false, true)
    d.update(0.25, 1, false, false)
    d.update(0.25, 1, false, false)
    expect(d.x).toBeLessThanOrEqual(0.905)
  })
  it('has eighteen readable warnings and no overlapping attacks', () => {
    expect(events.length).toBe(18)
    expect(phaseTime(events.length - 1)).toBeLessThan(40)
    expect(new Set(styles.map((s) => s.kind)).size).toBe(6)
    const strong = new Duel(3, presets[0]),
      clever = new Duel(3, presets[1]),
      kind = new Duel(3, presets[3])
    expect(strong.reach).toBeGreaterThan(clever.reach)
    for (let t = 0; t < 35; t++) for (const d of [strong, clever]) d.update(1 / 60, 0, false, false)
    expect(clever.threat).toBeDefined()
    expect(strong.threat).toBeUndefined()
    for (let t = 0; t < 160; t++) kind.update(1 / 60, 0, false, false)
    expect(kind.lives).toBe(3)
    expect(kind.calm).toBe(false)
  })
  it('can earn a perfect score without farming or repeated inputs', () => {
    const { d } = round(1, 3, 1 / 60, 0.17, 0.756, true)
    expect(d.won).toBe(true)
    expect(combatScore(d.result)).toBe(1000)
  })
})
