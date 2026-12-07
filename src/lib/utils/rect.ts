/**
 * Box geometry in page fractions, where 0 is the top/left edge and 1 the
 * bottom/right edge of the page.
 */
import type { BBox } from "$lib/api/types";

export type Point = [x: number, y: number];

export type Handle = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";

export const HANDLES: Handle[] = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** The box spanning two points, whichever direction it was dragged. */
export function fromPoints([ax, ay]: Point, [bx, by]: Point): BBox {
  return clampBox({
    x1: Math.min(ax, bx),
    x2: Math.max(ax, bx),
    y1: Math.min(ay, by),
    y2: Math.max(ay, by),
  });
}

/** Trim a box to the page. */
export function clampBox({ x1, x2, y1, y2 }: BBox): BBox {
  return { x1: clamp(x1), x2: clamp(x2), y1: clamp(y1), y2: clamp(y2) };
}

/** Move a box by an offset, stopping at the page edge without resizing. */
export function moveBox(box: BBox, dx: number, dy: number): BBox {
  const width = box.x2 - box.x1;
  const height = box.y2 - box.y1;
  const x1 = Math.min(1 - width, Math.max(0, box.x1 + dx));
  const y1 = Math.min(1 - height, Math.max(0, box.y1 + dy));
  return { x1, x2: x1 + width, y1, y2: y1 + height };
}

/**
 * Drag one handle of a box by an offset.
 * Dragging past the opposite edge flips the box rather than inverting it.
 */
export function resizeBox(
  box: BBox,
  handle: Handle,
  dx: number,
  dy: number,
): BBox {
  let { x1, x2, y1, y2 } = box;
  if (handle.includes("w")) x1 += dx;
  if (handle.includes("e")) x2 += dx;
  if (handle.includes("n")) y1 += dy;
  if (handle.includes("s")) y2 += dy;
  return fromPoints([x1, y1], [x2, y2]);
}

/** Convert a rect in client pixels to a box in fractions of `page`. */
export function toPageBox(
  {
    left,
    right,
    top,
    bottom,
  }: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  page: Pick<DOMRect, "left" | "top" | "width" | "height">,
): BBox {
  return clampBox({
    x1: (left - page.left) / page.width,
    x2: (right - page.left) / page.width,
    y1: (top - page.top) / page.height,
    y2: (bottom - page.top) / page.height,
  });
}

/** A pointer position in fractions of `page`, clamped to it. */
export function toPagePoint(
  { clientX, clientY }: Pick<MouseEvent, "clientX" | "clientY">,
  page: Pick<DOMRect, "left" | "top" | "width" | "height">,
): Point {
  return [
    clamp((clientX - page.left) / page.width),
    clamp((clientY - page.top) / page.height),
  ];
}
