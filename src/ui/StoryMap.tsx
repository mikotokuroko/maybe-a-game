import { useState, useRef, useLayoutEffect, type PointerEvent } from 'react'
import {
  Check,
  GitFork,
  List,
  Minus,
  Plus,
  RotateCcw,
  Eye,
  EyeOff,
  Lock,
  Flower2,
  Signpost,
  Droplets,
} from 'lucide-react'
import { Art, Window } from './App'
import { useSession, story, restart } from '../game/session'
import { graph, endings, matches, bridges, type Rule, trustActs, type Ending } from '../shared/story'

type Knot = [string, number, number, string]
const chartW = 1440,
  chartH = 1600
const art = ['boat', 'leaves', 'letter', 'bound', 'moonflower']
const bridgeArt = ['log', 'stone', 'pad', 'turtle', 'plank']
const crossings: Knot[] = bridges.map((id, i) => [id, 111 + 197 * i, 342, bridgeArt[i]])
const finalNodes: Knot[] = endings.map((e, i) => ['end' + e.id, 150 + i * 285, 1512, art[i]])
const knots: Knot[] = [
  ['note', 720, 67, 'boat'],
  ['follow', 500, 197, 'spirit'],
  ['orchard', 1173, 197, 'apple'],
  ...crossings,
  ['crossed', 505, 485, 'sign'],
  ['apple', 1173, 319, 'apple'],
  ['kite', 1173, 417, 'kite'],
  ['bell', 1173, 515, 'bell'],
  ['give', 273, 634, 'mice'],
  ['keep', 732, 634, 'boat'],
  ['read', 1050, 634, 'letter'],
  ['leave', 1301, 634, 'fairy'],
  ['wish', 1301, 741, 'light'],
  ['moth', 720, 819, 'moth'],
  ['home', 720, 917, 'bellflower'],
  ['victory', 235, 1053, 'leaves'],
  ['negotiate', 560, 1053, 'wave'],
  ['surrender', 879, 1053, 'berries'],
  ['skip', 1204, 1053, 'waterlily'],
  ['reflection', 720, 1182, 'moonflower'],
  ...finalNodes,
]
const points = new Map(knots.map(([key, x, y]) => [key, { x, y }]))
const edges = [
  ['note', 'follow', 'River'],
  ['note', 'orchard', 'Trees'],
  ...bridges.flatMap((id, i) => [
    ['follow', id, ['Strength', 'Intelligence', 'Agility', 'Empathy', 'Any gift'][i]],
    [id, 'crossed', ''],
  ]),
  ['orchard', 'apple', 'Trail'],
  ['apple', 'kite', ''],
  ['kite', 'bell', ''],
  ['bell', 'read', 'Seal'],
  ['bell', 'leave', 'Tracks'],
  ['leave', 'wish', 'Village'],
  ['crossed', 'keep', 'Keepsake'],
  ['crossed', 'give', 'Rescue'],
  ...['give', 'keep', 'read', 'wish'].map((id) => [id, 'moth', '']),
  ['moth', 'home', ''],
  ...['victory', 'negotiate', 'surrender', 'skip'].flatMap((id, i) => [
    ['home', id, ['Game', 'Conversation', 'Truce', 'Detour'][i]],
    [id, 'reflection', ''],
  ]),
  ...endings.map((e) => ['reflection', 'end' + e.id, '']),
]
const groups = [
  ['Arrival Bank', ['note']],
  ['Whispering Grove', ['follow', 'orchard']],
  ['Lily Crossing', [...bridges, 'give', 'keep']],
  ['Forgotten Orchard', ['apple', 'kite', 'bell', 'read', 'leave', 'wish']],
  ['Glasswing Meadow', ['moth', 'home']],
  ['Silver Rapids', ['victory', 'negotiate', 'surrender', 'skip']],
  ['The First Spring', ['reflection']],
] as const
function parts(rule: Rule) {
  return 'all' in rule ? rule.all : 'any' in rule ? rule.any : [rule]
}
function wording(rule: Rule, show: boolean, known: string[]): string {
  if ('all' in rule) return rule.all.map((x) => wording(x, show, known)).join(' AND ')
  if ('any' in rule) return rule.any.map((x) => wording(x, show, known)).join(' OR ')
  if ('trust' in rule) return show ? rule.trust + ' different acts of trust' : '???'
  if ('event' in rule) return show || known.includes(rule.event) ? graph[rule.event].label : '???'
  return ''
}
export function StoryMap() {
  const { book, pref } = useSession()
  const s = book.active ? story() : undefined
  const [list, setList] = useState(() => innerWidth < 700 || innerHeight < 520),
    [reveal, show] = useState(false)
  const [scale, zoom] = useState(() =>
    innerWidth < 700 ? 0.89 : Math.max(0.63, Math.min(0.7, (innerWidth - 100) / chartW)),
  )
  const [focus, pick] = useState<Ending>(s?.ending || book.gallery[0])
  const [replay, confirm] = useState(false)
  const vp = useRef<HTMLDivElement>(null),
    drag = useRef<number[]>([]),
    centre = useRef([chartW / 2, 0])
  const chosen = endings.find((e) => e.id === focus)!
  const known = (id: string) =>
    id === 'crossed' ? bridges.some((k) => book.known.includes(k)) : book.known.includes(id)
  const active = (id: string) => (id === 'crossed' ? !!s?.crossing : s?.seen.has(id))
  const visible = (id: string) => reveal || known(id)
  const chosenKnown = visible('end' + focus)
  const start = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    drag.current = [e.clientX, e.clientY, el.scrollLeft, el.scrollTop]
  }
  const pan = (e: PointerEvent) => {
    const el = e.currentTarget
    if (!el.hasPointerCapture(e.pointerId)) return
    const [x, y, l, t] = drag.current
    el.scrollTo(l + x - e.clientX, t + y - e.clientY)
  }
  const changeZoom = (delta: number) => {
    const n = vp.current
    if (n)
      centre.current = [
        (n.scrollLeft + n.clientWidth / 2) / scale,
        (n.scrollTop + n.clientHeight / 2) / scale,
      ]
    zoom(Math.max(0.4, Math.min(1.9, scale + delta)))
  }
  useLayoutEffect(() => {
    const n = vp.current
    if (n)
      n.scrollTo(
        centre.current[0] * scale - n.clientWidth / 2,
        centre.current[1] * scale - n.clientHeight / 2,
      )
  }, [scale, list, replay])
  const jump = (y: number, x = chartW / 2) => {
    const n = vp.current
    if (n)
      n.scrollTo({
        left: x * scale - n.clientWidth / 2,
        top: y * scale - n.clientHeight / 2,
        behavior: pref.reduced ? 'instant' : 'smooth',
      })
  }
  const selectEnding = (id: Ending) => {
    pick(id)
    if (!list) jump(1460, points.get('end' + id)!.x)
  }
  const related = (id: string) =>
    chosenKnown && parts(chosen.rule).some((r) => 'event' in r && r.event === id)
  const ruleTag = 'any' in chosen.rule ? 'OR' : 'all' in chosen.rule ? 'AND' : ''
  const details = (
    <div className="conditions" aria-live="polite">
      <div className="mapHeading">
        <h3>
          {chosen.id} · {chosenKnown ? chosen.title : '???'}
        </h3>
        {book.gallery.includes(focus) && (
          <span className="earned">
            <Flower2 />
            Remembered
          </span>
        )}
      </div>
      {chosenKnown ? (
        <>
          <div className="conditionsRow">
            {ruleTag && <b>{ruleTag}</b>}
            {parts(chosen.rule).map((rule, i) => (
              <span key={i} className={s && matches(s, rule) ? 'met' : ''}>
                {s && matches(s, rule) ? '✓ ' : '○ '}
                {wording(rule, true, book.known)}
                {'trust' in rule && s ? ' (' + s.trust + ')' : ''}
              </span>
            ))}
          </div>
          {parts(chosen.rule).some((r) => 'trust' in r) && (
            <div className="acts">
              {trustActs.map(([id, label]) => (
                <small key={id}>
                  {active(id) ? '✓ ' : '○ '}
                  {visible(id) ? label : '???'}
                </small>
              ))}
            </div>
          )}
        </>
      ) : (
        <p>{chosen.hint}</p>
      )}
    </div>
  )
  return (
    <Window title="The paths we took" wide>
      <div className="mapToolbar">
        <button
          onClick={() => {
            setList(!list)
            confirm(false)
          }}
        >
          {list ? <GitFork /> : <List />}
          {list ? 'Flowchart' : 'List'}
        </button>
        <button aria-pressed={reveal} onClick={() => show(!reveal)}>
          {reveal ? <EyeOff /> : <Eye />}
          {reveal ? 'Hide spoilers' : 'Reveal'}
        </button>
        <button aria-pressed={replay} onClick={() => confirm(!replay)}>
          <RotateCcw />
          Replay
        </button>
        {!list && !replay && (
          <>
            <button aria-label="Zoom out" onClick={() => changeZoom(-0.12)}>
              <Minus />
            </button>
            <button aria-label="Zoom in" onClick={() => changeZoom(0.12)}>
              <Plus />
            </button>
            <span className="grow" />
            <button onClick={() => jump(177)}>
              <Signpost />
              Fork
            </button>
            <button onClick={() => jump(938)}>
              <Droplets />
              Rapids
            </button>
            <button onClick={() => jump(1458)}>
              <Flower2 />
              Endings
            </button>
          </>
        )}
      </div>
      {replay ? (
        <div>
          <p>
            Choose a moonflower to start a new branch. Later events will be replaced. Your gallery and
            bests stay safe. Replays don’t count for speed.
          </p>
          <div className="localPaths">
            {book.checkpoints.map((c) => (
              <button key={c.id} onClick={() => restart(c.id)}>
                <Art name="moonflower" />
                {c.title}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="legend">
            <i />
            This journey &nbsp; <i />
            Discovered &nbsp; <i />
            Unexplored
          </div>
          {list ? (
            <>
              <div className="mapList">
                {endings.map((e) => (
                  <button key={e.id} onClick={() => selectEnding(e.id)} aria-pressed={focus === e.id}>
                    <span>{e.id}</span>
                    <div className="grow text-left">
                      <b>{visible('end' + e.id) ? e.title : '???'}</b>
                      <small>{visible('end' + e.id) ? wording(e.rule, true, book.known) : e.hint}</small>
                    </div>
                    {book.gallery.includes(e.id) ? <Check /> : <Lock />}
                  </button>
                ))}
              </div>
              {details}
              <div className="chapterList">
                {groups.map(([section, ids]) => (
                  <div key={section}>
                    <strong>{section}</strong>
                    <div>
                      {ids.map((id) => (
                        <span key={id} className={active(id) ? 'current' : known(id) ? 'known' : ''}>
                          {active(id) ? '✓ ' : ''}
                          {visible(id) ? graph[id].label : '???'}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div
                className="mapView"
                aria-label="Branching story map"
                tabIndex={0}
                ref={vp}
                onPointerDown={start}
                onPointerMove={pan}
              >
                <div style={{ width: chartW * scale, height: chartH * scale }}>
                  <div
                    className="mapCanvas"
                    style={{ transform: 'scale(' + scale + ')', width: chartW, height: chartH }}
                  >
                    <svg className="paths" width={chartW} height={chartH} aria-hidden>
                      {edges.map(([a, b, t]) => {
                        const { x, y } = points.get(a)!,
                          { x: u, y: v } = points.get(b)!,
                          isEnding = b.startsWith('end')
                        const mid = isEnding ? y + 78 : (y + v) / 2
                        const txtX = a === 'follow' ? x + (u - x) * 0.75 : (x + u) / 2
                        const isActive = active(a) && active(b),
                          isKnown = known(a) && known(b)
                        const cls = isActive ? 'travelled' : isKnown ? 'explored' : ''
                        const route =
                          ['orchard', 'apple', 'kite', 'bell', 'read', 'leave', 'wish'].includes(a) ||
                          b === 'orchard'
                            ? 'letterRoad'
                            : a === 'follow' || b === 'follow' || a === 'crossed' || b === 'crossed'
                              ? 'boatRoad'
                              : ''
                        return (
                          <g key={a + b} className={route + ' ' + cls}>
                            <path
                              d={
                                'M' +
                                x +
                                ' ' +
                                (y + 29) +
                                ' C' +
                                x +
                                ' ' +
                                mid +
                                ' ' +
                                u +
                                ' ' +
                                mid +
                                ' ' +
                                u +
                                ' ' +
                                (isEnding ? 1293 : v - 29) +
                                (isEnding ? ' L' + u + ' ' + (v - 29) : '')
                              }
                            />
                            {t && (
                              <text x={txtX} y={mid + (a === 'follow' ? 17 : 5)}>
                                {t}
                              </text>
                            )}
                          </g>
                        )
                      })}
                    </svg>
                    {knots.map(([id, x, y, icon]) => {
                      const unlocked = visible(id)
                      const title =
                        id === 'crossed' ? 'OR · Cross the river' : unlocked ? graph[id].label : '???'
                      const cls =
                        'node ' +
                        (active(id) ? 'current' : known(id) ? 'known' : 'unknown') +
                        (related(id) ? ' required' : '')
                      const ending = endings.find((e) => 'end' + e.id === id)
                      if (ending)
                        return (
                          <div key={id}>
                            <div
                              className={'gate ' + (focus === ending.id ? 'selected' : '')}
                              style={{ left: x - 118, top: 1295 }}
                            >
                              <b>
                                {'any' in ending.rule ? 'OR' : 'all' in ending.rule ? 'AND' : 'SPRING'}
                              </b>
                              {parts(ending.rule).map((rule, i) => (
                                <small key={i}>
                                  {s && matches(s, rule) ? '✓ ' : ''}
                                  {wording(rule, unlocked, book.known)}
                                </small>
                              ))}
                            </div>
                            <button
                              className={cls + ' finalNode'}
                              aria-pressed={focus === ending.id}
                              style={{ left: x - 118, top: y - 40 }}
                              onClick={() => selectEnding(ending.id)}
                            >
                              {unlocked ? <Art name={icon} /> : <Lock />}
                              <span>
                                {ending.id} · {title}
                              </span>
                            </button>
                          </div>
                        )
                      return (
                        <div key={id} className={cls} style={{ left: x - 92, top: y - 34 }}>
                          {unlocked ? <Art name={icon} /> : <Lock />}
                          <span>{title}</span>
                          {active(id) && <Check className="done" />}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
              {details}
            </>
          )}
        </>
      )}
    </Window>
  )
}
