<script lang="ts">
  // PROTOTYPE — applied-filter overview: one removable chip per active filter, plus Clear all.
  import { emptyProtoFilters, fmt, type Bound, type ProtoFilters } from './protoData'

  let { filters = $bindable() }: { filters: ProtoFilters } = $props()

  type Chip = { text: string; clear: () => void }
  const range = (name: string, [lo, hi]: [Bound, Bound], unit: string): string =>
    lo !== null && hi !== null ? `${name} ${fmt(lo)}–${fmt(hi)} ${unit}` : lo !== null ? `${name} ≥ ${fmt(lo)} ${unit}` : `${name} ≤ ${fmt(hi!)} ${unit}`

  const chips = $derived(
    ([
      filters.high !== null && { text: `≥ ${fmt(filters.high)} km above ${fmt(filters.altitude)} m`, clear: () => { filters.high = null } },
      (filters.piste[0] !== null || filters.piste[1] !== null) && { text: range('Pistes', filters.piste, 'km'), clear: () => { filters.piste = [null, null] } },
      (filters.vertical[0] !== null || filters.vertical[1] !== null) && { text: range('Vertical', filters.vertical, 'm'), clear: () => { filters.vertical = [null, null] } },
      filters.snow !== null && { text: `Snow ≥ ${filters.snow}/5`, clear: () => { filters.snow = null } },
      filters.glacier && { text: 'Glacier', clear: () => { filters.glacier = false } },
      ...filters.levels.map((l) => ({ text: l[0].toUpperCase() + l.slice(1), clear: () => { filters.levels = filters.levels.filter((x) => x !== l) } })),
    ] as (Chip | false)[]).filter((c): c is Chip => !!c),
  )
</script>

{#if chips.length}
  <div class="chips">
    {#each chips as c (c.text)}
      <button type="button" class="chip" onclick={c.clear} aria-label="Remove filter {c.text}">{c.text} <span>×</span></button>
    {/each}
    <button type="button" class="clear" onclick={() => (filters = emptyProtoFilters())}>Clear all</button>
  </div>
{/if}

<style>
  .chips { display: flex; gap: 6px; padding: 6px 16px 2px; overflow-x: auto; scrollbar-width: none; mask-image: linear-gradient(90deg, #000 88%, transparent); }
  .chip { flex: none; font: inherit; font-size: 0.78rem; padding: 4px 10px; border-radius: 999px; border: 0; background: #e3ecfb; color: #17468f; cursor: pointer; white-space: nowrap; }
  .chip span { margin-left: 4px; font-weight: 700; }
  .clear { flex: none; font: inherit; font-size: 0.78rem; border: 0; background: none; color: #5b6673; text-decoration: underline; cursor: pointer; white-space: nowrap; padding-right: 24px; }
</style>
