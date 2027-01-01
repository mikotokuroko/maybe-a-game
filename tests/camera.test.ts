import { expect, it } from 'vitest'
import { zoomFor, heroFrameSize, covers, footDepth } from '../src/game/camera'
import { map, zones } from '../src/game/world'

it('keeps one world scale at every height for a given viewport', () => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1280, 720],
    [2560, 1440],
  ]) {
    const scale = zoomFor(width, height)
    expect(1536 * scale).toBeGreaterThanOrEqual(width)
    expect(1024 * scale).toBeGreaterThanOrEqual(height)
    for (const z of zones) {
      for (const [x, y] of Object.values(map[z].spots)) {
        const screen = (v: number) => v * scale
        expect(screen(y) - screen(y - heroFrameSize)).toBeCloseTo(heroFrameSize * scale)
        expect(screen(x + heroFrameSize) - screen(x)).toBeCloseTo(heroFrameSize * scale)
      }
    }
  }
})
it('sorts boots in front of trunks and softens obscuring layers', () => {
  const tree = { x: 280, y: 400, displayHeight: 220, displayWidth: 123 }
  expect(footDepth(378)).toBeLessThan(tree.y)
  expect(covers(292, 378, tree)).toBe(true)
  expect(covers(384, 378, tree)).toBe(false)
  expect(footDepth(412)).toBeGreaterThan(tree.y)
  expect(covers(277, 412, tree)).toBe(false)
})
