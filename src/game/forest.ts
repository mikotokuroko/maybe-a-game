import Phaser from 'phaser'
import {
  background,
  decodedBackground,
  battleKeys,
  warmDuel,
  type Artwork,
  type Landscape,
} from './assets'
import duel from '../../art/duel.json' with { type: 'json' }
import layers from '../../art/maps/foliage.json' with { type: 'json' }
import { Rapids } from './Rapids'
import {
  endRide,
  state,
  run,
  story,
  input,
  put,
  persist,
  release,
  blocked,
  startClock,
  fetchFlowers,
  type Mode,
} from './session'
import { battleEnd, guardian, interact, guide, targets, type Target } from './encounters'
import { map, path, walkable, dist, contains, waypoint, type Zone, type XY } from './world'
import { cue } from './audio'
import { heroFrameSize, renderRatio, zoomFor, footDepth, covers, eyelids } from './camera'
import { type Story } from '../shared/story'
import type { Journey } from '../shared/saves'

type Pic = Phaser.GameObjects.Image
const PALETTE = { light: 0xfff4d6, blue: 0x79fff9, gold: 0xffd781, pink: 0xffbde6 }
type Prop = [string, number, number, number]
const scenery = layers as unknown as Record<Zone, { accents: Prop[]; foreground: Prop[] }>
const flowerSlots: XY[] = [
  [375, 620],
  [339, 612],
  [423, 551],
  [505, 552],
  [545, 532],
  [608, 525],
  [783, 553],
  [860, 543],
  [983, 539],
  [1034, 543],
  [1097, 523],
]
export class Forest extends Phaser.Scene {
  private zone?: Zone
  private last?: Mode
  private signature = ''
  private actor?: Pic
  private friend?: Pic
  private shadow?: Phaser.GameObjects.Ellipse
  private moth?: Pic
  private round?: Rapids
  private effects!: Phaser.GameObjects.Graphics
  private under!: Phaser.GameObjects.Graphics
  private things: Target[] = []
  private foliage: Pic[] = []
  private flowers = new Map<string, Pic>()
  private flies: Pic[] = []
  private water: XY[] = []
  private walk: XY[] = []
  private interactAt?: string
  private compass?: { id: string; p: XY }
  private strides = 0
  private timeSinceSave = 0
  private timeStep = 0
  private moved = false
  private elapsed = 0
  private et = 0
  private shot = -1
  private vessel?: Pic
  private rim?: Pic
  private eyes?: Phaser.GameObjects.Graphics
  private auras: { subject: Pic; glow: Pic; opacity: number }[] = []
  private lastMotion = 0
  private mini?: Pic
  private artChanged = 0
  private stopWalk = () => {
    this.walk = []
    this.interactAt = undefined
  }
  private pending = new Set<Landscape>()
  constructor(
    private art: Artwork,
    private density: () => number,
  ) {
    super('Forest')
  }
  private texture(key: Landscape, image: HTMLImageElement) {
    if (this.textures.exists(key)) return
    if (key === 'brindle' || (key.startsWith('duel-') && key !== 'duel-tall')) {
      const { width, height } = key === 'brindle' ? duel.guardian : duel.hero
      this.textures.addSpriteSheet(key, image, { frameWidth: width, frameHeight: height })
    } else if (key === 'currents' || key === 'skills') {
      this.textures.addSpriteSheet(key, image, {
        frameWidth: duel.effects.size,
        frameHeight: duel.effects.size,
      })
    } else this.textures.addImage(key, image)
  }
  private available(key: Landscape) {
    if (this.textures.exists(key)) return true
    if (this.pending.has(key) || state().missingArt) return false
    // A prefetched location can change in this frame without a loading flash.
    const cached = decodedBackground(key)
    if (cached) {
      this.texture(key, cached)
      return true
    }
    this.pending.add(key)
    void background(key)
      .then((image) => {
        if (this.sys.isActive()) this.texture(key, image)
      })
      .catch(() => put({ missingArt: true }))
      .finally(() => this.pending.delete(key))
    return false
  }
  private readyFor(mode: Mode, j: Journey, s: Story) {
    if (mode === 'fight')
      return battleKeys(j.avatar, this.scale.width, this.scale.height)
        .map((key) => this.available(key))
        .every(Boolean)
    if (mode !== 'ride') return this.available(j.zone)
    if (!this.available('spring')) return false
    if (s.ending === '05') return this.available('passage')
    if (s.ending !== '01' && s.ending !== '04') return true
    return (
      this.available('rapids') &&
      this.available(s.route === 'follow' ? 'lily' : 'meadow') &&
      this.available('arrival')
    )
  }
  create() {
    for (const [name, image] of Object.entries(this.art)) {
      if (name.startsWith('hero'))
        this.textures.addSpriteSheet(name, image, { frameWidth: 204, frameHeight: 204 })
      else if (!name.startsWith('pose')) this.textures.addImage(name, image)
    }
    const aura = this.textures.createCanvas('riverlight', 96, 96)
    if (aura) {
      const g = aura.context,
        glow = g.createRadialGradient(48, 48, 0, 48, 48, 48)
      glow.addColorStop(0, '#fffbd8')
      glow.addColorStop(0.35, '#ffefb88c')
      glow.addColorStop(1, '#fff7bd00')
      g.fillStyle = glow
      g.fillRect(0, 0, 96, 96)
      aura.refresh()
    }
    fetchFlowers()
    input.stop = this.stopWalk
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (blocked() || state().mode !== 'play' || !this.zone) return
      if (state().destination) release()
      const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
      const pin = this.compass
      const marked =
        pin && dist(pin.p, [p.x, p.y]) < 34 ? this.things.find((t) => t.id === pin.id) : undefined
      const clicked =
        marked ||
        this.things
          .filter(
            (t) =>
              Math.abs(t.p[0] - p.x) < Math.max(50, (t.size || 0) * 0.65) &&
              p.y <= t.p[1] + 34 &&
              p.y >= t.p[1] - Math.max(90, (t.size || 0) + 32),
          )
          .sort((a, b) => dist(a.p, [p.x, p.y + 22]) - dist(b.p, [p.x, p.y + 22]))[0]
      this.travel(clicked?.p || [p.x, p.y], clicked?.id)
    })
  }
  private travel(to: XY, id?: string) {
    if (!this.zone || blocked()) return
    this.stopWalk()
    if (id && dist(to, run().pos) <= 110) {
      interact(id)
      return
    }
    this.walk = path(this.zone, run().pos, to, story())
    this.interactAt = id
  }
  private wipe() {
    this.round?.destroy()
    this.round = undefined
    this.children.removeAll(true)
    this.friend = this.actor = this.moth = this.vessel = this.rim = this.mini = undefined
    this.eyes = undefined
    this.foliage = []
    this.auras = []
    this.flowers.clear()
    this.flies = []
    this.water = []
    this.things = []
    this.compass = undefined
    this.shadow = undefined
  }
  private pic(name: string, x: number, y: number, size: number, d = y) {
    const im = this.add.image(Math.round(x), Math.round(y), name).setOrigin(0.5, 1).setDepth(d)
    im.setScale(size / Math.max(im.width, im.height))
    return im
  }
  private glow(subject: Pic, size: number, opacity = 0.29) {
    const glow = this.add
      .image(subject.x, subject.y, 'riverlight')
      .setDisplaySize(size, size)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(subject.depth - 0.1)
    this.auras.push({ subject, glow, opacity })
  }
  private player(j: Journey) {
    this.actor = this.add
      .image(...j.pos, 'hero' + j.avatar, 0)
      .setOrigin(0.5, 186 / 204)
      .setDisplaySize(heroFrameSize, heroFrameSize)
    this.shadow = this.add.ellipse(...j.pos, 58, 14, 0x132535, 0.3)
    this.eyes = this.add.graphics()
  }
  private landscape(zone: Zone, s: Story) {
    const open = zone === 'spring' && s.ending === '05' && this.shot === 2
    this.add
      .image(0, 0, open ? 'passage' : zone)
      .setOrigin(0)
      .setDisplaySize(1536, 1024)
      .setDepth(-10)
    this.under = this.add.graphics().setDepth(-3)
    this.effects = this.add.graphics().setDepth(1800)
    const water = map[zone].water
    for (let k = 0; k < 1600 && this.water.length < 65; k++) {
      const p: XY = [((k * 73 + 17) % 1511) + 8, ((k * 107 + 31) % 989) + 12]
      if (water.some((w) => contains(...p, w))) this.water.push(p)
    }
    for (const [art, x, y, size] of scenery[zone].accents) {
      // The lower ford belongs under the player's feet, even at its north edge.
      if (art === 'ford') this.pic(art, x, y, size, 1)
      else this.foliage.push(this.pic(art, x, y, size))
    }
    for (const [i, [art, x, y, size]] of scenery[zone].foreground.entries()) {
      const im = this.pic(art, x, y, size, 1510 + i)
      im.setFlipX(i % 2 === 0).setScrollFactor(0.963)
      this.foliage.push(im)
    }
    const play = state().mode === 'play',
      trial = state().dialog?.challenge
    if (zone === 'lily' && !s.crossing && !trial && s.seen.has('planks1')) {
      for (let i = 0; i < (s.seen.has('planks2') ? 2 : 1); i++)
        this.pic('plank', 624 + i * 142, 469, 148, 2)
          .setOrigin(0.5)
          .setDisplaySize(148, 75)
    }
    if (zone === 'lily' && (s.crossing || trial)) {
      const key = (
        { planks: 'plank', stones: 'stone', lilies: 'pad', turtles: 'turtle', log: 'log' } as const
      )[s.crossing || trial?.method || 'stones']
      const n = key === 'plank' ? 3 : key === 'log' ? 1 : 5
      for (let i = 0; i < n; i++) {
        const x = 553 + ((i + 0.5) * 425) / n
        const tile = this.pic(key, x, 500, 99, play ? 2 : 1460)
        if (key === 'plank') tile.setOrigin(0.5).setPosition(x, 469).setDisplaySize(148, 75)
        if (key === 'log') tile.setDisplaySize(443, 102).setPosition(x, 512)
        if (key === 'pad' || key === 'turtle') this.flowers.set('cross' + i, tile)
        if (trial) {
          if (key === 'log')
            tile
              .setDisplaySize((443 * (trial.step + 1)) / trial.total, 102)
              .setOrigin(0, 1)
              .setPosition(549, 512)
          else if (i >= Math.ceil((n * trial.step) / trial.total))
            tile.setAlpha(i === Math.ceil((n * trial.step) / trial.total) ? 0.7 : 0.23)
        }
      }
    }
    if ((zone === 'spring' && s.letter === 'leave') || (zone === 'village' && s.seen.has('wish'))) {
      for (let i = 0; i < 7; i++) this.pic('light', 230 + i * 164, 272 + Math.sin(i) * 83, 40)
    }
    if (play && zone === 'spring' && s.boat === 'give' && !state().dialog?.memory) {
      this.pic('boat', 952, 505, 145)
      this.pic('mice', 945, 473, 73, 550)
    }
    if (play && zone === 'meadow' && s.boat === 'give') {
      this.pic('boat', 1357, 504, 142)
      this.pic('mice', 1351, 470, 77, 505)
    }
    if (zone === 'meadow' && s.letter === 'leave') this.pic('fairy', 875, 363, 70)
    if (zone === 'meadow' && s.letter === 'read') this.pic('letter', 867, 282, 52)
    if (zone === 'grove' && s.seen.has('frog')) this.pic('berries', 1183, 522, 44)
    if (zone === 'orchard' && s.letter === 'leave')
      for (let i = 0; i < 9; i++)
        this.pic('light', 235 + i * 48, 444 - Math.sin(i * 0.19) * 80 + (i % 2) * 16, 20)
    if (zone === 'hollow' && s.seen.has('trio'))
      for (let i = 0; i < 5; i++) this.pic('light', 756 + i * 72, 452 - Math.sin(i) * 50, 39)
    if (play && zone === 'rapids' && s.guardian === 'skip') this.pic('wave', 921, 519, 124)
    if (s.curiosity >= 3) this.pic('butterfly', 566, 401, 46)
    if (s.kindness >= 2) this.pic('finch', 823, 387, 54)
    if (s.seen.has('home') && ['meadow', 'spring', 'lily', 'arrival'].includes(zone)) {
      for (let i = 0; i < (zone === 'meadow' ? 32 : 9); i++)
        this.flies.push(this.pic('butterfly', 300, 300, 26 + (i % 4) * 6, 1380))
    }
    if (play && zone === 'spring' && state().dialog?.memory) {
      this.mini = this.add
        .image(693, 443, 'hero' + run().avatar, 9)
        .setDisplaySize(106, 106)
        .setDepth(301)
        .setAlpha(0.95)
      this.pic('boat', 778, 485, 116, 320)
      this.pic('shy', 784, 441, 57, 333)
    }
  }
  private build(j: Journey, s: Story) {
    const changingPlace = !!this.zone && this.zone !== j.zone && this.last === 'play'
    const changed = this.zone !== j.zone || this.last !== 'play'
    this.wipe()
    this.zone = j.zone
    if (changed && (j.zone === 'rapids' || j.zone === 'meadow')) warmDuel(j.avatar)
    this.landscape(j.zone, s)
    this.player(j)
    if (changed) {
      this.stopWalk()
      if (changingPlace && !state().pref.reduced) this.cameras.main.fadeIn(270, 10, 40, 40)
    }
    this.things = targets(j.zone, s)
    const alone = s.route === 'orchard' && !matchesReady(j, s) && !['arrival', 'grove'].includes(j.zone)
    if (s.seen.has('note') && !alone) {
      this.friend = this.pic('spirit', ...j.companion, 64, 999)
      this.glow(this.friend, 115, 0.28)
    }
    if (j.zone === 'meadow' && s.seen.has('moth') && !s.seen.has('home'))
      this.moth = this.pic('wings', j.pos[0] - 50, j.pos[1] - 69, 71, 1200)
    this.artChanged = this.elapsed
    for (const t of this.things) {
      const [x, y] = t.p
      if (t.art) {
        const im = this.pic(t.art, x, y, t.size ?? 68)
        if (t.id.startsWith('to-')) {
          im.setFlipX(x < 700)
        }
        if (t.id === 'snail' && s.seen.has('snail')) im.setPosition(x + 54, y - 42)
        if (
          ['save', 'light', 'moonflower', 'fairy', 'boat'].includes(t.id) ||
          ['light', 'moonflower', 'boat', 'fairy'].includes(t.art)
        )
          this.glow(im, t.id === 'note' ? 156 : 114)
        this.flowers.set(t.id, im)
      }
    }
  }
  private flourish(t: number, s: Story) {
    const fx = this.effects,
      base = this.under,
      quiet = state().pref.reduced
    fx.clear()
    base.clear()
    if (!quiet) {
      for (const [i, [x, y]] of this.water.entries()) {
        const v = t * 0.0012 + i * 91
        base
          .lineStyle(2, 0xcafff9, 0.22 + 0.17 * Math.sin(v))
          .lineBetween(
            x + Math.sin(v) * 12,
            y + Math.sin(v * 1.4) * 6,
            x + 14 + Math.sin(v) * 17,
            y + Math.sin(v * 1.4) * 6,
          )
      }
      for (let i = 0; i < 84; i++) {
        const x = (i * 139.9 + t * (0.009 + 0.003 * (i % 4))) % 1536
        const y = ((i * 173.5 + Math.sin(i + t * 0.0011) * 19 + t * 0.012) % 1070) - 23
        fx.fillStyle(i % 5 === 1 ? PALETTE.pink : PALETTE.light, 0.45 + 0.34 * Math.sin(i + t * 0.002))
        if (i % 5 === 1) fx.fillEllipse(x, y, 8, 4)
        else fx.fillCircle(x, y, 1 + (i % 3))
      }
      if (this.zone && ['arrival', 'grove', 'orchard', 'meadow'].includes(this.zone))
        for (let i = 0; i < 5; i++) {
          const x = 150 + i * 213 + Math.sin(t * 0.00025 + i) * 46
          fx.fillStyle(0xffefb4, 0.032 + 0.012 * Math.sin(i + t * 0.0004))
          fx.fillPoints(
            [
              { x, y: 0 },
              { x: x + 53 + i * 4, y: 0 },
              { x: x - 343, y: 1024 },
              { x: x - 472, y: 1024 },
            ],
            true,
          )
        }
    }
    this.flies.forEach((f, i) => {
      const time = quiet ? 0 : t * 0.001,
        age = (this.elapsed - this.artChanged) / 1000
      const spread = quiet || this.zone !== 'meadow' ? 1 : Math.min(1, age * 0.59)
      f.setPosition(
        944 + (Math.sin(time * 0.65 + i * 7) * 496 - 137) * spread,
        413 + (Math.cos(i * 37.27 + time * 0.7) * 343 + 59) * spread,
      )
      f.setFlipX(Math.sin(time * 8 + i) > 0)
      f.alpha = 0.83
      f.setScale(
        (0.37 + (i % 3) * 0.1) * (quiet ? 1 : 0.5 + 0.5 * Math.abs(Math.sin(time * 7 + i))),
        0.48 + (i % 3) * 0.09,
      )
    })
    for (const { subject, glow, opacity } of this.auras) {
      const cy = subject.y - subject.displayHeight * 0.47
      glow
        .setPosition(subject.x, cy)
        .setDepth(subject.depth - 0.1)
        .setVisible(subject.visible)
      glow.setAlpha(opacity * (quiet ? 1 : 1 + 0.16 * Math.sin(t * 0.0026 + subject.x)))
    }
    if (this.mini) {
      const ray = quiet ? 0 : Math.sin(t * 0.002)
      base.fillStyle(0xffeda2, 0.15).fillEllipse(749, 453, 331, 119)
      for (let n = 0; n < 3; n++)
        base
          .lineStyle(3, 0xfffadc, 0.85 - n * 0.24)
          .strokeEllipse(749, 454, 261 + ray * 19 + n * 37, 86 + n * 20 + ray * 9)
    }
    if (state().mode === 'ride') return
    const destination = state().destination
    const focus = (destination && waypoint(run().zone, destination)) || guide(run(), s)
    this.compass = undefined
    for (const {
      id,
      p: [x, y],
      size,
    } of this.things) {
      const im = this.flowers.get(id),
        near = state().near === id,
        bob = quiet ? 0 : Math.sin(t * 0.0038 + x) * 5
      if (im && (['moth', 'wish', 'note', 'echo'].includes(id) || id.startsWith('light'))) im.y = y + bob
      if (im && id === 'note') {
        im.x =
          x + (quiet ? 0 : Math.max(0, 1 - (t - this.artChanged) / 1600) * 104 + Math.sin(t * 0.002) * 6)
        const f = quiet ? 0.45 : (t % 1800) / 1800
        base.lineStyle(2, 0xcafefb, 0.7 * (1 - f)).strokeEllipse(im.x, im.y - 2, 83 + 58 * f, 20 + 22 * f)
      }
      if (im && id === 'moth') im.setTexture(!quiet && t % 510 > 266 ? 'wings' : 'moth')
      if (im && id === 'guardian') im.setTexture(!quiet && t % 3130 > 2160 ? 'wave' : 'otter')
      if (im && id === 'save') {
        const active = Date.now() - state().flash
        if (active < 2000 && !quiet) {
          im.setScale((40 + 24 * Math.min(1, active / 610)) / Math.max(im.width, im.height))
          base
            .lineStyle(3, 0xfff9b6, 1 - active / 2000)
            .strokeEllipse(x, y, 50 + active / 11, 20 + active / 19)
        }
      }
      if (near && !id.startsWith('to-')) {
        base.lineStyle(2, PALETTE.gold, 0.79).strokeEllipse(x, y, 66 + bob, 20 + bob * 0.38)
      }
      if (id === focus && !state().dialog) {
        // Use a pin silhouette to distinguish the objective from collectible
        // lights. If a low camera would cut it off, pin beside the subject.
        const rect = this.cameras.main.worldView
        const cx = im?.x ?? x,
          height = im?.displayHeight || size || 52
        const top = y - height - 30 + bob
        const high = top < rect.top + 24
        const side = (im?.displayWidth || size || 64) * 0.46 + 20
        const px = high ? cx + (cx > rect.centerX ? -side : side) : cx
        const py = high ? Math.max(rect.top + 23, y - height * 0.55 + bob) : top
        this.compass = { id, p: [px, py] }
        const r = quiet ? 12.5 : 12.5 + Math.sin(t / 290)
        const jewel = Array.from({ length: 8 }, (_, n) => {
          const rad = n % 2 ? r * 0.38 : r
          return {
            x: px + Math.cos((n * Math.PI) / 4) * rad,
            y: py + Math.sin((n * Math.PI) / 4) * rad * 1.12,
          }
        })
        fx.fillStyle(0x103932, 0.96)
          .fillTriangle(px - 12, py + 11, px + 12, py + 11, px, py + 28)
          .fillCircle(px, py, 18)
        fx.lineStyle(2, 0xffefaa)
          .strokeCircle(px, py, 17)
          .fillStyle(0xffda62)
          .fillPoints(jewel, true)
          .fillStyle(0xfffee4)
          .fillCircle(px, py, 3)
      }
      if (!im && !id.startsWith('to-')) {
        base.lineStyle(2, 0xd2fff5, 0.73).strokeEllipse(x, y, 45 + bob, 19)
        if (id === 'fork' || id === 'bridge' || id === 'reflection')
          base.lineStyle(2, 0xffe5ab, 0.6).strokeEllipse(x, y, 89 + bob, 34)
      }
      if (id.startsWith('light')) base.fillStyle(PALETTE.gold, 0.16).fillCircle(x, y - 19, 31 + bob)
      if (['share', 'rest', 'shade', 'echo', 'wait'].includes(id) && im) {
        base.lineStyle(2, PALETTE.blue, 0.82).strokeEllipse(x, y, 61 + bob, 19)
        fx.fillStyle(PALETTE.blue, 0.94).fillCircle(x + 12, y - 54 - bob, 4)
      }
    }
    for (const [key, im] of this.flowers)
      if (key.startsWith('cross')) im.y = 500 + (quiet ? 0 : Math.sin(t * 0.003 + im.x) * 4)
  }
  private followFriend(j: Journey, s: Story, t: number, dt: number) {
    const [x, y] = j.pos,
      quiet = state().pref.reduced
    if (this.friend) {
      const chosen = state().destination
      const id = (chosen && waypoint(j.zone, chosen)) || guide(j, s)
      const target = this.things.find((v) => v.id === id)
      const [gx, gy] = target?.p ?? [x + 65, y - 29]
      const distance = Math.hypot(gx - x, gy - y) || 1
      const step = Math.min(distance, 158)
      const lead: XY =
        distance < 98
          ? [x + 58, y - 35]
          : [x + ((gx - x) * step) / distance, y + ((gy - y) * step) / distance - 36]
      const ease = 1 - Math.exp(-dt / 330)
      const p = j.companion,
        far = dist(p, lead) > 39
      p[0] += (lead[0] - p[0]) * ease
      p[1] += (lead[1] - p[1]) * ease
      const hop = quiet ? 0 : Math.abs(Math.sin(t * (far ? 0.009 : 0.0036))) * (far ? 25 : 8)
      this.friend
        .setPosition(Math.round(p[0]), Math.round(p[1] - hop))
        .setFlipX((far ? lead[0] : x) > p[0])
        .setDepth(p[1] + 85)
      this.friend.setTexture(
        state().pose === 'cheer' || far ? 'bound' : state().dialog?.icon === 'shy' ? 'shy' : 'spirit',
      )
      this.friend.setScale(70 / Math.max(this.friend.width, this.friend.height))
      this.under.fillStyle(PALETTE.blue, 0.11).fillCircle(p[0], p[1] - 29 - hop, 38)
      for (let k = 1; k < 6; k++)
        this.under
          .fillStyle(PALETTE.blue, 0.7 - k * 0.1)
          .fillCircle(
            p[0] + (this.friend.flipX ? -1 : 1) * (16 + k * 8),
            p[1] - 8 - hop + Math.sin(k + t * 0.003) * 5,
            5 - 0.56 * k,
          )
    }
    if (this.moth) {
      const close = this.things.find(
        (v) => ['blue', 'gold', 'rose'].includes(v.id) && dist(v.p, j.pos) < 179,
      )
      const right = close?.id === 'blue',
        speed = right ? 0.017 : 0.006
      const a = right ? 114 : close ? 32 : 76
      this.moth.setTexture(
        !right && close ? 'wings' : quiet || Math.sin(t * speed) < 0 ? 'moth' : 'wings',
      )
      this.moth.setPosition(x - 55, y - a - (quiet ? 0 : 9 * Math.sin(t * 0.005)))
      this.moth.setScale((right ? 82 : 63) / Math.max(this.moth.width, this.moth.height))
      this.moth.setAlpha(right ? 1 : close ? 0.61 : 0.9)
      if (right) {
        this.under.fillStyle(0x59ffff, 0.34).fillCircle(x - 55, y - 142, 64)
        this.effects.lineStyle(3, 0xb1fff8, 0.9).strokeCircle(close!.p[0], close!.p[1] - 45, 68)
      }
    }
  }
  private move(j: Journey, s: Story, dt: number, dx: number, dy: number) {
    const pos = j.pos
    const destination = state().destination
    if (dx || dy) {
      this.stopWalk()
      if (destination) put({ destination: undefined })
    } else if (destination && !this.walk.length && !this.interactAt) {
      const id = waypoint(j.zone, destination)
      const target = this.things.find((t) => t.id === id)
      if (!target) put({ destination: undefined })
      else {
        this.travel(target.p, target.id)
        if (j !== run() || blocked()) return
      }
    }
    const speed =
      ((input.run || input.keys.has('ShiftLeft') || input.keys.has('ShiftRight')
        ? s.stats[2] === 4
          ? 354
          : 302
        : 193) *
        dt) /
      1000
    const p = this.walk[0]
    if (p) {
      dx = p[0] - pos[0]
      dy = p[1] - pos[1]
      if (Math.hypot(dx, dy) <= speed + 1) {
        this.walk.shift()
        if (walkable(j.zone, ...p, s)) j.pos = [...p]
        dx = dy = 0
      }
    }
    const length = Math.hypot(dx, dy)
    this.moved = false
    if (length > 0.1) {
      const [x, y] = pos,
        mx = (speed * dx) / length,
        my = (speed * dy) / length
      if (walkable(j.zone, x + mx, y + my, s)) {
        pos[0] += mx
        pos[1] += my
      } else if (walkable(j.zone, x + mx, y, s)) pos[0] += mx
      else if (walkable(j.zone, x, y + my, s)) pos[1] += my
      else this.stopWalk()
      j.facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? -6 : 6) : dy < 0 ? 3 : 0
      this.moved = pos[0] !== x || pos[1] !== y
      if (this.moved) {
        this.strides += speed
        this.timeSinceSave += dt
        if (this.timeSinceSave > 450) {
          this.timeSinceSave = 0
          persist()
        }
        if (this.strides - this.timeStep > 73) {
          cue('step')
          this.timeStep = this.strides
        }
      }
    } else if (this.timeSinceSave) {
      persist()
      this.timeSinceSave = 0
    }
    const near = this.things
      .filter((v) => dist(v.p, j.pos) < 122)
      .sort((a, b) => dist(a.p, j.pos) - dist(b.p, j.pos))[0]?.id
    if (near !== state().near) put({ near })
    // Walking directly into a passage crosses it. A tap on an unrelated
    // item or an automated walk past the sign still honours its own target.
    if (!this.interactAt && this.moved && near?.startsWith('to-')) {
      const doorway = map[j.zone].exits[near.slice(3) as Zone]!
      if (dist(doorway, j.pos) <= 54) {
        interact(near)
        return
      }
    }
    if (this.interactAt) {
      const target = this.things.find((v) => v.id === this.interactAt)
      if (target && dist(target.p, j.pos) < (this.walk.length ? 98 : 122)) {
        this.stopWalk()
        interact(target.id)
      } else if (!this.walk.length) {
        this.stopWalk()
        if (destination) put({ destination: undefined })
      }
    }
  }
  private lookAt(x: number, y: number) {
    const c = this.cameras.main,
      ratio = this.density(),
      z = zoomFor(c.width / ratio, c.height / ratio) * ratio
    c.setBounds(0, 0, 1536, 1024).setZoom(z).centerOn(Math.round(x), Math.round(y))
    c.roundPixels = true
  }
  private explore(j: Journey, s: Story, dt: number, dx: number, dy: number) {
    startClock(j)
    const page = state().dialog,
      trial = page?.challenge
    const sig = [
      j.id,
      j.zone,
      j.events.length,
      state().flowers.length,
      page?.memory,
      trial?.method,
      trial?.step,
    ].join('/')
    if (this.last !== 'play' || this.signature !== sig) {
      this.build(j, s)
      this.signature = sig
    }
    if (!blocked()) this.move(j, s, dt, dx, dy)
    else this.moved = false
    if (run().zone !== j.zone) return
    const facing = Math.abs(j.facing)
    let [x, y] = j.pos
    const hopping = trial?.method === 'lilies' && trial.step > 0
    if (hopping) {
      const k = state().pref.reduced ? 1 : Math.min(1, (this.elapsed - this.artChanged) / 390)
      x = 540 + 140 * (trial.step - 1 + k)
      y = 465 - Math.sin(k * Math.PI) * 56
    }
    const frame = hopping
      ? 7
      : state().pose === 'cheer'
        ? 10
        : state().pose
          ? 9
          : facing + (this.moved ? [0, 1, 0, 2][Math.floor(this.strides / 22) % 4] : 0)
    this.actor!.setFrame(frame)
      .setFlipX(!hopping && j.facing < 0)
      .setPosition(Math.round(x), Math.round(y))
      .setDepth(footDepth(y))
    const eyes = this.eyes!.clear()
    if (this.moved || state().pose) this.lastMotion = this.elapsed
    if (!state().pref.reduced && frame === 0 && (this.elapsed - this.lastMotion) % 3590 > 3430) {
      const [left, right, top, width, height, tint] = eyelids[j.avatar]
      eyes
        .setDepth(footDepth(y) + 0.1)
        .setPosition(Math.round(x) - 68, Math.round(y) - 124)
        .setScale(heroFrameSize / 204)
      for (const ix of [left, right]) {
        eyes.fillStyle(tint).fillRect(ix, top, width, height)
        const lid = top + Math.round(height * 0.65)
        eyes.fillStyle(0x3a2028).fillRect(ix + 1, lid, width - 2, 2)
        eyes.fillRect(ix, lid - 1, 2, 2).fillRect(ix + width - 2, lid - 1, 2, 2)
      }
    }
    this.shadow!.setPosition(x, y - 1).setDepth(y - 1)
    const t = state().pref.reduced ? 0 : this.elapsed
    for (const im of this.foliage) {
      const cover = covers(x, y, im)
      im.alpha = Phaser.Math.Linear(im.alpha, cover ? 0.33 : 1, 0.17)
    }
    this.flourish(t, s)
    this.followFriend(j, s, t, dt)
    const screenHeight = this.scale.height / this.density()
    if (page?.memory) this.lookAt(749, 452 + Math.min(133, screenHeight * 0.17))
    else if (trial) this.lookAt(729, 469 + Math.min(156, screenHeight * 0.23))
    else this.lookAt(x, y - 28 + (page ? Math.min(140, screenHeight * 0.2) : 0))
  }
  private combat(j: Journey, dt: number, x: number) {
    if (!this.round) {
      this.wipe()
      this.zone = undefined
      this.cameras.main.removeBounds().setZoom(1).setScroll(0, 0)
      this.round = new Rapids(
        this,
        j.stats,
        j.avatar,
        (bout) => put({ bout }),
        cue,
        (won, result) => {
          if (won) battleEnd('victory', result)
          else {
            put({ mode: 'play', bout: undefined })
            guardian(true)
          }
        },
        () => state().pref.reduced,
      )
    }
    if (!blocked()) this.round.update(dt, x, input.action, input.dash)
    else this.round.draw()
    input.action = input.dash = false
  }
  private closing(j: Journey, s: Story, dt: number) {
    if (this.last !== 'ride') {
      this.shot = -1
      this.et = 0
    }
    this.et += dt
    const ride = ['01', '04'].includes(s.ending!)
    const length = state().pref.reduced ? 3300 : 4700
    const i = Math.floor(this.et / length)
    if (i >= (ride ? 4 : 3)) {
      endRide()
      return
    }
    const k = state().pref.reduced ? 0.54 : (this.et % length) / length
    const duo = s.ending === '04'
    const places: Zone[] = ride
      ? ['spring', 'rapids', s.route === 'follow' ? 'lily' : 'meadow', 'arrival']
      : ['spring', 'spring', 'spring']
    const zone = places[i]
    if (this.shot !== i) {
      this.shot = i
      this.wipe()
      this.zone = zone
      this.landscape(zone, s)
      this.player(j)
      this.friend = this.pic('spirit', 780, 447, 86, 1400)
      this.vessel = this.pic('boat', 780, 513, 276, 1200)
      if (ride) {
        this.glow(this.vessel, 422, 0.38)
        const rim = (this.rim = this.pic('boat', 780, 513, 276, 1451))
        rim.setCrop(0, Math.floor(rim.height * 0.61), rim.width, Math.ceil(rim.height * 0.39))
      }
      if (!state().pref.reduced) this.cameras.main.fadeIn(420, 18, 51, 55)
      const texts = {
        '01': [
          '“You took me home once. It’s my turn.”',
          s.guardian === 'skip'
            ? 'Through the silver veil, the steps shine like scales.'
            : 'Brindle races the current, laughing.',
          s.boat === 'give'
            ? 'Two little captains salute from the bank.'
            : s.letter === 'leave'
              ? 'Rue’s lanterns follow you downstream.'
              : 'A thousand glasswings turn for home.',
          j.name + ', the landing is right where you left it.',
        ],
        '04': [
          '“You took me home once. It’s my turn.”',
          '“Hold on to my ears!” calls a voice at your elbow.',
          'Your friend taps twice. This time, you tap back.',
          'One paper boat. Two travellers. A whole world ahead.',
        ],
        '02': [
          'Brindle lifts the leaves from his antlers.',
          '“For the next one who needs a friend.”',
          'The river curls around your boots. Your watch begins.',
        ],
        '03': [
          '“You don’t owe me a ride. Where would you like to go?”',
          'One ear points east. The other, inexplicably, up.',
          'For the first time in seven summers, it chooses its own way.',
        ],
        '05': [
          'The two mice push the patched boat into your hands.',
          'You let it go again. An old channel fills, root by root.',
          'Summer runs between the two shores. The passage stays open.',
        ],
      }
      put({ rideText: texts[s.ending!][i] })
      if (zone === 'rapids') this.pic('wave', 908, 554, 160)
      if (zone === 'lily' && s.boat === 'give') this.pic('mice', 1036, 601, 108, 1040)
      if (zone === 'meadow' && s.letter === 'leave') this.pic('fairy', 1205, 461, 95)
      if (zone === 'arrival')
        state()
          .flowers.slice(0, 3)
          .forEach((v, n) => this.pic(v.flower, 888 - n * 34, 467 - n * 64, 68))
      if (zone === 'arrival' && s.seen.has('frog')) this.pic('frog', 995, 561, 74)
      if (!ride && s.ending === '02') {
        this.pic('wave', 565, 709, 184)
        this.pic('leaves', [565, 656, 741][i], [586, 521, 601][i], 109, 1600)
      }
      if (!ride && s.ending === '05') {
        this.pic('mice', 557, 718, 102)
        for (const [idx, [px, py]] of flowerSlots.entries())
          if (i > 0 || idx < 3) this.glow(this.pic('moonflower', px, py, 74), 130, 0.42)
      }
      if (s.seen.has('finch')) this.pic('finch', 711, 420, 62, 1120)
      if (s.seen.has('snail')) this.pic('snail', 619, 720, 63, 1130)
    }
    this.flourish(this.elapsed, s)
    if (ride) {
      const [x, y] = (
        [
          [715 + k * 108, 447 + 96 * k],
          [1110 + 37 * Math.sin(k * 5), 428 + 404 * k],
          [zone === 'meadow' ? 1354 : 767, 261 + k * 482],
          [1212 - 117 * k, 244 + 316 * k],
        ] as XY[]
      )[i]
      this.shadow!.setVisible(false)
      this.vessel!.setPosition(x, y).setDepth(1300)
      this.actor!.setFrame(11)
        .setDepth(1445)
        .setPosition(x - 38, y - 53)
      this.rim!.setPosition(x, y)
      this.friend!.setPosition(x + (duo ? 41 : 107), y - (duo ? 68 : 128) - 8 * Math.sin(k * 7)).setDepth(
        duo ? 1446 : 1453,
      )
      this.under.fillStyle(PALETTE.gold, 0.23).fillEllipse(x, y - 40, 330, 162)
      this.under.lineStyle(4, 0xffffe3, 0.62).strokeEllipse(x, y - 24, 310, 85)
      this.lookAt(x, y - 50)
    } else {
      this.actor!.setPosition(744, 703)
        .setDepth(1100)
        .setFrame(i === 2 ? 10 : 0)
      this.shadow!.setPosition(744, 703).setDepth(990)
      this.vessel!.setVisible(s.ending === '05')
        .setPosition(781, 574 - i * 47 - 65 * k)
        .setScale(1.3)
      const free = s.ending === '03'
      this.friend!.setPosition(free ? 821 + 114 * i + k * 78 : 867, 633 - 40 * i - (free ? i * 75 : 0))
      if (free && i > 0) {
        this.friend!.setTexture('bound').setFlipX(true)
        this.actor!.setFrame(6)
        for (let n = 0; n < 17; n++) {
          this.under
            .fillStyle(0x95fff5, 0.9 - n * 0.05)
            .fillCircle(
              this.friend!.x - 18 - n * 8,
              this.friend!.y + Math.sin(n * 0.43 + k * 6) * 12 - 6,
              1 + (n % 4),
            )
        }
      }
      if (s.ending === '05' && i === 1) {
        for (let r = 0; r < 3; r++)
          this.under
            .lineStyle(6 - r, r === 1 ? 0xffd781 : 0xbaffff, 0.67)
            .strokeEllipse(781, 487 - 65 * k, 85 + r * 43 + 214 * k, 40 + r * 24 + 83 * k)
      }
      if (s.ending === '05' && i === 2) {
        this.actor!.setFrame(3)
        this.vessel!.setPosition(771 + Math.sin(k * 6) * 22, 423 - k * 109)
        this.friend!.setPosition(885, 527)
        this.lookAt(767, 489 - k * 166)
      } else if (free) this.lookAt(763 + 104 * i, 551 - 39 * i)
      else this.lookAt(752, 552)
    }
  }
  update(_time: number, delta: number) {
    const ui = state(),
      j = ui.book.active,
      mode = ui.mode
    const dt = Math.min(delta, 72)
    if (!j || !['play', 'fight', 'ride'].includes(mode)) {
      if (this.last !== mode) {
        this.wipe()
        this.zone = undefined
        this.last = mode
      }
      return
    }
    const s = story(j)
    if (!this.readyFor(mode, j, s)) {
      if (ui.ready) {
        release()
        // A cold landscape fetch must not abandon a multi-clearing route.
        put({ ready: false, near: undefined, destination: ui.destination })
      }
      return
    }
    if (!ui.ready) put({ ready: true, missingArt: false })
    const keys = input.keys,
      axis = (p: string, q: string) => Number(keys.has(p) || keys.has(q))
    const dx = input.axis[0] + axis('ArrowRight', 'KeyD') - axis('ArrowLeft', 'KeyA')
    const dy = input.axis[1] + axis('ArrowDown', 'KeyS') - axis('ArrowUp', 'KeyW')
    if (!ui.panels.length) this.elapsed += dt
    if (mode === 'fight') this.combat(j, dt, dx)
    else if (mode === 'ride') this.closing(j, s, dt)
    else this.explore(j, s, dt, dx, dy)
    this.last = mode
  }
}
const matchesReady = (j: Journey, s: Story) =>
  s.letter === 'read' || s.seen.has('wish') || j.zone === 'meadow'
