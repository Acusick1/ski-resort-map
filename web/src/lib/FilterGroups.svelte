<script lang="ts">
  // The filter groups; `only` shows one of them, for a quick-filter popover.
  import CountrySelect from './CountrySelect.svelte'
  import RangeFilter from './RangeFilter.svelte'
  import { ALTITUDES, kmAbove, RANGE_DEFS, type FilterGroup, type FilterState } from './filters'
  import { LEVEL_LABELS } from './format'
  import { niceStops } from './stops'
  import { LEVELS, type AreaFeature } from './types'

  let {
    filters = $bindable(),
    features,
    countryCodes,
    only,
  }: {
    filters: FilterState
    features: AreaFeature[]
    countryCodes: string[]
    only?: FilterGroup
  } = $props()

  const show = (g: FilterGroup): boolean => (only ? only === g : true)

  const SNOW_STOPS = [1, 2, 3, 4, 5, 6]
  const areaProps = $derived(features.map((f) => f.properties))
  const above = $derived(areaProps.map((p) => kmAbove(p, filters.altitude)))
  const piste = $derived(areaProps.map(RANGE_DEFS.pisteKm.value))
  const vertical = $derived(areaProps.map(RANGE_DEFS.vertical.value))
  const snow = $derived(areaProps.map(RANGE_DEFS.snow.value))
  // Areas with nothing above the altitude would swamp the first bar.
  const abovePositive = $derived(above.filter((v) => v > 0))
  const aboveStops = $derived(niceStops(above))
  const pisteStops = $derived(niceStops(piste))
  const verticalStops = $derived(niceStops(vertical))

  const toggleLevel = (level: (typeof LEVELS)[number]): void => {
    const on = filters.goodFor.includes(level)
    filters.goodFor = LEVELS.filter((l) => (l === level ? !on : filters.goodFor.includes(l)))
  }
</script>

<div class="filters">
  {#if show('altitude')}
    <section aria-labelledby={only ? undefined : 'group-altitude'}>
      {#if !only}<h3 id="group-altitude">Altitude</h3>{/if}
      <label class="altitude">
        Km of piste above
        <select bind:value={filters.altitude}>
          {#each ALTITUDES as a (a)}
            <option value={a}>{a.toLocaleString('en')} m</option>
          {/each}
        </select>
      </label>
      <RangeFilter
        label="Km above {filters.altitude.toLocaleString('en')} m"
        unit="km"
        stops={aboveStops}
        values={abovePositive}
        bind:min={() => filters.kmAbove, (v) => (filters.kmAbove = v !== null && v > 0 ? v : null)}
        single
        unset="Any"
        showHead={false}
      />
    </section>
  {/if}

  {#if show('size')}
    <section aria-labelledby={only ? undefined : 'group-size'}>
      {#if !only}<h3 id="group-size">Size</h3>{/if}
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
    </section>
  {/if}

  {#if show('level')}
    <section aria-labelledby={only ? undefined : 'group-level'}>
      {#if !only}<h3 id="group-level">Good for</h3>{/if}
      <div class="pills">
        {#each LEVELS as level (level)}
          <button
            type="button"
            class={['pill', { on: filters.goodFor.includes(level) }]}
            aria-pressed={filters.goodFor.includes(level)}
            onclick={() => toggleLevel(level)}
          >
            {LEVEL_LABELS[level]}
          </button>
        {/each}
      </div>
    </section>
  {/if}

  {#if show('snow')}
    <section aria-labelledby={only ? undefined : 'group-snow'}>
      {#if !only}<h3 id="group-snow">Snow</h3>{/if}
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
    </section>
  {/if}

  {#if show('country')}
    <section aria-labelledby={only ? undefined : 'group-country'}>
      {#if !only}<h3 id="group-country">Country</h3>{/if}
      <CountrySelect bind:selected={filters.countries} {countryCodes} />
    </section>
  {/if}
</div>

<style>
  .filters {
    padding: 4px 16px 8px;
  }

  section {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid #e6e9ed;
  }

  section:first-child {
    margin-top: 0;
    border-top: 0;
  }

  h3 {
    margin: 0 0 6px;
    color: #5b6675;
    font-size: 0.8rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .altitude {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.9rem;
  }

  select {
    min-height: 32px;
    padding: 4px 6px;
    border: 1px solid #c8ced5;
    border-radius: 6px;
    font: inherit;
  }

  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .pill {
    min-height: 36px;
    padding: 0 14px;
    border: 1px solid #c8ced5;
    border-radius: 999px;
    background: #fff;
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
  }

  .pill.on {
    border-color: #1d5fd1;
    background: #1d5fd1;
    color: #fff;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 32px;
    font-size: 0.9rem;
  }
</style>
