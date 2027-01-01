import {
  can,
  eligible,
  graph,
  memories,
  trustActs,
  bridges,
  ready,
  matches,
  type Bridge,
  type Story,
  type Ending,
} from '../shared/story'
import { map, goal, present, dist, type Zone, type XY } from './world'
import {
  add,
  blocked,
  checkpoint,
  go,
  notice,
  persist,
  pose,
  put,
  release,
  run,
  show,
  speak as line,
  state,
  story,
  type Option,
} from './session'
import { type CombatResult } from './round'
import { cue, mix } from './audio'

type Item = { name: string; art?: string; size?: number }
export type Target = Item & { id: string; p: XY }
const items: Record<string, Item> = {
  note: { name: 'Unfold the paper boat', art: 'boat', size: 98 },
  berries: { name: 'Pick blueberries', art: 'berries', size: 87 },
  fork: { name: 'Meet the spirit' },
  willow: { name: 'Listen to the willow' },
  frog: { name: 'Talk with Pip', art: 'frog', size: 80 },
  bridge: { name: 'Inspect the crossing' },
  rescue: { name: 'Stranded mice', art: 'mice', size: 79 },
  apple: { name: 'Examine the apple', art: 'apple' },
  kite: { name: 'Unwind the kite', art: 'kite' },
  bell: { name: 'Ring the bell', art: 'bell', size: 89 },
  letter: { name: 'Sealed letter', art: 'letter' },
  wish: { name: 'Speak to the lamplighter', art: 'fairy', size: 92 },
  snail: { name: 'Help the snail', art: 'snail' },
  choir: { name: 'Listen to the caps', art: 'mushrooms', size: 108 },
  moth: { name: 'Lost glasswing', art: 'moth', size: 85 },
  rose: { name: 'Pink lily', art: 'waterlily', size: 94 },
  gold: { name: 'Golden star', art: 'starbloom', size: 96 },
  blue: { name: 'Blue bell', art: 'bellflower', size: 97 },
  finch: { name: 'Free a finch', art: 'finch' },
  guardian: { name: 'Meet the guardian', art: 'otter', size: 172 },
  reflection: { name: 'Look into the water' },
  save: { name: 'Remember this place', art: 'moonflower', size: 64 },
}
memories.forEach(([id, label]) => (items[id] = { name: label, art: id, size: 58 }))
trustActs.forEach(([id, label]) => (items[id] = { name: label, art: 'bud', size: 54 }))
export function spot(id: string, s = story(), zone = run().zone): Item | undefined {
  const seen = (v: string) => s.seen.has(v)
  if (id.startsWith('to-')) {
    const dest = id.slice(3) as Zone
    if (!present(dest, s)) return
    if (
      !matches(s, ready) &&
      ((dest === 'orchard' && s.route === 'follow') || (dest === 'lily' && s.route === 'orchard'))
    )
      return
    if (
      (zone === 'rapids' && dest === 'spring' && s.guardian === 'skip') ||
      (zone === 'spring' && dest === 'rapids' && s.guardian === 'skip')
    )
      return
    if (
      zone === 'meadow' &&
      ((s.route === 'follow' && dest === 'orchard') || (s.route === 'orchard' && dest === 'lily')) &&
      !seen('home')
    )
      return
    return {
      name: map[dest].name,
      art: dest === 'village' ? 'fairy' : 'sign',
      size: dest === 'village' ? 68 : 82,
    }
  }
  if (id.startsWith('visitor')) {
    const f = state().flowers[Number(id.slice(-1))]
    return f ? { name: f.name + '’s flower', art: f.flower, size: 52 } : undefined
  }
  if (
    id === 'save' ||
    id === 'willow' ||
    id === 'frog' ||
    id === 'choir' ||
    (id === 'snail' && seen('snail')) ||
    (id === 'guardian' && s.guardian !== 'skip')
  )
    return items[id]
  if (id === 'guardian') return
  if (id.startsWith('light'))
    return can(s, id) ? { name: 'Gather light', art: 'light', size: 46 } : undefined
  if (id === 'fork') return !s.route ? items[id] : undefined
  if (id === 'bridge') return s.route === 'follow' && !s.crossing ? items[id] : undefined
  if (id.startsWith('plank'))
    return can(s, id) ? { name: 'Pick up a board', art: 'plank', size: 83 } : undefined
  if (id === 'rescue') return s.route === 'follow' && !s.boat ? items[id] : undefined
  if (id === 'letter') return s.route === 'orchard' && !s.letter && seen('bell') ? items[id] : undefined
  if (['apple', 'kite', 'bell'].includes(id))
    return s.route === 'orchard' && !seen(id) ? items[id] : undefined
  if (['rose', 'gold', 'blue'].includes(id)) return items[id]
  if (id === 'reflection') return items[id]
  if (id === 'wish' && seen('village')) return items[id]
  return can(s, id) ? items[id] : undefined
}
export function targets(zone: Zone, s: Story) {
  const z = map[zone]
  const list: Target[] = []
  for (const [id, p] of [
    ...Object.entries(z.spots),
    ...Object.entries(z.exits).map(([k, p]) => ['to-' + k, p] as [string, XY]),
  ]) {
    const item = spot(id, s, zone)
    if (item) list.push({ ...item, id, p })
  }
  return list
}
export function guide(j = run(), s = story()): string | undefined {
  const z = j.zone
  if (z === 'arrival') return s.seen.has('note') ? 'to-grove' : 'note'
  if (z === 'grove') return !s.route ? 'fork' : s.route === 'follow' ? 'to-lily' : 'to-orchard'
  if (z === 'lily' && !matches(s, ready)) return !s.crossing ? 'bridge' : 'rescue'
  if (z === 'orchard' && !matches(s, ready))
    return s.letter ? 'to-village' : ['apple', 'kite', 'bell', 'letter'].find((k) => !s.seen.has(k))
  if (z === 'lily' || z === 'orchard') return 'to-meadow'
  if (z === 'hollow') return 'to-grove'
  if (z === 'village') return s.seen.has('wish') ? 'to-orchard' : 'wish'
  if (z === 'meadow') return s.seen.has('home') ? 'to-rapids' : s.seen.has('moth') ? undefined : 'moth'
  if (z === 'rapids') return s.guardian ? (s.guardian === 'skip' ? 'to-falls' : 'to-spring') : 'guardian'
  if (z === 'falls') return 'to-spring'
  if (z === 'spring') return 'reflection'
}
const dialog = (speaker: string, body: string, icon?: string, options?: Option[]) =>
  show([line(speaker, body, icon, options)])
