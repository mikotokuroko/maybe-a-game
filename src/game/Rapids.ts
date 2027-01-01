import Phaser from 'phaser'
import { COMBAT_MAX_ATTEMPTS, COMBAT_MAX_EVENTS, COMBAT_SECONDS } from './round'

type Status = { remaining: number; seals: number; cue: string; lives: number }
type Sound = 'ping' | 'splash' | 'step'
type Result = { attempts: number; hits: number; dodges: number }
type Point = { x: number; y: number }
type Wave = {
  target: Point
  age: number
  warning: number
  duration: number
  resolved: boolean
  reflected: boolean
}

const SEAL_POS: readonly Point[] = [
  { x: 0.23, y: 0.36 },
  { x: 0.77, y: 0.43 },
  { x: 0.5, y: 0.78 },
]
const CREAM = 0xfff4d6,
  GOLD = 0xffd781,
  AQUA = 0x63dfda,
  LILAC = 0xc4a8f5

/** Screen-space arena. Coordinates are normalized so rotation preserves progress. */
export class Rapids {
  private root: Phaser.GameObjects.Container
  private fx: Phaser.GameObjects.Graphics
  private hero: Phaser.GameObjects.Image
  private otter: Phaser.GameObjects.Image
  private player: Point = { x: 0.5, y: 0.55 }
  private waves: Wave[] = []
  private broken = [false, false, false]
  private elapsed = 0
  private nextWave = 1.2
  private lives = 3
  private done = false
  private invulnerable = 0
  private dashTime = 0
  private actionCooldown = 0
  private lastDeflection = -1
  private dashCooldown = 0
  private flash = 0
  private stepClock = 0
  private moving = false
  private reportClock = 0
  private cue = 'Approach each seal and interact. Ripples can be deflected.'
  private result: Result = { attempts: 0, hits: 0, dodges: 0 }
  private width = 1
  private height = 1
  private facing = 0

  constructor(
    private scene: Phaser.Scene,
    private stats: readonly number[],
    avatar: number,
    private report: (status: Status) => void,
    private sound: (s: Sound) => void,
    private finish: (won: boolean, combat: Result) => void,
    private reduced: () => boolean,
  ) {
    this.root = scene.add.container(0, 0).setDepth(1000)
    this.fx = scene.add.graphics()
    this.otter = scene.add.image(0, 0, 'otter').setOrigin(0.5)
    this.hero = scene.add.image(0, 0, 'hero' + avatar, 0).setOrigin(0.5, 0.92)
    this.root.add([this.fx, this.otter, this.hero])
    this.layout()
    this.draw()
    this.publish()
  }

  private layout() {
    const w = this.scene.scale.width,
      h = this.scene.scale.height
    const top = 78,
      bottom = h > w ? 100 : 78
    const margin = w < 500 ? 14 : Math.min(54, w * 0.045)
    this.width = Math.max(1, w - margin * 2)
    this.height = Math.max(1, h - top - bottom)
    this.root.setPosition(margin, top)
  }

  private px(p: Point): Point {
    return { x: p.x * this.width, y: p.y * this.height }
  }
  private distance(a: Point, b: Point) {
    const p = this.px(a),
      q = this.px(b)
    return Math.hypot(p.x - q.x, p.y - q.y)
  }
  private active(i: number) {
    return this.elapsed >= [0, 10, 21][i] && !this.broken[i]
  }
  private publish() {
    this.report({
      remaining: Math.max(0, Math.ceil(COMBAT_SECONDS - this.elapsed)),
      seals: this.broken.filter(Boolean).length,
      cue: this.cue,
      lives: this.lives,
    })
  }
  private end(won: boolean) {
    if (this.done) return
    this.done = true
    this.publish()
    this.finish(won, { ...this.result })
  }

  update(dt: number, x: number, y: number, action: boolean, dash: boolean): void {
    if (this.done) return
    // Substep long frames to keep collisions and timing consistent after a stall.
    this.layout()
    let left = Math.min(250, Math.max(0, dt)) / 1000
    let first = true
    while (left > 0 && !this.done) {
      const step = Math.min(left, 0.025)
      this.tick(step, x, y, first && action, first && dash)
      first = false
      left -= step
    }
    if (!this.done) this.draw()
  }

