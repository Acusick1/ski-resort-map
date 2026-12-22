<script lang="ts">
  // PROTOTYPE, throwaway. C: filters in a bar across the top, so the sidebar is all list. A
  // resort opens in place, under its row.
  import { tick } from 'svelte'
  import AreaDetail from '../lib/AreaDetail.svelte'
  import FilterGroups from '../lib/FilterGroups.svelte'
  import { emptyFilters, type FilterGroup } from '../lib/filters'
  import SearchBox from '../lib/SearchBox.svelte'
  import Countries from './Countries.svelte'
  import Results from './Results.svelte'
  import { GROUPS, type ProtoState } from './state.svelte'

  let { s }: { s: ProtoState } = $props()

  let openGroup = $state<FilterGroup | null>(null)
  let bar: HTMLElement
  let left: HTMLElement

  // A resort opened from its pin may be far down the list.
  $effect(() => {
    const id = s.selectedId
    if (id === null) return
    void tick().then(() =>
      left.querySelector(`[data-area-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'start' }),
    )
  })

  const listed = $derived(s.inView.some((f) => f.properties.id === s.selectedId))
</script>

<svelte:window
  onpointerdown={(e) => {
    if (!bar.contains(e.target as Node)) openGroup = null
  }}
  onkeydown={(e) => {
    if (e.key === 'Escape') openGroup = null
  }}
/>

<div class="bar" bind:this={bar} role="toolbar" aria-label="Filters" tabindex="-1">
  {#each GROUPS as g, i (g.key)}
    <div class="cell">
      <button
        type="button"
        class={['filter', { on: s.active(g.key), open: openGroup === g.key }]}
        aria-expanded={openGroup === g.key}
        onclick={() => (openGroup = openGroup === g.key ? null : g.key)}
      >
        <span class="label">{g.label} <span aria-hidden="true">▾</span></span>
        <span class="value">{s.summary(g.key)}</span>
      </button>
      {#if openGroup === g.key}
        <div class={['popover', { end: i > 2 }]}>
          {#if g.key === 'country'}
            <Countries {s} />
          {:else}
            <FilterGroups bind:filters={s.filters} features={s.features} countryCodes={s.countryCodes} only={g.key} />
          {/if}
          {#if s.active(g.key)}
            <button type="button" class="link" onclick={() => s.clear(g.key)}>Clear {g.label.toLowerCase()}</button>
          {/if}
        </div>
      {/if}
    </div>
  {/each}
  <button
    type="button"
    class="link"
    disabled={s.applied.length === 0}
    onclick={() => (s.filters = emptyFilters())}>Clear all</button
  >
</div>

<section class="left" bind:this={left} aria-label="Ski areas">
  <SearchBox search={s.search} onselect={(r) => s.open(r.areaId)} onengage={() => {}} showResults />
  {#snippet expanded()}
    {#if s.selected}
      <div class="inline">
        <AreaDetail area={s.selected} altitude={s.filters.altitude} onclose={s.close} />
        <button type="button" class="link" onclick={() => s.zoomTo(s.selectedId!)}>Zoom to area</button>
      </div>
    {/if}
  {/snippet}
  <!-- Opened from search or a grey pin, a resort may not be in the list. -->
  {#if s.selected && !listed}
    <div class="inline pinned">
      <AreaDetail area={s.selected} altitude={s.filters.altitude} onclose={s.close} />
    </div>
  {/if}
  <Results {s} {expanded} />
</section>

<style>
  .bar {
    position: absolute;
    inset: 0 0 auto;
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    height: 64px;
    padding: 0 12px;
    background: #fff;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.2);
  }

  .cell {
    position: relative;
    flex: 1;
    min-width: 0;
    max-width: 230px;
  }

  .filter {
    display: flex;
    flex-direction: column;
    justify-content: center;
    width: 100%;
    height: 48px;
    padding: 0 12px;
    border: 1px solid #c8ced5;
    border-radius: 8px;
    background: #fff;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .filter:hover,
  .filter.open {
    border-color: #1d5fd1;
  }

  .filter.on {
    border-color: #1d5fd1;
    background: #e3ecfb;
  }

  .label {
    color: #5b6675;
    font-size: 0.75rem;
  }

  .value {
    overflow: hidden;
    width: 100%;
    font-size: 0.85rem;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .popover {
    position: absolute;
    top: 54px;
    left: 0;
    width: 340px;
    max-height: 70vh;
    padding: 8px 0;
    overflow-y: auto;
    background: #fff;
    border-radius: 10px;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.3);
  }

  .popover.end {
    right: 0;
    left: auto;
  }

  .link {
    flex: none;
    padding: 6px 16px;
    border: 0;
    background: none;
    color: #1d5fd1;
    font: inherit;
    font-size: 0.85rem;
    text-decoration: underline;
    cursor: pointer;
  }

  .link:disabled {
    color: #9aa4ae;
    cursor: default;
  }

  .left {
    position: absolute;
    top: 64px;
    bottom: 0;
    left: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    width: 360px;
    background: #fff;
    box-shadow: 2px 0 8px rgb(0 0 0 / 0.2);
  }

  .inline {
    margin: 0 0 8px;
    border-bottom: 1px solid #dfe4ea;
    background: #f6f9fe;
  }

  .inline :global(.detail) {
    position: static;
    padding: 4px 8px 8px;
    background: none;
  }

  /* The row above already shows these. */
  .inline:not(.pinned) :global(:is(.top, h2, .countries)) {
    display: none;
  }

  .pinned {
    flex: none;
    max-height: 50%;
    overflow-y: auto;
  }

  .pinned :global(.back) {
    visibility: hidden;
  }

  .pinned :global(.top) {
    margin: 0;
  }
</style>
