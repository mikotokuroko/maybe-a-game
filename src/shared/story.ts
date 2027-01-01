import { combatScore, COMBAT_MAX_ATTEMPTS, COMBAT_MAX_EVENTS, type CombatResult } from '../game/round'

export type Stats = [number, number, number, number]
export const presets: Stats[] = [
  [4, 1, 2, 1],
  [1, 4, 1, 2],
  [1, 2, 4, 1],
  [1, 1, 2, 4],
  [2, 2, 2, 2],
]
export const traits = [
  ['Strength', 'Roll a log. Reflect from farther away.', 'Double your push.'],
  ['Intelligence', 'Read stones. See waves sooner.', 'See the moth’s flower by name.'],
  ['Agility', 'Leap across lilies. Dash more often.', 'Sprint faster on dry land.'],
  ['Empathy', 'Call turtles. Calm a ripple.', 'Hear the river guardian’s thoughts.'],
]
export const cast = [
  ['Fern', 'Woman'],
  ['Dahlia', 'Woman'],
  ['Iris', 'Woman'],
  ['Rowan', 'Man'],
  ['Clover', 'Man'],
  ['Aster', 'Nonbinary'],
]
export type Submission = {
  id: string
  name: string
  avatar: number
  stats: Stats
  events: string[]
  elapsed: number
  replay: boolean
  combat?: CombatResult
}
export type Route = 'follow' | 'orchard'
export type Guardian = 'victory' | 'negotiate' | 'surrender' | 'skip'
export type Ending = '01' | '02' | '03' | '04' | '05'
export type Bridge = 'log' | 'stones' | 'lilies' | 'turtles' | 'planks'
export type Story = {
  route?: Route
  boat?: 'keep' | 'give'
  letter?: 'read' | 'leave'
  crossing?: Bridge
  guardian?: Guardian
  ending?: Ending
  seen: Set<string>
  stats: Stats
  trust: number
  kindness: number
  curiosity: number
  memories: number
  lights: number
}
type Choice = Pick<Story, 'route' | 'boat' | 'letter' | 'crossing' | 'guardian' | 'ending'>
export type Rule =
  | { event: string }
  | { all: Rule[] }
  | { any: Rule[] }
  | { stat: number; min: number }
  | { trust: number }
  | { absent: keyof Choice }
  | { not: string }
const event = (event: string): Rule => ({ event })
const all = (...rules: (Rule | string)[]): Rule => ({
  all: rules.map((v) => (typeof v === 'string' ? event(v) : v)),
})
const any = (...rules: (Rule | string)[]): Rule => ({
  any: rules.map((v) => (typeof v === 'string' ? event(v) : v)),
})
const empty = (absent: keyof Choice): Rule => ({ absent })
const not = (id: string): Rule => ({ not: id })
export function matches(s: Story, c: Rule): boolean {
  if ('event' in c) return s.seen.has(c.event)
  if ('any' in c) return c.any.some((x) => matches(s, x))
  if ('all' in c) return c.all.every((x) => matches(s, x))
  if ('trust' in c) return s.trust >= c.trust
  if ('absent' in c) return !s[c.absent]
  if ('not' in c) return !s.seen.has(c.not)
  return s.stats[c.stat] >= c.min
}
export const endings: { id: Ending; title: string; action: string; rule: Rule; hint: string }[] = [
  {
    id: '01',
    title: 'The Promise',
    action: 'Let the river take me home',
    rule: event('reflection'),
    hint: 'Find the spring.',
  },
  {
    id: '02',
    title: 'The New Guardian',
    action: 'Stay and guard the spring',
    rule: any('victory', 'negotiate'),
    hint: 'Earn someone’s respect at the rapids.',
  },
  {
    id: '03',
    title: 'A Gentle Goodbye',
    action: 'Set my friend free',
    rule: all('orchard', 'read'),
    hint: 'An old letter can change a promise.',
  },
  {
    id: '04',
    title: 'Two Travellers',
    action: 'Invite my friend home',
    rule: all('follow', 'keep', { trust: 3 }),
    hint: 'Make room in the boat for someone who trusts you.',
  },
  {
    id: '05',
    title: 'Where Summer Never Ends',
    action: 'Open a passage between worlds',
    rule: all('follow', 'give', 'negotiate'),
    hint: 'An act of generosity and a secret can join two shores.',
  },
]
export const eligible = (s: Story) =>
  s.seen.has('reflection') ? endings.filter((e) => matches(s, e.rule)) : []
