import Phaser from 'phaser'
import { COMBAT_SECONDS, type CombatResult } from './round'
import { heroSheet, stageFor } from './assets'
import { Duel, attackTip, poolRange, type DuelEvent, cracks } from './duel'
import type { Cue } from './audio'
import type { Bout } from './session'
import layout from '../../art/duel.json' with { type: 'json' }

type Pic = Phaser.GameObjects.Image
const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(n, high))
const smooth = (x: number) => 1 - (1 - clamp(x)) ** 3
const white = 0xfff6ce,
  gold = 0xffdc6d,
  foam = 0x6ff9ff,
  warning = 0xff733b

/** A fixed side view. All actors, including attack poses, register to the
 * stone path. Only projectiles, water and the three seals rise above it. */
export class Rapids {
  private d: Duel
  private root: Phaser.GameObjects.Container
  private stage: Pic
  private floor: Phaser.GameObjects.Graphics
  private sparks: Phaser.GameObjects.Graphics
  private actor: Pic
  private otter: Pic
  private behind: Phaser.GameObjects.Container
  private ahead: Phaser.GameObjects.Container
  private back: Pic[] = []
  private top: Pic[] = []
  private count = [0, 0]
  private w = 0
  private h = 0
  private y = 0
  private heroH = 0
  private otterH = 0
  private bossX = 0
  private previous = ''
  private closed = false

  constructor(
    private scene: Phaser.Scene,
    stats: readonly number[],
    avatar: number,
    private report: (status: Bout) => void,
    private sound: (s: Cue, rate?: number) => void,
    private finish: (won: boolean, combat: CombatResult) => void,
    private reduced: () => boolean,
  ) {
    this.d = new Duel(avatar, stats, this.listen)
    const make = scene.add
    this.root = make.container().setDepth(1000)
    this.stage = make.image(0, 0, stageFor(scene.scale.width, scene.scale.height)).setOrigin(0.5, 0)
    this.floor = make.graphics()
    this.behind = make.container()
    this.ahead = make.container()
    this.actor = make
      .image(0, 0, heroSheet(avatar), 0)
      .setOrigin(0.5, layout.hero.feet / layout.hero.height)
    this.otter = make
      .image(0, 0, 'brindle', 0)
      .setOrigin(0.5, layout.guardian.feet / layout.guardian.height)
    this.sparks = make.graphics()
    this.root.add([this.stage, this.floor, this.behind, this.otter, this.actor, this.ahead, this.sparks])
    this.draw()
    this.publish()
  }

  private listen = (e: DuelEvent) => {
    if (e.kind === 'cast') {
      const fx = ['bow', 'lyre', 'ice', 'slash', 'slash', 'ice'] as const
      this.sound(fx[this.d.avatar], [1, 1, 1.06, 1, 1.28, 0.68][this.d.avatar])
      if (this.d.avatar === 4) this.sound('bow', 0.84)
      if (this.d.avatar === 5) this.sound('rustle', 1.4)
    } else if (e.kind === 'reflect') this.sound('ping', 1.22)
    else if (e.kind === 'seal') this.sound('chirp', 1.07)
    else if (e.kind === 'launch') this.sound('rustle', 1.56)
    else if (e.kind === 'dash') this.sound('step', 1.12)
    else if (e.kind === 'calm') this.sound('lyre', 0.85)
    else if (e.kind === 'spray' || (e.kind === 'hit' && e.current !== 'pool'))
      this.sound('splash', e.x < 0.32 ? 1.3 : 1)
  }
  private publish() {
    const d = this.d
    const status: Bout = {
      remaining: Math.max(0, Math.ceil(COMBAT_SECONDS - d.time)),
      seals: d.seals,
      lives: d.lives,
      cue: d.command,
      hits: d.result.hits,
      canDash: d.dashWait <= 0,
      canAttack: !d.strike && !d.dash && !d.hitStun,
    }
    const key = Object.values(status).join('/')
    if (key !== this.previous) {
      this.previous = key
      this.report(status)
    }
  }

