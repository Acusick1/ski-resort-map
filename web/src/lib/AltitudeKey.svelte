<script lang="ts">
  // The map's key: what the land's colours mean.
  import type { Altitude } from './filters'
  import { count } from './format'
  import { LOWLAND, landRamp } from './land'

  let { altitude }: { altitude: Altitude } = $props()

  // The metres at the ends of the bar.
  const FROM = 1000
  const TO = 3500

  const percent = (metres: number): number => ((metres - FROM) / (TO - FROM)) * 100
  const at = $derived(percent(altitude))
  const colours = $derived(landRamp(altitude).map(([metres, colour]) => `${colour} ${percent(metres)}%`))
  const gradient = $derived(`linear-gradient(to right, ${LOWLAND} ${at}%, ${colours.join(', ')})`)
</script>

<div class="altitude-key">
  <span class="value">Above {count(altitude)} m</span>
  <span class="bar" style:background={gradient}></span>
</div>

<style>
  .altitude-key {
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
    /* Shows the part below the altitude, which is as dark as the key. */
    outline: 1px solid var(--control-line);
  }

  @media (max-width: 640px) {
    .altitude-key {
      left: 10px;
    }
  }
</style>
