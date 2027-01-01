import { validateSubmission } from '../src/shared/story'
import {
  isBoardCategory,
  isFlower,
  isFlowerMessage,
  type BoardCategory,
  type BoardEntry,
} from '../src/shared/records'

export interface Statement {
  bind(...values: (string | number | null)[]): Statement
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
  run(): Promise<unknown>
}
export interface Database {
  prepare(sql: string): Statement
  batch(statements: Statement[]): Promise<unknown[]>
}
interface Env {
  DB: Database
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
const json = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra },
  })

async function hash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
async function identity(request: Request, required: boolean): Promise<string | null> {
  const auth = request.headers.get('Authorization')
  if (!auth && !required) return null
  const token = auth?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
  if (!token) throw new HttpError(401, 'A valid anonymous player token is required.')
  return hash(token)
}
async function readJson(request: Request): Promise<unknown> {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new HttpError(415, 'Expected JSON.')
  if (Number(request.headers.get('Content-Length') ?? 0) > 32768)
    throw new HttpError(413, 'Request too large.')
  const reader = request.body?.getReader()
  if (!reader) throw new HttpError(400, 'Missing body.')
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 32768) {
      await reader.cancel()
      throw new HttpError(413, 'Request too large.')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new HttpError(400, 'Invalid JSON.')
  }
}
function validateRun(input: unknown) {
  try {
    const run = validateSubmission(input)
    if (
      !Number.isSafeInteger(run.bloom) ||
      run.bloom < 0 ||
      run.bloom > 1000 ||
      !Number.isSafeInteger(run.elapsed) ||
      run.elapsed <= 0 ||
      (run.performance !== null &&
        (!Number.isSafeInteger(run.performance) || run.performance < 0 || run.performance > 1000))
    )
      throw new Error('Invalid calculated result')
    return run
  } catch {
    throw new HttpError(400, 'Invalid journey.')
  }
}
async function rateLimit(db: Database, player: string, request: Request) {
  const hour = Math.floor(Date.now() / 3600000)
  const ip = request.headers.get('CF-Connecting-IP')
  const keys = [`player:${player}`]
  if (ip) keys.push(`ip:${await hash(ip)}`)
  const results = await db.batch(
    keys.map((key) =>
      db
        .prepare(
          'INSERT INTO rate_limits (key, hour, count) VALUES (?, ?, 1) ON CONFLICT(key, hour) DO UPDATE SET count = count + 1 RETURNING count',
        )
        .bind(key, hour),
    ),
  )
  // D1 batch returns result objects. Both counters are incremented atomically.
  const counts = results.map(
    (result) => (result as { results: { count: number }[] }).results[0]?.count ?? 0,
  )
  if (counts[0] > 60 || (counts[1] ?? 0) > 180) throw new HttpError(429, 'Please try again later.')
  await db
    .prepare('DELETE FROM rate_limits WHERE hour < ?')
    .bind(hour - 48)
    .run()
}
type Row = {
  rank: number
  name: string
  avatar: number
  stats: string
  result: number
  ending: string
  player_hash: string
}
async function board(
  db: Database,
  category: BoardCategory,
  player: string | null,
): Promise<BoardEntry[]> {
  // Every interpolated SQL fragment is selected from this closed set.
  const criteria: Record<BoardCategory, string> = {
    bloom: 'bloom DESC',
    speed: 'elapsed ASC',
    combat: 'performance DESC',
    endings: 'created_at DESC',
  }
  const values: Record<BoardCategory, string> = {
    bloom: 'bloom',
    speed: 'elapsed',
    combat: 'performance',
    endings: 'ending_count',
  }
  const filter =
    category === 'speed'
      ? 'WHERE replay = 0'
      : category === 'combat'
        ? 'WHERE performance IS NOT NULL'
        : ''
  const source =
    category === 'endings'
      ? 'SELECT scores.*, counts.ending_count FROM scores JOIN (SELECT player_hash, COUNT(DISTINCT ending) AS ending_count FROM scores GROUP BY player_hash) counts USING (player_hash)'
      : 'SELECT scores.*, 0 AS ending_count FROM scores'
  const direction = category === 'speed' ? 'ASC' : 'DESC'
  const sql = `WITH source AS (${source}), candidates AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY player_hash ORDER BY ${criteria[category]}, created_at ASC, run_id ASC) AS best
    FROM source ${filter}
  ), ranked AS (
    SELECT *, RANK() OVER (ORDER BY ${values[category]} ${direction}) AS rank,
      ROW_NUMBER() OVER (ORDER BY ${values[category]} ${direction}, player_hash ASC) AS position
    FROM candidates WHERE best = 1
  ) SELECT rank, name, avatar, stats, ${values[category]} AS result, ending, player_hash
    FROM ranked WHERE position <= 50 OR player_hash = ? ORDER BY position`
  const rows = await db.prepare(sql).bind(player).all<Row>()
  return rows.results.map((row) => ({
    rank: row.rank,
    name: row.name,
    avatar: row.avatar,
    stats: JSON.parse(row.stats),
    result: row.result,
    ending: row.ending,
    me: player !== null && row.player_hash === player,
  }))
}
async function writeScore(db: Database, player: string, input: unknown) {
  const run = validateRun(input)
  const payload = await hash(JSON.stringify(run))
  const results = await db.batch([
    db
      .prepare(
        `INSERT INTO scores (player_hash,run_id,payload_hash,name,avatar,stats,bloom,elapsed,replay,performance,ending,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(player_hash,run_id) DO NOTHING`,
      )
      .bind(
        player,
        run.id,
        payload,
        run.name,
        run.avatar,
        JSON.stringify(run.stats),
        run.bloom,
        run.elapsed,
        Number(run.replay),
        run.performance,
        run.ending,
        Date.now(),
      ),
    db
      .prepare('SELECT payload_hash FROM scores WHERE player_hash = ? AND run_id = ?')
      .bind(player, run.id),
  ])
  const saved = (results[1] as { results: { payload_hash: string }[] }).results[0]
  if (saved?.payload_hash !== payload)
    throw new HttpError(409, 'Journey ID already used for a different result.')
}
async function plant(db: Database, player: string, input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new HttpError(400, 'Invalid flower.')
  const body = input as Record<string, unknown>
  if (
    Object.keys(body).some((key) => !['run', 'flower', 'message'].includes(key)) ||
    !isFlower(body.flower) ||
    (body.message != null && !isFlowerMessage(body.message))
  )
    throw new HttpError(400, 'Invalid flower.')
  const run = validateRun(body.run)
  const message = body.message ?? null
  const payload = await hash(JSON.stringify([run, body.flower, message]))
  const results = await db.batch([
    db
      .prepare(
        `INSERT INTO flowers (player_hash,run_id,payload_hash,name,flower,message,created_at)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT(player_hash,run_id) DO NOTHING`,
      )
      .bind(player, run.id, payload, run.name, body.flower, message as string | null, Date.now()),
    db
      .prepare('SELECT payload_hash FROM flowers WHERE player_hash = ? AND run_id = ?')
      .bind(player, run.id),
  ])
  const saved = (results[1] as { results: { payload_hash: string }[] }).results[0]
  if (saved?.payload_hash !== payload)
    throw new HttpError(409, 'A flower was already planted for this journey.')
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const url = new URL(request.url)
      if (url.pathname === '/api/health' && request.method === 'GET') {
        await env.DB.prepare('SELECT 1').first()
        return json({ ok: true })
      }
      if (url.pathname === '/api/board' && request.method === 'GET') {
        const category = url.searchParams.get('category') ?? 'bloom'
        if (!isBoardCategory(category)) throw new HttpError(400, 'Unknown board category.')
        const player = await identity(request, false)
        return json({ category, entries: await board(env.DB, category, player) })
      }
      if (url.pathname === '/api/flowers' && request.method === 'GET') {
        const rows = await env.DB.prepare(
          'SELECT name, flower, message, created_at AS createdAt FROM flowers ORDER BY created_at DESC, player_hash ASC, run_id ASC LIMIT 8',
        ).all()
        return json({ flowers: rows.results })
      }
      if (
        (url.pathname === '/api/score' || url.pathname === '/api/flowers') &&
        request.method === 'POST'
      ) {
        const player = await identity(request, true)
        if (!player) throw new HttpError(401, 'Missing player token.')
        const input = await readJson(request)
        await rateLimit(env.DB, player, request)
        if (url.pathname === '/api/score') await writeScore(env.DB, player, input)
        else await plant(env.DB, player, input)
        return json({ ok: true })
      }
      if (['/api/health', '/api/board', '/api/flowers', '/api/score'].includes(url.pathname))
        return json({ error: 'Method not allowed.' }, 405)
      return json({ error: 'Not found.' }, 404)
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status)
      console.error('Records API failed', error instanceof Error ? error.message : 'unknown error')
      return json({ error: 'Records are temporarily unavailable.' }, 503)
    }
  },
}
