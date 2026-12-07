/**
 * A PDF page must release what it allocated when the virtualizer unmounts it,
 * or memory grows with every page scrolled past.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/svelte";
import { readable } from "svelte/store";

const { getDocument, textLayers } = vi.hoisted(() => ({
  getDocument: vi.fn(),
  textLayers: [] as { cancel: () => void }[],
}));

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => {
  class BaseException extends Error {
    constructor(msg: string, name: string) {
      super(msg);
      this.name = name;
    }
  }
  return {
    GlobalWorkerOptions: { workerSrc: "mock-worker" },
    PDFDataRangeTransport: class {},
    getDocument,
    TextLayer: class {
      cancel = vi.fn();
      update = vi.fn();
      render = vi.fn(() => Promise.resolve());
      constructor() {
        textLayers.push(this);
      }
    },
    RenderingCancelledException: class extends BaseException {
      constructor(msg: string) {
        super(msg, "RenderingCancelledException");
      }
    },
    AbortException: class extends BaseException {
      constructor(msg: string) {
        super(msg, "AbortException");
      }
    },
  };
});
vi.mock("$app/stores", () => ({
  page: readable({
    url: new URL("https://www.documentcloud.org/documents/2622-doc/"),
  }),
}));
vi.mock("$app/state", () => ({
  page: {
    url: new URL("https://www.documentcloud.org/documents/2622-doc/"),
  },
}));
vi.mock("$app/navigation", () => ({ afterNavigate: vi.fn(), goto: vi.fn() }));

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

import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { flushSync } from "svelte";
import PDFPage from "../PDFPage.svelte";
import { renderInViewer } from "./renderInViewer";
import { Page } from "$lib/utils/page.svelte";
import { PT_TO_PX } from "$lib/utils/pageSize";
import { document } from "@/test/fixtures/documents";
import { stubTextLayout } from "@/test/helpers/stubTextLayout";

/** A fake pdf.js page whose render settles only when the test says so. */
function makePage() {
  const render = Promise.withResolvers<void>();
  const renderTask = {
    promise: render.promise,
    cancel: vi.fn(() =>
      render.reject(
        new pdfjs.RenderingCancelledException("Rendering cancelled"),
      ),
    ),
  };
  return {
    view: [0, 0, 612, 792],
    getViewport: vi.fn(() => ({ width: 612, height: 792 })),
    render: vi.fn(() => renderTask),
    getTextContent: vi.fn(() => Promise.resolve({ items: [], styles: {} })),
    cleanup: vi.fn(),
    renderTask,
    finishRender: () => render.resolve(),
  };
}

function letterPage() {
  return new Page({ index: 0, width: 816, height: 1056 });
}

function renderPage(
  context: Partial<Parameters<typeof renderInViewer>[1]["context"]> = {},
) {
  return renderInViewer(PDFPage, {
    props: { page_number: 1, page: letterPage(), scale: 1 },
    context: { document, mode: "document", ...context },
  });
}

