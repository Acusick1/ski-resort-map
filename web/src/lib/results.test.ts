import { describe, expect, it } from 'vitest'
import { labelTier, parseSort, scopeToView, sortAreas, sortValueLabel, type ScreenRect } from './results'
import type { AreaFeature } from './types'

const area = (
  id: string,
  over: Partial<AreaFeature['properties']> = {},
  coordinates: [number, number] = [0, 0],
): AreaFeature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates },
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

const ids = (features: AreaFeature[]): string[] => features.map((f) => f.properties.id)

describe('scopeToView', () => {
  // A flat projection: one degree is ten pixels, y grows downwards.
  const project = ([lng, lat]: [number, number]) => ({ x: lng * 10, y: -lat * 10 })
  const rect: ScreenRect = { left: 100, top: -500, right: 300, bottom: -100 }

  it('keeps only areas whose point falls inside the unobscured rectangle', () => {
    const features = [
      area('inside', {}, [20, 30]),
      area('under-panel', {}, [5, 30]),
      area('above', {}, [20, 60]),
      area('right', {}, [31, 30]),
    ]
    expect(ids(scopeToView(features, project, rect))).toEqual(['inside'])
  })

  it('includes points on the edge of the rectangle', () => {
    expect(ids(scopeToView([area('edge', {}, [10, 50])], project, rect))).toEqual(['edge'])
  })
})

describe('sortAreas', () => {
  const features = [
    area('b', { name: 'Bravo', piste_km: 20, vertical_m: 900, snow: { value: 3, kind: 'estimate' } }),
    area('a', { name: 'Alpha', piste_km: 80, vertical_m: null, snow: null }),
    area('c', { name: 'Charlie', piste_km: 50, vertical_m: 1500, snow: { value: 5, kind: 'estimate' } }),
    area('u', { name: null, piste_km: 10, vertical_m: 400, snow: { value: 3, kind: 'estimate' } }),
  ]

  it('sorts by piste km, largest first', () => {
    expect(ids(sortAreas(features, 'piste_km'))).toEqual(['a', 'c', 'b', 'u'])
  })

  it('sorts by vertical, largest first, unknowns last', () => {
    expect(ids(sortAreas(features, 'vertical'))).toEqual(['c', 'b', 'u', 'a'])
  })

  it('sorts by snow reliability, breaking ties by piste km, unrated last', () => {
    expect(ids(sortAreas(features, 'snow'))).toEqual(['c', 'b', 'u', 'a'])
  })

  it('sorts by km above the chosen altitude, largest first', () => {
    const banded = [
      area('low', { piste_km: 90, piste_km_by_band: { '1500': 90 } }),
      area('high', { piste_km: 30, piste_km_by_band: { '2500': 30 } }),
      area('mixed', { piste_km: 60, piste_km_by_band: { '1750': 20, '2000': 25, '3000': 15 } }),
    ]
    expect(ids(sortAreas(banded, 'km_above'))).toEqual(['mixed', 'high', 'low'])
    expect(ids(sortAreas(banded, 'km_above', 2500))).toEqual(['high', 'mixed', 'low'])
    expect(ids(sortAreas(banded, 'km_above', 1500))).toEqual(['low', 'mixed', 'high'])
    expect(sortValueLabel(banded[2].properties, 'km_above', 2500)).toBe('15 km above 2,500 m')
  })

  it('sorts by name alphabetically, unnamed last', () => {
    expect(ids(sortAreas(features, 'name'))).toEqual(['a', 'b', 'c', 'u'])
  })

  it('orders unnamed areas by id', () => {
    const unnamed = [area('z', { name: null }), area('m', { name: null }), area('k', { name: 'Kappa' })]
    expect(ids(sortAreas(unnamed, 'name'))).toEqual(['k', 'm', 'z'])
  })

  it('does not reorder its input', () => {
    sortAreas(features, 'name')
    expect(ids(features)).toEqual(['b', 'a', 'c', 'u'])
  })
})

describe('labelTier', () => {
  const many = Array.from({ length: 25 }, (_, i) =>
    area(`a${i}`, { name: String.fromCharCode(65 + i), piste_km: i, vertical_m: 1000 - i }),
  )

  it('labels the top 20 by piste km', () => {
    const tier = labelTier(many, 'piste_km', null)
    expect(tier.size).toBe(20)
    expect(tier.has('a24')).toBe(true)
    expect(tier.has('a5')).toBe(true)
    expect(tier.has('a4')).toBe(false)
  })

  it('follows a numeric sort', () => {
    const tier = labelTier(many, 'vertical', null)
    expect(tier.has('a0')).toBe(true)
    expect(tier.has('a24')).toBe(false)
  })

  it('falls back to piste km for the name sort', () => {
    const tier = labelTier(many, 'name', null)
    expect(tier.has('a24')).toBe(true)
    expect(tier.has('a0')).toBe(false)
  })

  it('always includes the selected area', () => {
    const tier = labelTier(many, 'piste_km', 'a0')
    expect(tier.size).toBe(21)
    expect(tier.has('a0')).toBe(true)
  })
})

describe('parseSort', () => {
  it('accepts known sorts and defaults to piste km', () => {
    expect(parseSort('snow')).toBe('snow')
    expect(parseSort('km_above')).toBe('km_above')
    expect(parseSort(null)).toBe('piste_km')
    expect(parseSort('bogus')).toBe('piste_km')
  })
})
