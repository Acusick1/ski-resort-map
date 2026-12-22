import { countryName, LEVEL_LABELS, num, withUnit } from './format'
import { rangeLabel } from './stops'
import { LEVELS, type AreaFeature, type AreaProperties, type Level } from './types'

export type Range = { min: number | null; max: number | null }

// Altitudes the km-above filter offers; each is a multiple of 500 m, so a band edge.
export const ALTITUDES = [1500, 2000, 2500, 3000] as const
export type Altitude = (typeof ALTITUDES)[number]
export const DEFAULT_ALTITUDE: Altitude = 2000

export type FilterState = {
  altitude: Altitude
  // Minimum km of piste above `altitude`.
  kmAbove: number | null
  vertical: Range
  pisteKm: Range
  snow: Range
  glacier: boolean
  countries: string[]
  goodFor: Level[]
}

type RangeKey = 'vertical' | 'pisteKm' | 'snow'
type SetKey = 'countries' | 'goodFor'

type RangeDef = {
  key: RangeKey
  label: string
  unit: string
  param: string
  value: (p: AreaProperties) => number | null
  // Its applied-filter label: a short name, the group it belongs to and text after the values,
  // which defaults to the unit.
  applied: { name: string; group: FilterGroup; suffix?: string }
}
type SetDef = {
  key: SetKey
  param: string
  values: (p: AreaProperties) => string[]
  valid: (v: string) => boolean
  order?: readonly string[]
  matches: (selected: string[], have: string[]) => boolean
}

export const RANGE_DEFS: Record<RangeKey, RangeDef> = {
  pisteKm: {
    key: 'pisteKm',
    label: 'Piste length',
    unit: 'km',
    param: 'piste_km',
    value: (p) => p.piste_km,
    applied: { name: 'Pistes', group: 'size' },
  },
  vertical: {
    key: 'vertical',
    label: 'Vertical',
    unit: 'm',
    param: 'vertical',
    value: (p) => p.vertical_m,
    applied: { name: 'Vertical', group: 'size' },
  },
  snow: {
    key: 'snow',
    label: 'Snow reliability (1–5, estimate)',
    unit: '',
    param: 'snow',
    value: (p) => p.snow?.value ?? null,
    applied: { name: 'Snow', group: 'snow', suffix: '/5' },
  },
}
const RANGES = Object.values(RANGE_DEFS)

