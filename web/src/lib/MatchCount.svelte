<script lang="ts">
  // The results count, or why there isn't one, which also names the results list. The sheet header
  // shows it on a phone.
  import { count } from './format'
  import type { ResultsStatus } from './results'

  let { status, inView, matching }: { status: ResultsStatus; inView: number; matching: number } = $props()
</script>

<h2 id="results-heading" aria-live="polite" aria-atomic="true" data-testid="match-count">
  {#if status === 'loading'}
    Loading ski areas…
  {:else if status === 'failed'}
    Ski areas unavailable
  {:else}
    {count(inView)} in map view <span class="of">of {count(matching)} matching</span>
  {/if}
</h2>

<style>
  h2 {
    margin: 0;
    font-size: 0.95rem;
  }

  .of {
    font-weight: 400;
    color: light-dark(#5b6675, #a3afc2);
  }
</style>
