import { create as zustand } from 'zustand'
import {
  create,
  emptyBook,
  readBook,
  remember,
  rewind,
  saveBook,
  snapshot,
  type Book,
  type Journey,
} from '../shared/saves'
import { can, derive, matches, ready, type Stats, type Story, type Bridge } from '../shared/story'
import { type VisitorFlower } from '../shared/records'
import { visitors } from '../shared/api'
import { entrance, map, type Zone, type XY, type Course } from './world'
import { cue, mix, readPrefs, type Prefs } from './audio'
import type { Command } from './duel'
import { combatScore, type CombatResult } from './round'

export type Mode = 'title' | 'create' | 'play' | 'fight' | 'ride' | 'result'
export type Panel = 'pause' | 'journal' | 'settings' | 'map' | 'board' | 'plant' | 'controls' | 'atlas'
export type Option = [string, () => void, string?]
export type Page = {
  speaker: string
  body: string
  icon?: string
  options?: Option[]
  memory?: boolean
  challenge?: { method: Bridge; step: number; total: number }
}
export type Bout = {
  remaining: number
  seals: number
  cue: Command
  lives: number
  hits: number
  canDash: boolean
  canAttack: boolean
}
type UI = {
  book: Book
  mode: Mode
  pref: Prefs
  panels: Panel[]
  dialog?: Page
  near?: string
  destination?: Course
  ready: boolean
  missingArt?: boolean
  toast?: string
  unsaved: boolean
  flash: number
  pose?: 'reach' | 'cheer'
  bout?: Bout
  flowers: VisitorFlower[]
  rideText?: string
}
const recover = () => {
  try {
    return readBook(localStorage)
  } catch {
    return emptyBook()
  }
}
export const useSession = zustand<UI>(() => ({
  book: recover(),
  pref: readPrefs(),
  mode: 'title',
  panels: [],
  ready: false,
  unsaved: false,
  flash: 0,
  flowers: [],
}))
export const state = useSession.getState,
  put = useSession.setState
export const run = () => state().book.active!
const cache = new WeakMap<string[], Story>()
export function story(j = run()) {
  if (!cache.has(j.events)) cache.set(j.events, derive(j.events, j.stats))
  return cache.get(j.events)!
}
export const input = {
  axis: [0, 0] as XY,
  run: false,
  action: false,
  dash: false,
  keys: new Set<string>(),
  stop: () => {},
}
export function release() {
  input.axis = [0, 0]
  input.keys.clear()
  input.action = input.dash = input.run = false
  input.stop()
  if (state().destination) put({ destination: undefined })
}
export const blocked = () => !state().ready || !!state().dialog || state().panels.length > 0
export function panel(page?: Panel) {
  release()
  put({ panels: page ? [...state().panels, page] : state().panels.slice(0, -1) })
}
export function setPrefs(pref: Prefs) {
  put({ pref })
  mix(pref)
  try {
    localStorage.setItem('willow.prefs', JSON.stringify(pref))
  } catch {}
}
let noticeTimer: ReturnType<typeof setTimeout>
export function notice(toast: string) {
  clearTimeout(noticeTimer)
  put({ toast })
  noticeTimer = setTimeout(() => put({ toast: undefined }), 2300)
}
export function elapsed(j: Journey) {
  return j.began && !story(j).ending ? Math.max(j.elapsed, Date.now() - j.began) : j.elapsed
}
export function startClock(j: Journey) {
  if (!j.began) {
    j.began = Date.now()
    persist()
  }
}
export function persist() {
  const book = state().book
  if (!book.active) return
  book.active.elapsed = elapsed(book.active)
  let ok = false
  try {
    ok = saveBook(localStorage, book)
  } catch {}
  if (state().unsaved === ok) put({ unsaved: !ok })
}
export function checkpoint(id: string, title: string) {
  persist()
  const old = state().book,
    book = snapshot(old, id, title)
  if (old !== book) {
    put({ book, flash: Date.now() })
    persist()
    notice('Your journey has been remembered.')
  }
}
export function fetchFlowers() {
  void visitors()
    .then((v) => put({ flowers: v.flowers }))
    .catch(() => {})
}
export function resume(book = state().book) {
  release()
  const s = story(book.active!)
  put({
    book,
    mode: s.ending ? 'result' : 'play',
    panels: [],
    dialog: undefined,
    near: undefined,
    bout: undefined,
    toast: undefined,
    pose: undefined,
    flash: Date.now(),
  })
  fetchFlowers()
  mix(state().pref, false)
  persist()
}
export function begin(name: string, avatar: number, stats: Stats) {
  const active = create(name, avatar, stats)
  resume({ ...state().book, active, checkpoints: [] })
  checkpoint('start', 'Arrival Bank')
}
export function restart(id: string) {
  resume(rewind(state().book, id))
}
export function title() {
  release()
  persist()
  mix(state().pref, false)
  put({
    mode: 'title',
    dialog: undefined,
    panels: [],
    near: undefined,
    bout: undefined,
    pose: undefined,
    toast: undefined,
  })
}
export function go(zone: Zone) {
  const from = run().zone
  if (!map[from].exits[zone]) return
  arrive(zone, entrance(zone, from, story()), false)
}