describe("PDFPage", () => {
  let page: ReturnType<typeof makePage>;

  beforeEach(() => {
    textLayers.length = 0;
    page = makePage();
    getDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn(() => Promise.resolve(page)),
      }),
      onProgress: null,
    });

    // Report every page as onscreen. The callback must be async, like a real
    // observer's, or the page reads the placeholder PDF before loading starts.
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(private callback: IntersectionObserverCallback) {}
        observe(el: Element) {
          queueMicrotask(() =>
            this.callback(
              [
                {
                  isIntersecting: true,
                  target: el,
                  boundingClientRect: el.getBoundingClientRect(),
                  rootBounds: null,
                } as unknown as IntersectionObserverEntry,
              ],
              this as unknown as IntersectionObserver,
            ),
          );
        }
        unobserve() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      {} as CanvasRenderingContext2D,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("loading indicator", () => {
    const indicator = (container: HTMLElement) =>
      within(container).queryByRole("img", { name: "Loading …" });

    it("shows while the page's data is still downloading", async () => {
      // A slow range request: pdf.js hasn't produced the page yet.
      getDocument.mockReturnValue({
        promise: Promise.resolve({
          numPages: 1,
          getPage: vi.fn(() => new Promise(() => {})),
        }),
        onProgress: null,
      });
      const { container } = renderPage();
      await new Promise((r) => setTimeout(r, 20));

      expect(indicator(container)).not.toBeNull();
    });

    it("shows until pdf.js has drawn the page, then goes away", async () => {
      const { container } = renderPage();
      await waitFor(() => expect(page.render).toHaveBeenCalled());
      expect(indicator(container)).not.toBeNull();

      page.finishRender();

      await waitFor(() => expect(indicator(container)).toBeNull());
    });

    it("stays hidden while a drawn page re-renders at a new zoom", async () => {
      const pageData = letterPage();
      const { container, rerender } = renderInViewer(PDFPage, {
        props: { page_number: 1, page: pageData, scale: 1 },
        context: { document, mode: "document" },
      });
      await waitFor(() => expect(page.render).toHaveBeenCalled());
      expect(indicator(container)).not.toBeNull();
      page.finishRender();
      await waitFor(() => expect(indicator(container)).toBeNull());

      // A second render whose promise never settles.
      page.render.mockReturnValue({
        promise: new Promise(() => {}),
        cancel: vi.fn(),
      });
      await rerender({
        childProps: { page_number: 1, page: pageData, scale: 2 },
      });
      await waitFor(() => expect(page.render).toHaveBeenCalledTimes(2));

      expect(indicator(container)).toBeNull();
    });
  });

  it("releases its pdf.js page when it unmounts", async () => {
    const { unmount } = renderPage();
    await waitFor(() => expect(page.render).toHaveBeenCalled());
    page.finishRender();

    unmount();

    await waitFor(() => expect(page.cleanup).toHaveBeenCalled());
  });

  it("cancels a render still in progress when it unmounts", async () => {
    const { unmount } = renderPage();
    await waitFor(() => expect(page.render).toHaveBeenCalled());

    unmount();

    expect(page.renderTask.cancel).toHaveBeenCalled();
  });

  it("cancels its text layer when it unmounts", async () => {
    const { unmount } = renderPage();
    await waitFor(() => expect(textLayers).toHaveLength(1));

    unmount();

    expect(textLayers[0]!.cancel).toHaveBeenCalled();
  });

  it("frees its canvas bitmap when it unmounts", async () => {
    const { container, unmount } = renderPage();
    await waitFor(() => expect(page.render).toHaveBeenCalled());
    const canvas = container.querySelector("canvas")!;
    expect(canvas.width).toBeGreaterThan(0);

    unmount();

    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });

  describe("redactions", () => {
    const redactionBoxes = (container: HTMLElement) =>
      container.querySelectorAll(".redactions .redaction");

    it("shows unsaved redactions on their page", () => {
      const { container } = renderPage();

      provided.viewer!.addRedactions([
        { x1: 0.1, x2: 0.5, y1: 0.1, y2: 0.2, page_number: 0 },
        { x1: 0.1, x2: 0.5, y1: 0.1, y2: 0.2, page_number: 3 },
      ]);
      flushSync();

      expect(redactionBoxes(container)).toHaveLength(1);
    });

    it("removes them once undone", () => {
      const { container } = renderPage();
      provided.viewer!.addRedactions([
        { x1: 0.1, x2: 0.5, y1: 0.1, y2: 0.2, page_number: 0 },
      ]);
      flushSync();

      provided.viewer!.undoRedactions();
      flushSync();

      expect(redactionBoxes(container)).toHaveLength(0);
    });
  });

  describe("rectangle select tool", () => {
    function stubPointer(fine: boolean) {
      vi.spyOn(window, "matchMedia").mockImplementation(
        (query: string) =>
          ({
            matches: query === "(pointer: fine)" && fine,
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
          }) as unknown as MediaQueryList,
      );
    }

    const rectangleLayer = (container: HTMLElement) =>
      container.querySelector(".rectangle-select");

    it("covers the page for editors who choose it", () => {
      stubPointer(true);
      const { container } = renderPage();
      expect(rectangleLayer(container)).toBeNull();

      provided.viewer!.setTool("rectangle");
      flushSync();

      expect(rectangleLayer(container)).not.toBeNull();
    });

    it("leaves the page selectable for readers", () => {
      stubPointer(true);
      const { container } = renderPage({
        document: { ...document, edit_access: false },
      });

      provided.viewer!.setTool("rectangle");
      flushSync();

      expect(rectangleLayer(container)).toBeNull();
    });

    it("falls back to text selection on touch screens", () => {
      stubPointer(false);
      const { container } = renderPage();

      provided.viewer!.setTool("rectangle");
      flushSync();

      expect(rectangleLayer(container)).toBeNull();
    });
  });

  describe("selection toolbar", () => {
    let unstub: () => void;
    beforeEach(() => (unstub = stubTextLayout()));
    afterEach(() => {
      unstub();
      window.getSelection()!.removeAllRanges();
    });

    /** Select a word in the page's text layer, as a user's drag would. */
    async function selectText(container: HTMLElement) {
      const layer = await waitFor(() => {
        const el = container.querySelector(".selectable-text");
        expect(el).not.toBeNull();
        return el!;
      });
      // pdf.js is mocked, so fill the text layer it would have rendered.
      layer.innerHTML = '<span data-box="20,40">Hello</span>';

      const range = window.document.createRange();
      range.selectNodeContents(layer.querySelector("span")!.firstChild!);
      window.getSelection()!.addRange(range);
      await fireEvent.pointerUp(window.document);
    }

    it("offers to annotate or redact a selection to editors", async () => {
      const { container } = renderPage();

      await selectText(container);

      expect(screen.getByRole("button", { name: "Redact" })).toBeVisible();
    });

    it("hides from readers without edit access", async () => {
      const { container } = renderPage({
        document: { ...document, edit_access: false },
      });

      await selectText(container);

      expect(
        screen.queryByRole("button", { name: "Redact" }),
      ).not.toBeInTheDocument();
    });

    it("hides in an embed", async () => {
      const { container } = renderPage({ embed: true });

      await selectText(container);

      expect(
        screen.queryByRole("button", { name: "Redact" }),
      ).not.toBeInTheDocument();
    });
  });

  it("sizes a placeholder page from pdf.js in pixels when page_spec is missing", async () => {
    const pageData = new Page({ index: 0, width: 0, height: 0 });
    const { container } = renderInViewer(PDFPage, {
      props: { page_number: 1, page: pageData, scale: 1 },
      context: { document, mode: "document" },
    });

    // the mock pdf.js page is 612x792pt
    await waitFor(() => expect(pageData.width).toBe(612 * PT_TO_PX));
    expect(pageData.height).toBe(792 * PT_TO_PX);
    const box = container.querySelector<HTMLElement>(".page-container")!;
    await waitFor(() =>
      expect(box.style.getPropertyValue("--width")).toBe(
        `${Math.floor(612 * PT_TO_PX)}px`,
      ),
    );
  });
});
