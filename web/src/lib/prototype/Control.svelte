<script lang="ts">
  // PROTOTYPE. A use case's one control.
  import type { UseCase } from './useCases'
  let { use, value, onchange }: { use: UseCase; value: string; onchange: (v: string) => void } = $props()
</script>

<div class="control" role="group" aria-label={use.prompt}>
  <span>{use.prompt}</span>
  <div class="options">
    {#each use.options as o (o.value)}
      <button type="button" class={{ on: o.value === value }} aria-pressed={o.value === value} onclick={() => onchange(o.value)}>{o.label}</button>
    {/each}
  </div>
</div>

<style>
  .control { display: flex; align-items: center; gap: 8px; font-size: 0.82rem; font-weight: 600; }
  span { flex: none; }
  .options { display: flex; flex: 1; border: 1px solid var(--control-line); border-radius: 8px; overflow: hidden; }
  button { flex: 1; min-height: 34px; padding: 0 4px; border: 0; background: var(--input); color: inherit; font: inherit; font-weight: 500; white-space: nowrap; cursor: pointer; }
  button + button { border-left: 1px solid var(--control-line); }
  button.on { background: var(--accent); color: #fff; }
  button:focus-visible { outline-offset: -3px; }
  @media (max-width: 640px) { button { min-height: 42px; } }
</style>
