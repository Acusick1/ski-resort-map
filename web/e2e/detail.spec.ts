import { expect, test, type Page } from '@playwright/test'
import {
  areaBounds,
  activeIds,
  card,
  CHAMONIX,
  chamonixBounds,
  clickAt,
  clickLngLat,
  doubleClickAt,
  expectFramedBesidePanel,
  filtersHeading,
  expandFilter,
  expectView,
  heading,
  isPhone,
  jumpTo,
  listScroller,
  markedIds,
  openFilters,
  pagePoint,
  raiseSheet,
  row,
  rowOffset,
  setAltitude,
  settled,
  skiPanel,
  stubTiles,
  view,
  waitForMapIdle,
} from './helpers'

test.beforeEach(({ page }) => stubTiles(page))

const search = (page: Page) => page.getByRole('searchbox', { name: 'Search areas and villages' })
const areaParam = (page: Page) => new URL(page.url()).searchParams.get('area')

const rowIds = (page: Page) =>
  page.locator('[data-area-id]').evaluateAll((els) => els.map((el) => el.getAttribute('data-area-id')))

const listScroll = (page: Page) => listScroller(page).evaluate((el) => el.scrollTop)

// A real drag, which the app tells apart from its own map moves.
const dragMap = async (page: Page, dx: number, dy: number) => {
  const [x, y] = isPhone(page) ? [200, 200] : [900, 400]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 })
  await page.mouse.move(x + dx, y + dy, { steps: 4 })
  // Holding still first leaves no inertia.
  await page.waitForTimeout(200)
  await page.mouse.up()
  await settled(page)
}

// Close enough together that all stay in view at the zoom that opening one ends on.
const CLOSE = 0.01
// Far enough apart that each has room for its name.
const APART = 0.2
const gridPoint = (i: number, spacing: number): [number, number] => [
  9 + (i % 12) * spacing,
  46 + Math.floor(i / 12) * spacing * 0.75,
]

// 120 areas in a grid, without outlines, largest first, so the last 20 have no row.
const routeManyAreas = (page: Page, spacing: number) =>
  page.route('**/data/linked-areas.geojson', async (route) => {
    const fixture = (await (await route.fetch()).json()) as {
      features: { properties: Record<string, unknown>; geometry: object }[]
    }
    const [base] = fixture.features
    const features = Array.from({ length: 120 }, (_, i) => ({
      ...base,
      properties: {
        ...base!.properties,
        id: `area-${i}`,
        name: `Area ${i}`,
        piste_km: 200 - i,
        piste_km_by_band: { '2000': 136.9, '2500': 104.2 },
      },
      geometry: { type: 'Point', coordinates: gridPoint(i, spacing) },
    }))
    await route.fulfill({ json: { type: 'FeatureCollection', features } })
  })

const openManyAreas = async (page: Page, spacing = CLOSE) => {
  await routeManyAreas(page, spacing)
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  const middle: [number, number] = [9 + 5.5 * spacing, 46 + 3.4 * spacing]
  await jumpTo(page, middle, spacing === APART ? 7.5 : 10 - Math.log2(spacing / CLOSE))
  if (spacing !== APART) await expect(heading(page)).toHaveText('120 in map view of 120 matching')
  // Loaded, the map can still be placing the markers, which are all there is to click.
  else await expect.poll(() => markedIds(page)).toContain('area-30')
}

