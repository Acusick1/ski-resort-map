<script lang="ts">
  import type { SearchResult } from './search'

  let {
    search,
    onselect,
    onengage,
    showResults,
  }: {
    search: (query: string) => SearchResult[]
    onselect: (result: SearchResult) => void
    // On focus, and on a click or typing in case the box was already focused, as after a rotation.
    onengage: () => void
    // Off when the phone sheet isn't full, where the results would cover the filters.
    showResults: boolean
  } = $props()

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
    onfocus={onengage}
    onclick={onengage}
    oninput={onengage}
    onkeydown={(e) => {
      const [first] = results
      if (e.key !== 'Enter' || !first) return
      // Choosing moves the focus, and the rest of the key press would click whatever gets it.
      e.preventDefault()
      choose(first)
    }}
  />
  {#if showResults && results.length > 0}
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
    position: relative;
    z-index: 4;
    padding: 12px 16px 0;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    min-height: 44px;
    padding: 0 12px;
    border: 1px solid light-dark(#c5cdd8, #3f4e69);
    border-radius: 8px;
    font: inherit;
  }

  ul {
    position: absolute;
    right: 16px;
    left: 16px;
    margin: 4px 0 0;
    padding: 0;
    overflow: hidden;
    list-style: none;
    background: light-dark(#fff, #1d273a);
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
    background: light-dark(#eef1f5, #2a374f);
  }

  .label {
    font-weight: 600;
  }

  .area {
    color: light-dark(#5b6675, #a3afc2);
    font-size: 0.85rem;
  }

  @media (max-width: 640px) {
    .search {
      padding-top: 4px;
    }
  }
</style>
