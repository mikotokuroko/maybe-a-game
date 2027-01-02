import { COMBAT_SECONDS, COMBAT_MAX_ATTEMPTS, type CombatResult } from './round'

// Horizontal positions are fractions of the causeway. Neither collision nor
// speed uses viewport dimensions, even if the player rotates the phone.
export const styles = [
  {
    name: 'Leaf arrow',
    kind: 'bow',
    tint: 0xadff64,
    draw: 0.115,
    active: 0.28,
    rest: 0.18,
    reach: 0.48,
    step: 0,
  },
  {
    name: 'Rose chord',
    kind: 'lyre',
    tint: 0xffa5c1,
    draw: 0.1,
    active: 0.46,
    rest: 0.19,
    reach: 0.33,
    step: 0,
  },
  {
    name: 'Moon ice',
    kind: 'ice',
    tint: 0x7befff,
    draw: 0.175,
    active: 0.38,
    rest: 0.19,
    reach: 0.4,
    step: 0,
  },
  {
    name: 'Sun blade',
    kind: 'sword',
    tint: 0xffaf43,
    draw: 0.065,
    active: 0.23,
    rest: 0.16,
    reach: 0.21,
    step: 0.062,
  },
  {
    name: 'Thunder lance',
    kind: 'lance',
    tint: 0x98dfff,
    draw: 0.085,
    active: 0.26,
    rest: 0.14,
    reach: 0.32,
    step: 0.032,
  },
  {
    name: 'Starfall',
    kind: 'stars',
    tint: 0xe2a5ff,
    draw: 0.15,
    active: 0.43,
    rest: 0.21,
    reach: 0.37,
    step: 0,
  },
] as const

export const events = [
  'bubble',
  'wave',
  'pool',
  'bubble',
  'pool',
  'wave',
  'bubble',
  'pool',
  'wave',
  'pool',
  'bubble',
  'wave',
  'pool',
  'bubble',
  'pool',
  'wave',
  'bubble',
  'wave',
] as const
export type Current = (typeof events)[number]
export type Command =
  'watch' | 'strike' | 'dash' | 'safe' | 'counter' | 'calm' | 'hurt' | 'broken' | 'victory'
export type Trigger = 'cast' | 'reflect' | 'hit' | 'seal' | 'dodge' | 'spray' | 'launch' | 'dash' | 'calm'
export type DuelEvent = { kind: Trigger; x: number; age: number; current?: Current }
export interface Threat {
  kind: Current
  x: number
  age: number
  warning: number
  speed: number
  state: 'charge' | 'flight' | 'returned' | 'done'
  hitAt: number
}
export interface Strike {
  x: number
  age: number
  reach: number
  spent: boolean
}
const edge = 0.905,
  close = 0.462,
  start = 0.31,
  radius = 0.035
const clamp = (x: number) => Math.min(edge, Math.max(close, x))
export const poolRange = 0.088
export const hearts = 3
export const cracks = [3, 6, 9]
export const phaseTime = (n: number) => 1.5 + n * 2.25
const maxDelta = 0.25

// One active challenge at a time. The clock, hit windows and outcome are
// deterministic. Drawing and the optional sounds only observe this model.
export class Duel {
  readonly style: (typeof styles)[number]
  x = 0.756
  moving = false
  stride = 0
  lives = hearts
  time = 0
  seals = 0
  dash = 0
  dashWait = 0
  hitStun = 0
  stagger = 0
  respite = 0
  grace = 0
  calm = false
  done = false
  won = false
  toasts: DuelEvent[] = []
  result: CombatResult = { hits: 0, attempts: 0, dodges: 0 }
  strike?: Strike
  threat?: Threat
  private next = 0
  private freeze = 0
  private endAt = Infinity
  private direction = 1
  constructor(
    readonly avatar: number,
    readonly stats: readonly number[],
    private effect: (event: DuelEvent) => void = () => {},
  ) {
    this.style = styles[avatar]
    this.calm = stats[3] >= 3
  }

