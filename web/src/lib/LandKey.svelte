<script lang="ts">
  // The map's key: what the land's colours mean, as text and a bar of them. `children` go on the bar, to
  // set the level; without any, the key is read-only and the map can be dragged through it.
  import type { Snippet } from 'svelte'
  import { LOWLAND, type Stop } from './land'

  let {
    text,
    stops,
    from,
    to,
    children,
  }: {
    text: string
    // From the level the colours start at.
    stops: readonly Stop[]
    // The values at the ends of the bar.
    from: number
    to: number
    children?: Snippet
  } = $props()

  const percent = (value: number): number => ((value - from) / (to - from)) * 100
  const colours = $derived(stops.map(([value, colour]) => `${colour} ${percent(value)}%`))
  const gradient = $derived(`linear-gradient(to right, ${LOWLAND} ${percent(stops[0]![0])}%, ${colours.join(', ')})`)
</script>

<div class={['land-key', { readonly: !children }]}>
  <span class="value">{text}</span>
  <span class="bar" style:background={gradient}>{@render children?.()}</span>
</div>

<style>
  .land-key {
    position: absolute;
    top: 10px;
    left: calc(var(--panel-right) + 10px);
    display: flex;
    align-items: center;
    gap: 8px;
    height: 28px;
    padding: 0 10px;
    border-radius: 8px;
    background: var(--surface-veil);
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.2);
    color: var(--text-soft);
    font-size: 0.75rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .readonly {
    pointer-events: none;
  }

  .bar {
    position: relative;
    width: 110px;
    height: 8px;
    border-radius: 4px;
    /* Shows the part below the altitude, which is as dark as the control. */
    outline: 1px solid var(--control-line);
  }

  @media (max-width: 640px) {
    .land-key {
      left: 10px;
    }
  }
</style>
