import { test, expect } from '@playwright/test'
import { create, emptyBook, remember, snapshot, pack, slot } from '../src/shared/saves'
import { mkdirSync } from 'node:fs'
const out = process.env.SHOTS || '.studio/shots'
mkdirSync(out, { recursive: true })
test('story map shows real gates, controls spoilers, reveals, zooms and switches to list', async ({
  page,
}) => {
  const j = create('Lumen', 5, [1, 2, 4, 1])
  j.events = ['note', 'wait', 'berries', 'share']
  const base = snapshot(remember(emptyBook(), j), 'fork', 'Beneath the willow')
  j.events = [
    ...j.events,
    'follow',
    'lilies1',
    'lilies2',
    'lilies',
    'keep',
    'moth',
    'rest',
    'home',
    'question',
    'answer',
    'negotiate',
    'reflection',
    'end04',
  ]
  j.elapsed = 299000
  const data = pack(remember(base, j))
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [slot, data])
  await page.goto('/', { waitUntil: 'networkidle' })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const press = async (name: string) => button(name).click()
  const shot = async (tag: string) => {
    await page.waitForTimeout(560)
    await page.screenshot({ path: out + '/map-' + tag + '.png' })
  }
  await press('Story map')
  await expect(page.locator('.conditions')).toContainText('3 different acts of trust (3)')
  await expect(page.locator('.mapCanvas')).not.toContainText('Where Summer Never Ends')
  await shot('top')
  await press('Reveal')
  await press('Zoom out')
  await shot('open')
  await press('Rapids')
  await shot('middle')
  await press('Endings')
  await shot('bottom')
  await page.locator('.finalNode').last().click()
  await expect(page.locator('.conditions')).toContainText('○ Give the boat')
  await expect(page.locator('.conditions')).toContainText('✓ Learn the river secret')
  await expect(page.locator('.conditions')).toContainText('AND')
  await page.locator('.finalNode').nth(1).click()
  await expect(page.locator('.conditions')).toContainText('OR')
  await press('Zoom in')
  await press('Zoom in')
  const chart = page.locator('.mapView')
  const offset = await chart.evaluate((n) => n.scrollTop)
  const rect = await chart.boundingBox()
  await page.mouse.move(rect!.x + 50, rect!.y + 32)
  await page.mouse.down()
  await page.mouse.move(rect!.x + 125, rect!.y + 190, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => chart.evaluate((n) => n.scrollTop)).toBeLessThan(offset)
  await press('List')
  await press('Hide spoilers')
  await expect(page.locator('.mapList')).toContainText('???')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('list')
  await press('Flowchart')
  await press('Fork')
  await shot('mobile')
  await press('Replay')
  await press('Beneath the willow')
  await expect(page.locator('.place')).toBeVisible()
})
