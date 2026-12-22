<script lang="ts">
  // PROTOTYPE, throwaway. The country checklist without its own toggle.
  import { countryName } from '../lib/format'
  import type { ProtoState } from './state.svelte'

  let { s }: { s: ProtoState } = $props()
</script>

<div class="countries">
  {#each s.countryCodes as code (code)}
    <label><input type="checkbox" value={code} bind:group={s.filters.countries} />{countryName(code)}</label>
  {/each}
</div>

<style>
  .countries {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 12px;
    padding: 4px 16px 10px;
  }

  label {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 28px;
    font-size: 0.85rem;
  }
</style>
