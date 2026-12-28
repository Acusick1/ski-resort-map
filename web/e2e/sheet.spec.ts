import { expect, test, type Page } from '@playwright/test'
import {
  card,
  CHAMONIX,
  chamonixBounds,
  clickLngLat,
  doubleClickAt,
  slowDoubleTapAt,
  credits,
  DATA,
  expandFilter,
  expectFramedBesidePanel,
  filterRow,
  filtersHeading,
  filtersSection,
  heading,
  holdData,
  jumpTo,
  moveTo,
  listScroller,
  pagePoint,
  row,
  rowOffset,
  settled,
  skiPanel,
  stubTiles,
  view,
  waitForMapIdle,
} from './helpers'

test.skip(({ isMobile }) => !isMobile, 'The bottom sheet is the phone layout.')
test.use({ viewport: { width: 375, height: 812 } })
test.beforeEach(({ page }) => stubTiles(page))

const HEIGHTS = { peek: 189, half: 406, full: 747 }

const grabber = (page: Page) => page.getByRole('button', { name: /^Panel height/ })
const searchBox = (page: Page) => page.getByRole('searchbox', { name: 'Search areas and villages' })

const expectSnap = async (page: Page, snap: keyof typeof HEIGHTS) => {
  await expect(grabber(page)).toHaveAccessibleName(`Panel height: ${snap}`)
  await expect.poll(async () => (await skiPanel(page).boundingBox())?.height).toBe(HEIGHTS[snap])
}

const dragFrom = async (page: Page, x: number, y: number, toY: number) => {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, toY, { steps: 5 })
  await page.mouse.up()
}

// Drags the header until the sheet's top edge is near `height` above the bottom of the screen.
const dragTo = async (page: Page, height: number) => {
  const box = await skiPanel(page).boundingBox()
  if (!box) throw new Error('sheet not visible')
  await dragFrom(page, 100, box.y + 30, 812 - height + 30)
}

const load = async (page: Page, url = '/?tab=custom') => {
  await page.goto(url)
  await waitForMapIdle(page)
}

test('tapping the grabber cycles half, full, peek', async ({ page }) => {
  await load(page)
  await expectSnap(page, 'half')
  await grabber(page).tap()
  await expectSnap(page, 'full')
  await grabber(page).tap()
  await expectSnap(page, 'peek')
  await grabber(page).tap()
  await expectSnap(page, 'half')
})

test('Enter and Space on the grabber cycle the snap points, also after a drag', async ({ page }) => {
  await load(page)
  await dragTo(page, 200)
  await expectSnap(page, 'peek')
  await grabber(page).focus()
  await page.keyboard.press('Enter')
  await expectSnap(page, 'half')
  await page.keyboard.press('Space')
  await expectSnap(page, 'full')
})

test('dragging the header snaps to the nearest point', async ({ page }) => {
  await load(page)
  await dragTo(page, 650)
  await expectSnap(page, 'full')
  await dragTo(page, 450)
  await expectSnap(page, 'half')
  await dragTo(page, 230)
  await expectSnap(page, 'peek')
  // A short drag goes back.
  await dragTo(page, 250)
  await expectSnap(page, 'peek')
})

test('dragging the list or the map leaves the sheet where it is', async ({ page }) => {
  await load(page)
  await jumpTo(page, [5.6, 45], 4)
  const box = await row(page, /^Arlberg West/).boundingBox()
  if (!box) throw new Error('row not visible')
  await dragFrom(page, box.x + 50, box.y + 20, box.y - 200)
  await expectSnap(page, 'half')

  const before = await view(page)
  await dragFrom(page, 180, 300, 200)
  await settled(page)
  await expectSnap(page, 'half')
  expect((await view(page)).lat).toBeLessThan(before.lat)
})

test('peek shows the count, search and the collapsed filters', async ({ page }) => {
  await load(page, '/?good_for=expert')
  await expect(filtersHeading(page)).toHaveAttribute('aria-expanded', 'false')
  await dragTo(page, HEIGHTS.peek)
  await expectSnap(page, 'peek')
  await expect(heading(page)).toBeInViewport({ ratio: 1 })
  await expect(searchBox(page)).toBeInViewport({ ratio: 1 })
  await expect(filtersHeading(page)).toBeInViewport({ ratio: 1 })
  await expect(filtersHeading(page)).toHaveText(/Expert/)
  await page.getByRole('button', { name: 'Clear all' }).tap()
  await expect(filtersHeading(page)).toHaveText(/None set/)
  await expectSnap(page, 'peek')
})

