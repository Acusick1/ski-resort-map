<script lang="ts">
  // PROTOTYPE, throwaway. A: one compact row per filter, expanding in place, over a permanent
  // list. A resort opens in a panel on the right, or over the list when the window is narrow.
  import AreaDetail from '../lib/AreaDetail.svelte'
  import FilterGroups from '../lib/FilterGroups.svelte'
  import { emptyFilters, type FilterGroup } from '../lib/filters'
  import { LEVEL_LABELS } from '../lib/format'
  import SearchBox from '../lib/SearchBox.svelte'
  import { LEVELS, type Level } from '../lib/types'
  import Countries from './Countries.svelte'
  import Results from './Results.svelte'
  import { GROUPS, type ProtoState } from './state.svelte'

  let { s, wide }: { s: ProtoState; wide: boolean } = $props()

  let openGroup = $state<FilterGroup | null>(null)

  const toggleLevel = (level: Level): void => {
    const on = s.filters.goodFor.includes(level)
    s.filters.goodFor = LEVELS.filter((l) => (l === level ? !on : s.filters.goodFor.includes(l)))
  }
</script>

{#snippet detail()}
  {#if s.selected}
    <AreaDetail area={s.selected} altitude={s.filters.altitude} onclose={s.close} />
    <div class="foot">
      <button type="button" class="zoom" onclick={() => s.zoomTo(s.selectedId!)}>Zoom to area</button>
    </div>
  {/if}
{/snippet}

<section class="left" aria-label="Ski areas">
  <SearchBox search={s.search} onselect={(r) => s.open(r.areaId)} onengage={() => {}} showResults />

  <div class="filters">
    <header>
      <h2>Filters</h2>
      {#if s.applied.length > 0}
        <button type="button" class="link" onclick={() => (s.filters = emptyFilters())}>Clear all</button>
      {/if}
    </header>
    {#each GROUPS as g (g.key)}
      {#if g.key === 'level'}
        <div class="line">
          <span class="label">{g.label}</span>
          <span class="pills">
            {#each LEVELS as level (level)}
              <button
                type="button"
                class={['pill', { on: s.filters.goodFor.includes(level) }]}
                aria-pressed={s.filters.goodFor.includes(level)}
                onclick={() => toggleLevel(level)}>{LEVEL_LABELS[level]}</button
              >
            {/each}
          </span>
        </div>
      {:else}
        <div class={['line', { open: openGroup === g.key }]}>
          <button
            type="button"
            class="expand"
            aria-expanded={openGroup === g.key}
            onclick={() => (openGroup = openGroup === g.key ? null : g.key)}
          >
            <span class="label">{g.label}</span>
            <span class={['value', { on: s.active(g.key) }]}>{s.summary(g.key)}</span>
            <span class="arrow" aria-hidden="true">{openGroup === g.key ? '▴' : '▾'}</span>
          </button>
          {#if s.active(g.key)}
            <button type="button" class="reset" aria-label="Clear {g.label}" onclick={() => s.clear(g.key)}>×</button>
          {/if}
        </div>
        {#if openGroup === g.key}
          <div class="editor">
            {#if g.key === 'country'}
              <Countries {s} />
            {:else}
              <FilterGroups bind:filters={s.filters} features={s.features} countryCodes={s.countryCodes} only={g.key} />
            {/if}
          </div>
        {/if}
      {/if}
    {/each}
  </div>

  <div class="results">
    <Results {s} />
    {#if s.selected && !wide}<div class="over">{@render detail()}</div>{/if}
  </div>
</section>

{#if s.selected && wide}
  <section class="right">{@render detail()}</section>
{/if}

<style>
  .left,
  .right {
    position: absolute;
    top: 10px;
    bottom: 10px;
    z-index: 2;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgb(0 0 0 / 0.25);
  }

  .left {
    left: 10px;
    width: 350px;
  }

  .right {
    right: 10px;
    width: 350px;
  }

  .right :global(.back) {
    visibility: hidden;
  }

  .right :global(.detail),
  .over :global(.detail) {
    padding-bottom: 68px;
  }

  .foot {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 4;
    padding: 8px 16px 12px;
    border-top: 1px solid #dfe4ea;
    background: #fff;
  }

  .zoom {
    width: 100%;
    min-height: 40px;
    border: 1px solid #1d5fd1;
    border-radius: 8px;
    background: #fff;
    color: #1d5fd1;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .filters {
    flex: 0 1 auto;
    min-height: 120px;
    margin-top: 8px;
    overflow-y: auto;
    border-block: 1px solid #dfe4ea;
    background: #f6f8fa;
  }

  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 16px 2px;
  }

  h2 {
    margin: 0;
    font-size: 0.95rem;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: #1d5fd1;
    font: inherit;
    font-size: 0.8rem;
    text-decoration: underline;
    cursor: pointer;
  }

  .line {
    display: flex;
    align-items: center;
    min-height: 36px;
  }

  div.line:has(.pills) {
    gap: 8px;
    padding: 0 16px;
  }

  .line.open {
    background: #fff;
  }

  .expand {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
    min-height: 36px;
    padding: 0 16px;
    border: 0;
    background: none;
    font: inherit;
    font-size: 0.85rem;
    text-align: left;
    cursor: pointer;
  }

  .expand:hover {
    background: #eef3fc;
  }

  .label {
    flex: none;
    width: 62px;
    font-size: 0.85rem;
    font-weight: 600;
  }

  .value {
    flex: 1;
    overflow: hidden;
    color: #5b6675;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .value.on {
    color: #1d5fd1;
    font-weight: 600;
  }

  .arrow {
    color: #5b6675;
  }

  .reset {
    width: 32px;
    height: 32px;
    margin-right: 8px;
    border: 0;
    border-radius: 50%;
    background: none;
    font-size: 1.2rem;
    cursor: pointer;
  }

  .pills {
    display: flex;
    gap: 4px;
  }

  .pill {
    min-height: 28px;
    padding: 0 9px;
    border: 1px solid #c8ced5;
    border-radius: 999px;
    background: #fff;
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .pill.on {
    border-color: #1d5fd1;
    background: #1d5fd1;
    color: #fff;
  }

  .editor {
    padding-top: 4px;
    border-bottom: 1px solid #dfe4ea;
    background: #fff;
  }

  .results {
    position: relative;
    display: flex;
    flex: 1 0 200px;
    flex-direction: column;
    min-height: 200px;
  }

  .results > :global(.results) {
    min-height: 0;
  }

  .over {
    position: absolute;
    inset: 0;
    z-index: 3;
  }
</style>