type Count = 'trust' | 'kindness' | 'curiosity' | 'memories' | 'lights'
type Node = { label: string; when: Rule; set?: Choice; add?: Count[]; hint?: string }
export const graph: Record<string, Node> = Object.create(null)
function node(id: string, label: string, when: Rule = event('note'), set?: Choice, add?: Count[]) {
  graph[id] = { label, when, set, add }
}
node('note', 'The paper boat', all())
node('follow', 'Follow the spirit', all('note', empty('route')), { route: 'follow' })
node('orchard', 'Explore alone', all('note', empty('route')), { route: 'orchard' })
export const bridges: Bridge[] = ['log', 'stones', 'lilies', 'turtles', 'planks']
const atBridge = all('follow', empty('crossing'))
for (let i = 1; i <= 3; i++) node('plank' + i, 'Board ' + i, atBridge)
const methods = [
  'Roll a log',
  'Read the stones',
  'Leap across lilies',
  'Call the turtles',
  'Lay three planks',
]
for (const [i, b] of bridges.entries()) {
  const r = i === 4 ? all('plank1', 'plank2', 'plank3') : { stat: i, min: 3 }
  node(b + '1', methods[i] + ' · first step', all(atBridge, r))
  node(b + '2', methods[i] + ' · second step', all(atBridge, b + '1'))
  node(
    b,
    methods[i],
    all(atBridge, r, i === 0 ? any('log2', all('log1', { stat: 0, min: 4 })) : event(b + '2')),
    { crossing: b },
  )
}
const rescued = all('follow', any(...bridges), empty('boat'))
node('give', 'Give the boat', rescued, { boat: 'give' })
node('keep', 'Keep the boat', rescued, { boat: 'keep' })
node('apple', 'A star-cut apple', event('orchard'), undefined, ['curiosity'])
node('kite', 'The red kite', event('apple'), undefined, ['curiosity'])
node('bell', 'The orchard bell', event('kite'), undefined, ['curiosity'])
node('read', 'Read the letter', all('bell', empty('letter')), { letter: 'read' })
node('leave', 'Leave it sealed', all('bell', empty('letter')), { letter: 'leave' })
node('village', 'Follow fairy tracks', event('leave'), undefined, ['curiosity'])
node('wish', 'Light the little windows', event('village'))
export const ready = any('give', 'keep', 'read', 'wish')
node('moth', 'Meet the glasswing', ready)
node('home', 'Find its flower', event('moth'))
const unresolved = all('home', empty('guardian'))
node('question', 'Ask about the watch', unresolved)
node('answer', 'Listen to the river', all(unresolved, 'question'))
node('negotiate', 'Learn the river secret', all(unresolved, 'answer'), { guardian: 'negotiate' })
for (const [id, label] of [
  ['victory', 'Win the water game'],
  ['surrender', 'Accept a blueberry'],
  ['skip', 'Take the waterfall path'],
] as const)
  node(id, label, all(unresolved, not('question')), { guardian: id })
node('reflection', 'The First Spring', any('victory', 'negotiate', 'skip', 'surrender'))
export const trustActs = [
  ['wait', 'Wait under the leaves'],
  ['share', 'Share a blueberry'],
  ['shade', 'Shelter from spray'],
  ['echo', 'Answer the lights'],
  ['rest', 'Offer a shoulder'],
] as const
trustActs.forEach(([id, label], i) =>
  node(id, label, [event('note'), event('berries'), event('home'), event('moth'), ready][i], undefined, [
    'trust',
  ]),
)
node('berries', 'Four blueberries')
node('frog', 'Pay the frog', event('berries'), undefined, ['kindness'])
node('snail', 'Help a tiny traveller', event('hollow'), undefined, ['kindness'])
node('finch', 'Untangle a finch', ready, undefined, ['kindness'])
node('willow', 'Listen to the willow', event('note'), undefined, ['curiosity'])
node('hollow', 'Find Mushroom Hollow', event('note'), undefined, ['curiosity'])
node('trio', 'Wake the choir', event('hollow'), undefined, ['curiosity'])
export const memories = [
  [
    'drawing',
    'A crayon summer',
    'A crooked blue line. Two stick figures, one smaller than a raindrop. You drew them holding hands.',
  ],
  [
    'pebbles',
    'A pocketful of moons',
    'Four river stones fit together perfectly. Someone painted a moon on each one, a little fuller every time.',
  ],
  [
    'crown',
    'The broken crown',
    'A child’s crown of willow bark, split down the middle. It would fit a pair of very small antlers.',
  ],
  ['ribbon', 'A bright red thread', 'You tied this to a wing once, so a lost moth could find you again.'],
  [
    'bottle',
    'The last of the rain',
    'A stoppered bottle still holds a spoonful of summer rain. The label reads “In case the river gets thirsty.”',
  ],
] as const
memories.forEach(([id, title], i) =>
  node(id, title, [event('note'), event('note'), event('note'), ready, event('home')][i], undefined, [
    'memories',
    'curiosity',
  ]),
)
for (let i = 0; i < 10; i++)
  node(
    'light' + i,
    'Light fragment ' + (i + 1),
    i < 4 ? event('note') : i < 6 ? ready : i < 8 ? event('home') : graph.reflection.when,
    undefined,
    ['lights'],
  )
