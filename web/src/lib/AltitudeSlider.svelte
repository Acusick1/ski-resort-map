<script lang="ts">
  // Sets the altitude the land is coloured from, on a bar that shows what the colours mean.
  import { ALTITUDES, type Altitude } from './filters'
  import { count } from './format'
  import { LOWLAND, landRamp } from './land'

  let { altitude = $bindable() }: { altitude: Altitude } = $props()

  // The metres at the ends of the bar.
  const FROM = 1000
  const TO = 3500
  const STEP = 500
  const lowest = ALTITUDES[0]
  const highest = ALTITUDES.at(-1)!

  const percent = (metres: number): number => ((metres - FROM) / (TO - FROM)) * 100
  const at = $derived(percent(altitude))
  const colours = $derived(landRamp(altitude).map(([metres, colour]) => `${colour} ${percent(metres)}%`))
  const gradient = $derived(`linear-gradient(to right, ${LOWLAND} ${at}%, ${colours.join(', ')})`)

  const set = (metres: number): void => {
    altitude = ALTITUDES.find((a) => a === metres) ?? altitude
  }
</script>

<label class="altitude-slider">
  <span class="value">Above {count(altitude)} m</span>
  <span class="bar" style:background={gradient}>
    <input
      type="range"
      min={lowest}
      max={highest}
      step={STEP}
      value={altitude}
      aria-label="Altitude"
      aria-valuetext="{count(altitude)} m"
      style:--from="{percent(lowest)}%"
      style:--width="{percent(highest) - percent(lowest)}%"
      oninput={(e) => set(+e.currentTarget.value)}
    />
  </span>
</label>

<style>
  .altitude-slider {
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

  .bar {
    position: relative;
    width: 110px;
    height: 8px;
    border-radius: 4px;
    /* Shows the part below the altitude, which is as dark as the control. */
    outline: 1px solid var(--control-line);
  }

  input {
    --thumb: 18px;
    position: absolute;
    top: 50%;
    /* The thumb's middle, not its edge, lies on the altitude. */
    left: calc(var(--from) - var(--thumb) / 2);
    width: calc(var(--width) + var(--thumb));
    /* Taller than the box, for thumbs. */
    height: 40px;
    margin: 0;
    background: none;
    cursor: pointer;
    appearance: none;
    transform: translateY(-50%);
    /* Dragging it is not scrolling. */
    touch-action: none;
  }

  input::-webkit-slider-thumb {
    box-sizing: border-box;
    width: var(--thumb);
    height: var(--thumb);
    border: 2px solid var(--accent);
    border-radius: 50%;
    background: #fff;
    appearance: none;
  }

  input::-moz-range-thumb {
    box-sizing: border-box;
    width: var(--thumb);
    height: var(--thumb);
    border: 2px solid var(--accent);
    border-radius: 50%;
    background: #fff;
  }

  input:focus-visible {
    outline: none;
  }

  input:focus-visible::-webkit-slider-thumb {
    box-shadow: 0 0 0 3px var(--accent-text);
  }

  input:focus-visible::-moz-range-thumb {
    box-shadow: 0 0 0 3px var(--accent-text);
  }

  @media (max-width: 640px) {
    .altitude-slider {
      left: 10px;
    }
  }
</style>
