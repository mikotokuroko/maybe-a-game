import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { slot, type Journey } from '../src/shared/saves'
import { map, type Zone } from '../src/game/world'

const folder = process.env.SHOTS || '.studio/shots'
mkdirSync(folder, { recursive: true })
const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).book.active as Journey, slot)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(450)
  await page.screenshot({ path: folder + '/roaming-' + name + '.png' })
}
async function create(page: Page, size: string) {
  await page.goto('/', { waitUntil: 'networkidle' })
  await button(page, 'New Journey').click()
  await button(page, 'Aster, Stargazer').click()
  await expect(page.locator('.creator')).not.toContainText(
    /nonbinary|16 characters|your traveller|appearance|Choose gifts/i,
  )
  await expect(button(page, 'Choose gifts')).toHaveText('')
  await page.locator('#name').fill('夏空')
  await shot(page, size + '-select')
  await button(page, 'Choose gifts').click()
  await expect(page.locator('.creator')).not.toContainText(/points left|your gifts|set out|every path/i)
  await expect(button(page, 'Set out')).toHaveText('')
  await shot(page, size + '-gifts')
  await button(page, 'Set out').click()
  await expect(button(page, 'Forest map')).toBeVisible({ timeout: 22000 })
  await expect(page.locator('.place')).toHaveText(map.arrival.name)
  await shot(page, size + '-start')
}
async function visit(page: Page, zone: Zone) {
  await button(page, 'Forest map').click()
  await button(page, 'Forest').click()
  await page.getByRole('dialog').getByRole('button', { name: map[zone].name, exact: true }).click()
  await button(page, 'Walk here').click()
  await expect(page.locator('.place')).toHaveText(map[zone].name, { timeout: 64000 })
  await expect(button(page, 'Stop walking')).toHaveCount(0, { timeout: 2200 })
}

test('the atlas connects every clearing before unfolding the first boat', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await create(page, 'wide')
  await page.keyboard.press('m')
  await button(page, 'Forest').click()
  await expect(page.locator('.mapStop')).toHaveCount(10)
  await button(page, map.spring.name).click()
  await shot(page, 'wide-atlas')
  await page.keyboard.press('m')
  for (const zone of [
    'grove',
    'hollow',
    'village',
    'orchard',
    'lily',
    'meadow',
    'rapids',
    'falls',
    'spring',
    'arrival',
  ] as Zone[]) {
    await visit(page, zone)
    await shot(page, zone)
    expect((await saved(page)).events.filter((id) => !['hollow'].includes(id))).toEqual([])
  }
  expect(new Set((await saved(page)).visited).size).toBe(10)
  await page.reload()
  await button(page, 'Continue').click()
  await expect(page.locator('.place')).toHaveText('Arrival Bank')
  await page.locator('.nextTask').click()
  await expect(page.locator('.conversation')).toContainText('your name', { timeout: 12000 })
  expect(errors).toEqual([])
})

test('touch map fits both orientations, walking can be interrupted and resumed', async ({ browser }) => {
  const page = await browser.newPage({
    baseURL: process.env.GAME_URL || 'http://localhost:8787',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  try {
    await create(page, 'phone')
    await button(page, 'Forest map').tap()
    await button(page, 'Forest').tap()
    await button(page, map.spring.name).tap()
    await shot(page, 'phone-atlas')
    await button(page, 'Walk here').tap()
    await expect(button(page, 'Stop walking')).toBeVisible()
    await page.waitForTimeout(750)
    await button(page, 'Stop walking').tap()
    await page.waitForTimeout(350)
    const at = await saved(page)
    await page.waitForTimeout(780)
    expect((await saved(page)).pos).toEqual(at.pos)
    await page.setViewportSize({ width: 844, height: 390 })
    await button(page, 'Forest map').tap()
    await button(page, 'Forest').tap()
    await button(page, map.hollow.name).tap()
    await shot(page, 'phone-wide-atlas')
    await button(page, 'Walk here').tap()
    await expect(page.locator('.place')).toHaveText('Mushroom Hollow', { timeout: 24000 })
    await shot(page, 'phone-wide-hollow')
    await page.locator('.nextTask').tap()
    await expect(page.locator('.place')).toHaveText('Arrival Bank', { timeout: 24000 })
  } finally {
    await page.close()
  }
})

test('a single guide tap finishes the walk even when the next clearing needs a retry', async ({
  page,
}) => {
  let offline = true
  await page.route(/\/art\/grove\.png(?:\?.*)?$/, (request) =>
    offline ? request.abort('internetdisconnected') : request.continue(),
  )
  await create(page, 'guide')
  await page.keyboard.press('e')
  for (let i = 0; i < 4; i++) await button(page, 'Continue').click()
  await expect(page.locator('.nextTask')).toHaveText('Meet the spirit')
  await page.locator('.nextTask').click()
  await expect(button(page, 'Try again')).toBeVisible({ timeout: 14000 })
  offline = false
  await button(page, 'Try again').click()
  await expect(page.locator('.conversation')).toContainText('willow', { timeout: 14000 })
  expect((await saved(page)).events).toEqual(['note'])
  await button(page, 'Continue').click()
  await expect(button(page, 'Follow the spirit')).toBeVisible()
  await expect(button(page, 'Explore alone')).toBeVisible()
})

test('a traveller can cross an exit with direction keys alone', async ({ page }) => {
  await create(page, 'keys')
  await page.keyboard.down('a')
  await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)!).book.active.pos[0] < 725, slot, {
    timeout: 6000,
  })
  await page.keyboard.up('a')
  await page.waitForTimeout(200)
  const j = await saved(page)
  const dx = map.arrival.exits.grove![0] - j.pos[0]
  if (Math.abs(dx) > 12) {
    const side = dx < 0 ? 'a' : 'd'
    await page.keyboard.down(side)
    await page.waitForTimeout((Math.abs(dx) * 1000) / 193)
    await page.keyboard.up(side)
  }
  await page.keyboard.down('w')
  await expect(page.locator('.place')).toHaveText(map.grove.name, { timeout: 9500 })
  await page.keyboard.up('w')
  expect((await saved(page)).events).toEqual([])
})
