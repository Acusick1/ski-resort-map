<script lang="ts">
  // PROTOTYPE — floating variant switcher. Mounted only in dev builds.
  let { variants, current, onchange }: { variants: { key: string; name: string }[]; current: string; onchange: (key: string) => void } = $props()

  const index = $derived(Math.max(0, variants.findIndex((v) => v.key === current)))
  const go = (step: number): void => onchange(variants[(index + step + variants.length) % variants.length].key)

  $effect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]')) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
</script>

<div class="switcher" role="toolbar" aria-label="Prototype variant">
  <button type="button" onclick={() => go(-1)} aria-label="Previous variant">←</button>
  <span>{variants[index].key} ({variants[index].name})</span>
  <button type="button" onclick={() => go(1)} aria-label="Next variant">→</button>
</div>

<style>
  .switcher {
    position: fixed; left: 50%; bottom: 40px; transform: translateX(-50%); z-index: 50;
    display: flex; align-items: center; gap: 10px; padding: 6px 8px;
    border-radius: 999px; background: #111; color: #fff; font: 600 0.82rem system-ui, sans-serif;
    box-shadow: 0 6px 20px rgb(0 0 0 / 0.35); border: 2px dashed #f5c400;
  }
  button { width: 30px; height: 30px; border-radius: 50%; border: 0; background: #333; color: #fff; cursor: pointer; font-size: 1rem; }
  @media (max-width: 640px) { .switcher { top: 10px; bottom: auto; } }
</style>
