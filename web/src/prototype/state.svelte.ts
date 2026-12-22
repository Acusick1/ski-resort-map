// PROTOTYPE, throwaway. State shared by the sidebar layout variants.
import {
  appliedFilters,
  countryOptions,
  emptyFilters,
  kmAbove,
  matchingAreas,
  RANGE_DEFS,
  type FilterGroup,
} from '../lib/filters'
import { countryName, LEVEL_LABELS, num } from '../lib/format'
import { DEFAULT_SORT, labelTier, type Scope, type SortKey } from '../lib/results'
import { createSearch } from '../lib/search'
import { rangeLabel } from '../lib/stops'
import type { AreaCollection } from '../lib/types'

export const GROUPS: { key: FilterGroup; label: string }[] = [
  { key: 'altitude', label: 'Altitude' },
  { key: 'size', label: 'Size' },
  { key: 'level', label: 'Good for' },
  { key: 'snow', label: 'Snow' },
  { key: 'country', label: 'Country' },
]

export class ProtoState {
  areas = $state.raw<AreaCollection | null>(null)
  filters = $state(emptyFilters())
  sort = $state<SortKey>(DEFAULT_SORT)
  selectedId = $state<string | null>(null)
  hoverId = $state<string | null>(null)
  scope = $state.raw<Scope | null>(null)
  // The areas in view when a resort was opened. The list keeps them, so opening a resort doesn't
  // reshuffle it, until the user moves the map or closes the resort.
  held = $state.raw<Set<string> | null>(null)
  width = $state(window.innerWidth)
  height = $state(window.innerHeight)

  features = $derived(this.areas?.features ?? [])
  countryCodes = $derived(countryOptions(this.features))
  search = $derived(createSearch(this.features))
  matches = $derived(matchingAreas(this.features, this.filters))
  matchIds = $derived(new Set(this.matches.map((f) => f.properties.id)))
  liveIds = $derived(
    this.scope && this.areas ? new Set(this.scope(this.features).map((f) => f.properties.id)) : null,
  )
  inView = $derived.by(() => {
    const ids = this.held ?? this.liveIds
    return this.matches.filter((f) => ids?.has(f.properties.id))
  })
  labelIds = $derived(labelTier(this.inView, this.sort, this.selectedId, this.filters.altitude))
  selected = $derived(this.feature(this.selectedId)?.properties ?? null)
  loading = $derived(this.areas === null || this.scope === null)
  applied = $derived(appliedFilters(this.filters))

  // Set by PrototypeApp, which owns the map.
  open: (id: string) => void = () => {}
  close: () => void = () => {}
  zoomTo: (id: string) => void = () => {}

  feature(id: string | null) {
    return id === null ? undefined : this.features.find((f) => f.properties.id === id)
  }

  active(group: FilterGroup): boolean {
    return this.applied.some((f) => f.group === group)
  }

  clear(group: FilterGroup): void {
    for (const f of this.applied.filter((a) => a.group === group)) f.remove(this.filters)
  }

  // The group's current values: what is set, or the full extent of the data.
  summary(group: FilterGroup): string {
    const f = this.filters
    const props = this.features.map((a) => a.properties)
    switch (group) {
      case 'altitude':
        return f.kmAbove === null
          ? `Any km above ${num(f.altitude)} m`
          : `${num(f.kmAbove)}+ km above ${num(f.altitude)} m`
      case 'size': {
        const parts: string[] = []
        const vertical = f.vertical.min !== null || f.vertical.max !== null
        const piste = f.pisteKm.min !== null || f.pisteKm.max !== null
        if (piste || !vertical) parts.push(rangeLabel(f.pisteKm, props.map(RANGE_DEFS.pisteKm.value), 'km'))
        if (vertical) parts.push(rangeLabel(f.vertical, props.map(RANGE_DEFS.vertical.value), 'm'))
        return parts.join(', ')
      }
      case 'level':
        return f.goodFor.length ? f.goodFor.map((l) => LEVEL_LABELS[l]).join(', ') : 'All levels'
      case 'snow': {
        const snow = f.snow.min === null ? 'Any reliability' : `${num(f.snow.min)}+ out of 5`
        if (!f.glacier) return snow
        return f.snow.min === null ? 'Glacier only' : `${snow}, glacier`
      }
      case 'country':
        return f.countries.length === 0
          ? 'All countries'
          : f.countries.length <= 2
            ? f.countries.map(countryName).join(', ')
            : `${f.countries.length} countries`
    }
  }

  kmAboveOf(id: string): number {
    const p = this.feature(id)?.properties
    return p ? kmAbove(p, this.filters.altitude) : 0
  }
}
