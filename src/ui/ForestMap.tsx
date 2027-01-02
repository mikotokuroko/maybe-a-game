import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Compass, Footprints, Sparkle, X, Orbit } from 'lucide-react'
import { artURL } from '../game/assets'
import { guide, objective, targets } from '../game/encounters'
import { teleport, teleportLanding, shortcuts } from '../game/travel'
import { panel, put, release, run, state, story, useSession } from '../game/session'
import { map, path, routeBetween, zones, dist, waypoint, type XY, type Zone } from '../game/world'
import './forest-map.css'

// Centre of each landmark in the illustration, in percent.
const pins: Record<Zone, [number, number, string]> = {
  arrival: [55, 88, 'Bank'],
  grove: [48, 67, 'Grove'],
  hollow: [17, 73, 'Hollow'],
  lily: [79, 51, 'Lily'],
  orchard: [25, 51, 'Orchard'],
  village: [14, 32, 'Village'],
  meadow: [49, 40, 'Meadow'],
  rapids: [58, 24, 'Rapids'],
  falls: [84, 20, 'Falls'],
  spring: [37, 12, 'Spring'],
}
function setCourse(zone: Zone, id?: string) {
  release()
  put({ destination: { zone, id }, panels: [] })
}

export function MiniMap() {
  const j = run(),
    scene = map[j.zone],
    s = story(j)
  const destination = useSession((v) => v.destination)
  const player = useRef<SVGCircleElement>(null)
  const star = useRef<SVGGElement>(null)
  const line = useRef<SVGPolylineElement>(null)
  const next = objective(j, s)
  const focus = () => (destination && waypoint(j.zone, destination)) || guide(j, s)
  useLayoutEffect(() => {
    let last: XY | undefined
    let prior = ''
    let points: XY[] = []
    let lastTime = 0,
      frame = 0
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick)
      if (time - lastTime < 55 || run() !== j || state().panels.length) return
      lastTime = time
      const p = j.pos
      player.current?.setAttribute('cx', String(p[0]))
      player.current?.setAttribute('cy', String(p[1]))
      const id = focus()
      const target = id.startsWith('to-') ? scene.exits[id.slice(3) as Zone] : scene.spots[id]
      if (!target) return
      if (prior !== id) star.current?.setAttribute('transform', 'translate(' + target.join(' ') + ')')
      // Keep the dotted guidance on land, including bends and fords. Only
      // recompute the grid route on a meaningful change in position.
      if (!last || prior !== id || dist(last, p) > 54) {
        last = [...p]
        prior = id
        points = path(j.zone, p, target, s)
      }
      const close = dist(p, target) < 103
      star.current?.setAttribute('opacity', close ? '0.64' : '1')
      line.current?.setAttribute('points', close ? '' : [p, ...points].map((a) => a.join(',')).join(' '))
    }
    tick(100)
    return () => cancelAnimationFrame(frame)
  }, [j, s, destination])
  const here = state().near
  return (
    <div className="navigator">
      <button
        className="miniMap"
        aria-label="Forest map"
        title="Forest map (M)"
        onClick={() => panel('atlas')}
      >
        <span className="place sr-only" aria-live="polite">
          {scene.name}
        </span>
        <img src={artURL(j.zone)} alt="" />
        <svg aria-hidden viewBox="0 0 1536 1024">
          <polyline
            ref={line}
            stroke="#fff0b0"
            strokeWidth="24"
            strokeDasharray="8 52"
            strokeLinecap="round"
            fill="none"
          />
          {Object.entries(scene.exits).map(([name, [x, y]]) => (
            <circle key={name} cx={x} cy={y} r="39" fill="#fdf4d3" stroke="#183e39" strokeWidth="19" />
          ))}
          <g ref={star}>
            <path
              d="M0 -96 L31 -29 94 0 31 29 0 96 -31 29 -94 0 -31 -29Z"
              strokeLinejoin="round"
              stroke="#633909"
              strokeWidth="26"
              fill="#ffce4c"
            />
            <path
              d="M0 -74L19 -17 72 0 19 17 0 74 -19 17 -72 0 -19 -17Z"
              fill="#ffdf58"
              stroke="#fff4ca"
              strokeWidth="13"
            />
          </g>
          <circle
            ref={player}
            cx={j.pos[0]}
            cy={j.pos[1]}
            r="53"
            stroke="#fffceb"
            strokeWidth="24"
            fill="#00e2ef"
          />
        </svg>
        <span className="mapRose">
          <Compass />
        </span>
      </button>
      {destination ? (
        <button className="nextTask" onClick={() => release()} aria-label="Stop walking">
          <Footprints />
          {pins[destination.zone][2]}
          <X />
        </button>
      ) : (
        here !== guide(j, s) && (
          <button
            className="nextTask"
            onClick={() => setCourse(next.zone, next.id)}
            aria-label={'Guide me. ' + next.label}
          >
            <Sparkle fill="currentColor" />
            {next.label.replace(/\.$/, '')}
          </button>
        )
      )}
    </div>
  )
}