  private tick(dt: number, x: number, y: number, action: boolean, dash: boolean) {
    this.elapsed += dt
    this.actionCooldown = Math.max(0, this.actionCooldown - dt)
    this.invulnerable = Math.max(0, this.invulnerable - dt)
    this.dashTime = Math.max(0, this.dashTime - dt)
    this.dashCooldown = Math.max(0, this.dashCooldown - dt)
    this.flash = Math.max(0, this.flash - dt)
    const len = Math.hypot(x, y)
    this.moving = len > 0.1
    if (dash && !this.dashCooldown) {
      this.dashTime = 0.28
      this.dashCooldown = Math.max(0.85, 2.1 - (this.stats[2] || 1) * 0.24)
      this.invulnerable = Math.max(this.invulnerable, 0.32)
      this.sound('step')
      this.cue = 'A swift current carries you forward.'
    }
    if (len > 0.1) {
      const speed = this.dashTime > 0 ? 460 : 150 + (this.stats[2] || 1) * 5
      this.player.x = Phaser.Math.Clamp(
        this.player.x + ((x / len) * speed * dt) / this.width,
        0.035,
        0.965,
      )
      this.player.y = Phaser.Math.Clamp(
        this.player.y + ((y / len) * speed * dt) / this.height,
        0.06,
        0.96,
      )
      // Leave the lower corners free for landscape touch controls.
      if (this.width > this.height * 1.3 && this.player.y > 0.72) {
        this.player.x = Phaser.Math.Clamp(this.player.x, 0.2, 0.8)
      }
      this.facing = Math.abs(x) > Math.abs(y) ? (x < 0 ? 3 : 2) : y < 0 ? 1 : 0
      this.stepClock += dt
      if (this.stepClock > 0.38) {
        this.stepClock = 0
        this.sound('step')
      }
    }
    if (action && !this.actionCooldown) {
      this.actionCooldown = 0.44
      this.interact()
    }
    if (this.elapsed >= this.nextWave) {
      const warning = 1.12 + (this.stats[1] || 1) * 0.135
      this.waves.push({
        target: { ...this.player },
        age: 0,
        warning,
        duration: 0.58,
        resolved: false,
        reflected: false,
      })
      this.nextWave += 2.24
      this.cue = 'A ripple is gathering. Move away, or interact to deflect it.'
    }
    for (const wave of this.waves) {
      wave.age += dt
      if (!wave.resolved && wave.age >= wave.warning + wave.duration) {
        wave.resolved = true
        if (this.distance(this.player, wave.target) < 35) {
          if (this.invulnerable > 0) {
            this.result.dodges = Math.min(COMBAT_MAX_EVENTS, this.result.dodges + 1)
            this.cue = 'Clean dodge!'
          } else {
            this.lives--
            this.invulnerable = 1.25
            this.flash = 0.35
            this.cue = 'A splash caught you. Move out of the ring next time.'
            this.sound('splash')
            if (this.lives <= 0) this.end(false)
          }
        } else {
          this.result.dodges = Math.min(COMBAT_MAX_EVENTS, this.result.dodges + 1)
          this.cue = 'Clean dodge!'
        }
      }
    }
    this.waves = this.waves.filter((w) => w.age < w.warning + w.duration + 0.35)
    if (this.broken.every(Boolean) && this.elapsed >= 32) {
      this.sound('ping')
      this.cue = 'The three seals dissolve. The otter bows.'
      this.end(true)
    } else if (this.elapsed >= COMBAT_SECONDS) {
      this.cue = 'The current settles. Try again or choose another path.'
      this.end(false)
    }
    this.reportClock += dt
    if (this.reportClock >= 0.12) {
      this.reportClock = 0
      this.publish()
    }
  }

