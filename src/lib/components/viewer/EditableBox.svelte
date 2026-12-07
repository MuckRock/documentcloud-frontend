<!-- @component
A box on a page with handles to move and resize it.

Its parent element must cover the page, since positions are fractions of it.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { BBox } from "$lib/api/types";

  import {
    HANDLES,
    moveBox,
    resizeBox,
    toPagePoint,
    type Handle,
    type Point,
  } from "$lib/utils/rect";

  interface Props {
    box: BBox;
    element?: HTMLElement;
    class?: string;
    /** Called on every pointer move while the box is moved or resized. */
    onchange?: (box: BBox) => void;
    /** Called once when the pointer lets go. */
    onchangeend?: (box: BBox) => void;
    children?: Snippet;
  }

  let {
    box = $bindable(),
    element = $bindable(),
    class: className,
    onchange,
    onchangeend,
    children,
  }: Props = $props();

  let drag: { handle: Handle | "move"; from: Point; box: BBox } | null = null;

  function point(e: PointerEvent): Point {
    return toPagePoint(e, element!.parentElement!.getBoundingClientRect());
  }

  function start(e: PointerEvent, handle: Handle | "move") {
    if (e.button !== 0) return;
    // The page layer behind would otherwise start drawing a new box.
    e.stopPropagation();
    e.preventDefault();
    element?.setPointerCapture?.(e.pointerId);
    drag = { handle, from: point(e), box };
  }

  function move(e: PointerEvent) {
    if (!drag) return;
    const [x, y] = point(e);
    const dx = x - drag.from[0];
    const dy = y - drag.from[1];
    box =
      drag.handle === "move"
        ? moveBox(drag.box, dx, dy)
        : resizeBox(drag.box, drag.handle, dx, dy);
    onchange?.(box);
  }

  function end() {
    if (!drag) return;
    drag = null;
    onchangeend?.(box);
  }
</script>

<div
  bind:this={element}
  class={["editable-box", className]}
  role="presentation"
  style:left="{box.x1 * 100}%"
  style:top="{box.y1 * 100}%"
  style:width="{(box.x2 - box.x1) * 100}%"
  style:height="{(box.y2 - box.y1) * 100}%"
  onpointerdown={(e) => start(e, "move")}
  onpointermove={move}
  onpointerup={end}
  onpointercancel={end}
>
  {@render children?.()}
  {#each HANDLES as handle}
    <span
      class="handle {handle}"
      data-handle={handle}
      role="presentation"
      onpointerdown={(e) => start(e, handle)}
    ></span>
  {/each}
</div>

<style>
  .editable-box {
    --handle-size: 0.5rem;

    position: absolute;
    box-sizing: border-box;
    cursor: move;
    touch-action: none;
  }

  .handle {
    position: absolute;
    width: var(--handle-size);
    height: var(--handle-size);
    box-sizing: border-box;
    background: var(--white, white);
    border: 1px solid var(--handle-color, Highlight);
    border-radius: 1px;
    translate: -50% -50%;
  }

  .n,
  .s {
    left: 50%;
    cursor: ns-resize;
  }
  .e,
  .w {
    top: 50%;
    cursor: ew-resize;
  }
  .n,
  .ne,
  .nw {
    top: 0;
  }
  .s,
  .se,
  .sw {
    top: 100%;
  }
  .e,
  .ne,
  .se {
    left: 100%;
  }
  .w,
  .nw,
  .sw {
    left: 0;
  }
  .ne,
  .sw {
    cursor: nesw-resize;
  }
  .nw,
  .se {
    cursor: nwse-resize;
  }
</style>