export function ForestMap({ nearby }: { nearby: () => void }) {
  const j = run(),
    s = story(),
    next = objective(j, s)
  const [chosen, choose] = useState<Zone>(next.zone)
  const connected = useMemo(() => shortcuts(j, s), [j, s])
  const route = routeBetween(j.zone, chosen)
  const here = chosen === j.zone
  return (
    <div className="atlasLayout">
      <div className="atlasScene">
        <img src="/art/atlas.webp" alt="" />
        <svg className="atlasLines" viewBox="0 0 1000 800" aria-hidden>
          {zones.flatMap((from) =>
            (Object.keys(map[from].exits) as Zone[]).map((to) => {
              if (from > to) return null
              const [a, b] = pins[from],
                [c, d] = pins[to]
              const active =
                route.includes(from) &&
                route.includes(to) &&
                Math.abs(route.indexOf(from) - route.indexOf(to)) === 1
              const line =
                'M' +
                [a * 10, b * 8].join(' ') +
                ' Q' +
                [(a + c) * 5 + (b - d) * 1.3, (b + d) * 4 + (c - a) * 1.3, c * 10, d * 8].join(' ')
              return (
                <g key={from + '-' + to} opacity={active ? 1 : 0.67}>
                  <path
                    d={line}
                    fill="none"
                    stroke="#122b20"
                    strokeWidth={active ? 12 : 6}
                    strokeLinecap="round"
                    strokeDasharray="3 14"
                  />
                  <path
                    d={line}
                    fill="none"
                    stroke={active ? '#ffd453' : '#fff7d5'}
                    strokeWidth={active ? 8 : 3}
                    strokeLinecap="round"
                    strokeDasharray="3 14"
                  />
                </g>
              )
            }),
          )}
        </svg>
        {zones.map((z) => {
          const [x, y, short] = pins[z]
          return (
            <button
              key={z}
              className="mapStop"
              style={{ left: x + '%', top: y + '%' } as CSSProperties}
              aria-current={j.zone === z ? 'location' : undefined}
              aria-label={map[z].name}
              aria-pressed={z === chosen}
              title={map[z].name}
              onClick={() => choose(z)}
            >
              {j.zone === z && <i />}
              {next.zone === z && <Sparkle fill="currentColor" />}
              {short}
            </button>
          )
        })}
      </div>
      <div className="atlasFoot">
        <div>
          <h3>{map[chosen].name}</h3>
          {chosen === next.zone ? (
            <span>
              <Sparkle fill="currentColor" />
              {next.label}
            </span>
          ) : here ? (
            <span>
              <i />
              You’re here
            </span>
          ) : (
            route.length > 2 && (
              <span>
                <Footprints />
                Via {map[route[1]].name}
              </span>
            )
          )}
        </div>
        {here ? (
          <button className="primary" onClick={nearby}>
            <Compass />
            Show landmarks
          </button>
        ) : (
          <TravelActions
            id={'world:' + chosen}
            canJump={connected.has(chosen)}
            walk={() => setCourse(chosen)}
          />
        )}
      </div>
    </div>
  )
}
function TravelActions({ id, canJump, walk }: { id: string; canJump: boolean; walk: () => void }) {
  const [error, fail] = useState<string>()
  return (
    <div className="mapActions">
      <div>
        <button className="primary" onClick={walk}>
          <Footprints />
          Walk here
        </button>
        {canJump && (
          <button className="warp" onClick={() => fail(teleport(id) ? undefined : id)}>
            <Orbit />
            Teleport
          </button>
        )}
      </div>
      {error === id ? (
        <small role="status">Pick a new marker</small>
      ) : (
        canJump && !run().replay && <small>Teleport skips the Fastest board</small>
      )}
    </div>
  )
}

