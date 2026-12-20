<script lang="ts">
  import { emptyFilters, RANGE_DEFS, type FilterState, type Range } from './filters'
  import { LEVELS, type Level } from './types'

  let {
    filters = $bindable(),
    countryCodes,
    matched,
    total,
  }: { filters: FilterState; countryCodes: string[]; matched: number; total: number } = $props()

  const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
  const countryName = (code: string): string => regionNames.of(code) ?? code

  const countryOptions = $derived(
    countryCodes
      .map((code) => ({ code, name: countryName(code) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  )

  const RANGE_LABELS: Record<string, string> = {
    summit: 'Summit elevation (m)',
    base: 'Base elevation (m)',
    vertical: 'Vertical (m)',
    pisteKm: 'Piste length (km)',
  }

  let open = $state(false)

  const setBound = (range: Range, bound: 'min' | 'max', input: HTMLInputElement): void => {
    range[bound] = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : null
  }

  const toggle = <T extends string>(list: T[], value: T, on: boolean): T[] =>
    on ? [...list, value] : list.filter((v) => v !== value)

  const capitalise = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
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
    {#each RANGE_DEFS as def (def.key)}
      <fieldset>
        <legend>{RANGE_LABELS[def.key]}</legend>
        <label>
          Min
          <span class="sr-only">{RANGE_LABELS[def.key]}</span>
          <input
            type="number"
            inputmode="decimal"
            value={filters[def.key].min ?? ''}
            oninput={(e) => setBound(filters[def.key], 'min', e.currentTarget)}
          />
        </label>
        <label>
          Max
          <span class="sr-only">{RANGE_LABELS[def.key]}</span>
          <input
            type="number"
            inputmode="decimal"
            value={filters[def.key].max ?? ''}
            oninput={(e) => setBound(filters[def.key], 'max', e.currentTarget)}
          />
        </label>
      </fieldset>
    {/each}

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
          {capitalise(level)}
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
    top: 16px;
    left: 16px;
    z-index: 2;
    box-sizing: border-box;
    width: 300px;
    max-height: calc(100% - 32px);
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

  fieldset > label:not(.check) {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    font-size: 0.85rem;
    color: #5b6675;
  }

  input[type='number'] {
    box-sizing: border-box;
    width: 100%;
    min-height: 36px;
    padding: 0 8px;
    font: inherit;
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

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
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
