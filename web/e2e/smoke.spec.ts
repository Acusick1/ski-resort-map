import { expect, test, type Locator, type Page } from '@playwright/test'
import { ACTIVE, CONTEXT, DOTS, PINS } from '../src/lib/layers'
import {
  card,
  chamonixBounds,
  clickLngLat,
  collapseFilters,
  credits,
  expandFilter,
  expectFramedBesidePanel,
  expectView,
  filterRow,
  filtersHeading,
  filtersSection,
  heading,
  hoverLngLat,
  jumpTo,
  openFilters,
  outlineIds,
  row,
  settled,
  skiPanel,
  stubTiles,
  view,
  waitForMapIdle,
} from './helpers'

test.beforeEach(({ page }) => stubTiles(page))

const rendered = (page: Page, layers: string[]) =>
  page.evaluate((ids) => window.__map.queryRenderedFeatures(undefined, { layers: ids }).length, layers)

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

test('clicking a pin opens the card, close hides it', async ({ page, isMobile }) => {
  const card = await openArea(page, [6.87, 45.92])
  if (isMobile) {
    await expect(card.getByRole('heading', { name: 'Chamonix Valley' })).toBeVisible()
    await expect(card).toContainText('France, Switzerland')
  }
  await expect(card).toContainText('3,842 m')
  await expect(card).toContainText('112.3 km')
  await expect(card).toContainText('Snow reliability (estimate)')
  await expect(card).toContainText('5 / 5')
  await expect(card).toContainText('Glacier terrain')
  await expect(card.getByRole('link', { name: /OpenSkiMap/ })).toHaveAttribute(
    'href',
    'https://openskimap.org/?obj=chamonix',
  )

  if (isMobile) await card.getByRole('button', { name: 'Close' }).click()
  else await row(page, /^Chamonix Valley/).click()
  await expect(card).toBeHidden()
})

test('unnamed area and unknown elevations show fallbacks', async ({ page, isMobile }) => {
  const card = await openArea(page, [0.9, 42.7])
  if (isMobile) await expect(card.getByRole('heading', { name: 'Unnamed ski area' })).toBeVisible()
  await expect(card).toContainText(/Vertical\s*Unknown/)
  await expect(card).toContainText(/Snow reliability \(estimate\)\s*Unknown/)
  await expect(card).toContainText('No piste altitude data')
  await expect(card).not.toContainText('Glacier terrain')
})

const rows = (page: Page) => page.getByRole('region', { name: /in map view/ }).getByRole('listitem')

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
  const panel = await skiPanel(page).boundingBox()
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

const pill = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

const activeIds = (page: Page) =>
  page.evaluate(
    (layer) => window.__map.queryRenderedFeatures(undefined, { layers: [layer] }).map((f) => f.properties['id']),
    ACTIVE,
  )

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

test('non-matching areas stay as grey dots that never highlight or open', async ({ page }) => {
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

test('an open area that stops matching stays open with its selected pin', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone hides the filters while an area is open; the next test covers it by link.')
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await row(page, /^Arlberg East/).click()
  await expect.poll(() => activeIds(page)).toEqual(['arlberg-east'])

  await pill(page, 'Expert').click()
  await expect(pill(page, 'Expert')).toHaveAttribute('aria-pressed', 'true')
  await expect(card(page).getByRole('heading', { name: 'Arlberg East' })).toBeVisible()
  await expect.poll(() => activeIds(page)).toEqual(['arlberg-east'])

  // Back returns to the entry from before the open; the URL keeps the filter set since.
  await page.goBack()
  await expect(card(page)).toBeHidden()
  await expect.poll(() => new URL(page.url()).searchParams.get('good_for')).toBe('expert')
  expect(new URL(page.url()).searchParams.get('area')).toBeNull()
})

test('a link to an area its filters exclude opens it with its selected pin', async ({ page }) => {
  await page.goto('/?good_for=expert&area=arlberg-east')
  await expect(card(page).getByRole('heading', { name: 'Arlberg East' })).toBeVisible()
  await waitForMapIdle(page)
  await expect.poll(() => activeIds(page)).toEqual(['arlberg-east'])
})

test('rows open an area by mouse or keyboard; focus moves to the card and back', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'On desktop an area opens in the list, which detail.spec.ts covers.')
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)

  await row(page, /^Arlberg East/).click()
  await expect(card(page).getByRole('heading', { name: 'Arlberg East' })).toBeFocused()
  await expect.poll(() => activeIds(page)).toContain('arlberg-east')
  await page.keyboard.press('Escape')
  await expect(card(page)).toBeHidden()
  await expect(row(page, /^Arlberg East/)).toBeFocused()

  await row(page, /^Arlberg West/).focus()
  await page.keyboard.press('Enter')
  await expect(card(page).getByRole('heading', { name: 'Arlberg West' })).toBeFocused()
  await card(page).getByRole('button', { name: '← Back to results' }).click()
  await expect(card(page)).toBeHidden()
  await expect(row(page, /^Arlberg West/)).toBeFocused()
})

