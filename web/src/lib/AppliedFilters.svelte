<script lang="ts">
  // One removable chip per active filter, and Clear all.
  import { appliedFilters, emptyFilters, type FilterState } from './filters'

  let { filters = $bindable() }: { filters: FilterState } = $props()

  const applied = $derived(appliedFilters(filters))
</script>

{#if applied.length > 0}
  <div class="applied" role="group" aria-label="Applied filters">
    {#each applied as f (f.key)}
      <button
        type="button"
        class="chip"
        aria-label="Remove filter {f.label}"
        onclick={() => f.remove(filters)}
      >
        {f.label} <span aria-hidden="true">×</span>
      </button>
    {/each}
    <button type="button" class="clear" onclick={() => (filters = emptyFilters())}>Clear all</button>
  </div>
{/if}

<style>
  .applied {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0 16px 6px;
  }

  .chip {
    flex: none;
    min-height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: #e3ecfb;
    color: #17468f;
    font: inherit;
    font-size: 0.8rem;
    white-space: nowrap;
    cursor: pointer;
  }

  .chip span {
    margin-left: 4px;
    font-weight: 700;
  }

  .clear {
    flex: none;
    min-height: 28px;
    padding: 0 24px 0 4px;
    border: 0;
    background: none;
    color: #5b6675;
    font: inherit;
    font-size: 0.8rem;
    text-decoration: underline;
    white-space: nowrap;
    cursor: pointer;
  }

  /* On a phone the chips stay on one line and scroll, fading out over the last 24px, which is padding when nothing overflows. */
  @media (max-width: 640px) {
    .applied {
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
      mask-image: linear-gradient(90deg, #000 calc(100% - 24px), transparent);
    }
  }
</style>