test('areas open in turn under their rows and up close on the map, and Back returns', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  const before = await view(page)
  const ids = await rowIds(page)
  expect(ids).toHaveLength(4)

  const west = row(page, /^Arlberg West/)
  await expect(west).toHaveAttribute('aria-expanded', 'false')
  await west.click()
  await expect(west).toHaveAttribute('aria-expanded', 'true')
  await expect(west).toBeFocused()
  await expect(card(page)).toHaveCount(1)
  // The row already has the name and countries, and closes the detail.
  await expect(card(page).getByRole('heading', { name: 'Arlberg West' })).toHaveCount(0)
  await expect(card(page).getByRole('button', { name: /Close|Back to results/ })).toHaveCount(0)
  expect(areaParam(page)).toBe('arlberg-west')
  await expect.poll(() => activeIds(page)).toEqual(['arlberg-west'])
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(8)
  await expectFramedBesidePanel(page, await areaBounds(page, 'arlberg-west'))

  // Straight to a neighbour, on the map.
  await jumpTo(page, [10.25, 47.1], 9.5)
  await clickLngLat(page, [10.29, 47.1])
  const east = row(page, /^Arlberg East/)
  await expect(east).toHaveAttribute('aria-expanded', 'true')
  await expect(card(page)).toHaveCount(1)
  expect(areaParam(page)).toBe('arlberg-east')
  await expect.poll(() => activeIds(page)).toEqual(['arlberg-east'])
  await expectFramedBesidePanel(page, await areaBounds(page, 'arlberg-east'))

  // The second area replaced the first one's history entry.
  await page.goBack()
  await expect(card(page)).toHaveCount(0)
  expect(areaParam(page)).toBeNull()
  await expect(east).toBeFocused()
  await expectView(page, before)
  await expect.poll(() => rowIds(page)).toEqual(ids)
})

test('Enter opens and closes a row, and Escape closes it', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  const east = row(page, /^Arlberg East/)
  await east.focus()
  await page.keyboard.press('Enter')
  await expect(card(page)).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(card(page)).toHaveCount(0)
  await expect(east).toBeFocused()

  await page.keyboard.press('Enter')
  // From inside the detail, the focus goes back to the row.
  await page.keyboard.press('Tab')
  await expect(card(page).getByRole('link', { name: 'See the piste map on OpenSkiMap' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await expect(east).toBeFocused()
  await expect.poll(() => areaParam(page)).toBeNull()
})

test('the open row goes to the top of the list and stays while its detail scrolls', async ({ page }) => {
  await openManyAreas(page)
  await row(page, /^Area 40\D/).click()
  await expect.poll(() => rowOffset(page, 'area-40')).toBe(0)

  // An open row above the next one collapses without throwing the list off.
  await row(page, /^Area 41\D/).click()
  await expect.poll(() => rowOffset(page, 'area-41')).toBe(0)

  const scrolled = await listScroll(page)
  await listScroller(page).evaluate((el) => (el.scrollTop += 150))
  await expect.poll(() => listScroll(page)).toBe(scrolled + 150)
  // Only the list scrolls on a desktop.
  if (!isPhone(page)) {
    await expect(search(page)).toBeInViewport({ ratio: 1 })
    await expect(filtersHeading(page)).toBeInViewport({ ratio: 1 })
  }
  expect(await rowOffset(page, 'area-41')).toBe(0)

  // Rows moving around it leave the detail where it was being read.
  const read = (await card(page).boundingBox())!.y
  await page.getByLabel('Sort').selectOption('name')
  await expect(page.locator('[data-area-id]').nth(1)).toHaveAttribute('data-area-id', 'area-1')
  await expect.poll(async () => Math.abs((await card(page).boundingBox())!.y - read)).toBeLessThan(2)

  await row(page, /^Area 41\D/).click()
  await expect(card(page)).toHaveCount(0)
  expect(await rowOffset(page, 'area-41')).toBe(0)
})

test('altitude profile values stay on one line', async ({ page }) => {
  await openManyAreas(page)
  await row(page, /^Area 0\D/).click()
  const band = card(page).getByRole('figure').getByRole('listitem').filter({ hasText: '136.9 km' })
  const lines = await band.evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).fontSize))
  expect(lines).toBeLessThan(2)
})

test('an area clicked on the map opens in the list, in sight and focused', async ({ page }) => {
  await openManyAreas(page, APART)
  await clickLngLat(page, gridPoint(30, APART))
  const opened = row(page, /^Area 30\D/)
  await expect(opened).toHaveAttribute('aria-expanded', 'true')
  await expect(opened).toBeFocused()
  await expectView(page, { lng: 9 + 6 * APART, lat: 46 + 1.5 * APART, zoom: 10 })
  await expect(opened).toBeInViewport({ ratio: 1 })
})

