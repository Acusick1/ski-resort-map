import { describe, expect, it } from 'vitest'
import { parseTab, rankAreas, rankingOf, RANKED_TABS, startTab, type Ranking, type Tab } from './tabs'
import type { AreaFeature, AreaProperties } from './types'

const area = (id: string, over: Partial<AreaProperties>): AreaFeature => ({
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
    lift_count: 0,
    openskimap_url: '',
    ...over,
  },
})

const ranking = (id: Tab['id'], setting: string): Ranking => rankingOf({ id, setting })!
const ids = (features: AreaFeature[], r: Ranking): string[] => rankAreas(features, r).map((f) => f.properties.id)
const mix = (green: number, blue: number, red: number, black: number) => ({ green, blue, red, black })

describe('Size', () => {
  const features = [area('small', { piste_km: 30 }), area('big', { piste_km: 250 }), area('mid', { piste_km: 120 })]

  it('ranks by piste km, above the chosen size', () => {
    expect(ids(features, ranking('size', 'any'))).toEqual(['big', 'mid', 'small'])
    expect(ids(features, ranking('size', '100'))).toEqual(['big', 'mid'])
    expect(ids(features, ranking('size', '200'))).toEqual(['big'])
  })
})

describe('Height', () => {
  it('ranks specialists by the share above, ahead of large areas that only partly qualify', () => {
    const features = [
      area('giant', { piste_km: 600, piste_km_by_band: { '1500': 400, '2000': 200 } }),
      area('high', { piste_km: 64, piste_km_by_band: { '1500': 4, '2000': 60 } }),
      area('few-above', { piste_km: 30, piste_km_by_band: { '2000': 19 } }),
    ]
    const r = ranking('height', '2000')
    expect(ids(features, r)).toEqual(['high', 'giant'])
    expect(r.fact(features[1]!.properties)).toBe('60 of 64 km above 2,000 m')
  })

  it('caps the share at 100%, and breaks ties by the km above', () => {
    const features = [
      area('rounded', { piste_km: 40, piste_km_by_band: { '2000': 41 } }),
      area('longer', { piste_km: 90, piste_km_by_band: { '2500': 90 } }),
    ]
    const r = ranking('height', '2000')
    expect(r.share!(features[0]!.properties)).toBe(1)
    expect(ids(features, r)).toEqual(['longer', 'rounded'])
  })

  it('asks for 5 km above 3,000 m, and 20 km below it', () => {
    const features = [area('glacier', { piste_km: 60, piste_km_by_band: { '3000': 6 } })]
    expect(ids(features, ranking('height', '3000'))).toEqual(['glacier'])
    expect(ids(features, ranking('height', '2500'))).toEqual([])
    expect(ranking('height', '3000').explain).toContain('at least 5 km')
  })
})

describe('Spring snow', () => {
  const april = (at80: number, at90: number, at95: number) => ({ '80': at80, '90': at90, '95': at95 })

  it('ranks by the share of piste with April snow that often, with at least 20 km of it', () => {
    const features = [
      area('giant', { piste_km: 600, april_snow_km: april(400, 350, 300) }),
      area('sure', { piste_km: 64, april_snow_km: april(64, 62, 60) }),
      area('fades', { piste_km: 30, april_snow_km: april(30, 20, 19) }),
      area('unseen', { piste_km: 90, april_snow_km: null }),
      area('from-an-old-dataset', { piste_km: 90 }),
    ]
    expect(ids(features, ranking('spring', '95'))).toEqual(['sure', 'giant'])
    expect(ids(features, ranking('spring', '90'))).toEqual(['sure', 'fades', 'giant'])
    expect(ids(features, ranking('spring', '80'))).toEqual(['sure', 'fades', 'giant'])
    expect(ranking('spring', '90').fact(features[1]!.properties)).toBe('62 of 64 km with April snow 90%+')
  })

  it('starts at 95%, and says that lifts may close sooner', () => {
    const r = rankingOf(startTab('spring'))!
    expect(r.explain).toContain('at least 95%')
    expect(r.explain).toContain('at least 20 km')
    expect(r.explain).toContain('Lifts may close sooner')
  })
})

describe('Difficulty', () => {
  const features = [
    area('nursery', { piste_km: 50, piste_km_by_difficulty: mix(20, 25, 5, 0) }),
    area('big-easy', { piste_km: 300, piste_km_by_difficulty: mix(60, 140, 80, 20) }),
    area('steep', { piste_km: 100, piste_km_by_difficulty: mix(5, 20, 35, 40) }),
    area('balanced', { piste_km: 120, piste_km_by_difficulty: mix(30, 30, 40, 20) }),
  ]

  it('Mostly easy ranks by the green and blue share, with at least 40 km of it', () => {
    const r = ranking('difficulty', 'easy')
    expect(ids(features, r)).toEqual(['nursery', 'big-easy', 'balanced'])
    expect(r.fact(features[0]!.properties)).toBe('45 of 50 km green or blue')
    expect(r.chosen).toEqual(['green', 'blue'])
  })

  it('Even mix ranks by the smaller of easy and harder km', () => {
    const r = ranking('difficulty', 'mix')
    expect(ids(features, r)).toEqual(['big-easy', 'balanced', 'steep'])
    expect(r.chosen).toBeNull()
  })

  it('Most black ranks by black km, with at least 5 km', () => {
    const r = ranking('difficulty', 'black')
    expect(ids(features, r)).toEqual(['steep', 'big-easy', 'balanced'])
    expect(r.chosen).toEqual(['black'])
  })
})

describe('parseTab', () => {
  it('knows each tab, and Custom has no ranking', () => {
    for (const t of RANKED_TABS) expect(rankingOf(parseTab(t.id, null))).not.toBeNull()
    expect(rankingOf(parseTab('custom', null))).toBeNull()
    expect(parseTab(null, null)).toBeNull()
  })
})
