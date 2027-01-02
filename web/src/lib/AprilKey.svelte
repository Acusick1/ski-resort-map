<script lang="ts">
  // What the land's colours mean on Spring snow.
  import { aprilRamp } from './land'
  import LandKey from './LandKey.svelte'
  import type { AprilLevel } from './types'

  let { level }: { level: AprilLevel } = $props()
</script>

<LandKey text="April snow {level}%+" stops={aprilRamp(level)} from={75} to={100} />
