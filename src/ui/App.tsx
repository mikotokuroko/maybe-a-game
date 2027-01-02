import { useState, useRef, useEffect, useLayoutEffect, type ReactNode, type PointerEvent } from 'react'
import { gsap } from 'gsap'
import {
  ArrowLeft,
  BowArrow,
  Music2,
  WandSparkles,
  Sword,
  Zap,
  BookOpenText,
  ArrowRight,
  BookOpen,
  ChevronRight,
  FastForward,
  Map as MapIcon,
  Minus,
  Plus,
  Settings2,
  Sparkles,
  Sparkle,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Pause,
  Play,
  Flower2,
  Check,
  RefreshCcw,
  Hand,
  Wind,
  Heart,
  Brain,
  BicepsFlexed,
  CircleHelp,
} from 'lucide-react'
import {
  nameOK,
  normalizeName,
  presets,
  traits,
  type Stats,
  cast,
  memories,
  points,
  bloom,
  endings,
  validStats,
} from '../shared/story'
import { plant, fetchBoard, submit } from '../shared/api'
import {
  BOARD_CATEGORIES,
  FLOWER_MESSAGES,
  FLOWERS,
  type Flower,
  type BoardCategory,
  type BoardResponse,
  type FlowerMessage,
} from '../shared/records'
import { submission } from '../shared/saves'
import {
  begin,
  panel,
  put,
  run,
  state,
  useSession,
  resume,
  setPrefs,
  title,
  select,
  input,
  story,
  endRide,
  mark,
  fetchFlowers,
  type Page,
  type Panel,
} from '../game/session'
import { cue, unlock } from '../game/audio'
import { artURL, background, loadSprites, warmLandscapes } from '../game/assets'
import { combatScore } from '../game/round'
import { map, goal } from '../game/world'
import { battleEnd, interact, spot } from '../game/encounters'
import { styles } from '../game/duel'
import { ForestMap, MiniMap, NearbyMap } from './ForestMap'
import { StoryMap } from './StoryMap'

export function Art({ name, cls = '' }: { name: string; cls?: string }) {
  const src = name === 'hero' ? 'pose' + run().avatar : name
  return <img draggable={false} className={'art ' + cls} src={artURL(src)} alt="" />
}
export const clock = (ms: number) =>
  Math.floor(ms / 60000) +
  ':' +
  String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
  '.' +
  Math.floor((ms % 1000) / 100)
