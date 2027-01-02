<script lang="ts">
  // The controls of one filter group, shown when its row is expanded.
  import CountryChecklist from './CountryChecklist.svelte'
  import OptionButtons from './OptionButtons.svelte'
  import RangeFilter from './RangeFilter.svelte'
  import {
    ALTITUDE_OPTIONS,
    kmAbove,
    normaliseKmAbove,
    parseAltitude,
    RANGE_DEFS,
    type FilterGroup,
    type FilterState,
  } from './filters'
  import { count } from './format'
  import { niceStops } from './stops'
  import type { AreaFeature } from './types'

  let {
    group,
    filters = $bindable(),
    features,
    countryCodes,
  }: {
    // `level` has no controls to expand: its toggles are in its row.
    group: Exclude<FilterGroup, 'level'>
    filters: FilterState
    features: AreaFeature[]
    countryCodes: string[]
  } = $props()

  const SNOW_STOPS = [1, 2, 3, 4, 5, 6]
  const areaProps = $derived(features.map((f) => f.properties))
  // Areas with nothing above the altitude would swamp the first bar.
  const above = $derived(areaProps.map((p) => kmAbove(p, filters.altitude)).filter((km) => km > 0))
  const piste = $derived(areaProps.map(RANGE_DEFS.pisteKm.value))
  const vertical = $derived(areaProps.map(RANGE_DEFS.vertical.value))
  const snow = $derived(areaProps.map(RANGE_DEFS.snow.value))
  const aboveStops = $derived(niceStops(above))
  const pisteStops = $derived(niceStops(piste))
  const verticalStops = $derived(niceStops(vertical))
</script>

{#if group === 'altitude'}
  <div class="altitude">
    <OptionButtons
      options={ALTITUDE_OPTIONS}
      value={String(filters.altitude)}
      label="Altitude"
      onchoose={(value) => (filters.altitude = parseAltitude(value))}
    />
  </div>
  <RangeFilter
    label="Km above {count(filters.altitude)} m"
    unit="km"
    stops={aboveStops}
    values={above}
    bind:min={() => filters.kmAbove, (min) => (filters.kmAbove = normaliseKmAbove(min))}
    single
    unset="Any"
    showHead={false}
  />
{:else if group === 'size'}
  <RangeFilter
    label={RANGE_DEFS.pisteKm.label}
    unit={RANGE_DEFS.pisteKm.unit}
    stops={pisteStops}
    values={piste}
    bind:min={filters.pisteKm.min}
    bind:max={filters.pisteKm.max}
  />
  <RangeFilter
    label={RANGE_DEFS.vertical.label}
    unit={RANGE_DEFS.vertical.unit}
    stops={verticalStops}
    values={vertical}
    bind:min={filters.vertical.min}
    bind:max={filters.vertical.max}
  />
{:else if group === 'snow'}
  <RangeFilter
    label={RANGE_DEFS.snow.label}
    unit={RANGE_DEFS.snow.unit}
    stops={SNOW_STOPS}
    values={snow}
    bind:min={filters.snow.min}
    single
  />
  <label class="check">
    <input type="checkbox" bind:checked={filters.glacier} />
    Glacier terrain only
  </label>
{:else}
  <CountryChecklist bind:selected={filters.countries} {countryCodes} />
{/if}

<style>
  /* As wide as on Height, to fit a narrow phone on one line. */
  .altitude {
    margin: 0 -12px 10px;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 32px;
    font-size: 0.9rem;
  }
</style>
