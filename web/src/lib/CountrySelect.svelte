<script lang="ts">
  // A compact multi-select: a button that summarises the selection and opens a checklist.
  import { tick } from 'svelte'
  import { countryName } from './format'

  let { selected = $bindable(), countryCodes }: { selected: string[]; countryCodes: string[] } =
    $props()

  let open = $state(false)
  let button = $state<HTMLButtonElement>()

  const summary = $derived(
    selected.length === 0
      ? 'All countries'
      : selected.length <= 2
        ? selected.map(countryName).join(', ')
        : `${selected.length} countries`,
  )

  const toggle = (code: string, on: boolean): void => {
    selected = on ? [...selected, code] : selected.filter((c) => c !== code)
  }

  const close = async (): Promise<void> => {
    open = false
    await tick()
    button?.focus()
  }
</script>

<div
  class="country-select"
  role="presentation"
  onkeydown={(e) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation()
      void close()
    }
  }}
>
  <button
    type="button"
    class="toggle"
    bind:this={button}
    aria-expanded={open}
    aria-controls="country-options"
    onclick={() => (open = !open)}
  >
    <span>Country: {summary}</span>
    <span aria-hidden="true">▾</span>
  </button>
  {#if open}
    <div id="country-options" class="options" role="group" aria-label="Countries">
      {#each countryCodes as code (code)}
        <label>
          <input
            type="checkbox"
            checked={selected.includes(code)}
            onchange={(e) => toggle(code, e.currentTarget.checked)}
          />
          {countryName(code)}
        </label>
      {/each}
    </div>
  {/if}
</div>

<style>
  .toggle {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 40px;
    padding: 0 12px;
    border: 1px solid #c8ced5;
    border-radius: 8px;
    background: #fff;
    font: inherit;
    font-size: 0.9rem;
    text-align: left;
    cursor: pointer;
  }

  .options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2px 12px;
    max-height: 220px;
    margin-top: 6px;
    padding: 6px 8px;
    overflow-y: auto;
    border: 1px solid #e6e9ed;
    border-radius: 8px;
  }

  label {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    font-size: 0.85rem;
  }
</style>