test('an area past the row limit opens above the list, which keeps its place', async ({ page }) => {
  await openManyAreas(page)
  await row(page, /^Area 50\D/).scrollIntoViewIfNeeded()
  const scrolled = await listScroll(page)
  expect(scrolled).toBeGreaterThan(0)

  await search(page).fill('Area 110')
  await page.keyboard.press('Enter')
  await expect(card(page).getByRole('heading', { name: 'Area 110' })).toBeFocused()
  await expect(row(page, /^Area 110\D/)).toHaveCount(0)
  // The row would show these.
  await expect(card(page)).toContainText('Austria · 90 km · 1,507 m vertical')
  await expect(card(page).locator('.bar')).toBeVisible()
  const above = await card(page).boundingBox()
  const list = await page.locator('.results .scroll').boundingBox()
  expect(above!.y + above!.height).toBeLessThanOrEqual(list!.y + 1)
  if (isPhone(page)) {
    // In the same scroll, at its top.
    const top = (await listScroller(page).boundingBox())!.y
    expect(Math.abs(above!.y - top)).toBeLessThan(2)
  } else expect(list!.height).toBeGreaterThan(50)

  await card(page).getByRole('button', { name: 'Close' }).click()
  await expect(card(page)).toHaveCount(0)
  if (!isPhone(page)) expect(await listScroll(page)).toBe(scrolled)
})

test('an open area moves above the list when it stops matching, and back', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await openFilters(page)
  await row(page, /^Arlberg East/).click()
  await raiseSheet(page)
  const expert = page.getByRole('button', { name: 'Expert', exact: true })
  await expert.click()
  await expect(card(page).getByRole('heading', { name: 'Arlberg East' })).toBeVisible()
  await expect(row(page, /^Arlberg East/)).toHaveCount(0)
  await expect(expert).toBeFocused()

  await expert.click()
  await expect(row(page, /^Arlberg East/)).toHaveAttribute('aria-expanded', 'true')
  await expect(card(page)).toHaveCount(1)
  await expect(expert).toBeFocused()
})

test('Enter on a search result already in the list opens it and leaves it open', async ({ page }) => {
  await page.goto('/?tab=custom#map=4/45/5.6')
  const chamonix = row(page, /^Chamonix Valley/)
  await expect(chamonix).toBeVisible()
  await search(page).fill('chamonix')
  await page.keyboard.press('Enter')
  await expect(chamonix).toBeFocused()
  await expect(chamonix).toHaveAttribute('aria-expanded', 'true')
  await expect(page).toHaveURL(/area=chamonix/)
  await page.keyboard.press('Escape')

  // Held down, the key repeats on the row.
  await search(page).fill('chamonix')
  await page.keyboard.down('Enter')
  await expect(chamonix).toBeFocused()
  await page.keyboard.down('Enter')
  await expect(chamonix).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.up('Enter')
  // A fresh Enter on the focused row still closes it.
  await page.keyboard.press('Enter')
  await expect(chamonix).toHaveAttribute('aria-expanded', 'false')
})

test('a search result out of view zooms to it, and closing returns unless the user moved the map', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  const before = await view(page)
  const openChamonix = async () => {
    await search(page).fill('argentiere')
    await page.keyboard.press('Enter')
    await expect(card(page)).toBeVisible()
    await expect.poll(() => rowIds(page)).toEqual(['chamonix'])
    await expect(row(page, /^Chamonix Valley/)).toHaveAttribute('aria-expanded', 'true')
    await expect(card(page)).toHaveCount(1)
    await expectFramedBesidePanel(page, await chamonixBounds(page))
  }
  await openChamonix()
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await expectView(page, before)
  await expect.poll(() => rowIds(page)).toEqual(['arlberg-west', 'arlberg-east'])

  await openChamonix()
  await dragMap(page, 60, 30)
  const moved = await view(page)
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await settled(page)
  await expectView(page, moved)
})

test('one click on an area’s name opens it and frames its outline', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  const before = await view(page)
  await clickLngLat(page, CHAMONIX)
  await expect(row(page, /^Chamonix Valley/)).toHaveAttribute('aria-expanded', 'true')
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(8)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
  await expect.poll(() => rowIds(page)).toEqual(['chamonix'])

  await row(page, /^Chamonix Valley/).click()
  await expect(card(page)).toHaveCount(0)
  await expectView(page, before)
  await expect.poll(() => rowIds(page)).toHaveLength(4)
})