test('on desktop every filter and its value shows on load, above the list', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone starts with the filters collapsed.')
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await expect(filterRow(page, 'Altitude')).toHaveText(/Any km above 2,000 m/)
  await expect(filterRow(page, 'Size')).toHaveText(/12–161 km/)
  await expect(filterRow(page, 'Snow')).toHaveText(/Any reliability/)
  await expect(filterRow(page, 'Country')).toHaveText(/All countries/)
  for (const level of ['Beginner', 'Intermediate', 'Expert']) await expect(pill(page, level)).toBeVisible()
  await expect(rows(page).first()).toBeInViewport({ ratio: 1 })

  // The list follows a filter while both stay on screen.
  await pill(page, 'Expert').click()
  await expect(heading(page)).toHaveText('2 in map view of 2 matching')
  await expect(rows(page)).toHaveCount(2)
  await expect(pill(page, 'Expert')).toBeInViewport({ ratio: 1 })
})

test('one filter row expands at a time, and reopening the section keeps it', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await openFilters(page)
  const size = filterRow(page, 'Size')
  const country = filterRow(page, 'Country')
  await expect(size).toHaveAttribute('aria-expanded', 'false')

  await size.focus()
  await page.keyboard.press('Enter')
  await expect(size).toHaveAttribute('aria-expanded', 'true')
  await expect(slider(page, 'Minimum Piste length')).toBeVisible()
  await country.focus()
  await page.keyboard.press('Space')
  await expect(country).toHaveAttribute('aria-expanded', 'true')
  await expect(size).toHaveAttribute('aria-expanded', 'false')
  await expect(slider(page, 'Minimum Piste length')).toHaveCount(0)

  await filtersHeading(page).focus()
  await page.keyboard.press('Enter')
  await expect(filtersHeading(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(country).toBeHidden()
  await page.keyboard.press('Enter')
  await expect(country).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('group', { name: 'Countries' })).toBeVisible()
  await country.click()
  await expect(country).toHaveAttribute('aria-expanded', 'false')
})

test('an expanded filter leaves the list 200px and scrolls into view', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop panel; the sheet has its own test.')
  await page.setViewportSize({ width: 950, height: 716 })
  await page.goto('/')
  await waitForMapIdle(page)
  for (const label of ['Size', 'Country']) {
    await expandFilter(page, label)
    const list = await page.getByRole('region', { name: /in map view/ }).boundingBox()
    expect(list!.height).toBeGreaterThanOrEqual(200)
    expect(list!.y + list!.height).toBeLessThanOrEqual(706)
  }
  await expect(page.getByRole('group', { name: 'Countries' })).toBeInViewport({ ratio: 1 })
})

