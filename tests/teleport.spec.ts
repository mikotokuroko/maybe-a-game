import { test, expect, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { slot, type Journey } from '../src/shared/saves'
import { map } from '../src/game/world'

const folder = process.env.SHOTS || '.studio/shots'
mkdirSync(folder, { recursive: true })
const active = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).book.active as Journey, slot)
const sizes = { desktop: [1366, 800], portrait: [375, 812], landscape: [844, 390] }
for (const [layout, [width, height]] of Object.entries(sizes)) {
  test('map teleports and reloads · ' + layout, async ({ browser }) => {
    const mobile = layout !== 'desktop'
    const page = await browser.newPage({
      baseURL: process.env.GAME_URL || 'http://localhost:8787',
      isMobile: mobile,
      hasTouch: mobile,
      viewport: { width, height },
    })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const press = async (name: string, within = 'body') => {
      const btn = page.locator(within).getByRole('button', { name, exact: true }).first()
      if (mobile) await btn.tap()
      else await btn.click()
    }
    const shot = async (name: string) => {
      await page.waitForTimeout(350)
      await page.screenshot({ path: folder + '/travel-' + layout + '-' + name + '.png' })
    }
    const checkPins = async () => {
      const failures = await page.locator('.atlasScene button').evaluateAll((nodes) => {
        const issues: string[] = []
        for (const n of nodes) {
          const b = n.getBoundingClientRect(),
            x = b.left + b.width / 2,
            y = b.top + b.height / 2
          if (
            b.left < 0 ||
            b.right > innerWidth ||
            b.top < 0 ||
            b.bottom > innerHeight ||
            !n.contains(document.elementFromPoint(x, y))
          )
            issues.push(n.getAttribute('aria-label')!)
        }
        return issues
      })
      expect(failures).toEqual([])
    }
    try {
      await page.goto('/', { waitUntil: 'networkidle' })
      const heading = page.getByRole('heading', { name: 'The Boat That Came Back' })
      await expect(heading).toBeVisible()
      await expect(heading).toHaveCSS('font-family', /Alegreya/)
      await shot('title')
      await press('New Journey')
      await page.locator('#name').fill('Bird')
      await press('Choose gifts')
      await press('Set out')
      await expect(page.locator('.context')).toContainText('paper boat', { timeout: 17500 })
      await press('Forest map')
      await shot('local')
      await checkPins()
      await press('Whispering Grove', '.nearbyScene')
      await press('Teleport')
      await expect(page.locator('.place')).toHaveText(map.grove.name)
      expect(await active(page)).toMatchObject({
        zone: 'grove',
        mapTravel: true,
        replay: true,
        events: [],
      })
      await press('Forest map')
      await expect(page.getByRole('button', { name: 'Meet the spirit' })).toHaveCount(0)
      await press('Forest')
      await press(map.spring.name, '.atlasScene')
      await expect(page.getByRole('button', { name: 'Teleport' })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Walk here' })).toBeEnabled()
      await press(map.hollow.name, '.atlasScene')
      await shot('adjacent')
      await checkPins()
      await press('Teleport')
      await expect(page.locator('.place')).toHaveText(map.hollow.name)
      await press('Forest map')
      await press('Forest')
      await press(map.arrival.name, '.atlasScene')
      await shot('return')
      await press('Teleport')
      await expect(page.locator('.place')).toHaveText(map.arrival.name)
      await press('Forest map')
      await press('Unfold the paper boat', '.nearbyScene')
      await press('Teleport')
      await expect(page.locator('.talktext')).toContainText('paper boat')
      for (let i = 0; i < 4; i++) await press('Continue')
      await page.reload()
      await press('Continue')
      await expect(page.locator('.place')).toHaveText(map.arrival.name)
      expect(await active(page)).toMatchObject({
        events: ['note'],
        visited: ['arrival', 'grove', 'hollow'],
        mapTravel: true,
      })
      await press('Forest map')
      await shot('filled')
      await checkPins()
      await press('Teleport')
      await expect(page.locator('.place')).toHaveText(map.grove.name)
      await press('Forest map')
      await shot('grove')
      await checkPins()
      await press('Meet the spirit', '.nearbyScene')
      await press('Teleport')
      await expect(page.locator('.conversation')).toBeVisible()
      expect(errors).toEqual([])
    } finally {
      await page.close()
    }
  })
}
