import { describe, expect, it } from 'vitest'
import {
  derive,
  eligible,
  bloom,
  validateSubmission,
  validStats,
  trustActs,
  memories,
  nameOK,
  graph,
  bridges,
  type Stats,
  type Submission,
} from '../src/shared/story'
const stats: Stats = [2, 2, 2, 2]
const crossings = ['plank1', 'plank2', 'plank3', 'planks1', 'planks2', 'planks']
const branches = {
  give: ['follow', ...crossings, 'give'],
  keep: ['follow', ...crossings, 'keep'],
  read: ['orchard', 'apple', 'kite', 'bell', 'read'],
  leave: ['orchard', 'apple', 'kite', 'bell', 'leave', 'village', 'wish'],
}
const guards = {
  victory: ['victory'],
  negotiate: ['question', 'answer', 'negotiate'],
  skip: ['skip'],
  surrender: ['surrender'],
}
function make(route: keyof typeof branches, outcome: keyof typeof guards, extra: string[] = []) {
  return [
    'note',
    'berries',
    ...branches[route],
    'moth',
    'home',
    ...extra,
    ...guards[outcome],
    'reflection',
  ]
}
const ids = (events: string[], st = stats) => eligible(derive(events, st)).map((e) => e.id)
describe('exact spring sets for every route, guardian and trust subset', () => {
  for (const route of Object.keys(branches) as (keyof typeof branches)[])
    for (const guard of Object.keys(guards) as (keyof typeof guards)[])
      it(route + ' + ' + guard, () => {
        for (let mask = 0; mask < 32; mask++) {
          const acts = trustActs.filter((_, i) => (mask >> i) & 1).map((t) => t[0])
          const expected = ['01']
          if (guard === 'victory' || guard === 'negotiate') expected.push('02')
          if (route === 'read') expected.push('03')
          if (route === 'keep' && acts.length >= 3) expected.push('04')
          if (route === 'give' && guard === 'negotiate') expected.push('05')
          const events = make(route, guard, acts)
          expect(ids(events)).toEqual(expected)
          for (const end of ['01', '02', '03', '04', '05']) {
            const f = () => derive([...events, 'end' + end], stats)
            if (expected.includes(end)) expect(f().ending).toEqual(end)
            else expect(f).toThrow()
          }
        }
      })
})
it('allows all builds and all six avatars to earn full scores on either bank', () => {
  let builds = 0
  for (let a = 1; a <= 4; a++)
    for (let b = 1; b <= 4; b++)
      for (let c = 1; c <= 4; c++)
        for (let d = 1; d <= 4; d++) {
          const v: Stats = [a, b, c, d]
          if (!validStats(v)) continue
          builds++
          const seen = new Set<string>()
          for (const r of Object.keys(branches) as (keyof typeof branches)[]) {
            const events = [
              ...make(
                r,
                'negotiate',
                trustActs.map((x) => x[0]),
              ),
              'frog',
              'hollow',
              'snail',
              'finch',
              ...memories.map((x) => x[0]),
              ...Array.from({ length: 10 }, (_, i) => 'light' + i),
            ]
            for (const e of ids(events, v)) {
              seen.add(e)
              for (let avatar = 0; avatar < 6; avatar++)
                expect(
                  validateSubmission({
                    id: crypto.randomUUID(),
                    avatar,
                    name: '江月',
                    stats: v,
                    events: [...events, 'end' + e],
                    replay: false,
                    elapsed: 215000,
                  }).bloom,
                ).toBe(1000)
            }
          }
          expect(seen.size).toBe(5)
        }
  expect(builds).toBe(31)
})
it('special crossings remain independent of the boat choice', () => {
  for (const [i, method] of bridges.entries()) {
    const v: Stats = [1, 1, 1, 1]
    v[i % 4] = 4
    v[(i + 1) % 4] = 2
    for (const boat of ['give', 'keep']) {
      const steps = method === 'planks' ? crossings : [method + '1', method + '2', method]
      const events = ['note', 'follow', ...steps, boat]
      expect(derive(events, v).boat).toBe(boat)
      if (i < 4) expect(() => derive(events, stats)).toThrow()
    }
  }
})
it('rejects impossible combinations, repeated trust and off-route events', () => {
  for (const e of [
    ['note', 'follow', 'orchard'],
    ['note', 'keep'],
    ['note', 'follow', ...crossings, 'give', 'keep'],
    ['note', 'wait', 'wait', 'wait'],
    ['note', 'orchard', 'apple', 'kite', 'bell', 'read', 'leave'],
    ['note', '__proto__'],
    ['end01'],
    [...make('keep', 'victory'), 'end04'],
    [...make('give', 'skip'), 'victory'],
    [...make('read', 'skip'), 'end03', 'wait'],
  ])
    expect(() => derive(e, stats)).toThrow()
  expect(ids([])).toEqual([])
  expect(bloom(derive([...make('leave', 'surrender'), 'end01'], stats))).toEqual(400)
  expect(graph.toString).toBeUndefined()
})
it('validates public names, balance and submitted events defensively', () => {
  for (const v of ['九', 'Kē', '🌱', 'ខ្មែរ', 'Loïs', '蔡小明', 'この夏']) expect(nameOK(v)).toBe(true)
  for (const v of ['', ' ', 'a'.repeat(17), 'x\n', '\u202E', '\u200b', '\u0000hey', ' x'])
    expect(nameOK(v)).toBe(false)
  for (const stats of [[], [4, 4, 4, 4], [1, 1, 1, 1], [1.1, 1.9, 2, 3], [1, 1, 5, 1]])
    expect(validStats(stats)).toBe(false)
  const v: Submission = {
    id: crypto.randomUUID(),
    avatar: 0,
    stats,
    name: 'M',
    events: [...make('keep', 'skip'), 'end01'],
    elapsed: 140000,
    replay: false,
  }
  for (const patch of [
    { score: 1000 },
    { avatar: 6 },
    { elapsed: -10 },
    { elapsed: 1 },
    { combat: {} },
    { replay: 'false' },
    { id: 'reuse' },
    { events: ['end01'] },
    { name: '\u202etest' },
  ])
    expect(() => validateSubmission({ ...v, ...patch })).toThrow()
  const won = { ...v, events: [...make('give', 'victory'), 'end02'] }
  for (const combat of [
    undefined,
    { attempts: 3, hits: 5, dodges: 2 },
    { attempts: 3, hits: 0, dodges: 2000 },
  ])
    expect(() => validateSubmission({ ...won, combat })).toThrow()
  expect(validateSubmission({ ...won, combat: { attempts: 0, hits: 0, dodges: 8 } }).performance).toBe(
    200,
  )
})

