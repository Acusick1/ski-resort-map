<script lang="ts">
  import { onMount } from 'svelte'
  import AreaCard from './lib/AreaCard.svelte'
  import MapView from './lib/MapView.svelte'
  import { DATA_URL } from './lib/data'
  import type { AreaCollection } from './lib/types'

  let areas = $state<AreaCollection | null>(null)
  let error = $state<string | null>(null)
  let selectedId = $state<string | null>(null)

  const selected = $derived(
    areas?.features.find((f) => f.properties.id === selectedId)?.properties ?? null,
  )

  onMount(async () => {
    try {
      const response = await fetch(DATA_URL)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      areas = (await response.json()) as AreaCollection
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    }
  })
</script>

<main>
  <MapView {areas} {selectedId} onselect={(id) => (selectedId = id)} />

  {#if selected}
    <AreaCard area={selected} onclose={() => (selectedId = null)} />
  {/if}

  {#if error}
    <div class="status error" role="alert">Could not load ski area data ({error}).</div>
  {:else if !areas}
    <div class="status" role="status">Loading ski areas…</div>
  {/if}

  <a class="download" href={DATA_URL} download="linked-areas.geojson">
    Download data (GeoJSON, ODbL)
  </a>
</main>

<style>
  main {
    position: relative;
    height: 100%;
    overflow: hidden;
  }

  .status {
    position: absolute;
    top: 16px;
    left: 50%;
    z-index: 3;
    transform: translateX(-50%);
    padding: 8px 16px;
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 2px 10px rgb(0 0 0 / 0.25);
  }

  .status.error {
    background: #fde8e6;
    color: #8a1c10;
  }

  .download {
    position: absolute;
    right: 10px;
    bottom: 34px;
    z-index: 1;
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 12px;
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 1px 6px rgb(0 0 0 / 0.25);
    color: #1d5fd1;
    font-size: 0.85rem;
    text-decoration: none;
  }
</style>