test('closing after zooming leaves the map where the user moved it', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(8)
  await settled(page)
  const framed = await view(page)
  await dragMap(page, 80, 40)
  const moved = await view(page)
  expect(Math.abs(moved.lng - framed.lng)).toBeGreaterThan(0.001)

  // Back lands on an entry whose hash has the view from before the open.
  await page.goBack()
  await expect(card(page)).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(await view(page)).toEqual(moved)
  const [zoom, lat, lng] = new URL(page.url()).hash.replace('#map=', '').split('/').map(Number)
  expect(zoom).toBeCloseTo(moved.zoom, 1)
  expect(lat).toBeCloseTo(moved.lat, 2)
  expect(lng).toBeCloseTo(moved.lng, 2)

  // Forward opens it again, up close.
  await page.goForward()
  await expect(card(page)).toHaveCount(1)
  await expectView(page, framed)
})

test('a deep link opens zoomed to the outline, and closing keeps that view', async ({ page }) => {
  await page.goto('/?area=chamonix#map=5/47/10')
  await waitForMapIdle(page)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
  const framed = await view(page)
  expect(framed.zoom).toBeGreaterThan(8)
  const chamonix = row(page, /^Chamonix Valley/)
  await expect(chamonix).toHaveAttribute('aria-expanded', 'true')
  await expect(chamonix).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  expect(new URL(page.url()).search).toBe('?tab=custom')
  await expectView(page, framed)
})

test('without outlines an area still opens from its name, centred', async ({ page }) => {
  await page.route('**/data/outlines.geojson', (route) => route.fulfill({ status: 404 }))
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await clickLngLat(page, CHAMONIX)
  await expect(card(page)).toBeVisible()
  await expectView(page, { lng: 6.87, lat: 45.92, zoom: 10 })
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('a single notch of the mouse wheel counts as the user moving the map', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no wheel.')
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(8)
  await settled(page)
  const framed = await view(page)
  await page.mouse.move(900, 400)
  await page.mouse.wheel(0, 120)
  await expect.poll(async () => (await view(page)).zoom).toBeLessThan(framed.zoom - 0.01)
  await settled(page)
  const moved = await view(page)

  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await settled(page)
  await expectView(page, moved)
})

test('searching for the open area brings back its row and the focus', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone hides the search box while an area is open.')
  await openManyAreas(page)
  await row(page, /^Area 40\D/).click()
  await expect.poll(() => rowOffset(page, 'area-40')).toBe(0)
  await listScroller(page).evaluate((el) => (el.scrollTop = 0))
  await search(page).fill('Area 40')
  await page.keyboard.press('Enter')
  await expect(row(page, /^Area 40\D/)).toBeFocused()
  await expect.poll(() => rowOffset(page, 'area-40')).toBe(0)
})

test('closing twice in quick succession goes back only once', async ({ page }) => {
  await page.goto('/?sort=name')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await page.evaluate(() => history.pushState(null, '', '/?sort=vertical' + location.hash))
  await row(page, /^Arlberg East/).click()
  await expect(card(page)).toBeVisible()
  const entries = await page.evaluate(() => {
    let pops = 0
    window.addEventListener('popstate', () => pops++)
    const open = document.querySelector<HTMLElement>('.row.open')!
    open.click()
    open.click()
    return new Promise<number>((resolve) => setTimeout(() => resolve(pops), 800))
  })
  expect(entries).toBe(1)
  await expect(card(page)).toHaveCount(0)
})

test('opening another area mid-flight still returns to the view before the first', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  const before = await view(page)
  await row(page, /^Chamonix Valley/).click()
  await page.waitForFunction(() => window.__map.isMoving())
  await search(page).fill('arlberg west')
  await page.keyboard.press('Enter')
  await expect.poll(() => areaParam(page)).toBe('arlberg-west')
  await expect.poll(() => activeIds(page)).toEqual(['arlberg-west'])
  await expectFramedBesidePanel(page, await areaBounds(page, 'arlberg-west'))
  await page.keyboard.press('Escape')
  await expectView(page, before)
})

