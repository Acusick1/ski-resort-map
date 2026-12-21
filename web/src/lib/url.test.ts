import { describe, expect, it } from 'vitest'
import { emptyFilters } from './filters'
import { decodeQuery, encodeQuery, writeQuery, type UrlEnv } from './url'

describe('query encoding', () => {
  it('round-trips filters and sort', () => {
    const filters = emptyFilters()
    filters.goodFor = ['expert']
    filters.altitude = 3000
    filters.kmAbove = 10
    filters.pisteKm.min = 100
    const query = encodeQuery({ filters, sort: 'km_above' })
    expect(query).toBe('?altitude=3000&km_above_min=10&piste_km_min=100&good_for=expert&sort=km_above')
    expect(decodeQuery(query)).toEqual({ filters, sort: 'km_above' })
  })

  it('opens a link with retired summit and base parameters without them', () => {
    const state = decodeQuery('?summit_min=2500&base_max=1200&vertical_min=1000&sort=vertical')
    const filters = emptyFilters()
    filters.vertical.min = 1000
    expect(state).toEqual({ filters, sort: 'vertical' })
    expect(encodeQuery(state)).toBe('?vertical_min=1000&sort=vertical')
  })

  it('leaves the default sort and empty filters out of the query', () => {
    expect(encodeQuery({ filters: emptyFilters(), sort: 'piste_km' })).toBe('')
  })

  it('ignores an unknown sort', () => {
    expect(decodeQuery('?sort=price').sort).toBe('piste_km')
  })
})

describe('writeQuery', () => {
  const env = (search: string, hash: string, state: unknown) => {
    const calls: [unknown, string][] = []
    const fake: UrlEnv = {
      location: { pathname: '/app/', search, hash },
      history: {
        state,
        replaceState: (s: unknown, _unused: string, url: string) => calls.push([s, url]),
      },
    }
    return { fake, calls }
  }

  it('keeps the map hash and history state', () => {
    const { fake, calls } = env('?glacier=1', '#map=7/46/8', { area: 'x' })
    const filters = emptyFilters()
    filters.countries = ['AT']
    writeQuery({ filters, sort: 'name' }, fake)
    expect(calls).toEqual([[{ area: 'x' }, '/app/?country=AT&sort=name#map=7/46/8']])
  })

  it('drops the query entirely when nothing is set', () => {
    const { fake, calls } = env('?glacier=1', '', null)
    writeQuery({ filters: emptyFilters(), sort: 'piste_km' }, fake)
    expect(calls).toEqual([[null, '/app/']])
  })

  it('does not write when the query is unchanged', () => {
    const { fake, calls } = env('?sort=name', '#map=1/2/3', null)
    writeQuery({ filters: emptyFilters(), sort: 'name' }, fake)
    expect(calls).toEqual([])
  })
})
