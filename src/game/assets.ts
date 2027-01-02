import { zones, type Zone } from './world'

import duel from '../../art/duel.json' with { type: 'json' }

const fighters = Object.keys(duel.hero.pivots)
type FighterSheet = `duel-${string}`
export type Landscape = Zone | 'duel' | 'passage' | 'brindle' | 'currents' | 'skills' | FighterSheet
export const heroSheet = (i: number): FighterSheet => ('duel-' + fighters[i]) as FighterSheet
export const stageFor = (w: number, h: number) => (w / h < 0.88 ? 'duel-tall' : 'duel')
export function battleKeys(avatar: number, w: number, h: number): Landscape[] {
  return [stageFor(w, h), 'brindle', heroSheet(avatar), 'currents', 'skills']
}
export function warmDuel(avatar: number) {
  for (const key of battleKeys(avatar, window.innerWidth, window.innerHeight))
    void background(key, 'low').catch(() => {})
}
export type Artwork = Record<string, HTMLImageElement>
const images: Artwork = Object.create(null)
const loading = new Map<Landscape, Promise<HTMLImageElement>>()
// WebKit can reuse a failed preloaded resource for the life of the page.
// Give a failed picture a fresh URL on retry without invalidating good art.
const retries = new Map<Landscape, number>()

export function artURL(key: string) {
  const fx =
    ['brindle', 'currents', 'skills'].includes(key) || (key.startsWith('duel-') && key !== 'duel-tall')
  return images[key]?.src ?? '/art/' + key + (fx ? '.webp' : '.png')
}

async function decode(key: string, src: string, priority: 'high' | 'low' | 'auto' = 'auto') {
  const image = new Image()
  image.fetchPriority = priority
  image.src = src
  await image.decode()
  images[key] = image
  return image
}

// The cast and props share one cacheable transfer. Each PNG still gets its own
// texture so its origin, transparent margins and sprite frame bounds stay intact.
export async function loadSprites(): Promise<Artwork> {
  const { default: sprites } = await import('virtual:river-sprites')
  const entries = await Promise.all(
    Object.entries(sprites).map(async ([name, url]) => [name, await decode(name, url)] as const),
  )
  return Object.fromEntries(entries)
}

export function decodedBackground(key: Landscape): HTMLImageElement | undefined {
  return images[key]
}

export function background(key: Landscape, priority: 'low' | 'high' = 'high') {
  if (images[key]) return Promise.resolve(images[key])
  const pending = loading.get(key)
  if (pending) return pending
  const attempt = retries.get(key) ?? 0
  const url = artURL(key) + (attempt ? '?retry=' + attempt : '')
  const request = decode(key, url, priority)
    .then(
      (image) => {
        retries.delete(key)
        return image
      },
      (reason) => {
        retries.set(key, attempt + 1)
        throw reason
      },
    )
    .finally(() => loading.delete(key))
  loading.set(key, request)
  return request
}

// These requests never hold up the opening. A failed prefetch can be retried
// when that clearing is needed, even if the player went offline in between.
export function warmLandscapes() {
  const remaining: Landscape[] = [...zones, stageFor(window.innerWidth, window.innerHeight), 'passage']
  const read = async () => {
    while (remaining.length) {
      const key = remaining.shift()!
      try {
        await background(key, 'low')
      } catch {
        // The scene handles a failure only when the player visits this place.
      }
    }
  }
  void read()
  void read()
}
