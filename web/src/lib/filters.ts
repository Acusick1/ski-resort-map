import { LEVELS, type AreaFeature, type AreaProperties, type Level } from './types'

export type Range = { min: number | null; max: number | null }

export type FilterState = {
  summit: Range
  base: Range
  vertical: Range
  pisteKm: Range
  snow: Range
  glacier: boolean
  countries: string[]
  goodFor: Level[]
}

type RangeKey = 'summit' | 'base' | 'vertical' | 'pisteKm' | 'snow'
type SetKey = 'countries' | 'goodFor'

export type Extent = { min: number; max: number }

type RangeDef = {
  key: RangeKey
  label: string
  unit: string
  step: number
  param: string
  value: (p: AreaProperties) => number | null
}
type SetDef = {
  key: SetKey
  param: string
  values: (p: AreaProperties) => string[]
  valid: (v: string) => boolean
  order?: readonly string[]
  matches: (selected: string[], have: string[]) => boolean
}

export const RANGE_DEFS: RangeDef[] = [
  {
    key: 'summit',
    label: 'Summit elevation',
    unit: 'm',
    step: 100,
    param: 'summit',
    value: (p) => p.summit_elevation_m,
  },
  {
    key: 'base',
    label: 'Base elevation',
    unit: 'm',
    step: 100,
    param: 'base',
    value: (p) => p.base_elevation_m,
  },
  {
    key: 'vertical',
    label: 'Vertical',
    unit: 'm',
    step: 100,
    param: 'vertical',
    value: (p) => p.vertical_m,
  },
  {
    key: 'pisteKm',
    label: 'Piste length',
    unit: 'km',
    step: 10,
    param: 'piste_km',
    value: (p) => p.piste_km,
  },
  {
    key: 'snow',
    label: 'Snow reliability (1–5, estimate)',
    unit: '',
    step: 1,
    param: 'snow',
    value: (p) => p.snow?.value ?? null,
  },
]

export const SET_DEFS: SetDef[] = [
  {
    key: 'countries',
    param: 'country',
    values: (p) => p.countries,
    valid: (v) => /^[A-Z]{2}$/.test(v),
    matches: (selected, have) => selected.some((c) => have.includes(c)),
  },
  {
    key: 'goodFor',
    param: 'good_for',
    values: (p) => p.good_for,
    valid: (v) => (LEVELS as readonly string[]).includes(v),
    order: LEVELS,
    matches: (selected, have) => selected.every((l) => have.includes(l)),
  },
]

export type RangeExtents = Partial<Record<RangeKey, Extent>>

export const rangeExtents = (features: AreaFeature[]): RangeExtents => {
  const extents: RangeExtents = {}
  for (const d of RANGE_DEFS) {
    const values = features.map((f) => d.value(f.properties)).filter((v): v is number => v !== null)
    if (values.length === 0) continue
    const min = Math.floor(Math.min(...values) / d.step) * d.step
    const max = Math.ceil(Math.max(...values) / d.step) * d.step
    extents[d.key] = { min, max: max > min ? max : min + d.step }
  }
  return extents
}

const clamp = (n: number, { min, max }: Extent): number => Math.min(max, Math.max(min, n))

export const sliderValues = (range: Range, extent: Extent): [number, number] => [
  clamp(range.min ?? extent.min, extent),
  clamp(range.max ?? extent.max, extent),
]

export const boundFromHandle = (
  bound: 'min' | 'max',
  value: number,
  extent: Extent,
): number | null => (value === extent[bound] ? null : value)

export const formatSelection = ({ min, max }: Range, unit: string): string => {
  if (min === null && max === null) return 'Any'
  const num = (n: number): string => n.toLocaleString('en-US')
  const suffix = unit && ` ${unit}`
  if (min === null) return `≤ ${num(max as number)}${suffix}`
  if (max === null) return `≥ ${num(min)}${suffix}`
  return min === max ? `${num(min)}${suffix}` : `${num(min)} – ${num(max)}${suffix}`
}

const GLACIER_PARAM = 'glacier'

export const emptyFilters = (): FilterState => ({
  summit: { min: null, max: null },
  base: { min: null, max: null },
  vertical: { min: null, max: null },
  pisteKm: { min: null, max: null },
  snow: { min: null, max: null },
  glacier: false,
  countries: [],
  goodFor: [],
})

const inRange = (value: number | null, { min, max }: Range): boolean => {
  if (min === null && max === null) return true
  if (value === null) return false
  return (min === null || value >= min) && (max === null || value <= max)
}

export const matches = (p: AreaProperties, state: FilterState): boolean =>
  RANGE_DEFS.every((d) => inRange(d.value(p), state[d.key])) &&
  (!state.glacier || p.glacier) &&
  SET_DEFS.every((d) => {
    const selected: string[] = state[d.key]
    return selected.length === 0 || d.matches(selected, d.values(p))
  })

export const matchingAreas = (features: AreaFeature[], state: FilterState): AreaFeature[] =>
  features.filter((f) => matches(f.properties, state))

export const toSearchParams = (state: FilterState): URLSearchParams => {
  const params = new URLSearchParams()
  for (const d of RANGE_DEFS) {
    const { min, max } = state[d.key]
    if (min !== null) params.set(`${d.param}_min`, String(min))
    if (max !== null) params.set(`${d.param}_max`, String(max))
  }
  if (state.glacier) params.set(GLACIER_PARAM, '1')
  for (const d of SET_DEFS) {
    for (const v of state[d.key]) params.append(d.param, v)
  }
  return params
}

const parseNumber = (raw: string | null): number | null => {
  if (raw === null || raw.trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

export const fromSearchParams = (params: URLSearchParams): FilterState => {
  const state = emptyFilters()
  for (const d of RANGE_DEFS) {
    state[d.key] = {
      min: parseNumber(params.get(`${d.param}_min`)),
      max: parseNumber(params.get(`${d.param}_max`)),
    }
  }
  state.glacier = params.get(GLACIER_PARAM) === '1'
  for (const d of SET_DEFS) {
    const found = [...new Set(params.getAll(d.param))].filter(d.valid)
    const ordered = d.order ? d.order.filter((v) => found.includes(v)) : found
    ;(state as Record<SetKey, string[]>)[d.key] = ordered
  }
  return state
}

export const activeFilterCount = (state: FilterState): number =>
  RANGE_DEFS.reduce(
    (n, d) => n + (state[d.key].min === null ? 0 : 1) + (state[d.key].max === null ? 0 : 1),
    0,
  ) +
  (state.glacier ? 1 : 0) +
  SET_DEFS.reduce((n, d) => n + state[d.key].length, 0)
