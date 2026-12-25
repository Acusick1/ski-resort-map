<script lang="ts">
  // PROTOTYPE, variant A. Tabs head the panel, with the control and key under them.
  import Control from './Control.svelte'
  import Legend from './Legend.svelte'
  import { USE_CASES, type Ranking, type UseCase, type UseCaseId } from './useCases'
  let { use, option, ranking, onuse, onoption }: { use: UseCase; option: string; ranking: Ranking; onuse: (id: UseCaseId) => void; onoption: (v: string) => void } = $props()
</script>

<div class="tabs" role="group" aria-label="What matters most">
  {#each USE_CASES as u (u.id)}
    <button type="button" class={{ on: u.id === use.id }} aria-pressed={u.id === use.id} style:--c={u.swatch[2]} onclick={() => onuse(u.id)}>{u.tab}</button>
  {/each}
</div>
<div class="body">
  <h1>{use.question}</h1>
  <Control {use} value={option} onchange={onoption} />
  <Legend {ranking} altitude={+option} />
  <p>{use.explain(option)}</p>
</div>

<style>
  .tabs { display: flex; flex: none; border-bottom: 1px solid #c3cedb; background: #f3f6f9; }
  .tabs button { flex: 1; min-height: 46px; padding: 0 2px; border: 0; border-bottom: 4px solid transparent; background: none; color: #465160; font: inherit; font-size: 0.88rem; font-weight: 600; cursor: pointer; }
  .tabs button.on { border-bottom-color: var(--c); background: #fff; color: #1b2430; }
  .tabs button:focus-visible { outline-offset: -3px; }
  .body { display: flex; flex: none; flex-direction: column; gap: 10px; padding: 12px 16px; }
  h1 { margin: 0; font-size: 1.05rem; }
  p { margin: 0; color: #5b6675; font-size: 0.78rem; line-height: 1.35; }
</style>