it('accepts full points on every ending and guardian pair without awarding optional steps twice', () => {
  for (const r of Object.keys(branches) as (keyof typeof branches)[])
    for (const g of Object.keys(guards) as (keyof typeof guards)[]) {
      const events = [
        ...make(
          r,
          g,
          trustActs.map(([id]) => id),
        ),
        'hollow',
        'snail',
        'frog',
        'finch',
        ...memories.map(([id]) => id),
        ...Array.from({ length: 10 }, (_, i) => 'light' + i),
      ]
      for (const e of ids(events)) {
        const completed = [...events, 'end' + e]
        const result = validateSubmission({
          id: crypto.randomUUID(),
          name: 'Chime',
          stats,
          avatar: 4,
          elapsed: 276000,
          replay: false,
          events: completed,
          ...(g === 'victory' ? { combat: { attempts: 9, hits: 8, dodges: 6 } } : {}),
        })
        expect(result.bloom).toBe(1000)
        expect(result.performance).toBe(g === 'victory' ? 956 : null)
        expect(() => derive([...events, 'frog', 'end' + e], stats)).toThrow()
      }
    }
})
it('requires actual bridge steps, access to the snail and bounded water-game events', () => {
  const empty = ['note', 'follow', 'plank1', 'plank2', 'plank3']
  for (const e of [
    ['note', 'snail'],
    ['note', 'rest'],
    [...empty, 'planks'],
    [...empty, 'planks1', 'planks'],
  ])
    expect(() => derive(e, stats)).toThrow()
  const won = {
    id: crypto.randomUUID(),
    name: 'Sky',
    avatar: 3,
    stats,
    elapsed: 205000,
    replay: false,
    events: [...make('give', 'victory'), 'end02'],
  }
  for (const combat of [
    { attempts: 101, hits: 5, dodges: 2 },
    { attempts: 12, hits: 12, dodges: 8 },
    { attempts: 5, hits: 5, dodges: 4, extra: 2 },
  ])
    expect(() => validateSubmission({ ...won, combat })).toThrow()
})
