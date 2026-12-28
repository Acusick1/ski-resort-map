import { expect, test, type Route } from '@playwright/test'
import { DATA, heading, holdData, row, skiPanel, stubTiles } from './helpers'

const ALL_FOUR = '/?tab=custom#map=4/45/5.6'

test('while the data loads the panel says so, then gives the count', async ({ page }) => {
  await stubTiles(page)
  const release = await holdData(page)
  await page.goto(ALL_FOUR)
  await expect(heading(page)).toHaveText('Loading ski areas…')
  await expect(page.getByText('Loading ski areas…')).toHaveCount(1)
  await expect(skiPanel(page)).not.toContainText(/\d+ in map view|matching/i)
  // Screen readers announce a change only within a live region that stays in place.
  const live = await heading(page).elementHandle()
  expect(await live!.getAttribute('aria-live')).toBe('polite')

  release()
  await expect(heading(page)).toHaveText('4 in map view of 4 matching')
  await expect(row(page, /^Chamonix Valley/)).toBeVisible()
  expect(await live!.evaluate((el) => el.isConnected && el.textContent)).toContain('4 in map view')
})

const FAILURES: [string, (route: Route) => Promise<void>, string][] = [
  ['fails with an error response', (route) => route.fulfill({ status: 500 }), 'HTTP 500'],
  ['gets no response', (route) => route.abort(), 'Could not load'],
  ['is not a set of areas', (route) => route.fulfill({ json: {} }), 'not a set of areas'],
  ['is null', (route) => route.fulfill({ json: null }), 'not a set of areas'],
]

for (const [failure, respond, message] of FAILURES) {
  test(`when the data ${failure} the panel does not claim that nothing matches`, async ({ page }) => {
    await stubTiles(page)
    await page.route(DATA, respond)
    await page.goto(ALL_FOUR)
    await expect(page.getByRole('alert')).toContainText('Could not load ski area data')
    await expect(page.getByRole('alert')).toContainText(message)
    await expect(heading(page)).toHaveText('Ski areas unavailable')
    await expect(skiPanel(page)).not.toContainText(/loading|\d+ in map view|matching/i)
  })
}
