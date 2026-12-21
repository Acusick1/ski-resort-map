import { describe, expect, it } from 'vitest'
import {
  activeFilterCount,
  boundFromHandle,
  emptyFilters,
  formatSelection,
  fromSearchParams,
  rangeExtents,
  sliderValues,
  toSearchParams,
  matchingAreas,
  type FilterState,
} from './filters'
import type { AreaFeature, Level } from './types'

const area = (
  id: string,
  over: Partial<AreaFeature['properties']> = {},
): AreaFeature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [0, 0] },
  properties: {
    id,
    name: id,
    countries: ['AT'],
    summit_elevation_m: 2000,
    base_elevation_m: 1000,
    vertical_m: 1000,
    piste_km: 50,
    piste_km_by_difficulty: { green: 0, blue: 0, red: 0, black: 0 },
    piste_km_by_band: {},
    freeride_km: 0,
    good_for: [],
    snow: null,
    glacier: false,
    villages: [],
    lift_count: 1,
    openskimap_url: '',
    ...over,
  },
})

const features: AreaFeature[] = [
  area('low', { summit_elevation_m: 1500, vertical_m: 500, piste_km: 10, good_for: ['beginner'], snow: { value: 1, kind: 'estimate' } }),
  area('mid', {
    countries: ['FR', 'CH'],
    good_for: ['beginner', 'intermediate'],
    snow: { value: 3, kind: 'estimate' },
  }),
  area('high', {
    summit_elevation_m: 3000,
    countries: ['CH'],
    good_for: ['expert'],
    snow: { value: 5, kind: 'estimate' },
    glacier: true,
  }),
  area('unknown', {
    countries: ['ES'],
    summit_elevation_m: null,
    base_elevation_m: null,
    vertical_m: null,
    good_for: ['beginner', 'expert'],
  }),
]

const ids = (state: FilterState): string[] =>
  matchingAreas(features, state).map((f) => f.properties.id)

const withState = (over: Partial<FilterState>): FilterState => ({ ...emptyFilters(), ...over })

describe('matchingAreas', () => {
  it('shows everything for the empty state', () => {
    expect(ids(emptyFilters())).toEqual(['low', 'mid', 'high', 'unknown'])
  })

  it('treats range bounds as inclusive', () => {
    const at = (min: number | null, max: number | null) =>
      ids(withState({ summit: { min, max } }))
    expect(at(1500, 2000)).toEqual(['low', 'mid'])
    expect(at(1501, null)).toEqual(['mid', 'high'])
    expect(at(null, 1499)).toEqual([])
    expect(at(3000, 3000)).toEqual(['high'])
    expect(at(null, 2999)).toEqual(['low', 'mid'])
  })

  it('excludes null values when a bound is set', () => {
    expect(ids(withState({ vertical: { min: 0, max: null } }))).not.toContain('unknown')
    expect(ids(withState({ vertical: { min: null, max: 5000 } }))).not.toContain('unknown')
  })

  it('combines ranges', () => {
    expect(
      ids(withState({ summit: { min: 1500, max: null }, pisteKm: { min: null, max: 20 } })),
    ).toEqual(['low'])
  })

  it('matches any selected country', () => {
    expect(ids(withState({ countries: ['FR'] }))).toEqual(['mid'])
    expect(ids(withState({ countries: ['CH', 'ES'] }))).toEqual(['mid', 'high', 'unknown'])
  })

  it('requires all selected levels', () => {
    expect(ids(withState({ goodFor: ['beginner'] }))).toEqual(['low', 'mid', 'unknown'])
    expect(ids(withState({ goodFor: ['beginner', 'expert'] }))).toEqual(['unknown'])
  })

  it('filters by snow reliability with inclusive bounds and excludes unknown', () => {
    const at = (min: number | null, max: number | null) => ids(withState({ snow: { min, max } }))
    expect(at(3, null)).toEqual(['mid', 'high'])
    expect(at(null, 3)).toEqual(['low', 'mid'])
    expect(at(2, 4)).toEqual(['mid'])
    expect(at(1, 5)).toEqual(['low', 'mid', 'high'])
  })

  it('shows only glacier areas when the glacier filter is on', () => {
    expect(ids(withState({ glacier: true }))).toEqual(['high'])
    expect(ids(withState({ glacier: false }))).toEqual(['low', 'mid', 'high', 'unknown'])
    expect(ids(withState({ glacier: true, countries: ['FR'] }))).toEqual([])
  })

  it('combines country and good-for', () => {
    expect(ids(withState({ countries: ['CH'], goodFor: ['expert'] }))).toEqual(['high'])
  })
})

