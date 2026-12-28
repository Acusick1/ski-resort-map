import { describe, expect, it } from 'vitest'
import { emptyFilters } from './filters'
import { startTab } from './tabs'
import {
  closeArea,
  decodeQuery,
  dropArea,
  encodeQuery,
  enterTab,
  isTabEntry,
  openArea,
  readArea,
  replaceQuery,
  underlayHome,
  writeQuery,
  type HistoryEnv,
  type UrlEnv,
} from './url'

const custom = startTab('custom')
const home = { tab: null, filters: emptyFilters(), sort: 'piste_km' } as const

describe('query encoding', () => {
  it('round-trips filters and sort', () => {
    const filters = emptyFilters()
    filters.goodFor = ['expert']
    filters.altitude = 3000
    filters.kmAbove = 10
    filters.pisteKm.min = 100
    const query = encodeQuery({ tab: custom, filters, sort: 'km_above' })
    expect(query).toBe('?tab=custom&altitude=3000&km_above_min=10&piste_km_min=100&good_for=expert&sort=km_above')
    expect(decodeQuery(query)).toEqual({ tab: custom, filters, sort: 'km_above' })
  })

  it('opens a link with retired summit and base parameters without them', () => {
    const state = decodeQuery('?summit_min=2500&base_max=1200&vertical_min=1000&sort=vertical')
    const filters = emptyFilters()
    filters.vertical.min = 1000
    expect(state).toEqual({ tab: custom, filters, sort: 'vertical' })
    expect(encodeQuery(state)).toBe('?tab=custom&vertical_min=1000&sort=vertical')
  })

  it('leaves the default sort and empty filters out of the query', () => {
    expect(encodeQuery({ tab: custom, filters: emptyFilters(), sort: 'piste_km' })).toBe('?tab=custom')
  })

  it('opens a plain visit on the opening screen', () => {
    expect(decodeQuery('')).toEqual(home)
    expect(decodeQuery('?km_above_min=0&bogus=1')).toEqual(home)
    expect(encodeQuery(home)).toBe('')
  })

  it('opens links from before the tabs in Custom', () => {
    expect(decodeQuery('?good_for=expert').tab).toEqual(custom)
    expect(decodeQuery('?sort=name').tab).toEqual(custom)
    expect(decodeQuery('?area=chamonix').tab).toEqual(custom)
    expect(decodeQuery('?altitude=2500').filters.altitude).toBe(2500)
  })

  it('keeps a tab’s setting under its name, unless it is the starting one', () => {
    expect(decodeQuery('?tab=height&height=3000').tab).toEqual({ id: 'height', setting: '3000' })
    expect(encodeQuery({ ...home, tab: { id: 'height', setting: '3000' } })).toBe('?tab=height&height=3000')
    expect(encodeQuery({ ...home, tab: { id: 'height', setting: '2000' } })).toBe('?tab=height')
    expect(decodeQuery('?tab=difficulty&difficulty=steep').tab).toEqual({ id: 'difficulty', setting: 'easy' })
  })

  it('gives filters and a sort only to Custom', () => {
    expect(decodeQuery('?tab=size&size=100&good_for=expert&sort=name')).toEqual({
      ...home,
      tab: { id: 'size', setting: '100' },
    })
  })

  it('treats an unknown tab as none', () => {
    expect(decodeQuery('?tab=price').tab).toBeNull()
    expect(decodeQuery('?tab=price&glacier=1').tab).toEqual(custom)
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
    writeQuery({ tab: custom, filters, sort: 'name' }, fake)
    expect(calls).toEqual([[{ area: 'x' }, '/app/?tab=custom&country=AT&sort=name#map=7/46/8']])
  })

  it('drops the query entirely when nothing is set', () => {
    const { fake, calls } = env('?glacier=1', '', null)
    writeQuery(home, fake)
    expect(calls).toEqual([[null, '/app/']])
  })

  it('does not write when the query is unchanged', () => {
    const { fake, calls } = env('?tab=custom&sort=name', '#map=1/2/3', null)
    writeQuery({ tab: custom, filters: emptyFilters(), sort: 'name' }, fake)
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
    writeQuery({ tab: custom, filters, sort: 'name' }, b.env)
    expect(b.current()).toBe('/?tab=custom&glacier=1&sort=name&area=chamonix#map=7/46/8')
  })
})

describe('the tab in history', () => {
  it('going to a tab pushes an entry that Back leaves, and an area on it goes on top', () => {
    const b = browser('/#map=7/46/8')
    expect(isTabEntry(b.env)).toBe(false)
    enterTab({ ...home, tab: { id: 'height', setting: '2500' } }, b.env)
    expect(b.current()).toBe('/?tab=height&height=2500#map=7/46/8')
    expect(isTabEntry(b.env)).toBe(true)
    openArea('chamonix', b.env)
    expect(isTabEntry(b.env)).toBe(true)
    expect(b.length()).toBe(3)
    b.env.history.back()
    b.env.history.back()
    expect(b.current()).toBe('/#map=7/46/8')
  })

  it('switching replaces the entry, without the area', () => {
    const b = browser('/')
    enterTab({ ...home, tab: startTab('size') }, b.env)
    replaceQuery({ ...home, tab: startTab('difficulty') }, b.env)
    expect(b.current()).toBe('/?tab=difficulty')
    expect(isTabEntry(b.env)).toBe(true)
    expect(b.length()).toBe(2)
  })

  it('puts the opening screen under a link to a tab, and the tab under a linked area, once', () => {
    const b = browser('/?good_for=expert&area=chamonix#map=9/45.9/6.9', { other: 1 })
    underlayHome(b.env)
    expect(b.current()).toBe('/?tab=custom&good_for=expert&area=chamonix#map=9/45.9/6.9')
    expect(b.length()).toBe(3)
    underlayHome(b.env)
    expect(b.length()).toBe(3)
    expect(closeArea(b.env)).toBe('back')
    expect(b.current()).toBe('/?tab=custom&good_for=expert#map=9/45.9/6.9')
    expect(isTabEntry(b.env)).toBe(true)
    b.env.history.back()
    expect(b.current()).toBe('/#map=9/45.9/6.9')
    expect(b.env.history.state).toEqual({ other: 1 })
  })

  it('puts only the opening screen under a link to a tab without an area', () => {
    const b = browser('/?tab=size&size=100')
    underlayHome(b.env)
    expect(b.current()).toBe('/?tab=size&size=100')
    expect(b.length()).toBe(2)
  })

  it('leaves a plain visit as it is', () => {
    const b = browser('/#map=7/46/8')
    underlayHome(b.env)
    expect(b.length()).toBe(1)
  })

  it('replacing with the opening screen drops the marks', () => {
    const b = browser('/?tab=size')
    underlayHome(b.env)
    openArea('chamonix', b.env)
    replaceQuery(home, b.env)
    expect(b.current()).toBe('/')
    expect(isTabEntry(b.env)).toBe(false)
  })
})