test('a row expanded after a tall one above it stays in sight', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The desktop panel.')
  // Short enough that the rows still scroll once the tall one has collapsed.
  await page.setViewportSize({ width: 950, height: 480 })
  await page.goto('/')
  await waitForMapIdle(page)
  await expandFilter(page, 'Size')
  await filterRow(page, 'Snow').click()
  await expect(filterRow(page, 'Snow')).toHaveAttribute('aria-expanded', 'true')
  await expect(filterRow(page, 'Snow')).toBeInViewport({ ratio: 1 })
})

test('opening an area leaves the filters open', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone hides the filters while an area is open.')
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await expandFilter(page, 'Size')
  await row(page, /^Arlberg East/).click()
  await expect(card(page)).toBeVisible()
  await expect(filterRow(page, 'Size')).toHaveAttribute('aria-expanded', 'true')
})

test('every filter arrow is big enough to notice and shows whether its button is open', async ({ page }) => {
  await page.goto('/')
  await openFilters(page)
  const arrows = filtersSection(page).locator('.chevron')
  await expect(arrows).toHaveCount(5)
  for (const arrow of await arrows.all()) {
    const { width, height } = (await arrow.boundingBox())!
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(24)
  }
  const size = filterRow(page, 'Size')
  await expect(size.locator('.chevron')).not.toHaveClass(/up/)
  await size.click()
  await expect(size.locator('.chevron')).toHaveClass(/up/)
  await expect(filtersHeading(page).locator('.chevron')).toHaveClass(/up/)
})

test('the filters heading stands apart from the filters it holds', async ({ page }) => {
  await page.goto('/')
  await openFilters(page)
  const look = (locator: Locator) =>
    locator.evaluate((el) => {
      let box: Element | null = el
      while (box && getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)') box = box.parentElement
      const { fontSize, fontWeight } = getComputedStyle(el)
      return {
        left: el.getBoundingClientRect().left,
        background: box && getComputedStyle(box).backgroundColor,
        size: parseFloat(fontSize),
        weight: Number(fontWeight),
      }
    })
  const title = await look(filtersHeading(page).getByText('Filters', { exact: true }))
  for (const label of ['Altitude', 'Size', 'Good for', 'Snow', 'Country']) {
    const row = await look(filtersSection(page).getByText(label, { exact: true }))
    expect(row.left).toBeGreaterThan(title.left)
    expect(row.background).not.toBe(title.background)
    expect(row.size).toBeLessThan(title.size)
    expect(row.weight).toBeLessThan(title.weight)
  }

  // The rows' arrows are nested too, whether or not "Clear all" and a row's × show.
  const right = async (button: Locator) => {
    const { x, width } = (await button.locator('.chevron').boundingBox())!
    return x + width
  }
  const expectNested = async () => {
    const edges = []
    for (const label of ['Altitude', 'Size', 'Snow', 'Country']) edges.push(await right(filterRow(page, label)))
    expect(new Set(edges).size).toBe(1)
    expect(edges[0]).toBeLessThan(await right(filtersHeading(page)))
  }
  await expectNested()
  await expandFilter(page, 'Country')
  await filtersSection(page).getByRole('checkbox').first().check()
  await expect(filtersSection(page).getByRole('button', { name: 'Clear all' })).toBeVisible()
  await expectNested()
})

test('attribution credits OpenSkiMap and OpenStreetMap (ODbL)', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await expect(credits(page)).toContainText('OpenSkiMap')
  await expect(credits(page)).toContainText('OpenStreetMap contributors')
  await expect(credits(page)).toContainText('ODbL')
  await expect(credits(page)).toContainText('glacier outlines')
  await expect(credits(page).getByRole('link', { name: 'OpenStreetMap contributors' })).toHaveAttribute(
    'href',
    'https://www.openstreetmap.org/copyright',
  )
})

test('the dataset is offered through ODbL in the credits, not a download button', async ({ page }) => {
  await page.goto('/')
  await expect(credits(page).getByRole('link', { name: 'ODbL' })).toHaveAttribute(
    'href',
    'https://github.com/Acusick1/ski-resort-map#dataset',
  )
  await expect(page.getByText(/download/i)).toHaveCount(0)
})