// Map travel uses the same entry hooks as walking. A teleport within the
// current clearing must not trigger any new arrival events.
export function arrive(zone: Zone, pos: XY, assisted: boolean) {
  const j = run(),
    from = j.zone,
    s = story()
  const trip = state().destination
  const destination =
    assisted || trip?.zone === from || (trip?.zone === zone && !trip.id) ? undefined : trip
  release()
  const active: Journey = {
    ...j,
    zone,
    pos,
    facing:
      from === zone ? j.facing : from === 'spring' || (from === 'rapids' && zone === 'meadow') ? 0 : 3,
    ...(assisted ? ({ mapTravel: true, replay: true } as const) : {}),
    visited: Array.from(new Set([...j.visited, zone])),
    companion: [pos[0] + 54, pos[1] - 34],
  }
  put({ book: { ...state().book, active }, panels: [], destination, near: undefined, flash: Date.now() })
  cue('rustle')
  if (from === zone) {
    persist()
    return
  }
  // Walking through a clearing can precede its story. Only record an
  // encounter or checkpoint once its prerequisites are actually satisfied.
  if (zone === 'meadow' && matches(s, ready)) checkpoint('meadow', 'Glasswing Meadow')
  if (zone === 'rapids' && s.seen.has('home') && !s.guardian) checkpoint('rapids', 'Silver Rapids')
  if (zone === 'spring' && s.guardian && !s.seen.has('reflection'))
    checkpoint('spring', 'The First Spring')
  if (zone === 'hollow' && can(s, 'hollow')) add('hollow')
  if (zone === 'village' && can(s, 'village')) add('village')
  persist()
}
export function pose(p: 'reach' | 'cheer' = 'reach') {
  put({ pose: p })
  setTimeout(
    () => {
      if (state().pose === p) put({ pose: undefined })
    },
    p === 'cheer' ? 850 : 420,
  )
}
export function add(id: string, combat?: CombatResult) {
  const j = run()
  if (!can(story(), id)) return false
  startClock(j)
  const next = { ...j, events: [...j.events, id], elapsed: elapsed(j), ...(combat ? { combat } : {}) }
  const book = remember(state().book, next)
  if (story(next).ending && next.combat)
    book.performance = Math.max(book.performance ?? 0, combatScore(next.combat))
  put({ book })
  persist()
  return true
}
export function mark(key: 'planted' | 'posted') {
  put({ book: { ...state().book, active: { ...run(), [key]: true } } })
  persist()
}
export function speak(speaker: string, body: string, icon?: string, options?: Option[]): Page {
  return { speaker, body, icon, options }
}
export function show(pages: Page[], finish?: () => void) {
  release()
  const [page, ...rest] = pages
  if (!page) {
    put({ dialog: undefined })
    finish?.()
    return
  }
  put({
    dialog: {
      ...page,
      options: page.options?.length ? page.options : [['Continue', () => show(rest, finish)]],
    },
  })
}
export function select(o: Option) {
  if (!state().dialog?.options?.includes(o)) return
  release()
  put({ dialog: undefined })
  o[1]()
}
export function endRide() {
  mix(state().pref, false)
  put({ mode: 'result', rideText: undefined })
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', persist)
  window.addEventListener('blur', () => {
    release()
    persist()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      persist()
      release()
      if (state().mode === 'fight' && !blocked()) panel('pause')
    }
  })
}
