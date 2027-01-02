import { test, expect, type Page } from '@playwright/test'
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { slot } from '../src/shared/saves'
const out = process.env.SHOTS || '.studio/shots'
mkdirSync(out, { recursive: true })
const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).book.active, slot)
async function launch(page: Page) {
  await page.goto('/', { waitUntil: 'networkidle' })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('New Journey')
  await page.locator('#name').fill('夏季')
  await click('Choose gifts')
  await click('Balanced')
  await page.getByRole('button', { name: 'Decrease Intelligence' }).click()
  await expect(page.getByRole('button', { name: 'Set out' })).toBeDisabled()
  await page.getByRole('button', { name: 'Increase Strength' }).click()
  await click('Set out')
  await expect(page.locator('.context')).toContainText('paper boat', { timeout: 18000 })
  expect((await saved(page)).stats).toEqual([3, 1, 2, 2])
}

test('northward walking keeps the exact pixel silhouette and keyboard controls release', async ({
  page,
}) => {
  await page.setViewportSize({ width: 940, height: 700 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await launch(page)
  const move = async (code: string, ms: number) => {
    await page.keyboard.down(code)
    await page.waitForTimeout(ms)
    await page.keyboard.up(code)
    await page.waitForTimeout(230)
  }
  await page.keyboard.down('a')
  await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)!).book.active.pos[0] < 730, slot)
  await page.keyboard.up('a')
  await page.waitForTimeout(210)
  await move('ArrowUp', 235)
  const measure = async (tag: string) => {
    const [x, y] = (await saved(page)).pos
    const foot = Math.min(378, Math.round(y))
    const frame = await page.screenshot({ path: out + '/depth-' + tag + '.png' })
    const { data, info } = await sharp(frame).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    // Count the vertical extent of the painted #241a32 outline in the actual render.
    const rows: number[] = []
    for (let yy = foot - 121; yy < foot + 4; yy++)
      for (let xx = 430; xx < 510; xx++) {
        const a = (yy * info.width + xx) * 3
        if (data[a] === 36 && data[a + 1] === 26 && data[a + 2] === 50) {
          rows.push(yy)
          break
        }
      }
    expect(rows.length).toBeGreaterThan(60)
    return { x, y, height: rows.at(-1)! - rows[0] + 1 }
  }
  const low = await measure('lower')
  await move('w', 1110)
  const high = await measure('upper')
  console.log('Northward render at 940 × 700', low, high)
  expect(low.y - high.y).toBeGreaterThan(100)
  expect(high.height).toBe(low.height)
  expect(low.height).toBe(106)
  await page.keyboard.down('s')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('dialog')).toContainText('journal')
  await page.keyboard.up('s')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  const before = (await saved(page)).pos
  await page.waitForTimeout(700)
  expect((await saved(page)).pos).toEqual(before)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.place')).toBeVisible()
})

test('touch joystick, simultaneous sprint and rotation leave no stuck movement', async ({
  browser,
  browserName,
  baseURL,
}) => {
  test.skip(browserName !== 'chromium', 'Uses Chromium multi-touch input')
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await launch(page)
  await page.getByRole('button', { name: 'Interact' }).tap()
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Continue' }).tap()
  const cdp = await page.context().newCDPSession(page)
  const pad = await page.locator('.thumb').boundingBox(),
    sprint = await page.getByRole('button', { name: 'Run' }).boundingBox()
  const finger = { x: pad!.x + pad!.width * 0.19, y: pad!.y + pad!.height * 0.5, id: 2 }
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [finger, { x: sprint!.x + 12, y: sprint!.y + 12, id: 4 }],
  })
  await page.waitForTimeout(830)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(350)
  const before = await saved(page)
  expect(before.pos[0]).toBeLessThan(800)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(750)
  await expect(page.locator('canvas')).toHaveCSS('width', '844px')
  expect((await saved(page)).pos).toEqual(before.pos)
  await page.getByRole('button', { name: 'Journal' }).tap()
  await page.getByRole('button', { name: 'Close' }).tap()
  await page.screenshot({ path: out + '/touch-rotation.png' })
  await page.close()
})

test('Canvas fallback, larger text, quiet mode and disconnected API', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.addInitScript(() => {
    const ctx = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (this: HTMLCanvasElement, id: string, ...args: unknown[]) {
        return id.includes('webgl') ? null : Reflect.apply(ctx, this, [id, ...args])
      },
    })
  })
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/', { waitUntil: 'networkidle' })
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await press('Settings')
  await page.getByLabel('High contrast').check()
  await page.getByLabel('Reduce motion').check()
  await page.getByLabel('Mute all audio').check()
  await page.getByRole('slider', { name: /Text size/ }).press('End')
  await press('Close')
  await press('Friends’ scores')
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  await press('Close')
  await launch(page)
  expect(
    await page.locator('canvas').evaluate((c) => !!(c as HTMLCanvasElement).getContext('2d')),
  ).toBeTruthy()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('willow.prefs')!))).toMatchObject({
    mute: true,
    reduced: true,
    contrast: true,
    size: 1.45,
  })
  await page.keyboard.press('Space')
  await expect(page.locator('.talktext')).toContainText('paper boat')
  await page.keyboard.press('Enter')
  await expect(page.locator('.talktext')).toContainText('夏季')
  await page.locator('.cameo img').evaluate((im) => (im as HTMLImageElement).decode())
  await page.screenshot({ path: out + '/large-text-dialog.png' })
  for (let i = 0; i < 3; i++) await page.keyboard.press('Enter')
  await expect(page.locator('.place')).toContainText('Arrival Bank')
  await page.screenshot({ path: out + '/canvas.png' })
  await press('Journal')
  await expect(page.getByRole('button', { name: 'Local paths' })).toHaveCount(0)
  await press('Memories')
  await press('Journey')
  await press('Close')
  await press('Forest map')
  await page.locator('.nearbyScene').getByRole('button', { name: 'Whispering Grove' }).click()
  await press('Walk here')
  await expect(page.locator('.place')).toHaveText('Whispering Grove', { timeout: 18000 })
})

test('high-density rendering keeps the same framing and maps taps to the right landmark', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  try {
    await launch(page)
    const canvas = page.locator('canvas')
    await expect(canvas).toHaveAttribute('width', '780')
    await expect(canvas).toHaveCSS('width', '390px')
    await expect(canvas).toHaveAttribute('height', '1688')
    await page.screenshot({ path: out + '/retina-arrival.png' })
    // Starting feet are centred at x=195. At 844/1024 CSS scale the paper
    // boat lies about 90 px to the right, regardless of backing-store size.
    await page.touchscreen.tap(285, 407)
    await expect(page.locator('.conversation')).toContainText('paper boat')
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(canvas).toHaveCSS('width', '844px')
    await expect(canvas).toHaveAttribute('width', '1688')
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Continue' }).tap()
    await page.screenshot({ path: out + '/retina-rotated.png' })
    await page.getByRole('button', { name: 'Forest map' }).tap()
    await page.getByRole('button', { name: 'Forest', exact: true }).tap()
    await expect(page.locator('.mapStop')).toHaveCount(10)
  } finally {
    await page.close()
  }
})
