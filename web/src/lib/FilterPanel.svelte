<script lang="ts">
  import RangeSlider from 'svelte-range-slider-pips'
  import {
    boundFromHandle,
    emptyFilters,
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
    matched,
    total,
  }: {
    filters: FilterState
    countryCodes: string[]
    extents: RangeExtents
    matched: number
    total: number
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

  let open = $state(false)

  const setBound = (range: Range, extent: Extent, handle: number, value: number): void => {
    const bound = handle === 0 ? 'min' : 'max'
    range[bound] = boundFromHandle(bound, value, extent)
  }

  const toggle = <T extends string>(list: T[], value: T, on: boolean): T[] =>
    on ? [...list, value] : list.filter((v) => v !== value)
</script>

<section class={["panel", { open }]} aria-label="Filters">
  <button
    type="button"
    class="bar"
    aria-expanded={open}
    aria-controls="filter-body"
    onclick={() => (open = !open)}
  >
    <span class="title">Filters</span>
    <span class="count" data-testid="match-count">{matched} of {total} areas</span>
  </button>

  <div id="filter-body" class="body">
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

    <button type="button" class="reset" onclick={() => (filters = emptyFilters())}>Reset</button>
  </div>
</section>

<style>
  .panel {
    position: absolute;
    top: 68px;
    left: 16px;
    z-index: 2;
    box-sizing: border-box;
    width: 300px;
    max-height: calc(100% - 84px);
    display: flex;
    flex-direction: column;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgb(0 0 0 / 0.25);
  }

  .bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex: none;
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    background: transparent;
    font: inherit;
    cursor: default;
  }

  .title {
    font-size: 1.1rem;
    font-weight: 700;
  }

  .count {
    color: #5b6675;
  }

  .body {
    overflow-y: auto;
    padding: 0 16px 16px;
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

  .reset {
    min-height: 44px;
    width: 100%;
    border: 1px solid #c5cdd8;
    border-radius: 8px;
    background: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  @media (max-width: 640px) {
    .panel {
      top: auto;
      right: 0;
      bottom: 0;
      left: 0;
      width: 100%;
      max-height: 60vh;
      border-radius: 12px 12px 0 0;
    }

    .bar {
      cursor: pointer;
    }

    .body {
      display: none;
    }

    .open .body {
      display: block;
    }
  }
</style>
