// The single owner of the query string. MapLibre's `hash: 'map'` owns the `#map=` hash;
// writes here keep that hash and `history.state` intact.
import { fromSearchParams, toSearchParams, type FilterState } from './filters'
import { DEFAULT_SORT, parseSort, type SortKey } from './results'

export type QueryState = { filters: FilterState; sort: SortKey }

const SORT_PARAM = 'sort'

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

export const readQuery = (env: UrlEnv = window): QueryState => decodeQuery(env.location.search)

export const writeQuery = (state: QueryState, env: UrlEnv = window): void => {
  const query = encodeQuery(state)
  const { pathname, search, hash } = env.location
  if (query === search) return
  env.history.replaceState(env.history.state, '', `${pathname}${query}${hash}`)
}
