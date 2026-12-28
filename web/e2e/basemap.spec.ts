import { expect, test, type Page } from '@playwright/test'
import { ACTIVE_MARKERS } from '../src/lib/layers'
import {
  activeIds,
  brightnessAt,
  card,
  CHAMONIX,
  chamonixBounds,
  drawnIds,
  expectBesidePanel,
  filledIds,
  heading,
  markedIds,
  row,
  skiPanel,
  STUB_STYLE,
  stubTiles,
  namedIds,
  view,
} from './helpers'

const HANGING_TILES_STYLE = {
  ...STUB_STYLE,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { tiles: { type: 'raster', tiles: ['https://tiles.openfreemap.org/{z}/{x}/{y}.png'], tileSize: 256 } },
  layers: [STUB_STYLE.layers[0], { id: 'tiles', type: 'raster', source: 'tiles' }],
}

// Basemap requests that never finish: the tiles and the label fonts, or the style and so everything.
const hangBasemap = async (page: Page, hanging: 'tiles' | 'style') => {
  await stubTiles(page)
  await page.route('https://tiles.openfreemap.org/**', async (route) => {
    const isStyle = new URL(route.request().url()).pathname.startsWith('/styles/')
    if (isStyle && hanging === 'tiles') await route.fulfill({ json: HANGING_TILES_STYLE })
  })
}

const stopped = (page: Page) => page.waitForFunction(() => !window.__map.isMoving())

const ALL_FOUR = '/?tab=custom#map=4/45/5.6'

test('the list, count and areas appear while the tiles and label fonts hang', async ({ page }) => {
  await hangBasemap(page, 'tiles')
  await page.goto(ALL_FOUR)
  await expect(heading(page)).toHaveText('4 in map view of 4 matching')
  await expect.poll(() => markedIds(page)).toContain('chamonix')
  await expect.poll(() => brightnessAt(page, CHAMONIX)).toBeGreaterThan(0.9)
  expect(await namedIds(page)).toEqual([])
  await row(page, /^Arlberg East/).hover()
  await expect.poll(() => drawnIds(page, ACTIVE_MARKERS)).toEqual(['arlberg-east'])
  await page.evaluate(() => window.__map.jumpTo({ center: [10.25, 47.1], zoom: 9 }))
  await expect.poll(() => filledIds(page)).toEqual(['arlberg-east', 'arlberg-west'])
  expect(await page.evaluate(() => window.__map.loaded())).toBe(false)
})

test('the list and count appear and follow the map while the style hangs', async ({ page, isMobile }) => {
  await hangBasemap(page, 'style')
  await page.goto(ALL_FOUR)
  await expect(heading(page)).toHaveText('4 in map view of 4 matching')
  expect(await page.evaluate(() => window.__map.isStyleLoaded())).toBeFalsy()

  await page.evaluate(() => window.__map.easeTo({ center: [10.25, 47.1], zoom: 9, duration: 300 }))
  await expect(heading(page)).toHaveText('2 in map view of 4 matching')
  await stopped(page)

  if (isMobile) return
  const before = await view(page)
  await page.mouse.move(700, 400)
  await page.mouse.down()
  await page.mouse.move(1200, 400, { steps: 5 })
  await page.mouse.up()
  await stopped(page)
  expect((await view(page)).lng).toBeLessThan(before.lng)
  await page.mouse.move(800, 300)
  await page.mouse.wheel(0, -300)
  await expect(heading(page)).not.toHaveText('2 in map view of 4 matching')
})

test('the first view leaves out what the panel covers, without easing there', async ({ page, isMobile }) => {
  await hangBasemap(page, 'style')
  // Every padding the map moves with.
  await page.addInitScript(() => {
    const paddings: string[] = []
    Object.assign(window, { paddings })
    let map: Window['__map']
    Object.defineProperty(window, '__map', {
      get: () => map,
      set: (m: Window['__map']) => {
        map = m
        map.on('move', () => paddings.push(JSON.stringify(map.getPadding())))
      },
    })
  })
  await page.goto(ALL_FOUR)
  await expect(heading(page)).toHaveText('4 in map view of 4 matching')
  const panel = (await skiPanel(page).boundingBox())!
  const padding = await page.evaluate(() => window.__map.getPadding())
  if (isMobile) expect(padding.bottom).toBe(Math.round(panel.height))
  else expect(padding.left).toBe(panel.x + panel.width)
  const paddings = await page.evaluate(() => (window as unknown as { paddings: string[] }).paddings)
  expect([...new Set(paddings)]).toEqual([JSON.stringify(padding)])
})

for (const hanging of ['tiles', 'style'] as const) {
  test(`a deep link opens framed on its outline with a hanging basemap (${hanging})`, async ({ page }) => {
    await hangBasemap(page, hanging)
    await page.goto('/?area=chamonix#map=5/47/10')
    await expect(card(page)).toBeVisible()
    await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(8)
    await stopped(page)
    await expectBesidePanel(page, await chamonixBounds(page))
    await expect(row(page, /^Chamonix Valley/)).toHaveCount(1)
    if (hanging === 'style') return
    await expect.poll(() => activeIds(page)).toEqual(['chamonix'])
  })
}

test('the page is dark before the basemap arrives', async ({ page }) => {
  await hangBasemap(page, 'style')
  await page.goto(ALL_FOUR)
  await expect(heading(page)).toHaveText('4 in map view of 4 matching')
  expect(await brightnessAt(page, CHAMONIX)).toBeLessThan(0.4)
})

test('names and an area opened before the style arrives show once it does', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await stubTiles(page)
  await page.route('https://tiles.openfreemap.org/styles/**', async (route) => {
    await held
    await route.fallback()
  })
  await page.goto(ALL_FOUR)
  await row(page, /^Chamonix Valley/).click()
  await expect(card(page)).toBeVisible()
  release()
  await expect.poll(() => activeIds(page)).toEqual(['chamonix'])
  await page.keyboard.press('Escape')
  await expect.poll(() => namedIds(page)).toContain('chamonix')
})
