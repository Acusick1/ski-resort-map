<script lang="ts">
  // Quick-filter chips that each open one group in a popover, then All filters.
  import { tick } from 'svelte'
  import FilterGroups from './FilterGroups.svelte'
  import { activeFilterCount, groupActive, type FilterGroup, type FilterState } from './filters'
  import { count } from './format'
  import type { AreaFeature } from './types'

  let {
    filters = $bindable(),
    features,
    countryCodes,
    inView,
    matching,
    allFiltersOpen,
    allFiltersButton = $bindable(),
    onallfilters,
  }: {
    filters: FilterState
    features: AreaFeature[]
    countryCodes: string[]
    inView: number
    matching: number
    allFiltersOpen: boolean
    allFiltersButton?: HTMLButtonElement
    onallfilters: () => void
  } = $props()

  const QUICK: { group: FilterGroup; label: string }[] = [
    { group: 'altitude', label: 'Altitude' },
    { group: 'size', label: 'Size' },
    { group: 'level', label: 'Level' },
  ]

  let open = $state<FilterGroup | null>(null)
  const chips: Partial<Record<FilterGroup, HTMLButtonElement>> = {}
  const active = $derived(activeFilterCount(filters))
  const openLabel = $derived(QUICK.find((q) => q.group === open)?.label)

  const close = async (): Promise<void> => {
    const group = open
    open = null
    await tick()
    if (group) chips[group]?.focus()
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && open && !allFiltersOpen) void close()
  }}
/>

<div class="quick" role="toolbar" aria-label="Filters">
  {#each QUICK as { group, label } (group)}
    <button
      type="button"
      class={['chip', { active: groupActive(filters, group), open: open === group }]}
      bind:this={chips[group]}
      aria-expanded={open === group}
      aria-controls="quick-filter"
      onclick={() => (open = open === group ? null : group)}
    >
      {label} <span class="caret" aria-hidden="true">▾</span>
    </button>
  {/each}
  <button
    type="button"
    class={['chip', 'all', { active: active > 0 }]}
    bind:this={allFiltersButton}
    aria-expanded={allFiltersOpen}
    aria-controls="all-filters"
    onclick={() => {
      open = null
      onallfilters()
    }}
  >
    All filters
    {#if active > 0}<span class="badge" aria-label="{active} active">{active}</span>{/if}
  </button>
</div>

{#if open}
  <div id="quick-filter" class="popover" role="dialog" aria-label="{openLabel} filter">
    <FilterGroups bind:filters {features} {countryCodes} only={open} />
    <div class="foot">
      <span data-testid="quick-count">{count(inView)} in view · {count(matching)} matching</span>
      <button type="button" class="done" onclick={close}>Done</button>
    </div>
  </div>
{/if}

<style>
  .quick {
    display: flex;
    gap: 6px;
    padding: 8px 16px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .chip {
    display: flex;
    flex: none;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding: 0 12px;
    border: 1px solid #c5cdd8;
    border-radius: 999px;
    background: #fff;
    font: inherit;
    font-size: 0.9rem;
    white-space: nowrap;
    cursor: pointer;
  }

  .caret {
    color: #5b6675;
    font-size: 0.7rem;
  }

  .chip.active {
    border-color: #1d5fd1;
    background: #eef3fc;
    color: #17468f;
    font-weight: 600;
  }

  .chip.open {
    box-shadow: inset 0 0 0 2px #1d5fd1;
  }

  .all {
    margin-left: auto;
  }

  .badge {
    min-width: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: #1d5fd1;
    color: #fff;
    font-size: 0.75rem;
    text-align: center;
  }

  .popover {
    position: relative;
    z-index: 4;
    margin: 0 12px 8px;
    border: 1px solid #e6e9ed;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.12);
  }

  .foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-top: 1px solid #e6e9ed;
    color: #5b6675;
    font-size: 0.85rem;
  }

  .done {
    min-height: 36px;
    padding: 0 16px;
    border: 0;
    border-radius: 8px;
    background: #1d5fd1;
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
</style>
