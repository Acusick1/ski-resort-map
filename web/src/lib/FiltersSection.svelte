<script lang="ts">
  // Every filter as a row showing its value, in a section that collapses to one line.
  import { tick } from 'svelte'
  import Chevron from './Chevron.svelte'
  import FilterControls from './FilterControls.svelte'
  import {
    appliedFilters,
    clearGroup,
    emptyFilters,
    groupSummary,
    type FilterGroup,
    type FilterState,
  } from './filters'
  import { LEVEL_LABELS } from './format'
  import { LEVELS, type AreaFeature, type Level } from './types'

  let {
    filters = $bindable(),
    features,
    countryCodes,
    open,
    ontoggle,
  }: {
    filters: FilterState
    features: AreaFeature[]
    countryCodes: string[]
    open: boolean
    ontoggle: () => void
  } = $props()

  const GROUPS: { group: FilterGroup; label: string }[] = [
    { group: 'altitude', label: 'Altitude' },
    { group: 'size', label: 'Size' },
    { group: 'level', label: 'Good for' },
    { group: 'snow', label: 'Snow' },
    { group: 'country', label: 'Country' },
  ]

  // Kept while the section is collapsed, so reopening brings the row back.
  let expanded = $state<FilterGroup | null>(null)
  let heading: HTMLButtonElement
  let rows: HTMLElement
  const applied = $derived(appliedFilters(filters))
  const isSet = (group: FilterGroup): boolean => applied.some((f) => f.group === group)

  // In a section that scrolls, the row could otherwise expand out of sight, or move there when
  // the row above it collapses.
  const toggleRow = async (group: FilterGroup, button: HTMLElement): Promise<void> => {
    expanded = expanded === group ? null : group
    await tick()
    const item = button.closest('.item')!.getBoundingClientRect()
    const box = rows.getBoundingClientRect()
    const above = item.top - box.top
    if (above < 0) rows.scrollTop += above
    else if (item.bottom > box.bottom) rows.scrollTop += Math.min(item.bottom - box.bottom, above)
  }

  const toggleLevel = (level: Level): void => {
    const on = filters.goodFor.includes(level)
    filters.goodFor = LEVELS.filter((l) => (l === level ? !on : filters.goodFor.includes(l)))
  }

  // The clear buttons go once nothing is set, so focus moves to the button beside them first.
  const clearRow = (group: FilterGroup, clear: HTMLElement): void => {
    clear.closest('.row')!.querySelector<HTMLElement>('.expand')!.focus()
    clearGroup(filters, group)
  }

  // The altitude stays: it is the map's setting, and filters nothing by itself.
  const clearAll = (): void => {
    heading.focus()
    filters = { ...emptyFilters(), altitude: filters.altitude }
  }
</script>

