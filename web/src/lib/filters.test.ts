import { describe, expect, it } from 'vitest'
import {
  appliedFilters,
  countryOptions,
  emptyFilters,
  fromSearchParams,
  clearGroup,
  groupSummary,
  kmAbove,
  normaliseKmAbove,
  matchingAreas,
  toSearchParams,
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
  area('low', {
    vertical_m: 500,
    piste_km: 10,
    piste_km_by_band: { '1000': 6, '1250': 4 },
    good_for: ['beginner'],
    snow: { value: 1, kind: 'estimate' },
  }),
  area('mid', {
    piste_km_by_band: { '1750': 20, '2000': 15, '2250': 10 },
    countries: ['FR', 'CH'],
    good_for: ['beginner', 'intermediate'],
    snow: { value: 3, kind: 'estimate' },
  }),
  area('high', {
    piste_km_by_band: { '2000': 10, '2500': 20, '3000': 15 },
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

describe('normaliseKmAbove', () => {
  it('means no minimum at 0 or below', () => {
    expect([null, 0, -5].map(normaliseKmAbove)).toEqual([null, null, null])
  })

  it('keeps any minimum above 0', () => {
    expect([0.1, 1, 50].map(normaliseKmAbove)).toEqual([0.1, 1, 50])
  })
})

describe('kmAbove', () => {
  it('sums the bands whose floor is at or above the altitude', () => {
    const p = features[2].properties
    expect(kmAbove(p, 1500)).toBe(45)
    expect(kmAbove(p, 2000)).toBe(45)
    expect(kmAbove(p, 2500)).toBe(35)
    expect(kmAbove(p, 3000)).toBe(15)
  })

  it('is zero without bands above', () => {
    expect(kmAbove(features[0].properties, 2000)).toBe(0)
    expect(kmAbove(features[3].properties, 1500)).toBe(0)
  })
})

describe('matchingAreas', () => {
  it('shows everything for the empty state', () => {
    expect(ids(emptyFilters())).toEqual(['low', 'mid', 'high', 'unknown'])
  })

  it('matches on km of piste above the chosen altitude, inclusive', () => {
    expect(ids(withState({ kmAbove: 25 }))).toEqual(['mid', 'high'])
    expect(ids(withState({ kmAbove: 25, altitude: 2500 }))).toEqual(['high'])
    expect(ids(withState({ kmAbove: 35, altitude: 2500 }))).toEqual(['high'])
    expect(ids(withState({ kmAbove: 36, altitude: 2500 }))).toEqual([])
    expect(ids(withState({ kmAbove: 40, altitude: 1500 }))).toEqual(['mid', 'high'])
  })

  it('ignores the altitude when there is no km minimum', () => {
    expect(ids(withState({ altitude: 3000 }))).toEqual(['low', 'mid', 'high', 'unknown'])
  })

  it('treats range bounds as inclusive', () => {
    const at = (min: number | null, max: number | null) => ids(withState({ pisteKm: { min, max } }))
    expect(at(10, 50)).toEqual(['low', 'mid', 'high', 'unknown'])
    expect(at(11, null)).toEqual(['mid', 'high', 'unknown'])
    expect(at(null, 10)).toEqual(['low'])
    expect(at(null, 9.9)).toEqual([])
  })

  it('takes bounds that fall between slider stops', () => {
    expect(ids(withState({ vertical: { min: 501, max: null } }))).toEqual(['mid', 'high'])
    expect(ids(withState({ pisteKm: { min: 9.5, max: 10.5 } }))).toEqual(['low'])
  })

  it('excludes null values when a bound is set', () => {
    expect(ids(withState({ vertical: { min: 0, max: null } }))).not.toContain('unknown')
    expect(ids(withState({ vertical: { min: null, max: 5000 } }))).not.toContain('unknown')
  })

  it('combines ranges', () => {
    expect(
      ids(withState({ vertical: { min: 1000, max: null }, kmAbove: 25 })),
    ).toEqual(['mid', 'high'])
  })

  it('matches any selected country, so a cross-border area matches either side', () => {
    expect(ids(withState({ countries: ['FR'] }))).toEqual(['mid'])
    expect(ids(withState({ countries: ['CH'] }))).toEqual(['mid', 'high'])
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
    expect(ids(withState({ glacier: true, countries: ['FR'] }))).toEqual([])
  })
})

describe('countryOptions', () => {
  it('lists each country with an area once, by English name', () => {
    expect(countryOptions(features)).toEqual(['AT', 'FR', 'ES', 'CH'])
  })
})

describe('URL encoding', () => {
  const full: FilterState = {
    altitude: 2500,
    kmAbove: 12.5,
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

  it('keeps the existing parameter names', () => {
    const params = toSearchParams(full)
    expect(params.get('piste_km_min')).toBe('10')
    expect(params.get('piste_km_max')).toBe('250')
    expect(params.get('vertical_min')).toBe('800')
    expect(params.get('snow_min')).toBe('2')
    expect(params.get('snow_max')).toBe('5')
    expect(params.get('glacier')).toBe('1')
    expect(params.getAll('country')).toEqual(['AT', 'CH'])
    expect(params.getAll('good_for')).toEqual(['beginner', 'expert'])
  })

  it('adds the altitude filter, leaving the default altitude out', () => {
    expect(toSearchParams(full).get('altitude')).toBe('2500')
    expect(toSearchParams(full).get('km_above_min')).toBe('12.5')
    expect(toSearchParams(withState({ kmAbove: 5 })).toString()).toBe('km_above_min=5')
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

  it('reads links made before the rework', () => {
    const params = new URLSearchParams(
      'piste_km_min=50&piste_km_max=300&vertical_max=1500&snow_min=3&snow_max=4&glacier=1&country=FR&good_for=expert',
    )
    expect(fromSearchParams(params)).toEqual(
      withState({
        pisteKm: { min: 50, max: 300 },
        vertical: { min: null, max: 1500 },
        snow: { min: 3, max: 4 },
        glacier: true,
        countries: ['FR'],
        goodFor: ['expert'],
      }),
    )
  })

  it('drops the retired summit and base parameters', () => {
    const params = new URLSearchParams('summit_min=2000&summit_max=3500&base_min=1000&base_max=1800&good_for=expert')
    const state = fromSearchParams(params)
    expect(state).toEqual(withState({ goodFor: ['expert'] }))
    expect(toSearchParams(state).toString()).toBe('good_for=expert')
  })

  it.each(['0', '-5'])('treats a km-above minimum of %s as no minimum', (min) => {
    const state = fromSearchParams(new URLSearchParams({ km_above_min: min }))
    expect(state).toEqual(emptyFilters())
    expect(toSearchParams(state).toString()).toBe('')
  })

  it('ignores invalid and unknown params', () => {
    const params = new URLSearchParams(
      'altitude=2250&km_above_min=lots&glacier=yes&snow_max=high&piste_km_max=Infinity&vertical_min=900&bogus=1&country=fr&country=FRA&country=AT&country=AT&good_for=pro&good_for=expert&good_for=expert',
    )
    expect(fromSearchParams(params)).toEqual({
      ...emptyFilters(),
      vertical: { min: 900, max: null },
      countries: ['AT'],
      goodFor: ['expert'],
    })
  })
})

describe('appliedFilters', () => {
  const state = withState({
    altitude: 2500,
    kmAbove: 20,
    pisteKm: { min: 10, max: 515 },
    vertical: { min: 1000, max: null },
    snow: { min: 3, max: null },
    glacier: true,
    goodFor: ['expert'],
    countries: ['CH', 'FR'],
  })

  it('lists one label per active filter', () => {
    expect(appliedFilters(state).map((f) => f.label)).toEqual([
      '≥ 20 km above 2,500 m',
      'Pistes 10–515 km',
      'Vertical ≥ 1,000 m',
      'Snow ≥ 3/5',
      'Expert',
      'Glacier',
      'Switzerland',
      'France',
    ])
    expect(appliedFilters(emptyFilters())).toEqual([])
  })

  it('removes only its own filter', () => {
    for (const f of appliedFilters(state)) {
      const next = structuredClone(state)
      appliedFilters(next).find((g) => g.key === f.key)!.remove(next)
      expect(appliedFilters(next).map((g) => g.key)).toEqual(
        appliedFilters(state).map((g) => g.key).filter((k) => k !== f.key),
      )
    }
  })

  it('keeps the chosen altitude when the km minimum is removed', () => {
    const next = structuredClone(state)
    appliedFilters(next)[0].remove(next)
    expect(next.kmAbove).toBeNull()
    expect(next.altitude).toBe(2500)
  })

  it('clears every filter in one group and no other', () => {
    const next = structuredClone(state)
    clearGroup(next, 'size')
    expect(appliedFilters(next).map((f) => f.key)).toEqual([
      'kmAbove',
      'snow',
      'goodFor:expert',
      'glacier',
      'country:CH',
      'country:FR',
    ])
  })
})

describe('groupSummary', () => {
  const areas = [area('small', { piste_km: 9.6 }), area('large', { piste_km: 514.5 })]

  it('says what having nothing set means', () => {
    const none = withState({ altitude: 2500 })
    expect(groupSummary(none, 'altitude', areas)).toBe('Any km above 2,500 m')
    expect(groupSummary(none, 'size', areas)).toBe('9–515 km')
    expect(groupSummary(none, 'size', [])).toBe('Any size')
    expect(groupSummary(none, 'snow', areas)).toBe('Any reliability')
    expect(groupSummary(none, 'country', areas)).toBe('All countries')
  })

  it('lists what is set', () => {
    const some = withState({
      kmAbove: 7.5,
      pisteKm: { min: 50, max: null },
      vertical: { min: null, max: 900 },
      snow: { min: 3, max: null },
      glacier: true,
      countries: ['CH', 'FR'],
    })
    expect(groupSummary(some, 'altitude', areas)).toBe('≥ 7.5 km above 2,000 m')
    expect(groupSummary(some, 'size', areas)).toBe('Pistes ≥ 50 km, Vertical ≤ 900 m')
    expect(groupSummary(some, 'snow', areas)).toBe('Snow ≥ 3/5, Glacier')
    expect(groupSummary(some, 'country', areas)).toBe('Switzerland, France')
  })
})
