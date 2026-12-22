<script lang="ts">
  import { countryName } from './format'

  let { selected = $bindable(), countryCodes }: { selected: string[]; countryCodes: string[] } =
    $props()
</script>

<div class="options" role="group" aria-label="Countries">
  {#each countryCodes as code (code)}
    <label>
      <input type="checkbox" value={code} bind:group={selected} />
      {countryName(code)}
    </label>
  {/each}
</div>

<style>
  .options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2px 12px;
  }

  label {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    font-size: 0.85rem;
  }
</style>