test('closing on desktop an area opened in the phone layout leaves the map alone', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Resizes from the phone layout to the desktop one.')
  await page.setViewportSize({ width: 500, height: 800 })
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(6)
  await settled(page)
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(page.getByRole('button', { name: /^Panel height/ })).toHaveCount(0)
  await expect(row(page, /^Chamonix Valley/)).toHaveAttribute('aria-expanded', 'true')
  await settled(page)
  const before = await view(page)
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await expectView(page, before)
})

test('clicking the open area zooms back to it and brings back its row', async ({ page }) => {
  await openManyAreas(page, APART)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await clickLngLat(page, gridPoint(30, APART))
  await expectView(page, { lng: 9 + 6 * APART, lat: 46 + 1.5 * APART, zoom: 10 })
  await settled(page)
  const opened = await view(page)
  await dragMap(page, 50, 30)
  await listScroller(page).evaluate((el) => (el.scrollTop = 0))
  // Past any double click.
  await page.waitForTimeout(600)
  await clickLngLat(page, gridPoint(30, APART))
  await expectView(page, opened)
  await expect(row(page, /^Area 30\D/)).toHaveAttribute('aria-expanded', 'true')
  await expect(row(page, /^Area 30\D/)).toBeInViewport({ ratio: 1 })

  // Already there.
  await page.waitForTimeout(600)
  await clickLngLat(page, gridPoint(30, APART))
  await page.waitForTimeout(500)
  await expectView(page, opened)
  expect(errors).toEqual([])
})

test('zooming to an outline the map already fits does nothing', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?area=chamonix')
  await waitForMapIdle(page)
  await settled(page)
  const framed = await view(page)
  await expect(row(page, /^Chamonix Valley/)).toBeFocused()
  await page.keyboard.press('z')
  await page.waitForTimeout(500)
  await expectView(page, framed)
  expect(errors).toEqual([])
})

test('a double click on an area opens and zooms to it; elsewhere it zooms the map a step', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  const before = await view(page)
  const at = await pagePoint(page, CHAMONIX)
  await doubleClickAt(page, at.x, at.y)
  await expect(row(page, /^Chamonix Valley/)).toHaveAttribute('aria-expanded', 'true')
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(8)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
  await page.goBack()
  await expect(card(page)).toHaveCount(0)
  await expectView(page, before)

  await jumpTo(page, [20, 60], 4)
  const empty = await pagePoint(page, [20, 60])
  await page.waitForTimeout(600)
  await doubleClickAt(page, empty.x, empty.y)
  await expect.poll(async () => (await view(page)).zoom).toBeCloseTo(5, 2)
  await expect(card(page)).toHaveCount(0)
})

test('Z zooms back from the open row or detail, and nowhere else', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  const before = await view(page)
  const chamonix = row(page, /^Chamonix Valley/)
  await chamonix.focus()
  await page.keyboard.press('z')
  await page.waitForTimeout(400)
  expect(await view(page)).toEqual(before)

  await page.keyboard.press('Enter')
  await expect(chamonix).toHaveAttribute('aria-keyshortcuts', 'Z')
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(8)
  await settled(page)
  await jumpTo(page, [5.6, 45], 4)
  await page.keyboard.press('Control+z')
  await row(page, /^Arlberg West/).focus()
  await page.keyboard.press('z')
  await page.waitForTimeout(400)
  expect(await view(page)).toEqual(before)

  await card(page).getByRole('link', { name: 'See the piste map on OpenSkiMap' }).focus()
  await page.keyboard.press('Shift+Z')
  await page.waitForTimeout(400)
  expect(await view(page)).toEqual(before)
  await page.keyboard.press('z')
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(8)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
  await page.keyboard.press('Escape')
  await expectView(page, before)
})

test('Z still zooms after a click on the detail’s text', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(7)
  await settled(page)
  await jumpTo(page, [5.6, 45], 4)
  await card(page).getByText('Les Houches').click()
  await page.keyboard.press('z')
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(7)
})