export function mountGame(parent: HTMLElement, sprites: Artwork) {
  const size = () => {
    const width = parent.clientWidth,
      height = parent.clientHeight
    const ratio = renderRatio(width, height, window.devicePixelRatio || 1)
    return { width: Math.round(width * ratio), height: Math.round(height * ratio), ratio }
  }
  let screen = size()
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#112f31',
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.FIT, width: screen.width, height: screen.height },
    input: { keyboard: false, touch: { capture: false } },
    scene: new Forest(sprites, () => screen.ratio),
    render: { antialias: false, powerPreference: 'low-power' },
    audio: { noAudio: true },
  })
  // iOS can change the visual viewport after the orientation event, and touch
  // devices do not always dispatch another window resize to the scale manager.
  const fit = () => {
    if (!game.isBooted || !game.canvas || !parent.clientWidth || !parent.clientHeight) return
    screen = size()
    if (screen.width !== game.scale.width || screen.height !== game.scale.height) {
      game.scale.setParentSize(parent.clientWidth, parent.clientHeight)
      game.scale.setGameSize(screen.width, screen.height)
    }
  }
  const resize = new ResizeObserver(fit)
  resize.observe(parent)
  window.addEventListener('resize', fit)
  game.events.once(Phaser.Core.Events.DESTROY, () => {
    resize.disconnect()
    window.removeEventListener('resize', fit)
  })
  return game
}
