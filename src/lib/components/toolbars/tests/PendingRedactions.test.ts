import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";

import type { ViewerState } from "$lib/state/viewer.svelte";

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  GlobalWorkerOptions: { workerSrc: "mock-worker" },
  PDFDataRangeTransport: class {},
}));

type Navigation = {
  from: { url: URL } | null;
  to: { url: URL } | null;
  willUnload: boolean;
  cancel: () => void;
};

const { navigation } = vi.hoisted(() => ({
  navigation: { guards: [] as ((nav: Navigation) => void)[] },
}));
vi.mock("$app/navigation", () => ({
  afterNavigate: vi.fn(),
  beforeNavigate: (fn: (nav: Navigation) => void) => navigation.guards.push(fn),
  goto: vi.fn(),
  invalidate: vi.fn(),
}));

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

import PendingRedactions from "../PendingRedactions.svelte";
import { renderInViewer } from "../../viewer/tests/renderInViewer";
import { document } from "@/test/fixtures/documents";

const box = (page_number: number, y1 = 0.1) => ({
  x1: 0.1,
  x2: 0.5,
  y1,
  y2: y1 + 0.05,
  page_number,
});

function navigate(to: string, willUnload = false) {
  const cancel = vi.fn();
  const here = new URL("https://www.documentcloud.org/documents/2622-doc/");
  navigation.guards.forEach((guard) =>
    guard({
      from: { url: here },
      to: { url: new URL(to, here) },
      willUnload,
      cancel,
    }),
  );
  return cancel;
}

describe("PendingRedactions", () => {
  beforeEach(() => {
    navigation.guards.length = 0;
  });
  afterEach(() => vi.restoreAllMocks());

  function renderBar() {
    renderInViewer(PendingRedactions, {
      context: { document, loadPdf: false },
    });
    return provided.viewer!;
  }

  function add(...batches: ReturnType<typeof box>[][]) {
    const viewer = provided.viewer!;
    batches.forEach((batch) => viewer.addRedactions(batch));
    flushSync();
  }

  it("renders nothing while no redactions are pending", () => {
    renderBar();

    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("counts pending redactions across batches", () => {
    renderBar();
    add([box(0), box(0, 0.2)], [box(1)]);

    expect(screen.getByRole("region")).toHaveTextContent(
      "3 pending redactions",
    );
  });

  it("undoes a whole redacted text selection in one step", async () => {
    const viewer = renderBar();
    add([box(0)], [box(1), box(1, 0.2)]);

    await fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    expect(viewer.redactions).toEqual([box(0)]);
  });

  it("asks before discarding, and keeps redactions if the user declines", async () => {
    const viewer = renderBar();
    add([box(0)]);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);

    await fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(confirm).toHaveBeenCalled();
    expect(viewer.redactions).toHaveLength(1);

    confirm.mockReturnValue(true);
    await fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(viewer.redactions).toHaveLength(0);
  });

  it("opens the confirmation form to apply redactions", async () => {
    renderBar();
    add([box(0)]);

    await fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(screen.getByText("Save Redactions")).toBeInTheDocument();
  });

  describe("leaving with unsaved redactions", () => {
    it("keeps them across mode and hash changes without asking", () => {
      const viewer = renderBar();
      add([box(0)]);
      const confirm = vi.spyOn(window, "confirm");

      const cancel = navigate("?mode=text#document/p2");

      expect(confirm).not.toHaveBeenCalled();
      expect(cancel).not.toHaveBeenCalled();
      expect(viewer.redactions).toHaveLength(1);
    });

    it("stays on the document if the user declines to leave", () => {
      const viewer = renderBar();
      add([box(0)]);
      vi.spyOn(window, "confirm").mockReturnValue(false);

      const cancel = navigate("/documents/");

      expect(cancel).toHaveBeenCalled();
      expect(viewer.redactions).toHaveLength(1);
    });

    it("discards them once the user agrees to leave", () => {
      const viewer = renderBar();
      add([box(0)]);
      vi.spyOn(window, "confirm").mockReturnValue(true);

      const cancel = navigate("/documents/");

      expect(cancel).not.toHaveBeenCalled();
      expect(viewer.redactions).toHaveLength(0);
    });

    it("hands closing the tab to the browser's own prompt", () => {
      renderBar();
      add([box(0)]);
      const confirm = vi.spyOn(window, "confirm");

      const cancel = navigate("https://example.com/", true);

      expect(confirm).not.toHaveBeenCalled();
      expect(cancel).toHaveBeenCalled();
    });

    it("lets the user leave freely with nothing pending", () => {
      renderBar();
      const confirm = vi.spyOn(window, "confirm");

      const cancel = navigate("/documents/");

      expect(confirm).not.toHaveBeenCalled();
      expect(cancel).not.toHaveBeenCalled();
    });
  });
});
