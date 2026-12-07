/**
 * Behavioral tests for the Notes viewer pane, rendered through the real
 * ViewerContext provider via renderInViewer. Only pdfjs (network) and the
 * SvelteKit router are mocked.
 */
import type { Document } from "$lib/api/types";

import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import { readable } from "svelte/store";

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
const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ afterNavigate: vi.fn(), goto }));

// Pass the real provider through, keeping a handle on the state it creates.
const provided = vi.hoisted(() => ({
  viewer: null as import("$lib/state/viewer.svelte").ViewerState | null,
}));
vi.mock("$lib/state/viewer.svelte", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("$lib/state/viewer.svelte")>();
  return {
    ...actual,
    setViewerState: (viewer: typeof provided.viewer & {}) => {
      provided.viewer = viewer;
      return actual.setViewerState(viewer);
    },
  };
});

import Notes from "../Notes.svelte";
import { renderInViewer } from "./renderInViewer";
import { stubViewport } from "@/test/helpers/stubViewport";
import { document as base } from "@/test/fixtures/documents";
import { notePage } from "@/test/fixtures/notes";

const notes = notePage.results; // 15 real notes

function doc(overrides: Partial<Document>): Document {
  return { ...base, ...overrides };
}

describe("Notes", () => {
  beforeEach(() => stubViewport({ itemHeight: 300 }));

  it("prompts editors to annotate when there are no notes", async () => {
    renderInViewer(Notes, {
      context: { document: doc({ edit_access: true }), notes: [] },
    });

    // the empty state links back to the document, ready to draw a note
    const cta = screen.getByRole("link", { name: "Annotate this Document" });
    expect(cta.getAttribute("href")).toContain("mode=document");

    cta.addEventListener("click", (e) => e.preventDefault());
    await fireEvent.click(cta);
    expect(provided.viewer!.tool).toBe("rectangle");
  });

  it("shows no annotate CTA for viewers without edit access", () => {
    renderInViewer(Notes, {
      context: { document: doc({ edit_access: false }), notes: [] },
    });

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("renders entries for the notes in view, not every note", async () => {
    const { container } = renderInViewer(Notes, {
      context: {
        document: doc({ edit_access: false }),
        notes,
        embed: true, // skip the note footer (actions/metadata) to keep it light
      },
    });

    await waitFor(() => {
      const count = container.querySelectorAll(".note-wrapper").length;
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThan(notes.length);
    });
    // the list starts at the first note
    expect(screen.getByText(notes[0]!.title!)).toBeInTheDocument();
    expect(screen.queryByText(notes.at(-1)!.title!)).not.toBeInTheDocument();
  });

  it("opens a note for editing on its page from the list", async () => {
    const editable = notes.map((n) => ({ ...n, edit_access: true }));
    renderInViewer(Notes, {
      context: {
        document: doc({ edit_access: true }),
        notes: editable,
        mode: "notes",
      },
    });

    const [edit] = await screen.findAllByRole("button", { name: "Edit" });
    await fireEvent.click(edit!);

    expect(provided.viewer!.editingNoteId).toBe(editable[0]!.id);
    expect(goto).toHaveBeenCalledWith(
      expect.stringMatching(/mode=document#document\/p\d+\/a\d+$/),
    );
  });
});