  private interact() {
    const nearSeal = SEAL_POS.findIndex((p, i) => this.active(i) && this.distance(this.player, p) < 58)
    if (nearSeal >= 0) {
      this.broken[nearSeal] = true
      this.flash = 0.25
      this.cue = 'Seal released! Follow the next floating light.'
      this.sound('ping')
      return
    }
    const reach = 47 + (this.stats[0] || 1) * 8 + ((this.stats[3] || 1) >= 3 ? 12 : 0)
    const wave = this.waves.find(
      (w) =>
        !w.resolved && w.age < w.warning + w.duration && this.distance(this.player, w.target) < reach,
    )
    this.result.attempts = Math.min(COMBAT_MAX_ATTEMPTS, this.result.attempts + 1)
    if (wave) {
      wave.resolved = true
      wave.reflected = true
      this.result.hits = Math.min(COMBAT_MAX_EVENTS, this.result.hits + 1)
      this.invulnerable = Math.max(this.invulnerable, 0.35)
      this.flash = 0.22
      this.cue =
        (this.stats[3] || 1) >= 3 ? 'You calm the ripple. The otter relaxes.' : 'Ripple deflected!'
      this.sound('ping')
      this.lastDeflection = this.elapsed
      if ((this.stats[3] || 1) >= 4) this.invulnerable = 1.15
      // Reflected water can open a currently available seal.
      const index = SEAL_POS.findIndex((_, i) => this.active(i))
      if (index >= 0) this.broken[index] = true
    } else {
      this.flash = 0.14
      this.cue = 'No ripple in reach. Approach a glowing seal or a ripple.'
    }
  }

