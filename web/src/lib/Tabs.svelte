<script lang="ts">
  // The tabs, with "‹" back to the opening screen, and the selected tab's one setting. The selected tab
  // is the setting's only heading.
  import type { Snippet } from 'svelte'
  import { CUSTOM, RANKED_TABS, rankedTab, rankingOf, type Tab, type TabId } from './tabs'

  let {
    tab,
    onchoose,
    onhome,
    onsetting,
    children,
  }: {
    tab: Tab
    onchoose: (id: TabId) => void
    onhome: () => void
    onsetting: (setting: string) => void
    // What Custom shows in place of a setting.
    children?: Snippet
  } = $props()

  const TABS = [...RANKED_TABS, CUSTOM]
  const def = $derived(rankedTab(tab.id))
  const ranking = $derived(rankingOf(tab))
  let list: HTMLElement

  const tabId = (id: TabId): string => `tab-${id}`

  // The arrow keys move between the tabs, and Enter or Space picks one: picking starts afresh.
  const onKey = (e: KeyboardEvent): void => {
    const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')]
    const at = tabs.indexOf(document.activeElement as HTMLElement)
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key]
    if (to === undefined || at === -1) return
    e.preventDefault()
    tabs[(to + tabs.length) % tabs.length]!.focus()
  }
</script>

<div class="bar">
  <button type="button" class="home" aria-label="Back to what matters most" onclick={onhome}>‹</button>
  <div class="tabs" role="tablist" aria-label="What matters most" bind:this={list} tabindex="-1" onkeydown={onKey}>
    {#each TABS as t (t.id)}
      <button
        type="button"
        role="tab"
        id={tabId(t.id)}
        aria-selected={t.id === tab.id}
        aria-controls="tab-panel"
        tabindex={t.id === tab.id ? 0 : -1}
        class={{ on: t.id === tab.id }}
        onclick={() => onchoose(t.id)}
      >
        {t.label}
      </button>
    {/each}
  </div>
</div>

<div class={['tabpanel', { custom: !def }]} role="tabpanel" id="tab-panel" aria-labelledby={tabId(tab.id)}>
  {#if def && ranking}
    <div class="setting" role="radiogroup" aria-labelledby={tabId(tab.id)}>
      {#each def.options as o (o.value)}
        <label class={{ on: o.value === tab.setting }}>
          <input
            type="radio"
            name="setting-{def.id}"
            value={o.value}
            checked={o.value === tab.setting}
            onchange={() => onsetting(o.value)}
          />
          {o.label}
        </label>
      {/each}
    </div>
    <p class="explain">{ranking.explain}</p>
  {:else}
    {@render children?.()}
  {/if}
</div>

<style>
  .bar {
    display: flex;
    flex: none;
    border-bottom: 1px solid var(--line);
    background: var(--heading-surface);
  }

  .tabs {
    display: flex;
    flex: 1;
    min-width: 0;
  }

  .tabs:focus {
    outline: none;
  }

  button {
    min-height: 44px;
    padding: 0 6px;
    border: 0;
    border-bottom: 3px solid transparent;
    background: none;
    color: var(--text-secondary);
    font: inherit;
    font-size: 0.85rem;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }

  /* Tight enough for all five to fit a 360px phone in any system font. */
  .tabs button {
    flex: 1 1 auto;
    padding: 0 2px;
    font-size: 0.8rem;
  }

  button:hover {
    color: var(--text);
  }

  button:focus-visible {
    outline-offset: -3px;
  }

  .home {
    flex: none;
    width: 32px;
    font-size: 1.3rem;
  }

  .tabs button.on {
    border-bottom-color: var(--accent-text);
    background: var(--surface);
    color: var(--text);
  }

  .tabpanel {
    flex: none;
  }

  /* The filters give up their height before the list does. */
  .tabpanel.custom {
    display: flex;
    flex: 0 1000 auto;
    flex-direction: column;
    min-height: 0;
  }

  .setting {
    display: flex;
    gap: 4px;
    margin: 10px 16px 0;
    padding: 3px;
    border-radius: 8px;
    background: var(--input);
  }

  .setting label {
    flex: 1;
    position: relative;
    padding: 6px 4px;
    border-radius: 6px;
    color: var(--text-secondary);
    font-size: 0.85rem;
    font-weight: 600;
    text-align: center;
    white-space: nowrap;
    cursor: pointer;
  }

  .setting label.on {
    background: var(--accent);
    color: #fff;
  }

  .setting label:has(input:focus-visible) {
    outline: 2px solid var(--accent-text);
  }

  /* Hidden but still in the tab order, for the keyboard. */
  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .explain {
    margin: 6px 16px 10px;
    color: var(--text-secondary);
    font-size: 0.78rem;
    line-height: 1.35;
  }
</style>
