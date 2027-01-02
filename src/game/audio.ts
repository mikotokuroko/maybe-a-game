export type Prefs = {
  music: number
  effects: number
  mute: boolean
  reduced: boolean
  contrast: boolean
  size: number
}
export const defaults: Prefs = {
  music: 0.52,
  effects: 0.7,
  mute: false,
  reduced: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  contrast: false,
  size: 1,
}
export const readPrefs = () => {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem('willow.prefs') || '{}') } as Prefs
  } catch {
    return defaults
  }
}
export type Cue = 'bow' | 'lyre' | 'ice' | 'slash' | 'ping' | 'splash' | 'step' | 'rustle' | 'chirp'
let ctx: AudioContext | undefined
const sounds = new Map<string, AudioBuffer>()
const running = new Map<string, { node: AudioBufferSourceNode; gain: GainNode }>()
let prefs = readPrefs(),
  ending = false
export function unlock() {
  if (!window.AudioContext) return
  if (ctx) {
    if (ctx.state !== 'running') void ctx.resume()
    return
  }
  ctx = new AudioContext()
  void ctx.resume()
  for (const name of [
    'score',
    'woods',
    'chirp',
    'step',
    'ping',
    'splash',
    'rustle',
    'spring',
    'bow',
    'lyre',
    'ice',
    'slash',
  ])
    fetch('/audio/' + name + '.mp3')
      .then((r) => r.arrayBuffer())
      .then((b) => ctx!.decodeAudioData(b))
      .then((buffer) => {
        sounds.set(name, buffer)
        if (['score', 'woods', 'spring'].includes(name)) mix()
      })
      .catch(() => {})
}
export function mix(next = prefs, closing = ending) {
  prefs = next
  ending = closing
  if (!ctx) return
  for (const name of ['score', 'woods', 'spring']) {
    const buffer = sounds.get(name)
    if (!buffer) continue
    let track = running.get(name)
    const level = prefs.mute
      ? 0
      : name === 'woods'
        ? prefs.effects * 0.34
        : name === 'spring'
          ? ending
            ? prefs.music
            : 0
          : !ending
            ? prefs.music
            : 0
    if (!track && level > 0) {
      const node = ctx.createBufferSource(),
        gain = ctx.createGain()
      node.buffer = buffer
      node.loop = name !== 'spring'
      gain.gain.value = 0
      node.connect(gain).connect(ctx.destination)
      node.start()
      track = { node, gain }
      running.set(name, track)
    }
    if (name === 'spring' && !ending && track) {
      track.node.stop()
      running.delete(name)
    } else if (track) track.gain.gain.setTargetAtTime(level, ctx.currentTime, prefs.mute ? 0.015 : 0.22)
  }
}
export function cue(name: Cue, rate = 1) {
  const buffer = sounds.get(name)
  if (!ctx || prefs.mute || !buffer) return
  const node = ctx.createBufferSource(),
    gain = ctx.createGain()
  node.buffer = buffer
  node.playbackRate.value = name === 'step' ? 0.84 + Math.random() * 0.32 : rate
  gain.gain.value =
    prefs.effects *
    {
      bow: 0.61,
      lyre: 0.52,
      ice: 0.42,
      slash: 0.47,
      step: 0.34,
      splash: 0.48,
      chirp: 0.78,
      ping: 0.44,
      rustle: 0.4,
    }[name]
  node.connect(gain).connect(ctx.destination)
  node.start()
}
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (ctx) void (document.hidden ? ctx.suspend() : ctx.resume())
  })