describe('URL encoding', () => {
  const full: FilterState = {
    summit: { min: 1500, max: 3000 },
    base: { min: null, max: 1200.5 },
    vertical: { min: 800, max: null },
    pisteKm: { min: 10, max: 250 },
    snow: { min: 2, max: 5 },
    glacier: true,
    countries: ['AT', 'CH'],
    goodFor: ['beginner', 'expert'],
  }

  it('encodes the empty state to no params', () => {
    expect(toSearchParams(emptyFilters()).toString()).toBe('')
  })

  it('uses separate params', () => {
    const params = toSearchParams(full)
    expect(params.get('summit_min')).toBe('1500')
    expect(params.getAll('country')).toEqual(['AT', 'CH'])
    expect(params.getAll('good_for')).toEqual(['beginner', 'expert'])
    expect(params.get('snow_min')).toBe('2')
    expect(params.get('glacier')).toBe('1')
  })

  it('round-trips every filter', () => {
    expect(fromSearchParams(toSearchParams(full))).toEqual(full)
  })

  it.each<[Level[]]>([[['beginner']], [['intermediate']], [['expert']], [['intermediate', 'expert']]])(
    'round-trips good-for %j',
    (goodFor) => {
      const state = withState({ goodFor })
      expect(fromSearchParams(toSearchParams(state))).toEqual(state)
    },
  )

  it('round-trips the glacier filter alone and omits it when off', () => {
    const state = withState({ glacier: true })
    expect(toSearchParams(state).toString()).toBe('glacier=1')
    expect(fromSearchParams(toSearchParams(state))).toEqual(state)
    expect(toSearchParams(withState({ glacier: false })).has('glacier')).toBe(false)
  })

  it('round-trips a snow bound', () => {
    const state = withState({ snow: { min: 4, max: null } })
    expect(fromSearchParams(toSearchParams(state))).toEqual(state)
  })

  it('ignores invalid and unknown params', () => {
    const params = new URLSearchParams(
      'summit_min=abc&glacier=yes&snow_max=high&summit_max=Infinity&base_min=&vertical_min=900&bogus=1&country=fr&country=FRA&country=AT&country=AT&good_for=pro&good_for=expert&good_for=expert',
    )
    expect(fromSearchParams(params)).toEqual({
      ...emptyFilters(),
      vertical: { min: 900, max: null },
      countries: ['AT'],
      goodFor: ['expert'],
    })
  })
})

describe('rangeExtents', () => {
  it('rounds the data extent outwards to each def step', () => {
    const extents = rangeExtents(features)
    expect(extents.summit).toEqual({ min: 1500, max: 3000 })
    expect(extents.vertical).toEqual({ min: 500, max: 1000 })
    expect(extents.pisteKm).toEqual({ min: 10, max: 50 })
    expect(extents.snow).toEqual({ min: 1, max: 5 })
  })

  it('rounds non-aligned values down for min and up for max', () => {
    const extents = rangeExtents([
      area('a', { summit_elevation_m: 1234, piste_km: 12.5 }),
      area('b', { summit_elevation_m: 3401, piste_km: 160.5 }),
    ])
    expect(extents.summit).toEqual({ min: 1200, max: 3500 })
    expect(extents.pisteKm).toEqual({ min: 10, max: 170 })
  })

  it('ignores unknown values and omits ranges with no data', () => {
    const extents = rangeExtents([area('a', { base_elevation_m: null, snow: null })])
    expect(extents.base).toBeUndefined()
    expect(extents.snow).toBeUndefined()
  })

  it('widens a single-value extent by one step', () => {
    expect(rangeExtents([area('a', { summit_elevation_m: 2000 })]).summit).toEqual({
      min: 2000,
      max: 2100,
    })
  })

  it('is empty without areas', () => {
    expect(rangeExtents([])).toEqual({})
  })
})

describe('slider mapping', () => {
  const extent = { min: 1000, max: 3000 }

  it('puts null bounds on the extent ends', () => {
    expect(sliderValues({ min: null, max: null }, extent)).toEqual([1000, 3000])
  })

  it('clamps out-of-extent values for display only', () => {
    expect(sliderValues({ min: 200, max: 9000 }, extent)).toEqual([1000, 3000])
    expect(sliderValues({ min: 9000, max: null }, extent)).toEqual([3000, 3000])
  })

  it('maps a handle at its end to null, otherwise to the value', () => {
    expect(boundFromHandle('min', 1000, extent)).toBeNull()
    expect(boundFromHandle('min', 1200, extent)).toBe(1200)
    expect(boundFromHandle('max', 3000, extent)).toBeNull()
    expect(boundFromHandle('max', 2900, extent)).toBe(2900)
  })

  it('formats the selection from the real filter, not the clamped handles', () => {
    expect(formatSelection({ min: null, max: null }, 'm')).toBe('Any')
    expect(formatSelection({ min: 1200, max: 2400 }, 'm')).toBe('1,200 – 2,400 m')
    expect(formatSelection({ min: 1200, max: null }, 'm')).toBe('≥ 1,200 m')
    expect(formatSelection({ min: null, max: 2400 }, 'm')).toBe('≤ 2,400 m')
    expect(formatSelection({ min: 2, max: 4 }, '')).toBe('2 – 4')
    expect(formatSelection({ min: 100, max: null }, 'm')).toBe('≥ 100 m')
    expect(formatSelection({ min: 2000, max: 2000 }, 'm')).toBe('2,000 m')
  })
})

describe('activeFilterCount', () => {
  it('counts each set bound, the glacier flag and each selected value', () => {
    expect(activeFilterCount(emptyFilters())).toBe(0)
    const state = emptyFilters()
    state.summit = { min: 2000, max: 3000 }
    state.glacier = true
    state.countries = ['AT', 'CH']
    expect(activeFilterCount(state)).toBe(5)
  })
})
