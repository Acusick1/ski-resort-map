<script lang="ts">
  // PROTOTYPE, throwaway. B: the sidebar split in half, all filters open above, list below. A
  // resort opens as a card attached to its pin, which can grow to the full detail.
  import AreaDetail from '../lib/AreaDetail.svelte'
  import FilterGroups from '../lib/FilterGroups.svelte'
  import { emptyFilters } from '../lib/filters'
  import SearchBox from '../lib/SearchBox.svelte'
  import Results from './Results.svelte'
  import Summary from './Summary.svelte'
  import type { ProtoState } from './state.svelte'

  let { s, pin }: { s: ProtoState; pin: { x: number; y: number } | null } = $props()

  let full = $state(false)

  const W = 340
  const place = $derived.by(() => {
    if (!pin) return ''
    const h = full ? 460 : 270
    const left = Math.max(380, Math.min(pin.x - W / 2, s.width - W - 10))
    const above = pin.y - h - 26
    const top = above >= 10 ? above : Math.min(pin.y + 26, s.height - h - 10)
    return `left:${left}px;top:${top}px;width:${W}px;${full ? `height:${h}px` : ''}`
  })
</script>

<section class="left" aria-label="Ski areas">
  <SearchBox search={s.search} onselect={(r) => s.open(r.areaId)} onengage={() => {}} showResults />
  <div class="half filters">
    <header>
      <h2>Filters</h2>
      {#if s.applied.length > 0}
        <button type="button" onclick={() => (s.filters = emptyFilters())}>Clear all</button>
      {/if}
    </header>
    <div class="scroll">
      <FilterGroups bind:filters={s.filters} features={s.features} countryCodes={s.countryCodes} />
    </div>
  </div>
  <div class="half"><Results {s} /></div>
</section>

{#if s.selected && pin}
  <section class="card" style={place} aria-label="Selected ski area">
    {#if full}
      <AreaDetail area={s.selected} altitude={s.filters.altitude} onclose={s.close} />
    {:else}
      <button type="button" class="x" aria-label="Close" onclick={s.close}>×</button>
      <Summary area={s.selected} altitude={s.filters.altitude} villages />
      <div class="actions">
        <button type="button" onclick={() => (full = true)}>Full details</button>
        <button type="button" onclick={() => s.zoomTo(s.selectedId!)}>Zoom to area</button>
      </div>
    {/if}
  </section>
{/if}

<style>
  .left {
    position: absolute;
    top: 10px;
    bottom: 10px;
    left: 10px;
    z-index: 2;
    display: flex;
    flex-direction: column;
    width: 360px;
    overflow: hidden;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgb(0 0 0 / 0.25);
  }

  .half {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-height: 0;
  }

  .filters {
    margin-top: 8px;
    border-block: 1px solid #dfe4ea;
    box-shadow: 0 2px 6px rgb(0 0 0 / 0.1);
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 16px;
    background: #f6f8fa;
  }

  h2 {
    margin: 0;
    font-size: 0.95rem;
  }

  header button {
    padding: 0;
    border: 0;
    background: none;
    color: #1d5fd1;
    font: inherit;
    font-size: 0.8rem;
    text-decoration: underline;
    cursor: pointer;
  }

  .card {
    position: absolute;
    z-index: 3;
    overflow: hidden;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.35);
  }

  .card :global(.back) {
    visibility: hidden;
  }

  .x {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 36px;
    height: 36px;
    border: 0;
    background: none;
    font-size: 1.5rem;
    cursor: pointer;
  }

  .actions {
    display: flex;
    gap: 8px;
    padding: 0 14px 14px;
  }

  .actions button {
    flex: 1;
    min-height: 36px;
    border: 1px solid #1d5fd1;
    border-radius: 8px;
    background: #fff;
    color: #1d5fd1;
    font: inherit;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
  }
</style>