test('on desktop the credits stay clear of the panel at every width', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The phone sheet has its own test.')
  await page.goto('/')
  await waitForMapIdle(page)
  await expect(credits(page)).toContainText('OpenFreeMap')
  for (const width of [641, 700, 950, 1200, 1600]) {
    await page.setViewportSize({ width, height: 720 })
    await expect(async () => {
      const panel = (await skiPanel(page).boundingBox())!
      const box = (await credits(page).boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(panel.x + panel.width)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(box.y + box.height).toBeLessThanOrEqual(720)
    }).toPass({ timeout: 3000 })
    await expect(credits(page).getByRole('link', { name: 'OpenSkiMap' })).toBeInViewport({ ratio: 1 })
  }
})

const expectMatching = (page: Page, n: number) => expect(heading(page)).toContainText(`of ${n} matching`)

const chooseCountry = async (page: Page, name: string) => {
  await expandFilter(page, 'Country')
  await page.getByRole('group', { name: 'Countries' }).getByLabel(name).check()
}

test('filters change the count and the URL, and Clear all restores', async ({ page }) => {
  await page.goto('/')
  await openFilters(page)
  await expectMatching(page, 4)

  await pill(page, 'Expert').click()
  await expect(pill(page, 'Expert')).toHaveAttribute('aria-pressed', 'true')
  await expectMatching(page, 2)
  await expect.poll(() => new URL(page.url()).searchParams.getAll('good_for')).toEqual(['expert'])

  await chooseCountry(page, 'Austria')
  await expect(filterRow(page, 'Country')).toHaveText(/Austria/)
  await expectMatching(page, 1)
  await expect.poll(() => new URL(page.url()).searchParams.getAll('country')).toEqual(['AT'])

  await filtersSection(page).getByRole('button', { name: 'Clear all' }).click()
  await expect(filtersHeading(page)).toBeFocused()
  await expectMatching(page, 4)
  await expect.poll(() => new URL(page.url()).search).toBe('')
})

test('a cross-border area matches either of its countries', async ({ page }) => {
  await page.goto('/')
  await openFilters(page)
  await chooseCountry(page, 'Switzerland')
  await expectMatching(page, 1)
  await chooseCountry(page, 'Spain')
  await expectMatching(page, 2)
})

test('the country list offers only countries with an area', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await expandFilter(page, 'Country')
  await expect(page.getByRole('group', { name: 'Countries' }).getByRole('checkbox')).toHaveCount(4)
})

const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true })
const rangeGroup = (page: Page, name: string) => page.getByRole('group', { name, exact: true })

test('summit and base filters are gone', async ({ page }) => {
  await page.goto('/')
  await expandFilter(page, 'Size')
  await expect(slider(page, 'Minimum Piste length')).toBeVisible()
  await expect(page.getByText(/Summit|Base elevation/)).toHaveCount(0)
})

test('a range slider steps through stops and always shows values', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await expandFilter(page, 'Size')
  const group = rangeGroup(page, 'Piste length')
  const selection = group.locator('.selection')
  await expect(selection).toHaveText('12–161 km')
  await expect(group.locator('.bar')).not.toHaveCount(0)

  const min = slider(page, 'Minimum Piste length')
  await min.focus()
  // Stops: 0, 15, 20, 30, 50, 75, 100, 150, 200.
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
  await expect(selection).toHaveText('100–161 km')
  await expectMatching(page, 2)
  await expect.poll(() => new URL(page.url()).searchParams.get('piste_km_min')).toBe('100')
  await expect(group.locator('.bar.on')).toHaveCount(2)

  const max = slider(page, 'Maximum Piste length')
  await max.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(selection).toHaveText('100–150 km')
  await expectMatching(page, 1)
  await expect.poll(() => new URL(page.url()).searchParams.get('piste_km_max')).toBe('150')
  await expect(group.locator('.bar.on')).toHaveCount(1)

  await min.focus()
  await page.keyboard.press('Home')
  await max.focus()
  await page.keyboard.press('End')
  await expect(selection).toHaveText('12–161 km')
  await expectMatching(page, 4)
  await expect.poll(() => new URL(page.url()).search).toBe('')
})

