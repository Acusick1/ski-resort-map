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
  await expect(card).toContainText('Snow reliability (estimate)')
  await expect(card).toContainText('5 / 5')
  await expect(card).toContainText('Glacier terrain')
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
  await expect(card).not.toContainText('Snow reliability')
  await expect(card).not.toContainText('Glacier terrain')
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
  await expect(attribution).toContainText('glacier outlines')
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

const openFilters = async (page: Page) => {
  if (!(await page.locator('#filter-body').isVisible())) {
    await page.getByRole('button', { name: /^Filters/ }).click()
  }
}

const matchCount = (page: Page) => page.getByTestId('match-count')

test('filters change the count and the URL, and reset restores', async ({ page }) => {
  await page.goto('/')
  await expect(matchCount(page)).toHaveText('4 of 4 areas')
  await openFilters(page)

  await page.getByLabel('Expert').check()
  await expect(matchCount(page)).toHaveText('2 of 4 areas')
  await expect.poll(() => new URL(page.url()).searchParams.getAll('good_for')).toEqual(['expert'])

  await page.getByLabel('Austria').check()
  await expect(matchCount(page)).toHaveText('1 of 4 areas')
  await expect.poll(() => new URL(page.url()).searchParams.getAll('country')).toEqual(['AT'])

  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(matchCount(page)).toHaveText('4 of 4 areas')
  await expect.poll(() => new URL(page.url()).search).toBe('')
})

const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true })

test('range slider narrows the count, the URL and the selection text', async ({ page }) => {
  await page.goto('/')
  await openFilters(page)
  const min = slider(page, 'Minimum Summit elevation')
  const max = slider(page, 'Maximum Summit elevation')
  const selection = page.getByRole('group', { name: /^Summit elevation/ }).locator('.selection')
  await expect(selection).toHaveText('Any')

  await min.focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(selection).toHaveText('≥ 3,000 m')
  await expect(matchCount(page)).toHaveText('1 of 4 areas')
  await expect.poll(() => new URL(page.url()).searchParams.get('summit_min')).toBe('3000')
  expect(new URL(page.url()).searchParams.has('summit_max')).toBe(false)

  await max.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(selection).toHaveText('3,000 – 3,800 m')
  await expect(matchCount(page)).toHaveText('0 of 4 areas')
  await expect.poll(() => new URL(page.url()).searchParams.get('summit_max')).toBe('3800')

  await min.focus()
  await page.keyboard.press('Home')
  await max.focus()
  await page.keyboard.press('End')
  await expect(selection).toHaveText('Any')
  await expect(matchCount(page)).toHaveText('4 of 4 areas')
  await expect.poll(() => new URL(page.url()).search).toBe('')
})

test('range sliders clamp out-of-extent URL values for display only, and Reset restores them', async ({ page }) => {
  await page.goto('/?summit_min=100&base_max=100')
  await openFilters(page)
  const summitMin = slider(page, 'Minimum Summit elevation')
  const summitMax = slider(page, 'Maximum Summit elevation')
  await expect(summitMin).toHaveAttribute('aria-valuenow', '2600')
  await expect(slider(page, 'Maximum Base elevation')).toHaveAttribute('aria-valuenow', '1000')
  const selection = page.getByRole('group', { name: /^Summit elevation/ }).locator('.selection')
  await expect(selection).toHaveText('≥ 100 m')

  await summitMax.focus()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => new URL(page.url()).searchParams.get('summit_max')).toBe('3800')
  expect(new URL(page.url()).searchParams.get('summit_min')).toBe('100')

  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(summitMax).toHaveAttribute('aria-valuenow', '3900')
  await expect(selection).toHaveText('Any')
  await expect.poll(() => new URL(page.url()).search).toBe('')
})

test('glacier and snow filters narrow the count and the URL', async ({ page }) => {
  await page.goto('/')
  await openFilters(page)
  await page.getByLabel('Glacier terrain').check()
  await expect(matchCount(page)).toHaveText('1 of 4 areas')
  await expect.poll(() => new URL(page.url()).searchParams.get('glacier')).toBe('1')

  await page.getByLabel('Glacier terrain').uncheck()
  await slider(page, 'Minimum Snow reliability (1–5, estimate)').focus()
  await page.keyboard.press('End')
  await expect(matchCount(page)).toHaveText('2 of 4 areas')
  await expect.poll(() => new URL(page.url()).searchParams.get('snow_min')).toBe('5')
})

test('filters are restored from the URL', async ({ page }) => {
  await page.goto('/?good_for=expert&country=AT')
  await openFilters(page)
  await expect(page.getByLabel('Expert')).toBeChecked()
  await expect(page.getByLabel('Austria')).toBeChecked()
  await expect(page.getByLabel('Beginner')).not.toBeChecked()
  await expect(matchCount(page)).toHaveText('1 of 4 areas')
})

test('invalid URL params are ignored', async ({ page }) => {
  await page.goto('/?summit_min=abc&bogus=1&country=ZZ#map=x')
  await waitForMapIdle(page)
  await expect(matchCount(page)).toHaveText('4 of 4 areas')
})

test('map position is kept in the hash alongside the filter query', async ({ page }) => {
  await page.goto('/?good_for=expert#map=6/46/8')
  await waitForMapIdle(page)
  expect(await page.evaluate(() => window.__map.getZoom())).toBeCloseTo(6, 0)
  await page.evaluate(() => window.__map.jumpTo({ center: [10, 47], zoom: 7 }))
  await expect.poll(() => new URL(page.url()).hash).toMatch(/^#map=7\//)
  expect(new URL(page.url()).search).toBe('?good_for=expert')
})

test('search finds a village by unaccented name, selects its area and flies there', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await page.getByRole('searchbox', { name: 'Search areas and villages' }).fill('argentiere')
  const result = page.getByRole('button', { name: /Argentière.*Chamonix Valley/ })
  await expect(result).toBeVisible()
  await result.click()

  const card = page.getByRole('complementary', { name: 'Area details' })
  await expect(card.getByRole('heading', { name: 'Chamonix Valley' })).toBeVisible()
  await expect(card).toContainText('Argentière')
  await expect(card).toContainText('Les Houches')
  await expect(result).toBeHidden()
  await expect
    .poll(async () => {
      const c = await page.evaluate(() => window.__map.getCenter())
      return Math.max(Math.abs(c.lng - 6.87), Math.abs(c.lat - 45.92))
    })
    .toBeLessThan(0.05)
})

test('difficulty breakdown and good-for show on the card', async ({ page }) => {
  const card = await openArea(page, [6.87, 45.92])
  await expect(card.getByRole('img', { name: 'Difficulty breakdown' })).toBeVisible()
  await expect(card).toContainText('Red 45 km')
  await expect(card).toContainText('Freeride / ski routes')
  await expect(card).toContainText('Expert')
})
