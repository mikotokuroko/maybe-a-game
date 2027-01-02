import { test, expect, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { create, pack, unpack, remember, emptyBook, slot } from '../src/shared/saves'
import { presets } from '../src/shared/story'
import { styles } from '../src/game/duel'
const folder = process.env.SHOTS || '.studio/shots'
mkdirSync(folder, { recursive: true })

async function arrive(page: Page, id: number) {
  const j = create('River', id, presets[id % 5])
  j.events = ['note', 'orchard', 'apple', 'kite', 'bell', 'read', 'moth', 'home']
  j.zone = 'rapids'
  j.visited = ['arrival', 'grove', 'orchard', 'meadow', 'rapids']
  j.pos = [824, 524]
  j.companion = [835, 568]
  j.began = Date.now() - 85000
  j.elapsed = 85000
  const data = pack(remember(emptyBook(), j))
  expect(unpack(data).active?.avatar).toBe(id)
  await page.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: slot, v: data })
  await page.goto('/', { waitUntil: 'networkidle' })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Continue')
  await expect(page.locator('.context')).toHaveText(/guardian/)
  await page.keyboard.press('e')
  await click('Fight')
  await expect(page.locator('.talktext')).toContainText(styles[id].name)
  await click('Play')
  await expect(page.locator('.fightStatus')).toBeVisible()
  return click
}
for (const [id, s] of styles.entries())
  test('duel skill · ' + s.name, async ({ browser }) => {
    const portrait = id === 1 || id === 5,
      landscape = id === 2
    const size = portrait
      ? { width: 390, height: 844 }
      : landscape
        ? { width: 844, height: 390 }
        : { width: 1280, height: 720 }
    const page = await browser.newPage({
      baseURL: process.env.GAME_URL || 'http://localhost:8787',
      viewport: size,
      isMobile: portrait || landscape,
      hasTouch: portrait || landscape,
    })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    try {
      const click = await arrive(page, id)
      const shot = async (tag: string) =>
        page.screenshot({ path: folder + '/' + s.kind + '-' + tag + '.png' })
      await expect(page.locator('.miniMap')).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Move left' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Move right' })).toBeVisible()
      await page.keyboard.press('m')
      await expect(page.getByRole('dialog', { name: 'Forest map' })).toHaveCount(0)
      await page.keyboard.down('ArrowUp')
      await page.waitForTimeout(250)
      await shot('ready')
      await page.keyboard.up('ArrowUp')
      const status = page.locator('.fightStatus')
      const awaitCue = (cue: string) =>
        page.waitForFunction(
          (value) => document.querySelector('.fightStatus')?.getAttribute('data-cue') === value,
          cue,
          { timeout: 5800, polling: 'raf' },
        )
      await awaitCue('strike')
      if (portrait || landscape) await page.getByRole('button', { name: 'Deflect' }).tap()
      else await page.keyboard.press('e')
      await page.waitForTimeout(1000 * s.draw + 44)
      await shot('strike')
      await expect(status).toHaveAttribute('data-hits', '1')
      if (id === 5) {
        await page.setViewportSize({ width: 844, height: 390 })
        await expect(status).toHaveAttribute('data-hits', '1')
      }
      await awaitCue('strike')
      await page.waitForTimeout(80)
      await page.keyboard.press('Space')
      await expect(status).toHaveAttribute('data-hits', '2')
      await awaitCue('dash')
      await shot('dash-warning')
      if (portrait || landscape) await page.getByRole('button', { name: 'Dash' }).tap()
      else await page.keyboard.press('Shift')
      await expect(status).toHaveAttribute('data-cue', 'safe')
      await page.waitForTimeout(1200)
      await shot('dodge')
      await expect(page.locator('.duelHearts')).toHaveAttribute('aria-label', '3 hearts')
      await click('Pause')
      const frozen = await status.innerText()
      await page.waitForTimeout(330)
      expect(await status.innerText()).toBe(frozen)
      await click('Resume')
      await click(id % 2 ? 'Surrender' : 'Skip')
      await expect(status).toHaveCount(0)
      expect(errors).toEqual([])
    } finally {
      await page.close()
    }
  })
