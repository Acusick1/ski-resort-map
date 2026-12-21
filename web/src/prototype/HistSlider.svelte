<script lang="ts">
  // PROTOTYPE — range slider over "nice" stops with a histogram behind it.
  import { fmt, histogram } from './protoData'

  let {
    stops,
    values,
    lo = $bindable(),
    hi = $bindable(null),
    unit,
    maxActual,
    label,
    maxLo,
  }: {
    stops: number[]
    values: (number | null)[]
    lo: number
    hi?: number | null
    unit: string
    maxActual: number
    label: string
    maxLo?: number
  } = $props()

  const bins = $derived(histogram(values, stops))
  const peak = $derived(Math.max(1, ...bins))
  const last = $derived(stops.length - 1)
  const top = $derived(hi === null ? last : hi)
  const shown = (i: number): string => (i === last && hi !== null ? fmt(maxActual) : fmt(stops[i]))
  const text = $derived(
    hi === null
      ? `at least ${fmt(stops[lo])}${unit}`
      : `${shown(lo)}–${shown(top)}${unit}`,
  )
</script>

<div class="hs">
  <div class="head"><span>{label}</span><strong>{text}</strong></div>
  <div class="bars" aria-hidden="true">
    {#each bins as n, i (i)}
      <div class={['bar', { on: i >= lo && i < top }]} style:height="{Math.max(4, (Math.sqrt(n) / Math.sqrt(peak)) * 100)}%" title="{n} areas"></div>
    {/each}
  </div>
  <div class="track">
    <input type="range" min="0" max={hi === null ? (maxLo ?? last) : last} step="1" bind:value={lo} aria-label="Minimum {label}"
      oninput={() => { if (hi !== null && lo >= hi) lo = hi - 1 }} />
    {#if hi !== null}
      <input type="range" min="0" max={last} step="1" bind:value={hi} aria-label="Maximum {label}"
        oninput={() => { if (hi !== null && hi <= lo) hi = lo + 1 }} />
    {/if}
  </div>
</div>

<style>
  .hs { margin: 6px 0 14px; }
  .head { display: flex; justify-content: space-between; font-size: 0.85rem; margin-bottom: 4px; }
  .head strong { font-variant-numeric: tabular-nums; }
  .bars { display: flex; align-items: flex-end; gap: 2px; height: 32px; padding: 0 8px; }
  .bar { flex: 1; background: #d5dae0; border-radius: 2px 2px 0 0; }
  .bar.on { background: #1d5fd1; }
  .track { position: relative; height: 20px; }
  .track input { position: absolute; inset: 0; width: 100%; margin: 0; pointer-events: none; background: none; appearance: none; }
  .track input::-webkit-slider-runnable-track { height: 4px; background: #c8ced5; border-radius: 2px; }
  .track input:nth-child(2)::-webkit-slider-runnable-track { background: transparent; }
  .track input::-webkit-slider-thumb { pointer-events: auto; appearance: none; width: 18px; height: 18px; margin-top: -7px; border-radius: 50%; background: #fff; border: 2px solid #1d5fd1; cursor: pointer; }
  .track input::-moz-range-thumb { pointer-events: auto; width: 16px; height: 16px; border-radius: 50%; background: #fff; border: 2px solid #1d5fd1; }
</style>
