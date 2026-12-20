import { expect, test, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { CLUSTERS, PINS, SOURCE } from '../src/lib/layers'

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
  page.waitForFunction((source) => {
    const map = window.__map
    return map?.getSource(source) !== undefined && map.loaded()
  }, SOURCE)

const rendered = (page: Page, layers: string[]) =>
  page.evaluate((ids) => window.__map.queryRenderedFeatures(undefined, { layers: ids }).length, layers)

const clickLngLat = async (page: Page, lngLat: [number, number]) => {
  const point = await page.evaluate((c) => window.__map.project(c), lngLat)
  const box = await page.locator('.map').boundingBox()
  if (!box) throw new Error('map not visible')
  await page.mouse.click(box.x + point.x, box.y + point.y)
}

const openArea = async (page: Page, lngLat: [number, number]) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await page.evaluate((c) => window.__map.jumpTo({ center: c, zoom: 9 }), lngLat)
  await page.waitForFunction(() => window.__map.loaded())
  await expect.poll(() => rendered(page, [PINS])).toBeGreaterThan(0)
  await clickLngLat(page, lngLat)
  return page.getByRole('complementary', { name: 'Area details' })
}

test('loads the page and renders pins or clusters', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/ski areas/i)
  await waitForMapIdle(page)
  await expect.poll(() => rendered(page, [CLUSTERS, PINS])).toBeGreaterThan(0)
})

test('clicking a pin opens the card, close hides it', async ({ page }) => {
  const card = await openArea(page, [6.87, 45.92])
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

test('unnamed area and unknown elevations show fallbacks', async ({ page }) => {
  const card = await openArea(page, [0.9, 42.7])
  await expect(card.getByRole('heading', { name: 'Unnamed ski area' })).toBeVisible()
  await expect(card).toContainText('Unknown')
})

test('clicking a cluster expands it', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await expect.poll(() => rendered(page, [CLUSTERS])).toBeGreaterThan(0)
  const zoomBefore = await page.evaluate(() => window.__map.getZoom())
  const center = await page.evaluate(
    (layer) => {
      const [cluster] = window.__map.queryRenderedFeatures(undefined, { layers: [layer] })
      if (cluster?.geometry.type !== 'Point') throw new Error('no cluster rendered')
      return cluster.geometry.coordinates as [number, number]
    },
    CLUSTERS,
  )

  await clickLngLat(page, center)

  await expect.poll(() => page.evaluate(() => window.__map.getZoom())).toBeGreaterThan(zoomBefore)
  await expect.poll(() => rendered(page, [PINS])).toBeGreaterThanOrEqual(2)
  await expect.poll(() => rendered(page, [CLUSTERS])).toBe(0)
})

test('attribution credits OpenSkiMap and OpenStreetMap (ODbL)', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  const attribution = page.locator('.maplibregl-ctrl-attrib')
  await expect(attribution).toContainText('OpenSkiMap')
  await expect(attribution).toContainText('OpenStreetMap contributors')
  await expect(attribution).toContainText('ODbL')
  await expect(attribution.getByRole('link', { name: 'OpenStreetMap contributors' })).toHaveAttribute(
    'href',
    'https://www.openstreetmap.org/copyright',
  )
})

test('download link points at the data file', async ({ page }) => {
  await page.goto('/')
  const link = page.getByRole('link', { name: /Download data/ })
  await expect(link).toHaveAttribute('href', './data/linked-areas.geojson')
  await expect(link).toHaveAttribute('download', /.+/)
})
