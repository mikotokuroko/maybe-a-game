import { expect, test } from '@playwright/test'

test('the bank retries in place and opens while later artwork is unavailable', async ({ page }) => {
  const requested = new Set<string>()
  const images = new Set<string>()
  let connected = false
  await page.route(/\/art\/[^/]+\.png(?:\?.*)?$/, async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!
    images.add(name)
    if (
      (name === 'arrival.png' && !connected) ||
      ['duel.png', 'rapids.png', 'passage.png', 'orchard.png'].includes(name)
    ) {
      requested.add(name)
      await route.abort('internetdisconnected')
    } else await route.continue()
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('New Journey')
  await page.locator('#name').fill('Marigold')
  await click('Choose gifts')
  await click('Balanced')
  await click('Set out')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('willow.journey.v1')!).book.active)
  const first = await saved()
  expect(first.began).toBeFalsy()
  connected = true
  await click('Try again')
  await expect(page.locator('.context')).toContainText('paper boat')
  const active = await saved()
  expect(active.id).toBe(first.id)
  expect(active.name).toBe('Marigold')
  expect(active.began).toBeGreaterThan(0)
  expect(requested.has('arrival.png')).toBeTruthy()
  await expect.poll(() => requested.has('duel.png')).toBe(true)
  expect(images.has('hero0.png')).toBe(false)
  expect(images.has('willow.png')).toBe(false)
  await page.keyboard.press('e')
  await click('Continue')
  await expect(page.locator('.talktext')).toContainText('Marigold')
})

test('the illustrated title is visible before the menu code arrives', async ({ page, browserName }) => {
  let unblock!: () => void
  const slow = new Promise<void>((done) => {
    unblock = done
  })
  await page.route(/\/(assets\/index-[\w-]+\.js|src\/main\.tsx)$/, async (route) => {
    await slow
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  try {
    await expect(page.getByRole('status')).toHaveText('Finding the river…')
    const title = page.getByRole('heading', { name: 'The Boat That Came Back' })
    await expect(page.locator('.forestCover')).toHaveCSS('background-image', /arrival\.png/)
    await expect(page.locator('.wordmark img, .lightpath, .dust')).toHaveCount(0)
    expect((await title.boundingBox())!.height).toBeGreaterThan(55)
    await expect(page.getByRole('button', { name: 'New Journey' })).toHaveCount(0)
    await expect(page.locator('.forestCover')).toBeVisible()
    // On WebKit, screenshot waits for document.fonts.ready, which waits
    // for the script this test is deliberately holding. Inspect layout above.
    if (process.env.SHOTS && browserName !== 'webkit')
      await page.screenshot({ path: process.env.SHOTS + '/early-title.png' })
  } finally {
    unblock()
  }
  await expect(page.getByRole('button', { name: 'New Journey' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'The Boat That Came Back' })).toHaveCount(1)
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/title-menu.png' })
})
