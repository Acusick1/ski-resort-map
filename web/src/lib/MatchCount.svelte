<script lang="ts">
  // The results count, which also names the results list. The sheet header shows it on a phone.
  import { count } from './format'

  let { inView, matching }: { inView: number; matching: number } = $props()
</script>

<h2 id="results-heading" aria-live="polite" aria-atomic="true" data-testid="match-count">
  {count(inView)} in map view <span class="of">of {count(matching)} matching</span>
</h2>

<style>
  h2 {
    margin: 0;
    font-size: 0.95rem;
  }

  .of {
    font-weight: 400;
    color: #5b6675;
  }
</style>
