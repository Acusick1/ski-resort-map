<script lang="ts">
  // A row of buttons, one of which is chosen.
  import type { Option } from './tabs'

  let {
    options,
    value,
    label,
    labelledby,
    onchoose,
  }: {
    options: readonly Option[]
    value: string
    // The group's name, or the id of the element that names it.
    label?: string
    labelledby?: string
    onchoose: (value: string) => void
  } = $props()

  const name = $props.id()
</script>

<div class="options" role="radiogroup" aria-label={label} aria-labelledby={labelledby}>
  {#each options as o (o.value)}
    <label class={{ on: o.value === value }}>
      <input type="radio" {name} value={o.value} checked={o.value === value} onchange={() => onchoose(o.value)} />
      {o.label}
    </label>
  {/each}
</div>

<style>
  .options {
    display: flex;
    gap: 4px;
    padding: 3px;
    border-radius: 8px;
    background: var(--input);
  }

  label {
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

  label.on {
    background: var(--accent);
    color: #fff;
  }

  label:has(input:focus-visible) {
    outline: 2px solid var(--accent-text);
  }

  /* Hidden but still in the tab order, for the keyboard. */
  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  /* Four altitudes fit in any system font. */
  @media (max-width: 380px) {
    label {
      padding-inline: 2px;
      font-size: 0.8rem;
    }
  }
</style>
