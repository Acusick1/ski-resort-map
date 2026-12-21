<script lang="ts">
  // PROTOTYPE — histogram-backed slider over non-linear "nice" stops, with editable min/max boxes.
  // null bounds mean "no limit"; the boxes still show the real data extent so users never see "Any".
  import { fmt, histogram, type Bound } from './protoData'

  let {
    stops,
    values,
    min = $bindable(),
    max = $bindable(),
    single = false,
    unit,
    label,
    lastMinStop,
  }: {
    stops: number[]
    values: (number | null)[]
    min: Bound
    max?: Bound
    single?: boolean
    unit: string
    label: string
    lastMinStop?: number
  } = $props()

  const last = $derived(stops.length - 1)
  const dataMin = $derived(Math.min(...values.map((v) => v ?? Infinity)))
  const dataMax = $derived(Math.max(...values.map((v) => v ?? 0)))
  const bins = $derived(histogram(values, stops))
  const peak = $derived(Math.max(1, ...bins))

  // Position on the track: index of the stop the value sits at (non-linear scale).
  const loPos = $derived(min === null ? 0 : Math.max(0, stops.findLastIndex((s) => s <= min!)))
  const hiPos = $derived(single || max === null || max === undefined ? last : Math.max(1, stops.findIndex((s) => s >= max!)))
  const onBin = (i: number): boolean => i >= loPos && i < hiPos

  const setLo = (i: number): void => { min = i === 0 ? null : stops[i] }
  const setHi = (i: number): void => { max = i === last ? null : stops[i] }
  const fromBox = (raw: string, which: 'min' | 'max'): void => {
    const n = raw.trim() === '' ? null : Number(raw)
    if (n !== null && Number.isNaN(n)) return
    if (which === 'min') min = n === null || n <= dataMin ? null : n
    else max = n === null || n >= dataMax ? null : n
  }
  const summary = $derived(
    single
      ? min === null ? `any (${fmt(dataMin)}–${fmt(dataMax)}${unit})` : `at least ${fmt(min)}${unit}`
      : `${fmt(min ?? dataMin)}–${fmt(max ?? dataMax)}${unit}`,
  )
</script>

<div class="hs">
  <div class="head"><span>{label}</span><strong>{summary}</strong></div>
  <div class="bars" aria-hidden="true">
    {#each bins as n, i (i)}
      <div class={['bar', { on: onBin(i) }]} style:height="{Math.max(4, (Math.sqrt(n) / Math.sqrt(peak)) * 100)}%" title="{n} areas"></div>
    {/each}
  </div>
  <div class="track">
    <input type="range" min="0" max={single ? (lastMinStop ?? last) : last} step="1" value={loPos} aria-label="Minimum {label}"
      oninput={(e) => { const i = +e.currentTarget.value; setLo(single ? i : Math.min(i, hiPos - 1)) }} />
    {#if !single}
      <input type="range" min="0" max={last} step="1" value={hiPos} aria-label="Maximum {label}"
        oninput={(e) => setHi(Math.max(+e.currentTarget.value, loPos + 1))} />
    {/if}
  </div>
  <div class="boxes">
    <label>{single ? 'At least' : 'Min'}
      <input type="number" inputmode="numeric" value={min ?? ''} placeholder={fmt(dataMin)} onchange={(e) => fromBox(e.currentTarget.value, 'min')} />
      <span>{unit.trim()}</span></label>
    {#if !single}
      <label>Max
        <input type="number" inputmode="numeric" value={max ?? ''} placeholder={`${fmt(dataMax)}`} onchange={(e) => fromBox(e.currentTarget.value, 'max')} />
        <span>{unit.trim()}</span></label>
    {/if}
  </div>
</div>

<style>
  .hs { margin: 6px 0 14px; }
  .head { display: flex; justify-content: space-between; font-size: 0.85rem; margin-bottom: 4px; gap: 8px; }
  .head strong { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bars { display: flex; align-items: flex-end; gap: 2px; height: 32px; padding: 0 8px; }
  .bar { flex: 1; background: #d5dae0; border-radius: 2px 2px 0 0; }
  .bar.on { background: #1d5fd1; }
  .track { position: relative; height: 20px; }
  .track input { position: absolute; inset: 0; width: 100%; margin: 0; pointer-events: none; background: none; appearance: none; }
  .track input::-webkit-slider-runnable-track { height: 4px; background: #c8ced5; border-radius: 2px; }
  .track input:nth-child(2)::-webkit-slider-runnable-track { background: transparent; }
  .track input::-webkit-slider-thumb { pointer-events: auto; appearance: none; width: 18px; height: 18px; margin-top: -7px; border-radius: 50%; background: #fff; border: 2px solid #1d5fd1; cursor: pointer; }
  .track input::-moz-range-thumb { pointer-events: auto; width: 16px; height: 16px; border-radius: 50%; background: #fff; border: 2px solid #1d5fd1; }
  .boxes { display: flex; gap: 10px; margin-top: 4px; }
  .boxes label { flex: 1; display: flex; align-items: center; gap: 6px; font-size: 0.75rem; color: #5b6673; }
  .boxes input { width: 100%; min-width: 0; font: inherit; font-size: 0.85rem; color: #1b2430; padding: 5px 6px; border: 1px solid #c8ced5; border-radius: 6px; }
</style>
