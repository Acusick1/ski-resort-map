<script lang="ts">
  // PROTOTYPE. The opening choice: a box for each thing that could matter, with its best three areas.
  import { OWN, top, USE_CASES, type April, type Mode } from './useCases'
  import { UNNAMED, type AreaFeature } from '../types'
  let { features, april, onchoose, onpreview }: { features: AreaFeature[]; april: Record<string, April>; onchoose: (id: Mode) => void; onpreview: (id: Mode | null) => void } = $props()
  const cards = $derived(
    USE_CASES.map((u) => {
      const r = u.rank(u.initial, april)
      return { u, best: top(features, r, 3).map((f) => ({ id: f.properties.id, name: (f.properties.name ?? UNNAMED).split(/ - |, | – /)[0], fact: r.fact(f.properties) })) }
    }),
  )
</script>

<div class="cards">
  <h1>What matters most this trip?</h1>
  {#each cards as { u, best } (u.id)}
    <button type="button" onclick={() => onchoose(u.id)} onmouseenter={() => onpreview(u.id)} onmouseleave={() => onpreview(null)}>
      <b>{u.name}</b>
      {#each best as b (b.id)}<span class="best"><span>{b.name}</span><span>{b.fact.text}</span></span>{/each}
    </button>
  {/each}
  <button type="button" onclick={() => onchoose(OWN.id)}>
    <b>{OWN.name}</b>
    <span class="best">Choose your own mix of altitude, size, level, snow and country</span>
  </button>
</div>

<style>
  h1 { margin: 0; font-size: 1.15rem; }
  .cards { display: flex; flex-direction: column; gap: 10px; padding: 12px 16px 16px; overflow-y: auto; }
  button { display: flex; flex: none; flex-direction: column; gap: 3px; padding: 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--raised); color: inherit; font: inherit; text-align: left; cursor: pointer; }
  button:hover { border-color: var(--accent-text); background: var(--hover); }
  b { margin-bottom: 4px; }
  .best { display: flex; justify-content: space-between; gap: 8px; color: var(--text-soft); font-size: 0.78rem; }
  .best span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .best span:last-child { flex: none; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
</style>
