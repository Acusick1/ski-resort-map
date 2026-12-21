import { expect, test, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { ACTIVE, CONTEXT, DOTS, PINS, SOURCE } from '../src/lib/layers'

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

test('loads the page and renders pins, with no cluster layers', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/ski areas/i)
  await waitForMapIdle(page)
  await expect.poll(() => rendered(page, [PINS])).toBeGreaterThan(0)
  const layerIds = await page.evaluate(() => window.__map.getStyle().layers.map((l) => l.id))
  expect(layerIds.filter((id) => id.includes('cluster'))).toEqual([])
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

const heading = (page: Page) => page.getByTestId('match-count')
const rows = (page: Page) => page.getByRole('region', { name: /in map view/ }).getByRole('listitem')
const row = (page: Page, name: RegExp) => page.getByRole('button', { name })

const jumpTo = async (page: Page, center: [number, number], zoom: number) => {
  await page.evaluate(([c, z]) => window.__map.jumpTo({ center: c as [number, number], zoom: z as number }), [
    center,
    zoom,
  ] as const)
  await page.waitForFunction(() => window.__map.loaded())
}

test('the list shows the fixture areas in view, sorted by piste km', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await expect(heading(page)).toHaveText('4 in map view of 4 matching')
  await expect(rows(page)).toHaveText([
    /^Arlberg West\s*Austria\s*160.5 km\s*1,507 m vertical/,
    /^Chamonix Valley\s*France, Switzerland\s*112.3 km\s*2,807 m vertical/,
    /^Arlberg East/,
    /^Unnamed ski area\s*Spain\s*12 km\s*Vertical unknown/,
  ])
})

test('the list follows pan and zoom, and leaves out areas under the panel', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await expect(heading(page)).toHaveText('2 in map view of 4 matching')
  await expect(rows(page)).toHaveText([/^Arlberg West/, /^Arlberg East/])

  await jumpTo(page, [6.87, 45.92], 9)
  await expect(heading(page)).toHaveText('1 in map view of 4 matching')

  // Pan so Chamonix sits behind the panel: it is still drawn, but not in the list.
  const panel = await page.getByRole('region', { name: 'Ski areas' }).boundingBox()
  if (!panel) throw new Error('panel not visible')
  await page.evaluate(
    ([px, py]) => {
      const map = window.__map
      const at = map.project([6.87, 45.92])
      const box = map.getContainer().getBoundingClientRect()
      map.panBy([at.x - (px - box.x), at.y - (py - box.y)], { animate: false })
    },
    [panel.x + panel.width / 2, panel.y + panel.height / 2],
  )
  await expect(heading(page)).toHaveText('0 in map view of 4 matching')
  await expect(page.getByText('No matching areas in this part of the map.')).toBeVisible()
})

test('the sort control reorders the list and lives in the URL', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await page.getByLabel('Sort').selectOption('vertical')
  await expect(rows(page).first()).toHaveText(/^Chamonix Valley/)
  await expect.poll(() => new URL(page.url()).searchParams.get('sort')).toBe('vertical')

  await page.getByLabel('Sort').selectOption('snow')
  await expect(rows(page).first()).toContainText('Snow 5/5')

  await page.getByLabel('Sort').selectOption('name')
  await expect(rows(page)).toHaveText([/^Arlberg East/, /^Arlberg West/, /^Chamonix/, /^Unnamed/])

  await page.reload()
  await expect(page.getByLabel('Sort')).toHaveValue('name')
})

const activeIds = (page: Page) =>
  page.evaluate(
    (layer) => window.__map.queryRenderedFeatures(undefined, { layers: [layer] }).map((f) => f.properties['id']),
    ACTIVE,
  )

const hoverLngLat = async (page: Page, lngLat: [number, number]) => {
  const point = await page.evaluate((c) => window.__map.project(c), lngLat)
  const box = await page.locator('.map').boundingBox()
  if (!box) throw new Error('map not visible')
  await page.mouse.move(box.x + point.x, box.y + point.y)
}

test('hovering a row highlights its pin, and hovering a pin highlights its row', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await row(page, /^Arlberg East/).hover()
  await expect.poll(() => activeIds(page)).toEqual(['arlberg-east'])

  await page.mouse.move(1, 1)
  await expect.poll(() => activeIds(page)).toEqual([])
  await hoverLngLat(page, [10.2, 47.13])
  await expect(row(page, /^Arlberg West/)).toHaveClass(/hover/)
})

test('non-matching areas stay as grey dots that ignore hover and click', async ({ page }) => {
  await page.goto('/?good_for=expert')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await expect(heading(page)).toHaveText('1 in map view of 2 matching')
  await expect.poll(() => rendered(page, [CONTEXT])).toBe(1)
  await expect.poll(() => rendered(page, [PINS, DOTS])).toBe(1)

  await hoverLngLat(page, [10.3, 47.1])
  await page.mouse.down()
  await page.mouse.up()
  await expect.poll(() => activeIds(page)).toEqual([])
  await expect(page.getByRole('complementary', { name: 'Area details' })).toBeHidden()
})

test('a selected area that stops matching drops back to a grey dot', async ({ page }, testInfo) => {
  // On narrow screens the card covers the stopgap panel; #24 owns that layout and re-enables this.
  test.skip(testInfo.project.name === 'phone', 'Card covers the panel until the mobile layout (#24)')
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await row(page, /^Arlberg East/).click()
  await expect.poll(() => activeIds(page)).toEqual(['arlberg-east'])

  await page.getByRole('button', { name: /^All filters/ }).click()
  await page.getByLabel('Expert').check()
  await expect.poll(() => activeIds(page)).toEqual([])
  await expect.poll(() => rendered(page, [CONTEXT])).toBe(1)
  await expect.poll(() => rendered(page, [PINS, DOTS])).toBe(1)
})