const SET_DEFS: SetDef[] = [
  {
    key: 'countries',
    param: 'country',
    values: (p) => p.countries,
    valid: (v) => /^[A-Z]{2}$/.test(v),
    // An area spanning a border matches if any of its countries is selected.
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

// Bands are keyed by their floor; the altitude is a band edge, so whole bands suffice.
export const kmAbove = (p: AreaProperties, altitude: number): number =>
  Object.entries(p.piste_km_by_band).reduce(
    (sum, [floor, km]) => (Number(floor) >= altitude ? sum + km : sum),
    0,
  )

// No area has less than 0 km, so a minimum of 0 or below filters nothing and means no minimum.
export const normaliseKmAbove = (value: number | null): number | null =>
  value !== null && value > 0 ? value : null

export const emptyFilters = (): FilterState => ({
  altitude: DEFAULT_ALTITUDE,
  kmAbove: null,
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
  (state.kmAbove === null || kmAbove(p, state.altitude) >= state.kmAbove) &&
  RANGES.every((d) => inRange(d.value(p), state[d.key])) &&
  (!state.glacier || p.glacier) &&
  SET_DEFS.every((d) => {
    const selected: string[] = state[d.key]
    return selected.length === 0 || d.matches(selected, d.values(p))
  })

export const matchingAreas = (features: AreaFeature[], state: FilterState): AreaFeature[] =>
  features.filter((f) => matches(f.properties, state))

// The countries that have at least one area, by English name.
export const countryOptions = (features: AreaFeature[]): string[] =>
  [...new Set(features.flatMap((f) => f.properties.countries))].sort((a, b) =>
    countryName(a).localeCompare(countryName(b), 'en'),
  )

const GLACIER_PARAM = 'glacier'
const ALTITUDE_PARAM = 'altitude'
const KM_ABOVE_PARAM = 'km_above_min'

export const toSearchParams = (state: FilterState): URLSearchParams => {
  const params = new URLSearchParams()
  if (state.altitude !== DEFAULT_ALTITUDE) params.set(ALTITUDE_PARAM, String(state.altitude))
  if (state.kmAbove !== null) params.set(KM_ABOVE_PARAM, String(state.kmAbove))
  for (const d of RANGES) {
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

const parseAltitude = (raw: string | null): Altitude =>
  ALTITUDES.find((a) => String(a) === raw) ?? DEFAULT_ALTITUDE

// Parameters it doesn't know, such as the retired `summit_*` and `base_*`, are ignored.
export const fromSearchParams = (params: URLSearchParams): FilterState => {
  const state = emptyFilters()
  state.altitude = parseAltitude(params.get(ALTITUDE_PARAM))
  state.kmAbove = normaliseKmAbove(parseNumber(params.get(KM_ABOVE_PARAM)))
  for (const d of RANGES) {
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

const rangeText = ({ min, max }: Range): string =>
  min !== null && max !== null
    ? min === max
      ? num(min)
      : `${num(min)}–${num(max)}`
    : min !== null
      ? `≥ ${num(min)}`
      : `≤ ${num(max as number)}`

export type FilterGroup = 'altitude' | 'size' | 'level' | 'snow' | 'country'

export type AppliedFilter = {
  key: string
  group: FilterGroup
  label: string
  remove: (state: FilterState) => void
}

// One removable entry per active filter, in the order the groups appear.
export const appliedFilters = (state: FilterState): AppliedFilter[] => {
  const applied: AppliedFilter[] = []
  if (state.kmAbove !== null) {
    applied.push({
      key: 'kmAbove',
      group: 'altitude',
      label: `≥ ${num(state.kmAbove)} km above ${num(state.altitude)} m`,
      remove: (s) => (s.kmAbove = null),
    })
  }
  for (const { key, applied: label, unit } of RANGES) {
    const range = state[key]
    if (range.min === null && range.max === null) continue
    applied.push({
      key,
      group: label.group,
      label: `${label.name} ${label.suffix === undefined ? withUnit(rangeText(range), unit) : rangeText(range) + label.suffix}`,
      remove: (s) => (s[key] = { min: null, max: null }),
    })
  }
  for (const level of state.goodFor) {
    applied.push({
      key: `goodFor:${level}`,
      group: 'level',
      label: LEVEL_LABELS[level],
      remove: (s) => (s.goodFor = s.goodFor.filter((l) => l !== level)),
    })
  }
  if (state.glacier) {
    applied.push({ key: 'glacier', group: 'snow', label: 'Glacier', remove: (s) => (s.glacier = false) })
  }
  for (const code of state.countries) {
    applied.push({
      key: `country:${code}`,
      group: 'country',
      label: countryName(code),
      remove: (s) => (s.countries = s.countries.filter((c) => c !== code)),
    })
  }
  return applied
}

export const clearGroup = (state: FilterState, group: FilterGroup): void => {
  for (const f of appliedFilters(state)) if (f.group === group) f.remove(state)
}

// A group's value in words: what is set, or what having nothing set means.
export const groupSummary = (
  state: FilterState,
  group: Exclude<FilterGroup, 'level'>,
  features: AreaFeature[],
): string => {
  const set = appliedFilters(state).filter((f) => f.group === group)
  if (set.length > 0) return set.map((f) => f.label).join(', ')
  if (group === 'altitude') return `Any km above ${num(state.altitude)} m`
  if (group === 'snow') return 'Any reliability'
  if (group === 'country') return 'All countries'
  if (features.length === 0) return 'Any size'
  const { value, unit } = RANGE_DEFS.pisteKm
  return rangeLabel(
    { min: null, max: null },
    features.map((f) => value(f.properties)),
    unit,
  )
}