test('opening on a turned and tilted map keeps it so, and closing brings the view back', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await page.evaluate(() => window.__map.jumpTo({ bearing: 45, pitch: 40 }))
  const facing = () => page.evaluate(() => [window.__map.getBearing(), window.__map.getPitch()].map(Math.round))
  const before = await view(page)
  await row(page, /^Chamonix Valley/).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(7)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
  expect(await facing()).toEqual([45, 40])

  await page.goBack()
  await expectView(page, before)
  expect(await facing()).toEqual([45, 40])
  // For the link to share.
  await expect.poll(() => new URL(page.url()).hash).toMatch(/\/45(\.0)?\/40$/)
  await page.reload()
  await waitForMapIdle(page)
  expect(await facing()).toEqual([45, 40])
})

test('a second click soon after one that closes an area opens nothing, though the map has moved back', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  // Chamonix is high up the map, clear of the area that opens in the middle.
  await jumpTo(page, [6.87, 39.5], 5)
  const at = await pagePoint(page, CHAMONIX)
  await row(page, /^Arlberg West/).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(7)
  await settled(page)
  await clickAt(page, at.x, at.y)
  await expect(card(page)).toHaveCount(0)
  await clickAt(page, at.x, at.y)
  await page.waitForTimeout(400)
  await expect(card(page)).toHaveCount(0)
})

test('closing keeps the row where it was on screen', async ({ page }) => {
  await openManyAreas(page)
  const area = row(page, /^Area 40\D/)
  await area.click()
  await expect.poll(() => rowOffset(page, 'area-40')).toBe(0)
  await listScroller(page).evaluate((el) => (el.scrollTop -= 200))
  const before = (await area.boundingBox())!.y
  await area.click()
  await expect(card(page)).toHaveCount(0)
  await expect(search(page)).toBeVisible()
  expect(Math.abs((await area.boundingBox())!.y - before)).toBeLessThan(2)
})

test('Z typed in the search box with an area open does not zoom', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(7)
  await settled(page)
  await jumpTo(page, [5.6, 45], 4)
  const before = await view(page)
  await search(page).pressSequentially('zz')
  await expect(search(page)).toHaveValue('zz')
  await page.waitForTimeout(400)
  expect(await view(page)).toEqual(before)
})

test('changing between the layouts keeps an area open', async ({ page }) => {
  const sizes = [
    { width: 500, height: 800 },
    { width: 1100, height: 720 },
    { width: 500, height: 800 },
  ]
  await page.setViewportSize(sizes[0]!)
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  for (const size of sizes) {
    await page.setViewportSize(size)
    await expect(card(page)).toHaveCount(1)
    await expect(skiPanel(page)).toBeVisible()
    await expect(row(page, /^Chamonix Valley/)).toBeInViewport({ ratio: 1 })
    expect(areaParam(page)).toBe('chamonix')
  }
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await expect(search(page)).toBeVisible()
})

const sectionNames = (page: Page) => card(page).getByRole('heading', { level: 3 }).allTextContents()

test('the detail groups its facts under headings, in order', async ({ page }) => {
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  expect(await sectionNames(page)).toEqual(['Difficulty', 'Snow and lifts', 'Altitude', 'Villages'])
  await expect(card(page).getByRole('list', { name: 'Piste km by difficulty' }).getByRole('listitem')).toHaveText([
    /^Green\s*5.3 km$/,
    /^Blue\s*20 km$/,
    /^Red\s*45 km$/,
    /^Black\s*42 km$/,
  ])
  await expect(card(page).locator('dl > div')).toHaveText([
    /^Snow reliability \(estimate\)\s*5 \/ 5\s*80.4 of 112.3 km with April snow\s*Glacier terrain$/,
    /^Lifts\s*47$/,
    /^Freeride\s*30.4 km$/,
  ])
  await expect(card(page)).toContainText('Chamonix, Argentière, Les Houches')
  // The row has the vertical and the bar, and the total, which the detail repeats only for April snow.
  await expect(card(page)).not.toContainText(/Good for|2,807 m|not snow depth/)
  await expect(card(page).locator('.bar')).toHaveCount(0)

  await page.keyboard.press('Escape')
  await row(page, /^Arlberg East/).click()
  await expect(card(page)).toContainText('St. Anton')
  await expect(card(page)).not.toContainText(/Freeride|Glacier/)

  await page.keyboard.press('Escape')
  await row(page, /^Unnamed ski area/).click()
  await expect(card(page)).toContainText('No piste altitude data')
  await expect(card(page).locator('dl > div').first()).toHaveText(
    /^Snow reliability \(estimate\)\s*Unknown\s*No April snow data\s*$/,
  )
  expect(await sectionNames(page)).toEqual(['Difficulty', 'Snow and lifts', 'Altitude'])
})

