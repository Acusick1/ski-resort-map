<script lang="ts">
  // An area at a glance, beside its hovered pin.
  import DifficultyBar from './DifficultyBar.svelte'
  import { countryNames, km, verticalLabel } from './format'
  import type { ScreenRect } from './results'
  import { placeTooltip, type Point } from './tooltip'
  import { UNNAMED, type AreaProperties } from './types'

  let { area, pin, visible }: { area: AreaProperties; pin: Point & { radius: number }; visible: ScreenRect } = $props()

  let width = $state(0)
  let height = $state(0)
  const place = $derived(placeTooltip(pin, { width, height }, visible))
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
    gap: 2px;
    width: 240px;
    padding: 10px 12px;
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 2px 12px rgb(0 0 0 / 0.3);
    font-size: 0.85rem;
    pointer-events: none;
  }

  .name {
    font-size: 1rem;
    font-weight: 600;
  }

  .countries {
    color: #5b6675;
  }

  .stats {
    display: flex;
    gap: 12px;
    color: #33404d;
    font-variant-numeric: tabular-nums;
  }
</style>
