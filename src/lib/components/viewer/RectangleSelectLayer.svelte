<!-- @component
Covers a page for the Rectangle Select tool: drag to draw a box, adjust it with
its handles, then turn it into a note or a redaction.

The selection is shared across pages, so drawing on one page clears any other.

Must be a child of a ViewerContext
-->
<script lang="ts">
  import type { BBox, Nullable } from "$lib/api/types";

  import EditableBox from "./EditableBox.svelte";
  import SelectionToolbar from "../toolbars/SelectionToolbar.svelte";

  import { getViewerState } from "$lib/state/viewer.svelte";
  import { fromPoints, toPagePoint, type Point } from "$lib/utils/rect";
  import { boxSource } from "$lib/utils/selection";

  interface Props {
    page_number: number; // 0-indexed
  }

  let { page_number }: Props = $props();

  const viewer = getViewerState();

  // A box smaller than this, in pixels, is a click rather than a drag.
  const MIN_SIZE = 4;

  let layer = $state<HTMLElement>();
  let boxElement = $state<HTMLElement>();
  let drawStart: Nullable<Point> = $state(null);
  let adjusting = $state(false);
  let drewBox = false;

  let selection = $derived(
    viewer.rectSelection?.page_number === page_number
      ? viewer.rectSelection
      : null,
  );

  function point(e: PointerEvent): Point {
    return toPagePoint(e, layer!.getBoundingClientRect());
  }

  function onpointerdown(e: PointerEvent) {
    // Presses on the popup reach here too.
    if (e.button !== 0 || e.target !== e.currentTarget) return;
    // Stops the browser starting a text selection underneath.
    e.preventDefault();
    layer?.setPointerCapture?.(e.pointerId);
    drawStart = point(e);
    drewBox = false;
    viewer.rectSelection = null;
  }

  function onpointermove(e: PointerEvent) {
    if (!drawStart) return;
    viewer.rectSelection = { ...fromPoints(drawStart, point(e)), page_number };
  }

  function onpointerup() {
    if (!drawStart) return;
    drawStart = null;
    if (!selection) return;

    const { width, height } = layer!.getBoundingClientRect();
    const tooSmall =
      (selection.x2 - selection.x1) * width < MIN_SIZE ||
      (selection.y2 - selection.y1) * height < MIN_SIZE;
    if (tooSmall) {
      viewer.rectSelection = null;
    } else {
      drewBox = true;
    }
  }

  // Only a plain click on the page may open a note highlight beneath it.
  function onclick(e: MouseEvent) {
    if (!drewBox && e.target === e.currentTarget) return;
    drewBox = false;
    e.stopPropagation();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && selection) viewer.rectSelection = null;
  }

  function update(box: BBox) {
    adjusting = true;
    viewer.rectSelection = { ...box, page_number };
  }
</script>

<svelte:window {onkeydown} />

<div
  bind:this={layer}
  class="rectangle-select"
  class:drawing={drawStart !== null}
  role="presentation"
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  onpointercancel={onpointerup}
  {onclick}
>
  {#if selection}
    <EditableBox
      box={selection}
      bind:element={boxElement}
      class="rect-selection"
      onchange={update}
      onchangeend={() => (adjusting = false)}
    />

    {#if boxElement && !drawStart && !adjusting}
      <SelectionToolbar
        source={boxSource(selection, boxElement)}
        {page_number}
        ondone={() => (viewer.rectSelection = null)}
      />
    {/if}
  {/if}
</div>

<style>
  .rectangle-select {
    position: absolute;
    inset: 0;
    cursor: crosshair;
    touch-action: none;
    user-select: none;
  }

  .drawing :global(.editable-box) {
    cursor: crosshair;
  }

  .rectangle-select :global(.rect-selection) {
    background: var(--selection-bg, Highlight);
    --handle-color: Highlight;
  }

  .drawing :global(.handle) {
    display: none;
  }
</style>
