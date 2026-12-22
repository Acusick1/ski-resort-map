<script lang="ts">
  // PROTOTYPE, throwaway. Flips between the variants.
  let {
    variants,
    current,
    onchange,
  }: { variants: Record<string, string>; current: string; onchange: (key: string) => void } = $props()

  const step = (by: number): void => {
    const keys = Object.keys(variants)
    onchange(keys[(keys.indexOf(current) + by + keys.length) % keys.length]!)
  }
</script>

<svelte:window
  onkeydown={(e) => {
    // The map pans with the arrow keys, and form controls use them too.
    if ((e.target as Element).closest('input, select, textarea, canvas')) return
    if (e.key === 'ArrowLeft') step(-1)
    else if (e.key === 'ArrowRight') step(1)
  }}
/>

<nav aria-label="Prototype variants">
  <button type="button" aria-label="Previous variant" onclick={() => step(-1)}>←</button>
  <span>{current}: {variants[current]}</span>
  <button type="button" aria-label="Next variant" onclick={() => step(1)}>→</button>
  <a href="/{location.hash}">Current app</a>
</nav>

<style>
  nav {
    position: absolute;
    bottom: 44px;
    left: 50%;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 14px 4px 4px;
    transform: translateX(calc(-50% + var(--shift, 0px)));
    border-radius: 999px;
    background: #1b2430;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.4);
    color: #fff;
    font-size: 0.85rem;
    white-space: nowrap;
  }

  button {
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 50%;
    background: #3a4656;
    color: #fff;
    font: inherit;
    cursor: pointer;
  }

  a {
    color: #a9c7ff;
  }
</style>