  private draw() {
    const g = this.fx,
      quiet = this.reduced(),
      t = quiet ? 0 : this.elapsed
    const size = Phaser.Math.Clamp(Math.min(this.width / 775, this.height / 415), 0.88, 1.45)
    g.clear()
    // A quiet boundary and small glints keep the playable water visible.
    g.lineStyle(1, AQUA, 0.22).strokeRoundedRect(2, 2, this.width - 4, this.height - 4, 20)
    for (let i = 0; i < 34; i++) {
      const x = (((i * 137.3 + t * (5 + (i % 3))) % 1000) / 1000) * this.width
      const y = (((i * 79.7) % 100) / 100) * this.height
      g.lineStyle(1, CREAM, 0.12 + 0.07 * Math.sin(t * 2 + i))
      g.lineBetween(x, y, x + 8 + (i % 5) * 3, y - 1)
    }
    for (let i = 0; i < 3; i++) {
      const p = this.px(SEAL_POS[i]),
        y = p.y + Math.sin(t * 2 + i) * 3
      if (this.broken[i]) {
        g.lineStyle(1.5, GOLD, 0.35).strokeEllipse(p.x, p.y, 38, 12)
        continue
      }
      const on = this.active(i),
        color = on ? GOLD : LILAC
      const r = on ? 17 * size : 10 * size
      if (on) {
        g.fillStyle(0x183b39, 0.6).fillCircle(p.x, y, r + 4)
        g.lineStyle(2, 0xffefbc, 0.8).strokeCircle(p.x, y, r + 6)
        g.lineStyle(1.5, 0xffefbc, 0.58).strokeCircle(p.x, y, r + 11 + Math.sin(t * 5 + i) * 3)
      }
      g.fillStyle(color, on ? 0.15 : 0.06).fillCircle(p.x, y, r + 9)
      g.lineStyle(1.5, color, on ? 0.85 : 0.35).strokeEllipse(p.x, y + 13, r * 3, 10)
      g.fillStyle(color, on ? 0.8 : 0.35)
      g.fillPoints(
        [
          new Phaser.Geom.Point(p.x, y - r),
          new Phaser.Geom.Point(p.x + r * 0.68, y),
          new Phaser.Geom.Point(p.x, y + r),
          new Phaser.Geom.Point(p.x - r * 0.68, y),
        ],
        true,
      )
      g.lineStyle(1.5, CREAM, on ? 0.95 : 0.35)
      g.strokePoints(
        [
          new Phaser.Geom.Point(p.x, y - r),
          new Phaser.Geom.Point(p.x + r * 0.68, y),
          new Phaser.Geom.Point(p.x, y + r),
          new Phaser.Geom.Point(p.x - r * 0.68, y),
        ],
        true,
      )
    }
    for (const wave of this.waves) {
      const p = this.px(wave.target),
        progress = Math.min(1, wave.age / wave.warning)
      const impact = wave.age >= wave.warning
      const r = impact ? 35 + (wave.age - wave.warning) * 30 : 9 + progress * 26
      if (!wave.resolved) {
        g.lineStyle(4, 0x154040, 0.72).strokeCircle(p.x, p.y, 35)
        g.lineStyle(2, CREAM, 0.97).strokeCircle(p.x, p.y, 35)
        for (let n = 0; n < 7; n++) {
          const ang = (n * Math.PI * 2) / 7 + t * 0.65
          const rr = 35 + (1 - progress) * 28
          const x = p.x + Math.cos(ang) * rr,
            y = p.y + Math.sin(ang) * rr
          g.fillStyle(AQUA, 0.48).fillCircle(x, y, 5 + (n % 3))
          g.lineStyle(1.5, CREAM, 0.92).strokeCircle(x, y, 5 + (n % 3))
          g.fillStyle(CREAM, 0.95).fillCircle(x - 1, y - 2, 1.7)
        }
      }
      const c = wave.resolved ? GOLD : AQUA
      // Curved strands carry the eye from the guardian to the gathering ripple.
      if (!wave.resolved && !impact) {
        const source = this.px({ x: 0.5 + Math.sin(t * 0.8) * 0.08, y: 0.15 })
        const bendX = (source.x + p.x) / 2 + Math.sin(t * 2) * 12
        const bendY = (source.y + p.y) / 2 - 18
        g.lineStyle(1.5, AQUA, 0.22 + progress * 0.2)
        let last = source
        for (let k = 1; k <= 12; k++) {
          const u = k / 12,
            v = 1 - u
          const next = {
            x: v * v * source.x + 2 * v * u * bendX + u * u * p.x,
            y: v * v * source.y + 2 * v * u * bendY + u * u * p.y,
          }
          g.lineBetween(last.x, last.y, next.x, next.y)
          if ((k + Math.floor(t * 8)) % 5 === 0) {
            g.fillStyle(CREAM, 0.75).fillCircle(next.x, next.y, 2)
          }
          last = next
        }
      }
      g.fillStyle(c, wave.resolved ? 0.08 : 0.06 + progress * 0.08).fillCircle(p.x, p.y, r)
      g.lineStyle(impact ? 3 : 2, c, 0.65 + progress * 0.3).strokeCircle(p.x, p.y, r)
      g.lineStyle(1, CREAM, 0.65).strokeCircle(p.x, p.y, Math.max(4, r * 0.7))
      for (let k = 0; k < 4; k++) {
        const a = t * 1.8 + (k * Math.PI) / 2
        g.fillStyle(CREAM, 0.8).fillCircle(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 2.5)
      }
    }
    const p = this.px(this.player)
    g.fillStyle(0x193d38, 0.38).fillEllipse(p.x, p.y + 1, 38, 10)
    if (this.flash > 0 || this.dashTime > 0) {
      g.lineStyle(2, GOLD, 0.8).strokeCircle(p.x, p.y - 15, 23 + this.flash * 22)
    }
    const o = this.px({ x: 0.5 + Math.sin(t * 0.8) * 0.08, y: 0.15 + Math.cos(t * 1.1) * 0.025 })
    const waved = this.elapsed - this.lastDeflection < 0.71
    this.otter.setTexture(waved ? 'wave' : 'otter').setPosition(o.x, o.y)
    this.otter.setScale((100 * size) / Math.max(this.otter.width, this.otter.height))
    g.lineStyle(2, 0xdffff3, 0.76).strokeEllipse(
      o.x,
      o.y + this.otter.displayHeight * 0.4,
      94 * size,
      20 * size,
    )
    if (waved && !quiet) {
      const f = (this.elapsed - this.lastDeflection) / 0.71
      for (let l = 0; l < 7; l++) {
        const k = Phaser.Math.Clamp(f - l * 0.037, 0, 1)
        const x = p.x + (o.x - p.x) * k,
          y = p.y + (o.y - p.y) * k - 46 * Math.sin(k * Math.PI)
        g.fillStyle(l % 2 ? GOLD : CREAM, 1 - l * 0.1).fillCircle(x, y, 8 - l * 0.7)
      }
    }
    this.hero.setPosition(p.x, p.y).setDisplaySize(74 * size, 74 * size)
    const step = this.moving ? 1 + (Math.floor(t * 8) % 2) : 0
    let frame =
      this.facing === 1 ? (step ? 3 + step : 3) : this.facing >= 2 ? (step ? 6 + step : 6) : step
    if (this.flash > 0) frame = 9
    this.hero.setFrame(frame).setFlipX(this.facing === 3)
    this.hero.setAlpha(!quiet && this.invulnerable > 0 && Math.floor(t * 12) % 2 ? 0.55 : 1)
  }

  destroy() {
    this.done = true
    this.root.destroy(true)
  }
}
