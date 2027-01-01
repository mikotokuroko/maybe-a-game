import { zones, type Zone } from './world'

export type Landscape = Zone | 'arena' | 'passage'
export type Artwork = Record<string, HTMLImageElement>
const images: Artwork = Object.create(null)
const loading = new Map<Landscape, Promise<HTMLImageElement>>()

export function artURL(key: string) {
  return images[key]?.src ?? '/art/' + key + '.png'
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
  const request = decode(key, artURL(key), priority).finally(() => loading.delete(key))
  loading.set(key, request)
  return request
}

// These requests never hold up the opening. A failed prefetch can be retried
// when that clearing is needed, even if the player went offline in between.
export function warmLandscapes() {
  const remaining: Landscape[] = [...zones, 'arena', 'passage']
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
