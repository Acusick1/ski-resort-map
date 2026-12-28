<script lang="ts">
  import { tick } from 'svelte'
  import AreaDetail from './AreaDetail.svelte'
  import DifficultyBar from './DifficultyBar.svelte'
  import { count, countryNames, km, verticalLabel } from './format'
  import MatchCount from './MatchCount.svelte'
  import { ROW_LIMIT, SORTS, sortAreas, sortValueLabel, type ResultsStatus, type SortKey } from './results'
  import { rankAreas, type Ranking } from './tabs'
  import { UNNAMED, type AreaFeature, type AreaProperties } from './types'

  let {
    status,
    inView,
    matches,
    showCount,
    outerScroller,
    altitude,
    ranking,
    sort = $bindable(),
    hoverId,
    open,
    onhover,
    onselect,
    onclose,
  }: {
    status: ResultsStatus
    inView: AreaFeature[]
    matches: AreaFeature[]
    // Off when the count shows elsewhere, as in the phone sheet's header.
    showCount: boolean
    // What scrolls the list when something around it does, as in the phone sheet.
    outerScroller?: HTMLElement
    altitude: number
    // Orders the rows and says why, in place of the sort. Null on Custom.
    ranking: Ranking | null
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
  let ownScroller = $state<HTMLElement>()
  const scroller = $derived(outerScroller ?? ownScroller!)
  let detail = $state<AreaDetail>()

  const sorted = $derived(ranking ? rankAreas(inView, ranking) : sortAreas(inView, sort, altitude))
  const rows = $derived(sorted.slice(0, ROW_LIMIT))
  const openId = $derived(open?.id ?? null)
  const listed = $derived(rows.some((f) => f.properties.id === openId))

  const rowOf = (id: string): HTMLElement | null =>
    section.querySelector<HTMLElement>(`[data-area-id="${CSS.escape(id)}"]`)

  // The open area's item. Without a row that is its detail, if it scrolls with the list.
  const openItem = (id: string): Element | null =>
    rowOf(id)?.closest('li') ?? (outerScroller ? (detail?.element() ?? null) : null)

  const top = (el: Element): number => el.getBoundingClientRect().top

  const scrollTo = (el: Element | null, to: number): void => {
    if (el) scroller.scrollTop += top(el) - to
  }

  // What to put where on screen once the list has changed. Without `to`, the top of the list.
  type Hold = { find: () => Element | null; to: number | null; focus: boolean }

  // For a change made with the filters or sort, where they scroll with the list: keeps in place
  // whichever show, as one is in use. 'as-is' leaves the scroll alone. Null when none shows.
  const holdControls = (): Hold | 'as-is' | null => {
    if (!outerScroller) return null
    const from = top(outerScroller)
    if (top(section) >= from) return 'as-is'
    return head.getBoundingClientRect().bottom > from ? { find: () => section, to: top(section), focus: false } : null
  }

  // An area that opens goes to the top of the list, as does the open area when the layout changes
  // what scrolls, or when it gains a row and its detail was outside the scroll. Otherwise the open
  // area stays where it was on screen as things come and go above it, and so does its row when it
  // closes.
  let shown: { id: string; listed: boolean; scroller?: HTMLElement } | null = null
  let lastInputs: { matches: AreaFeature[]; sort: SortKey; ranking: Ranking | null } | null = null
  // The list can change again before the hold takes effect.
  let pending: Hold | null = null

  const holdItem = (id: string, measure: boolean): Hold => {
    const el = measure ? openItem(id) : null
    return { find: () => openItem(id), to: el && top(el), focus: false }
  }

  const nextHold = (last: typeof shown, next: typeof shown, byControl: boolean): Hold | 'as-is' => {
    if (next) {
      const opened = last?.id !== next.id
      if (opened || last.scroller !== next.scroller) return { ...holdItem(next.id, false), focus: opened }
      if (pending) return pending
      const item = holdItem(next.id, last.listed || !!outerScroller)
      // Below the fold on a phone, following it would scroll away what is being looked at.
      const below = item.to !== null && item.to >= (outerScroller?.getBoundingClientRect().bottom ?? Infinity)
      return (byControl && holdControls()) || (below ? 'as-is' : item)
    }
    const { id, listed } = last!
    const row = listed ? rowOf(id) : null
    return { find: () => rowOf(id), to: row && Math.max(top(row), top(scroller)), focus: false }
  }

  const apply = (hold: Hold | 'as-is', hadFocus: boolean): void => {
    // A copy, so that of two that share a pending hold only the later acts.
    const mine = hold === 'as-is' ? null : { ...hold }
    pending = mine
    void tick().then(() => {
      if (pending !== mine) return
      pending = null
      if (mine) scrollTo(mine.find(), mine.to ?? top(scroller))
      // On opening, or when the focus went with a detail that moved between the list and above it.
      if (openId !== null && (mine?.focus || (hadFocus && document.activeElement === document.body))) focusOpen()
    })
  }

  $effect.pre(() => {
    void rows
    const last = shown
    const next = openId === null ? null : { id: openId, listed, scroller: outerScroller }
    const byControl =
      lastInputs !== null &&
      (lastInputs.matches !== matches || lastInputs.sort !== sort || lastInputs.ranking !== ranking)
    shown = next
    lastInputs = { matches, sort, ranking }
    if (last || next) apply(nextHold(last, next, byControl), last !== null && openHasFocus())
  })

  // Called before the filters above the list expand or collapse, to keep the place in the list.
  // Filters expanding in view push the list down instead.
  export function holdPlace(expanding: boolean): void {
    if (!outerScroller) return
    const place = openId === null ? { find: () => section, to: top(section), focus: false } : holdItem(openId, true)
    apply(pending ?? (expanding ? holdControls() : null) ?? place, false)
  }

  // Enter held in the search box repeats on the row that gets the focus, opening and closing it.
  const ignoreHeldEnter = (e: KeyboardEvent): void => {
    if (e.key === 'Enter' && e.repeat) e.preventDefault()
  }

  const focusOpen = (): void => {
    if (openId !== null && !focusRow(openId)) detail?.focusHeading()
  }

  export function scrollToOpen(): void {
    if (openId !== null) scrollTo(openItem(openId), top(scroller))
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
  <!-- Empty on a ranked tab on a phone, where the count is in the sheet's header. -->
  <div class={['head', { empty: !showCount && ranking }]} bind:this={head}>
    {#if showCount}<MatchCount {status} inView={inView.length} matching={matches.length} />{/if}
    {#if !ranking}
      <label>
        Sort
        <select bind:value={sort}>
          {#each SORTS as s (s.key)}
            <option value={s.key}>{s.label}</option>
          {/each}
        </select>
      </label>
    {/if}
  </div>

  {#if open && !listed}
    <AreaDetail bind:this={detail} area={open} {altitude} place="above" {onclose} />
  {/if}

  <div class={['scroll', { flat: outerScroller }]} bind:this={ownScroller}>
    {#if status === 'ready' && inView.length === 0}
      <p class="note">
        No matching areas in this part of the map. Zoom out or {ranking ? 'change the setting' : 'loosen a filter'}.
      </p>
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
                {#if ranking}
                  <span class="extra">{ranking.fact(p)}</span>
                {:else}
                  <span>{km(p.piste_km)}</span>
                  <span>{verticalLabel(p.vertical_m)}</span>
                  {#if sortValueLabel(p, sort)}<span class="extra">{sortValueLabel(p, sort)}</span>{/if}
                {/if}
              </span>
              {#if ranking?.share}
                <span class="share" aria-hidden="true"><i style:width="{ranking.share(p) * 100}%"></i></span>
              {:else}
                <DifficultyBar area={p} />
              {/if}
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
    border-bottom: 1px solid var(--line);
  }

  .head.empty {
    display: none;
  }

  label {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--text-secondary);
    font-size: 0.85rem;
    white-space: nowrap;
  }

  select {
    min-height: 32px;
    border: 1px solid var(--line);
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

  /* Something around it scrolls. */
  .scroll.flat {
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
    background: var(--hover);
  }

  /* Stays in reach while its detail scrolls. */
  .row.open {
    position: sticky;
    top: 0;
    z-index: 1;
    border-radius: 0;
    background: var(--open);
  }

  .name {
    font-weight: 600;
  }

  .country {
    color: var(--text-secondary);
    font-size: 0.8rem;
    text-align: right;
  }

  .stats {
    display: flex;
    grid-column: 1 / -1;
    gap: 12px;
    color: var(--text-soft);
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
  }

  .share {
    grid-column: 1 / -1;
    height: 4px;
    margin-top: 4px;
    border-radius: 2px;
    background: var(--line);
  }

  .share i {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: var(--accent-text);
  }

  .extra {
    color: var(--accent-text);
    font-weight: 600;
  }

  .note {
    margin: 0;
    padding: 12px 16px;
    color: var(--text-secondary);
    font-size: 0.85rem;
  }
</style>