  // Reuse sprites even for the short white-hot impact frames. No allocations
  // or texture decoding on a cast, burst or change of facing.
  private sprite(key: string, index: number, x: number, y: number, size: number, back = false) {
    const bank = back ? this.back : this.top
    const id = this.count[back ? 0 : 1]++
    let im = bank[id]
    if (!im) {
      im = this.scene.add.image(0, 0, key, index)
      bank.push(im)
      const target = back ? this.behind : this.ahead
      target.add(im)
    }
    im.setTexture(key, index)
      .setVisible(true)
      .setPosition(Math.round(x), Math.round(y))
      .setOrigin(0.5)
      .setAlpha(1)
      .setRotation(0)
      .setFlip(false, false)
      .clearTint()
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setDisplaySize(size, size)
    return im
  }
  private glow(x: number, y: number, size: number, ink: number, alpha: number, back = false) {
    this.sprite('riverlight', 0, x, y, size, back)
      .setTint(ink)
      .setAlpha(alpha)
      .setBlendMode(Phaser.BlendModes.ADD)
  }
  private compose() {
    const w = (this.w = this.scene.scale.width),
      h = (this.h = this.scene.scale.height)
    const portrait = stageFor(w, h) === 'duel-tall'
    const p = portrait ? layout.tall : layout.stage
    const scale = Math.max(w / p.width, h / p.height)
    const top = clamp(
      h * (portrait ? 0.665 : 0.743) - p.floor * p.height * scale,
      h - p.height * scale,
      0,
    )
    this.stage
      .setTexture(p.key)
      .setPosition(w / 2, top)
      .setDisplaySize(scale * p.width, scale * p.height)
    this.y = Math.round(top + scale * p.height * p.floor)
    this.heroH = Math.min(h * 0.31, w * (portrait ? 0.222 : 0.176))
    this.otterH = Math.min(h * 0.427, w * (portrait ? 0.288 : 0.267))
    this.bossX = w * (portrait ? 0.235 : 0.225)
  }
  private scenery() {
    const d = this.d,
      g = this.floor,
      quiet = this.reduced(),
      time = quiet ? 0 : d.time
    const w = this.w,
      h = this.h,
      base = this.y,
      H = this.heroH
    // A cool band of reflected river light sets off the warm foreground cels.
    g.fillStyle(0x0a2453, 0.1).fillRect(0, 0, w, h)
    if (!quiet) {
      const spread = Math.min(h * 0.135, H * 0.44)
      for (let i = 0; i < 44; i++) {
        const k = i * 17.47,
          x = (i * 59.78 + Math.sin(time * 0.5 + k) * 12) % w
        const z = Math.sin(k + time * 1.95),
          y = base - (0.12 + ((i * 0.318) % 1) * 0.83) * spread
        g.lineStyle(1.5, i % 4 === 1 ? gold : 0xbeffff, 0.19 + z * 0.15).lineBetween(
          x,
          y,
          x + 8 + 9 * z,
          y,
        )
      }
      for (let i = 0; i < 49; i++) {
        const x = (i * 443.46 + time * (5 + (i % 6) * 2)) % w
        const y = (i * 368.47 + 12 * Math.sin(time + i)) % (h * 0.84)
        g.fillStyle(i % 3 === 0 ? gold : white, 0.43 + 0.35 * Math.sin(i * 13 + time * 2))
        g.fillCircle(x, y, Math.max(1, H * 0.006) * (1 + (i % 3) * 0.46))
      }
    }
    const actorX = (d.strike?.x ?? d.x) * w
    for (const [x, size] of [
      [this.bossX - this.otterH * 0.16, this.otterH * 1.1],
      [actorX, H * 0.62],
    ]) {
      g.fillStyle(0x092027, 0.29).fillEllipse(x, base + 3, size, H * 0.096)
      g.fillStyle(0x051c2b, 0.44).fillEllipse(x, base + 1, size * 0.74, H * 0.052)
    }
    this.glow(this.bossX, base - this.otterH * 0.5, this.otterH * 1.65, foam, 0.22, true)
    this.glow(actorX, base - H * 0.42, H * 1.5, d.style.tint, 0.23, true)
  }
  private actors() {
    const d = this.d,
      H = this.heroH,
      B = this.otterH,
      t = d.threat,
      a = d.strike
    let pose = 0
    if (d.lives === 0 || d.seals === 3) pose = 5
    else if (d.stagger > 0) pose = 4
    else if (t && t.state === 'charge') pose = t.age / t.warning < 0.53 ? 1 : 2
    else if (t && (t.state === 'flight' || t.kind === 'pool') && t.age - t.warning < 0.31) pose = 3
    const x = this.bossX + (pose === 3 ? B * 0.04 : pose === 4 ? -B * 0.035 : 0)
    this.otter
      .setFrame(pose)
      .setPosition(Math.round(x), this.y)
      .setScale(B / 345)
    this.otter.clearTint()
    if (!this.reduced() && d.stagger > 0.3) this.otter.setTintFill(0xfff1ae)
    let frame = 0
    if (d.hitStun > 0) frame = 5
    else if (d.dash > 0) frame = 2
    else if (a) frame = a.age < d.style.draw ? 3 : a.age < d.style.draw + d.style.active * 0.78 ? 4 : 5
    else if (d.moving) frame = Math.floor(d.stride / 0.042) % 2
    const heroX = (a?.x ?? d.x) * this.w
    this.actor
      .setFrame(frame)
      .setPosition(Math.round(heroX), this.y)
      .setScale(H / [268, 269, 278, 260, 262, 268][d.avatar])
    this.actor.clearTint()
    if (d.hitStun > 0) this.actor.setTint(0xffbfa4)
    if (d.dash > 0 && !this.reduced()) {
      const last = d.toasts.find((v) => v.kind === 'dash')
      if (last)
        for (let i = 1; i < 4; i++) {
          const ghost = this.sprite(
            heroSheet(d.avatar),
            2,
            (d.x + (last.x - d.x) * i * 0.24) * this.w,
            this.y,
            H,
            true,
          )
          ghost
            .setOrigin(0.5, layout.hero.feet / layout.hero.height)
            .setScale(this.actor.scaleX)
            .setAlpha(0.24 - (i - 1) * 0.06)
            .setTint(d.style.tint)
        }
    }
    this.seals()
  }
  private seals() {
    const d = this.d,
      size = Math.max(24, this.otterH * 0.178)
    const time = this.reduced() ? 0 : d.time
    const gap = Math.max(size * 1.05, this.otterH * 0.235)
    for (let i = d.seals; i < 3; i++) {
      const x = this.bossX + gap * (i - 1)
      const y = this.y - this.otterH * (i === 1 ? 1.175 : 1.105) + Math.sin(time * 2.6 + i) * size * 0.055
      const selected = i === d.seals
      this.glow(x, y, size * 1.9, gold, selected ? 0.78 : 0.29, true)
      this.sprite('currents', 3, x, y, selected ? size : size * 0.8).setAlpha(selected ? 1 : 0.8)
      const progress = i === 0 ? d.result.hits : d.result.hits - cracks[i - 1]
      if (selected)
        for (let k = 0; k < 3; k++) {
          const cx = x + (k - 1) * size * 0.205,
            cy = y + size * 0.57
          this.sparks.fillStyle(0x302238, 0.94).fillCircle(cx, cy, Math.max(3, size * 0.098))
          this.sparks
            .fillStyle(k < progress ? 0xffea70 : 0x816b5e)
            .fillCircle(cx, cy, Math.max(1.8, size * 0.062))
        }
    }
  }
  private current() {
    const d = this.d,
      t = d.threat
    if (!t || t.state === 'done') return
    const w = this.w,
      base = this.y,
      H = this.heroH,
      x = t.x * w,
      time = this.reduced() ? 0 : d.time
    const charge = clamp(t.age / t.warning)
    if (t.kind === 'pool') {
      const radius = poolRange * w
      const g = this.floor
      g.fillStyle(0xef492e, 0.36).fillEllipse(x, base - 3, radius * 2.15, H * 0.23)
      g.lineStyle(Math.max(2, H * 0.019), warning, 0.89).strokeEllipse(x, base - 2, radius * 2, H * 0.22)
      g.lineStyle(2, white, 0.98).strokeEllipse(
        x,
        base - 2,
        radius * 2 * (1 - charge * 0.94),
        H * 0.22 * (1 - charge * 0.94),
      )
      for (let i = 0; i < 12; i++) {
        const phase = (time * 2.27 + i * 0.37) % 1,
          xx = x + Math.sin(i * 828.2) * radius * 0.96
        g.lineStyle(1.8, 0xffc965, 0.92 - phase * 0.8).lineBetween(
          xx,
          base - 6 - phase * H * 0.39,
          xx,
          base - 15 - phase * H * 0.39,
        )
      }
      this.glow(x, base - 12, Math.min(radius * 2, H * 0.85), warning, 0.5, true)
      return
    }
    const wave = t.kind === 'wave'
    const returned = t.state === 'returned'
    const size = H * (wave ? 0.92 : 0.49) * (t.state === 'charge' ? 0.2 + 0.8 * smooth(charge) : 1)
    const y = base - H * (wave ? 0.31 : 0.53) + Math.sin(time * 8) * H * 0.016
    const pos = x + (wave ? size * (returned ? 0.19 : -0.19) : 0)
    this.glow(pos, y, size * 1.65, returned ? gold : foam, 0.69)
    if (t.state === 'charge') {
      for (let n = 0; n < 2; n++)
        this.sparks
          .lineStyle(n + 1, n ? foam : white, 0.9)
          .strokeCircle(x, y, H * (0.35 - 0.23 * charge) + n * 6)
    } else if (!this.reduced()) {
      for (let n = 1; n < 16; n++) {
        const tailX = pos + size * (returned ? 1 : -1) * (0.25 + n * 0.045)
        const tailY = y + Math.sin(time * 15 + n * 17) * size * 0.22
        this.sparks
          .fillStyle(returned ? gold : foam, 1 - n / 17)
          .fillCircle(tailX, tailY, 1 + size * 0.023 * (n % 3))
      }
    }
    const effect = this.sprite('currents', wave ? 1 : 0, pos, y, size)
    if (returned) effect.setFlipX(true).setTint(0xffe3bc)
    if (!wave) effect.setRotation(time * (returned ? -2.3 : 1.8))
  }
  private attack() {
    const d = this.d,
      a = d.strike
    if (!a) return
    const style = d.style,
      H = this.heroH,
      hand = a.x * this.w - H * 0.28
    const y = this.y - H * [0.57, 0.58, 0.51, 0.47, 0.51, 0.59][d.avatar]
    if (a.age < style.draw) {
      const k = clamp(a.age / style.draw)
      this.glow(hand, y, H * (0.34 + 0.56 * k), style.tint, 0.68)
      if (!this.reduced())
        for (let i = 0; i < 7; i++) {
          const angle = (i * 6.28) / 7 + d.time * 3
          const r = H * (1 - k * 0.88)
          this.sparks
            .fillStyle(white, 0.83)
            .fillCircle(hand + Math.cos(angle) * r, y + Math.sin(angle) * r, 3.4)
        }
      return
    }
    const k = (a.age - style.draw) / style.active
    if (k > 1) return
    const tip = attackTip(d, a) * this.w
    const scale = [0.84, 1.05, 1.05, 1.34, 0.97, 1.03][d.avatar] * (d.power ? 1.17 : 1)
    const size = H * scale * (0.58 + 0.42 * smooth(k * 3))
    const x = d.avatar === 3 ? tip + size * 0.27 : Math.min(tip + size * 0.38, hand - size * 0.23)
    const opacity = clamp((1 - k) * 4.5)
    this.glow(tip + size * 0.22, y, size * 1.14, style.tint, opacity * 0.73)
    if (!this.reduced() && d.avatar === 3) {
      this.sprite('currents', 5, x + size * 0.14, y - H * 0.07, size * 0.94)
        .setRotation(-0.35 + k * 0.56)
        .setAlpha(opacity * 0.72)
    }
    const projectile = this.sprite('skills', d.avatar, x, y, size)
    projectile.setAlpha(opacity)
    if (d.avatar === 3) projectile.setRotation(-0.62 + k * 1.07)
    if (!this.reduced()) {
      const stroke = this.sparks
      for (let i = 0; i < 12; i++) {
        const phase = (k + i * 0.17) % 1
        const p = tip + (hand - tip) * phase
        const cy = y + Math.sin(i * 6.04 + i * 13) * H * 0.127 * (phase + 0.45)
        stroke
          .lineStyle(1.4 + (i % 3), i % 4 ? style.tint : white, opacity * 0.82 * (1 - phase))
          .lineBetween(p, cy, p + size * 0.13, cy + (phase - 0.5) * 5)
      }
    }
  }
  private bursts() {
    const d = this.d,
      H = this.heroH,
      quiet = this.reduced(),
      g = this.sparks
    for (const e of d.toasts) {
      const k = clamp(e.age / 0.54),
        x = e.x * this.w
      if (e.kind === 'spray') {
        const up = smooth(k * 3)
        const size = H * 1.43 * (0.32 + 0.68 * up)
        this.sprite('currents', 2, x, this.y - size / 2, size).setAlpha(clamp((1 - k) * 2.65))
      }
      if (['cast', 'dash', 'launch'].includes(e.kind)) continue
      const cracked = e.kind === 'seal',
        right = e.x > 0.38
      const pos = cracked ? this.bossX + Math.max(25, this.otterH * 0.235) * (d.seals - 2) : x
      const y = cracked ? this.y - this.otterH * 1.1 : this.y - H * (e.kind === 'dodge' ? 0.06 : 0.48)
      const ink =
        e.kind === 'dodge' || e.kind === 'calm'
          ? foam
          : cracked
            ? gold
            : e.kind === 'hit' && right
              ? warning
              : d.style.tint
      const fade = 1 - k
      if (e.kind !== 'dodge') {
        if (k < 0.55)
          this.sprite('currents', 4, pos, y, H * (0.45 + smooth(k * 2) * 0.62)).setAlpha(
            quiet ? fade * 0.46 : 1 - k / 0.55,
          )
        this.glow(pos, y, H * 1.22, ink, 0.41 * fade)
      }
      if (quiet || k >= 1) continue
      const r = H * (0.13 + smooth(k) * 0.64)
      g.lineStyle(Math.max(1, fade * 4), ink, fade * 0.9).strokeCircle(pos, y, r * 0.76)
      for (let i = 0; i < (cracked ? 23 : 14); i++) {
        const a = i * 2.4,
          distance = r * (0.62 + (i % 5) * 0.15)
        const sx = pos + Math.cos(a) * distance,
          sy = y + Math.sin(a) * distance + H * k * k * 0.3
        g.lineStyle(Math.max(1, fade * ((i % 4) + 2)), i % 3 ? ink : white, fade).lineBetween(
          sx,
          sy,
          sx + Math.cos(a) * r * 0.16,
          sy + Math.sin(a) * r * 0.16,
        )
      }
    }
  }
  draw() {
    this.compose()
    this.count.fill(0)
    this.floor.clear()
    this.sparks.clear()
    this.scenery()
    this.actors()
    this.current()
    this.attack()
    this.bursts()
    for (let i = this.count[0]; i < this.back.length; i++) this.back[i].setVisible(false)
    for (let i = this.count[1]; i < this.top.length; i++) this.top[i].setVisible(false)
  }
  update(dt: number, x: number, action: boolean, dash: boolean) {
    if (this.closed) return
    this.d.update(dt / 1000, x, action, dash)
    this.draw()
    this.publish()
    if (this.d.done) {
      this.closed = true
      this.finish(this.d.won, { ...this.d.result })
    }
  }
  destroy() {
    this.root.destroy(true)
  }
}
