// Orthographic framing. The camera may respond to screen size, never to elevation.
export const heroFrameSize = 136
// Draw the extra sprite detail on high-density screens, bounding the cost
// of the colour and depth buffers on a large desktop or high-DPI phone.
export function renderRatio(w: number, h: number, dpr: number) {
  return Math.max(1, Math.min(dpr, 2, Math.sqrt(3600000 / (w * h))))
}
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
// South-facing eye bounds in the 204 px cels, measured from the frame
// origin. Each entry holds left and right x, top, width, height and skin.
export const eyelids = [
  [89, 108, 63, 9, 13, 0xf9b66b],
  [89, 109, 65, 8, 12, 0xffc28b],
  [91, 108, 69, 7, 11, 0xc67047],
  [90, 108, 64, 7, 12, 0xfab977],
  [90, 107, 63, 8, 11, 0xe57c3f],
  [87, 108, 65, 9, 14, 0xf9b77d],
] as const
