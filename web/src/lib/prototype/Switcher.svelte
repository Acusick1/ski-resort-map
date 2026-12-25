<script lang="ts">
  // PROTOTYPE. Flips between the variants; not part of any of them.
  import { VARIANTS, type VariantId } from './useCases'
  let { variant, onchange }: { variant: VariantId; onchange: (v: VariantId) => void } = $props()
  const ids = Object.keys(VARIANTS) as VariantId[]
  const step = (by: number): void => onchange(ids[(ids.indexOf(variant) + by + ids.length) % ids.length]!)
  const onkeydown = (e: KeyboardEvent): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    // The map pans with the arrows.
    if ((e.target as Element).closest?.('input, textarea, select, canvas, [contenteditable]')) return
    step(e.key === 'ArrowLeft' ? -1 : 1)
  }
</script>

<svelte:window {onkeydown} />
<div class="switcher">
  <button type="button" aria-label="Previous variant" onclick={() => step(-1)}>←</button>
  <span>{variant} · {VARIANTS[variant]}</span>
  <button type="button" aria-label="Next variant" onclick={() => step(1)}>→</button>
</div>

<style>
  .switcher { position: fixed; bottom: 14px; left: 50%; z-index: 20; display: flex; align-items: center; transform: translateX(-50%); border-radius: 999px; background: #ffe44d; box-shadow: 0 2px 12px rgb(0 0 0 / 0.45); color: #000; font-size: 0.85rem; font-weight: 700; white-space: nowrap; }
  button { width: 42px; height: 38px; border: 0; background: none; color: inherit; font: inherit; font-size: 1.1rem; cursor: pointer; }
</style>
