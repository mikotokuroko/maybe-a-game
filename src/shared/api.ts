import type { BoardCategory, BoardResponse, Flower, FlowerMessage, FlowersResponse } from './records'
import type { Submission } from './story'
let cached = ''
export function identity() {
  if (cached) return cached
  try {
    cached = localStorage.getItem('willow.token') || ''
  } catch {}
  if (!/^[0-9a-f]{64}$/.test(cached)) {
    cached = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('')
    try {
      localStorage.setItem('willow.token', cached)
    } catch {}
  }
  return cached
}
async function request<T>(path: string, data?: unknown): Promise<T> {
  const controller = new AbortController()
  const stop = setTimeout(() => controller.abort(), 8500)
  try {
    const r = await fetch('/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer ' + identity(),
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      },
      signal: controller.signal,
      body: data ? JSON.stringify(data) : undefined,
    })
    if (!r.ok)
      throw Error(
        r.status === 429
          ? 'Too many requests. Please try again later.'
          : 'The river is out of reach. Try again when connected.',
      )
    return await r.json()
  } finally {
    clearTimeout(stop)
  }
}
export const fetchBoard = (c: BoardCategory) => request<BoardResponse>('board?category=' + c)
export const visitors = () => request<FlowersResponse>('flowers')
export const submit = (s: Submission) => request('score', s)
export const plant = (run: Submission, flower: Flower, message: FlowerMessage | null) =>
  request('flowers', { run, flower, message })
