<!-- @component
Renders redactions over a PDF page: unsaved ones from the viewer state, and
saved ones the server is still burning into the PDF.

Must be a child of a ViewerContext
-->
<script module lang="ts">
  import type { Redaction } from "$lib/api/types";
  import { writable, type Writable } from "svelte/store";
  import { saveStore } from "$lib/utils/storage";

  // redactions, namespaced by document
  export type RedactionIndex = Record<string, Redaction[]>;

  // redactions being processed on the server
  export const pending: Writable<RedactionIndex> = writable({});

  function width(redaction: Redaction): number {
    return Math.abs(redaction.x2 - redaction.x1);
  }

  function height(redaction: Redaction): number {
    return Math.abs(redaction.y2 - redaction.y1);
  }
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { getViewerState } from "$lib/state/viewer.svelte";

  interface Props {
    page_number: number; // 0-indexed
    id: string; // document ID, for namespacing
  }

  let { page_number, id }: Props = $props();

  const viewer = getViewerState();

  const KEY = "redactions";

  let redactions_for_page = $derived(
    [...($pending[id] ?? []), ...viewer.redactions].filter(
      (r) => r.page_number === page_number,
    ),
  );

  onMount(() => {
    // restore from local storage
    saveStore(pending, KEY, { storage: localStorage });
  });
</script>

<div class="redactions">
  {#each redactions_for_page as redaction}
    <span
      class="redaction"
      style:left="{redaction.x1 * 100}%"
      style:width="{width(redaction) * 100}%"
      style:top="{redaction.y1 * 100}%"
      style:height="{height(redaction) * 100}%"
    ></span>
  {/each}
</div>

<style>
  .redactions {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 100%;

    pointer-events: none;
  }

  .redaction {
    background-color: var(--black, black);
    position: absolute;
    pointer-events: none;
  }
</style>
