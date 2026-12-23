import { DEFAULT_ALTITUDE, kmAbove } from './filters'
import { km } from './format'
import type { AreaFeature, AreaProperties } from './types'

export type SortKey = 'piste_km' | 'vertical' | 'km_above' | 'snow' | 'name'

export const DEFAULT_SORT: SortKey = 'piste_km'

export const SORTS: { key: SortKey; label: string }[] = [
  { key: 'piste_km', label: 'Piste km' },
  { key: 'vertical', label: 'Vertical' },
  { key: 'km_above', label: 'Km above altitude' },
  { key: 'snow', label: 'Snow reliability' },
  { key: 'name', label: 'Name' },
]

export const parseSort = (raw: string | null): SortKey =>
  SORTS.find((s) => s.key === raw)?.key ?? DEFAULT_SORT

// Areas that get a name label and a full-size pin.
export const LABEL_LIMIT = 20

// The list shows at most this many rows.
export const ROW_LIMIT = 100

// Screen pixels of the map not covered by the panel.
export type ScreenRect = { left: number; top: number; right: number; bottom: number }

// Pixels of the map's left and bottom edges that the panel covers.
export type Obscured = { left: number; bottom: number }

// Keeps the areas inside the unobscured map view.
export type Scope = (features: AreaFeature[]) => AreaFeature[]

export const scopeToView = (
  features: AreaFeature[],
  project: (lngLat: [number, number]) => { x: number; y: number },
  rect: ScreenRect,
): AreaFeature[] =>
  features.filter((f) => {
    const { x, y } = project(f.geometry.coordinates as [number, number])
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
  })

type NumericSort = Exclude<SortKey, 'name'>

const numeric = (sort: NumericSort, altitude: number): ((p: AreaProperties) => number | null) =>
  ({
    piste_km: (p: AreaProperties) => p.piste_km,
    vertical: (p: AreaProperties) => p.vertical_m,
    km_above: (p: AreaProperties) => kmAbove(p, altitude),
    snow: (p: AreaProperties) => p.snow?.value ?? null,
  })[sort]

// Nulls last; ties go to the larger area, then the id, so the order is stable.
const byNumber =
  (value: (p: AreaProperties) => number | null) =>
  (a: AreaFeature, b: AreaFeature): number => {
    const va = value(a.properties)
    const vb = value(b.properties)
    if (va !== vb) {
      if (va === null) return 1
      if (vb === null) return -1
      return vb - va
    }
    return b.properties.piste_km - a.properties.piste_km || a.properties.id.localeCompare(b.properties.id)
  }

const byName = (a: AreaFeature, b: AreaFeature): number => {
  const na = a.properties.name
  const nb = b.properties.name
  if (na !== nb && (na === null || nb === null)) return na === null ? 1 : -1
  return (na ?? '').localeCompare(nb ?? '', 'en') || a.properties.id.localeCompare(b.properties.id)
}

// `altitude` is the one the km-above sort counts from.
export const sortAreas = (
  features: AreaFeature[],
  sort: SortKey,
  altitude: number = DEFAULT_ALTITUDE,
): AreaFeature[] =>
  [...features].sort(sort === 'name' ? byName : byNumber(numeric(sort, altitude)))

// Labels follow a numeric sort; sorting by name would label only names starting with A.
export const labelTier = (
  inView: AreaFeature[],
  sort: SortKey,
  selectedId: string | null,
  altitude: number = DEFAULT_ALTITUDE,
): Set<string> => {
  const rank = sort === 'name' ? 'piste_km' : sort
  const top = sortAreas(inView, rank, altitude).slice(0, LABEL_LIMIT)
  const tier = new Set(top.map((f) => f.properties.id))
  if (selectedId !== null) tier.add(selectedId)
  return tier
}

// The value a row shows for the sort, when the row doesn't already show it.
export const sortValueLabel = (
  p: AreaProperties,
  sort: SortKey,
  altitude: number = DEFAULT_ALTITUDE,
): string | null => {
  if (sort === 'snow') return `Snow ${p.snow === null ? '–' : `${p.snow.value}/5`}`
  if (sort === 'km_above') return `${km(kmAbove(p, altitude))} above ${altitude.toLocaleString('en')} m`
  return null
}

// Whether the areas in view are known yet: that takes both the data and the first map view.
export type ResultsStatus = 'loading' | 'failed' | 'ready'
