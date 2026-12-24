<script lang="ts">
  // What the colours of the land mean.
  import type { Altitude } from './filters'
  import { count } from './format'
  import { landRamp } from './land'

  let { altitude }: { altitude: Altitude } = $props()

  const ramp = $derived(landRamp(altitude))
  const gradient = $derived(`linear-gradient(to right, ${ramp.map(([, colour]) => colour).join(', ')})`)
</script>

<figure class="key" aria-label="Land colours by altitude">
  <span class="below"><i></i>Below {count(altitude)} m</span>
  <span class="above">
    <i style:background={gradient}></i>
    <span>{count(altitude)} m</span>
    <span>{count(ramp.at(-1)![0])} m</span>
  </span>
</figure>

<style>
  .key {
    position: absolute;
    top: 10px;
    left: calc(var(--panel-right) + 10px);
    display: flex;
    gap: 12px;
    margin: 0;
    padding: 6px 10px;
    border-radius: 8px;
    background: rgb(255 255 255 / 0.88);
    color: #33404d;
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
    /* The map is draggable through it. */
    pointer-events: none;
  }

  i {
    display: block;
    height: 8px;
    border-radius: 2px;
  }

  .below,
  .above {
    display: grid;
    gap: 3px;
  }

  .below i {
    background: #d5d9dc;
  }

  .above {
    grid-template-columns: auto auto;
    justify-content: space-between;
    width: 130px;
  }

  .above i {
    grid-column: 1 / -1;
  }

  @media (max-width: 640px) {
    .key {
      left: 10px;
    }
  }
</style>
