<script lang="ts">
  // Marks a button that opens and closes something. The button's own aria-expanded says which.
  let { up }: { up: boolean } = $props()
</script>

<span class={['chevron', { up }]} aria-hidden="true">
  <svg viewBox="0 0 16 16" width="16" height="16"><path d="M3.5 6 8 10.5 12.5 6" /></svg>
</span>

<style>
  .chevron {
    display: grid;
    flex: none;
    place-items: center;
    width: 26px;
    height: 26px;
    box-sizing: border-box;
    border: 1px solid var(--edge);
    border-radius: 50%;
    background: var(--surface);
    color: var(--text);
  }

  /* The whole button is the target, so its hover shows here. On touch, hover would stay after a tap. */
  @media (hover: hover) {
    :global(button:hover) > .chevron {
      border-color: var(--accent);
      background: var(--accent);
      color: #fff;
    }
  }

  .up svg {
    transform: rotate(180deg);
  }

  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.25;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
