import { expect, test, type Page } from '@playwright/test'
import { PISTE_EDGES, PISTES } from '../src/lib/layers'
import {
  card,
  CHAMONIX,
  clickLngLat,
  filledIds,
  expandFilter,
  filterRow,
  heading,
  isPhone,
  jumpTo,
  landColour,
  mapKey,
  namedIds,
  pisteColours,
  row,
  settled,
  skiPanel,
  stubTiles,
  view,
  waitForMapIdle,
} from './helpers'

test.beforeEach(({ page }) => stubTiles(page))

const START = { lng: 10, lat: 47, zoom: 4.5 }

const boxes = (page: Page) => page.getByRole('region', { name: 'What matters most this trip?' })
const box = (page: Page, name: string) => boxes(page).getByRole('button', { name: new RegExp(`^${name}`) })
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true })
const setting = (page: Page, name: string) => page.getByRole('radio', { name, exact: true })
const home = (page: Page) => page.getByRole('button', { name: 'Back to what matters most' })
const search = (page: Page) => new URL(page.url()).search

// The names of the rows, top first.
const rowNames = (page: Page) =>
  page.locator('.results .row .name').allTextContents()

const load = async (page: Page, url = '/') => {
  await page.goto(url)
  await waitForMapIdle(page)
}

// Whether the map is where it starts.
const atStart = async (page: Page) => {
  const v = await view(page)
  return Math.max(Math.abs(v.lng - START.lng), Math.abs(v.lat - START.lat), Math.abs(v.zoom - START.zoom)) < 0.01
}

test('a plain visit opens on the boxes, each with its best three areas', async ({ page }) => {
  await load(page)
  await expect(boxes(page)).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0)
  await expect(box(page, 'Resort size')).toContainText(
    /Arlberg West\s*161 km of piste\s*Chamonix Valley\s*112 km of piste\s*Arlberg East\s*80 km of piste/,
  )
  await expect(box(page, 'Resort height')).toContainText(/Chamonix Valley\s*78 of 112 km above 2,000 m/)
  // Only two areas have 40 km of easy piste.
  await expect(box(page, 'Piste difficulty').locator('li')).toHaveCount(2)
  await expect(box(page, 'Custom')).toContainText('Combine filters')
  expect(search(page)).toBe('')
})

for (const url of ['/?tab=height', '/?sort=name', '/?area=chamonix', '/?good_for=expert']) {
  test(`a link with ${url.slice(2)} skips the boxes`, async ({ page }) => {
    await load(page, url)
    await expect(boxes(page)).toHaveCount(0)
    await expect(page.getByRole('tab', { selected: true })).toHaveText(url === '/?tab=height' ? 'Height' : 'Custom')
  })
}

