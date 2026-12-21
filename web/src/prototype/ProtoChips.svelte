<script lang="ts">
  // PROTOTYPE — removable chips for every filter that differs from the default.
  import { emptyProtoFilters, fmt, STOPS, type ProtoFilters } from './protoData'

  let { filters = $bindable() }: { filters: ProtoFilters } = $props()
  const d = emptyProtoFilters()
  const end = (stops: number[], i: number): string => (i === stops.length - 1 ? '+' : `–${fmt(stops[i])}`)

  type Chip = { text: string; clear: () => void }
  const chips = $derived(
    ([
      filters.high > 0 && { text: `≥ ${STOPS.high[filters.high]} km above ${fmt(filters.altitude)} m`, clear: () => (filters.high = 0) },
      (filters.piste[0] !== d.piste[0] || filters.piste[1] !== d.piste[1]) && {
        text: `Pistes ${fmt(STOPS.piste[filters.piste[0]])}${end(STOPS.piste, filters.piste[1])} km`,
        clear: () => (filters.piste = [...d.piste]),
      },
      (filters.vertical[0] !== d.vertical[0] || filters.vertical[1] !== d.vertical[1]) && {
        text: `Vertical ${fmt(STOPS.vertical[filters.vertical[0]])}${end(STOPS.vertical, filters.vertical[1])} m`,
        clear: () => (filters.vertical = [...d.vertical]),
      },
      filters.snow > 0 && { text: `Snow ≥ ${STOPS.snow[filters.snow]}/5`, clear: () => (filters.snow = 0) },
      filters.glacier && { text: 'Glacier', clear: () => (filters.glacier = false) },
      ...filters.levels.map((l) => ({ text: l[0].toUpperCase() + l.slice(1), clear: () => (filters.levels = filters.levels.filter((x) => x !== l)) })),
    ] as (Chip | false)[]).filter((c): c is Chip => !!c),
  )
</script>

{#if chips.length}
  <div class="chips">
    {#each chips as c (c.text)}
      <button type="button" class="chip" onclick={c.clear} aria-label="Remove {c.text}">{c.text} <span>×</span></button>
    {/each}
    {#if chips.length > 1}
      <button type="button" class="clear" onclick={() => (filters = emptyProtoFilters())}>Clear all</button>
    {/if}
  </div>
{/if}

<style>
  .chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 16px; }
  .chip { font: inherit; font-size: 0.78rem; padding: 4px 10px; border-radius: 999px; border: 0; background: #e3ecfb; color: #17468f; cursor: pointer; }
  .chip span { margin-left: 4px; font-weight: 700; }
  .clear { font: inherit; font-size: 0.78rem; border: 0; background: none; color: #5b6673; text-decoration: underline; cursor: pointer; }
</style>
