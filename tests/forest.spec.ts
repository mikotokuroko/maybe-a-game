import { test, expect, type Page } from '@playwright/test'
import { cast, derive, eligible } from '../src/shared/story'
import { mkdirSync } from 'node:fs'
import type { Journey } from '../src/shared/saves'
const folder = process.env.SHOTS || '.studio/shots'
mkdirSync(folder, { recursive: true })
const paced = Number(process.env.READ_WPM || 0)
async function playDuel(page: Page) {
  const status = page.locator('.fightStatus')
  const maxTime = Date.now() + 85000
  while (Date.now() < maxTime && (await status.isVisible())) {
    const cue = await status.getAttribute('data-cue', { timeout: 1500 }).catch(() => null)
    if (cue === 'strike' || cue === 'dash') {
      await page.waitForTimeout(125)
      await page.keyboard.press(cue === 'strike' ? 'e' : 'Shift')
      await page.waitForTimeout(175)
    } else await page.waitForTimeout(42)
  }
  await expect(page.getByRole('button', { name: 'Go to the spring', exact: true })).toBeVisible()
}
function controls(page: Page, label: string) {
  const errors: string[] = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log('Client error', e.message)
  })
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().includes('/api')) errors.push(r.url() + ':' + r.status())
  })
  const run = async () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('willow.journey.v1')!).book.active as Journey)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const click = async (name: string) => {
    if (paced && (await page.locator('.talktext').isVisible())) {
      const words = (await page.locator('.conversation').innerText()).split(/\s+/).length
      await page.waitForTimeout((60000 * words) / paced)
    }
    await button(name).click()
  }
  const shot = async (n: string) => {
    await page.waitForTimeout(440)
    await page.screenshot({ path: folder + '/' + label + '-' + n + '.png' })
  }
  const next = async (n = 1) => {
    for (let i = 0; i < n; i++) await click('Continue')
  }
  async function start(avatar: number, build: string) {
    await page.goto('/', { waitUntil: 'networkidle' })
    await click('New Journey')
    const name = '涼月 ✦'
    await page.locator('#name').fill(name)
    await click(cast[avatar].join(', '))
    await click('Choose gifts')
    await click(build)
    await click('Set out')
    await expect(page.locator('.context')).toContainText('paper boat', { timeout: 20000 })
    await shot('arrival')
    if (label === 'desktop') await page.keyboard.press('e')
    else await page.locator('.context').click()
    await next()
    await expect(page.locator('.talktext')).toContainText(name)
    await next(3)
    expect((await run()).avatar).toBe(avatar)
  }
  async function walk(name: string, wait?: string) {
    await click('Forest map')
    await page.locator('.nearbyScene').getByRole('button', { name, exact: true }).first().click()
    await click('Walk here')
    if (wait === 'dialog') await page.locator('.conversation').waitFor({ timeout: 17500 })
    else if (wait) await expect(page.locator('.place')).toHaveText(wait, { timeout: 17500 })
  }
  const event = async (id: string) =>
    expect.poll(async () => (await run()).events.includes(id), { timeout: 16000 }).toBe(true)
  const travel = async (name: string) => walk(name, name)
  const talk = async (name: string) => walk(name, 'dialog')
  const interact = async (name: string, id: string) => {
    await walk(name)
    await event(id)
  }
  const visit = async (name: string) => {
    await talk(name)
    await next()
  }
  const trust = async (name: string, action: string) => {
    await talk(name)
    await click(action)
    await next()
  }
  const fork = async (follow = true) => {
    await travel('Whispering Grove')
    await shot('grove')
    await talk('Meet the spirit')
    await next()
    await click(follow ? 'Follow the spirit' : 'Explore alone')
    await next()
  }
  const follow = async (method: string, give: boolean) => {
    await travel('Lily Crossing')
    await shot('crossing')
    if (method === 'planks')
      for (let i = 0; i < 3; i++) {
        await walk('Pick up a board')
        await expect
          .poll(async () => (await run()).events.filter((e) => /^plank\d/.test(e)).length, {
            timeout: 13000,
          })
          .toBe(i + 1)
      }
    await talk('Inspect the crossing')
    const taps: Record<string, string[]> = {
      planks: ['Fit the three boards', 'Square', 'Forked', 'Round'],
      log: ['Roll a log', 'Push', 'Push'],
      turtles: ['Call the turtles', 'Low hum', 'Low hum', 'High whistle'],
      lilies: ['Leap across lilies', 'Left pad', 'Right pad', 'Left pad'],
      stones: ['Read the stones', 'Shell', 'Crescent', 'Star'],
    }
    for (const [i, step] of taps[method].entries()) {
      await click(step)
      if (i === 1) await shot('bridge-action')
      if (i === 1 && method === 'planks' && !paced) {
        await page.reload()
        await click('Continue')
        await page.locator('.place').waitFor()
        await talk('Inspect the crossing')
        await click('Fit the three boards')
        await expect(page.locator('.talktext')).toContainText('2 / 3')
      }
    }
    await next()
    await shot('repaired')
    await talk('Stranded mice')
    await next()
    await click(give ? 'Give them the boat' : 'Keep it as a keepsake')
    await next()
  }
  const orchard = async (read: boolean) => {
    await travel('Forgotten Orchard')
    await shot('orchard')
    await visit('Examine the apple')
    await visit('Unwind the kite')
    await talk('Ring the bell')
    await click('Five')
    await next()
    await talk('Sealed letter')
    if (read) {
      await click('Break the seal and read')
      await next(3)
    } else {
      await click('Leave it sealed')
      await next()
      await travel('Lantern Village')
      await shot('village')
      await talk('Speak to the lamplighter')
      await click('By the travellers’ bridge')
      await next()
      await travel('Forgotten Orchard')
    }
  }
  const meadow = async (empathy = false, explore = false) => {
    await travel('Glasswing Meadow')
    await talk('Lost glasswing')
    await next(empathy ? 3 : 2)
    if (explore) {
      await visit('Pink lily')
      await visit('Golden star')
    }
    await talk('Blue bell')
    await shot('meadow')
    await next()
  }
  const rapids = async () => {
    await travel('Silver Rapids')
    await shot('rapids')
    await talk('Meet the guardian')
  }
  const resolve = async (how: string) => {
    if (how === 'Negotiate') {
      await click(how)
      await click('Who watches with you?')
      await next()
      await click('I’ll remember that')
      await click('Go to the spring')
    } else if (how === 'Skip') {
      await click('Skip')
      await next()
      await shot('falls')
      await travel('The First Spring')
    } else if (how === 'Surrender') {
      await click('Surrender')
      await click('Take his paw')
    } else await click('Go to the spring')
    await expect(page.locator('.place')).toHaveText('The First Spring')
  }
  const fight = async (retry = false) => {
    await click(retry ? 'Retry' : 'Fight')
    await click('Play')
    await page.locator('.fightStatus').waitFor()
    await shot('fight')
    if (label === 'victory' && !retry) {
      await page.waitForTimeout(1440)
      await shot('ripple')
    }
  }
  async function finish(id: string, kind = false) {
    await shot('spring')
    await talk('Look into the water')
    if (!(await run()).events.includes('reflection')) {
      await next()
      await shot('reflection')
      await next(kind ? 6 : 5)
    }
    await shot('choices')
    const names = [
      'Let the river take me home',
      'Stay and guard the spring',
      'Set my friend free',
      'Invite my friend home',
      'Open a passage between worlds',
    ]
    const stored = await run()
    const available = eligible(derive(stored.events, stored.stats)).map((e) => e.action)
    expect(await page.locator('.responses button').allTextContents()).toEqual([
      ...available,
      'Stay a little longer',
    ])
    await click(names[Number(id) - 1])
    await event('end' + id)
    await shot('ride')
    if (!paced) await click('Skip closing scene')
    else if (!label.includes('travellers')) {
      await page.waitForTimeout(4900)
      await shot('second')
      await page.waitForTimeout(4500)
      await shot('third')
    }
    await expect(page.locator('.report')).toBeVisible({ timeout: 26500 })
    const j = await run()
    console.log(
      label,
      'ending',
      id,
      'elapsed',
      j.elapsed,
      'ms',
      j.events.length,
      'events',
      j.combat || '',
    )
    await shot('result')
    await click('Story map & replay')
    await shot('story-map')
    expect(errors).toEqual([])
  }
  return {
    run,
    button,
    click,
    shot,
    next,
    start,
    event,
    walk,
    travel,
    talk,
    interact,
    visit,
    trust,
    fork,
    follow,
    orchard,
    meadow,
    rapids,
    resolve,
    fight,
    finish,
  }
}
test('desktop sunset promise and reload', async ({ page }) => {
  const a = controls(page, 'desktop')
  await a.start(0, 'Balanced')
  await page.keyboard.down('ArrowLeft')
  await page.waitForTimeout(680)
  await page.keyboard.up('ArrowLeft')
  await page.waitForTimeout(200)
  const j = await a.run()
  expect(j.pos[0]).toBeLessThan(904)
  await page.reload()
  await a.click('Continue')
  await expect(page.locator('.place')).toBeVisible()
  expect((await a.run()).pos).toEqual(j.pos)
  await a.fork()
  await a.follow('planks', true)
  await a.meadow()
  await a.rapids()
  await a.resolve('Skip')
  await a.finish('01')
})
test('a direct return stays private with no extra ending', async ({ page }) => {
  const a = controls(page, 'direct')
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/api/')) writes.push(r.url())
  })
  await a.start(3, 'Strong')
  await a.fork()
  await a.follow('log', false)
  await a.meadow()
  await a.rapids()
  await a.resolve('Surrender')
  await a.finish('01')
  await a.click('Close')
  await a.click('Finish privately')
  await expect(a.button('My last journey')).toBeVisible()
  expect(writes).toEqual([])
})
test('orchard on a portrait phone', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL: process.env.GAME_URL || 'http://localhost:8787',
  })
  const a = controls(page, 'portrait')
  await a.start(1, 'Clever')
  await a.fork(false)
  await a.orchard(true)
  await a.meadow(true)
  await a.rapids()
  await a.resolve('Surrender')
  await a.finish('03')
  await page.close()
})
test('summer on a landscape phone', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    baseURL: process.env.GAME_URL || 'http://localhost:8787',
  })
  const a = controls(page, 'landscape')
  await a.start(2, 'Kind')
  await a.visit('A crayon summer')
  await a.trust('Wait under the leaves', 'Wait for it')
  await a.fork()
  await a.visit('Listen to the willow')
  await a.visit('The broken crown')
  await a.follow('turtles', true)
  await a.meadow(true, true)
  await a.rapids()
  await a.resolve('Negotiate')
  await a.finish('05')
  await page.close()
})
test('a new guardian loses, retries, and wins', async ({ page }) => {
  const a = controls(page, 'victory')
  await a.start(3, 'Strong')
  await a.fork()
  await a.follow('log', true)
  await a.meadow()
  await a.rapids()
  await a.fight()
  await expect(a.button('Retry')).toBeVisible({ timeout: 25000 })
  await a.fight(true)
  // Play from the same visible cues as the player. A stationary barrage
  // cannot defend against the marked geysers.
  await playDuel(page)
  await a.resolve('Victory')
  await a.finish('02')
})
test('two travellers collect every bloom and replay at the fork', async ({ page }) => {
  const a = controls(page, 'travellers')
  await a.start(4, 'Swift')
  await a.visit('A crayon summer')
  await a.visit('A pocketful of moons')
  await a.visit('Pick blueberries')
  await a.trust('Wait under the leaves', 'Wait for it')
  const lights = async () => {
    const n = (await a.run()).events.filter((e) => e.startsWith('light')).length
    for (let i = 1; i <= 2; i++) {
      await a.walk('Gather light')
      await expect
        .poll(async () => (await a.run()).events.filter((e) => e.startsWith('light')).length, {
          timeout: 15000,
        })
        .toBe(n + i)
    }
  }
  await lights()
  await a.fork()
  await a.visit('The broken crown')
  await a.visit('Listen to the willow')
  await a.trust('Share a blueberry', 'Share one berry')
  await a.trust('Talk with Pip', 'Pay three blueberries')
  await lights()
  await a.travel('Mushroom Hollow')
  await a.shot('hollow')
  await a.trust('Help the snail', 'Lay a leaf across')
  await a.trust('Listen to the caps', 'Tap the smallest')
  await a.travel('Whispering Grove')
  await a.follow('lilies', false)
  await a.meadow(false, true)
  await a.visit('A bright red thread')
  await a.trust('Free a finch', 'Loosen each knot')
  await a.trust('Offer a shoulder', 'Offer my shoulder')
  await a.trust('Answer the lights', 'Two quick, one long')
  await lights()
  await a.travel('Silver Rapids')
  await a.visit('The last of the rain')
  await a.trust('Shelter from spray', 'Make a roof with my hands')
  await lights()
  await a.talk('Meet the guardian')
  await a.resolve('Negotiate')
  await lights()
  await a.finish('04', true)
  await a.click('Close')
  await expect(page.locator('.scoreLine')).toContainText('1,000')
  if (paced) return
  await a.click('Story map & replay')
  await a.click('Replay')
  await a.click('Beneath the willow')
  const replay = await a.run()
  expect(replay.replay).toBe(true)
  expect(replay.events).not.toContain('keep')
  expect(replay.events).not.toContain('home')
  expect(replay.events).toContain('wait')
  await a.talk('Meet the spirit')
  await a.next()
  await a.click('Explore alone')
  await a.next()
  await a.orchard(false)
  await a.meadow()
  await a.rapids()
  await a.fight()
  await a.resolve('Surrender')
  await a.finish('01')
  expect((await a.run()).events).not.toContain('victory')
})
test('stones and a mid-round skip on touch', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 393, height: 852 },
    hasTouch: true,
    isMobile: true,
    baseURL: process.env.GAME_URL || 'http://localhost:8787',
  })
  const a = controls(page, 'stones')
  await a.start(5, 'Clever')
  await a.fork()
  await a.follow('stones', false)
  await a.meadow(true)
  await a.rapids()
  await a.fight()
  await a.button('Dash').tap()
  await a.button('Deflect').tap()
  await a.resolve('Skip')
  await a.finish('01')
  expect((await a.run()).combat).toBeUndefined()
  await page.close()
})
