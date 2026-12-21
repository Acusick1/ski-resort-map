<script lang="ts">
  // PROTOTYPE — inline search that sits at the top of the panel.
  import type { SearchResult } from '../lib/search'

  let { search, onpick, onfocus }: { search: (q: string) => SearchResult[]; onpick: (r: SearchResult) => void; onfocus?: () => void } = $props()
  let query = $state('')
  const results = $derived(search(query))
  const pick = (r: SearchResult): void => {
    onpick(r)
    query = ''
  }
</script>

<div class="search">
  <input type="search" placeholder="Search areas and villages" bind:value={query} onfocus={onfocus}
    onkeydown={(e) => { if (e.key === 'Enter' && results[0]) pick(results[0]) }} />
  {#if results.length}
    <ul>
      {#each results as r (r.areaId + r.label)}
        <li><button type="button" onclick={() => pick(r)}>{r.label}{#if r.isVillage}<small> · in {r.areaName}</small>{/if}</button></li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .search { position: relative; padding: 12px 16px 4px; }
  input { box-sizing: border-box; width: 100%; font: inherit; padding: 10px 12px; border-radius: 8px; border: 1px solid #c8ced5; }
  ul { position: absolute; left: 16px; right: 16px; z-index: 5; margin: 4px 0 0; padding: 4px; list-style: none; background: #fff; border-radius: 8px; box-shadow: 0 4px 16px rgb(0 0 0 / 0.2); }
  button { width: 100%; text-align: left; font: inherit; font-size: 0.88rem; padding: 8px; border: 0; background: none; border-radius: 6px; cursor: pointer; }
  button:hover { background: #eef3fc; }
  small { color: #5b6673; }
</style>
