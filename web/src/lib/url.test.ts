import { describe, expect, it } from 'vitest'
import { emptyFilters } from './filters'
import { closeArea, decodeQuery, dropArea, encodeQuery, openArea, readArea, writeQuery, type HistoryEnv, type UrlEnv } from './url'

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

// A history that moves through its entries the way a browser's does, without the events.
const browser = (url: string, state: unknown = null) => {
  const entries: { url: URL; state: unknown }[] = [{ url: new URL(url, 'https://x.test'), state }]
  let at = 0
  const go = (path: string, s: unknown, push: boolean) => {
    const entry = { url: new URL(path, 'https://x.test'), state: s }
    if (push) entries.splice(++at, entries.length, entry)
    else entries[at] = entry
  }
  const env: HistoryEnv = {
    location: {
      get pathname() {
        return entries[at]!.url.pathname
      },
      get search() {
        return entries[at]!.url.search
      },
      get hash() {
        return entries[at]!.url.hash
      },
    },
    history: {
      get state() {
        return entries[at]!.state
      },
      pushState: (s: unknown, _unused: string, path?: string | URL | null) => go(String(path), s, true),
      replaceState: (s: unknown, _unused: string, path?: string | URL | null) => go(String(path), s, false),
      back: () => {
        at = Math.max(0, at - 1)
      },
    },
  }
  const current = () => `${entries[at]!.url.pathname}${entries[at]!.url.search}${entries[at]!.url.hash}`
  return { env, current, length: () => entries.length }
}

describe('the selected area in the URL', () => {
  it('reads the area, and treats an empty one as none', () => {
    expect(readArea(browser('/?glacier=1&area=chamonix').env)).toBe('chamonix')
    expect(readArea(browser('/?area=').env)).toBeNull()
    expect(readArea(browser('/').env)).toBeNull()
  })

  it('opening an area pushes an entry that Back closes', () => {
    const b = browser('/?glacier=1#map=7/46/8')
    openArea('chamonix', b.env)
    expect(b.current()).toBe('/?glacier=1&area=chamonix#map=7/46/8')
    expect(b.length()).toBe(2)

    expect(closeArea(b.env)).toBe('back')
    expect(b.current()).toBe('/?glacier=1#map=7/46/8')
  })

  it('moving from one open area to another replaces the entry', () => {
    const b = browser('/')
    openArea('chamonix', b.env)
    openArea('arlberg-west', b.env)
    expect(b.current()).toBe('/?area=arlberg-west')
    expect(b.length()).toBe(2)
    expect(closeArea(b.env)).toBe('back')
    expect(b.current()).toBe('/')
  })

  it('closing a deep-linked area removes it in place', () => {
    const b = browser('/?sort=name&area=chamonix#map=9/45.9/6.9', { other: 1 })
    expect(closeArea(b.env)).toBe('replaced')
    expect(b.current()).toBe('/?sort=name#map=9/45.9/6.9')
    expect(b.length()).toBe(1)
    expect(b.env.history.state).toEqual({ other: 1 })
  })

  it('dropping an area removes it in place, even from an entry this page pushed', () => {
    const b = browser('/?sort=name#map=9/45.9/6.9')
    openArea('stale', b.env)
    dropArea(b.env)
    expect(b.current()).toBe('/?sort=name#map=9/45.9/6.9')
    expect(b.length()).toBe(2)
    expect(closeArea(b.env)).toBe('replaced')
  })

  it('an entry pushed before a reload is closed in place', () => {
    const b = browser('/')
    openArea('chamonix', b.env)
    const pushedEarlier = { ...(b.env.history.state as object), areaOpenedBy: 'an earlier page' }
    b.env.history.replaceState(pushedEarlier, '', '/?area=chamonix')
    expect(closeArea(b.env)).toBe('replaced')
    expect(b.current()).toBe('/')
  })

  it('writing filters keeps the open area last', () => {
    const b = browser('/?area=chamonix#map=7/46/8')
    const filters = emptyFilters()
    filters.glacier = true
    writeQuery({ filters, sort: 'name' }, b.env)
    expect(b.current()).toBe('/?glacier=1&sort=name&area=chamonix#map=7/46/8')
  })
})