test('a dataset from before the April snow km opens areas without them', async ({ page }) => {
  await page.route('**/data/linked-areas.geojson', async (route) => {
    const fixture = (await (await route.fetch()).json()) as { features: { properties: Record<string, unknown> }[] }
    for (const feature of fixture.features) delete feature.properties.april_snow_km
    await route.fulfill({ json: fixture })
  })
  await page.goto('/?tab=custom')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  await expect(card(page).locator('dl > div').first()).toHaveText(
    /^Snow reliability \(estimate\)\s*5 \/ 5\s*Glacier terrain$/,
  )
  await page.keyboard.press('Escape')
  await row(page, /^Unnamed ski area/).click()
  await expect(card(page).locator('dl > div').first()).toHaveText(/^Snow reliability \(estimate\)\s*Unknown\s*$/)
})

test('the altitude line follows the altitude slider', async ({ page }) => {
  await page.goto('/?tab=custom#map=9/47.1/10.25')
  await waitForMapIdle(page)
  await row(page, /^Arlberg East/).click()
  await expect(card(page)).toContainText('44.5 km of pistes above 2,000 m')
  await setAltitude(page, 3000)
  await expect(card(page)).toContainText('No pistes above 3,000 m')
})

test('the altitude chart highlights only the bands above the altitude, with or without a row', async ({ page }) => {
  await page.goto('/?area=arlberg-east#map=9/47.1/10.25')
  await waitForMapIdle(page)
  const colours = () =>
    card(page)
      .locator('figure li .fill')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor))
  const expectTopTwoHighlighted = async () => {
    const [first, second, third, fourth] = await colours()
    expect(second).toBe(first)
    expect(fourth).toBe(third)
    expect(third).not.toBe(first)
  }
  const borders = () =>
    card(page)
      .locator('figure li')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).borderBottomWidth))
  await expect(row(page, /^Arlberg East/)).toHaveAttribute('aria-expanded', 'true')
  await expectTopTwoHighlighted()
  expect(new Set(await borders())).toEqual(new Set(['0px']))

  await page.goto('/?good_for=expert&area=arlberg-east#map=9/47.1/10.25')
  await waitForMapIdle(page)
  await expect(card(page).getByRole('heading', { name: 'Arlberg East' })).toBeVisible()
  await expectTopTwoHighlighted()
})

test('an area with no graded pistes has no difficulty section', async ({ page }) => {
  await page.route('**/data/linked-areas.geojson', async (route) => {
    const data = (await (await route.fetch()).json()) as { features: { properties: Record<string, unknown> }[] }
    for (const f of data.features) f.properties['piste_km_by_difficulty'] = { green: 0, blue: 0, red: 0, black: 0 }
    await route.fulfill({ json: data })
  })
  await page.goto('/?tab=custom#map=9/47.1/10.25')
  await waitForMapIdle(page)
  await row(page, /^Arlberg East/).click()
  expect(await sectionNames(page)).toEqual(['Snow and lifts', 'Altitude', 'Villages'])
})

test('a map move keeps an open area in place as the rows above it change', async ({ page }) => {
  await openManyAreas(page, 0.04)
  await row(page, /^Area 3\D/).click()
  await expect.poll(async () => (await view(page)).zoom).toBeCloseTo(10, 2)
  await settled(page)
  // On a phone, with the sort in view above the list.
  await listScroller(page).evaluate((el, phone) => (el.scrollTop = phone ? 110 : 100), isPhone(page))
  const before = await rowOffset(page, 'area-3')
  // Off to the right, so the areas in the first column, Area 0 among them, leave the view.
  await dragMap(page, isPhone(page) ? -50 : -300, 0)
  await expect(row(page, /^Area 0\D/)).toHaveCount(0)
  await expect(card(page)).toBeVisible()
  expect(Math.abs((await rowOffset(page, 'area-3')) - before)).toBeLessThan(2)
})

