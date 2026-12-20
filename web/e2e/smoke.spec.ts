import { expect, test, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'

declare global {
  interface Window {
    __map: MapLibreMap
  }
}

const STUB_STYLE = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#dde6ee' } }],
}

test.beforeEach(async ({ page }) => {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === 'http://localhost:4173') return route.continue()
    if (url.origin === 'https://tiles.openfreemap.org') {
      if (url.pathname.startsWith('/styles/')) return route.fulfill({ json: STUB_STYLE })
      return route.fulfill({ status: 200, body: '' })
    }
    return route.abort()
  })
})

const waitForMapIdle = (page: Page) =>
  page.waitForFunction(() => {
    const map = window.__map
    return map?.getSource("areas") !== undefined && map.loaded()
  })

const renderedCount = (page: Page) =>
  page.evaluate(
    () => window.__map.queryRenderedFeatures(undefined, { layers: ['area-clusters', 'area-pins'] }).length,
  )

test('loads the page and renders pins or clusters', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/ski areas/i)
  await waitForMapIdle(page)
  await expect.poll(() => renderedCount(page)).toBeGreaterThan(0)
})

test('clicking a pin opens the card, close hides it', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)

  await page.evaluate(() => window.__map.jumpTo({ center: [6.87, 45.92], zoom: 9 }))
  await page.waitForFunction(() => window.__map.loaded())
  await expect
    .poll(() =>
      page.evaluate(() => window.__map.queryRenderedFeatures(undefined, { layers: ['area-pins'] }).length),
    )
    .toBeGreaterThan(0)

  const point = await page.evaluate(() => window.__map.project([6.87, 45.92]))
  const box = await page.locator('.map').boundingBox()
  if (!box) throw new Error('map not visible')
  await page.mouse.click(box.x + point.x, box.y + point.y)

  const card = page.getByRole('complementary', { name: 'Area details' })
  await expect(card.getByRole('heading', { name: 'Chamonix Valley' })).toBeVisible()
  await expect(card).toContainText('France, Switzerland')
  await expect(card).toContainText('3,842 m')
  await expect(card).toContainText('112.3 km')
  await expect(card.getByRole('link', { name: /OpenSkiMap/ })).toHaveAttribute(
    'href',
    'https://openskimap.org/?obj=chamonix',
  )

  await card.getByRole('button', { name: 'Close' }).click()
  await expect(card).toBeHidden()
})

test('download link points at the data file', async ({ page }) => {
  await page.goto('/')
  const link = page.getByRole('link', { name: /Download data/ })
  await expect(link).toHaveAttribute('href', './data/linked-areas.geojson')
  await expect(link).toHaveAttribute('download', /.+/)
})
