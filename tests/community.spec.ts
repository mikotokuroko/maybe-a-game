import { test, expect } from '@playwright/test'
import { create, emptyBook, remember, pack, slot, submission } from '../src/shared/saves'
import { FLOWER_MESSAGES } from '../src/shared/records'

// Only the throwaway, loopback database can receive fixtures from this suite.
test('two browsers share a score and a flower, with opt-in, retry and validation', async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(!['http://localhost:8787', 'http://127.0.0.1:8787'].includes(baseURL || ''), 'Local D1 only')
  const name = 'Moon ' + crypto.randomUUID().slice(0, 6)
  const j = create(name, 1, [2, 2, 2, 2])
  j.events = [
    'note',
    'orchard',
    'apple',
    'kite',
    'bell',
    'read',
    'moth',
    'home',
    'surrender',
    'reflection',
    'end03',
  ]
  j.elapsed = 256380
  const data = pack(remember(emptyBook(), j))
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [slot, data])
  await page.goto('/')
  expect(new URL(page.url()).origin).toEqual(baseURL)
  const other = await browser.newPage({ baseURL })
  await other.goto('/')
  const button = (text: string) => page.getByRole('button', { name: text, exact: true })
  const second = (text: string) => other.getByRole('button', { name: text, exact: true })
  await button('My last journey').click()
  await button('Post my score').click()
  const before = await page.request.get('/api/board')
  expect(JSON.stringify(await before.json())).not.toContain(name)
  await page.context().setOffline(true)
  await button('Post as ' + name).click()
  await expect(page.getByRole('alert')).toContainText('Posting failed')
  await page.context().setOffline(false)
  await button('Retry').click()
  await expect(button('Score posted')).toBeVisible()
  await button('Friends’ scores').click()
  await expect(page.locator('.board .mine')).toContainText(name)
  await button('Close').click()
  await button('Plant a flower').click()
  await button('bellflower').click()
  await page.locator('select').selectOption(FLOWER_MESSAGES[1])
  await button('Plant as ' + name).click()
  await expect(page.getByText('Your flower has taken root.')).toBeVisible()
  await second('Friends’ scores').click()
  await expect(other.locator('.board')).toContainText(name)
  await expect(other.locator('.board .mine')).toHaveCount(0)
  await second('Fastest').click()
  await expect(other.locator('.board')).toContainText('4:16.3')
  await second('Endings').click()
  await expect(other.locator('.board')).toContainText('1 / 5')
  await second('Close').click()
  expect(
    (await page.evaluate(() => localStorage.getItem('willow.token'))) ===
      (await other.evaluate(() => localStorage.getItem('willow.token'))),
  ).toBe(false)
  await second('New Journey').click()
  await other.locator('#name').fill('Fennel')
  await second('Choose gifts').click()
  await second('Set out').click()
  await other.locator('.context').waitFor()
  await second('Forest map').click()
  await other
    .locator('.nearbyScene')
    .getByRole('button', { name: name + '’s flower' })
    .click()
  await second('Walk here').click()
  await expect(other.locator('.conversation')).toContainText(FLOWER_MESSAGES[1])
  const response = await other.request.post('/api/score', {
    headers: { Authorization: 'Bearer ' + 'c'.repeat(64) },
    data: { ...submission(j), events: ['end05'], score: 1000 },
  })
  expect(response.status()).toBe(400)
  await other.close()
})
