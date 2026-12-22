import type { Locator, Page } from '@playwright/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { SOURCE } from '../src/lib/layers'

declare global {
  interface Window {
    __map: MapLibreMap
  }
}

const STUB_STYLE = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  // Carries the attribution the real tiles do, which decides how tall the control is.
  sources: {
    tiles: {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
      attribution: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#dde6ee' } },
    { id: 'tiles', type: 'line', source: 'tiles' },
  ],
}

export const stubTiles = async (page: Page) => {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === 'http://localhost:4173') return route.continue()
    if (url.origin === 'https://tiles.openfreemap.org') {
      if (url.pathname.startsWith('/styles/')) return route.fulfill({ json: STUB_STYLE })
      return route.fulfill({ status: 200, body: '' })
    }
    return route.abort()
  })
}

export const waitForMapIdle = (page: Page) =>
  page.waitForFunction((source) => {
    const map = window.__map
    return map?.getSource(source) !== undefined && map.loaded()
  }, SOURCE)

export const heading = (page: Page) => page.getByTestId('match-count')
export const card = (page: Page) => page.getByRole('complementary', { name: 'Area details' })
export const row = (page: Page, name: RegExp) => page.getByRole('button', { name })

export const jumpTo = async (page: Page, center: [number, number], zoom: number) => {
  await page.evaluate(([c, z]) => window.__map.jumpTo({ center: c as [number, number], zoom: z as number }), [
    center,
    zoom,
  ] as const)
  await page.waitForFunction(() => window.__map.loaded())
}

export const settled = (page: Page) => page.waitForFunction(() => window.__map.loaded() && !window.__map.isMoving())

export const view = (page: Page) =>
  page.evaluate(() => {
    const c = window.__map.getCenter()
    return { lng: c.lng, lat: c.lat, zoom: window.__map.getZoom() }
  })

export const filtersHeading = (page: Page) => filtersSection(page).getByRole('button', { name: /^Filters/ })
export const filtersSection = (page: Page) => page.getByRole('region', { name: 'Filters', exact: true })
export const filterRow = (page: Page, label: string) =>
  filtersSection(page).getByRole('button', { name: new RegExp(`^${label}`) })

const setExpanded = async (button: Locator, expanded: boolean) => {
  if ((await button.getAttribute('aria-expanded')) !== String(expanded)) await button.click()
}

export const openFilters = (page: Page) => setExpanded(filtersHeading(page), true)
export const collapseFilters = (page: Page) => setExpanded(filtersHeading(page), false)

// Shows a filter's controls, opening the section first on a phone.
export const expandFilter = async (page: Page, label: string) => {
  await openFilters(page)
  await setExpanded(filterRow(page, label), true)
}
