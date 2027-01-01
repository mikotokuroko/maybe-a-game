export interface CombatResult {
  attempts: number
  hits: number
  dodges: number
}

export const COMBAT_SECONDS = 42
export const COMBAT_MAX_SCORE = 1000
export const COMBAT_MAX_EVENTS = 19
export const COMBAT_MAX_ATTEMPTS = 100
export const COMBAT_FULL_DEFLECTIONS = 8
export const COMBAT_FULL_DODGES = 6

/** Accuracy, deflections and clean dodges contribute 40%, 40% and 20%. */
export function combatScore({ attempts, hits, dodges }: CombatResult): number {
  const count = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0)
  const a = Math.min(COMBAT_MAX_ATTEMPTS, count(attempts))
  const h = Math.min(a, count(hits))
  const d = Math.min(COMBAT_FULL_DODGES, count(dodges))
  return Math.round(
    (a ? (400 * h) / a : 0) +
      400 * Math.min(1, h / COMBAT_FULL_DEFLECTIONS) +
      (200 * d) / COMBAT_FULL_DODGES,
  )
}
