import { describe, expect, it } from 'vitest'
import { createSearch } from './search'
import type { AreaFeature } from './types'

const area = (
  id: string,
  name: string | null,
  villages: string[] = [],
): AreaFeature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [0, 0] },
  properties: {
    id,
    name,
    countries: ['AT'],
    summit_elevation_m: null,
    base_elevation_m: null,
    vertical_m: null,
    piste_km: 1,
    piste_km_by_difficulty: { green: 0, blue: 0, red: 0, black: 0 },
    piste_km_by_band: {},
    freeride_km: 0,
    good_for: [],
    snow: null,
    glacier: false,
    lift_count: 1,
    openskimap_url: '',
    villages,
  },
})

const search = createSearch([
  area('cham', 'Chamonix Valley', ['Chamonix', 'Argentière']),
  area('arl', 'Arlberg West', ['Lech', 'Zürs']),
  area('anon', null, ['Hidden Village']),
])

describe('search', () => {
  it('matches area names case-insensitively', () => {
    expect(search('ARLBERG')[0]).toMatchObject({
      areaId: 'arl',
      isVillage: false,
    })
  })

  it('matches accented villages from unaccented queries and back', () => {
    expect(search('argentiere')[0]?.label).toBe('Argentière')
    expect(search('Zürs')[0]?.label).toBe('Zürs')
    expect(search('zurs')[0]?.label).toBe('Zürs')
  })

  it('resolves a village to its linked area', () => {
    expect(search('Lech')[0]).toMatchObject({
      label: 'Lech',
      areaId: 'arl',
      areaName: 'Arlberg West',
      isVillage: true,
    })
  })

  it('does not match unnamed areas by name but finds their villages', () => {
    expect(search('Unnamed')).toEqual([])
    expect(search('Hidden')[0]).toMatchObject({ areaId: 'anon', areaName: 'Unnamed ski area' })
  })

  it('returns nothing for an empty query', () => {
    expect(search('  ')).toEqual([])
  })
})
