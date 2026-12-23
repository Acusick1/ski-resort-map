import { expect, test, type Page } from '@playwright/test'
import { heading, row, stubTiles } from './helpers'

const DATA = '**/data/linked-areas.geojson'
const ALL_FOUR = '/#map=4/45/5.6'

const panel = (page: Page) => page.getByRole('region', { name: 'Ski areas', exact: true })

test('while the data loads the panel says so, then gives the count', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await stubTiles(page)
  await page.route(DATA, async (route) => {
    await held
    await route.continue()
  })
  await page.goto(ALL_FOUR)
  await expect(heading(page)).toHaveText('Loading ski areas…')
  await expect(page.getByText('Loading ski areas…')).toHaveCount(1)
  await expect(panel(page)).not.toContainText(/\d+ in map view|matching/i)
  // Screen readers announce a change only within a live region that stays in place.
  const live = await heading(page).elementHandle()
  expect(await live!.getAttribute('aria-live')).toBe('polite')

  release()
  await expect(heading(page)).toHaveText('4 in map view of 4 matching')
  await expect(row(page, /^Chamonix Valley/)).toBeVisible()
  expect(await live!.evaluate((el) => el.isConnected && el.textContent)).toContain('4 in map view')
})

for (const [failure, message] of [
  ['an error response', 'HTTP 500'],
  ['no response', ''],
] as const) {
  test(`when the data fails with ${failure} the panel does not claim that nothing matches`, async ({ page }) => {
    await stubTiles(page)
    await page.route(DATA, (route) => (message ? route.fulfill({ status: 500 }) : route.abort()))
    await page.goto(ALL_FOUR)
    await expect(page.getByRole('alert')).toContainText('Could not load ski area data')
    await expect(page.getByRole('alert')).toContainText(message)
    await expect(heading(page)).toHaveText('Ski areas unavailable')
    await expect(panel(page)).not.toContainText(/loading|\d+ in map view|matching/i)
  })
}
