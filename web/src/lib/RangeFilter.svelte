<script lang="ts">
  // A histogram over non-linear stops, one or two handles, and Min/Max boxes that take any value.
  import type { Range } from './filters'
  import { num, withUnit } from './format'
  import {
    binSelected,
    boundAt,
    boundFromBox,
    dataExtent,
    handlePositions,
    histogram,
    rangeLabel,
  } from './stops'

  let {
    label,
    unit,
    stops,
    values,
    min = $bindable(),
    max = $bindable(null),
    single = false,
    unset,
    showHead = true,
  }: {
    label: string
    unit: string
    stops: number[]
    values: (number | null)[]
    min: number | null
    max?: number | null
    // A minimum only.
    single?: boolean
    // What an unset minimum reads as, in the box and to screen readers.
    unset?: string
    // Off when the filter's row already says it.
    showHead?: boolean
  } = $props()

  const last = $derived(stops.length - 1)
  const bins = $derived(histogram(values, stops))
  const peak = $derived(Math.max(1, ...bins))
  const range = $derived<Range>({ min, max: max ?? null })
  const positions = $derived(handlePositions(range, stops))
  const lo = $derived(positions[0])
  const hi = $derived(single ? last : positions[1])
  const summary = $derived(rangeLabel(range, values, unit))
  const extent = $derived(dataExtent(values))

  const setMin = (i: number): void => {
    min = boundAt('min', Math.min(i, single ? last - 1 : hi - 1), stops)
  }
  const setMax = (i: number): void => {
    max = boundAt('max', Math.max(i, lo + 1), stops)
  }
</script>

<div class="range-filter" role="group" aria-label={label}>
  {#if showHead}
    <div class="head">
      <span>{label}</span>
      <strong class="selection">{summary}</strong>
    </div>
  {/if}
  <div class="bars" aria-hidden="true">
    {#each bins as n, i (i)}
      <div
        class={['bar', { on: binSelected(i, range, stops) }]}
        style:height="{Math.max(6, (Math.sqrt(n) / Math.sqrt(peak)) * 100)}%"
      ></div>
    {/each}
  </div>
  <div class="track">
    <input
      type="range"
      min="0"
      max={last}
      step="1"
      value={lo}
      aria-label="Minimum {label}"
      aria-valuetext={min === null ? (unset ?? 'No minimum') : withUnit(num(min), unit)}
      oninput={(e) => setMin(+e.currentTarget.value)}
    />
    {#if !single}
      <input
        type="range"
        min="0"
        max={last}
        step="1"
        value={hi}
        aria-label="Maximum {label}"
        aria-valuetext={range.max === null ? 'No maximum' : withUnit(num(range.max), unit)}
        oninput={(e) => setMax(+e.currentTarget.value)}
      />
    {/if}
  </div>
  <div class="boxes">
    <label>
      {single ? 'At least' : 'Min'}
      <input
        type="number"
        inputmode="decimal"
        value={min ?? ''}
        aria-label={showHead ? undefined : `${single ? 'At least' : 'Min'}, ${label}`}
        placeholder={unset ?? String(extent.min)}
        onchange={(e) => {
          min = boundFromBox(e.currentTarget.value)
          // `min` may already have been null, and an unchanged value doesn't re-render the box.
          if (min === null) e.currentTarget.value = ''
        }}
      />
      {#if unit}<span>{unit}</span>{/if}
    </label>
    {#if !single}
      <label>
        Max
        <input
          type="number"
          inputmode="decimal"
          value={max ?? ''}
          placeholder={String(extent.max)}
          onchange={(e) => (max = boundFromBox(e.currentTarget.value))}
        />
        {#if unit}<span>{unit}</span>{/if}
      </label>
    {/if}
  </div>
</div>

<style>
  .range-filter {
    margin: 6px 0 14px;
  }

  .head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
    font-size: 0.9rem;
  }

  .head strong {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .bars {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: 32px;
    padding: 0 9px;
  }

  .bar {
    flex: 1;
    border-radius: 2px 2px 0 0;
    background: light-dark(#d5dae0, #3f4e69);
  }

  .bar.on {
    background: light-dark(#1d5fd1, #3b78e7);
  }

  .track {
    position: relative;
    height: 24px;
  }

  .track input {
    position: absolute;
    inset: 0;
    width: 100%;
    margin: 0;
    background: none;
    pointer-events: none;
    appearance: none;
  }

  .track input::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: light-dark(#c8ced5, #4a5a77);
  }

  .track input + input::-webkit-slider-runnable-track {
    background: transparent;
  }

  .track input::-moz-range-track {
    height: 4px;
    border-radius: 2px;
    background: light-dark(#c8ced5, #4a5a77);
  }

  .track input + input::-moz-range-track {
    background: transparent;
  }

  .track input::-webkit-slider-thumb {
    width: 20px;
    height: 20px;
    margin-top: -8px;
    border: 2px solid #1d5fd1;
    border-radius: 50%;
    background: #fff;
    cursor: pointer;
    pointer-events: auto;
    appearance: none;
  }

  .track input::-moz-range-thumb {
    width: 16px;
    height: 16px;
    border: 2px solid #1d5fd1;
    border-radius: 50%;
    background: #fff;
    cursor: pointer;
    pointer-events: auto;
  }

  .track input:focus-visible {
    outline: none;
  }

  .track input:focus-visible::-webkit-slider-thumb {
    box-shadow: 0 0 0 3px rgb(29 95 209 / 0.4);
  }

  .boxes {
    display: flex;
    gap: 10px;
    margin-top: 4px;
  }

  .boxes label {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    color: light-dark(#5b6675, #a3afc2);
    font-size: 0.8rem;
    white-space: nowrap;
  }

  .boxes input {
    width: 100%;
    min-width: 0;
    min-height: 32px;
    padding: 4px 6px;
    border: 1px solid light-dark(#c8ced5, #4a5a77);
    border-radius: 6px;
    color: light-dark(#1b2430, #eef2f7);
    font: inherit;
    font-size: 0.9rem;
  }
</style>
