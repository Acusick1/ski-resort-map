import { expect, test, type Page } from '@playwright/test'
import { ACTIVE_NAMES, BORDER, FILLS, HILLSHADE, LAND, LIFTS } from '../src/lib/layers'
import {
  altitudeSlider,
  borderedIds,
  card,
  CHAMONIX,
  chamonixBounds,
  clickLngLat,
  DATA,
  drawnIds,
  ELEVATION_URL,
  expectFramedBesidePanel,
  expectView,
  filledIds,
  filterRow,
  heading,
  hoverLngLat,
  jumpTo,
  namedIds,
  openFilters,
  pagePoint,
  pisteColours,
  row,
  settled,
  stubTiles,
  view,
  waitForMapIdle,
} from './helpers'

test.beforeEach(({ page }) => stubTiles(page))

const ARLBERG: [number, number] = [10.25, 47.1]

const load = async (page: Page, url = '/') => {
  await page.goto(url)
  await waitForMapIdle(page)
}

const pisteFiles = (page: Page) => {
  const files: string[] = []
  page.on('request', (r) => {
    const file = /\/data\/pistes\/(.+)\.geojson$/.exec(new URL(r.url()).pathname)?.[1]
    if (file) files.push(file)
  })
  return files
}

test('piste files load only close up, once each, and draw by difficulty', async ({ page }) => {
  const files = pisteFiles(page)
  await load(page)
  await jumpTo(page, ARLBERG, 8.5)
  await expect.poll(() => filledIds(page)).toEqual(['arlberg-east', 'arlberg-west'])
  expect(files).toEqual([])

  await jumpTo(page, ARLBERG, 9.5)
  await expect.poll(() => pisteColours(page)).toEqual(['black', 'blue', 'green', 'red', 'ungraded'])
  expect(files.toSorted()).toEqual(['arlberg-east', 'arlberg-west'])
  const lifts = () => page.evaluate((l) => window.__map.queryRenderedFeatures(undefined, { layers: [l] }).length, LIFTS)
  expect(await lifts()).toBe(0)
  await jumpTo(page, ARLBERG, 11)
  await expect.poll(lifts).toBeGreaterThan(0)

  await jumpTo(page, CHAMONIX, 9.5)
  await expect.poll(() => files).toContain('chamonix')
  await jumpTo(page, ARLBERG, 9.5)
  await expect.poll(() => pisteColours(page)).toHaveLength(5)
  expect(files).toHaveLength(3)
})

test('the fills and the border fade from amber to white together', async ({ page }) => {
  await load(page)
  const [fill, border] = await page.evaluate(
    ([fills, line]) => [
      window.__map.getPaintProperty(fills, 'fill-color'),
      window.__map.getPaintProperty(line, 'line-color'),
    ],
    [FILLS, BORDER] as const,
  )
  expect(fill).toEqual(['interpolate', ['linear'], ['zoom'], 9, '#ffb000', 10.5, '#ffffff'])
  expect(border).toEqual(fill)
})

test('the altitude slider recolours the land and sets the filter’s altitude', async ({ page }) => {
  await load(page)
  const land = () =>
    page.evaluate((l) => JSON.stringify(window.__map.getPaintProperty(l, 'color-relief-color')), LAND)
  const slider = altitudeSlider(page)
  await expect(slider).toHaveAttribute('aria-valuetext', '2,000 m')
  expect(await land()).toContain('1999')

  const before = await view(page)
  const bar = (await slider.boundingBox())!
  await page.mouse.move(bar.x + bar.width / 3, bar.y + bar.height / 2)
  await page.mouse.down()
  await page.mouse.move(bar.x + bar.width, bar.y + bar.height / 2, { steps: 5 })
  await page.mouse.up()
  await expect(slider).toHaveAttribute('aria-valuetext', '3,000 m')
  await expect(page.getByText('Above 3,000 m', { exact: true })).toBeVisible()
  await expect.poll(land).toContain('2999')
  await expect.poll(() => new URL(page.url()).searchParams.get('altitude')).toBe('3000')
  expect(await view(page)).toEqual(before)

  await slider.press('ArrowLeft')
  await openFilters(page)
  await expect(filterRow(page, 'Altitude')).toHaveText(/Any km above 2,500 m/)
})

test('an area too small to see still opens from close beside it, but not from further away', async ({ page, isMobile }) => {
  await load(page)
  await jumpTo(page, [0.9, 42.7], 8.2)
  const { x, y } = await pagePoint(page, [0.9, 42.7])
  const press = (dx: number, dy: number) =>
    isMobile ? page.touchscreen.tap(x + dx, y + dy) : page.mouse.click(x + dx, y + dy)
  await press(0, 60)
  // Longer than a double tap, which would zoom.
  await page.waitForTimeout(700)
  await expect(card(page)).toHaveCount(0)
  await press(0, isMobile ? 14 : 8)
  await expect(card(page)).toBeVisible()
})

