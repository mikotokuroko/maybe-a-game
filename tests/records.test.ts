import { describe, expect, it } from 'vitest'
import worker from '../worker/index'
// The local SQLite adapter is shared with the standalone smoke check.
// @ts-expect-error JavaScript test utility has no declaration file.
import { checkRecords, createRecordsDatabase, exampleRun } from '../scripts/check-records.mjs'

describe('records API', () => {
  it('validates, ranks, deduplicates and protects identities', async () => {
    await checkRecords(worker, exampleRun())
  })

  it('keeps planting separate from competitive posting', async () => {
    const DB = createRecordsDatabase()
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + 'c'.repeat(64) }
    try {
      const planted = await worker.fetch(
        new Request('https://test/api/flowers', {
          method: 'POST',
          headers,
          body: JSON.stringify({ run: exampleRun(), flower: 'starbloom' }),
        }),
        { DB },
      )
      expect(planted.status).toBe(200)
      const board = await worker.fetch(new Request('https://test/api/board'), { DB })
      expect(((await board.json()) as { entries: unknown[] }).entries).toEqual([])
    } finally {
      DB.close()
    }
  })

  it('rejects oversized, invalid, and unauthorized requests', async () => {
    const DB = createRecordsDatabase()
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + 'd'.repeat(64) }
    try {
      expect(
        (
          await worker.fetch(
            new Request('https://test/api/score', {
              method: 'POST',
              headers,
              body: '{',
            }),
            { DB },
          )
        ).status,
      ).toBe(400)
      expect(
        (
          await worker.fetch(
            new Request('https://test/api/score', {
              method: 'POST',
              headers,
              body: 'x'.repeat(33000),
            }),
            { DB },
          )
        ).status,
      ).toBe(413)
      expect(
        (
          await worker.fetch(
            new Request('https://test/api/board', {
              headers: { Authorization: 'Bearer bad' },
            }),
            { DB },
          )
        ).status,
      ).toBe(401)
    } finally {
      DB.close()
    }
  })

  it('limits repeated writes for an anonymous identity', async () => {
    const DB = createRecordsDatabase()
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + '1'.repeat(64) }
    try {
      for (let i = 0; i < 60; i++) {
        const response = await worker.fetch(
          new Request('https://test/api/score', {
            method: 'POST',
            headers,
            body: '{}',
          }),
          { DB },
        )
        expect(response.status).toBe(400)
      }
      const limited = await worker.fetch(
        new Request('https://test/api/score', {
          method: 'POST',
          headers,
          body: '{}',
        }),
        { DB },
      )
      expect(limited.status).toBe(429)
    } finally {
      DB.close()
    }
  })

  it('excludes replay speed and non-combat journeys', async () => {
    const DB = createRecordsDatabase()
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + 'e'.repeat(64) }
    try {
      const response = await worker.fetch(
        new Request('https://test/api/score', {
          method: 'POST',
          headers,
          body: JSON.stringify({ ...exampleRun(), replay: true }),
        }),
        { DB },
      )
      expect(response.status).toBe(200)
      for (const category of ['speed', 'combat']) {
        const board = await worker.fetch(new Request('https://test/api/board?category=' + category), {
          DB,
        })
        expect(((await board.json()) as { entries: unknown[] }).entries).toEqual([])
      }
    } finally {
      DB.close()
    }
  })

  it('keeps category bests and counts distinct posted endings', async () => {
    const DB = createRecordsDatabase()
    const token = 'f'.repeat(64)
    const run = exampleRun()
    const send = async (body: unknown, player = token) =>
      worker.fetch(
        new Request('https://test/api/score', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + player },
          body: JSON.stringify(body),
        }),
        { DB },
      )
    const get = async (category: string) => {
      const response = await worker.fetch(
        new Request('https://test/api/board?category=' + category, {
          headers: { Authorization: 'Bearer ' + token },
        }),
        { DB },
      )
      return ((await response.json()) as { entries: { result: number; rank: number; ending: string }[] })
        .entries
    }
    try {
      expect((await send(run)).status).toBe(200)
      const victory = {
        ...exampleRun(),
        elapsed: 200000,
        events: run.events.map((event: string) =>
          event === 'skip' ? 'victory' : event === 'end01' ? 'end02' : event,
        ),
        combat: { attempts: 7, hits: 3, dodges: 1 },
      }
      expect((await send(victory)).status).toBe(200)
      expect((await send({ ...exampleRun(), elapsed: 1000, replay: true })).status).toBe(200)
      expect((await get('speed'))[0].result).toBe(200000)
      expect(await get('combat')).toHaveLength(1)
      expect((await get('endings'))[0].result).toBe(2)
    } finally {
      DB.close()
    }
  })
})