test('the Min and Max boxes take values between stops', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await expandFilter(page, 'Size')
  const group = rangeGroup(page, 'Piste length')
  await group.getByRole('spinbutton', { name: /^Min/ }).fill('81')
  await group.getByRole('spinbutton', { name: /^Min/ }).press('Enter')
  await expect(group.locator('.selection')).toHaveText('81–161 km')
  await expectMatching(page, 2)
  await expect.poll(() => new URL(page.url()).searchParams.get('piste_km_min')).toBe('81')

  await group.getByRole('spinbutton', { name: /^Max/ }).fill('112.3')
  await group.getByRole('spinbutton', { name: /^Max/ }).press('Enter')
  await expectMatching(page, 1)

  await group.getByRole('spinbutton', { name: /^Min/ }).fill('')
  await group.getByRole('spinbutton', { name: /^Min/ }).press('Enter')
  await expect(group.locator('.selection')).toHaveText('12–112.3 km')
})

test('the altitude filter counts km of piste above the chosen altitude', async ({ page }) => {
  await page.goto('/')
  await waitForMapIdle(page)
  await expandFilter(page, 'Altitude')
  await expect(page.getByLabel('Km of piste above')).toHaveValue('2000')
  const group = rangeGroup(page, 'Km above 2,000 m')
  // The dropdown names the altitude, so nothing beside it repeats it.
  await expect(group).not.toContainText('2,000')

  await group.getByRole('spinbutton', { name: /^At least/ }).fill('50')
  await group.getByRole('spinbutton', { name: /^At least/ }).press('Enter')
  await expectMatching(page, 2)

  await page.getByLabel('Km of piste above').selectOption('2500')
  await expectMatching(page, 0)
  await expect.poll(() => new URL(page.url()).searchParams.get('altitude')).toBe('2500')
  expect(new URL(page.url()).searchParams.get('km_above_min')).toBe('50')

  await rangeGroup(page, 'Km above 2,500 m').getByRole('spinbutton', { name: /^At least/ }).fill('25')
  await rangeGroup(page, 'Km above 2,500 m').getByRole('spinbutton', { name: /^At least/ }).press('Enter')
  await expectMatching(page, 2)
  await expect(filterRow(page, 'Altitude')).toHaveText(/≥ 25 km above 2,500 m/)
})

test('the km-above filter starts at Any and leaves areas with nothing above out of its histogram', async ({
  page,
}) => {
  await page.goto('/?km_above_min=0')
  await waitForMapIdle(page)
  await expandFilter(page, 'Altitude')
  const group = rangeGroup(page, 'Km above 2,000 m')
  const min = slider(page, 'Minimum Km above 2,000 m')
  const box = group.getByRole('spinbutton', { name: 'At least, Km above 2,000 m', exact: true })
  const altitude = filterRow(page, 'Altitude')

  await expectMatching(page, 4)
  await expect(altitude).toHaveText(/Any km above 2,000 m/)
  await expect(box).toHaveAttribute('placeholder', 'Any')
  await expect(min).toHaveAttribute('aria-valuetext', 'Any')
  // Areas have 44.5, 77.8 and 106.3 km above 2,000 m, in the bars for 0–50, 75–100 and 100–150 km.
  // The fourth area has none; counted, it would make the first bar taller than the others.
  const heights = await group
    .locator('.bar')
    .evaluateAll((bars) => bars.map((bar) => (bar as HTMLElement).style.height))
  expect(heights).toEqual(['100%', '6%', '100%', '100%'])

  await min.focus()
  await page.keyboard.press('ArrowRight')
  await expect(box).toHaveValue('50')
  await expectMatching(page, 2)
  await page.keyboard.press('ArrowLeft')
  await expect(box).toHaveValue('')
  await expectMatching(page, 4)

  // Any minimum above 0 hides the area with nothing above.
  await box.fill('1')
  await box.press('Enter')
  await expectMatching(page, 3)
  // Twice, as the second 0 leaves the minimum unchanged.
  for (let i = 0; i < 2; i++) {
    await box.fill('0')
    await box.press('Enter')
    await expect(box).toHaveValue('')
    await expectMatching(page, 4)
  }
  await expect(altitude).toHaveText(/Any km above 2,000 m/)
  await expect.poll(() => new URL(page.url()).searchParams.has('km_above_min')).toBe(false)
})

