<script lang="ts">
  // PROTOTYPE, variant B. The use case is a mode of the map, chosen on it; the panel is only the list.
  import Control from './Control.svelte'
  import Legend from './Legend.svelte'
  import { USE_CASES, type Ranking, type UseCase, type UseCaseId } from './useCases'
  let { use, option, ranking, onuse, onoption }: { use: UseCase; option: string; ranking: Ranking; onuse: (id: UseCaseId) => void; onoption: (v: string) => void } = $props()
</script>

<div class="mapbar">
  <div class="chips" role="group" aria-label="What the map shows">
    {#each USE_CASES as u (u.id)}
      <button type="button" class={{ on: u.id === use.id }} aria-pressed={u.id === use.id} onclick={() => onuse(u.id)}>
        <i style:background="linear-gradient(135deg, {u.swatch[0]}, {u.swatch[2]}, {u.swatch[4]})"></i>{u.tab}
      </button>
    {/each}
  </div>
  <div class="card" title={use.explain(option)}>
    <Control {use} value={option} onchange={onoption} />
    <Legend {ranking} altitude={+option} />
  </div>
</div>

<style>
  .mapbar { position: absolute; top: 10px; left: calc(var(--panel-right) + 10px); right: 56px; z-index: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; pointer-events: none; }
  .chips { display: flex; gap: 8px; max-width: 100%; overflow-x: auto; padding: 2px 2px 6px; scrollbar-width: none; pointer-events: auto; }
  .chips button { display: flex; flex: none; align-items: center; gap: 8px; min-height: 40px; padding: 0 14px 0 10px; border: 0; border-radius: 999px; background: #fff; box-shadow: 0 1px 5px rgb(0 0 0 / 0.3); color: #1b2430; font: inherit; font-size: 0.9rem; font-weight: 600; cursor: pointer; }
  .chips button.on { background: #1b2430; color: #fff; }
  .chips i { width: 18px; height: 18px; border-radius: 50%; }
  .card { display: flex; box-sizing: border-box; flex-direction: column; gap: 10px; width: 330px; max-width: 100%; padding: 10px 12px; border-radius: 10px; background: rgb(255 255 255 / 0.95); box-shadow: 0 1px 5px rgb(0 0 0 / 0.3); pointer-events: auto; }
  @media (max-width: 640px) { .mapbar { left: 8px; } }
</style>
