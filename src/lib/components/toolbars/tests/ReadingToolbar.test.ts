import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/svelte";

import type { ViewerMode } from "$lib/api/types";
import type { ViewerState } from "$lib/state/viewer.svelte";

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  GlobalWorkerOptions: { workerSrc: "mock-worker" },
  PDFDataRangeTransport: class {},
  getDocument: vi.fn(() => ({
    promise: new Promise(() => {}),
    onProgress: null,
  })),
}));
vi.mock("$app/state", () => ({
  page: { url: new URL("https://www.documentcloud.org/documents/2622-doc/") },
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

import ReadingToolbar from "../ReadingToolbar.svelte";
import { renderInViewer } from "../../viewer/tests/renderInViewer";
import { document } from "@/test/fixtures/documents";

/** Report the primary pointer as a mouse or trackpad, or as touch. */
function stubPointer(fine: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: query === "(pointer: fine)" ? fine : false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  );
}

function renderToolbar({
  fine = true,
  edit_access = true,
  embed = false,
  mode = "document" as ViewerMode,
} = {}) {
  stubPointer(fine);
  return renderInViewer(ReadingToolbar, {
    context: {
      document: { ...document, edit_access },
      embed,
      mode,
      loadPdf: false,
    },
  });
}

const toolMenu = () => screen.queryByRole("group", { name: "Selection tool" });

describe("ReadingToolbar", () => {
  afterEach(() => vi.restoreAllMocks());

  it("offers editors the text and area selection tools", () => {
    renderToolbar();

    const menu = within(toolMenu()!);
    expect(menu.getByRole("button", { name: "Select text" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(menu.getByRole("button", { name: "Select area" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("switches to drawing boxes when the area tool is chosen", async () => {
    renderToolbar();

    await fireEvent.click(screen.getByRole("button", { name: "Select area" }));

    expect(provided.viewer!.activeTool).toBe("rectangle");
    expect(screen.getByRole("button", { name: "Select area" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it.each([
    ["readers", { edit_access: false }],
    ["embeds", { embed: true }],
    ["touch screens", { fine: false }],
    ["views without pages to draw on", { mode: "text" as ViewerMode }],
  ])("hides the tool menu for %s", (_, options) => {
    renderToolbar(options);

    expect(toolMenu()).not.toBeInTheDocument();
  });

  it("offers page editing, but no annotating or redacting modes", async () => {
    renderToolbar();

    await fireEvent.click(screen.getByText("Modify"));

    expect(screen.getByText("Edit")).toBeInTheDocument();
    expect(screen.queryByText("Annotate")).not.toBeInTheDocument();
    expect(screen.queryByText("Redact")).not.toBeInTheDocument();
  });
});
