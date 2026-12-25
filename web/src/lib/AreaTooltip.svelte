<script lang="ts">
  // An area at a glance, beside the mouse.
  import DifficultyBar from './DifficultyBar.svelte'
  import { countryNames, km, verticalLabel } from './format'
  import type { Fact } from './prototype/useCases'
  import type { ScreenRect } from './results'
  import { placeTooltip, type Point } from './tooltip'
  import { UNNAMED, type AreaProperties } from './types'

  let { fact, area, at, visible }: { fact: Fact; area: AreaProperties; at: Point; visible: ScreenRect } = $props()

  let width = $state(0)
  let height = $state(0)
  const place = $derived(placeTooltip(at, { width, height }, visible))
</script>

<div
  class="tooltip"
  role="tooltip"
  bind:offsetWidth={width}
  bind:offsetHeight={height}
  style:visibility={place ? null : 'hidden'}
  style:left="{place?.left ?? 0}px"
  style:top="{place?.top ?? 0}px"
>
  <span class="name">{area.name ?? UNNAMED}</span>
  <span class="countries">{countryNames(area.countries)}</span>
  <b>{fact.text}</b>
  <span class="stats">
    <span>{km(area.piste_km)}</span>
    <span>{verticalLabel(area.vertical_m)}</span>
  </span>
  <DifficultyBar {area} />
</div>

<style>
  .tooltip {
    position: absolute;
    /* Over the map's own controls, which it lets clicks through to. */
    z-index: 3;
    display: flex;
    box-sizing: border-box;
    flex-direction: column;
    gap: 1px;
    width: max-content;
    max-width: 180px;
    padding: 6px 8px;
    border-radius: 6px;
    background: var(--surface);
    box-shadow: 0 1px 8px rgb(0 0 0 / 0.3);
    font-size: 0.7rem;
    line-height: 1.3;
    pointer-events: none;
  }

  .name {
    font-size: 0.8rem;
    font-weight: 600;
  }

  .countries {
    color: var(--text-secondary);
  }

  .stats {
    display: flex;
    gap: 8px;
    color: var(--text-soft);
    font-variant-numeric: tabular-nums;
  }
</style>
