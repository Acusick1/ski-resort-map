<script lang="ts">
  // Quick-filter chips that each open one group in a popover, then All filters.
  import { tick } from 'svelte'
  import FilterGroups from './FilterGroups.svelte'
  import { activeFilterCount, activeGroups, type FilterGroup, type FilterState } from './filters'
  import { count } from './format'
  import type { AreaFeature } from './types'

  let {
    filters = $bindable(),
    features,
    countryCodes,
    inView,
    matching,
    allFiltersOpen,
    atPeek,
    allFiltersButton = $bindable(),
    onopen,
    onallfilters,
  }: {
    filters: FilterState
    features: AreaFeature[]
    countryCodes: string[]
    inView: number
    matching: number
    allFiltersOpen: boolean
    // The phone sheet at peek has no room for the popover.
    atPeek: boolean
    allFiltersButton?: HTMLButtonElement
    onopen: () => void
    onallfilters: () => void
  } = $props()

  const QUICK: { group: FilterGroup; label: string }[] = [
    { group: 'altitude', label: 'Altitude' },
    { group: 'size', label: 'Size' },
    { group: 'level', label: 'Level' },
  ]

  let open = $state<FilterGroup | null>(null)
  const chips: Partial<Record<FilterGroup, HTMLButtonElement>> = {}
  let popover: HTMLElement | undefined = $state()
  let bar: HTMLElement | undefined = $state()
  const active = $derived(activeFilterCount(filters))
  const groups = $derived(activeGroups(filters))
  const openLabel = $derived(QUICK.find((q) => q.group === open)?.label)

  $effect(() => {
    if (atPeek) open = null
  })

  const toggle = async (group: FilterGroup): Promise<void> => {
    open = open === group ? null : group
    if (open) onopen()
    await tick()
    popover?.focus()
  }

  const close = async (): Promise<void> => {
    const group = open
    open = null
    await tick()
    if (group) chips[group]?.focus()
  }

  // A click outside the chips and the popover closes it, leaving focus where the click put it.
  const closeOnOutside = (e: PointerEvent): void => {
    const target = e.target as Node
    if (open && !popover?.contains(target) && !bar?.contains(target)) open = null
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && open && !allFiltersOpen) void close()
  }}
  onpointerdown={closeOnOutside}
/>

<div class="anchor">
  <div class="quick" role="toolbar" aria-label="Filters" bind:this={bar}>
    {#each QUICK as { group, label } (group)}
      <button
        type="button"
        class={['chip', { active: groups.has(group), open: open === group }]}
        bind:this={chips[group]}
        aria-expanded={open === group}
        aria-controls="quick-filter"
        onclick={() => toggle(group)}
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
    <div
      id="quick-filter"
      class="popover"
      role="dialog"
      aria-label="{openLabel} filter"
      tabindex="-1"
      bind:this={popover}
    >
      <FilterGroups bind:filters {features} {countryCodes} only={open} />
      <div class="foot">
        <span data-testid="quick-count">{count(inView)} in view · {count(matching)} matching</span>
        <button type="button" class="done" onclick={close}>Done</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .quick {
    display: flex;
    flex: none;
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

  .anchor {
    position: relative;
  }

  /* Floats over the applied chips and the list rather than pushing them down. */
  .popover {
    position: absolute;
    top: 100%;
    right: 12px;
    left: 12px;
    z-index: 4;
    max-height: 60vh;
    overflow-y: auto;
    border: 1px solid #e6e9ed;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.12);
  }

  /* Stays in view while a tall group scrolls. */
  .foot {
    position: sticky;
    bottom: 0;
    z-index: 1;
    background: #fff;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-top: 1px solid #e6e9ed;
    color: #5b6675;
    font-size: 0.85rem;
  }

  /* The phone sheet is short, so the popover takes the list's place and scrolls within it. */
  @media (max-width: 640px) {
    .quick {
      gap: 4px;
      padding-block: 6px;
    }

    /* All four fit across a 375px screen, with room for a wider system font. */
    .chip {
      gap: 4px;
      padding: 0 8px;
      font-size: 0.85rem;
    }

    .anchor {
      display: contents;
    }

    .popover {
      position: static;
      flex: 0 1 auto;
      min-height: 0;
      max-height: none;
      margin: 0 12px 8px;
    }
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