// Two areas whose names overlap until the map is zoomed in.
test('where names collide the larger area’s shows, and the open one’s always does', async ({ page }) => {
  await page.route(DATA, async (route) => {
    const data = (await (await route.fetch()).json()) as { features: { properties: Record<string, unknown> }[] }
    const area = (id: string, piste_km: number, lng: number) => ({
      ...data.features[0],
      geometry: { type: 'Point', coordinates: [lng, 47] },
      properties: { ...data.features[0]!.properties, id, name: `The ${id} valley`, piste_km },
    })
    await route.fulfill({ json: { ...data, features: [area('small', 40, 10.02), area('big', 500, 10)] } })
  })
  await load(page)
  await jumpTo(page, [10, 47], 5)
  await expect.poll(() => namedIds(page)).toEqual(['big'])
  await expect(heading(page)).toHaveText('2 in map view of 2 matching')
  await row(page, /^The small valley/).click()
  await expect.poll(() => drawnIds(page, ACTIVE_NAMES)).toEqual(['small'])
  await jumpTo(page, [10, 47], 5)
  await expect.poll(() => drawnIds(page, ACTIVE_NAMES)).toEqual(['small'])
})

test('on raised land an area opens from where it is drawn, and is framed', async ({ page, isMobile }) => {
  await page.route(`${ELEVATION_URL}/**`, (route) => route.fulfill({ path: 'e2e/fixtures/elevation-2500m.png' }))
  await load(page)
  await jumpTo(page, [6.95, 45.96], 9.5)
  await expect
    .poll(() => page.evaluate((c) => window.__map.queryTerrainElevation(c), CHAMONIX))
    .not.toBe(null)
  const before = await view(page)
  if (!isMobile) {
    await hoverLngLat(page, CHAMONIX)
    await expect(page.getByRole('tooltip')).toContainText('Chamonix Valley')
  }
  await clickLngLat(page, CHAMONIX)
  await expect(card(page)).toBeVisible()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(10)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await expect.poll(async () => Math.abs((await view(page)).zoom - before.zoom)).toBeLessThan(0.01)
})

for (const [what, pattern] of [
  ['elevation tiles', `${ELEVATION_URL}/**`],
  ['piste files', '**/data/pistes/**'],
  ['outlines', '**/data/outlines.geojson'],
] as const) {
  test(`without ${what} areas still open, zoom and close`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route(pattern, (route) => route.abort())
    await page.goto('/#map=4/45/5.6')
    await expect.poll(() => namedIds(page)).toContain('chamonix')
    await clickLngLat(page, CHAMONIX)
    await expect(card(page)).toBeVisible()
    await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(9)
    if (what !== 'outlines') await expect.poll(() => borderedIds(page)).toEqual(['chamonix'])
    if (what === 'elevation tiles') await expect.poll(() => pisteColours(page)).toHaveLength(5)
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await view(page)).zoom).toBeCloseTo(4, 2)
    expect(errors).toEqual([])
  })
}

test('while the outlines hang an area opens at its centre, and is framed once they arrive', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/data/outlines.geojson', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/#map=4/45/5.6')
  await expect.poll(() => namedIds(page)).toContain('chamonix')
  await clickLngLat(page, CHAMONIX)
  await expect(card(page)).toBeVisible()
  await expectView(page, { lng: 6.87, lat: 45.92, zoom: 10 })

  release()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(10.5)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
})

test('resizing the map while it zooms to an area still frames it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone’s map is resized with its sheet.')
  await load(page, '/#map=4/45/5.6')
  // From in the page, as on a slow machine a resized window can reach the map after the flight.
  await page.evaluate(() => {
    const m = window.__map
    const resize = () => {
      if (!m.isMoving() || m.getZoom() < 4.5) return
      m.off('move', resize)
      Object.assign(m.getContainer().style, { right: 'auto', bottom: 'auto', width: '900px', height: '500px' })
      m.resize()
    }
    m.on('move', resize)
  })
  await row(page, /^Chamonix Valley/).click()
  await expect.poll(() => page.evaluate(() => window.__map.getCanvas().clientWidth)).toBe(900)
  await settled(page)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
})

test('turning the map with the compass counts as the user moving it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Drags the compass with a mouse.')
  await load(page, '/#map=4/45/5.6')
  await row(page, /^Chamonix Valley/).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(9)
  await settled(page)
  const box = (await page.getByRole('button', { name: /rotate map/ }).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + 6)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + 6, { steps: 5 })
  await page.mouse.up()
  await settled(page)
  const turned = await page.evaluate(() => window.__map.getBearing())
  expect(Math.abs(turned)).toBeGreaterThan(5)
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.__map.getBearing())).toBeCloseTo(turned, 1)
  expect((await view(page)).zoom).toBeGreaterThan(9)
})

test('the land’s colours lie under the shading and the areas', async ({ page }) => {
  await load(page)
  const order = await page.evaluate(() => window.__map.getStyle().layers.map((l) => l.id))
  expect(order.indexOf(LAND)).toBeLessThan(order.indexOf(HILLSHADE))
  expect(order.indexOf(HILLSHADE)).toBeLessThan(order.indexOf(FILLS))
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
