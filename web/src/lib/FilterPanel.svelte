<script lang="ts">
  import RangeSlider from 'svelte-range-slider-pips'
  import {
    boundFromHandle,
    formatSelection,
    RANGE_DEFS,
    sliderValues,
    type Extent,
    type FilterState,
    type Range,
    type RangeExtents,
  } from './filters'
  import { countryName, LEVEL_LABELS } from './format'
  import { LEVELS, type Level } from './types'

  let {
    filters = $bindable(),
    countryCodes,
    extents,
  }: {
    filters: FilterState
    countryCodes: string[]
    extents: RangeExtents
  } = $props()

  const countryOptions = $derived(
    countryCodes
      .map((code) => ({ code, name: countryName(code) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  )

  const sliders = $derived(
    RANGE_DEFS.flatMap((def) => {
      const extent = extents[def.key]
      return extent ? [{ def, extent }] : []
    }),
  )

  const setBound = (range: Range, extent: Extent, handle: number, value: number): void => {
    const bound = handle === 0 ? 'min' : 'max'
    range[bound] = boundFromHandle(bound, value, extent)
  }

  const toggle = <T extends string>(list: T[], value: T, on: boolean): T[] =>
    on ? [...list, value] : list.filter((v) => v !== value)
</script>

<div class="filters">
  {#each sliders as { def, extent } (def.key)}
    <fieldset class="range">
      <legend>
        {def.label}
        <span class="selection">{formatSelection(filters[def.key], def.unit)}</span>
      </legend>
      <RangeSlider
        range
        min={extent.min}
        max={extent.max}
        step={def.step}
        spring={false}
        suffix={def.unit && ` ${def.unit}`}
        values={sliderValues(filters[def.key], extent)}
        ariaLabels={[`Minimum ${def.label}`, `Maximum ${def.label}`]}
        on:change={(e) => setBound(filters[def.key], extent, e.detail.activeHandle, e.detail.value)}
      />
    </fieldset>
  {/each}

  <fieldset>
    <legend>Terrain</legend>
    <label class="check">
      <input type="checkbox" bind:checked={filters.glacier} />
      Glacier terrain
    </label>
  </fieldset>

  <fieldset>
    <legend>Good for</legend>
    {#each LEVELS as level (level)}
      <label class="check">
        <input
          type="checkbox"
          checked={filters.goodFor.includes(level)}
          onchange={(e) => {
            const next = toggle<Level>(filters.goodFor, level, e.currentTarget.checked)
            filters.goodFor = LEVELS.filter((l) => next.includes(l))
          }}
        />
        {LEVEL_LABELS[level]}
      </label>
    {/each}
  </fieldset>

  <fieldset>
    <legend>Country</legend>
    {#each countryOptions as { code, name } (code)}
      <label class="check">
        <input
          type="checkbox"
          checked={filters.countries.includes(code)}
          onchange={(e) => (filters.countries = toggle(filters.countries, code, e.currentTarget.checked))}
        />
        {name}
      </label>
    {/each}
  </fieldset>
</div>

<style>
  .filters {
    padding: 16px;
  }

  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0 0 12px;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
    margin-bottom: 4px;
    font-weight: 600;
  }

  .range {
    display: block;
  }

  .range legend {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
  }

  .selection {
    font-weight: 400;
    color: #5b6675;
  }

  .range :global(.rangeSlider) {
    margin: 12px 10px 16px;
  }

  .check {
    display: flex;
    flex: 1 0 100%;
    align-items: center;
    gap: 8px;
    min-height: 32px;
  }
</style>
