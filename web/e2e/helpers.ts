import { expect, type Locator, type Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { ACTIVE_FILLS, ACTIVE_MARKERS, ACTIVE_NAMES, FILLS, LAND, MARKERS, NAMES, OUTLINES, PISTES, SOURCE } from '../src/lib/layers'

declare global {
  interface Window {
    __map: MapLibreMap
  }
}

export const STUB_STYLE = {
  version: 8,
  // No `glyphs`, so the map draws names in a font of the browser's.
  // Carries the attribution the real tiles do, which decides how tall the control is.
  sources: {
    tiles: {
      type: 'vector',
      tiles: ['https://tiles.openfreemap.org/{z}/{x}/{y}.pbf'],
      attribution: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#dde6ee' } },
    { id: 'sea', type: 'fill', source: 'tiles', 'source-layer': 'water', paint: { 'fill-color': '#ff0000' } },
    { id: 'wood', type: 'fill', source: 'tiles', 'source-layer': 'landcover', paint: { 'fill-color': '#ff0000' } },
    { id: 'river', type: 'line', source: 'tiles', 'source-layer': 'waterway', paint: { 'line-color': '#ff0000' } },
    { id: 'road', type: 'line', source: 'tiles', 'source-layer': 'transportation', paint: { 'line-color': '#ff0000' } },
    { id: 'frontier', type: 'line', source: 'tiles', 'source-layer': 'boundary', paint: { 'line-color': '#ff0000' } },
    {
      id: 'town',
      type: 'symbol',
      source: 'tiles',
      'source-layer': 'place',
      layout: { 'text-field': ['get', 'name'] },
      paint: { 'text-color': '#ff0000' },
    },
  ],
}

export const ELEVATION_URL = 'https://tiles.mapterhorn.com'
export const APRIL_TILES = '**/data/april-land/**'

export const stubTiles = async (page: Page) => {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    // No April snow anywhere.
    if (url.pathname.startsWith('/data/april-land/')) return route.fulfill({ status: 204 })
    if (url.origin === 'http://localhost:4173') return route.continue()
    if (url.origin === 'https://tiles.openfreemap.org') {
      if (url.pathname.startsWith('/styles/')) return route.fulfill({ json: STUB_STYLE })
      return route.fulfill({ status: 200, body: '' })
    }
    // No elevation, which the map takes as sea level.
    if (url.origin === ELEVATION_URL) return route.fulfill({ status: 204 })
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

// Brings a phone's sheet, and so any open filters, back up after opening an area has lowered it.
export const raiseSheet = async (page: Page) => {
  if (!isPhone(page)) return
  const grabber = page.getByRole('button', { name: /^Panel height/ })
  await expect(grabber).toHaveAccessibleName('Panel height: half')
  await grabber.click()
  await expect(grabber).toHaveAccessibleName('Panel height: full')
  // For the sheet to get there.
  await page.waitForTimeout(400)
}

// What the land's colours mean, on the map.
export const mapKey = (page: Page, metres: number) =>
  page.locator('.land-key').filter({ hasText: `Above ${metres.toLocaleString('en')} m` })

// The button for an altitude, on Height or in Custom's expanded Altitude row.
export const altitudeButton = (page: Page, metres: number) =>
  page.getByRole('radio', { name: `${metres.toLocaleString('en')} m+`, exact: true })

// On Custom, which on a phone raises the sheet.
export const setAltitude = async (page: Page, metres: number) => {
  await expandFilter(page, 'Altitude')
  await altitudeButton(page, metres).check({ force: true })
}

export const landColour = (page: Page) =>
  page.evaluate((l) => JSON.stringify(window.__map.getPaintProperty(l, 'color-relief-color')), LAND)

export const jumpTo = async (page: Page, center: [number, number], zoom: number) => {
  await page.evaluate(([c, z]) => window.__map.jumpTo({ center: c as [number, number], zoom: z as number }), [
    center,
    zoom,
  ] as const)
  await page.waitForFunction(() => window.__map.loaded())
}

// Moves the map so that an area lands on a point of it, given as pixels from the top left.
export const moveTo = async (page: Page, lngLat: [number, number], x: number, y: number) => {
  await page.evaluate(
    ([c, px, py]) => {
      const m = window.__map
      // On a tilted map a pan by pixels lands only roughly there, but closer each time.
      for (let i = 0; i < 100; i++) {
        const at = m.project(c)
        if (Math.hypot(at.x - px, at.y - py) < 1) return
        m.panBy([at.x - px, at.y - py], { duration: 0 })
      }
    },
    [lngLat, x, y] as const,
  )
  await settled(page)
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
  if (await isTouch(page)) await slowDoubleTapAt(page, x, y, async () => {})
  else await page.mouse.dblclick(x, y)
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

// The areas with something of theirs drawn on the given layers.
export const drawnIds = (page: Page, ...layers: string[]) =>
  page.evaluate(
    (ids) =>
      window.__map.getLayer(ids[0]!)
        ? [...new Set(window.__map.queryRenderedFeatures(undefined, { layers: ids }).map((f) => String(f.properties['id'])))].sort()
        : [],
    layers,
  )

export const namedIds = (page: Page) => drawnIds(page, NAMES, ACTIVE_NAMES)
export const filledIds = (page: Page) => drawnIds(page, FILLS)
export const outlinedIds = (page: Page) => drawnIds(page, OUTLINES)
// The hovered and open areas.
export const activeIds = (page: Page) => drawnIds(page, ACTIVE_FILLS)
export const markedIds = async (page: Page) => {
  // A name far out comes with its marker, or not at all.
  const marked = await page.evaluate((l) => !!window.__map.getLayoutProperty(l, 'icon-image'), NAMES)
  return drawnIds(page, MARKERS, ACTIVE_MARKERS, ...(marked ? [NAMES] : []))
}

// How bright the map is at a point, from 0 to 1.
export const brightnessAt = async (page: Page, lngLat: [number, number]) => {
  const { x, y } = await pagePoint(page, lngLat)
  const shot = await page.screenshot({ clip: { x: Math.round(x) - 1, y: Math.round(y) - 1, width: 2, height: 2 } })
  return page.evaluate(async (png) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
    const canvas = new OffscreenCanvas(1, 1).getContext('2d')!
    canvas.drawImage(image, 0, 0, 1, 1)
    const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data
    return (r! + g! + b!) / 765
  }, shot.toString('base64'))
}

export const pisteColours = (page: Page) =>
  page.evaluate(
    (layer) =>
      [...new Set(window.__map.queryRenderedFeatures(undefined, { layers: [layer] }).map((f) => String(f.properties['difficulty'] ?? 'ungraded')))].sort(),
    PISTES,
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

// The corners of the outline's bounds lie on screen in the part of the map the panel doesn't cover.
export const expectBesidePanel = async (page: Page, [[w, s], [e, n]]: [[number, number], [number, number]]) => {
  const corners = await page.evaluate(
    (points) => points.map((p) => window.__map.project(p)).map(({ x, y }) => ({ x, y })),
    [[w, s], [w, n], [e, s], [e, n]] as [number, number][],
  )
  const map = await page.locator('.map').boundingBox()
  const panel = await skiPanel(page).boundingBox()
  if (!map || !panel) throw new Error('map or panel not visible')
  const coversLeft = panel.width < map.width / 2
  const left = coversLeft ? panel.x + panel.width - map.x : 0
  const bottom = coversLeft ? map.height : panel.y - map.y
  for (const { x, y } of corners) {
    expect(x).toBeGreaterThanOrEqual(left)
    expect(x).toBeLessThanOrEqual(map.width)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(y).toBeLessThanOrEqual(bottom)
  }
}

export const CHAMONIX: [number, number] = [6.87, 45.92]

export const areaBounds = async (page: Page, id: string) => {
  type Outlines = { features: { properties: { id: string }; geometry: { coordinates: unknown[] } }[] }
  const outlines = (await page.request.get('/data/outlines.geojson').then((r) => r.json())) as Outlines
  const numbers = outlines.features.find((f) => f.properties.id === id)!.geometry.coordinates.flat(4) as number[]
  const xs = numbers.filter((_, i) => i % 2 === 0)
  const ys = numbers.filter((_, i) => i % 2 === 1)
  return [
    [Math.min(...xs), Math.min(...ys)],
    [Math.max(...xs), Math.max(...ys)],
  ] as [[number, number], [number, number]]
}

export const chamonixBounds = (page: Page) => areaBounds(page, 'chamonix')
