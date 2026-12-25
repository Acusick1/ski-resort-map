// The single owner of the query string. MapLibre's `hash: 'map'` owns the `#map=` hash;
// writes here keep that hash and `history.state` intact.
import { fromSearchParams, toSearchParams, type FilterState } from './filters'
import { DEFAULT_SORT, parseSort, type SortKey } from './results'

export type QueryState = { filters: FilterState; sort: SortKey }

const SORT_PARAM = 'sort'
const AREA_PARAM = 'area'

export const decodeQuery = (search: string): QueryState => {
  const params = new URLSearchParams(search)
  return { filters: fromSearchParams(params), sort: parseSort(params.get(SORT_PARAM)) }
}

export const encodeQuery = ({ filters, sort }: QueryState): string => {
  const params = toSearchParams(filters)
  if (sort !== DEFAULT_SORT) params.set(SORT_PARAM, sort)
  const query = params.toString()
  return query && `?${query}`
}

export type UrlEnv = {
  location: Pick<Location, 'pathname' | 'search' | 'hash'>
  history: Pick<History, 'state' | 'replaceState'>
}

export type HistoryEnv = UrlEnv & { history: Pick<History, 'pushState' | 'back'> }

export const readQuery = (env: UrlEnv = window): QueryState => decodeQuery(env.location.search)

// The area always goes last, after the filters and sort.
const withArea = (query: string, area: string | null): string => {
  if (area === null) return query
  const params = new URLSearchParams(query)
  params.set(AREA_PARAM, area)
  return `?${params}`
}

const href = (env: UrlEnv, query: string): string =>
  `${env.location.pathname}${query}${env.location.hash}`

export const writeQuery = (state: QueryState, env: UrlEnv = window): void => {
  let query = withArea(encodeQuery(state), readArea(env))
  // PROTOTYPE: keeps its own parameters.
  for (const key of ['variant', 'palette', 'resorts', 'edges', 'panel']) {
    const value = new URLSearchParams(env.location.search).get(key)
    if (value) query += `${query ? '&' : '?'}${key}=${value}`
  }
  if (query === env.location.search) return
  env.history.replaceState(env.history.state, '', href(env, query))
}

export const readArea = (env: UrlEnv = window): string | null =>
  new URLSearchParams(env.location.search).get(AREA_PARAM) || null

// Marks the history entries this page pushed, so closing knows whether Back leads somewhere in the
// app. An entry pushed before a reload carries an older mark.
const OPENED_BY = 'areaOpenedBy'
const PAGE = Math.random().toString(36).slice(2)

const queryWithout = (env: UrlEnv): URLSearchParams => {
  const params = new URLSearchParams(env.location.search)
  params.delete(AREA_PARAM)
  return params
}

const stateWithout = (state: unknown): unknown => {
  if (typeof state !== 'object' || state === null || !(OPENED_BY in state)) return state
  const { [OPENED_BY]: _mark, ...rest } = state as Record<string, unknown>
  return rest
}

// Opening from a closed card pushes an entry, so Back closes it; moving between areas replaces it.
export const openArea = (id: string, env: HistoryEnv = window): void => {
  const query = withArea(queryWithout(env).toString(), id)
  if (readArea(env) !== null) {
    env.history.replaceState(env.history.state, '', href(env, query))
  } else {
    const state = { ...(env.history.state as object | null), [OPENED_BY]: PAGE }
    env.history.pushState(state, '', href(env, query))
  }
}

// Removes the area from the current entry in place, without navigating.
export const dropArea = (env: UrlEnv = window): void => {
  const params = queryWithout(env).toString()
  env.history.replaceState(stateWithout(env.history.state), '', href(env, params && `?${params}`))
}

// Goes back when this page pushed the entry; otherwise, as for a deep link, removes the area in place.
export const closeArea = (env: HistoryEnv = window): 'back' | 'replaced' => {
  const state = env.history.state as Record<string, unknown> | null
  if (state?.[OPENED_BY] === PAGE) {
    env.history.back()
    return 'back'
  }
  dropArea(env)
  return 'replaced'
}