test('a layout change brings an open area far down the list to its top', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 720 })
  await openManyAreas(page)
  await row(page, /^Area 40\D/).click()
  for (const width of [500, 1100]) {
    await page.setViewportSize({ width, height: 720 })
    await expect(row(page, /^Area 40\D/)).toHaveAttribute('aria-expanded', 'true')
    await expect.poll(() => rowOffset(page, 'area-40')).toBe(0)
  }
})

test('raising the sheet leaves the controls in view after scrolling up to them', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only a phone has the sheet.')
  await openManyAreas(page)
  // Far down, where its focus must not pull the scroll back.
  await row(page, /^Area 20\D/).tap()
  await listScroller(page).evaluate((el) => (el.scrollTop = 0))
  const grabber = page.getByRole('button', { name: /^Panel height/ })
  await grabber.tap()
  await expect(grabber).toHaveAccessibleName('Panel height: full')
  await page.waitForTimeout(400)
  expect(await listScroll(page)).toBe(0)
})

test('lowering and raising the sheet with the filters open keeps the place in the detail', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only a phone has the sheet.')
  await openManyAreas(page)
  await expandFilter(page, 'Size')
  await row(page, /^Area 5\D/).tap()
  await raiseSheet(page)
  await listScroller(page).evaluate((el) => (el.scrollTop += 100))
  // The detail, as its row sticks to the top.
  const place = async () => (await card(page).boundingBox())!.y - (await listScroller(page).boundingBox())!.y
  const before = await place()
  const grabber = page.getByRole('button', { name: /^Panel height/ })
  const size = page.getByRole('button', { name: /^Size/ })
  await expect(size).toBeVisible()
  await grabber.tap()
  await expect(size).toBeHidden()
  await page.waitForTimeout(400)
  expect(Math.abs((await place()) - before)).toBeLessThan(2)
  while (!(await size.isVisible())) await grabber.tap()
  await page.waitForTimeout(400)
  expect(Math.abs((await place()) - before)).toBeLessThan(2)

  // The same with nothing open.
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await listScroller(page).evaluate((el) => (el.scrollTop = 1500))
  const offset = await rowOffset(page, 'area-20')
  await grabber.tap()
  await expect(size).toBeHidden()
  await page.waitForTimeout(400)
  expect(Math.abs((await rowOffset(page, 'area-20')) - offset)).toBeLessThan(2)
})

test('lowering the sheet with the filters partly in view keeps the place in the list', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only a phone has the sheet.')
  await openManyAreas(page)
  await expandFilter(page, 'Size')
  const size = page.getByRole('button', { name: /^Size/ })
  await row(page, /^Area 0\D/).tap()
  await raiseSheet(page)
  await listScroller(page).evaluate((el) => {
    // Leaves the last of the filters showing.
    const list = el.querySelector('.results')!
    el.scrollTop += list.getBoundingClientRect().top - el.getBoundingClientRect().top - 30
  })
  const before = await rowOffset(page, 'area-0')
  expect(before).toBeGreaterThan(30)
  await page.getByRole('button', { name: /^Panel height/ }).tap()
  await expect(size).toBeHidden()
  await page.waitForTimeout(400)
  expect(Math.abs((await rowOffset(page, 'area-0')) - before)).toBeLessThan(2)
})

test('a map move leaves the controls in view when the open area is below them, off screen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only a phone scrolls the controls with the list.')
  await openManyAreas(page)
  await row(page, /^Area 10\D/).tap()
  await listScroller(page).evaluate((el) => (el.scrollTop = 0))
  await dragMap(page, -90, 0)
  await expect(row(page, /^Area 0\D/)).toHaveCount(0)
  await dragMap(page, 90, 0)
  await expect(row(page, /^Area 0\D/)).toHaveCount(1)
  expect(await listScroll(page)).toBe(0)
})
