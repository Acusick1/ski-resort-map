import { describe, expect, it } from 'vitest'
import {
  emptyFilters,
  fromSearchParams,
  toSearchParams,
  visibleAreas,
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
  visibleAreas(features, state).map((f) => f.properties.id)

const withState = (over: Partial<FilterState>): FilterState => ({ ...emptyFilters(), ...over })

describe('visibleAreas', () => {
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