for (const item of endings)
  node('end' + item.id, item.title, all('reflection', item.rule), { ending: item.id })
export const can = (s: Story, id: string) =>
  !!graph[id] && !s.ending && !s.seen.has(id) && matches(s, graph[id].when)
export function derive(events: readonly string[], stats: Stats) {
  const s: Story = { stats, seen: new Set(), trust: 0, curiosity: 0, kindness: 0, memories: 0, lights: 0 }
  for (const id of events) {
    if (typeof id !== 'string' || !can(s, id)) throw Error('Invalid story step')
    s.seen.add(id)
    Object.assign(s, graph[id].set)
    graph[id].add?.forEach((k) => {
      s[k]++
    })
  }
  return s
}
export function points(s: Story) {
  const encounters = Number(matches(s, ready)) + Number(s.seen.has('home')) + Number(!!s.guardian)
  return {
    encounters: encounters * 100,
    memories: s.memories * 50,
    kindness: s.kindness * 50,
    lights: s.lights * 20,
    ending: s.ending ? 100 : 0,
  }
}
export const bloom = (s: Story) => Object.values(points(s)).reduce((a, b) => a + b, 0)
export function normalizeName(s: string) {
  return s.trim().normalize('NFC')
}
export function nameOK(v: unknown): v is string {
  if (
    typeof v !== 'string' ||
    !v ||
    v !== normalizeName(v) ||
    [...v].length > 64 ||
    /[\p{Cc}\p{Cs}\u2028\u2029\u061c\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u.test(v) ||
    !/[\p{L}\p{N}\p{So}]/u.test(v)
  )
    return false
  return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(v)].length <= 16
}
export function validStats(stats: unknown): stats is Stats {
  return (
    Array.isArray(stats) &&
    stats.length === 4 &&
    stats.every((n) => Number.isInteger(n) && n >= 1 && n <= 4) &&
    stats.reduce((a, b) => a + b, 0) === 8
  )
}
export function verifyRun(input: unknown): Submission {
  const v = input as Submission
  if (
    !v ||
    typeof v !== 'object' ||
    typeof v.id !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.id) ||
    !nameOK(v.name) ||
    !Number.isInteger(v.avatar) ||
    v.avatar < 0 ||
    v.avatar > 5 ||
    !validStats(v.stats) ||
    !Array.isArray(v.events) ||
    v.events.length > Object.keys(graph).length ||
    typeof v.replay !== 'boolean' ||
    !Number.isSafeInteger(v.elapsed) ||
    v.elapsed < 0 ||
    v.elapsed > 315360000000
  )
    throw Error('Invalid journey')
  const { id, name, avatar, stats, events, elapsed, replay, combat } = v
  const result: Submission = { id, name, avatar, stats, events, elapsed, replay }
  const s = derive(events, stats)
  if (s.guardian === 'victory') {
    if (
      !combat ||
      ![combat.attempts, combat.hits, combat.dodges].every(
        (n) => Number.isInteger(n) && n >= 0 && n <= COMBAT_MAX_ATTEMPTS,
      ) ||
      combat.hits > combat.attempts ||
      combat.hits + combat.dodges > COMBAT_MAX_EVENTS ||
      Object.keys(combat).some((k) => !['attempts', 'hits', 'dodges'].includes(k))
    )
      throw Error('Invalid round')
    result.combat = { attempts: combat.attempts, hits: combat.hits, dodges: combat.dodges }
  } else if (combat !== undefined) throw Error('Unexpected round')
  return result
}
export function validateSubmission(input: unknown) {
  if (
    !input ||
    typeof input !== 'object' ||
    Object.keys(input).some(
      (k) => !['id', 'avatar', 'stats', 'name', 'elapsed', 'replay', 'events', 'combat'].includes(k),
    )
  )
    throw Error('Unexpected fields')
  const v = verifyRun(input)
  const s = derive(v.events, v.stats)
  if (!s.ending || (!v.replay && v.elapsed < (s.guardian === 'victory' ? 32000 : 16000)))
    throw Error('Incomplete journey')
  return { ...v, ending: s.ending, bloom: bloom(s), performance: v.combat ? combatScore(v.combat) : null }
}
