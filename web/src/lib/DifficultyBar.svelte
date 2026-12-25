<script lang="ts">
  // Piste km by difficulty as one thin bar. Shows nothing for an area without graded pistes.
  import { DIFFICULTIES } from './format'
  import type { AreaProperties } from './types'

  let { area }: { area: AreaProperties } = $props()

  const graded = $derived(DIFFICULTIES.some((d) => area.piste_km_by_difficulty[d.key] > 0))
</script>

{#if graded}
  <span class="bar" aria-hidden="true">
    {#each DIFFICULTIES as d (d.key)}
      <i style:flex-grow={area.piste_km_by_difficulty[d.key]} style:background={d.colour}></i>
    {/each}
  </span>
{/if}

<style>
  .bar {
    display: flex;
    /* The whole row where the parent is a grid. */
    grid-column: 1 / -1;
    height: 4px;
    margin-top: 4px;
    overflow: hidden;
    border-radius: 2px;
    /* Shows where black pistes are on a dark panel. */
    outline: 1px solid light-dark(transparent, #6d7d98);
  }

  .bar i {
    flex-basis: 0;
  }
</style>
