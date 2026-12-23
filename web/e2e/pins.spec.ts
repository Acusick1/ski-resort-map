import { expect, test, type Page } from '@playwright/test'
import { ACTIVE, LABEL_SOURCE, PINS } from '../src/lib/layers'
import { card, DATA, heading, hoverLngLat, jumpTo, pagePoint, row, stubTiles, waitForMapIdle } from './helpers'

type Features = { features: { properties: Record<string, unknown> }[] }

const SMALL: [number, number] = [10.1, 47]
const TINY: [number, number] = [13, 47]

// A large area with a small one beside it, whose pins overlap until the map is zoomed in, and a tiny
// one on its own.
const load = async (page: Page) => {
  await stubTiles(page)
  await page.route(DATA, async (route) => {
    const response = await route.fetch()
    const data = (await response.json()) as Features
    const template = data.features[0]!
    const area = (id: string, name: string, piste_km: number, vertical_m: number, coordinates: [number, number]) => ({
      ...template,
      geometry: { type: 'Point', coordinates },
      properties: { ...template.properties, id, name, piste_km, vertical_m },
    })
    await route.fulfill({
      json: {
        ...data,
        features: [
          area('small', 'Small Valley', 40, 500, SMALL),
          area('big', 'Big Valley', 500, 300, [10, 47]),
          area('tiny', 'Tiny Hill', 10, 900, TINY),
        ],
      },
    })
  })
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [11.5, 47], 5)
}

const ids = (page: Page, layer: string) =>
  page.evaluate(
    (l) =>
      [...new Set(window.__map.queryRenderedFeatures(undefined, { layers: [l] }).map((f) => String(f.properties['id'])))].sort(),
    layer,
  )

test('a pin that overlaps a larger one is hidden until zooming in, but stays in the list', async ({ page }) => {
  await load(page)
  await expect.poll(() => ids(page, PINS)).toEqual(['big', 'tiny'])
  await expect(heading(page)).toHaveText('3 in map view of 3 matching')
  await expect(row(page, /^Small Valley/)).toHaveCount(1)

  await jumpTo(page, [10.05, 47], 9)
  await expect.poll(() => ids(page, PINS)).toEqual(['big', 'small'])
})

test('hovering a hidden area’s row shows its pin', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Needs a pointer that hovers.')
  await load(page)
  await row(page, /^Small Valley/).hover()
  await expect.poll(() => ids(page, ACTIVE)).toEqual(['small'])
  await page.mouse.move(1, 1)
  await expect.poll(() => ids(page, ACTIVE)).toEqual([])
})

test('opening a hidden area from the list shows its pin', async ({ page }) => {
  await load(page)
  await row(page, /^Small Valley/).click()
  await expect(card(page)).toBeVisible()
  await expect.poll(() => ids(page, ACTIVE)).toEqual(['small'])
  await jumpTo(page, [11.5, 47], 5)
  await expect.poll(() => ids(page, ACTIVE)).toEqual(['small'])
  await expect.poll(() => ids(page, PINS)).toEqual(['big', 'small', 'tiny'])
})

test('clicking just beside a small pin opens it, but further away does not', async ({ page, isMobile }) => {
  await load(page)
  const { x, y } = await pagePoint(page, TINY)
  const press = (dx: number) => (isMobile ? page.touchscreen.tap(x + dx, y) : page.mouse.click(x + dx, y))
  await press(30)
  // Longer than a double tap, which would zoom.
  await page.waitForTimeout(700)
  await expect(card(page)).toHaveCount(0)
  await press(isMobile ? 12 : 6)
  await expect(card(page)).toBeVisible()
  await expect.poll(() => ids(page, ACTIVE)).toEqual(['tiny'])
})

test('a small pin shows its tooltip from just beside it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Needs a pointer that hovers.')
  await load(page)
  await hoverLngLat(page, [TINY[0] + 0.12, TINY[1]])
  await expect(page.getByRole('tooltip')).toContainText('Tiny Hill')
})

test('names go to the largest areas, whatever the list is sorted by', async ({ page }) => {
  await load(page)
  // The stubbed fonts hold back the drawn text, so this reads what the map was given to draw.
  const named = () =>
    page.evaluate((id) => {
      const { sources } = window.__map.getStyle()
      const { data } = sources[id] as unknown as { data: Features }
      return data.features.flatMap((f) => (f.properties['text'] ? [f.properties['text'] as string] : []))
    }, LABEL_SOURCE)
  await expect.poll(named).toEqual(['Big Valley', 'Tiny Hill'])
  await page.getByRole('combobox', { name: 'Sort' }).selectOption('vertical')
  await expect(page.locator('[data-area-id]').first()).toHaveAttribute('data-area-id', 'tiny')
  expect(await named()).toEqual(['Big Valley', 'Tiny Hill'])
})

test('the rim of a large pin opens it on a tilted map and on a repeated copy of the world', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The same code picks the pin on a phone, with more reach.')
  await load(page)
  const clickRim = async (lng: number) => {
    // Wide of the pin's middle by nearly its radius, which is 23 px at zoom 9.
    const at = await pagePoint(page, [lng, 47])
    await page.mouse.click(at.x + 22, at.y)
    await expect(card(page)).toBeVisible()
    await expect.poll(() => ids(page, ACTIVE)).toEqual(['big'])
  }
  // Near the bottom of a tilted map, where perspective would draw it larger.
  await page.evaluate(() => {
    window.__map.jumpTo({ center: [10, 47], zoom: 9, pitch: 60 })
    window.__map.panBy([0, -200], { duration: 0 })
  })
  await page.waitForFunction(() => window.__map.loaded())
  const drawn = await page.evaluate((layer) => {
    const m = window.__map
    const { x, y } = m.project([10, 47])
    let r = 0
    while (m.queryRenderedFeatures([x - r, y], { layers: [layer] }).some((f) => f.properties['id'] === 'big')) r++
    return r
  }, PINS)
  // Its radius and outline: √500 × 1.033 + 1.25.
  expect(drawn).toBeGreaterThan(22)
  expect(drawn).toBeLessThan(27)
  await clickRim(10)

  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await page.evaluate(() => window.__map.jumpTo({ center: [180, 47], zoom: 0.5, pitch: 0 }))
  await page.waitForFunction(() => window.__map.loaded())
  for (const lng of [10, 370]) {
    const at = await pagePoint(page, [lng, 47])
    expect(at.x).toBeGreaterThan(420)
    expect(at.x).toBeLessThan(1260)
    await page.mouse.move(at.x, at.y)
    const tooltip = await page.getByRole('tooltip').boundingBox()
    expect(Math.abs(tooltip!.x + tooltip!.width / 2 - at.x)).toBeLessThan(150)
    await page.mouse.click(at.x, at.y)
    await expect(card(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(card(page)).toHaveCount(0)
  }
})

test('the panel changing shape while the map moves lets the map come to rest', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Resizes from the phone layout to the desktop one.')
  await page.setViewportSize({ width: 500, height: 800 })
  await load(page)
  await page.evaluate(() => window.__map.easeTo({ center: [12, 47], duration: 60_000 }))
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect.poll(() => page.evaluate(() => window.__map.getPadding().left)).toBeGreaterThan(300)
  await page.waitForFunction(() => !window.__map.isMoving(), undefined, { timeout: 5000 })
})
