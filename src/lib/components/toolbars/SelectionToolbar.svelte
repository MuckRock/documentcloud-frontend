<!-- @component
Popup over a selection, from either selection tool, that turns it into a note
or redactions.

Must be a child of a ViewerContext
-->
<script lang="ts">
  import { _ } from "svelte-i18n";
  import {
    autoUpdate,
    computePosition,
    flip,
    offset,
    shift,
  } from "@floating-ui/dom";
  import { fade } from "svelte/transition";
  import { Comment16, EyeClosed16 } from "svelte-octicons";

  import Action from "$lib/components/common/Action.svelte";
  import { getViewerState } from "$lib/state/viewer.svelte";
  import type { SelectionSource } from "$lib/utils/selection";

  interface Props {
    source: SelectionSource;
    page_number: number; // 0-indexed
    /** Called after the selection becomes a note or redactions. */
    ondone?: () => void;
  }

  let { source, page_number, ondone }: Props = $props();

  const viewer = getViewerState();

  let toolbar = $state<HTMLDivElement>();
  let coords = $state<{ x: number; y: number }>();

  $effect(() => {
    if (!toolbar) return;
    const { reference } = source;

    return autoUpdate(reference, toolbar, async () => {
      if (!toolbar) return;
      const { x, y } = await computePosition(reference, toolbar, {
        placement: "top",
        middleware: [offset(8), shift({ padding: 8 }), flip({ padding: 40 })],
      });

      coords = { x, y };
    });
  });

  function addAnnotation() {
    viewer.newNote = {
      ...source.noteBox(),
      page_number,
      title: "",
      content: "",
      access: "private",
    };
    ondone?.();
  }

  function addRedactions() {
    viewer.addRedactions(
      source.redactionBoxes().map((box) => ({ ...box, page_number })),
    );
    ondone?.();
  }
</script>

<div
  class="toolbar"
  bind:this={toolbar}
  style:--left="{coords?.x}px"
  style:--top="{coords?.y}px"
  in:fade={{ delay: 200, duration: 100 }}
>
  <Action icon={Comment16} onclick={addAnnotation}>
    {$_("mode.annotating")}
  </Action>

  <Action icon={EyeClosed16} onclick={addRedactions}>
    {$_("mode.redacting")}
  </Action>
</div>

<style>
  .toolbar {
    position: absolute;
    left: var(--left);
    top: var(--top);
    /* above the note layer, whichever selection tool placed it */
    z-index: var(--z-note);
    display: flex;
    flex-direction: row;
    gap: 0.25rem;
    background-color: var(--white);
    box-shadow: var(--shadow-1);
    border: 1px solid var(--gray-2);
    border-radius: 0.75rem;
    padding: 0.25rem;
  }
</style>