test('an existing link opens in Custom with the same areas, filters and view', async ({ page }) => {
  await load(page, '/?good_for=expert&sort=name#map=6/46/8')
  await expect(tab(page, 'Custom')).toHaveAttribute('aria-selected', 'true')
  await expect(heading(page)).toContainText('of 2 matching')
  await expect(page.getByRole('combobox', { name: 'Sort' })).toHaveValue('name')
  if (!isPhone(page)) {
    await expect(page.getByRole('group', { name: 'Good for' }).getByRole('button', { name: 'Expert' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  }
  const v = await view(page)
  expect([v.lng, v.lat, v.zoom]).toEqual([8, 46, 6])
  expect(search(page)).toBe('?tab=custom&good_for=expert&sort=name')
})

test('each tab ranks, filters and explains its rows', async ({ page }) => {
  await load(page, '/?tab=height')
  await expect(page.getByRole('radiogroup', { name: 'Height' })).toBeVisible()
  await expect(setting(page, '2,000 m+')).toBeChecked()
  await expect(page.getByRole('slider')).toHaveCount(0)
  await expect(page.getByText('Ranked by the share of piste above 2,000 m, with at least 20 km above it.')).toBeVisible()
  await expect.poll(() => rowNames(page)).toEqual(['Chamonix Valley', 'Arlberg West', 'Arlberg East'])
  await expect(row(page, /^Chamonix Valley/)).toContainText('78 of 112 km above 2,000 m')
  await expect(page.getByRole('combobox', { name: 'Sort' })).toHaveCount(0)

  await setting(page, '3,000 m+').check({ force: true })
  await expect.poll(() => rowNames(page)).toEqual(['Chamonix Valley'])
  await expect(page.getByText('with at least 5 km above it.')).toBeVisible()
  await expect.poll(() => namedIds(page)).toEqual(['chamonix'])
  expect(search(page)).toBe('?tab=height&height=3000')
  await expect(mapKey(page, 3000)).toBeVisible()
  await expect.poll(() => landColour(page)).toContain('2999')

  await tab(page, 'Size').click()
  await settled(page)
  // All four in view.
  await jumpTo(page, [5.6, 45], 3)
  await expect.poll(() => rowNames(page)).toEqual(['Arlberg West', 'Chamonix Valley', 'Arlberg East', 'Unnamed ski area'])
  await setting(page, '100 km+').check({ force: true })
  await expect.poll(() => rowNames(page)).toEqual(['Arlberg West', 'Chamonix Valley'])
  await expect(page.getByText('Ranked by km of piste, with at least 100 km.')).toBeVisible()

  await tab(page, 'Difficulty').click()
  await expect.poll(() => rowNames(page)).toEqual(['Arlberg East', 'Arlberg West'])
  await expect(row(page, /^Arlberg East/)).toContainText('65 of 80 km green or blue')
  await setting(page, 'Even mix').check({ force: true })
  await expect.poll(() => rowNames(page)).toEqual(['Arlberg West', 'Chamonix Valley', 'Arlberg East'])
  await setting(page, 'Most black').check({ force: true })
  await expect.poll(() => rowNames(page)).toEqual(['Chamonix Valley', 'Arlberg West'])
  await expect(row(page, /^Chamonix Valley/)).toContainText('42 km black')
  await expect.poll(() => namedIds(page)).toEqual(['arlberg-west', 'chamonix'])
})

test('the map’s key shows on Height and Custom only', async ({ page }) => {
  await load(page, '/?tab=height')
  await expect(mapKey(page, 2000)).toBeVisible()
  await tab(page, 'Size').click()
  await expect(mapKey(page, 2000)).toHaveCount(0)
  await tab(page, 'Difficulty').click()
  await expect(mapKey(page, 2000)).toHaveCount(0)
  await tab(page, 'Custom').click()
  await expect(mapKey(page, 2000)).toBeVisible()
})

test('switching resets the settings, filters, sort, open area and map position, in every direction', async ({
  page,
}) => {
  await load(page, '/?tab=custom&good_for=expert&sort=name')
  await jumpTo(page, CHAMONIX, 9)
  await settled(page)
  await row(page, /^Chamonix Valley/).click()
  await expect(card(page)).toBeVisible()

  await tab(page, 'Height').click()
  await expect(card(page)).toHaveCount(0)
  await expect.poll(() => search(page)).toBe('?tab=height')
  await expect.poll(() => atStart(page)).toBe(true)
  await setting(page, '3,000 m+').check({ force: true })

  await tab(page, 'Custom').click()
  await expect.poll(() => search(page)).toBe('?tab=custom')
  await expect(heading(page)).toContainText('of 4 matching')
  await expect(page.getByRole('combobox', { name: 'Sort' })).toHaveValue('piste_km')
  await jumpTo(page, CHAMONIX, 8)

  await tab(page, 'Height').click()
  await expect(setting(page, '2,000 m+')).toBeChecked()
  await expect.poll(() => atStart(page)).toBe(true)

  await page.evaluate(() => window.__map.jumpTo({ center: [6, 45], zoom: 6 }))
  await home(page).click()
  await expect(boxes(page)).toBeVisible()
  await expect.poll(() => atStart(page)).toBe(true)
})

test('switching from one ranked tab to another closes the open area and adds no history', async ({ page }) => {
  await page.goto('about:blank')
  await load(page, '/?tab=height&height=3000')
  await row(page, /^Chamonix Valley/).click()
  await expect(card(page)).toBeVisible()
  await tab(page, 'Difficulty').click()
  await expect(card(page)).toHaveCount(0)
  await expect.poll(() => search(page)).toBe('?tab=difficulty')
  await expect(setting(page, 'Mostly easy')).toBeChecked()
  await expect.poll(() => atStart(page)).toBe(true)
  await page.goBack()
  await expect(boxes(page)).toBeVisible()
})

test('Back from an open area keeps a setting changed since it opened', async ({ page }) => {
  await load(page, '/?tab=height')
  await page.evaluate(() => window.__map.jumpTo({ center: [6, 45], zoom: 6 }))
  await settled(page)
  await row(page, /^Chamonix Valley/).click()
  await expect(card(page)).toBeVisible()
  await setting(page, '2,500 m+').check({ force: true })
  await settled(page)
  await page.goBack()
  await expect(card(page)).toHaveCount(0)
  await expect(setting(page, '2,500 m+')).toBeChecked()
  expect(search(page)).toBe('?tab=height&height=2500')
  // Back to the view from before the area opened, not where the map starts.
  await expect.poll(async () => Math.round((await view(page)).zoom)).toBe(6)
})

test('Back on a link to an area closes it, then returns to the opening screen, then leaves', async ({ page }) => {
  await page.goto('about:blank')
  await load(page, '/?area=chamonix')
  await expect(card(page)).toBeVisible()
  await page.goBack()
  await expect(card(page)).toHaveCount(0)
  await expect(tab(page, 'Custom')).toHaveAttribute('aria-selected', 'true')
  await page.goBack()
  await expect(boxes(page)).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL('about:blank')
})

test('choosing the first box leaves the map where it is', async ({ page }) => {
  await load(page, '/#map=6/46/8')
  await box(page, 'Resort size').click()
  await expect(tab(page, 'Size')).toHaveAttribute('aria-selected', 'true')
  await page.waitForTimeout(700)
  const v = await view(page)
  expect([v.lng, v.lat, v.zoom]).toEqual([8, 46, 6])
})

test('Back closes an open area, then returns to the opening screen, then leaves', async ({ page }) => {
  await page.goto('about:blank')
  await load(page)
  await box(page, 'Resort height').click()
  await tab(page, 'Difficulty').click()
  await row(page, /^Arlberg East/).click()
  await expect(card(page)).toBeVisible()
  // Switching tabs added no history.
  await page.goBack()
  await expect(card(page)).toHaveCount(0)
  await expect(tab(page, 'Difficulty')).toHaveAttribute('aria-selected', 'true')
  await page.goBack()
  await expect(boxes(page)).toBeVisible()
  expect(search(page)).toBe('')
  await page.goBack()
  await expect(page).toHaveURL('about:blank')
})

test('Back from a shared link to a tab returns to the opening screen', async ({ page }) => {
  await page.goto('about:blank')
  await load(page, '/?tab=difficulty&difficulty=black')
  await page.goBack()
  await expect(boxes(page)).toBeVisible()
  await page.goForward()
  await expect(setting(page, 'Most black')).toBeChecked()
})

test('the back arrow returns to the opening screen through an open area', async ({ page }) => {
  await page.goto('about:blank')
  await load(page)
  await box(page, 'Custom').click()
  await row(page, /^Chamonix Valley/).click()
  await expect(card(page)).toBeVisible()
  await home(page).click()
  await expect(boxes(page)).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0)
  await page.goBack()
  await expect(page).toHaveURL('about:blank')
})

test('reloading keeps the tab and its setting', async ({ page }) => {
  await load(page)
  await box(page, 'Piste difficulty').click()
  await setting(page, 'Even mix').check({ force: true })
  await page.reload()
  await waitForMapIdle(page)
  await expect(setting(page, 'Even mix')).toBeChecked()
  await page.goBack()
  await expect(boxes(page)).toBeVisible()
})

test('from the opening screen, an area opened by search or on the map goes to Custom', async ({ page }) => {
  await load(page)
  const box = page.getByRole('searchbox', { name: 'Search areas and villages' })
  await box.fill('Chamonix')
  await page.getByRole('button', { name: /^Chamonix Valley/ }).first().click()
  await expect(card(page)).toBeVisible()
  await expect(tab(page, 'Custom')).toHaveAttribute('aria-selected', 'true')
  expect(search(page)).toBe('?tab=custom&area=chamonix')

  await load(page)
  await jumpTo(page, CHAMONIX, 9)
  await expect.poll(() => filledIds(page)).toContain('chamonix')
  await clickLngLat(page, CHAMONIX)
  await expect(card(page)).toBeVisible()
  await expect(tab(page, 'Custom')).toHaveAttribute('aria-selected', 'true')
})

test('pointing at or focusing a box previews its tab on the map', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A finger does not point.')
  await load(page)
  await expect.poll(() => namedIds(page)).toContain('chamonix')
  // Chamonix has too little easy piste.
  await box(page, 'Piste difficulty').hover()
  await expect.poll(() => namedIds(page)).not.toContain('chamonix')
  await expect.poll(() => namedIds(page)).toContain('arlberg-west')
  await page.mouse.move(800, 10)
  await expect.poll(() => namedIds(page)).toContain('chamonix')
  // And by keyboard.
  await box(page, 'Piste difficulty').focus()
  await expect.poll(() => namedIds(page)).not.toContain('chamonix')
})

// The opacity and width each difficulty is drawn with, close up.
const drawn = (page: Page, layer: string) =>
  page.evaluate((l) => {
    const seen: Record<string, [number, number]> = {}
    for (const f of window.__map.queryRenderedFeatures(undefined, { layers: [l] })) {
      const paint = f.layer.paint as Record<string, number>
      seen[String(f.properties['difficulty'] ?? 'ungraded')] = [paint['line-opacity']!, paint['line-width']!]
    }
    return seen
  }, layer)

test('Difficulty’s pistes are legible for all three options, black ones included', async ({ page }) => {
  await load(page, '/?tab=difficulty')
  // Arlberg West qualifies for all three, and has a piste of each colour.
  await jumpTo(page, [10.2, 47.13], 11)
  await expect.poll(() => pisteColours(page)).toEqual(['black', 'blue', 'green', 'red', 'ungraded'])
  const chosen = {
    'Mostly easy': ['green', 'blue'],
    'Even mix': ['green', 'blue', 'red', 'black', 'ungraded'],
    'Most black': ['black'],
  }
  for (const [option, picked] of Object.entries(chosen)) {
    await setting(page, option).check({ force: true })
    // The tab starts the map where it starts; only the setting changes here.
    await settled(page)
    for (const layer of [PISTES, PISTE_EDGES]) {
      const seen = await drawn(page, layer)
      const widest = Math.max(...Object.values(seen).map(([, w]) => w))
      for (const [difficulty, [opacity, width]] of Object.entries(seen)) {
        // Faded ones keep enough to see; the chosen ones are drawn in full and widest.
        expect(opacity, `${option}: ${difficulty} on ${layer}`).toBeGreaterThanOrEqual(0.35)
        if (picked.includes(difficulty)) {
          expect(opacity).toBeGreaterThan(0.85)
          expect(width).toBe(widest)
        } else {
          expect(opacity).toBeLessThan(0.85)
          expect(width).toBeLessThan(widest)
        }
      }
    }
  }
})

test('keyboard users can choose a box, switch tabs and tell which is selected', async ({ page }) => {
  await load(page)
  await box(page, 'Resort height').focus()
  await page.keyboard.press('Enter')
  const height = tab(page, 'Height')
  await expect(height).toBeFocused()
  await expect(height).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('tabpanel', { name: 'Height' })).toBeVisible()

  // The arrows move between the tabs; Enter picks one.
  await page.keyboard.press('ArrowRight')
  await expect(tab(page, 'Difficulty')).toBeFocused()
  await expect(height).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(tab(page, 'Difficulty')).toHaveAttribute('aria-selected', 'true')
  await expect(height).toHaveAttribute('aria-selected', 'false')

  // Tab moves on to the setting, which the arrows change.
  await page.keyboard.press('Tab')
  await expect(setting(page, 'Mostly easy')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(setting(page, 'Even mix')).toBeChecked()

  await home(page).focus()
  await page.keyboard.press('Enter')
  await expect(box(page, 'Resort size')).toBeFocused()
})

test('the altitude buttons fit on one line in Custom, also on a narrow phone', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 740 })
  await load(page, '/?tab=custom')
  await expandFilter(page, 'Altitude')
  // One of these is on any machine, and wider than most system fonts.
  await page.addStyleTag({ content: ':root, body { font-family: Verdana, "DejaVu Sans", sans-serif !important }' })
  const group = page.getByRole('radiogroup', { name: 'Altitude', exact: true })
  const tops = await group.locator('label').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top))
  expect(tops).toHaveLength(4)
  expect(new Set(tops).size).toBe(1)
  expect(await group.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  // The minimum km control is below.
  const km = (await page.getByRole('group', { name: 'Km above 2,000 m' }).boundingBox())!
  expect(km.y).toBeGreaterThan(tops[0]!)
})

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'The bottom sheet is the phone layout.')
  test.use({ viewport: { width: 390, height: 844 } })

  test('the tabs fit, and the first row shows with the sheet at half height', async ({ page }) => {
    await load(page, '/?tab=height')
    await expect(page.getByRole('button', { name: 'Panel height: half' })).toBeVisible()
    for (const name of ['Size', 'Height', 'Difficulty', 'Custom']) await expect(tab(page, name)).toBeInViewport({ ratio: 1 })
    await expect(home(page)).toBeInViewport({ ratio: 1 })
    const overflow = await page.getByRole('tablist').evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    const sheet = (await skiPanel(page).boundingBox())!
    const first = (await row(page, /^Chamonix Valley/).boundingBox())!
    expect(first.y + first.height).toBeLessThanOrEqual(sheet.y + sheet.height)
  })
})
