<script lang="ts">
  import type { SearchResult } from './search'

  let {
    search,
    onselect,
  }: { search: (query: string) => SearchResult[]; onselect: (result: SearchResult) => void } = $props()

  let query = $state('')
  const results = $derived(search(query))

  const choose = (result: SearchResult): void => {
    query = ''
    onselect(result)
  }
</script>

<div class="search">
  <input
    type="search"
    aria-label="Search areas and villages"
    placeholder="Search areas and villages"
    autocomplete="off"
    bind:value={query}
    onkeydown={(e) => {
      const [first] = results
      if (e.key === 'Enter' && first) choose(first)
    }}
  />
  {#if results.length > 0}
    <ul>
      {#each results as result (`${result.areaId}:${result.label}`)}
        <li>
          <button type="button" onclick={() => choose(result)}>
            <span class="label">{result.label}</span>
            {#if result.isVillage}
              <span class="area">in {result.areaName}</span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .search {
    position: absolute;
    top: 16px;
    left: 16px;
    z-index: 4;
    box-sizing: border-box;
    width: 300px;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    min-height: 44px;
    padding: 0 12px;
    border: 0;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgb(0 0 0 / 0.25);
    font: inherit;
  }

  ul {
    margin: 4px 0 0;
    padding: 0;
    overflow: hidden;
    list-style: none;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgb(0 0 0 / 0.25);
  }

  button {
    display: flex;
    flex-direction: column;
    justify-content: center;
    width: 100%;
    min-height: 44px;
    padding: 4px 12px;
    border: 0;
    background: transparent;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  button:hover {
    background: #eef1f5;
  }

  .label {
    font-weight: 600;
  }

  .area {
    color: #5b6675;
    font-size: 0.85rem;
  }

  @media (max-width: 640px) {
    .search {
      right: 60px;
      width: auto;
    }
  }
</style>
