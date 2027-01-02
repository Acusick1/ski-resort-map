<script lang="ts">
  // The map's key: what the land's colours mean.
  import type { Altitude } from './filters'
  import { count } from './format'
  import { aprilRamp, landRamp, LOWLAND } from './land'
  import type { AprilLevel } from './types'

  // As the map has them: null April snow is a key to the altitude.
  let { altitude, april }: { altitude: Altitude; april: AprilLevel | null } = $props()

  // `from` and `to` are the values at the ends of the bar.
  const key = $derived(
    april === null
      ? { text: `Above ${count(altitude)} m`, level: altitude, stops: landRamp(altitude), from: 1000, to: 3500 }
      : { text: `April snow ${april}%+`, level: april, stops: aprilRamp(april), from: 75, to: 100 },
  )
  const percent = (value: number): number => ((value - key.from) / (key.to - key.from)) * 100
  const colours = $derived(key.stops.map(([value, colour]) => `${colour} ${percent(value)}%`))
  const gradient = $derived(`linear-gradient(to right, ${LOWLAND} ${percent(key.level)}%, ${colours.join(', ')})`)
</script>

<div class="land-key">
  <span class="value">{key.text}</span>
  <span class="bar" style:background={gradient}></span>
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
    /* The map drags through it. */
    pointer-events: none;
  }

  .bar {
    width: 110px;
    height: 8px;
    border-radius: 4px;
    /* Shows the part below the level, which is as dark as the key. */
    outline: 1px solid var(--control-line);
  }

  @media (max-width: 640px) {
    .land-key {
      left: 10px;
    }
  }
</style>
