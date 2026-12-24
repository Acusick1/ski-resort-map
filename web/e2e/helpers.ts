import { expect, type Locator, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { OUTLINE_LINE, SOURCE } from '../src/lib/layers'

declare global {
  interface Window {
    __map: MapLibreMap
  }
}

export const STUB_STYLE = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  // Carries the attribution the real tiles do, which decides how tall the control is.
  sources: {
    tiles: {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
      attribution: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#dde6ee' } },
    { id: 'tiles', type: 'line', source: 'tiles' },
  ],
}

export const stubTiles = async (page: Page) => {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === 'http://localhost:4173') return route.continue()
    if (url.origin === 'https://tiles.openfreemap.org') {
      if (url.pathname.startsWith('/styles/')) return route.fulfill({ json: STUB_STYLE })
      return route.fulfill({ status: 200, body: '' })
    }
    return route.abort()
  })
}

export const DATA = '**/data/linked-areas.geojson'

// Holds the area data back until the returned function is called.
export const holdData = async (page: Page) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(DATA, async (route) => {
    await held
    await route.continue()
  })
  return release
}

export const waitForMapIdle = (page: Page) =>
  page.waitForFunction((source) => {
    const map = window.__map
    return map?.getSource(source) !== undefined && map.loaded()
  }, SOURCE)

export const heading = (page: Page) => page.getByTestId('match-count')
// Exact, as the list inside it is named "Loading ski areas…" at first.
export const skiPanel = (page: Page) => page.getByRole('region', { name: 'Ski areas', exact: true })
export const credits = (page: Page) => page.locator('.maplibregl-ctrl-attrib')
export const card = (page: Page) => page.getByRole('complementary', { name: 'Area details' })
export const row = (page: Page, name: RegExp) => page.getByRole('button', { name })

export const isPhone = (page: Page) => page.viewportSize()!.width <= 640

// What the list scrolls in: on a phone the search, filters and sort scroll with it.
export const listScroller = (page: Page) =>
  page.locator(isPhone(page) ? '.panel .content' : '.results .scroll')

// How far a row sits below the top of what scrolls the list.
export const rowOffset = async (page: Page, id: string) => {
  const top = await listScroller(page).evaluate((el) => el.getBoundingClientRect().top)
  return page
    .locator(`[data-area-id="${id}"]`)
    .evaluate((el, from) => Math.round(el.getBoundingClientRect().top - from), top)
}

export const jumpTo = async (page: Page, center: [number, number], zoom: number) => {
  await page.evaluate(([c, z]) => window.__map.jumpTo({ center: c as [number, number], zoom: z as number }), [
    center,
    zoom,
  ] as const)
  await page.waitForFunction(() => window.__map.loaded())
}

export const settled = (page: Page) => page.waitForFunction(() => window.__map.loaded() && !window.__map.isMoving())

export const view = (page: Page) =>
  page.evaluate(() => {
    const c = window.__map.getCenter()
    return { lng: c.lng, lat: c.lat, zoom: window.__map.getZoom() }
  })

export const filtersHeading = (page: Page) => filtersSection(page).getByRole('button', { name: /^Filters/ })
export const filtersSection = (page: Page) => page.getByRole('region', { name: 'Filters', exact: true })
export const filterRow = (page: Page, label: string) =>
  filtersSection(page).getByRole('button', { name: new RegExp(`^${label}`) })

const setExpanded = async (button: Locator, expanded: boolean) => {
  if ((await button.getAttribute('aria-expanded')) !== String(expanded)) await button.click()
}

export const openFilters = (page: Page) => setExpanded(filtersHeading(page), true)
export const collapseFilters = (page: Page) => setExpanded(filtersHeading(page), false)

// Shows a filter's controls, opening the section first on a phone.
export const expandFilter = async (page: Page, label: string) => {
  await openFilters(page)
  await setExpanded(filterRow(page, label), true)
}

// Where a map point is on the page.
export const pagePoint = async (page: Page, lngLat: [number, number]) => {
  const point = await page.evaluate((c) => window.__map.project(c), lngLat)
  const box = await page.locator('.map').boundingBox()
  if (!box) throw new Error('map not visible')
  return { x: box.x + point.x, y: box.y + point.y }
}

