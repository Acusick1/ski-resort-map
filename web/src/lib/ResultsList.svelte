<script lang="ts">
  import { tick } from 'svelte'
  import AreaDetail from './AreaDetail.svelte'
  import { count, countryName, DIFFICULTIES, km } from './format'
  import MatchCount from './MatchCount.svelte'
  import { ROW_LIMIT, SORTS, sortAreas, sortValueLabel, type SortKey } from './results'
  import { UNNAMED, type AreaFeature, type AreaProperties } from './types'

  let {
    inView,
    matching,
    showCount,
    altitude,
    sort = $bindable(),
    hoverId,
    inline,
    open,
    onhover,
    onselect,
    onclose,
    onzoom,
  }: {
    inView: AreaFeature[]
    matching: number
    // Off when the count shows elsewhere, as in the phone sheet's header.
    showCount: boolean
    altitude: number
    sort: SortKey
    hoverId: string | null
    // Whether areas open here in the list, rather than over it as in the phone sheet.
    inline: boolean
    // The area open in the list.
    open: AreaProperties | null
    onhover: (id: string | null) => void
    onselect: (id: string) => void
    onclose: () => void
    onzoom: () => void
  } = $props()

  let scroller: HTMLElement
  let detail = $state<AreaDetail>()

  const sorted = $derived(sortAreas(inView, sort, altitude))
  const rows = $derived(sorted.slice(0, ROW_LIMIT))
  const openId = $derived(open?.id ?? null)
  const listed = $derived(rows.some((f) => f.properties.id === openId))

  const rowOf = (id: string): HTMLElement | null =>
    scroller.querySelector<HTMLElement>(`[data-area-id="${CSS.escape(id)}"]`)

  // How far an element sits below the top of the visible list.
  const offset = (el: Element): number => el.getBoundingClientRect().top - scroller.getBoundingClientRect().top

  // An area that opens, or gains a row while open, goes to the top of the list. Otherwise the open
  // area stays where it was as rows come and go above it, and so does its row when it closes.
  let shown: { id: string; listed: boolean } | null = null
  $effect.pre(() => {
    void rows
    const last = shown
    const next = openId === null ? null : { id: openId, listed }
    shown = next
    if (!last && !next) return

    const kept = next ?? last!
    const measured = (): Element | null => {
      const row = rowOf(kept.id)
      return next && row ? row.closest('li') : row
    }
    const before = last?.id === kept.id && last.listed ? measured() : null
    const from = before && offset(before)

    void tick().then(() => {
      if (shown !== next) return
      const el = measured()
      if (el) scroller.scrollTop += offset(el) - (from ?? 0)
      // On opening, or when the focus went with a detail that moved between the list and above it.
      if (next && (last?.id !== next.id || document.activeElement === document.body)) focusOpen()
    })
  })

  const focusOpen = (): void => {
    if (openId !== null && !focusRow(openId)) detail?.focusHeading()
  }

  // For an open area picked again: back to the top of the list, with the focus.
  export function showOpen(): void {
    const item = openId === null ? null : rowOf(openId)?.closest('li')
    if (item) scroller.scrollTop += offset(item)
    focusOpen()
  }

  // Focuses the area's row, if it has one.
  export function focusRow(id: string): boolean {
    const row = rowOf(id)
    row?.focus({ preventScroll: true })
    return row !== null
  }

  const hasDifficulty = (p: AreaProperties): boolean =>
    DIFFICULTIES.some((d) => p.piste_km_by_difficulty[d.key] > 0)
</script>

<!-- MatchCount carries the heading's id, wherever it shows. -->
<section class="results" aria-labelledby="results-heading">
  <div class="head">
    {#if showCount}<MatchCount inView={inView.length} {matching} />{/if}
    <label>
      Sort
      <select bind:value={sort}>
        {#each SORTS as s (s.key)}
          <option value={s.key}>{s.label}</option>
        {/each}
      </select>
    </label>
  </div>

  {#if open && !listed}
    <AreaDetail bind:this={detail} area={open} {altitude} place="above" {onclose} {onzoom} />
  {/if}

  <div class="scroll" bind:this={scroller}>
    {#if inView.length === 0}
      <p class="note">No matching areas in this part of the map. Zoom out or loosen a filter.</p>
    {:else}
      <ol>
        {#each rows as { properties: p } (p.id)}
          <li>
            <button
              type="button"
              class={['row', { hover: hoverId === p.id, open: openId === p.id }]}
              aria-expanded={inline ? openId === p.id : undefined}
              data-area-id={p.id}
              onmouseenter={() => onhover(p.id)}
              onmouseleave={() => onhover(null)}
              onfocus={() => onhover(p.id)}
              onblur={() => onhover(null)}
              onclick={() => onselect(p.id)}
            >
              <span class="name">{p.name ?? UNNAMED}</span>
              <span class="country">{p.countries.map(countryName).join(', ')}</span>
              <span class="stats">
                <span>{km(p.piste_km)}</span>
                <span>{p.vertical_m === null ? 'Vertical unknown' : `${count(p.vertical_m)} m vertical`}</span>
                {#if sortValueLabel(p, sort, altitude)}<span class="extra">{sortValueLabel(p, sort, altitude)}</span>{/if}
              </span>
              {#if hasDifficulty(p)}
                <span class="bar" aria-hidden="true">
                  {#each DIFFICULTIES as d (d.key)}
                    <i style:flex-grow={p.piste_km_by_difficulty[d.key]} style:background={d.colour}></i>
                  {/each}
                </span>
              {/if}
            </button>
            {#if open && openId === p.id}
              <AreaDetail area={open} {altitude} place="row" {onclose} {onzoom} />
            {/if}
          </li>
        {/each}
      </ol>
      {#if sorted.length > rows.length}
        <p class="note">Showing the top {ROW_LIMIT} of {count(sorted.length)}. Zoom in to see the rest.</p>
      {/if}
    {/if}
  </div>
</section>

<style>
  .results {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    border-bottom: 1px solid #e6e9ed;
  }

  label {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 4px;
    color: #5b6675;
    font-size: 0.85rem;
    white-space: nowrap;
  }

  select {
    min-height: 32px;
    border: 1px solid #c5cdd8;
    border-radius: 6px;
    font: inherit;
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    /* The script keeps the open area in place. */
    overflow-anchor: none;
  }

  ol {
    margin: 0;
    padding: 4px 8px 12px;
    list-style: none;
  }

  .row {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 2px 8px;
    width: 100%;
    padding: 10px 8px;
    border: 0;
    border-radius: 8px;
    background: none;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:hover,
  .row.hover {
    background: #eef3fc;
  }

  /* Stays in reach while its detail scrolls. */
  .row.open {
    position: sticky;
    top: 0;
    z-index: 1;
    border-radius: 0;
    background: #dfe9fb;
  }

  .name {
    font-weight: 600;
  }

  .country {
    color: #5b6675;
    font-size: 0.8rem;
    text-align: right;
  }

  .stats {
    display: flex;
    grid-column: 1 / -1;
    gap: 12px;
    color: #33404d;
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
  }

  .extra {
    color: #1d5fd1;
    font-weight: 600;
  }

  .bar {
    display: flex;
    grid-column: 1 / -1;
    height: 4px;
    margin-top: 4px;
    overflow: hidden;
    border-radius: 2px;
  }

  .bar i {
    flex-basis: 0;
  }

  .note {
    margin: 0;
    padding: 12px 16px;
    color: #5b6675;
    font-size: 0.85rem;
  }
</style>