test('rows select an area by mouse or keyboard', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  const card = page.getByRole('complementary', { name: 'Area details' })

  await row(page, /^Arlberg East/).click()
  await expect(card.getByRole('heading', { name: 'Arlberg East' })).toBeVisible()
  await expect.poll(() => activeIds(page)).toContain('arlberg-east')

  await row(page, /^Arlberg West/).focus()
  await page.keyboard.press('Enter')
  await expect(card.getByRole('heading', { name: 'Arlberg West' })).toBeVisible()
})

test('All filters opens over the list; Escape and Show N areas close it', async ({ page }) => {
  await page.goto('/')
  const allFilters = page.getByRole('button', { name: /^All filters/ })
  const dialog = page.getByRole('dialog', { name: 'All filters' })

  await allFilters.click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(allFilters).toBeFocused()

  await allFilters.click()
  await page.getByLabel('Expert').check()
  await page.getByRole('button', { name: 'Show 2 areas' }).click()
  await expect(dialog).toBeHidden()
  await expect(heading(page)).toContainText('of 2 matching')
  await expect(allFilters).toContainText('1')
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
  await page.getByRole('button', { name: /^All filters/ }).click()
}

// The All filters footer reports how many areas match.
const matchCount = (page: Page) => page.getByRole('button', { name: /^Show \d+ areas?$/ })

test('filters change the count and the URL, and Clear all restores', async ({ page }) => {
  await page.goto('/')
  await openFilters(page)
  await expect(matchCount(page)).toHaveText('Show 4 areas')

  await page.getByLabel('Expert').check()
  await expect(matchCount(page)).toHaveText('Show 2 areas')
  await expect.poll(() => new URL(page.url()).searchParams.getAll('good_for')).toEqual(['expert'])

  await page.getByLabel('Austria').check()
  await expect(matchCount(page)).toHaveText('Show 1 area')
  await expect.poll(() => new URL(page.url()).searchParams.getAll('country')).toEqual(['AT'])

  await page.getByRole('button', { name: 'Clear all' }).click()
  await expect(matchCount(page)).toHaveText('Show 4 areas')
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
  await expect(matchCount(page)).toHaveText('Show 1 area')
  await expect.poll(() => new URL(page.url()).searchParams.get('summit_min')).toBe('3000')
  expect(new URL(page.url()).searchParams.has('summit_max')).toBe(false)

  await max.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(selection).toHaveText('3,000 – 3,800 m')
  await expect(matchCount(page)).toHaveText('Show 0 areas')
  await expect.poll(() => new URL(page.url()).searchParams.get('summit_max')).toBe('3800')

  await min.focus()
  await page.keyboard.press('Home')
  await max.focus()
  await page.keyboard.press('End')
  await expect(selection).toHaveText('Any')
  await expect(matchCount(page)).toHaveText('Show 4 areas')
  await expect.poll(() => new URL(page.url()).search).toBe('')
})

test('range sliders clamp out-of-extent URL values for display only, and Clear all restores them', async ({ page }) => {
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

  await page.getByRole('button', { name: 'Clear all' }).click()
  await expect(summitMax).toHaveAttribute('aria-valuenow', '3900')
  await expect(selection).toHaveText('Any')
  await expect.poll(() => new URL(page.url()).search).toBe('')
})

test('glacier and snow filters narrow the count and the URL', async ({ page }) => {
  await page.goto('/')
  await openFilters(page)
  await page.getByLabel('Glacier terrain').check()
  await expect(matchCount(page)).toHaveText('Show 1 area')
  await expect.poll(() => new URL(page.url()).searchParams.get('glacier')).toBe('1')

  await page.getByLabel('Glacier terrain').uncheck()
  await slider(page, 'Minimum Snow reliability (1–5, estimate)').focus()
  await page.keyboard.press('End')
  await expect(matchCount(page)).toHaveText('Show 2 areas')
  await expect.poll(() => new URL(page.url()).searchParams.get('snow_min')).toBe('5')
})

test('filters are restored from the URL', async ({ page }) => {
  await page.goto('/?good_for=expert&country=AT')
  await openFilters(page)
  await expect(page.getByLabel('Expert')).toBeChecked()
  await expect(page.getByLabel('Austria')).toBeChecked()
  await expect(page.getByLabel('Beginner')).not.toBeChecked()
  await expect(matchCount(page)).toHaveText('Show 1 area')
})

test('invalid URL params are ignored', async ({ page }) => {
  await page.goto('/?summit_min=abc&bogus=1&country=ZZ#map=x')
  await waitForMapIdle(page)
  await expect(heading(page)).toContainText('of 4 matching')
})

test('filters and sort survive a map move, and the map view survives a filter change', async ({ page }) => {
  await page.goto('/?good_for=expert&sort=name#map=6/46/8')
  await waitForMapIdle(page)
  expect(await page.evaluate(() => window.__map.getZoom())).toBeCloseTo(6, 0)
  await page.evaluate(() => window.__map.jumpTo({ center: [10, 47], zoom: 7 }))
  await expect.poll(() => new URL(page.url()).hash).toMatch(/^#map=7\//)
  expect(new URL(page.url()).search).toBe('?good_for=expert&sort=name')

  const hash = new URL(page.url()).hash
  await openFilters(page)
  await page.getByLabel('Glacier terrain').check()
  await expect.poll(() => new URL(page.url()).searchParams.get('glacier')).toBe('1')
  expect(new URL(page.url()).hash).toBe(hash)
  expect(new URL(page.url()).searchParams.get('sort')).toBe('name')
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
