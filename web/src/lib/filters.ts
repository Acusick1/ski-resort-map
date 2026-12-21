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

type RangeDef = {
  key: RangeKey
  label: string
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
    label: 'Summit elevation (m)',
    param: 'summit',
    value: (p) => p.summit_elevation_m,
  },
  { key: 'base', label: 'Base elevation (m)', param: 'base', value: (p) => p.base_elevation_m },
  { key: 'vertical', label: 'Vertical (m)', param: 'vertical', value: (p) => p.vertical_m },
  { key: 'pisteKm', label: 'Piste length (km)', param: 'piste_km', value: (p) => p.piste_km },
  {
    key: 'snow',
    label: 'Snow reliability (1–5, estimate)',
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

export const visibleAreas = (features: AreaFeature[], state: FilterState): AreaFeature[] =>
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
