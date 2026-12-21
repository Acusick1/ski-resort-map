<script lang="ts">
  // PROTOTYPE — ranked list of matching areas in the current map view.
  import { countryName } from '../lib/format'
  import { fmt, kmAbove, SORTS, type ProtoArea, type SortKey } from './protoData'

  let {
    areas,
    total,
    altitude,
    sort = $bindable(),
    hoverId,
    onhover,
    onselect,
  }: {
    areas: ProtoArea[]
    total: number
    altitude: number
    sort: SortKey
    hoverId: string | null
    onhover: (id: string | null) => void
    onselect: (a: ProtoArea) => void
  } = $props()

  const value = (a: ProtoArea): number | string => {
    switch (sort) {
      case 'piste': return a.piste_km
      case 'vertical': return a.vertical_m ?? 0
      case 'high': return kmAbove(a, altitude)
      case 'snow': return a.snow?.value ?? 0
      case 'name': return a.name ?? 'zzz'
    }
  }
  const sorted = $derived(
    [...areas].sort((a, b) => {
      const va = value(a), vb = value(b)
      return typeof va === 'string' ? va.localeCompare(vb as string) : (vb as number) - (va as number)
    }),
  )
  const shown = $derived(sorted.slice(0, 100))
  const extra = (a: ProtoArea): string | null =>
    sort === 'high' ? `${fmt(kmAbove(a, altitude))} km > ${fmt(altitude)} m` : sort === 'snow' ? `Snow ${a.snow?.value ?? '–'}/5` : null
</script>

<div class="head">
  <span><strong>{areas.length}</strong> in view · {total} match</span>
  <label>Sort <select bind:value={sort}>{#each SORTS as s (s.key)}<option value={s.key}>{s.label}</option>{/each}</select></label>
</div>

{#if areas.length === 0}
  <p class="empty">No matching areas in this part of the map. Zoom out or loosen a filter.</p>
{/if}

<ol class="list">
  {#each shown as a (a.id)}
    {@const d = a.piste_km_by_difficulty}
    {@const sum = d.green + d.blue + d.red + d.black || 1}
    <li>
      <button type="button" class={['row', { hover: hoverId === a.id }]}
        onmouseenter={() => onhover(a.id)} onmouseleave={() => onhover(null)} onclick={() => onselect(a)}>
        <span class="name">{a.name ?? 'Unnamed ski area'}</span>
        <span class="country">{a.countries.map(countryName).join(' / ')}</span>
        <span class="stats">
          <span>{fmt(a.piste_km)} km</span>
          <span>{a.vertical_m === null ? '–' : `${fmt(a.vertical_m)} m vert`}</span>
          {#if extra(a)}<span class="em">{extra(a)}</span>{/if}
        </span>
        <span class="diff" aria-hidden="true">
          <i style:flex={d.green / sum} class="g"></i><i style:flex={d.blue / sum} class="b"></i><i style:flex={d.red / sum} class="r"></i><i style:flex={d.black / sum} class="k"></i>
        </span>
      </button>
    </li>
  {/each}
</ol>
{#if sorted.length > shown.length}<p class="empty">Showing top 100 of {sorted.length}. Zoom in to narrow.</p>{/if}

<style>
  .head { display: flex; justify-content: space-between; align-items: center; padding: 8px 16px; font-size: 0.82rem; color: #5b6673; }
  select { font: inherit; padding: 2px 4px; border-radius: 6px; border: 1px solid #c8ced5; }
  .list { list-style: none; margin: 0; padding: 0 8px 12px; }
  .row { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; width: 100%; text-align: left; font: inherit; padding: 10px 8px; border: 0; border-radius: 8px; background: none; cursor: pointer; }
  .row:hover, .row.hover { background: #eef3fc; }
  .name { font-weight: 600; font-size: 0.92rem; }
  .country { font-size: 0.75rem; color: #5b6673; text-align: right; }
  .stats { grid-column: 1 / -1; display: flex; gap: 10px; font-size: 0.8rem; color: #33404d; font-variant-numeric: tabular-nums; }
  .em { color: #1d5fd1; font-weight: 600; }
  .diff { grid-column: 1 / -1; display: flex; height: 4px; border-radius: 2px; overflow: hidden; margin-top: 4px; }
  .g { background: #3a9d4c; } .b { background: #2f6fd6; } .r { background: #d43d2f; } .k { background: #1b2430; }
  .empty { padding: 8px 16px; font-size: 0.82rem; color: #5b6673; }
</style>