const later: Option = ['Come back later', () => {}]
const yes = (label: string, id: string, speaker: string, body: string, icon: string): Option => [
  label,
  () => {
    if (add(id)) {
      pose('cheer')
      cue('chirp')
      dialog(speaker, body, icon)
    }
  },
]
const spirit = 'The little light'
const trust: Record<string, [string, string, string]> = {
  wait: [
    'Three bounds. A fern catches both ears. Furious wriggling.',
    'Wait for it',
    'It sits on your boot for one breath. Then, much smaller steps.',
  ],
  share: [
    'A pink nose twitches. Four berries. Three for a debt.',
    'Share one berry',
    'Very solemnly, it gives you half back.',
  ],
  shade: [
    'In the spray, your friend hides behind its own tail.',
    'Make a roof with my hands',
    'A tiny rainbow bridges your thumbs.',
  ],
  echo: [
    'Two quick lights. One long. It watches your fingers.',
    'Two quick, one long',
    'It answers in time. You’ve made a language.',
  ],
  rest: [
    'The meadow is enormous when you’re plum-sized. Both ears droop.',
    'Offer my shoulder',
    'A warm weight. An astonishingly loud snore.',
  ],
}
export function interact(id?: string) {
  if (!id || blocked() || state().mode !== 'play') return
  const j = run(),
    s = story(),
    item = targets(j.zone, s).find((t) => t.id === id)
  if (!item || dist(j.pos, item.p) > 140) return
  release()
  if (id.startsWith('to-')) {
    go(id.slice(3) as Zone)
    return
  }
  pose()
  const { name } = j
  if (id === 'save') {
    persist()
    put({ flash: Date.now() })
    cue('ping')
    notice('Your journey has been remembered.')
    return
  }
  if (id.startsWith('visitor')) {
    const f = state().flowers[Number(id.slice(-1))]
    dialog(f.name, f.message || 'A flower left quietly beside the river.', f.flower)
    return
  }
  if (id.startsWith('light')) {
    add(id)
    cue('ping')
    notice('Light fragment  ·  ' + story().lights + ' / 10')
    return
  }
  if (id.startsWith('plank')) {
    add(id)
    cue('rustle')
    notice(
      'Salvaged boards  ·  ' + [1, 2, 3].filter((n) => story().seen.has('plank' + n)).length + ' / 3',
    )
    return
  }
  const memory = memories.find((m) => m[0] === id)
  if (memory) {
    add(id)
    cue('ping')
    dialog(memory[1], memory[2], id)
    return
  }
  if (trust[id]) {
    const [body, label, response] = trust[id]
    const options: Option[] = [yes(label, id, spirit, response, 'bound'), later]
    if (id === 'echo')
      options.unshift([
        'One long, two quick',
        () =>
          dialog(spirit, 'A puzzled tilt. It flashes the first two notes again, close together.', 'shy'),
      ])
    dialog(spirit, body, 'shy', options)
    return
  }
  switch (id) {
    case 'note':
      show(
        [
          line(
            'Arrival Bank',
            'Something bumps the toe of your boot. A paper boat, folded from a page of blue-lined paper. Across the first crease is your name.',
            'boat',
          ),
          line(
            'A letter for ' + name,
            'To ' +
              name +
              ',\nYou’ve been gone for quite a while.\nCome find me before the last flower closes.',
            'letter',
          ),
          line(
            spirit,
            'A wet nose pokes out of a fold. Two ears unfurl like leaves. It opens its mouth. A single bubble floats out.',
            'spirit',
          ),
          line(
            spirit,
            'It skips up the bank, then looks back. When you don’t move, it comes all the way back to show you how.',
            'bound',
          ),
        ],
        () => {
          add('note')
          cue('chirp')
          notice('Follow the path north. Look for the willow.')
        },
      )
      break
    case 'berries':
      add('berries')
      cue('rustle')
      dialog('Blueberry bush', 'Four berries. Across the water, a croak. “With interest!”', 'berries')
      break
    case 'fork':
      checkpoint('fork', 'Beneath the willow')
      show([
        line(
          'Whispering Grove',
          'The path splits under the willow. The little spirit scampers right, towards the sound of wood knocking on water.',
          'bound',
        ),
        line(
          'A familiar fork',
          'To the left, an apple rolls down a path you know by heart. You cannot remember how you know it.',
          'apple',
          [
            [
              'Follow the spirit',
              () => {
                add('follow')
                cue('chirp')
                dialog(
                  spirit,
                  'The little light doubles back to touch your knee. Together, then. The river path curves to the right.',
                  'bound',
                )
              },
            ],
            [
              'Explore alone',
              () => {
                add('orchard')
                dialog(
                  'The orchard path',
                  'You point to the apple trees. The spirit hesitates, touches the boat with its nose, then takes the river. You turn left.',
                  'apple',
                )
              },
            ],
          ],
        ),
      ])
      break
    case 'willow':
      add('willow')
      dialog(
        'The old willow',
        s.curiosity >= 3
          ? '“You still turn over every stone. The things beneath them have had years to prepare.”'
          : '“A little taller, ' + name + '. I used to be able to brush your hair with my lowest leaf.”',
        'willow',
      )
      break
    case 'frog':
      if (s.seen.has('frog')) {
        dialog('Pip', '“A pleasure doing business. If anyone asks, I was a fearsome negotiator.”', 'frog')
        break
      }
      dialog(
        'Pip',
        '“Three blueberries, ' +
          name +
          '. You borrowed them for buoyancy lessons. I’ve counted the days. Well, the Thursdays.”',
        'frog',
        s.seen.has('berries')
          ? [
              yes(
                'Pay three blueberries',
                'frog',
                'Pip',
                '“Three! Why, that’s … exactly right.” He hands you a receipt made of pond water.',
                'frog',
              ),
              later,
            ]
          : [
              [
                'Where can I find some?',
                () =>
                  dialog(
                    'Pip',
                    '“On the Arrival Bank, in the grass southwest of the landing. Very blue. Very berry.”',
                    'berries',
                  ),
              ],
              later,
            ],
      )
      break
    case 'snail':
      if (s.seen.has('snail')) {
        dialog('Hollow post', 'The snail has delivered a letter. It reads, “I have arrived.”', 'snail')
        break
      }
      dialog('Hollow post', 'A snail with a pollen parcel is stranded inches from the moss.', 'snail', [
        yes(
          'Lay a leaf across',
          'snail',
          'Hollow post',
          'Off at a tremendous inch a minute. The caps light its way.',
          'snail',
        ),
        later,
      ])
      break
    case 'choir':
      if (s.seen.has('trio')) {
        dialog(
          'Mushroom choir',
          'Three caps hum together. A fourth, very small voice is trying to come in on time.',
          'mushrooms',
        )
        break
      }
      dialog('Mushroom choir', 'Three caps blink, small to tall. Who sings first?', 'mushrooms', [
        yes(
          'Tap the smallest',
          'trio',
          'Mushroom choir',
          'A chord tickles your soles. Golden spores bow.',
          'mushrooms',
        ),
        ['Tap the tallest', () => notice('The tallest cap politely points down.')],
        later,
      ])
      break
    case 'bridge':
      crossing()
      break
    case 'rescue':
      checkpoint('boat', 'The stranded mice')
      show([
        line(
          'On the far bank',
          'Two mice huddle on a leaf coming loose from the bank. The current is picking up. You feel the paper boat in your pocket.',
          'mice',
        ),
        line(
          'A small crossing',
          'One mouse is waving a handkerchief. It is smaller than your thumbnail.',
          'mice',
          [
            yes(
              'Give them the boat',
              'give',
              'A safe passage',
              'The boat steadies itself for the passengers. As they drift downstream, two little paws wave until the bend hides them.',
              'boat',
            ),
            yes(
              'Keep it as a keepsake',
              'keep',
              'A longer way',
              'You tuck the boat safely away. The mice pull their leaf towards a long string of roots. It will take them a little longer.',
              'mice',
            ),
          ],
        ),
      ])
      break
    case 'apple':
      add('apple')
      dialog(
        'A star inside',
        'You turn the apple over. Cut across the middle, the seeds make a star. In the skin, a pinprick drawing of a kite, flying east.',
        'apple',
      )
      break
    case 'kite':
      if (!s.seen.has('apple'))
        dialog(
          'Tangled string',
          'You need the beginning of this trail. Something has fallen beside the southern path.',
          'kite',
        )
      else {
        add('kite')
        dialog(
          'A kite without wind',
          'A strip of paper runs along the string. “Ring the bell by the west fence as many times as a star has points.”',
          'kite',
        )
      }
      break
    case 'bell':
      if (!s.seen.has('kite'))
        dialog(
          'A brass bell',
          'The bell has a little star on it. The clapper is wrapped in red kite string.',
          'bell',
        )
      else
        dialog(
          'A brass bell',
          'Your hand knows the weight of the bell. How many times will you ring it?',
          'bell',
          [
            ['Three', () => notice('A sparrow answers. The star has more points.')],
            [
              'Five',
              () => {
                add('bell')
                cue('ping')
                dialog(
                  'A hollow sound',
                  'The last note rings from underground. A folded envelope rises from the roots to the north.',
                  'letter',
                )
              },
            ],
            ['Seven', () => notice('Two notes too many. Try again.')],
            later,
          ],
        )
      break
    case 'letter':
      checkpoint('letter', 'The sealed letter')
      dialog(
        'In your handwriting',
        '“For the day we come back.” The seal is unbroken. A trail of tiny footprints appears in the fallen petals.',
        'letter',
        [
          [
            'Break the seal and read',
            () => {
              add('read')
              show([
                line(
                  'Seven summers ago',
                  '“We leave on the morning train. The hospital near the sea has a room for Mum. She says I can take one thing. I choose this summer.”',
                  'letter',
                ),
                line(
                  'In the margin',
                  '“I told my friend to wait until the moonflowers open.” Underneath are seven tiny circles in river mud. One for every summer.',
                  'letter',
                ),
                line(
                  'The orchard',
                  'You tuck the letter inside your coat. Someone is waiting in the meadow, just beyond the northern trees.',
                  'apple',
                ),
              ])
            },
          ],
          yes(
            'Leave it sealed',
            'leave',
            'Footprints in the petals',
            'The footprints hurry west and stop at a door in the old tree. A minute brass handle turns by itself.',
            'fairy',
          ),
        ],
      )
      break
    case 'wish':
      if (s.seen.has('wish')) {
        dialog('Rue', '“We promised you a window. Look for us at the spring!”', 'fairy')
        break
      }
      dialog(
        'Rue, lamplighter',
        '“You let a secret stay a secret. We like that here.” A fairy offers you a seed of light. “Where shall the first lamp go?”',
        'fairy',
        [
          yes(
            'By the travellers’ bridge',
            'wish',
            'Rue',
            '“For those still on their way.” The bridge lights up. “We’ll carry a lamp to the spring for you.”',
            'fairy',
          ),
          yes(
            'In the smallest window',
            'wish',
            'Rue',
            '“So the smallest can see out, too.” Tiny lights ripple from door to door. “We’ll save one for you at the spring.”',
            'fairy',
          ),
        ],
      )
      break
    case 'moth':
      add('moth')
      show([
        line('Glasswing Meadow', meadowLine(s), 'moth'),
        line(
          'A lost glasswing',
          'It circles three empty patches of air, tapping out a question. Each time you near a flower, its wings change. Bring it close and watch.',
          'wings',
        ),
        ...(s.stats[1] >= 3
          ? [
              line(
                'A careful observation',
                s.stats[1] === 4
                  ? 'The blue bell has the same marks as the moth’s wings.'
                  : 'Three blue dots on the wing. Look for the same colour in the meadow.',
                'moth',
              ),
            ]
          : []),
        ...(s.stats[3] >= 3
          ? [
              line(
                'A little reassurance',
                'When the glasswing feels safe it opens both wings. Near its own flower it will rise right off your shoulder.',
                'moth',
              ),
            ]
          : []),
      ])
      break
    case 'rose':
    case 'gold':
    case 'blue':
      if (!s.seen.has('moth') || s.seen.has('home')) {
        dialog(
          item.name,
          s.seen.has('home')
            ? 'A wing-shaped shadow passes across your hand.'
            : 'A petal bends as if it misses the weight of something. Look by the south path.',
          item.art,
        )
        break
      }
      if (id !== 'blue') {
        cue('rustle')
        dialog(
          item.name,
          id === 'rose'
            ? 'Its wings close. The blue marks fade.'
            : 'One antenna lifts. The moth turns east.',
          item.art,
        )
        break
      }
      add('home')
      pose('cheer')
      cue('ping')
      dialog(
        'Glasswing Meadow',
        'The bell opens. The little moth fits exactly. Then all around you, what you took for petals begin to fly.',
        'butterfly',
      )
      break
    case 'finch':
      dialog('A snag in the grass', 'A finch struggles. Red thread tightens round one foot.', 'finch', [
        yes(
          'Loosen each knot',
          'finch',
          'A free voice',
          'A hop onto your knuckle, then a perfect loop overhead.',
          'finch',
        ),
        later,
      ])
      break
    case 'guardian':
      guardian()
      break
    case 'reflection':
      spring()
      break
    default:
      notice(goal(s, j.zone))
  }
}
function meadowLine(s: Story) {
  if (s.boat === 'give')
    return 'Your paper boat rounds a bend below the meadow. Two mice stand on its bow, very grandly, like the captains of an ocean liner.'
  if (s.boat === 'keep')
    return 'The dry folds of your boat crackle. The spirit pats the paper twice and looks up at you.'
  if (s.letter === 'read')
    return 'A familiar pair of ears emerges from the grass. Seven summers. And still it came to meet you.'
  return 'A little procession of fairy lamps leads you to two white ears. Your friend has found you again.'
}
function crossing() {
  const s = story(),
    n = [1, 2, 3].filter((i) => s.seen.has('plank' + i)).length
  const options: Option[] = []
  for (const [index, b] of bridges.slice(0, 4).entries())
    if (s.stats[index] >= 3) options.push([graph[b].label, () => challenge(b)])
  if (n === 3) options.push(['Fit the three boards', () => challenge('planks')])
  options.push(later)
  dialog(
    'Lily Crossing',
    'The river has taken the middle of the bridge. ' +
      (n < 3
        ? 'Three loose boards washed up on this bank. You’ve found ' + n + ' of them.'
        : 'Three boards. Three pairs of notches in the posts.'),
    'plank',
    options,
  )
}
function challenge(b: Bridge) {
  const s = story()
  const pattern: { [K in Bridge]: [string, string[], number[], string] } = {
    log: [
      s.stats[0] === 4
        ? 'Your first push can carry the log past the knot. Two pushes will do it.'
        : 'Brace the log. Push with the grain, then steady it, then push once more.',
      ['Push', 'Steady'],
      s.stats[0] === 4 ? [0, 0] : [0, 1, 0],
      'log',
    ],
    stones: [
      'Read the ripples from smallest to largest. Repeat the order of the stones beneath them.',
      ['Crescent', 'Star', 'Shell'],
      [2, 0, 1],
      'stone',
    ],
    lilies: ['Watch the drifting leaves.', ['Left pad', 'Right pad'], [0, 1, 0], 'pad'],
    turtles: [
      'Three small heads surface. Echo their calls to bring them together.',
      ['Low hum', 'High whistle'],
      [0, 0, 1],
      'turtle',
    ],
    planks: [
      'Fit each end to the shape of the notch in the post.',
      ['Round', 'Square', 'Forked'],
      [1, 2, 0],
      'plank',
    ],
  }
  const [instruction, words, order, icon] = pattern[b]
  const count = s.seen.has(b + '2') ? 2 : s.seen.has(b + '1') ? 1 : 0
  const mark = order[count]
  const hint =
    b === 'planks'
      ? 'Notch · ' + words[mark]
      : b === 'stones'
        ? 'Shell → Crescent → Star'
        : b === 'turtles'
          ? 'Low · Low · High'
          : b === 'lilies'
            ? mark
              ? 'The right pad draws near.'
              : 'The left pad draws near.'
            : s.stats[0] === 4
              ? count
                ? 'Just one more push.'
                : 'Push · Push'
              : 'Push · Steady · Push'
  show([
    {
      ...line(
        graph[b].label + '   ' + (count + 1) + ' / ' + order.length,
        instruction + '\n' + hint,
        icon,
        [
          ...words.map((word, i): Option => [
            word,
            () => {
              if (i !== mark) {
                cue('splash')
                dialog('A little slip', 'The current nudges it back. Try that step again.', icon, [
                  ['Try again', () => challenge(b)],
                  later,
                ])
                return
              }
              cue('ping')
              if (count + 1 === order.length) {
                add(b)
                if (b === 'lilies') {
                  run().pos = [968, 467]
                  run().facing = 6
                  persist()
                }
                pose('cheer')
                dialog(
                  'A way across',
                  'The far shore is within reach. A tiny squeak comes from the roots on the other side.',
                  icon,
                )
                return
              }
              add(b + (count + 1))
              challenge(b)
            },
          ]),
          later,
        ],
      ),
      challenge: { method: b, step: count, total: order.length },
    },
  ])
}
export function battleEnd(outcome: 'victory' | 'surrender' | 'skip', combat?: CombatResult) {
  release()
  put({ mode: 'play', bout: undefined, panels: [] })
  if (!add(outcome, combat)) return
  if (outcome === 'skip') {
    go('falls')
    dialog(
      'Behind the Falls',
      'A dry path curls behind the curtain of water. For a moment, every drop holds a different piece of the sky.',
      'bellflower',
    )
    return
  }
  if (outcome === 'surrender')
    dialog(
      'Brindle',
      '“All right, truce. Blueberry?” He gives you the larger one and carries you across the worst of the current.',
      'berries',
      [['Take his paw', () => go('spring')]],
    )
  else {
    pose('cheer')
    dialog(
      'Brindle',
      '“Three seals! I haven’t played like that in years.” He bows so deeply his antlers scoop up two minnows. “The spring is yours.”',
      'wave',
      [['Go to the spring', () => go('spring')]],
    )
  }
}
export function guardian(defeat = false) {
  const s = story()
  if (s.guardian) {
    dialog(
      'Brindle',
      s.guardian === 'negotiate'
        ? '“The water remembers the way home. You just have to give it a reason.”'
        : '“You’ll come down and play again, won’t you?”',
      'wave',
    )
    return
  }
  checkpoint('guardian', 'A game with Brindle')
  if (s.seen.has('question')) {
    talk()
    return
  }
  const fight = () => {
    release()
    put({
      mode: 'fight',
      near: undefined,
      bout: { remaining: 42, lives: 3, seals: 0, cue: 'Touch three seals or turn the ripples back.' },
    })
  }
  const choices: Option[] = [
    [
      defeat ? 'Retry' : 'Fight',
      () =>
        dialog(
          'The water game',
          'Release three gold seals. Move beside one and interact, or interact inside a gathering ripple to send it back. Move clear before the splash.',
          'wave',
          [
            ['Play', fight],
            ['Back', () => guardian(defeat)],
          ],
        ),
    ],
    [
      'Negotiate',
      () => {
        add('question')
        talk()
      },
    ],
    ['Surrender', () => battleEnd('surrender')],
    ['Skip', () => battleEnd('skip')],
  ]
  dialog(
    defeat ? 'A very wet draw' : 'Brindle, river guardian',
    defeat
      ? '“Oh! I think that one went up your nose. Shall we go again?”'
      : '“Halt! To pass, you must face the terror of the Silver Rapids.” His tail is wagging. ' +
          (s.stats[3] === 4
            ? 'You hear a tiny thought. Please say you’ll stay a minute.'
            : '“Do you know any games?”'),
    'otter',
    choices,
  )
}
function talk() {
  if (!story().seen.has('answer')) {
    dialog(
      'Brindle',
      '“My job is to keep watch. Everyone I meet is always on the way to somewhere else.” A bubble balanced on his nose pops.',
      'otter',
      [
        [
          'Who watches with you?',
          () => {
            add('answer')
            talk()
          },
        ],
        [
          'I can stay a minute',
          () => {
            add('answer')
            talk()
          },
        ],
      ],
    )
    return
  }
  show([
    line(
      'Brindle',
      '“Nobody, these days. I used to play both sides of the river. Then the old channel dried up.”',
      'shy',
    ),
    line(
      'Brindle',
      '“A river starts again when something you gave away comes back of its own accord. Let it go a second time, right at the source.”',
      'wave',
      [
        [
          'I’ll remember that',
          () => {
            add('negotiate')
            dialog(
              'Brindle',
              '“You listened. That’s a good deal harder than catching bubbles.” He parts the current for you.',
              'wave',
              [['Go to the spring', () => go('spring')]],
            )
          },
        ],
      ],
    ),
  ])
}
function spring() {
  const s = story(),
    name = run().name
  const choose = () => {
    if (!s.seen.has('reflection')) add('reflection')
    checkpoint('ending', 'The last flower')
    const options: Option[] = eligible(story()).map((e) => [e.action, () => finish(e.id)])
    dialog(
      'The last flower',
      '“I kept a seat for you, ' + name + '. What would you like to do?”',
      'spirit',
      [...options, ['Stay a little longer', () => {}]],
    )
  }
  if (s.seen.has('reflection')) {
    choose()
    return
  }
  const line1 =
    s.boat === 'give'
      ? 'Two little captains nose the paper boat up to the bank. They have brought it back to you, patched with leaves.'
      : s.letter === 'leave'
        ? 'Tiny lamps appear in the branches. Rue has kept a window lit for you.'
        : s.letter === 'read'
          ? 'The seven muddy circles on the letter fill with reflected stars.'
          : 'The boat in your pocket begins to glow along its folds.'
  show(
    [
      line(
        'The First Spring',
        line1,
        s.boat === 'give'
          ? 'mice'
          : s.letter === 'leave'
            ? 'fairy'
            : s.letter === 'read'
              ? 'letter'
              : 'boat',
      ),
      {
        ...line(
          'A summer in the water',
          'Your reflection is too small. A child in muddy boots is crouching beside a puddle, trying to scoop the last bit of water into a folded paper boat.',
          'drawing',
        ),
        memory: true,
      },
      {
        ...line(
          'A summer in the water',
          'Two pale ears. A creature no bigger than a thumb, too tired to move. The child carries it to the river, one careful step at a time.',
          'shy',
        ),
        memory: true,
      },
      {
        ...line(
          name + ' · seven summers ago',
          '“When you grow up, will you take me for a ride?” The little creature taps the boat twice. A promise.',
          'hero',
        ),
        memory: true,
      },
      line(
        'The little light',
        'All this time you had forgotten. It hadn’t. Two taps against your boot. A small, rusty voice tries its very first words.',
        'spirit',
      ),
      line('The water spirit', '“You’re very difficult to find, ' + name + '.”', 'bound'),
      ...(s.kindness >= 2
        ? [
            line(
              'The water spirit',
              '“All along the river, someone kept telling me you’d stopped to help. That’s how I knew it really was you.”',
              'bound',
            ),
          ]
        : []),
    ],
    choose,
  )
}
function finish(id: Ending) {
  if (!add('end' + id)) return
  persist()
  release()
  mix(state().pref, true)
  cue('ping')
  put({ mode: 'ride', near: undefined, panels: [], rideText: undefined })
}