const isTouch = (page: Page) => page.evaluate(() => navigator.maxTouchPoints > 0)

// Clicks a map point, or on a phone taps it.
export const clickLngLat = async (page: Page, lngLat: [number, number]) => {
  const { x, y } = await pagePoint(page, lngLat)
  await clickAt(page, x, y)
}

export const clickAt = async (page: Page, x: number, y: number) => {
  if (await isTouch(page)) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
}

// Two clicks or taps on one spot, too close together for the map to have settled between them.
export const doubleClickAt = async (page: Page, x: number, y: number) => {
  if (await isTouch(page)) {
    await page.touchscreen.tap(x, y)
    await page.touchscreen.tap(x, y)
  } else await page.mouse.dblclick(x, y)
}

// A double tap whose second tap waits for `between`. The browser is told they were 250 ms apart, so
// a busy machine can't make them too slow to count as one.
export const slowDoubleTapAt = async (page: Page, x: number, y: number, between: () => Promise<unknown>) => {
  const client = await page.context().newCDPSession(page)
  const start = Date.now() / 1000
  const tap = async (timestamp: number) => {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }], timestamp })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp })
  }
  await tap(start)
  await between()
  await tap(start + 0.25)
  await client.detach()
}

export const hoverLngLat = async (page: Page, lngLat: [number, number]) => {
  const { x, y } = await pagePoint(page, lngLat)
  await page.mouse.move(x, y)
}

export const outlineIds = (page: Page) =>
  page.evaluate(
    (layer) => [...new Set(window.__map.queryRenderedFeatures(undefined, { layers: [layer] }).map((f) => f.properties['id']))],
    OUTLINE_LINE,
  )

export const expectView = async (page: Page, expected: { lng: number; lat: number; zoom: number }) => {
  await expect
    .poll(async () => {
      const v = await view(page)
      return Math.max(Math.abs(v.lng - expected.lng), Math.abs(v.lat - expected.lat), Math.abs(v.zoom - expected.zoom))
    })
    .toBeLessThan(0.01)
}

// Waits for the map to settle, which needs the whole basemap.
export const expectFramedBesidePanel = async (page: Page, bounds: [[number, number], [number, number]]) => {
  await settled(page)
  await expectBesidePanel(page, bounds)
}

// The outline's corners on screen lie in the part of the map the panel doesn't cover.
export const expectBesidePanel = async (page: Page, bounds: [[number, number], [number, number]]) => {
  const corners = await page.evaluate((b) => b.map((c) => window.__map.project(c as [number, number])), bounds)
  const map = await page.locator('.map').boundingBox()
  const panel = await skiPanel(page).boundingBox()
  if (!map || !panel) throw new Error('map or panel not visible')
  const [sw, ne] = corners as unknown as [{ x: number; y: number }, { x: number; y: number }]
  const coversLeft = panel.width < map.width / 2
  if (coversLeft) expect(sw.x).toBeGreaterThanOrEqual(panel.x + panel.width - map.x)
  else expect(sw.y).toBeLessThanOrEqual(panel.y - map.y)
  expect(ne.x).toBeLessThanOrEqual(map.width)
  expect(ne.y).toBeGreaterThanOrEqual(0)
}

export const CHAMONIX: [number, number] = [6.87, 45.92]

export const chamonixBounds = async (page: Page) => {
  type Outlines = { features: { properties: { id: string }; geometry: { coordinates: number[][][] } }[] }
  const outlines = (await page.request.get('/data/outlines.geojson').then((r) => r.json())) as Outlines
  const ring = outlines.features.find((f) => f.properties.id === 'chamonix')!.geometry.coordinates[0]!
  const xs = ring.map((c) => c[0]!)
  const ys = ring.map((c) => c[1]!)
  return [
    [Math.min(...xs), Math.min(...ys)],
    [Math.max(...xs), Math.max(...ys)],
  ] as [[number, number], [number, number]]
}
