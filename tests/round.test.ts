import { describe, expect, it } from 'vitest'
import { combatScore, COMBAT_MAX_SCORE } from '../src/game/round'

describe('guardian combat score', () => {
  it('rewards accuracy, deflections and clean dodges within the score bounds', () => {
    expect(combatScore({ attempts: 8, hits: 8, dodges: 6 })).toBe(COMBAT_MAX_SCORE)
    expect(combatScore({ attempts: 8, hits: 4, dodges: 3 })).toBe(500)
    expect(combatScore({ attempts: 0, hits: 0, dodges: 0 })).toBe(0)
  })
  it('bounds invalid and oversized results', () => {
    expect(combatScore({ attempts: -1, hits: NaN, dodges: Infinity })).toBe(0)
    expect(combatScore({ attempts: 1000, hits: 1000, dodges: 1000 })).toBe(1000)
    expect(combatScore({ attempts: 2, hits: 99, dodges: -1 })).toBe(500)
  })
})