<section class="filters" aria-labelledby="filters-heading">
  <header>
    <h2>
      <button
        type="button"
        class={['toggle', { clearable: applied.length > 0 }]}
        bind:this={heading}
        aria-expanded={open}
        aria-controls="filter-rows"
        onclick={ontoggle}
      >
        <span id="filters-heading">Filters</span>
        {#if !open}
          <span class={['value', { set: applied.length > 0 }]}>
            {applied.length > 0 ? applied.map((f) => f.label).join(', ') : 'None set'}
          </span>
        {/if}
        <Chevron up={open} />
      </button>
    </h2>
    {#if applied.length > 0}
      <button type="button" class="clear-all" onclick={clearAll}>Clear all</button>
    {/if}
  </header>

  <div id="filter-rows" class="rows" hidden={!open} bind:this={rows}>
    {#each GROUPS as { group, label } (group)}
      {#if group === 'level'}
        <div class="row levels" role="group" aria-label={label}>
          <span class="label" aria-hidden="true">{label}</span>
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
      {:else}
        <div class="item">
          <div class="row">
            <button
              type="button"
              class="expand"
              aria-expanded={expanded === group}
              aria-controls="filter-{group}"
              onclick={(e) => toggleRow(group, e.currentTarget)}
            >
              <span class="label">{label}</span>
              <span class={['value', { set: isSet(group) }]}>{groupSummary(filters, group, features)}</span>
              <Chevron up={expanded === group} />
            </button>
            {#if isSet(group)}
              <button
                type="button"
                class="clear"
                aria-label="Clear {label}"
                onclick={(e) => clearRow(group, e.currentTarget)}>×</button
              >
            {/if}
          </div>
          <div id="filter-{group}" class="controls" hidden={expanded !== group}>
            {#if expanded === group}
              <FilterControls {group} bind:filters {features} {countryCodes} />
            {/if}
          </div>
        </div>
      {/if}
    {/each}
  </div>
</section>

<style>
  /* Gives up its height before the list does, down to the heading; see .list in App. */
  .filters {
    display: flex;
    flex: 0 1000 auto;
    flex-direction: column;
    min-height: 44px;
    margin-top: 8px;
    border-block: 1px solid light-dark(#c3cedb, #3f4e69);
    box-sizing: border-box;
    background: light-dark(#fff, #1d273a);
  }

  header {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    background: light-dark(#dfe6ee, #2a374f);
  }

  h2 {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: 1.05rem;
  }

  button {
    font: inherit;
    cursor: pointer;
  }

  .toggle,
  .expand {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-width: 0;
    padding: 0 0 0 16px;
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
  }

  .toggle {
    min-height: 42px;
    padding-right: 16px;
  }

  .toggle :global(.chevron) {
    margin-left: auto;
  }

  .expand {
    flex: 1;
    min-height: 36px;
    padding: 0 28px;
    font-size: 0.85rem;
  }

  /* On touch, hover would stay after a tap. */
  @media (hover: hover) {
    /* The whole bar, not just up to Clear all. */
    header:has(.toggle:hover) {
      background: light-dark(#d0dae6, #364663);
    }

    .expand:hover {
      background: light-dark(#eef3fc, #283650);
    }
  }

  /* The section clips what is outside it, which would cut off an outer outline. */
  .toggle:focus-visible,
  .expand:focus-visible {
    outline-offset: -3px;
  }

  .value {
    overflow: hidden;
    color: light-dark(#5b6675, #a3afc2);
    font-size: 0.85rem;
    font-weight: 400;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .value.set {
    color: light-dark(#1d5fd1, #8ab4ff);
    font-weight: 600;
  }

  /* Darker than in the rows, to stay readable on the heading's shade. */
  .toggle .value {
    color: light-dark(#465160, #b7c2d3);
  }

  .toggle.clearable .value {
    margin-right: 4rem;
  }

  .toggle .value.set {
    color: light-dark(#174fb0, #8ab4ff);
  }

  .expand .value {
    flex: 1;
  }

  .expand .value.set {
    margin-right: 32px;
  }

  /* Lies over the heading's button, in the room .clearable leaves, so the arrow stays at the edge. */
  .clear-all {
    position: absolute;
    right: 54px;
    min-height: 36px;
    padding: 0;
    border: 0;
    background: none;
    color: light-dark(#174fb0, #8ab4ff);
    font-size: 0.8rem;
    text-decoration: underline;
  }

  .rows {
    min-height: 0;
    padding-bottom: 4px;
    /* A border would push an expanded row out of sight by its width. */
    box-shadow: 0 -1px light-dark(#c3cedb, #3f4e69);
    overflow-y: auto;
  }

  .row {
    position: relative;
    display: flex;
    align-items: center;
    min-height: 36px;
  }

  .label {
    flex: none;
    width: 62px;
    font-size: 0.85rem;
    font-weight: 500;
  }

  /* Before the arrow too, so the rows' arrows stay in line. */
  .clear {
    position: absolute;
    right: 58px;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    font-size: 1.25rem;
    line-height: 1;
  }

  .clear:hover {
    background: light-dark(#e6e9ed, #34435e);
  }

  .levels {
    flex-wrap: wrap;
    gap: 4px;
    padding: 0 16px 0 28px;
  }

  .levels .label {
    margin-right: 4px;
  }

  .pill {
    min-height: 30px;
    padding: 0 10px;
    border: 1px solid light-dark(#c8ced5, #4a5a77);
    border-radius: 999px;
    background: light-dark(#fff, #1d273a);
    color: inherit;
    font-size: 0.8rem;
  }

  .pill.on {
    border-color: #1d5fd1;
    background: light-dark(#1d5fd1, #3b78e7);
    color: #fff;
  }

  .controls {
    padding: 6px 28px 4px;
  }

  /* Taller rows for touch. */
  @media (max-width: 640px) {
    .row,
    .expand {
      min-height: 44px;
    }

    .expand .value.set {
      margin-right: 40px;
    }

    .clear {
      width: 44px;
      height: 44px;
    }

    .pill {
      min-height: 36px;
    }
  }
</style>