test('opening the filters raises the sheet to full, and collapsing them goes to half', async ({ page }) => {
  await load(page)
  await dragTo(page, HEIGHTS.peek)
  await expectSnap(page, 'peek')
  await filtersHeading(page).tap()
  await expectSnap(page, 'full')
  await expect(filterRow(page, 'Country')).toBeInViewport({ ratio: 1 })
  await filtersHeading(page).tap()
  await expectSnap(page, 'half')
  await expect(filterRow(page, 'Country')).toBeHidden()
})

test('open filters show only at full, and come back with their row expanded', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await load(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await expandFilter(page, 'Size')
  const size = filterRow(page, 'Size')
  await expect(grabber(page)).toHaveAccessibleName('Panel height: full')
  await expect(size).toBeInViewport({ ratio: 1 })

  // Half has no room for the rows.
  await dragFrom(page, 100, (await skiPanel(page).boundingBox())!.y + 30, 360)
  await expect(grabber(page)).toHaveAccessibleName('Panel height: half')
  await expect(filtersHeading(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(filtersHeading(page)).toHaveText(/None set/)
  await expect(size).toBeHidden()

  await filtersHeading(page).tap()
  await expect(grabber(page)).toHaveAccessibleName('Panel height: full')
  await expect(size).toHaveAttribute('aria-expanded', 'true')
  await expect(size).toBeInViewport({ ratio: 1 })
})

test('tabbing into the list at peek raises the sheet to half', async ({ page }) => {
  await load(page)
  await jumpTo(page, [5.6, 45], 4)
  await dragTo(page, HEIGHTS.peek)
  await filtersHeading(page).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expectSnap(page, 'half')
  await expect(row(page, /^Arlberg West/)).toBeFocused()
  await expect(row(page, /^Arlberg West/)).toBeInViewport({ ratio: 1 })
})

test('search expands to full, and picking a result goes to half', async ({ page }) => {
  await load(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await searchBox(page).tap()
  await expectSnap(page, 'full')
  // Leaving full by the header drops the keyboard, so tapping the box expands again.
  await dragTo(page, 200)
  await expectSnap(page, 'peek')
  await expect(searchBox(page)).not.toBeFocused()
  await searchBox(page).tap()
  await expectSnap(page, 'full')

  await searchBox(page).fill('argentiere')
  await page.keyboard.press('Enter')
  await expect(row(page, /^Chamonix Valley/)).toHaveAttribute('aria-expanded', 'true')
  await expectSnap(page, 'half')
  await settled(page)

  // Closing doesn't refocus the search box, which would expand the sheet again.
  await row(page, /^Chamonix Valley/).tap()
  await expect(card(page)).toBeHidden()
  await expect(searchBox(page)).toBeVisible()
  await expectSnap(page, 'half')
})

test('dropping to peek collapses the filters', async ({ page }) => {
  await load(page)
  await expandFilter(page, 'Size')
  await expectSnap(page, 'full')
  await grabber(page).tap()
  await expectSnap(page, 'peek')
  await expect(filtersHeading(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(filtersHeading(page)).toBeInViewport({ ratio: 1 })
  await expect(searchBox(page)).toBeInViewport({ ratio: 1 })
})

test('search results hide when the sheet leaves full, and come back with it', async ({ page }) => {
  await load(page)
  await searchBox(page).tap()
  await searchBox(page).fill('argentiere')
  const result = page.getByRole('button', { name: /Argentière.*Chamonix Valley/ })
  await expect(result).toBeVisible()
  await grabber(page).tap()
  await expectSnap(page, 'peek')
  await expect(result).toBeHidden()
  await searchBox(page).tap()
  await expect(result).toBeVisible()
})

test('going full while the map moves holds the view it ends on', async ({ page }) => {
  await load(page)
  await jumpTo(page, [6.87, 45.92], 9)
  await expect(heading(page)).toHaveText('1 in map view of 4 matching')
  await page.evaluate(() => void window.__map.easeTo({ center: [10.25, 47.1], duration: 1500 }))
  await searchBox(page).tap()
  await expectSnap(page, 'full')
  await expect(heading(page)).toHaveText('2 in map view of 4 matching')
  await jumpTo(page, [6.87, 45.92], 9)
  await expect(heading(page)).toHaveText('2 in map view of 4 matching')
})

test('moving the sheet while the map flies to an area still frames it', async ({ page }) => {
  await load(page)
  await jumpTo(page, [20, 60], 6)
  await searchBox(page).fill('argentiere')
  await page.keyboard.press('Enter')
  await expect(card(page).getByRole('heading', { name: 'Chamonix Valley' })).toBeFocused()
  await page.waitForFunction(() => window.__map.isMoving())
  await grabber(page).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expectSnap(page, 'peek')
  await settled(page)
  const at = await page.evaluate(() => window.__map.project([6.87, 45.92]))
  expect(at.x).toBeGreaterThan(0)
  expect(at.x).toBeLessThan(375)
  expect(at.y).toBeGreaterThan(0)
  expect(at.y).toBeLessThan(812 - HEIGHTS.peek)
  expect((await view(page)).zoom).toBeGreaterThan(8)
})

test('a sheet already full when the data loads holds the first scope', async ({ page }) => {
  const release = await holdData(page)
  await page.goto('/?tab=custom#map=9/47.1/10.25')
  await searchBox(page).tap()
  await expectSnap(page, 'full')
  release()
  await waitForMapIdle(page)
  await expect(heading(page)).toHaveText('2 in map view of 4 matching')
  await jumpTo(page, [6.87, 45.92], 9)
  await expect(heading(page)).toHaveText('2 in map view of 4 matching')
})

test('a link to an area brings a sheet raised during the load back to half', async ({ page }) => {
  const release = await holdData(page)
  await page.goto('/?area=chamonix')
  await searchBox(page).tap()
  await expectSnap(page, 'full')
  release()
  await expect(row(page, /^Chamonix Valley/)).toBeFocused()
  await expectSnap(page, 'half')
  await expect.poll(() => rowOffset(page, 'chamonix')).toBe(0)
})

test('the search, filters and sort are above an open area, and work from there', async ({ page }) => {
  await load(page, '/?good_for=expert&sort=name')
  await jumpTo(page, [6.87, 45.92], 8)
  const controls = [searchBox(page), filtersHeading(page), page.getByLabel('Sort')]
  const chamonix = row(page, /^Chamonix Valley/)
  const close = {
    row: () => chamonix.tap(),
    escape: () => page.keyboard.press('Escape'),
    back: () => page.goBack(),
  }
  for (const how of ['row', 'escape', 'back'] as const) {
    await chamonix.tap()
    await expect(card(page)).toBeVisible()
    await expect.poll(() => rowOffset(page, 'chamonix')).toBe(0)
    for (const control of controls) await expect(control).not.toBeInViewport()
    await expect(heading(page)).toBeInViewport()
    await expect(grabber(page)).toBeInViewport()
    await expectSnap(page, 'half')

    await listScroller(page).evaluate((el) => (el.scrollTop = 0))
    for (const control of controls) await expect(control).toBeInViewport({ ratio: 1 })
    const before = await rowOffset(page, 'chamonix')
    await close[how]()
    await expect(card(page)).toBeHidden()
    expect(await rowOffset(page, 'chamonix')).toBe(before)
  }

  await chamonix.tap()
  await listScroller(page).evaluate((el) => (el.scrollTop = 0))
  await filtersHeading(page).tap()
  await expectSnap(page, 'full')
  await expect(card(page)).toBeVisible()
  await expect(filterRow(page, 'Country')).toBeInViewport({ ratio: 1 })
})

test('changing the sort or a filter with an area open leaves the control where it is', async ({ page }) => {
  await load(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Arlberg West/).tap()
  await listScroller(page).evaluate((el) => (el.scrollTop = 0))
  // Moves the open area from the first row to the last.
  await page.getByLabel('Sort').selectOption('vertical')
  await expect(page.locator('[data-area-id]').first()).toHaveAttribute('data-area-id', 'chamonix')
  await expect(page.getByLabel('Sort')).toBeInViewport({ ratio: 1 })
  expect(await listScroller(page).evaluate((el) => el.scrollTop)).toBe(0)

  await filtersHeading(page).tap()
  const beginner = page.getByRole('button', { name: 'Beginner', exact: true })
  for (const listed of [false, true]) {
    await beginner.tap()
    await expect(row(page, /^Arlberg West/)).toHaveCount(listed ? 1 : 0)
    await expect(card(page)).toBeVisible()
    await expect(beginner).toBeInViewport({ ratio: 1 })
  }
})

test('dismissing the search with the filters and an area open rests at peek', async ({ page }) => {
  await load(page)
  await jumpTo(page, [5.6, 45], 4)
  await expandFilter(page, 'Size')
  const west = row(page, /^Arlberg West/)
  await west.tap()
  await expectSnap(page, 'half')
  await settled(page)
  await listScroller(page).evaluate((el) => (el.scrollTop = 0))
  await searchBox(page).tap()
  await searchBox(page).pressSequentially('a')
  await expectSnap(page, 'full')
  await dragTo(page, HEIGHTS.peek)
  await expectSnap(page, 'peek')
  await page.waitForTimeout(400)
  await expectSnap(page, 'peek')
  await expect(west).not.toBeFocused()
})

test('a resize after opening a link leaves the scroll alone', async ({ page }) => {
  // Late enough that the sheet is already at rest.
  const release = await holdData(page)
  await page.goto('/?area=chamonix#map=4/45/5.6')
  await expectSnap(page, 'half')
  await page.waitForTimeout(300)
  release()
  await expect.poll(() => rowOffset(page, 'chamonix')).toBe(0)
  await settled(page)
  await listScroller(page).evaluate((el) => (el.scrollTop = 0))
  await page.setViewportSize({ width: 375, height: 740 })
  await page.waitForTimeout(500)
  expect(await listScroller(page).evaluate((el) => el.scrollTop)).toBe(0)
})

test('a search result in a short list goes to the top once the sheet is at half', async ({ page }) => {
  await load(page, '/?country=ES')
  await jumpTo(page, [0.9, 42.7], 8)
  await expect(heading(page)).toHaveText(/^1 in map view/)
  await searchBox(page).tap()
  await expectSnap(page, 'full')
  await searchBox(page).fill('arlberg west')
  await page.keyboard.press('Enter')
  await expectSnap(page, 'half')
  await expect(card(page)).toBeVisible()
  const top = (await listScroller(page).boundingBox())!.y
  await expect.poll(async () => Math.abs((await card(page).boundingBox())!.y - top)).toBeLessThan(2)
})

test('a row opened at full lowers the sheet to show the map, and the filters come back with full', async ({ page }) => {
  await load(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await expandFilter(page, 'Size')
  await expectSnap(page, 'full')
  await row(page, /^Arlberg East/).tap()
  await expect(card(page)).toBeVisible()
  await expectSnap(page, 'half')
  await row(page, /^Arlberg East/).tap()
  await expect(card(page)).toBeHidden()
  await grabber(page).tap()
  await expectSnap(page, 'full')
  await expect(filterRow(page, 'Size')).toHaveAttribute('aria-expanded', 'true')
})

test('an area opened at peek raises the sheet to half and stays in sight', async ({ page }) => {
  await load(page)
  await dragTo(page, HEIGHTS.peek)
  await expectSnap(page, 'peek')
  await settled(page)
  await jumpTo(page, CHAMONIX, 8)
  // Near the top, where raising the sheet would push it off the map.
  await moveTo(page, CHAMONIX, 187, 60)
  await clickLngLat(page, CHAMONIX)
  await expect(card(page)).toBeVisible()
  await expectSnap(page, 'half')
  await expect.poll(() => rowOffset(page, 'chamonix')).toBe(0)
  const y = () => page.evaluate((c) => (window.__map.isMoving() ? -1 : window.__map.project(c).y), CHAMONIX)
  await expect.poll(y).toBeGreaterThan(0)
  expect(await y()).toBeLessThan(812 - HEIGHTS.half)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
})

test('a double tap on an area at peek zooms to it, though the first tap moves the map', async ({ page }) => {
  await load(page)
  await dragTo(page, HEIGHTS.peek)
  await expectSnap(page, 'peek')
  await settled(page)
  await jumpTo(page, [5.6, 45], 4)
  const at = await pagePoint(page, CHAMONIX)
  await slowDoubleTapAt(page, at.x, at.y, () => page.waitForTimeout(250))
  await expect(row(page, /^Chamonix Valley/)).toHaveAttribute('aria-expanded', 'true')
  await expectSnap(page, 'half')
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(7)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
})

for (const [what, y] of [
  ['the grabber', 430],
  ['the open row', 480],
  ['the detail', 550],
] as const) {
  test(`a double tap at peek zooms though the sheet rises under it, to ${what}`, async ({ page }) => {
    await load(page)
    await dragTo(page, HEIGHTS.peek)
    await expectSnap(page, 'peek')
    await settled(page)
    await jumpTo(page, CHAMONIX, 5)
    await moveTo(page, CHAMONIX, 187, y)
    const at = await pagePoint(page, CHAMONIX)
    const sheetIsUp = () =>
      expect.poll(async () => (await skiPanel(page).boundingBox())!.height, { intervals: [10] }).toBe(HEIGHTS.half)
    await slowDoubleTapAt(page, at.x, at.y, sheetIsUp)
    await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(7)
    await expectFramedBesidePanel(page, await chamonixBounds(page))
    await expectSnap(page, 'half')
    await expect(row(page, /^Chamonix Valley/)).toHaveAttribute('aria-expanded', 'true')
  })
}

test('an area tapped a while ago has no say in a double tap on the sheet', async ({ page }) => {
  await load(page)
  await dragTo(page, HEIGHTS.peek)
  await settled(page)
  await jumpTo(page, CHAMONIX, 5)
  await moveTo(page, CHAMONIX, 187, 430)
  const at = await pagePoint(page, CHAMONIX)
  await page.touchscreen.tap(at.x, at.y)
  await expectSnap(page, 'half')
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(7)
  await settled(page)
  // Away from it, where zooming to it would show. Closing it would also come back to this zoom.
  await jumpTo(page, CHAMONIX, 5)
  await page.waitForTimeout(700)
  // On the grabber: from half to full, then to peek.
  await doubleClickAt(page, at.x, at.y)
  await expect(grabber(page)).not.toHaveAccessibleName('Panel height: half')
  await page.waitForTimeout(400)
  expect((await view(page)).zoom).toBeCloseTo(5, 5)
})

test('a double tap on the grabber that ends on the map does not reopen a closed area', async ({ page }) => {
  await load(page)
  await jumpTo(page, [5.6, 45], 4)
  await clickLngLat(page, CHAMONIX)
  await expect(card(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(card(page)).toBeHidden()
  await grabber(page).tap()
  await expectSnap(page, 'full')
  // Nothing on the map for the second tap to hit.
  await jumpTo(page, [20, 60], 6)
  await page.waitForTimeout(700)
  const box = (await grabber(page).boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + 10]
  await page.touchscreen.tap(x, y)
  await expect.poll(async () => (await skiPanel(page).boundingBox())!.y, { intervals: [10] }).toBeGreaterThan(y + 5)
  await page.touchscreen.tap(x, y)
  await expectSnap(page, 'peek')
  await page.waitForTimeout(400)
  await expect(card(page)).toBeHidden()
})

test('raising the sheet keeps the place in the detail after a tap on its text', async ({ page }) => {
  await load(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).tap()
  const list = listScroller(page)
  await list.evaluate((el) => (el.scrollTop += 150))
  await card(page).getByText(/^Summit/).tap()
  const scrolled = await list.evaluate((el) => el.scrollTop)
  expect(scrolled).toBeGreaterThan(150)
  await grabber(page).tap()
  await expectSnap(page, 'full')
  await page.waitForTimeout(300)
  const most = await list.evaluate((el) => el.scrollHeight - el.clientHeight)
  expect(await list.evaluate((el) => el.scrollTop)).toBeCloseTo(Math.min(scrolled, most), 0)
})

test('Z at full lowers the sheet to half, framing the area above it', async ({ page }) => {
  await load(page)
  await jumpTo(page, [5.6, 45], 4)
  await grabber(page).tap()
  await expectSnap(page, 'full')
  await row(page, /^Chamonix Valley/).tap()
  await page.keyboard.press('z')
  await expectSnap(page, 'half')
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(7)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
})

test('the in-view count leaves out what the sheet covers at peek and half', async ({ page }) => {
  await load(page)
  // Chamonix at y = 500: under a half sheet, above a peek one.
  await jumpTo(page, [6.87, 45.92], 8)
  await page.evaluate(() => {
    const map = window.__map
    map.panBy([0, map.project([6.87, 45.92]).y - 500], { animate: false })
  })
  await expect(heading(page)).toHaveText('0 in map view of 4 matching')
  const y = () => page.evaluate(() => window.__map.project([6.87, 45.92]).y)
  await dragTo(page, HEIGHTS.peek)
  await expectSnap(page, 'peek')
  // The map's centre moves down with the sheet, so the area does too; it stays above the peek sheet.
  await expect.poll(async () => Math.round(await y())).toBe(609)
  await expect(heading(page)).toHaveText('1 in map view of 4 matching')
})

test('at full the list keeps its scope, while filters still apply', async ({ page }) => {
  await load(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await expect(heading(page)).toHaveText('2 in map view of 4 matching')
  const before = await view(page)
  await grabber(page).tap()
  await expectSnap(page, 'full')
  await expect(heading(page)).toHaveText('2 in map view of 4 matching')
  await settled(page)
  expect(await view(page)).toEqual(before)

  // Panning the strip of map above the sheet doesn't change the list.
  await jumpTo(page, [6.87, 45.92], 9)
  await expect(heading(page)).toHaveText('2 in map view of 4 matching')

  await filtersHeading(page).tap()
  await page.getByRole('button', { name: 'Expert', exact: true }).tap()
  await expect(heading(page)).toHaveText('1 in map view of 2 matching')

  await dragTo(page, 406)
  await expectSnap(page, 'half')
  await expect(heading(page)).toHaveText('1 in map view of 2 matching')
  await expect(row(page, /^Chamonix Valley/)).toHaveCount(1)
})

test('closing an area at full lists the restored view', async ({ page }) => {
  await load(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await row(page, /^Arlberg East/).tap()
  await page.keyboard.press('z')
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(9.5)
  await settled(page)
  await grabber(page).tap()
  await expectSnap(page, 'full')
  await jumpTo(page, CHAMONIX, 9)
  await row(page, /^Arlberg East/).tap()
  await expect(heading(page)).toHaveText('2 in map view of 4 matching')
})

test('the credits sit above the sheet at every snap point', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await load(page)
  for (const snap of ['half', 'full', 'peek']) {
    await expect(grabber(page)).toHaveAccessibleName(`Panel height: ${snap}`)
    await expect(async () => {
      const top = (await skiPanel(page).boundingBox())!.y
      const box = (await credits(page).boundingBox())!
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.y + box.height).toBeLessThanOrEqual(top)
      // The map's whole width is theirs.
      expect(box.x).toBeLessThanOrEqual(10)
    }).toPass({ timeout: 3000 })
    await expect(credits(page).getByRole('link', { name: 'OpenSkiMap' })).toBeInViewport({ ratio: 1 })
    await grabber(page).tap()
  }
})

test('at full a failed load shows its message over the credits and clear of the grabber', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  // A long message: the parse error quotes the page.
  await page.route(DATA, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Sign in</title>' }))
  await page.goto('/?tab=custom')
  await searchBox(page).tap()
  await expect.poll(async () => (await skiPanel(page).boundingBox())?.height).toBe(Math.round(568 * 0.92))
  const alert = page.getByRole('alert')
  const box = (await alert.boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual((await skiPanel(page).boundingBox())!.y)
  const onTop = await alert.evaluate((el) => {
    const { left, right, top, bottom } = el.getBoundingClientRect()
    return [left + 9, (left + right) / 2, right - 9].every((x) =>
      el.contains(document.elementFromPoint(x, (top + bottom) / 2)),
    )
  })
  expect(onTop).toBe(true)
  await grabber(page).tap()
  await expect(grabber(page)).toHaveAccessibleName('Panel height: peek')
})

test('the desktop panel takes over on a wider screen, and the sheet returns at half', async ({ page }) => {
  await load(page)
  await grabber(page).tap()
  await expectSnap(page, 'full')
  await page.setViewportSize({ width: 812, height: 375 })
  await expect(grabber(page)).toHaveCount(0)
  await expect(heading(page)).toBeVisible()
  await expect(filtersHeading(page)).toHaveAttribute('aria-expanded', 'true')
  await page.setViewportSize({ width: 375, height: 812 })
  await expectSnap(page, 'half')
  await expect(filtersHeading(page)).toHaveAttribute('aria-expanded', 'false')
})

test('typing in a search box still focused after a rotation expands the sheet', async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 })
  await load(page)
  await searchBox(page).tap()
  await page.setViewportSize({ width: 375, height: 812 })
  await expectSnap(page, 'half')
  await expect(searchBox(page)).toBeFocused()
  await page.keyboard.type('argentiere')
  await expectSnap(page, 'full')
  await expect(page.getByRole('button', { name: /Argentière.*Chamonix Valley/ })).toBeVisible()
})
