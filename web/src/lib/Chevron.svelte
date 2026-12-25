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
    border: 1px solid light-dark(#7b8794, #8796ae);
    border-radius: 50%;
    background: light-dark(#fff, #1d273a);
    color: light-dark(#1b2430, #eef2f7);
  }

  /* The whole button is the target, so its hover shows here. On touch, hover would stay after a tap. */
  @media (hover: hover) {
    :global(button:hover) > .chevron {
      border-color: #1d5fd1;
      background: light-dark(#1d5fd1, #3b78e7);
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