// The player keeps their exact coordinates. Move closely spaced buttons
// apart and tether them to their original landmarks on small screens.
function separate(points: XY[], player: XY) {
  const clip = ([x, y]: XY): XY => [Math.max(108, Math.min(1428, x)), Math.max(108, Math.min(916, y))]
  const pins = points.map(clip)
  for (let pass = 0; pass < 45; pass++) {
    let stable = true
    pins.forEach((a, i) => {
      for (let k = i + 1; k <= pins.length; k++) {
        const b = k === pins.length ? player : pins[k]
        const distance = dist(a, b)
        const gap = (b === player ? 153 : 198) - distance
        if (gap < 0.25) continue
        stable = false
        const ux = distance ? (a[0] - b[0]) / distance : 1,
          uy = distance ? (a[1] - b[1]) / distance : 0
        const dx = ux * gap * (b === player ? 1 : 0.5),
          dy = uy * gap * (b === player ? 1 : 0.5)
        ;[a[0], a[1]] = clip([a[0] + dx, a[1] + dy])
        if (b !== player) [b[0], b[1]] = clip([b[0] - dx, b[1] - dy])
      }
    })
    if (stable) break
  }
  return pins
}
const where = ([x, y]: XY) => ({ left: x / 15.36 + '%', top: y / 10.24 + '%' })
const icons: Record<string, string> = {
  fork: 'spirit',
  bridge: 'plank',
  reflection: 'boat',
  willow: 'leaves',
}
function caption(id: string, name: string) {
  if (id.startsWith('light')) return 'Light ' + (1 + Number(id.slice(5)))
  if (id.startsWith('plank')) return 'Board ' + id.slice(5)
  return name
}
export function NearbyMap() {
  const j = run(),
    s = story(j),
    focus = guide(j, s)
  const [chosen, choose] = useState(focus)
  const local = useMemo(() => {
    const all = targets(j.zone, s)
    const coords = separate(
      all.map((t) => t.p),
      j.pos,
    )
    return all.map((v, i) => ({ ...v, pin: coords[i] }))
  }, [j, s, state().flowers])
  const active = local.find((m) => m.id === chosen) ?? local[0]
  const course = useMemo(() => path(j.zone, j.pos, active.p, s), [j, s, active])
  const landing = useMemo(() => teleportLanding(j.zone, j.pos, active.p, s), [j, s, active])
  return (
    <div className="atlasLayout nearbyLayout">
      <div className="atlasScene nearbyScene" role="group" aria-label={'Map of ' + map[j.zone].name}>
        <img src={artURL(j.zone)} alt="" draggable={false} />
        <svg className="atlasLines" viewBox="0 0 1536 1024" aria-hidden>
          {local.map(
            ({ p, pin, id }) =>
              dist(p, pin) > 44 && (
                <line
                  key={id}
                  x1={p[0]}
                  y1={p[1]}
                  x2={pin[0]}
                  y2={pin[1]}
                  stroke="#fce4b0"
                  strokeWidth="5"
                />
              ),
          )}
          <polyline
            points={[j.pos, ...course].map((p) => p.join(',')).join(' ')}
            fill="none"
            stroke="#ffe5a2"
            strokeWidth="15"
            strokeDasharray="2 39"
            strokeLinecap="round"
          />
          <circle r="33" cx={j.pos[0]} cy={j.pos[1]} fill="#00e2ef" stroke="#fffceb" strokeWidth="12" />
        </svg>
        {local.map(({ id, name, pin, art }) => (
          <button
            key={id}
            aria-label={name}
            className="mapPin"
            title={caption(id, name)}
            aria-pressed={active.id === id}
            style={where(pin)}
            onClick={() => choose(id)}
          >
            {art || icons[id] ? (
              <img src={artURL(art ?? icons[id])} alt="" draggable={false} />
            ) : (
              <Compass />
            )}
            {focus === id && <Sparkle className="pinStar" fill="currentColor" />}
          </button>
        ))}
      </div>
      <div className="atlasFoot">
        <div aria-live="polite">
          <h3>{caption(active.id, active.name)}</h3>
          <span>
            <i />
            {map[j.zone].name}
          </span>
        </div>
        <TravelActions id={active.id} canJump={!!landing} walk={() => setCourse(j.zone, active.id)} />
      </div>
    </div>
  )
}