  get nextIndex() {
    return this.next
  }
  get recover() {
    return this.style.draw + this.style.active + this.style.rest
  }
  get power() {
    return this.result.hits === 2 || this.result.hits === 5 || this.result.hits === 8
  }
  get reach() {
    return this.style.reach + 0.021 * (this.stats[0] - 1)
  }
  get command(): Command {
    const t = this.threat
    if (this.seals === 3) return 'victory'
    if (this.hitStun > 0) return 'hurt'
    if (this.respite > 0) return 'broken'
    if (this.grace > 0) return 'calm'
    if (!t || t.state === 'done') return 'watch'
    if (t.state === 'returned') return 'counter'
    if (t.kind === 'pool') return Math.abs(this.x - t.x) > poolRange || this.dash > 0 ? 'safe' : 'dash'
    if (this.strike || this.dash) return 'watch'
    // Leave at least 480 ms to respond even at the near edge of the lane.
    // Longer weapons can start their counter as soon as they have range.
    const launch = t.state === 'charge' ? Math.max(0, t.warning - t.age) : 0
    const impact = launch + (this.x - radius - t.x) / t.speed
    const inRange = impact - this.reach / t.speed < this.style.draw + this.style.active * 0.57
    const imminent = launch < this.style.draw + this.style.active * 0.32
    return impact < 0.48 + this.style.draw || (inRange && imminent) ? 'strike' : 'watch'
  }
  private windup() {
    const t = this.threat
    if (!t || t.kind === 'pool' || this.command !== 'strike') return 0
    // If the counter is pressed on the first frame of a close-range cue,
    // hold the draw pose until the current is within striking distance.
    const launch = t.state === 'charge' ? Math.max(0, t.warning - t.age) : 0
    const wait = launch + Math.max(0, (this.x - this.reach - radius - t.x) / t.speed)
    return Math.max(0, wait - this.style.draw - this.style.active * 0.4)
  }
  private emit(kind: Trigger, x: number, current?: Current) {
    const v = { kind, x, age: 0, current }
    this.toasts.push(v)
    this.effect(v)
  }
  private hit(t: Threat) {
    t.state = 'done'
    t.hitAt = this.time
    if (this.calm) {
      this.calm = false
      this.grace = 0.63
      this.emit('calm', this.x)
      return
    }
    this.lives--
    this.hitStun = 0.48
    this.x = clamp(this.x + 0.029)
    this.strike = undefined
    this.emit('hit', this.x, t.kind)
    if (this.lives === 0) this.endAt = this.time + 0.65
  }
  private evade(t: Threat) {
    t.state = 'done'
    t.hitAt = this.time
    this.result.dodges++
    this.emit('dodge', t.x, t.kind)
  }
  private returnWave(t: Threat) {
    t.state = 'returned'
    this.strike!.spent = true
    t.hitAt = this.time
    this.freeze = 0.04
    this.emit('reflect', t.x, t.kind)
  }
  private impact(t: Threat) {
    t.state = 'done'
    t.hitAt = this.time
    this.result.hits++
    this.stagger = 0.37
    this.freeze = 0.055
    this.emit('hit', 0.245, t.kind)
    if (this.result.hits === cracks[this.seals]) {
      this.seals++
      this.respite = 0.64
      this.emit('seal', 0.238)
      if (this.seals === 3) this.endAt = Math.max(32.05, this.time + 0.87)
    }
  }
  private startCurrent() {
    const kind = events[this.next]
    const warning = (kind === 'pool' ? 1.22 : 0.66) + 0.108 * (this.stats[1] - 1)
    const launch = phaseTime(this.next) + (kind === 'pool' ? 0.42 : 0)
    if (this.time < launch - warning) return
    this.threat = {
      kind,
      x: kind === 'pool' ? this.x : start,
      age: 0,
      warning,
      speed: (kind === 'wave' ? 0.62 : 0.49) + (this.next >= 10 ? 0.045 : 0),
      state: 'charge',
      hitAt: -10,
    }
    this.next++
  }
  private checkCurrent(dt: number) {
    const t = this.threat
    if (!t || t.state === 'done') return
    t.age += dt
    if (t.state === 'charge') {
      if (t.age < t.warning) return
      if (t.kind === 'pool') {
        this.emit('spray', t.x, t.kind)
        if (this.dash > 0 || Math.abs(this.x - t.x) > poolRange) this.evade(t)
        else this.hit(t)
        return
      }
      t.state = 'flight'
      this.emit('launch', start, t.kind)
    }
    if (t.state === 'returned') {
      t.x -= dt * (1.03 + 0.09 * this.stats[0])
      if (t.x <= 0.26) this.impact(t)
      return
    }
    // The mage's frost slows nearby water for the duration of the cast.
    const a = this.strike
    const frozen = this.style.kind === 'ice' && a && !a.spent && t.x > this.x - 0.34
    t.x += dt * t.speed * (frozen ? 0.55 : 1)
    if (a && !a.spent && a.age >= this.style.draw && a.age <= this.style.draw + this.style.active) {
      const reach = attackTip(this, a)
      if (t.x >= reach - 0.022 && t.x <= this.x + 0.025) {
        this.returnWave(t)
        return
      }
    }
    if (t.x >= this.x - radius) {
      if (this.dash > 0) this.evade(t)
      else this.hit(t)
    }
  }
  private advance(dt: number, axis: number, attack: boolean, dash: boolean) {
    this.time += dt
    for (const v of this.toasts) v.age += dt
    this.toasts = this.toasts.filter((v) => v.age < 0.82)
    this.respite = Math.max(0, this.respite - dt)
    this.grace = Math.max(0, this.grace - dt)
    this.hitStun = Math.max(0, this.hitStun - dt)
    this.stagger = Math.max(0, this.stagger - dt)
    if (this.time >= this.endAt || this.time >= COMBAT_SECONDS) {
      this.done = true
      this.won = this.seals === 3
      return
    }
    if (this.lives === 0 || this.seals === 3) {
      this.moving = false
      this.strike = undefined
      this.dash = 0
      return
    }
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt)
      if (!dash && !attack) return
    }
    this.dash = Math.max(0, this.dash - dt)
    this.dashWait = Math.max(0, this.dashWait - dt)
    if (this.strike && (this.strike.age += dt) >= this.recover) this.strike = undefined
    const dx = Math.abs(axis) < 0.08 ? 0 : Math.min(1, Math.max(-1, axis))
    if (dash && this.dashWait === 0 && !this.hitStun) {
      this.direction = dx ? Math.sign(dx) : this.x > 0.675 ? -1 : 1
      this.dash = 0.27
      this.dashWait = 1.93 - this.stats[2] * 0.26
      this.strike = undefined
      this.emit('dash', this.x)
    }
    const before = this.x
    this.x = clamp(
      this.x +
        (this.dash > 0
          ? this.direction * 0.91
          : dx * (0.28 + 0.012 * this.stats[2]) * (this.strike ? 0.55 : 1)) *
          dt,
    )
    this.moving = Math.abs(this.x - before) > 0.00001
    this.stride += Math.abs(this.x - before)
    if (
      attack &&
      !this.strike &&
      !this.hitStun &&
      !this.dash &&
      this.result.attempts < COMBAT_MAX_ATTEMPTS
    ) {
      this.strike = { age: -this.windup(), x: this.x, reach: this.reach, spent: false }
      this.result.attempts++
      this.emit('cast', this.x)
    }
    if (this.strike) {
      const a = this.strike
      const k = Math.max(0, (a.age - this.style.draw) / this.style.active)
      a.x = this.x - this.style.step * Math.sin(Math.min(k, 1) * Math.PI)
    }
    if (this.next < events.length && (!this.threat || this.threat.state === 'done')) this.startCurrent()
    this.checkCurrent(dt)
  }
  update(seconds: number, axis: number, attack: boolean, dash: boolean) {
    let dt = Math.min(maxDelta, Math.max(0, seconds))
    while (dt > 1e-8 && !this.done) {
      const step = Math.min(dt, 1 / 120)
      this.advance(step, axis, attack, dash)
      dt -= step
      attack = dash = false
    }
  }
}

export function attackTip(game: Duel, a: Strike) {
  const s = game.style
  const k = Math.min(1, Math.max(0, (a.age - s.draw) / s.active))
  // Melee sweeps open quickly, sound expands as a front and projectiles fly.
  const progress =
    s.kind === 'sword'
      ? Math.min(1, k * 3.1)
      : s.kind === 'lyre'
        ? 1 - (1 - k) ** 2
        : s.kind === 'stars'
          ? Math.min(1, k * 1.45)
          : s.kind === 'lance'
            ? Math.min(1, k * 2.8)
            : Math.min(1, k * 1.3)
  return Math.max(0.245, a.x - 0.055 - progress * (a.reach - 0.055))
}
