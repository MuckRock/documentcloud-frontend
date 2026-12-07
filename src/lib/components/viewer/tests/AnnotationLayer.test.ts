/**
 * Behavioral tests for AnnotationLayer, rendered through the real
 * ViewerContext provider via renderInViewer.
 */
import { beforeEach, describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { readable } from "svelte/store";

import type { ViewerState } from "$lib/state/viewer.svelte";

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  GlobalWorkerOptions: { workerSrc: "mock-worker" },
  PDFDataRangeTransport: class {},
  getDocument: vi.fn(() => ({
    promise: new Promise(() => {}),
    onProgress: null,
  })),
}));
vi.mock("$app/stores", () => ({
  page: readable({
    url: new URL("https://www.documentcloud.org/documents/2622-doc/"),
  }),
}));
const { goto, invalidate } = vi.hoisted(() => ({
  goto: vi.fn(),
  invalidate: vi.fn(),
}));
vi.mock("$app/navigation", () => ({
  goto,
  invalidate,
  afterNavigate: vi.fn(),
}));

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

import AnnotationLayer from "../AnnotationLayer.svelte";
import { renderInViewer } from "./renderInViewer";
import { document as base } from "@/test/fixtures/documents";
import { notePage } from "@/test/fixtures/notes";

const notes = notePage.results; // 15 real, positioned notes across several pages
const page0Notes = notes
  .filter((n) => n.page_number === 0)
  .map((n) => ({ ...n, edit_access: true }));

function renderLayer(note: (typeof page0Notes)[number] | null = null) {
  return renderInViewer(AnnotationLayer, {
    props: { page_number: 0 },
    context: { document: base, notes: page0Notes, note, mode: "document" },
  });
}

const titleField = () => screen.queryByRole("textbox", { name: /Title/ });

describe("AnnotationLayer", () => {
  beforeEach(() => goto.mockClear());

  it("renders positioned notes for its page as highlights", () => {
    const { container } = renderLayer();

    // only the notes on page 0 belong to this layer
    const highlights = container.querySelectorAll(".note-highlight");
    expect(highlights).toHaveLength(page0Notes.length);
    expect(highlights[0]!.textContent).toContain(page0Notes[0]!.title);
  });

  it("does not capture pointer events, so the page stays selectable", () => {
    const { container } = renderLayer();

    expect(container.querySelector(".notes")).not.toHaveAttribute("role");
  });

  it("shows an open note read-only until the user chooses Edit", async () => {
    renderLayer(page0Notes[0]);
    expect(titleField()).not.toBeInTheDocument();

    await fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    expect(titleField()).toHaveValue(page0Notes[0]!.title);
    expect(goto).not.toHaveBeenCalled();
  });

  it("leaves the editing state when another note is opened", async () => {
    const { container } = renderLayer(page0Notes[0]);
    await fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    const tabs = container.querySelectorAll("a.note-tab");
    await fireEvent.click(tabs[1]!);

    expect(provided.viewer!.currentNote?.id).toBe(page0Notes[1]!.id);
    expect(titleField()).not.toBeInTheDocument();
  });

  it("shows the form for a new note started by a selection, and Escape discards it", async () => {
    const { container } = renderLayer();

    provided.viewer!.newNote = {
      x1: 0.1,
      x2: 0.5,
      y1: 0.1,
      y2: 0.2,
      page_number: 0,
      title: "",
      content: "",
      access: "private",
    };
    flushSync();
    expect(container.querySelector(".box")).not.toBeNull();
    expect(titleField()).toHaveValue("");

    await fireEvent.keyDown(window, { key: "Escape" });

    expect(provided.viewer!.newNote).toBeNull();
  });
});