test('each set filter clears from its row, and Clear all resets the rest', async ({ page }) => {
  await page.goto(
    '/?good_for=expert&glacier=1&piste_km_min=50&vertical_min=1000&country=FR&altitude=2500&km_above_min=10',
  )
  await waitForMapIdle(page)
  await collapseFilters(page)
  await expect(filtersHeading(page)).toHaveText(
    /≥ 10 km above 2,500 m, Pistes ≥ 50 km, Vertical ≥ 1,000 m, Expert, Glacier, France/,
  )
  await openFilters(page)
  await expect(filterRow(page, 'Altitude')).toHaveText(/≥ 10 km above 2,500 m/)
  await expect(filterRow(page, 'Size')).toHaveText(/Pistes ≥ 50 km, Vertical ≥ 1,000 m/)
  await expect(filterRow(page, 'Snow')).toHaveText(/Glacier/)

  await page.getByRole('button', { name: 'Clear Size' }).click()
  await expect(filterRow(page, 'Size')).toHaveText(/12–161 km/)
  await expect(filterRow(page, 'Size')).toBeFocused()
  await expect(page.getByRole('button', { name: 'Clear Size' })).toHaveCount(0)
  await expect.poll(() => new URL(page.url()).searchParams.has('piste_km_min')).toBe(false)
  expect(new URL(page.url()).searchParams.has('vertical_min')).toBe(false)
  expect(new URL(page.url()).searchParams.get('good_for')).toBe('expert')
  for (const label of ['Altitude', 'Snow', 'Country']) {
    await page.getByRole('button', { name: `Clear ${label}` }).click()
  }
  await expect(filterRow(page, 'Altitude')).toHaveText(/Any km above 2,500 m/)

  await collapseFilters(page)
  await expect(filtersHeading(page)).toHaveText(/Expert/)
  await page.getByRole('button', { name: 'Clear all' }).click()
  await expect(filtersHeading(page)).toHaveText(/None set/)
  await expect(page.getByRole('button', { name: 'Clear all' })).toHaveCount(0)
  await expectMatching(page, 4)
  await expect.poll(() => new URL(page.url()).search).toBe('')
})

test('glacier and snow filters narrow the count and the URL', async ({ page }) => {
  await page.goto('/')
  await expandFilter(page, 'Snow')
  await page.getByLabel('Glacier terrain only').check()
  await expectMatching(page, 1)
  await expect.poll(() => new URL(page.url()).searchParams.get('glacier')).toBe('1')

  await page.getByLabel('Glacier terrain only').uncheck()
  await slider(page, 'Minimum Snow reliability (1–5, estimate)').focus()
  await page.keyboard.press('End')
  await expectMatching(page, 2)
  await expect.poll(() => new URL(page.url()).searchParams.get('snow_min')).toBe('5')
})

test('filters and the sort are restored from the URL', async ({ page }) => {
  await page.goto('/?good_for=expert&country=AT&altitude=3000&km_above_min=0&sort=km_above')
  await openFilters(page)
  await expect(pill(page, 'Expert')).toHaveAttribute('aria-pressed', 'true')
  await expect(pill(page, 'Beginner')).toHaveAttribute('aria-pressed', 'false')
  await expect(filterRow(page, 'Country')).toHaveText(/Austria/)
  await expandFilter(page, 'Altitude')
  await expect(page.getByLabel('Km of piste above')).toHaveValue('3000')
  await expectMatching(page, 1)
  await expect(page.getByLabel('Sort')).toHaveValue('km_above')
})

