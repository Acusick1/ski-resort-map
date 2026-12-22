<script lang="ts">
  // PROTOTYPE, throwaway. The real results list, with a loading state.
  import type { Snippet } from 'svelte'
  import ResultsList from '../lib/ResultsList.svelte'
  import type { AreaProperties } from '../lib/types'
  import type { ProtoState } from './state.svelte'

  let { s, expanded }: { s: ProtoState; expanded?: Snippet<[AreaProperties]> } = $props()
</script>

{#if s.loading}
  <p>Loading ski areas…</p>
{:else}
  <ResultsList
    inView={s.inView}
    matching={s.matches.length}
    showCount
    altitude={s.filters.altitude}
    bind:sort={s.sort}
    hoverId={s.hoverId}
    selectedId={s.selectedId}
    {expanded}
    onhover={(id) => (s.hoverId = id)}
    onselect={(id) => (id === s.selectedId ? s.close() : s.open(id))}
  />
{/if}

<style>
  p {
    margin: 0;
    padding: 16px;
    color: #5b6675;
  }
</style>
