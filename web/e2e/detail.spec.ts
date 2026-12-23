import { expect, test, type Page } from '@playwright/test'
import {
  card,
  chamonixBounds,
  clickLngLat,
  expectFramedBesidePanel,
  expectView,
  heading,
  jumpTo,
  outlineIds,
  row,
  settled,
  stubTiles,
  view,
  waitForMapIdle,
} from './helpers'

test.skip(({ isMobile }) => isMobile, 'On a phone the detail covers the sheet, which smoke and sheet.spec.ts cover.')
test.beforeEach(({ page }) => stubTiles(page))

const search = (page: Page) => page.getByRole('searchbox', { name: 'Search areas and villages' })
const zoomButton = (page: Page) => card(page).getByRole('button', { name: 'Zoom to area' })
const areaParam = (page: Page) => new URL(page.url()).searchParams.get('area')

const rowIds = (page: Page) =>
  page.locator('[data-area-id]').evaluateAll((els) => els.map((el) => el.getAttribute('data-area-id')))

// How far a row sits below the top of the visible list.
const rowOffset = (page: Page, id: string) =>
  page.locator(`[data-area-id="${id}"]`).evaluate((el) => {
    const list = el.closest('.scroll')!
    return Math.round(el.getBoundingClientRect().top - list.getBoundingClientRect().top)
  })

const listScroll = (page: Page) => page.locator('.results .scroll').evaluate((el) => el.scrollTop)

// A real drag, which the app tells apart from its own map moves.
const dragMap = async (page: Page, dx: number, dy: number) => {
  await page.mouse.move(900, 400)
  await page.mouse.down()
  await page.mouse.move(900 + dx / 2, 400 + dy / 2, { steps: 4 })
  await page.mouse.move(900 + dx, 400 + dy, { steps: 4 })
  // Holding still first leaves no inertia.
  await page.waitForTimeout(200)
  await page.mouse.up()
  await settled(page)
}

const gridPoint = (i: number): [number, number] => [9 + (i % 12) * 0.2, 46 + Math.floor(i / 12) * 0.15]

// 120 areas in a grid, largest first, so the last 20 have no row.
const routeManyAreas = (page: Page) =>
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
        piste_km_by_band: { '2000': 136.9, '2250': 104.2 },
      },
      geometry: { type: 'Point', coordinates: gridPoint(i) },
    }))
    await route.fulfill({ json: { type: 'FeatureCollection', features } })
  })

const openManyAreas = async (page: Page) => {
  await routeManyAreas(page)
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.1, 46.7], 7.5)
  await expect(heading(page)).toHaveText('120 in map view of 120 matching')
}

test('rows open in turn under themselves, without moving the map or the list', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  const before = await view(page)
  const ids = await rowIds(page)
  expect(ids).toHaveLength(4)

  const west = row(page, /^Arlberg West/)
  const chamonix = row(page, /^Chamonix Valley/)
  await expect(west).toHaveAttribute('aria-expanded', 'false')
  await west.click()
  await expect(west).toHaveAttribute('aria-expanded', 'true')
  await expect(west).toBeFocused()
  await expect(card(page)).toHaveCount(1)
  // The row already has the name and countries, and closes the detail.
  await expect(card(page).getByRole('heading', { name: 'Arlberg West' })).toHaveCount(0)
  await expect(card(page).getByRole('button', { name: /Close|Back to results/ })).toHaveCount(0)
  expect(areaParam(page)).toBe('arlberg-west')
  await expect.poll(() => outlineIds(page)).toContain('arlberg-west')

  await chamonix.click()
  await expect(chamonix).toHaveAttribute('aria-expanded', 'true')
  await expect(west).toHaveAttribute('aria-expanded', 'false')
  await expect(card(page)).toHaveCount(1)
  await expect(card(page)).toContainText(/Above 2,000 m\s*77.8 km/)
  expect(areaParam(page)).toBe('chamonix')
  await settled(page)
  expect(await view(page)).toEqual(before)
  expect(await rowIds(page)).toEqual(ids)

  // The second area replaced the first one's history entry.
  await page.goBack()
  await expect(card(page)).toHaveCount(0)
  expect(areaParam(page)).toBeNull()
  await expect(chamonix).toBeFocused()
  await expectView(page, before)
})