test('links with retired summit and base parameters still load, without them', async ({ page }) => {
  await page.goto('/?summit_min=3000&base_max=1000&good_for=expert')
  await waitForMapIdle(page)
  await expect(heading(page)).toContainText('of 2 matching')
  await expect.poll(() => new URL(page.url()).search).toBe('?good_for=expert')
})

test('the list sorts by km above the chosen altitude', async ({ page }) => {
  await page.goto('/?altitude=2500')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await page.getByLabel('Sort').selectOption('km_above')
  await expect(rows(page).first()).toHaveText(/^Chamonix Valley.*39.6 km above 2,500 m/)
  await expect.poll(() => new URL(page.url()).searchParams.get('sort')).toBe('km_above')
})

test('invalid URL params are ignored', async ({ page }) => {
  await page.goto('/?piste_km_min=abc&bogus=1&country=ZZ#map=x')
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
  await expandFilter(page, 'Snow')
  await page.getByLabel('Glacier terrain only').check()
  await expect.poll(() => new URL(page.url()).searchParams.get('glacier')).toBe('1')
  expect(new URL(page.url()).hash).toBe(hash)
  expect(new URL(page.url()).searchParams.get('sort')).toBe('name')
})

test('search finds a village by unaccented name, selects its area and flies there', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'On desktop an area opens in the list, which detail.spec.ts covers.')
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
  await expect(card).toContainText(/Freeride\s*30.4 km/)
  await expect(card).toContainText('Expert')
})

test('outlines load on the first hover and show for the hovered area', async ({ page }) => {
  const requested: string[] = []
  page.on('request', (r) => requested.push(new URL(r.url()).pathname))
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  expect(requested.filter((p) => p.endsWith('/outlines.geojson'))).toEqual([])

  await row(page, /^Arlberg West/).hover()
  await expect.poll(() => outlineIds(page)).toEqual(['arlberg-west'])
  await page.mouse.move(1, 1)
  await expect.poll(() => outlineIds(page)).toEqual([])
  expect(requested.filter((p) => p.endsWith('/outlines.geojson'))).toHaveLength(1)
})

test('a stale area id reached through history is dropped silently', async ({ page }) => {
  await page.goto('/?sort=name')
  await waitForMapIdle(page)
  await page.evaluate(() => {
    // An entry from before the sort was set, so dropping the id must also bring its query up to date.
    history.pushState(null, '', '/?area=gone-since-the-rebuild')
    history.pushState(null, '', '/?sort=name')
  })
  await page.goBack()
  await expect.poll(() => new URL(page.url()).search).toBe('?sort=name')
  await expect(card(page)).toBeHidden()
})

test('a row opens the card over the list in the URL, framed above the sheet; Back closes it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'On desktop an area opens in the list, which detail.spec.ts covers.')
  await page.goto('/?sort=name')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  const before = await view(page)
  // Marks the list, to show the same list is still there after the card closes.
  await page.getByRole('region', { name: /in map view/ }).evaluate((el) => el.setAttribute('data-kept', '1'))
  const listScroll = page.getByRole('region', { name: /in map view/ }).locator('.scroll')
  // The fixture list is short; a capped height makes it scroll.
  await listScroll.evaluate((el) => (el.style.maxHeight = '60px'))
  await row(page, /^Chamonix Valley/).scrollIntoViewIfNeeded()
  const scrolled = await listScroll.evaluate((el) => el.scrollTop)
  expect(scrolled).toBeGreaterThan(0)

  await row(page, /^Chamonix Valley/).click()
  await expect(card(page).getByRole('heading', { name: 'Chamonix Valley' })).toBeFocused()
  await expect.poll(() => new URL(page.url()).search).toBe('?sort=name&area=chamonix')
  await expect(card(page).getByRole('figure', { name: 'Piste km by altitude' })).toContainText('3,750 m')
  await expect(card(page)).toContainText(/Above 2,000 m\s*77.8 km/)
  await expect.poll(() => outlineIds(page)).toEqual(['chamonix'])
  await expectFramedBesidePanel(page, await chamonixBounds(page))

  await page.goBack()
  await expect(card(page)).toBeHidden()
  expect(new URL(page.url()).search).toBe('?sort=name')
  await expectView(page, before)
  await expect(page.getByRole('region', { name: /in map view/ })).toHaveAttribute('data-kept', '1')
  expect(await listScroll.evaluate((el) => el.scrollTop)).toBe(scrolled)
  await expect(row(page, /^Chamonix Valley/)).toBeFocused()
})

