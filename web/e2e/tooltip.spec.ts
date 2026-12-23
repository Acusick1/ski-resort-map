import { expect, test, type Page } from '@playwright/test'
import { card, clickLngLat, hoverLngLat, jumpTo, pagePoint, row, settled, stubTiles, waitForMapIdle } from './helpers'

test.beforeEach(({ page }) => stubTiles(page))

const tooltip = (page: Page) => page.getByRole('tooltip')

const load = async (page: Page, url = '/') => {
  await page.goto(url)
  await waitForMapIdle(page)
  await jumpTo(page, [10.25, 47.1], 9)
}

test.describe('with a mouse', () => {
  test.skip(({ isMobile }) => isMobile, 'Tooltips need a pointer that hovers.')

  test('hovering a pin shows its details, and leaving it hides them', async ({ page }) => {
    await load(page)
    await jumpTo(page, [6.87, 45.92], 9)
    await hoverLngLat(page, [6.87, 45.92])
    await expect(tooltip(page)).toHaveText(
      /Chamonix Valley\s*France, Switzerland\s*112.3 km\s*2,807 m vertical/,
    )
    await expect(tooltip(page).locator('.bar i')).toHaveCount(4)

    await page.mouse.move(700, 100)
    await expect(tooltip(page)).toHaveCount(0)
    await hoverLngLat(page, [6.87, 45.92])
    await expect(tooltip(page)).toBeVisible()
    // Onto the panel, which leaves the map.
    await page.mouse.move(100, 100)
    await expect(tooltip(page)).toHaveCount(0)
  })

  test('an area with unknown values says so', async ({ page }) => {
    await load(page)
    await jumpTo(page, [0.9, 42.7], 9)
    await hoverLngLat(page, [0.9, 42.7])
    await expect(tooltip(page)).toHaveText(/Unnamed ski area\s*Spain\s*12 km\s*Vertical unknown/)
  })

  test('a grey dot that does not match the filters has a tooltip too', async ({ page }) => {
    await load(page, '/?good_for=expert')
    await hoverLngLat(page, [10.3, 47.1])
    await expect(tooltip(page)).toContainText('Arlberg East')
  })

  test('hovering a list row shows no tooltip', async ({ page }) => {
    await load(page)
    await row(page, /^Arlberg East/).hover()
    await expect(row(page, /^Arlberg East/)).toHaveClass(/hover/)
    await expect(tooltip(page)).toHaveCount(0)
  })

  test('clicking through opens the area, which then has no tooltip', async ({ page }) => {
    await load(page)
    await hoverLngLat(page, [10.3, 47.1])
    await expect(tooltip(page)).toBeVisible()
    await clickLngLat(page, [10.3, 47.1])
    await expect(card(page)).toBeVisible()
    await expect(tooltip(page)).toHaveCount(0)
    await hoverLngLat(page, [10.2, 47.13])
    await expect(tooltip(page)).toContainText('Arlberg West')
    await hoverLngLat(page, [10.3, 47.1])
    await expect(tooltip(page)).toHaveCount(0)
  })

  test('stays in the visible map for a pin beside the panel or in a corner', async ({ page }) => {
    await load(page)
    const panel = (await page.getByRole('region', { name: 'Ski areas', exact: true }).boundingBox())!
    const map = (await page.locator('.map').boundingBox())!
    const right = panel.x + panel.width
    for (const [x, y] of [
      [right + 5, 400],
      [right + 5, 5],
      [map.width - 5, 5],
      [map.width - 5, map.height - 40],
    ] as const) {
      // Moves the map so the pin lands on the target point.
      await page.evaluate(
        ([px, py]) => {
          const m = window.__map
          const at = m.project([10.3, 47.1])
          m.panBy([at.x - px, at.y - py], { duration: 0 })
        },
        [x, y] as const,
      )
      await settled(page)
      await hoverLngLat(page, [10.3, 47.1])
      await expect(tooltip(page)).toContainText('Arlberg East')
      const box = (await tooltip(page).boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(right)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(map.width)
      expect(box.y + box.height).toBeLessThanOrEqual(map.height)
    }
  })

  test('follows its pin through a drag, and goes when the map moves the pin away', async ({ page }) => {
    await load(page)
    await hoverLngLat(page, [10.3, 47.1])
    const pin = await pagePoint(page, [10.3, 47.1])
    const before = (await tooltip(page).boundingBox())!
    await page.mouse.down()
    await page.mouse.move(pin.x + 60, pin.y + 40, { steps: 5 })
    await expect
      .poll(async () => {
        const box = await tooltip(page).boundingBox()
        return box && [Math.round(box.x - before.x), Math.round(box.y - before.y)]
      })
      .toEqual([60, 40])
    await page.waitForTimeout(200)
    await page.mouse.up()
    await settled(page)
    await expect(tooltip(page)).toBeVisible()

    await page.evaluate(() => window.__map.panBy([200, 0], { duration: 300 }))
    await settled(page)
    await expect(tooltip(page)).toHaveCount(0)
  })
})

test.describe('with a mouse and another pointer', () => {
  test.skip(({ isMobile }) => isMobile, 'Needs a mouse.')

  test('a stylus shows no tooltip', async ({ page }) => {
    await load(page)
    const at = await pagePoint(page, [10.3, 47.1])
    const cdp = await page.context().newCDPSession(page)
    const pen = { ...at, pointerType: 'pen' } as const
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...pen })
    // The pin highlights, so the pen did reach it.
    await expect(row(page, /^Arlberg East/)).toHaveClass(/hover/)
    await expect(tooltip(page)).toHaveCount(0)
  })

  test('touching the map takes away the mouse tooltip', async ({ page }) => {
    await load(page)
    await hoverLngLat(page, [10.3, 47.1])
    await expect(tooltip(page)).toBeVisible()
    await page.locator('.maplibregl-canvas').dispatchEvent('pointerdown', { pointerType: 'touch' })
    await expect(tooltip(page)).toHaveCount(0)
  })
})

test('a tap shows no tooltip', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Taps are for touch screens.')
  await load(page, '/?good_for=expert')
  const at = await pagePoint(page, [10.3, 47.1])
  await page.touchscreen.tap(at.x, at.y)
  await page.waitForTimeout(500)
  await expect(tooltip(page)).toHaveCount(0)

  const west = await pagePoint(page, [10.2, 47.13])
  await page.touchscreen.tap(west.x, west.y)
  await expect(card(page)).toBeVisible()
  await expect(tooltip(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await expect(tooltip(page)).toHaveCount(0)
})
