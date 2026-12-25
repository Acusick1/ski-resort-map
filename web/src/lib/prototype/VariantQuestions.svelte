<script lang="ts">
  // PROTOTYPE, variant C. Opens on the questions, each with its answers; one leads to its results.
  import Control from './Control.svelte'
  import Legend from './Legend.svelte'
  import { top, USE_CASES, type April, type Ranking, type UseCase, type UseCaseId } from './useCases'
  import { UNNAMED, type AreaFeature } from '../types'
  let { use, option, ranking, landing, features, april, onuse, onoption, onpreview, onback }: { use: UseCase; option: string; ranking: Ranking; landing: boolean; features: AreaFeature[]; april: Record<string, April>; onuse: (id: UseCaseId) => void; onoption: (v: string) => void; onpreview: (id: UseCaseId | null) => void; onback: () => void } = $props()
  const cards = $derived(
    USE_CASES.map((u) => {
      const r = u.rank(u.initial, april)
      return { u, best: top(features, r, 3).map((f) => ({ name: (f.properties.name ?? UNNAMED).split(/ - |, | – /)[0], fact: r.fact(f.properties) })) }
    }),
  )
</script>

{#if landing}
  <div class="cards">
    <h1>What matters most this trip?</h1>
    {#each cards as { u, best } (u.id)}
      <button type="button" onclick={() => onuse(u.id)} onmouseenter={() => onpreview(u.id)} onmouseleave={() => onpreview(null)}>
        <span class="strip" style:background="linear-gradient(to bottom, {u.swatch.join(', ')})"></span>
        <b>{u.question}</b>
        {#each best as b (b.name)}<span class="best"><span>{b.name}</span><span>{b.fact.text}</span></span>{/each}
      </button>
    {/each}
  </div>
{:else}
  <div class="chosen">
    <button type="button" class="back" onclick={onback}>‹ All questions</button>
    <h1>{use.question}</h1>
    <Control {use} value={option} onchange={onoption} />
    <Legend {ranking} altitude={+option} />
    <p>{use.explain(option)}</p>
  </div>
{/if}

<style>
  h1 { margin: 0; font-size: 1.15rem; }
  .cards { display: flex; flex-direction: column; gap: 10px; padding: 12px 16px 70px; overflow-y: auto; }
  .cards button { position: relative; display: flex; flex: none; flex-direction: column; gap: 3px; padding: 12px 12px 12px 22px; overflow: hidden; border: 1px solid #c3cedb; border-radius: 10px; background: #fff; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .cards button:hover { border-color: #1b2430; background: #f6f8fa; }
  .cards b { margin-bottom: 4px; }
  .strip { position: absolute; inset: 0 auto 0 0; width: 10px; }
  .best { display: flex; justify-content: space-between; gap: 8px; color: #33404d; font-size: 0.78rem; }
  .best span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .best span:last-child { flex: none; color: #5b6675; font-variant-numeric: tabular-nums; }
  .chosen { display: flex; flex: none; flex-direction: column; gap: 10px; padding: 4px 16px 12px; border-bottom: 1px solid #e6e9ed; }
  .back { align-self: flex-start; min-height: 32px; padding: 0; border: 0; background: none; color: #1d5fd1; font: inherit; font-size: 0.85rem; cursor: pointer; }
  p { margin: 0; color: #5b6675; font-size: 0.78rem; line-height: 1.35; }
</style>