test('Enter opens and closes a row, and Escape closes it', async ({ page }) => {
  await page.goto('/')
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
  await expect(zoomButton(page)).toBeFocused()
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

  await card(page).hover()
  const scrolled = await listScroll(page)
  await page.mouse.wheel(0, 150)
  await expect.poll(() => listScroll(page)).toBe(scrolled + 150)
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

test('a pin opens its row, scrolled into sight and focused', async ({ page }) => {
  await openManyAreas(page)
  const before = await view(page)
  await clickLngLat(page, gridPoint(70))
  const opened = row(page, /^Area 70\D/)
  await expect(opened).toHaveAttribute('aria-expanded', 'true')
  await expect(opened).toBeFocused()
  await expect.poll(() => rowOffset(page, 'area-70')).toBe(0)
  expect(await view(page)).toEqual(before)
})

test('an area past the row limit opens above the list, which keeps its place', async ({ page }) => {
  await openManyAreas(page)
  await row(page, /^Area 50\D/).scrollIntoViewIfNeeded()
  const scrolled = await listScroll(page)
  expect(scrolled).toBeGreaterThan(0)

  await clickLngLat(page, gridPoint(110))
  await expect(card(page).getByRole('heading', { name: 'Area 110' })).toBeFocused()
  await expect(row(page, /^Area 110\D/)).toHaveCount(0)
  const above = await card(page).boundingBox()
  const list = await page.locator('.results .scroll').boundingBox()
  expect(above!.y + above!.height).toBeLessThanOrEqual(list!.y + 1)
  expect(list!.height).toBeGreaterThan(50)

  await card(page).getByRole('button', { name: 'Close' }).click()
  await expect(card(page)).toHaveCount(0)
  expect(await listScroll(page)).toBe(scrolled)
})

test('an open area moves above the list when it stops matching, and back', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await row(page, /^Arlberg East/).click()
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
  await page.goto('/#map=4/45/5.6')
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

test('a search result out of view pans to its pin, and the list waits for the user to move the map', async ({
  page,
}) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  const before = await view(page)
  await search(page).fill('argentiere')
  await page.keyboard.press('Enter')
  await expect(card(page).getByRole('heading', { name: 'Chamonix Valley' })).toBeFocused()
  await expectView(page, { lng: 6.87, lat: 45.92, zoom: before.zoom })
  expect(await rowIds(page)).toEqual(['arlberg-west', 'arlberg-east'])

  // A row from the held list still leaves the list as it is, and pans back to its pin.
  await row(page, /^Arlberg East/).click()
  await expectView(page, { lng: 10.3, lat: 47.1, zoom: before.zoom })
  expect(await rowIds(page)).toEqual(['arlberg-west', 'arlberg-east'])

  await search(page).fill('argentiere')
  await page.keyboard.press('Enter')
  await expectView(page, { lng: 6.87, lat: 45.92, zoom: before.zoom })
  await dragMap(page, 60, 30)
  await expect.poll(() => rowIds(page)).toEqual(['chamonix'])
  await expect(row(page, /^Chamonix Valley/)).toHaveAttribute('aria-expanded', 'true')
  await expect(card(page)).toHaveCount(1)

  const moved = await view(page)
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await settled(page)
  await expectView(page, moved)
})

test('Zoom to area frames the outline, and closing goes back to the view before it', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  const before = await view(page)
  await row(page, /^Chamonix Valley/).click()
  await zoomButton(page).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(8)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
  await expect.poll(() => rowIds(page)).toEqual(['chamonix'])

  await row(page, /^Chamonix Valley/).click()
  await expect(card(page)).toHaveCount(0)
  await expectView(page, before)
  await expect.poll(() => rowIds(page)).toHaveLength(4)
})

test('closing after Zoom to area leaves the map where the user moved it', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  await zoomButton(page).click()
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

  // Forward opens it again, still without moving the map.
  await page.goForward()
  await expect(card(page)).toHaveCount(1)
  await page.waitForTimeout(500)
  expect(await view(page)).toEqual(moved)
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
  expect(new URL(page.url()).search).toBe('')
  await expectView(page, framed)
})

test('without outlines Zoom to area centres the area', async ({ page }) => {
  await page.route('**/data/outlines.geojson', (route) => route.fulfill({ status: 404 }))
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  await zoomButton(page).click()
  await expectView(page, { lng: 6.87, lat: 45.92, zoom: 10 })
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('a single notch of the mouse wheel counts as the user moving the map', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  await zoomButton(page).click()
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

test('searching for the open area brings back its row and the focus', async ({ page }) => {
  await openManyAreas(page)
  await row(page, /^Area 40\D/).click()
  await expect.poll(() => rowOffset(page, 'area-40')).toBe(0)
  await page.locator('.results .scroll').evaluate((el) => (el.scrollTop = 0))
  await search(page).fill('Area 40')
  await page.keyboard.press('Enter')
  await expect(row(page, /^Area 40\D/)).toBeFocused()
  await expect.poll(() => rowOffset(page, 'area-40')).toBe(0)
})

test('an area opened while the map moves holds its list, or the one the map settles on if it has no row', async ({
  page,
}) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  // Ends on a view with all four areas.
  const zoomOut = () =>
    page.evaluate(() => void window.__map.easeTo({ center: [5.6, 45], zoom: 4, duration: 1500 }))
  await zoomOut()
  await row(page, /^Arlberg East/).click()
  await settled(page)
  expect(await rowIds(page)).toEqual(['arlberg-west', 'arlberg-east'])
  await page.keyboard.press('Escape')
  await expect.poll(() => rowIds(page)).toHaveLength(4)

  await jumpTo(page, [10.25, 47.1], 9)
  await expect.poll(() => rowIds(page)).toHaveLength(2)
  await search(page).fill('argentiere')
  await zoomOut()
  await page.keyboard.press('Enter')
  await expect.poll(() => rowIds(page)).toHaveLength(4)
  // Then holds it.
  await settled(page)
  await jumpTo(page, [10.25, 47.1], 9)
  expect(await rowIds(page)).toHaveLength(4)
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

test('Zoom to area pressed during a pan returns to where the pan was going', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await search(page).fill('argentiere')
  await page.keyboard.press('Enter')
  await zoomButton(page).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(9.5)
  await settled(page)
  await page.keyboard.press('Escape')
  await expectView(page, { lng: 6.87, lat: 45.92, zoom: 9 })
})

test('closing on desktop an area opened in the phone layout leaves the map alone', async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 800 })
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(6)
  await settled(page)
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(row(page, /^Chamonix Valley/)).toHaveAttribute('aria-expanded', 'true')
  await settled(page)
  const before = await view(page)
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await expectView(page, before)
})