function toggleSound() {
  setPrefs({ ...state().pref, mute: !state().pref.mute })
}
function keyControls(e: KeyboardEvent) {
  if (
    (e.target as HTMLElement)?.matches('input,textarea,select') ||
    e.altKey ||
    e.metaKey ||
    e.ctrlKey ||
    e.isComposing
  )
    return
  const { dialog, panels, mode, ready } = state()
  if (!ready && (mode === 'play' || mode === 'fight')) return
  const menu = panels.at(-1)
  if (e.code === 'KeyM' && mode === 'play' && !dialog && (!menu || menu === 'atlas')) {
    e.preventDefault()
    if (!e.repeat) panel(menu ? undefined : 'atlas')
    return
  }
  const control = (e.target as HTMLElement)?.closest('button')
  if (e.code === 'Escape') {
    if (e.repeat) return
    if (menu) {
      panel()
      return
    }
    if (mode === 'create') {
      title()
      return
    }
    if (dialog) {
      const back = dialog.options?.find((o) =>
        ['Come back later', 'Stay a little longer', 'Back'].includes(o[0]),
      )
      if (back) select(back)
      else panel('pause')
      return
    }
    if (mode === 'fight' || mode === 'play') panel('pause')
    return
  }
  if (menu || mode === 'title' || mode === 'create' || mode === 'result' || mode === 'ride') return
  if (dialog) {
    const opts = dialog.options || []
    if (['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.code)) {
      e.preventDefault()
      const actions = Array.from(document.querySelectorAll<HTMLButtonElement>('.responses button'))
      const dir = ['ArrowUp', 'ArrowLeft'].includes(e.code) ? -1 : 1
      const from = actions.findIndex((n) => n === document.activeElement)
      actions[from < 0 ? 0 : (from + dir + actions.length) % actions.length]?.focus()
      return
    }
    if (['Enter', 'Space', 'KeyE'].includes(e.code)) {
      e.preventDefault()
      if (!e.repeat) {
        const ix = control?.getAttribute('data-answer')
        if (ix != null) select(opts[Number(ix)])
        else if (opts.length === 1) select(opts[0])
        else document.querySelector<HTMLButtonElement>('.responses button')?.focus()
      }
    }
    return
  }
  if (control && ['Enter', 'Space'].includes(e.code) && control.matches(':focus-visible')) return
  if (e.code === 'Tab' && mode === 'play') {
    e.preventDefault()
    if (!e.repeat) panel('journal')
    return
  }
  if (['Space', 'KeyE', 'Enter'].includes(e.code)) {
    e.preventDefault()
    if (!e.repeat) {
      if (mode === 'fight') input.action = true
      else interact(state().near)
    }
    return
  }
  if (
    [
      'ArrowUp',
      'ArrowLeft',
      'ArrowRight',
      'ArrowDown',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ShiftLeft',
      'ShiftRight',
    ].includes(e.code)
  ) {
    e.preventDefault()
    if (!e.repeat) {
      input.keys.add(e.code)
      if (e.code.startsWith('Shift')) input.dash = true
    }
  }
}
function Arrival() {
  const { book, pref } = useSession()
  const [replace, ask] = useState(false)
  const has = !!book.active
  const ended = has && !!story().ending
  return (
    <main className="titleScene">
      <div className="forestCover" />
      <div className="titleTools flex gap-2">
        <button className="round" aria-label={pref.mute ? 'Unmute' : 'Mute'} onClick={toggleSound}>
          {pref.mute ? <VolumeX /> : <Volume2 />}
        </button>
        <button className="round" aria-label="Settings" onClick={() => panel('settings')}>
          <Settings2 />
        </button>
      </div>
      <div className="wordmark">
        <h1>
          The Boat
          <br />
          That Came Back
        </h1>
        <div className="titleMenu">
          {has && !ended && (
            <button className="mainAction primary" onClick={() => resume()}>
              Continue
            </button>
          )}
          <button
            className={'mainAction ' + (!has || ended ? 'primary' : '')}
            onClick={() => (has && !ended ? ask(true) : put({ mode: 'create' }))}
          >
            New Journey <ArrowRight aria-hidden="true" />
          </button>
          {ended && (
            <button className="mainAction" onClick={() => resume()}>
              My last journey
            </button>
          )}
          <div className="smallLinks flex flex-wrap justify-center">
            <button onClick={() => panel('board')}>Friends’ scores</button>
            {book.gallery.length > 0 && <button onClick={() => panel('map')}>Story map</button>}
          </div>
        </div>
      </div>
      {replace && (
        <Window title="Begin again?" onClose={() => ask(false)} narrow>
          <p>
            Your current journey and its moonflowers will be replaced when you set out. Your endings,
            discoveries and records will stay.
          </p>
          <div className="row">
            <button onClick={() => ask(false)}>Go back</button>
            <button className="primary" onClick={() => put({ mode: 'create' })}>
              Create traveller
            </button>
          </div>
        </Window>
      )}
    </main>
  )
}
const weapons = [BowArrow, Music2, WandSparkles, Sword, Zap, BookOpenText]
const skills = [BicepsFlexed, Brain, Wind, Heart]
function Creator() {
  const [name, setName] = useState(''),
    [avatar, pick] = useState(0),
    [stats, setStats] = useState<Stats>([2, 2, 2, 2]),
    [step, setStep] = useState(0)
  const n = normalizeName(name)
  const remaining = 8 - stats.reduce((a, b) => a + b, 0)
  function change(index: number, amount: number) {
    const updated = [...stats] as Stats
    updated[index] += amount
    if (updated[index] >= 1 && updated[index] <= 4 && (amount < 0 || remaining > 0)) setStats(updated)
  }
  function submit() {
    if (step === 0) {
      if (nameOK(n)) setStep(1)
    } else if (nameOK(n) && validStats(stats)) begin(n, avatar, stats)
  }
  return (
    <main className="createScene">
      <div className="forestCover" />
      <div className="veil" />
      <form
        className="creator paper"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <header className="flex items-center justify-between">
          <button
            type="button"
            className="round"
            aria-label="Back"
            onClick={() => (step ? setStep(0) : title())}
          >
            <ArrowLeft />
          </button>
          <button
            type="button"
            className="round"
            aria-label="How to play"
            onClick={() => panel('controls')}
          >
            <CircleHelp />
          </button>
        </header>
        {step === 0 ? (
          <div className="setup grid">
            <div className="portrait">
              <div className="halo" />
              <Art name={'pose' + avatar} />
              <div>
                <h3>{cast[avatar][0]}</h3>
              </div>
            </div>
            <div className="pickHero">
              <h2>Who’s at the river?</h2>
              <label htmlFor="name">Your name</label>
              <input
                id="name"
                autoComplete="off"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder=""
                aria-invalid={!!n && !nameOK(n)}
                aria-describedby={n && !nameOK(n) ? 'preview' : undefined}
                maxLength={128}
              />
              {n && !nameOK(n) && (
                <p className="preview" id="preview">
                  Use 1–16 characters.
                </p>
              )}
              <div className="cast grid grid-cols-3 gap-2">
                {cast.map(([label, role], i) => {
                  const Icon = weapons[i]
                  return (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={i === avatar}
                      aria-label={label + ', ' + role}
                      title={role}
                      onClick={() => {
                        pick(i)
                        cue('rustle')
                      }}
                    >
                      <Art name={'pose' + i} />
                      <span>{label}</span>
                      <Icon aria-hidden className="weapon" />
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="build">
            <h2>How do you meet the world?</h2>
            <div className="chips">
              {['Strong', 'Clever', 'Swift', 'Kind', 'Balanced'].map((label, i) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={String(stats) === String(presets[i])}
                  onClick={() => setStats([...presets[i]])}
                >
                  {label}
                </button>
              ))}
            </div>
            {traits.map(([trait, brief], i) => {
              const Icon = skills[i]
              return (
                <div className="trait" key={trait}>
                  <Icon />
                  <div>
                    <b>{trait}</b>
                    <small>{brief}</small>
                  </div>
                  <div className="counter">
                    <button
                      type="button"
                      aria-label={'Decrease ' + trait}
                      onClick={() => change(i, -1)}
                      disabled={stats[i] === 1}
                    >
                      <Minus />
                    </button>
                    <b>{stats[i]}</b>
                    <button
                      type="button"
                      aria-label={'Increase ' + trait}
                      onClick={() => change(i, 1)}
                      disabled={stats[i] === 4 || remaining === 0}
                    >
                      <Plus />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <footer className="flex justify-between items-center gap-3">
          {step === 1 && remaining > 0 && (
            <small aria-live="polite">
              {remaining} {remaining === 1 ? 'point' : 'points'} left
            </small>
          )}
          <button
            className="primary mainAction"
            aria-label={step ? 'Set out' : 'Choose gifts'}
            disabled={step ? !validStats(stats) : !nameOK(n)}
          >
            <ArrowRight aria-hidden />
          </button>
        </footer>
      </form>
    </main>
  )
}
export function Window({
  title,
  children,
  heading,
  onClose = () => panel(),
  narrow = false,
  wide = false,
}: {
  title: string
  heading?: ReactNode
  children: ReactNode
  onClose?: () => void
  narrow?: boolean
  wide?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const old = document.activeElement as HTMLElement | null
    const node = ref.current!
    node.focus({ preventScroll: true })
    if (!state().pref.reduced)
      gsap.fromTo(
        node,
        { opacity: 0, y: 9 },
        { opacity: 1, y: 0, duration: 0.19, clearProps: 'transform' },
      )
    const trap = (e: KeyboardEvent) => {
      if (e.code !== 'Tab') return
      const list = Array.from(
        node.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,[tabindex="0"]'),
      ).filter((el) => el.offsetWidth > 0)
      const i = list.findIndex((x) => x === document.activeElement)
      if (i === -1 || (!e.shiftKey && i === list.length - 1) || (e.shiftKey && i === 0)) {
        e.preventDefault()
        list[e.shiftKey ? list.length - 1 : 0]?.focus()
      }
    }
    node.addEventListener('keydown', trap)
    return () => {
      node.removeEventListener('keydown', trap)
      old?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <div
      className="overlay"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={'paper window ' + (narrow ? 'narrow' : wide ? 'wide' : '')}
        ref={ref}
      >
        <header className="flex justify-between items-center gap-3">
          {heading || <h2>{title}</h2>}
          <button aria-label="Close" className="round" onClick={onClose}>
            <X />
          </button>
        </header>
        <div className="windowContents">{children}</div>
      </div>
    </div>
  )
}
function Settings() {
  const p = useSession((s) => s.pref)
  return (
    <Window title="Settings" narrow>
      {(['music', 'effects', 'size'] as const).map((k, i) => (
        <label key={k} className="range">
          {['Music', 'Sound effects', 'Text size'][i]} <span>{Math.round(p[k] * 100)}%</span>
          <input
            type="range"
            min={i === 2 ? 0.9 : 0}
            max={i === 2 ? 1.45 : 1}
            step=".05"
            value={p[k]}
            onChange={(e) => setPrefs({ ...p, [k]: Number(e.target.value) })}
          />
        </label>
      ))}
      {(['mute', 'reduced', 'contrast'] as const).map((k, i) => (
        <label className="switch" key={k}>
          <input type="checkbox" checked={p[k]} onChange={() => setPrefs({ ...p, [k]: !p[k] })} />
          {['Mute all audio', 'Reduce motion', 'High contrast'][i]}
        </label>
      ))}
      <button className="link" onClick={() => panel('controls')}>
        <CircleHelp />
        How to play
      </button>
    </Window>
  )
}
function Help() {
  return (
    <Window title="Along the river">
      <p>Tap the gold star to walk to your next task. Move to stop.</p>
      <div className="keylist">
        {[
          ['WASD or arrows', 'Walk'],
          ['Shift', 'Run or dash'],
          ['E or Space', 'Interact or strike'],
          ['Enter', 'Advance a conversation'],
          ['M', 'Forest map'],
          ['Tab', 'Journal'],
          ['Esc', 'Pause or go back'],
        ].map(([key, v]) => (
          <div key={key}>
            <kbd>{key}</kbd>
            <span>{v}</span>
          </div>
        ))}
      </div>
      <p>Walk anywhere. Teleport to a landmark, the next clearing or one you’ve visited.</p>
      <p>Face Brindle with ← and →. Strike blue waves back. Dash clear of orange rings.</p>
      <button className="link" onClick={() => panel('settings')}>
        <Settings2 />
        Settings
      </button>
    </Window>
  )
}
function MapWindow() {
  const [world, setWorld] = useState(false)
  const tabs = (
    <nav className="mapTabs" aria-label="Map view">
      <button aria-pressed={!world} onClick={() => setWorld(false)}>
        Nearby
      </button>
      <button aria-pressed={world} onClick={() => setWorld(true)}>
        Forest
      </button>
    </nav>
  )
  return (
    <Window title="Forest map" heading={tabs}>
      {world ? <ForestMap nearby={() => setWorld(false)} /> : <NearbyMap />}
    </Window>
  )
}
function Journal() {
  const j = run(),
    s = story()
  const [view, tab] = useState(0)
  const held = s.seen.has('note') && s.boat !== 'give'
  return (
    <Window title={j.name + '’s journal'}>
      <div className="chips">
        {['Journey', 'Memories'].map((n, i) => (
          <button key={n} aria-pressed={i === view} onClick={() => tab(i)}>
            {n}
          </button>
        ))}
      </div>
      {view === 0 ? (
        <>
          <h3>{map[j.zone].name}</h3>
          <p className="hint">{goal(s, j.zone)}</p>
          <div className="summary">
            <Art name="hero" />
            <div>
              <b>{j.name}</b>
              <p>{traits.map(([t], i) => t + ' ' + j.stats[i]).join(' · ')}</p>
            </div>
          </div>
          <h3>In your pockets</h3>
          <div className="inventory">
            {[
              [held, 'boat', 'Paper boat'],
              [
                s.seen.has('berries') && (!s.seen.has('frog') || !s.seen.has('share')),
                'berries',
                4 - Number(s.seen.has('share')) - 3 * Number(s.seen.has('frog')) + ' blueberries',
              ],
              [s.letter === 'read', 'letter', 'Old letter'],
              [s.guardian === 'surrender', 'berries', 'Brindle’s berry'],
              [s.guardian === 'negotiate', 'leaves', 'River secret'],
              [
                !!j.events.find((k) => /^plank\d/.test(k)) && s.crossing !== 'planks',
                'plank',
                j.events.filter((k) => /^plank\d/.test(k)).length + ' boards',
              ],
            ]
              .filter(([has]) => has)
              .map(([, icon, label]) => (
                <span key={String(label)}>
                  <Art name={String(icon)} />
                  {label}
                </span>
              ))}
          </div>
          {s.boat === 'give' && <p>Two field mice set out in your paper boat.</p>}
          {s.seen.has('note') && (
            <blockquote>
              “To {j.name},<br />
              You’ve been gone for quite a while.
              <br />
              Come find me before the last flower closes.”
            </blockquote>
          )}
        </>
      ) : (
        <>
          <h3>{bloom(s)} blooms</h3>
          <p>
            {s.lights} / 10 lights · {s.kindness} / 3 kindnesses · {s.memories} / 5 memories
          </p>
          {memories.map(([k, n, t]) => (
            <div className="summary" key={k}>
              <Art name={s.seen.has(k) ? k : 'bud'} />
              <div>
                {s.seen.has(k) ? (
                  <>
                    <b>{n}</b>
                    <p>{t}</p>
                  </>
                ) : (
                  <span>Still hidden</span>
                )}
              </div>
            </div>
          ))}
        </>
      )}
    </Window>
  )
}
function PauseMenu() {
  return (
    <Window title="A quiet moment" narrow>
      <div className="stack">
        <button className="primary" onClick={() => panel()}>
          <Play />
          Resume
        </button>
        {state().mode === 'play' && !state().dialog && (
          <button onClick={() => panel('journal')}>
            <BookOpen />
            Journal
          </button>
        )}
        <button onClick={() => panel('controls')}>
          <CircleHelp />
          How to play
        </button>
        <button onClick={() => panel('settings')}>
          <Settings2 />
          Settings
        </button>
        <button onClick={title}>Save and return to title</button>
      </div>
    </Window>
  )
}
function Conversation({ page }: { page: Page }) {
  const ref = useRef<HTMLDivElement>(null)
  const advance =
    page.options?.length === 1 && page.options[0][0] === 'Continue' ? page.options[0] : undefined
  useLayoutEffect(() => {
    ref.current!.scrollTop = 0
    if (!state().pref.reduced)
      gsap.fromTo(
        ref.current!,
        { opacity: 0.65, y: 5 },
        { opacity: 1, y: 0, duration: 0.145, clearProps: 'transform' },
      )
  }, [page])
  return (
    <section
      role="dialog"
      aria-label={page.speaker}
      className="conversation paper"
      ref={ref}
      data-advance={!!advance}
      onClick={(event) => {
        if (advance && !(event.target as HTMLElement).closest('button')) select(advance)
      }}
    >
      <div className="talktext" aria-live="polite">
        {page.icon && (
          <div className="cameo">
            <Art name={page.icon} />
          </div>
        )}
        <div className="min-w-0 grow">
          <h3>{page.speaker}</h3>
          <p>{page.body}</p>
        </div>
      </div>
      <div className={'responses ' + (page.options!.length === 1 ? 'one' : '')}>
        {page.options?.map((choice, i) => (
          <button key={choice[0]} data-answer={i} aria-label={choice[0]} onClick={() => select(choice)}>
            {advance ? (
              <ArrowRight aria-hidden />
            ) : (
              <>
                {choice[0]}
                <ChevronRight aria-hidden />
              </>
            )}
          </button>
        ))}
      </div>
    </section>
  )
}
function Thumb() {
  const [p, set] = useState([0, 0])
  const change = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const rect = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - rect.left - rect.width / 2,
      y = e.clientY - rect.top - rect.height / 2
    const f = Math.max(1, Math.hypot(x, y) / 34)
    input.axis = [x / f / 34, y / f / 34]
    set([x / f, y / f])
  }
  const clear = () => {
    input.axis = [0, 0]
    set([0, 0])
  }
  return (
    <div
      role="group"
      aria-label="Move"
      className="thumb"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        change(e)
      }}
      onPointerMove={change}
      onLostPointerCapture={clear}
      onPointerUp={clear}
      onPointerCancel={clear}
    >
      <i style={{ transform: 'translate(' + p[0] + 'px,' + p[1] + 'px)' }} />
    </div>
  )
}
function DuelPad() {
  const j = run()
  const stateOfFight = useSession((s) => s.bout)
  const Icon = weapons[j.avatar]
  const prompt = stateOfFight?.cue
  const ability = styles[j.avatar]
  const end = (i: number) => {
    if (input.axis[0] === i) input.axis = [0, 0]
  }
  return (
    <>
      <div className="duelDirections" role="group" aria-label="Move">
        {[-1, 1].map((i) => (
          <button
            key={i}
            className="round"
            aria-label={i < 0 ? 'Move left' : 'Move right'}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              input.axis = [i, 0]
            }}
            onPointerCancel={() => end(i)}
            onPointerUp={() => end(i)}
            onLostPointerCapture={() => end(i)}
            onClick={(e) => {
              if (e.detail === 0) {
                input.axis = [i, 0]
                window.setTimeout(() => end(i), 140)
              }
            }}
          >
            {i === -1 ? <ArrowLeft /> : <ArrowRight />}
          </button>
        ))}
      </div>
      <div className="duelActions">
        <button
          className="round"
          data-lit={prompt === 'dash'}
          data-ready={stateOfFight?.canDash}
          aria-label="Dash"
          title="Dash · Shift"
          onPointerDown={() => {
            input.dash = true
          }}
          onClick={(e) => {
            if (e.detail === 0) input.dash = true
          }}
        >
          <Wind />
          <kbd>Shift</kbd>
        </button>
        <button
          className="round"
          data-lit={prompt === 'strike'}
          data-ready={stateOfFight?.canAttack}
          aria-label="Deflect"
          title={ability.name + ' · E'}
          onPointerDown={() => {
            input.action = true
          }}
          onClick={(e) => {
            if (e.detail === 0) input.action = true
          }}
        >
          <Icon />
          <kbd>E</kbd>
        </button>
      </div>
      {prompt && (
        <div className="battleCue" data-cue={prompt} role="status">
          {prompt === 'strike' ? (
            <>
              <Icon />
              Strike
            </>
          ) : prompt === 'dash' ? (
            <>
              <Wind />
              Dash
            </>
          ) : prompt === 'calm' ? (
            'Calmed'
          ) : prompt === 'broken' ? (
            'Seal broken'
          ) : prompt === 'victory' ? (
            'Well played!'
          ) : null}
        </div>
      )}
    </>
  )
}
function HUD() {
  const ui = useSession(),
    j = run(),
    s = story()
  const near = ui.near ? spot(ui.near, s, j.zone) : null
  const fight = ui.mode === 'fight'
  if (ui.dialog) return <Conversation page={ui.dialog} />
  return (
    <div className={'hud ' + (fight ? 'fight' : '')}>
      {!fight ? (
        <MiniMap />
      ) : (
        <div className="fightStatus" data-cue={ui.bout?.cue} data-hits={ui.bout?.hits}>
          <span className="duelHearts flex" aria-label={(ui.bout?.lives ?? 3) + ' hearts'}>
            {[1, 2, 3].map((i) => (
              <Heart key={i} fill={i <= (ui.bout?.lives ?? 3) ? 'currentColor' : 'none'} />
            ))}
          </span>
          <span className="duelSeals" aria-label={(ui.bout?.seals ?? 0) + ' of 3 seals'}>
            <Sparkle fill="currentColor" />
            {ui.bout?.seals ?? 0}/3
          </span>
          <span className="duelTime">{ui.bout?.remaining ?? 42}s</span>
        </div>
      )}
      <div className="tools flex gap-2">
        {fight ? (
          <>
            <button onClick={() => battleEnd('surrender')}>Surrender</button>
            <button onClick={() => battleEnd('skip')}>Skip</button>
          </>
        ) : (
          <button className="round" onClick={() => panel('journal')} aria-label="Journal">
            <BookOpen />
          </button>
        )}
        <button className="round" onClick={() => panel('pause')} aria-label="Pause">
          <Pause />
        </button>
      </div>
      {fight && <DuelPad />}
      {!fight && ui.toast && (
        <div
          role="status"
          className={'toast ' + (ui.toast.includes('remembered') ? 'saved' : '')}
          key={ui.toast}
        >
          {ui.toast.includes('remembered') ? (
            <>
              <Art name="moonflower" />
              <span className="sr-only">{ui.toast}</span>
              <span aria-hidden>Saved</span>
            </>
          ) : (
            <>
              <Sparkles />
              {ui.toast}
            </>
          )}
        </div>
      )}
      {!fight && ui.unsaved && (
        <div className="toast warning">Device storage unavailable. Keep this tab open.</div>
      )}
      {!fight && near && (
        <button className="context" onClick={() => interact(ui.near)}>
          <kbd>E</kbd>
          <span>{near.name}</span>
          <ChevronRight />
        </button>
      )}
      {!fight && (
        <div className="touch">
          <Thumb />
          <button
            className="round dash"
            aria-label="Run"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              input.run = true
              input.dash = true
            }}
            onLostPointerCapture={() => (input.run = false)}
            onPointerUp={() => (input.run = false)}
          >
            <Wind />
          </button>
          <button
            className={'round action ' + (near ? 'lit' : '')}
            aria-label="Interact"
            onClick={() => interact(ui.near)}
          >
            <Hand />
          </button>
        </div>
      )}
    </div>
  )
}
function Board() {
  const [category, change] = useState<BoardCategory>('bloom'),
    [data, set] = useState<BoardResponse>(),
    [error, failed] = useState(false),
    [tries, retry] = useState(0)
  useEffect(() => {
    let live = true
    set(undefined)
    failed(false)
    fetchBoard(category)
      .then((r) => {
        if (live) set(r)
      })
      .catch(() => {
        if (live) failed(true)
      })
    return () => {
      live = false
    }
  }, [category, tries])
  const desc = {
    bloom: 'Up to 1,000 blooms. Take your time. Equal scores share a rank.',
    speed:
      'Fresh journeys on foot. Teleports and replays don’t count. The clock includes reading and pauses.',
    combat: 'Won rounds only. 40% accuracy, 40% successful deflections, 20% clean dodges.',
    endings: 'Different endings you chose to post from this browser, out of five.',
  }
  return (
    <Window title="Friends’ scores">
      <div className="chips">
        {BOARD_CATEGORIES.map((k, i) => (
          <button key={k} aria-pressed={category === k} onClick={() => change(k)}>
            {['Blooms', 'Fastest', 'Guardian', 'Endings'][i]}
          </button>
        ))}
      </div>
      <p>{desc[category]}</p>
      {error ? (
        <div className="empty">
          <p>Scores are offline. Your journey can continue.</p>
          <button onClick={() => retry(tries + 1)}>
            <RefreshCcw />
            Retry
          </button>
        </div>
      ) : !data ? (
        <p role="status">Looking along the river…</p>
      ) : !data.entries.length ? (
        <div className="empty">
          <Art name="boat" />
          <h3>The river is quiet.</h3>
          <p>No one has posted a score here yet.</p>
        </div>
      ) : (
        <>
          <div className="board">
            {data.entries.map((v, i) => (
              <div key={i} className={v.me ? 'mine' : ''}>
                <b>#{v.rank}</b>
                <Art name={'pose' + v.avatar} />
                <div className="min-w-0 grow">
                  <bdi>{v.name}</bdi> {v.me && <small> · You</small>}
                  <small className="block">{v.stats.join(' / ')}</small>
                </div>
                <span className="badge" title={'Ending ' + v.ending}>
                  <Flower2 />
                  {v.ending}
                </span>
                <b>
                  {category === 'speed'
                    ? clock(v.result)
                    : v.result + (category === 'endings' ? ' / 5' : '')}
                </b>
              </div>
            ))}
          </div>
          <small>Build order · Strength / Intelligence / Agility / Empathy</small>
        </>
      )}
    </Window>
  )
}
function Plant() {
  const [flower, pick] = useState<Flower>('moonflower'),
    [message, say] = useState<FlowerMessage | null>(null),
    [error, failed] = useState(false),
    [busy, set] = useState(false)
  const j = run()
  const send = async () => {
    set(true)
    failed(false)
    try {
      await plant(submission(j), flower, message)
      if (run().id === j.id) mark('planted')
      fetchFlowers()
    } catch {
      failed(true)
    } finally {
      set(false)
    }
  }
  return (
    <Window title="Leave a flower" narrow>
      {j.planted ? (
        <div className="empty">
          <Art name={flower} />
          <h3>Your flower has taken root.</h3>
          <p>Someone else may find it beside the river.</p>
        </div>
      ) : (
        <>
          <p>Future visitors can see your bloom, name and message. Your scores stay separate.</p>
          <div className="plant grid grid-cols-4 gap-2">
            {FLOWERS.map((f) => (
              <button key={f} aria-label={f} aria-pressed={flower === f} onClick={() => pick(f)}>
                <Art name={f} />
              </button>
            ))}
          </div>
          <label>
            A note for someone else
            <select
              value={message || ''}
              onChange={(e) => say((e.target.value as FlowerMessage) || null)}
            >
              <option value="">No message</option>
              {FLOWER_MESSAGES.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          {error && <p role="alert">Couldn’t reach the river. Your flower hasn’t been confirmed.</p>}
          <button className="primary" onClick={send} disabled={busy}>
            <Flower2 />
            {busy ? 'Planting…' : error ? 'Retry' : 'Plant as ' + j.name}
          </button>
        </>
      )}
    </Window>
  )
}
function Results() {
  const { book } = useSession(),
    j = book.active!,
    s = story(j),
    [busy, set] = useState(false),
    [error, fail] = useState(false),
    [confirm, ask] = useState(false)
  const [copied, copy] = useState(false)
  const shareLink = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + '/')
      copy(true)
    } catch {
      copy(false)
      window.prompt('Copy this game link', location.origin + '/')
    }
  }
  const post = async () => {
    set(true)
    fail(false)
    try {
      await submit(submission(j))
      if (run().id === j.id) mark('posted')
    } catch {
      fail(true)
    } finally {
      set(false)
    }
  }
  const ending = endings.find((e) => e.id === s.ending)!
  const after = {
    '01': 'In the morning, there’s a damp little ring on your windowsill. Beside it lies a sheet of paper, ready to fold.',
    '02': 'By the next moonrise, you have learnt the names of every bend in the river. Brindle, at last, is asleep.',
    '03': 'A letter arrives from a place you’ve never heard of. It has no words. Just two wet little pawprints.',
    '04': 'Two cups on the table. A saucer under the tap. A small, insistent voice asking where you’ll go tomorrow.',
    '05': 'A new stream runs past your house. On either bank, footsteps small and large come and go all summer.',
  }
  return (
    <main className="results">
      <div className="forestCover" />
      <div className="veil" />
      <section className="paper report">
        <div className="eyebrow">
          Ending {s.ending} / 05 &nbsp; · &nbsp; {j.name}
        </div>
        <h2>{ending.title}</h2>
        <p>{after[ending.id]}</p>
        <div className="scoreLine">
          <div>
            <b>{bloom(s).toLocaleString('en')}</b>
            <small>Bloom score</small>
          </div>
          <div>
            <b>{clock(j.elapsed)}</b>
            <small>
              {j.mapTravel ? 'Map-assisted time' : j.replay ? 'Branch replay' : 'Journey time'}
            </small>
          </div>
          <div>
            <b>{book.gallery.length} / 5</b>
            <small>Endings</small>
          </div>
        </div>
        <details>
          <summary>Score & personal bests</summary>
          <p>
            {Object.entries(points(s))
              .map(([k, v]) => v + ' ' + k)
              .join(' · ')}
            {j.combat ? ' · Guardian ' + combatScore(j.combat) : ''}
          </p>
          <p>
            Best bloom {book.best}
            {book.speed ? ' · Fastest ' + clock(book.speed) : ''}
            {book.performance !== undefined ? ' · Best guardian ' + book.performance : ''}
          </p>
        </details>
        <div className="resultButtons">
          <button className="primary" onClick={() => panel('map')}>
            <MapIcon />
            Story map & replay
          </button>
          <button onClick={() => panel('plant')} disabled={j.planted}>
            {j.planted ? <Check /> : <Flower2 />}
            {j.planted ? 'Flower planted' : 'Plant a flower'}
          </button>
          <button onClick={() => (j.posted ? panel('board') : ask(true))}>
            <Trophy />
            {j.posted ? 'Score posted' : 'Post my score'}
          </button>
          <button onClick={() => panel('board')}>Friends’ scores</button>
        </div>
        <div className="flex justify-center items-center gap-5 flex-wrap">
          <button className="link" onClick={title}>
            {j.posted || j.planted ? 'Return to title' : 'Finish privately'}
          </button>
          <button className="link" onClick={shareLink}>
            {copied ? (
              <>
                <Check />
                Link copied
              </>
            ) : (
              'Copy game link'
            )}
          </button>
        </div>
        {confirm && !j.posted && (
          <Window title="Share this journey?" narrow onClose={() => ask(false)}>
            <p>
              Your name, traveller, gifts, results and ending number will be visible to others. Your best
              result appears on each board.
            </p>
            {error && <p role="alert">Posting failed. Your journey is saved here.</p>}
            <button className="primary" disabled={busy} onClick={post}>
              {busy ? 'Posting…' : error ? 'Retry' : 'Post as ' + j.name}
            </button>
          </Window>
        )}
      </section>
    </main>
  )
}
function Menu({ page }: { page: Panel }) {
  switch (page) {
    case 'settings':
      return <Settings />
    case 'atlas':
      return <MapWindow />
    case 'journal':
      return <Journal />
    case 'pause':
      return <PauseMenu />
    case 'map':
      return <StoryMap />
    case 'plant':
      return <Plant />
    case 'board':
      return <Board />
    case 'controls':
      return <Help />
  }
}
export function App() {
  const ui = useSession(),
    root = useRef<HTMLDivElement>(null),
    stage = useRef<HTMLDivElement>(null)
  const [loadError, fail] = useState(false)
  const live = ui.mode === 'play' || ui.mode === 'fight' || ui.mode === 'ride'
  useEffect(() => {
    let game: { destroy: (b: boolean) => void } | undefined,
      live = true
    const saved = state().book.active
    const first = saved && !story(saved).ending ? saved.zone : 'arrival'
    // Start the destination image at the same time as Phaser and the sprites.
    void background(first).catch(() => {})
    void Promise.all([import('../game/forest'), loadSprites()])
      .then(([mod, sprites]) => {
        if (!live) return
        game = mod.mountGame(stage.current!, sprites)
        warmLandscapes()
      })
      .catch(() => fail(true))
    const up = (e: KeyboardEvent) => input.keys.delete(e.code)
    document.addEventListener('keydown', keyControls)
    document.addEventListener('keyup', up)
    return () => {
      live = false
      game?.destroy(true)
      document.removeEventListener('keydown', keyControls)
      document.removeEventListener('keyup', up)
    }
  }, [])
  useEffect(() => {
    document.documentElement.style.setProperty('--scale', String(ui.pref.size))
    document.documentElement.classList.toggle('reduce', ui.pref.reduced)
    document.documentElement.classList.toggle('contrast', ui.pref.contrast)
  }, [ui.pref])
  const top = ui.panels.at(-1)
  return (
    <div className="game" ref={root} onPointerDownCapture={unlock} onKeyDownCapture={unlock}>
      <div ref={stage} id="world" className={live ? 'active' : ''} aria-hidden="true" />
      {ui.mode === 'title' ? (
        <Arrival />
      ) : ui.mode === 'create' ? (
        <Creator />
      ) : ui.mode === 'result' ? (
        <Results />
      ) : !ui.ready ? (
        <div className="loading" role="status" aria-live="polite">
          <Art name="boat" />
          {ui.missingArt ? (
            <>
              <span>The river paused. Check your connection.</span>
              <button className="primary" onClick={() => put({ missingArt: false })}>
                <RefreshCcw /> Try again
              </button>
            </>
          ) : (
            <span>Folding the river…</span>
          )}
        </div>
      ) : ui.mode === 'ride' ? (
        <div className="closing">
          <p key={ui.rideText}>{ui.rideText}</p>
          <button aria-label="Skip closing scene" onClick={endRide}>
            <FastForward />
            Skip
          </button>
        </div>
      ) : (
        <HUD />
      )}
      {top && <Menu key={top} page={top} />}
      {loadError && (
        <div className="overlay">
          <div className="paper">
            <p>The forest couldn’t load. Reconnect and try again.</p>
            <button onClick={() => location.reload()}>Reload</button>
          </div>
        </div>
      )}
    </div>
  )
}
