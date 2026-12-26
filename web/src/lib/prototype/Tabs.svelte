<script lang="ts">
  // PROTOTYPE. Switches between the choices. The tab is the only label the control under it has.
  import Control from './Control.svelte'
  import Legend from './Legend.svelte'
  import { OWN, USE_CASES, type Mode, type UseCase } from './useCases'
  let { mode, use, option, onchoose, onoption }: { mode: Mode; use: UseCase | null; option: string; onchoose: (id: Mode | null) => void; onoption: (v: string) => void } = $props()
</script>

<div class="tabs" role="group" aria-label="What matters most">
  <button type="button" class="back" aria-label="Back to all choices" onclick={() => onchoose(null)}>‹</button>
  {#each [...USE_CASES, OWN] as u (u.id)}
    <button type="button" class={{ on: u.id === mode }} aria-pressed={u.id === mode} onclick={() => onchoose(u.id)}>{u.tab}</button>
  {/each}
</div>
{#if use}
  <div class="body">
    <Control {use} value={option} onchange={onoption} />
    {#if use.land}<Legend april={use.land === 'april' ? +option : null} altitude={+option} />{/if}
    <p>{use.explain(option)}</p>
  </div>
{/if}

<style>
  .tabs { display: flex; flex: none; border-bottom: 1px solid var(--line); background: var(--heading-surface); }
  .tabs button { flex: 1 1 auto; min-height: 46px; padding: 0 6px; border: 0; border-bottom: 4px solid transparent; background: none; color: var(--text-secondary); font: inherit; font-size: 0.82rem; font-weight: 600; white-space: nowrap; cursor: pointer; }
  .tabs button.back { flex: none; width: 36px; font-size: 1.3rem; }
  .tabs button.on { border-bottom-color: var(--accent-text); background: var(--surface); color: var(--text); }
  .tabs button:focus-visible { outline-offset: -3px; }
  .body { display: flex; flex: none; flex-direction: column; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--line); }
  p { margin: 0; color: var(--text-secondary); font-size: 0.78rem; line-height: 1.35; }
</style>
