// Orthographic framing. The camera may respond to screen size, never to elevation.
export const heroFrameSize = 136
export function zoomFor(w: number, h: number) {
  return Math.max(w / 1536, h / 1024, Math.min(w / 940, h / 700, 1.32), 0.63)
}
export function footDepth(y: number) {
  return y + 1
}
export function covers(
  x: number,
  y: number,
  prop: { x: number; y: number; displayWidth: number; displayHeight: number },
) {
  return (
    y < prop.y && y > prop.y - prop.displayHeight - 82 && Math.abs(x - prop.x) < prop.displayWidth * 0.47
  )
}
// Pixel bounds of the eyelids in each south-facing cel. The feet never move.
export const eyelids = [
  [30, 36, 22, 0xffbe70],
  [30, 36, 23, 0xfcc386],
  [30, 36, 24, 0xc07548],
  [30, 36, 22, 0xffbb79],
  [30, 36, 23, 0xe77d40],
  [29, 36, 23, 0xf7ba7e],
] as const
