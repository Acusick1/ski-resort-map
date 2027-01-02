import { expect, test, type Page } from '@playwright/test'
import { ACTIVE_MARKERS, ACTIVE_NAMES, FILLS, HILLSHADE, LAND, LIFTS, NAMES, OUTLINE_SOURCE } from '../src/lib/layers'
import {
  altitudeButton,
  brightnessAt,
  activeIds,
  card,
  CHAMONIX,
  chamonixBounds,
  clickLngLat,
  DATA,
  drawnIds,
  ELEVATION_URL,
  expandFilter,
  expectFramedBesidePanel,
  expectView,
  filledIds,
  filterRow,
  heading,
  hoverLngLat,
  jumpTo,
  landColour,
  mapKey,
  markedIds,
  moveTo,
  namedIds,
  outlinedIds,
  pagePoint,
  pisteColours,
  row,
  settled,
  STUB_STYLE,
  stubTiles,
  view,
  waitForMapIdle,
} from './helpers'

test.beforeEach(({ page }) => stubTiles(page))

const ARLBERG: [number, number] = [10.25, 47.1]

const load = async (page: Page, url = '/?tab=custom') => {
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

test('markers show from afar, follow the filters and are gone once the pistes show', async ({ page }) => {
  // So that nothing else is drawn where the marker is.
  await page.route('**/data/{outlines.geojson,pistes/**}', (route) => route.abort())
  await load(page, '/?tab=custom#map=4/45/5.6')
  await expect.poll(() => markedIds(page)).toEqual(['arlberg-west', 'chamonix', 'pyrenees-small'])
  await expect.poll(() => brightnessAt(page, CHAMONIX)).toBeGreaterThan(0.9)
  await jumpTo(page, CHAMONIX, 8)
  await expect.poll(() => brightnessAt(page, CHAMONIX)).toBeGreaterThan(0.9)
  await jumpTo(page, CHAMONIX, 9)
  await expect.poll(() => brightnessAt(page, CHAMONIX)).toBeLessThan(0.4)
  expect(await markedIds(page)).toEqual([])
  expect(await namedIds(page)).toEqual(['chamonix'])

  await load(page, '/?country=ES#map=4/45/5.6')
  await expect.poll(() => markedIds(page)).toEqual(['pyrenees-small'])
})

test('every matching area has the same outline once zoomed in, also when one is open', async ({ page }) => {
  await load(page)
  await jumpTo(page, ARLBERG, 9)
  await expect.poll(() => outlinedIds(page)).toEqual(['arlberg-east', 'arlberg-west'])
  await row(page, /^Arlberg East/).click()
  await expect.poll(() => activeIds(page)).toEqual(['arlberg-east'])
  await jumpTo(page, ARLBERG, 9)
  await expect.poll(() => outlinedIds(page)).toEqual(['arlberg-east', 'arlberg-west'])
  // A border for the open area alone would be a second line layer.
  const lines = await page.evaluate(
    ([source, at]) => {
      const { x, y } = window.__map.project(at)
      const found = window.__map.queryRenderedFeatures([[x - 60, y - 60], [x + 60, y + 60]])
      return [...new Set(found.filter((f) => f.source === source && f.layer.type === 'line').map((f) => f.layer.id))]
    },
    [OUTLINE_SOURCE, ARLBERG] as const,
  )
  expect(lines).toHaveLength(1)
})

test('the basemap is repainted throughout', async ({ page }) => {
  await load(page)
  const painted = await page.evaluate(() => JSON.stringify(window.__map.getStyle().layers))
  for (const { id, paint } of STUB_STYLE.layers) {
    expect(painted).toContain(`"id":"${id}"`)
    for (const colour of Object.values(paint)) expect(painted).not.toContain(colour)
  }
})

test('Custom’s altitude buttons recolour the land and leave the map where it is', async ({ page }) => {
  await load(page)
  await expect(mapKey(page, 2000)).toBeVisible()
  expect(await landColour(page)).toContain('1999')
  // On a phone, raising the sheet leaves the map alone too.
  await expandFilter(page, 'Altitude')
  const before = await view(page)

  const group = page.getByRole('radiogroup', { name: 'Altitude', exact: true })
  await expect(group.getByRole('radio')).toHaveCount(4)
  await expect(altitudeButton(page, 2000)).toBeChecked()
  await altitudeButton(page, 3000).check({ force: true })
  await expect(filterRow(page, 'Altitude')).toHaveText(/Any km above 3,000 m/)
  await expect(mapKey(page, 3000)).toHaveCount(1)
  await expect.poll(() => landColour(page)).toContain('2999')
  await expect.poll(() => new URL(page.url()).searchParams.get('altitude')).toBe('3000')

  await altitudeButton(page, 3000).press('ArrowLeft')
  await expect(altitudeButton(page, 2500)).toBeChecked()
  await expect(filterRow(page, 'Altitude')).toHaveText(/Any km above 2,500 m/)
  await settled(page)
  expect(await view(page)).toEqual(before)
})

test('the map’s key can’t be used, and the map drags through it', async ({ page }) => {
  await load(page)
  const key = mapKey(page, 2000)
  await expect(key).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Altitude' })).toHaveCount(0)
  expect(await key.evaluate((el) => el.querySelectorAll('input, button, a, [tabindex]').length + el.tabIndex)).toBe(-1)

  const before = await view(page)
  const { x, y, width, height } = (await key.boundingBox())!
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width / 2 + 60, y + height / 2 + 60, { steps: 5 })
  await page.mouse.up()
  await expect.poll(async () => (await view(page)).lng).not.toBeCloseTo(before.lng, 2)
  await expect(key).toBeVisible()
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

// Two areas in place of the others, the larger to the west.
const stubTwoAreas = (page: Page, degreesApart: number) =>
  page.route(DATA, async (route) => {
    const data = (await (await route.fetch()).json()) as { features: { properties: Record<string, unknown> }[] }
    const area = (id: string, piste_km: number, lng: number) => ({
      ...data.features[0],
      geometry: { type: 'Point', coordinates: [lng, 47] },
      properties: { ...data.features[0]!.properties, id, name: `The ${id} valley`, piste_km },
    })
    await route.fulfill({ json: { ...data, features: [area('small', 40, 10 + degreesApart), area('big', 500, 10)] } })
  })

test('where markers collide the larger area’s shows, and the other’s when hovered or open', async ({ page, isMobile }) => {
  await stubTwoAreas(page, 0.02)
  await load(page)
  await jumpTo(page, [10, 47], 5)
  const shown = () => Promise.all([markedIds(page), namedIds(page)])
  const active = () => Promise.all([drawnIds(page, ACTIVE_MARKERS), drawnIds(page, ACTIVE_NAMES)])
  await expect.poll(shown).toEqual([['big'], ['big']])
  await expect(heading(page)).toHaveText('2 in map view of 2 matching')
  if (!isMobile) {
    await row(page, /^The small valley/).hover()
    await expect.poll(active).toEqual([['small'], ['small']])
    await page.mouse.move(1, 1)
    await expect.poll(active).toEqual([[], []])
    await expect.poll(shown).toEqual([['big'], ['big']])
  }
  await row(page, /^The small valley/).click()
  // Past the zoom where markers are gone.
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(9.5)
  await settled(page)
  await jumpTo(page, [10, 47], 5)
  await expect.poll(active).toEqual([['small'], ['small']])
})

test('markers and names thinned out from afar appear on the way in', async ({ page }) => {
  await stubTwoAreas(page, 0.3)
  await load(page)
  await jumpTo(page, [10.15, 47], 4)
  await expect.poll(() => markedIds(page)).toEqual(['big'])
  await jumpTo(page, [10.15, 47], 8)
  await expect.poll(() => namedIds(page)).toEqual(['big', 'small'])
})

// Whether a name is right above or below a point, clear of its marker.
const nameBeside = (page: Page, lngLat: [number, number]) =>
  page.evaluate(
    ([c, layer]) => {
      const { x, y } = window.__map.project(c)
      return [-1, 1].some((side) => {
        const edges = [y + side * 11, y + side * 18].sort((a, b) => a - b) as [number, number]
        return window.__map.queryRenderedFeatures([[x - 5, edges[0]], [x + 5, edges[1]]], { layers: [layer] }).length > 0
      })
    },
    [lngLat, NAMES] as const,
  )

// A tilted map is drawn from tiles of several zooms, deeper close to the camera.
for (const zoom of [8.5, 9.1]) {
  test(`at zoom ${zoom} an area keeps its name, and its marker until zoom 9, near and far`, async ({ page }) => {
    await load(page)
    await jumpTo(page, CHAMONIX, zoom)
    const { width, height } = (await page.locator('.map').boundingBox())!
    // In short steps, as `moveTo` can overshoot on longer ones.
    for (const down of [0.95, 0.7, 0.5, 0.3, 0.15]) {
      await moveTo(page, CHAMONIX, width * 0.6, height * down)
      await expect.poll(() => nameBeside(page, CHAMONIX)).toBe(true)
      expect((await markedIds(page)).includes('chamonix')).toBe(zoom < 9)
      await expect.poll(() => outlinedIds(page)).toContain('chamonix')
    }
  })
}

test('names stay while the map crosses the zoom where the markers go, both ways', async ({ page }) => {
  // So that only the name is white.
  await page.route('**/data/{outlines.geojson,pistes/**}', (route) => route.abort())
  await load(page)
  await jumpTo(page, CHAMONIX, 8.6)
  for (const zoom of [9.4, 8.6]) {
    await expect.poll(() => nameBeside(page, CHAMONIX)).toBe(true)
    // For the name to fade in.
    await page.waitForTimeout(500)
    const whitest = await page.evaluate(
      ([to, at]) =>
        new Promise<number[]>((resolve) => {
          const m = window.__map
          const frames: number[] = []
          const look = () => {
            const gl = m.getCanvas().getContext('webgl2')!
            const scale = m.getPixelRatio()
            const { x, y } = m.project(at)
            const [width, height] = [120 * scale, 60 * scale]
            const pixels = new Uint8Array(width * height * 4)
            // Beside the marker, from the bottom up as WebGL counts.
            const read = (top: number) => {
              gl.readPixels((x - 60) * scale, gl.drawingBufferHeight - (y + top + 60) * scale, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
              return pixels.reduce((most, v, i) => (i % 4 === 0 ? Math.max(most, v) : most), 0)
            }
            frames.push(Math.max(read(8), read(-68)))
          }
          m.on('render', look)
          m.once('moveend', () => {
            m.off('render', look)
            resolve(frames)
          })
          m.easeTo({ zoom: to, duration: 1500 })
        }),
      [zoom, CHAMONIX] as const,
    )
    expect(Math.min(...whitest)).toBeGreaterThan(200)
  }
})

test('clicking a marker opens its area', async ({ page }) => {
  await page.route('**/data/outlines.geojson', (route) => route.abort())
  await load(page, '/?tab=custom#map=4/45/5.6')
  await expect.poll(() => markedIds(page)).toContain('chamonix')
  await clickLngLat(page, CHAMONIX)
  await expect(row(page, /^Chamonix Valley/)).toHaveAttribute('aria-expanded', 'true')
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
    await page.goto('/?tab=custom#map=4/45/5.6')
    await expect.poll(() => namedIds(page)).toContain('chamonix')
    await clickLngLat(page, CHAMONIX)
    await expect(card(page)).toBeVisible()
    await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(9)
    if (what !== 'outlines') await expect.poll(() => activeIds(page)).toEqual(['chamonix'])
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
  await page.goto('/?tab=custom#map=4/45/5.6')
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
  await load(page, '/?tab=custom#map=4/45/5.6')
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
  await load(page, '/?tab=custom#map=4/45/5.6')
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
