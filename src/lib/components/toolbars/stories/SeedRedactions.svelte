<!-- @component
Adds unsaved redactions to the viewer state, for stories.

Must be a child of a ViewerContext.
-->
<script lang="ts">
  import type { Redaction } from "$lib/api/types";
  import { getViewerState } from "$lib/state/viewer.svelte";

  let { redactions }: { redactions: Redaction[] } = $props();

  const viewer = getViewerState();

  function seed() {
    viewer.clearRedactions();
    viewer.addRedactions(redactions);
  }
  seed();
</script>
