// The single owner of the query string. MapLibre's `hash: 'map'` owns the `#map=` hash;
// writes here keep that hash and `history.state` intact.
import { emptyFilters, fromSearchParams, toSearchParams, type FilterState } from './filters'
import { DEFAULT_SORT, parseSort, type SortKey } from './results'
import { CUSTOM, parseTab, rankedTab, type Tab } from './tabs'

// No tab is the opening screen. Only Custom has filters and a sort.
export type QueryState = { tab: Tab | null; filters: FilterState; sort: SortKey }

const TAB_PARAM = 'tab'
const SORT_PARAM = 'sort'
const AREA_PARAM = 'area'

// A tab's setting is under the tab's own name, as in `?tab=height&height=2500`.
export const decodeQuery = (search: string): QueryState => {
  const params = new URLSearchParams(search)
  const raw = params.get(TAB_PARAM)
  const filters = fromSearchParams(params)
  const sort = parseSort(params.get(SORT_PARAM))
  // Links from before the tabs open in Custom, as they did.
  const old =
    toSearchParams(filters).size > 0 || sort !== DEFAULT_SORT || (params.get(AREA_PARAM) ?? '') !== ''
  const tab = parseTab(raw, raw && params.get(raw)) ?? (old ? parseTab(CUSTOM.id, null) : null)
  if (tab?.id === CUSTOM.id) return { tab, filters, sort }
  return { tab, filters: emptyFilters(), sort: DEFAULT_SORT }
}

export const encodeQuery = ({ tab, filters, sort }: QueryState): string => {
  if (tab === null) return ''
  const params = new URLSearchParams({ [TAB_PARAM]: tab.id })
  if (tab.id === CUSTOM.id) {
    for (const [key, value] of toSearchParams(filters)) params.append(key, value)
    if (sort !== DEFAULT_SORT) params.set(SORT_PARAM, sort)
  } else if (tab.setting !== rankedTab(tab.id)?.initial) params.set(tab.id, tab.setting)
  return `?${params}`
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
  const query = withArea(encodeQuery(state), readArea(env))
  if (query === env.location.search) return
  env.history.replaceState(env.history.state, '', href(env, query))
}

export const readArea = (env: UrlEnv = window): string | null =>
  new URLSearchParams(env.location.search).get(AREA_PARAM) || null

// Marks an entry with a tab that has the opening screen's entry below it. Kept across reloads, as
// the entry below stays. The entries for an area opened on the tab carry it too.
const TAB_ENTRY = 'tabEntry'

const hasMark = (env: UrlEnv, mark: string): boolean =>
  typeof env.history.state === 'object' && env.history.state !== null && mark in env.history.state

export const isTabEntry = (env: UrlEnv = window): boolean => hasMark(env, TAB_ENTRY)

// Going from the opening screen to a tab pushes an entry, so Back returns to it.
export const enterTab = (state: QueryState, env: HistoryEnv = window): void => {
  const marked = { ...(env.history.state as object | null), [TAB_ENTRY]: true }
  env.history.pushState(marked, '', href(env, encodeQuery(state)))
}

// Puts the opening screen's entry under a link that opens on a tab, and the tab's under a link to an
// area, so Back closes the area, then goes to the opening screen, before leaving.
export const underlayHome = (env: HistoryEnv = window): void => {
  if (decodeQuery(env.location.search).tab === null || isTabEntry(env)) return
  const state = env.history.state as object | null
  const area = readArea(env)
  const tab = encodeQuery(decodeQuery(env.location.search))
  env.history.replaceState(state, '', href(env, ''))
  env.history.pushState({ ...state, [TAB_ENTRY]: true }, '', href(env, tab))
  if (area !== null) openArea(area, env)
}

// The current entry as the state, with no area: for a tab switched to or reset in place. The
// opening screen's entry has no tab mark.
export const replaceQuery = (state: QueryState, env: UrlEnv = window): void => {
  let next = stateWithout(env.history.state)
  if (state.tab === null) next = without(next, TAB_ENTRY)
  env.history.replaceState(next, '', href(env, encodeQuery(state)))
}

// Marks the history entries this page pushed, so closing knows whether Back leads somewhere in the
// app. An entry pushed before a reload carries an older mark.
const OPENED_BY = 'areaOpenedBy'
const PAGE = Math.random().toString(36).slice(2)

// Whether the current entry is one an area opened, on top of the entry for its tab.
export const isAreaEntry = (env: UrlEnv = window): boolean => hasMark(env, OPENED_BY)

const queryWithout = (env: UrlEnv): URLSearchParams => {
  const params = new URLSearchParams(env.location.search)
  params.delete(AREA_PARAM)
  return params
}

const without = (state: unknown, mark: string): unknown => {
  if (typeof state !== 'object' || state === null || !(mark in state)) return state
  const { [mark]: _mark, ...rest } = state as Record<string, unknown>
  return rest
}

const stateWithout = (state: unknown): unknown => without(state, OPENED_BY)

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
