<script lang="ts">
  // PROTOTYPE — area detail shown inside the panel, with an altitude profile.
  import { countryName } from '../lib/format'
  import { BAND_M, fmt, kmAbove, type ProtoArea } from './protoData'

  let { area, altitude, onback }: { area: ProtoArea; altitude: number; onback: () => void } = $props()

  const d = $derived(area.piste_km_by_difficulty)
  const sum = $derived(d.green + d.blue + d.red + d.black || 1)
  const bands = $derived([...area.bands].reverse())
  const peak = $derived(Math.max(0.1, ...area.bands.map((b) => b.km)))
  const stats = $derived([
    ['Pistes', `${fmt(area.piste_km)} km`],
    [`Above ${fmt(altitude)} m`, `${fmt(kmAbove(area, altitude))} km`],
    ['Vertical', area.vertical_m === null ? '–' : `${fmt(area.vertical_m)} m`],
    ['Lifts', String(area.lift_count)],
    ['Freeride', `${fmt(area.freeride_km)} km`],
    ['Snow', area.snow ? `${area.snow.value} / 5` : '–'],
  ])
</script>

<div class="card">
  <div class="top"><button type="button" class="back" onclick={onback}>← Back to results</button><button type="button" class="x" aria-label="Close" onclick={onback}>×</button></div>
  <h2>{area.name ?? 'Unnamed ski area'}</h2>
  <p class="sub">{area.countries.map(countryName).join(' / ')}</p>
  <div class="badges">
    {#if area.glacier}<span class="badge">Glacier terrain</span>{/if}
    {#each area.good_for as l (l)}<span class="badge lvl">{l}</span>{/each}
  </div>
  {#if area.villages.length}
    <div class="villages">{#each area.villages as v (v)}<span>{v}</span>{/each}</div>
  {/if}

  <dl class="grid">
    {#each stats as [k, v] (k)}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}
  </dl>

  <h3>Altitude profile <small>(prototype estimate)</small></h3>
  <div class="profile">
    <span class="end">Summit {area.summit_elevation_m === null ? '–' : fmt(area.summit_elevation_m)} m</span>
    {#each bands as b (b.from)}
      <div class="band">
        <span class="alt">{fmt(b.from)}</span>
        <span class="barwrap"><span class={['bar', { high: b.from + BAND_M > altitude }]} style:width="{(b.km / peak) * 100}%"></span></span>
        <span class="km">{b.km >= 1 ? fmt(b.km) : '<1'}</span>
      </div>
    {/each}
    <span class="end">Base {area.base_elevation_m === null ? '–' : fmt(area.base_elevation_m)} m</span>
  </div>

  <h3>Difficulty</h3>
  <div class="diff"><i style:flex={d.green / sum} class="g"></i><i style:flex={d.blue / sum} class="b"></i><i style:flex={d.red / sum} class="r"></i><i style:flex={d.black / sum} class="k"></i></div>
  <p class="legend"><span class="g">●</span> {fmt(d.green)} <span class="b">●</span> {fmt(d.blue)} <span class="r">●</span> {fmt(d.red)} <span class="k">●</span> {fmt(d.black)} km</p>

  <a class="osm" href={area.openskimap_url} target="_blank" rel="noopener">View on OpenSkiMap</a>
</div>

<style>
  .card { padding: 8px 16px 20px; }
  .top { display: flex; justify-content: space-between; align-items: center; position: sticky; top: 0; background: #fff; padding: 4px 0; z-index: 1; }
  .x { width: 32px; height: 32px; border-radius: 50%; border: 0; background: #f3f5f7; font-size: 1.2rem; cursor: pointer; }
  .back { font: inherit; font-size: 0.85rem; border: 0; background: none; color: #1d5fd1; cursor: pointer; padding: 4px 0; }
  h2 { margin: 6px 0 0; font-size: 1.25rem; }
  .sub { margin: 2px 0 8px; color: #5b6673; font-size: 0.85rem; }
  .badges, .villages { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
  .badge { font-size: 0.72rem; padding: 2px 8px; border-radius: 999px; background: #e0f2f7; color: #0d5466; text-transform: capitalize; }
  .badge.lvl { background: #eef0f3; color: #33404d; }
  .villages span { font-size: 0.78rem; padding: 3px 8px; border-radius: 6px; background: #f3f5f7; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 12px 0; }
  .grid div { background: #f6f8fa; border-radius: 8px; padding: 8px; }
  dt { font-size: 0.7rem; color: #5b6673; }
  dd { margin: 2px 0 0; font-weight: 700; font-variant-numeric: tabular-nums; }
  h3 { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: #5b6673; margin: 14px 0 6px; }
  h3 small { text-transform: none; letter-spacing: 0; color: #8a6d00; }
  .profile { display: flex; flex-direction: column; gap: 1px; font-size: 0.72rem; font-variant-numeric: tabular-nums; }
  .band { display: grid; grid-template-columns: 40px 1fr 28px; align-items: center; gap: 6px; }
  .alt { color: #5b6673; text-align: right; }
  .barwrap { height: 9px; }
  .bar { display: block; height: 100%; background: #c8ced5; border-radius: 0 2px 2px 0; }
  .bar.high { background: #1d5fd1; }
  .km { color: #5b6673; }
  .end { color: #33404d; font-weight: 600; padding-left: 46px; }
  .diff { display: flex; height: 8px; border-radius: 4px; overflow: hidden; }
  i.g, .legend .g { background: #3a9d4c; color: #3a9d4c; } i.b, .legend .b { background: #2f6fd6; color: #2f6fd6; }
  i.r, .legend .r { background: #d43d2f; color: #d43d2f; } i.k, .legend .k { background: #1b2430; color: #1b2430; }
  .legend span { background: none !important; }
  .legend { font-size: 0.78rem; margin: 6px 0 12px; }
  .osm { display: block; text-align: center; padding: 10px; border-radius: 8px; background: #1d5fd1; color: #fff; text-decoration: none; font-size: 0.9rem; }
</style>
