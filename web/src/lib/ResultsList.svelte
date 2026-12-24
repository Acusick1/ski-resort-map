<script lang="ts">
  import { tick } from 'svelte'
  import AreaDetail from './AreaDetail.svelte'
  import DifficultyBar from './DifficultyBar.svelte'
  import { count, countryNames, km, verticalLabel } from './format'
  import MatchCount from './MatchCount.svelte'
  import { ROW_LIMIT, SORTS, sortAreas, sortValueLabel, type ResultsStatus, type SortKey } from './results'
  import { UNNAMED, type AreaFeature, type AreaProperties } from './types'

  let {
    status,
    inView,
    matching,
    showCount,
    pane,
    altitude,
    sort = $bindable(),
    hoverId,
    open,
    onhover,
    onselect,
    onclose,
  }: {
    status: ResultsStatus
    inView: AreaFeature[]
    matching: number
    // Off when the count shows elsewhere, as in the phone sheet's header.
    showCount: boolean
    // What scrolls the list when something around it does, as in the phone sheet.
    pane?: HTMLElement
    altitude: number
    sort: SortKey
    hoverId: string | null
    // The area open in the list.
    open: AreaProperties | null
    onhover: (id: string | null) => void
    onselect: (id: string) => void
    onclose: () => void
  } = $props()

  let section: HTMLElement
  let head: HTMLElement
  let own = $state<HTMLElement>()
  const scroller = $derived(pane ?? own!)
  let detail = $state<AreaDetail>()

  const sorted = $derived(sortAreas(inView, sort, altitude))
  const rows = $derived(sorted.slice(0, ROW_LIMIT))
  const openId = $derived(open?.id ?? null)
  const listed = $derived(rows.some((f) => f.properties.id === openId))

  const rowOf = (id: string): HTMLElement | null =>
    section.querySelector<HTMLElement>(`[data-area-id="${CSS.escape(id)}"]`)

  // The open area's item. Without a row that is its detail, if it scrolls with the list.
  const openItem = (id: string): Element | null =>
    rowOf(id)?.closest('li') ?? (pane ? (detail?.element() ?? null) : null)

  const top = (el: Element): number => el.getBoundingClientRect().top

  // Whether any of what is above the list shows, when it scrolls with the list.
  const controlsShow = (): boolean =>
    pane !== undefined && head.getBoundingClientRect().bottom > top(pane)

  // An area that opens, or gains a row while open, goes to the top of the list. Otherwise the open
  // area stays where it was on screen as rows come and go above it, and so does its row when it
  // closes. But while the phone's controls show they stay put instead, as one may be in use.
  let shown: { id: string; listed: boolean; pane?: HTMLElement } | null = null
  // Where a scroll still to come will put the open area. The rows can change again before it does.
  let pending: { from: number | null; still: boolean } | null = null
  $effect.pre(() => {
    void rows
    const last = shown
    const next = openId === null ? null : { id: openId, listed, pane }
    shown = next
    if (!last && !next) return

    const kept = next ?? last!
    const measured = (): Element | null => (next ? openItem(kept.id) : rowOf(kept.id))
    // Another layout scrolls something else, from its start.
    const stays = last?.id === kept.id && (next === null || last.pane === pane)
    const before = stays && (last.listed || pane) ? measured() : null
    const { from, still } =
      stays && pending
        ? pending
        : { from: before && top(before), still: stays && next !== null && controlsShow() }
    pending = { from, still }

    void tick().then(() => {
      if (shown !== next) return
      pending = null
      const el = measured()
      const listTop = top(scroller)
      const to = from === null ? listTop : next ? from : Math.max(from, listTop)
      if (el && !still) scroller.scrollTop += top(el) - to
      // On opening, or when the focus went with a detail that moved between the list and above it.
      if (next && (last?.id !== next.id || document.activeElement === document.body)) focusOpen()
    })
  })

  // Enter held in the search box repeats on the row that gets the focus, opening and closing it.
  const ignoreHeldEnter = (e: KeyboardEvent): void => {
    if (e.key === 'Enter' && e.repeat) e.preventDefault()
  }

  const focusOpen = (): void => {
    if (openId !== null && !focusRow(openId)) detail?.focusHeading()
  }

  export function scrollToOpen(): void {
    const item = openId === null ? null : openItem(openId)
    if (item) scroller.scrollTop += top(item) - top(scroller)
  }

  // For an open area picked again: back to the top of the list, with the focus.
  export function showOpen(): void {
    scrollToOpen()
    focusOpen()
  }

  // Whether the focus is in the open area's row or detail.
  export function openHasFocus(): boolean {
    const focused = document.activeElement
    if (openId === null || focused === null) return false
    return rowOf(openId) === focused || (detail?.element().contains(focused) ?? false)
  }

  // Focuses the area's row, if it has one.
  export function focusRow(id: string): boolean {
    const row = rowOf(id)
    row?.focus({ preventScroll: true })
    return row !== null
  }
</script>

<!-- MatchCount carries the heading's id, wherever it shows. -->
<section class="results" aria-labelledby="results-heading" bind:this={section}>
  <div class="head" bind:this={head}>
    {#if showCount}<MatchCount {status} inView={inView.length} {matching} />{/if}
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
    <AreaDetail bind:this={detail} area={open} {altitude} place="above" {onclose} />
  {/if}

  <div class={['scroll', { along: pane }]} bind:this={own}>
    {#if status === 'ready' && inView.length === 0}
      <p class="note">No matching areas in this part of the map. Zoom out or loosen a filter.</p>
    {:else}
      <ol>
        {#each rows as { properties: p } (p.id)}
          <li>
            <button
              type="button"
              class={['row', { hover: hoverId === p.id, open: openId === p.id }]}
              aria-expanded={openId === p.id}
              aria-keyshortcuts={openId === p.id ? 'Z' : undefined}
              data-area-id={p.id}
              onmouseenter={() => onhover(p.id)}
              onmouseleave={() => onhover(null)}
              onfocus={() => onhover(p.id)}
              onblur={() => onhover(null)}
              onkeydown={ignoreHeldEnter}
              onclick={() => onselect(p.id)}
            >
              <span class="name">{p.name ?? UNNAMED}</span>
              <span class="country">{countryNames(p.countries)}</span>
              <span class="stats">
                <span>{km(p.piste_km)}</span>
                <span>{verticalLabel(p.vertical_m)}</span>
                {#if sortValueLabel(p, sort, altitude)}<span class="extra">{sortValueLabel(p, sort, altitude)}</span>{/if}
              </span>
              <DifficultyBar area={p} />
            </button>
            {#if open && openId === p.id}
              <AreaDetail bind:this={detail} area={open} {altitude} place="row" {onclose} />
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

  .scroll.along {
    overflow: visible;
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

  .note {
    margin: 0;
    padding: 12px 16px;
    color: #5b6675;
    font-size: 0.85rem;
  }
</style>