test('× closes the card through history and restores the map view', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'On desktop an area opens in the list, which detail.spec.ts covers.')
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  const before = await view(page)
  await row(page, /^Arlberg West/).click()
  await expect.poll(() => new URL(page.url()).searchParams.get('area')).toBe('arlberg-west')
  await settled(page)

  await card(page).getByRole('button', { name: 'Close' }).click()
  await expect(card(page)).toBeHidden()
  await expect.poll(() => new URL(page.url()).searchParams.has('area')).toBe(false)
  await expectView(page, before)
  // The card's entry was popped, not a new one pushed.
  await page.goForward()
  await expect(card(page).getByRole('heading', { name: 'Arlberg West' })).toBeVisible()
})

test('moving from one open area to another replaces its history entry', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'On desktop an area opens in the list, which detail.spec.ts covers.')
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
  await row(page, /^Arlberg West/).click()
  await expect(card(page).getByRole('heading', { name: 'Arlberg West' })).toBeVisible()
  await settled(page)
  await jumpTo(page, [10.3, 47.1], 9)
  await clickLngLat(page, [10.3, 47.1])
  await expect(card(page).getByRole('heading', { name: 'Arlberg East' })).toBeVisible()
  expect(new URL(page.url()).searchParams.get('area')).toBe('arlberg-east')

  await page.goBack()
  await expect(card(page)).toBeHidden()
  expect(new URL(page.url()).searchParams.has('area')).toBe(false)
})

test('a deep link opens the area framed on its outline; closing stays in the app', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'On desktop an area opens in the list, which detail.spec.ts covers.')
  await page.goto('/?area=chamonix#map=5/47/10')
  await expect(card(page).getByRole('heading', { name: 'Chamonix Valley' })).toBeFocused()
  await waitForMapIdle(page)
  await expectFramedBesidePanel(page, await chamonixBounds(page))
  const framed = await view(page)
  expect(framed.zoom).toBeGreaterThan(8)

  await card(page).getByRole('button', { name: '← Back to results' }).click()
  await expect(card(page)).toBeHidden()
  expect(new URL(page.url()).search).toBe('')
  expect(new URL(page.url()).pathname).toBe('/')
  await expectView(page, framed)
})

test('a stale area id is dropped from the URL silently', async ({ page }) => {
  await page.goto('/?sort=name&area=gone-since-the-rebuild')
  await waitForMapIdle(page)
  await expect(heading(page)).toContainText('of 4 matching')
  await expect.poll(() => new URL(page.url()).search).toBe('?sort=name')
  await expect(card(page)).toBeHidden()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('without outlines the card still opens and centres the area', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'On desktop an area opens in the list, which detail.spec.ts covers.')
  await page.route('**/data/outlines.geojson', (route) => route.fulfill({ status: 404 }))
  await page.goto('/')
  await waitForMapIdle(page)
  await jumpTo(page, [5.6, 45], 4)
  await row(page, /^Chamonix Valley/).hover()
  await row(page, /^Chamonix Valley/).click()
  await expect(card(page).getByRole('heading', { name: 'Chamonix Valley' })).toBeVisible()
  await settled(page)
  expect(await outlineIds(page)).toEqual([])
  await expect.poll(() => activeIds(page)).toEqual(['chamonix'])
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect((await view(page)).zoom).toBeGreaterThanOrEqual(10)
})
