import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// An in-memory adapter for the subset of D1 used by the Worker.
export function createRecordsDatabase() {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(readFileSync(new URL('../migrations/0001_records.sql', import.meta.url), 'utf8'))
  class Statement {
    constructor(sql, values = []) {
      this.sql = sql
      this.values = values
    }
    bind(...values) {
      return new Statement(this.sql, values)
    }
    execute() {
      const statement = sqlite.prepare(this.sql)
      if (statement.columns().length) return { results: statement.all(...this.values) }
      statement.run(...this.values)
      return { results: [] }
    }
    async all() {
      return this.execute()
    }
    async run() {
      return this.execute()
    }
    async first() {
      return this.execute().results[0] ?? null
    }
  }
  return {
    prepare(sql) {
      return new Statement(sql)
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE')
      try {
        const results = statements.map((statement) => statement.execute())
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
    close() {
      sqlite.close()
    },
  }
}

export async function checkRecords(worker, fixture) {
  const assert = await import('node:assert/strict')
  const DB = createRecordsDatabase()
  const call = (path, token, body) =>
    worker.fetch(
      new Request('https://local.test' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      { DB },
    )
  const first = 'a'.repeat(64),
    second = 'b'.repeat(64)
  try {
    assert.equal((await call('/api/health')).status, 200)
    assert.equal((await call('/api/score', null, fixture)).status, 401)
    assert.equal((await call('/api/score', first, { ...fixture, events: ['invalid'] })).status, 400)
    assert.equal((await call('/api/score', first, fixture)).status, 200)
    assert.equal((await call('/api/score', first, fixture)).status, 200)
    assert.equal((await call('/api/score', first, { ...fixture, name: 'Changed' })).status, 409)
    assert.equal((await call('/api/score', second, { ...fixture, name: 'Visitor' })).status, 200)
    const board = await (await call('/api/board?category=bloom', first)).json()
    assert.equal(board.entries.length, 2)
    assert.deepEqual(
      board.entries.map((entry) => entry.rank),
      [1, 1],
    )
    assert.equal(board.entries.filter((entry) => entry.me).length, 1)
    assert.equal(JSON.stringify(board).includes(first), false)
    const plant = { run: fixture, flower: 'moonflower', message: 'For the next traveller' }
    assert.equal((await call('/api/flowers', second, plant)).status, 200)
    assert.equal((await call('/api/flowers', second, plant)).status, 200)
    assert.equal((await call('/api/flowers', second, { ...plant, flower: 'waterlily' })).status, 409)
    assert.equal(
      (await call('/api/flowers', second, { ...plant, message: 'arbitrary text' })).status,
      400,
    )
    assert.equal((await (await call('/api/flowers')).json()).flowers.length, 1)
    for (const category of ['speed', 'combat', 'endings'])
      assert.equal((await call('/api/board?category=' + category)).status, 200)
    assert.equal((await call('/api/board?category=unknown')).status, 400)
  } finally {
    DB.close()
  }
}

export function exampleRun() {
  return {
    id: globalThis.crypto.randomUUID(),
    name: 'Test',
    avatar: 1,
    stats: [2, 2, 2, 2],
    events: [
      'note',
      'follow',
      'plank1',
      'plank2',
      'plank3',
      'planks1',
      'planks2',
      'planks',
      'keep',
      'moth',
      'home',
      'skip',
      'reflection',
      'end01',
    ],
    elapsed: 253000,
    replay: false,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { createServer } = await import('vite')
  const server = await createServer({
    configFile: false,
    // This isolated Worker has no client dependencies or browser entry point.
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
  })
  try {
    const { default: worker } = await server.ssrLoadModule('/worker/index.ts')
    await checkRecords(worker, exampleRun())
    console.log('Records API checks passed against an isolated in-memory SQLite database.')
  } finally {
    await server.close()
  }
}
