/**
 * jsdom has no PointerEvent, so pointer interactions are dispatched as
 * MouseEvents, which carry the clientX/clientY the layer reads.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";

import type { ViewerState } from "$lib/state/viewer.svelte";

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  GlobalWorkerOptions: { workerSrc: "mock-worker" },
  PDFDataRangeTransport: class {},
  getDocument: vi.fn(() => ({
    promise: new Promise(() => {}),
    onProgress: null,
  })),
}));
vi.mock("$app/navigation", () => ({ afterNavigate: vi.fn(), goto: vi.fn() }));

// Pass the real provider through, keeping a handle on the state it creates.
const provided = vi.hoisted(() => ({ viewer: null as ViewerState | null }));
vi.mock("$lib/state/viewer.svelte", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("$lib/state/viewer.svelte")>();
  return {
    ...actual,
    setViewerState: (viewer: ViewerState) => {
      provided.viewer = viewer;
      return actual.setViewerState(viewer);
    },
  };
});

import RectangleSelectLayer from "../RectangleSelectLayer.svelte";
import { renderInViewer } from "./renderInViewer";
import { document } from "@/test/fixtures/documents";

// Every element reports a 200x400 page at the origin.
const PAGE = new DOMRect(0, 0, 200, 400);

function pointer(
  target: Element,
  type: string,
  clientX: number,
  clientY: number,
) {
  return fireEvent(
    target,
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX,
      clientY,
      button: 0,
    }),
  );
}

async function drag(
  target: Element,
  [x1, y1]: [number, number],
  [x2, y2]: [number, number],
) {
  await pointer(target, "pointerdown", x1, y1);
  await pointer(target, "pointermove", x2, y2);
  await pointer(target, "pointerup", x2, y2);
}

const redact = () => screen.queryByRole("button", { name: "Redact" });

describe("RectangleSelectLayer", () => {
  let layer: HTMLElement;
  let container: HTMLElement;

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      PAGE,
    );
    ({ container } = renderInViewer(RectangleSelectLayer, {
      props: { page_number: 0 },
      context: { document, loadPdf: false },
    }));
    layer = container.querySelector(".rectangle-select")!;
  });
  afterEach(() => vi.restoreAllMocks());

  it("draws a selection in page fractions, whichever way it is dragged", async () => {
    await drag(layer, [120, 200], [20, 40]);

    expect(provided.viewer!.rectSelection).toEqual({
      x1: 0.1,
      x2: 0.6,
      y1: 0.1,
      y2: 0.5,
      page_number: 0,
    });
  });

  it("offers to annotate or redact only once the pointer lets go", async () => {
    await pointer(layer, "pointerdown", 20, 40);
    await pointer(layer, "pointermove", 120, 200);
    expect(container.querySelector(".rect-selection")).not.toBeNull();
    expect(redact()).not.toBeInTheDocument();

    await pointer(layer, "pointerup", 120, 200);

    expect(redact()).toBeVisible();
    expect(screen.getByRole("button", { name: "Annotate" })).toBeVisible();
  });

  it("treats a click without a drag as no selection", async () => {
    await drag(layer, [20, 40], [21, 41]);

    expect(provided.viewer!.rectSelection).toBeNull();
    expect(redact()).not.toBeInTheDocument();
  });

  it("clears the selection on Escape", async () => {
    await drag(layer, [20, 40], [120, 200]);

    await fireEvent.keyDown(window, { key: "Escape" });

    expect(provided.viewer!.rectSelection).toBeNull();
  });

  it("replaces a selection on another page when a new box is drawn", async () => {
    provided.viewer!.rectSelection = {
      x1: 0,
      x2: 0.5,
      y1: 0,
      y2: 0.5,
      page_number: 3,
    };

    await drag(layer, [20, 40], [120, 200]);

    expect(provided.viewer!.rectSelection?.page_number).toBe(0);
  });

  it("resizes the selection from a handle, hiding the popup until it lets go", async () => {
    await drag(layer, [20, 40], [120, 200]);
    const handle = container.querySelector('[data-handle="se"]')!;

    await pointer(handle, "pointerdown", 120, 200);
    await pointer(handle, "pointermove", 160, 240);
    expect(redact()).not.toBeInTheDocument();
    await pointer(handle, "pointerup", 160, 240);

    const { x1, x2, y1, y2 } = provided.viewer!.rectSelection!;
    expect([x1, y1]).toEqual([0.1, 0.1]);
    expect(x2).toBeCloseTo(0.8);
    expect(y2).toBeCloseTo(0.6);
    expect(redact()).toBeVisible();
  });

  it("moves the selection by dragging its body", async () => {
    await drag(layer, [20, 40], [120, 200]);
    const box = container.querySelector(".rect-selection")!;

    await drag(box, [60, 100], [80, 140]);

    const { x1, x2, y1, y2 } = provided.viewer!.rectSelection!;
    expect(x1).toBeCloseTo(0.2);
    expect(x2).toBeCloseTo(0.7);
    expect(y1).toBeCloseTo(0.2);
    expect(y2).toBeCloseTo(0.6);
  });

  it("turns the selection into a redaction and clears it", async () => {
    await drag(layer, [20, 40], [120, 200]);

    await fireEvent.click(redact()!);

    expect(provided.viewer!.redactions).toEqual([
      { x1: 0.1, x2: 0.6, y1: 0.1, y2: 0.5, page_number: 0 },
    ]);
    expect(provided.viewer!.rectSelection).toBeNull();
  });

  it("keeps the click that drew a box from reaching a note beneath it", async () => {
    // Svelte delegates click handlers to the mount root, so listen above it.
    const pageClick = vi.fn();
    window.document.body.addEventListener("click", pageClick);

    await drag(layer, [20, 40], [120, 200]);
    await fireEvent.click(layer);
    expect(pageClick).not.toHaveBeenCalled();

    await drag(layer, [150, 300], [150, 300]);
    await fireEvent.click(layer);
    expect(pageClick).toHaveBeenCalledOnce();
    window.document.body.removeEventListener("click", pageClick);
  });

  it("leaves no selection behind when the tool changes", async () => {
    await drag(layer, [20, 40], [120, 200]);

    provided.viewer!.setTool("text");
    flushSync();

    expect(provided.viewer!.rectSelection).toBeNull();
  });
});
