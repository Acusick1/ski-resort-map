<script lang="ts">
  // What the app opens on: a box for each tab, with its best three areas at its starting setting.
  import { CUSTOM, RANKED_TABS, rankAreas, type TabId } from './tabs'
  import { UNNAMED, type AreaFeature } from './types'

  let {
    features,
    onchoose,
    onpreview,
  }: {
    features: AreaFeature[]
    onchoose: (id: TabId) => void
    // While a box is pointed at or focused, the map shows its tab. Null when none is.
    onpreview: (id: TabId | null) => void
  } = $props()

  const boxes = $derived(
    RANKED_TABS.map((tab) => {
      const ranking = tab.rank(tab.initial)
      return { tab, ranking, best: rankAreas(features, ranking).slice(0, 3) }
    }),
  )
</script>

<section class="opening" aria-labelledby="opening-heading">
  <h2 id="opening-heading">What matters most this trip?</h2>
  <ul>
    {#each boxes as { tab, ranking, best } (tab.id)}
      <li>
        <button
          type="button"
          onclick={() => onchoose(tab.id)}
          onmouseenter={() => onpreview(tab.id)}
          onmouseleave={() => onpreview(null)}
          onfocus={() => onpreview(tab.id)}
          onblur={() => onpreview(null)}
        >
          <span class="name">{tab.name}</span>
          {#if best.length > 0}
            <ol>
              {#each best as { properties: p } (p.id)}
                <li><span class="area">{p.name ?? UNNAMED}</span> <span class="fact">{ranking.fact(p)}</span></li>
              {/each}
            </ol>
          {/if}
        </button>
      </li>
    {/each}
    <li>
      <button type="button" onclick={() => onchoose(CUSTOM.id)}>
        <span class="name">{CUSTOM.name}</span>
        <span class="explain">{CUSTOM.explain}</span>
      </button>
    </li>
  </ul>
</section>

<style>
  .opening {
    flex: 1;
    min-height: 0;
    padding: 12px 16px 16px;
    overflow-y: auto;
  }

  /* The sheet's content scrolls as one. */
  @media (max-width: 640px) {
    .opening {
      overflow: visible;
    }
  }

  h2 {
    margin: 0 0 10px;
    font-size: 1.05rem;
  }

  ul,
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  button {
    display: flex;
    flex-direction: column;
    gap: 3px;
    width: 100%;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--raised);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  button:hover {
    border-color: var(--accent-text);
    background: var(--hover);
  }

  .name {
    margin-bottom: 2px;
    font-weight: 600;
  }

  ol li {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    color: var(--text-soft);
    font-size: 0.8rem;
  }

  .area {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fact,
  .explain {
    color: var(--text-secondary);
    font-size: 0.8rem;
  }

  .fact {
    flex: none;
    font-variant-numeric: tabular-nums;
  }
</style>
