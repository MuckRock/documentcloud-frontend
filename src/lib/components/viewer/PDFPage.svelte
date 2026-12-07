<!-- @component
A single page of a PDF document.
This component exists to manage state and rendering for a single page,
working with PDF.svelte.

Must be a child of a ViewerContext

Selectable text can be rendered in one of two ways:
- Extracted from the PDF page (preferred)
- Passed in as a server-fetched JSON object
-->
<script lang="ts">
  import type { Maybe, TextPosition } from "$lib/api/types";
  import type { PDFPageProxy } from "pdfjs-dist/types/web/interfaces";

  import { page as pageState } from "$app/state";
  import { invalidate } from "$app/navigation";

  import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
  import { onDestroy } from "svelte";
  import { _ } from "svelte-i18n";
  import { Sync16 } from "svelte-octicons";

  // page parts
  import AnnotationLayer from "./AnnotationLayer.svelte";
  import Note from "../notes/Note.svelte";
  import EditNote from "../forms/EditNote.svelte";
  import Page from "./Page.svelte";
  import RedactionLayer, { pending } from "./RedactionLayer.svelte";
  import SelectionToolbar from "$lib/components/toolbars/SelectionToolbar.svelte";
  import RectangleSelectLayer from "./RectangleSelectLayer.svelte";

  // writable ui
  import { highlight } from "$lib/utils/search";
  import { isPageLevel } from "$lib/api/notes";
  import { getViewerState } from "$lib/state/viewer.svelte";
  import { getQuery } from "$lib/utils/search";
  import { getNotes } from "$lib/utils/viewer";
  import { selection, textSource } from "$lib/utils/selection";
  import { Page as PageClass } from "$lib/utils/page.svelte";
  import { PT_TO_PX } from "$lib/utils/pageSize";
  import { normalizeAngle } from "$lib/utils/normalizeAngle";

  const viewer = getViewerState();

  interface Props {
    page_number: number; // 1-indexed
    page: PageClass;
    scale: number;
    text?: TextPosition[];
    query?: string;
    // While true, skip the expensive pdfjs canvas re-render and rely on the
    // CSS-stretched canvas for visual feedback during a pinch gesture.
    pinching?: boolean;
    // make hidden things visible, for debugging
    debug?: boolean;
  }

  let {
    page_number,
    page: pageData,
    scale,
    text = [],
    query = $bindable(getQuery(pageState.url, "q")),
    pinching,
    debug = false,
  }: Props = $props();

  let canvas: Maybe<HTMLCanvasElement> = $state();
  let container: Maybe<HTMLElement> = $state();
  let textContainer: Maybe<HTMLElement> = $state();

  // keep track of this to avoid overlapping renders
  let renderTask;
  let textPromise: Maybe<Promise<void>> = $state(); // resolves when text is rendered
  let loaded = $state(false);
  // First draw only: later renders reuse page data pdf.js already has.
  let drawn = $state(false);
  let textLayer: pdfjs.TextLayer; // TextLayer

  // visibility, for loading optimization
  let visible: boolean = $state(false);

  let {
    id,
    width,
    height,
    rotation,
    aspectRatio,
    orientation,
    index,
    oneIndexedPageNumber,
  } = $derived(pageData);

  // After the PDF has been rewritten on the server but before the document is
  // done processing, we need to rely on the PDF rather than stored layout data
  // for page index and rotation.
  let pageNumber = $derived(
    viewer.hasPendingLayout ? page_number : oneIndexedPageNumber,
  );
  let pdfRotation = $derived(viewer.hasPendingLayout ? 0 : rotation);

  // Width and height have already been converted from pt to px in `pagesFromSpec`,
  // but the PDF.js render methods use the unconverted pt values, so we need to pass
  // them a converted scale
  let pxScale = $derived(scale * PT_TO_PX);

  // Range of currently selected text within the page
  let currentSelection = $state<Range | null>(null);

  async function render(
    page: Maybe<PDFPageProxy>,
    canvas: Maybe<HTMLCanvasElement>,
    scale: number,
  ) {
    // only one render task at a time;
    if (renderTask) {
      await renderTask.promise.catch(ignoreCancelled);
    }

    // check that we have things
    if (!canvas || !page) return;

    const context = canvas.getContext("2d");
    const viewport = page.getViewport({
      scale,
      rotation: normalizeAngle(page.rotate + pdfRotation),
    });
    const dpr = window?.devicePixelRatio ?? 1;

    const transform = dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;

    // set the pixel dimensions of the canvas
    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);

    // Don't set the container's `--width` here. It comes from `layoutWidth`,
    // which already accounts for the zoom, and setting it on render too would
    // size a page correctly only once pdf.js reaches it.

    // store the task, return the promise
    renderTask = page.render({
      canvasContext: context!,
      viewport,
      transform,
    });
    loaded = true;
    await renderTask.promise;
    drawn = true;
  }

  async function renderTextLayer(
    page: Maybe<PDFPageProxy>,
    textContainer: Maybe<HTMLElement>,
    scale: number,
  ) {
    if (text.length > 0) return;
    if (!textContainer) return;

    if (!page) return;

    const viewport = page.getViewport({
      scale,
      rotation: normalizeAngle(page.rotate + pdfRotation),
    });

    if (textLayer) {
      textLayer.update({ viewport });
      return;
    }

    const content = await page.getTextContent();

    textLayer = new pdfjs.TextLayer({
      textContentSource: content,
      container: textContainer,
      viewport,
    });

    return textLayer.render();
  }

  /** Swallow pdf.js's cancellation rejections; rethrow anything else. */
  function ignoreCancelled(error: unknown) {
    if (
      error instanceof pdfjs.RenderingCancelledException ||
      error instanceof pdfjs.AbortException
    ) {
      return;
    }
    throw error;
  }

  function markHighlights(textContainer: Maybe<HTMLElement>, query: string) {
    if (!query || !textContainer || !container) return;
    container.querySelectorAll("span").forEach((span) => {
      if (span.textContent) {
        span.innerHTML = highlight(span.textContent, query);
      }
    });
  }

  // if I click on a note, pass click events through to underlying note text
  function checkForHighlightClick(click: MouseEvent) {
    // The open note card (the read view or the edit form) and note tabs handle
    // their own clicks. Don't forward those clicks to a highlight just because
    // they overlap its bounds — otherwise clicking inside an open EditNote form
    // reopens the note beneath it and editing becomes impossible.
    if ((click.target as HTMLElement)?.closest(".note.card, .note-tab")) return;
    if (!container) return;

    const clickX = click.clientX;
    const clickY = click.clientY;

    const highlights: NodeListOf<HTMLElement> =
      container.querySelectorAll(".note-highlight");
    highlights.forEach((highlight) => {
      const { top, left, right, bottom } = highlight.getBoundingClientRect();
      const isSelectionClick = window.getSelection()?.type === "Range";
      const isNoteClick =
        clickX >= left &&
        clickX <= right &&
        clickY >= top &&
        clickY <= bottom &&
        !isSelectionClick;
      if (isNoteClick) {
        highlight.click();
      }
    });
  }

  function onVisibilityChange() {
    if (
      window.document.visibilityState === "visible" &&
      canvas &&
      !canvas.hidden
    ) {
      Promise.all([viewer.pdf, page]).then(([pdf, page]) => {
        render(page, canvas, scale).catch(ignoreCancelled);
      });
    }
  }

  function setSelection(selection: Range | null) {
    currentSelection = selection;
  }

  let pageWidth: Maybe<number> = $state();
  $effect(() => {
    query = getQuery(pageState.url, "q");
  });
  let document = $derived(viewer.document!);
  let page = $state<Promise<PDFPageProxy>>();

  let viewing = $derived(viewer.mode !== "edit");

  // render when anything changes
  // (PDFPage normally only renders when the viewer loads a PDF, but guard `pdf`
  // in case this component ends up in a viewer that never loads a PDF)
  $effect(() => {
    if (!visible || !viewer.pdf || page) return;
    page = Promise.resolve(viewer.pdf).then((pdf) => pdf.getPage(pageNumber));
  });

  // handle 0 sizing when page_spec is unavailable
  $effect(() => {
    // Capture the derived value in a local so TS can narrow it; reading the
    // `page` accessor twice (guard + `.then`) would not narrow.
    const pagePromise = page;
    if (pagePromise && width === 0 && height === 0) {
      pagePromise.then((p) => {
        // PDFPageProxy.view is [x1, y1, x2, y2] in points.
        pageData.width = p.view[2]! * PT_TO_PX;
        pageData.height = p.view[3]! * PT_TO_PX;
      });
    }
  });
  // The box this page occupies, at the zoom it will render at. Sizing it from
  // the intrinsic page width instead would lay every not-yet-rendered page out
  // at 100% while rendered ones sit at the real zoom, so boxes — and everything
  // below them — jump as pdf.js works through the document (#1203).
  let layoutWidth = $derived(Math.floor(width * scale));
  // we need to wait on both promises to render on initial load
  $effect(() => {
    // Read `pxScale` synchronously so the effect tracks it as a dependency;
    // reading it only inside the async `.then` below would not register it,
    // and numeric zoom changes (which flow through `pxScale`) wouldn't re-render.
    pxScale;
    pdfRotation;
    if (!visible || pinching) return;
    Promise.all([viewer.pdf, page]).then(([pdf, page]) => {
      render(page, canvas, pxScale).catch(ignoreCancelled);
      textPromise = renderTextLayer(page, textContainer, pxScale).catch(
        ignoreCancelled,
      );
    });
  });
  $effect(() => {
    // Read `query` synchronously so the effect re-runs when the search query
    // changes; reading it only inside the async `.then` would not track it.
    const currentQuery = query;
    textPromise?.then(() => {
      markHighlights(textContainer, currentQuery);
    });
  });
  // The canvas bitmap and pdf.js's page data outlive the unmounted element
  // unless released here.
  onDestroy(() => {
    renderTask?.cancel();
    textLayer?.cancel();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    page?.then((p) => p.cleanup()).catch(() => {});
  });

  let redactions_for_page = $derived(
    [...($pending[document.id] ?? []), ...viewer.redactions].filter(
      (r) => r.page_number === index,
    ),
  );
  let page_level_notes = $derived(
    getNotes(viewer.notes)[index]?.filter((n) => isPageLevel(n)) ?? [],
  );

  let canEdit = $derived(!viewer.embed && viewer.document?.edit_access);
</script>

<svelte:document onvisibilitychange={onVisibilityChange} />

<Page pageId={id} {page_number} track bind:width={pageWidth} bind:visible>
  {#snippet children({ visible })}
    {#if page_level_notes.length && viewing}
      <div class="page-notes pin-x">
        {#each page_level_notes as note (note.id)}
          {#if viewer.editingNoteId === note.id}
            <div class="page-note-form">
              <EditNote
                {document}
                {note}
                onclose={() => (viewer.editingNoteId = null)}
                onsuccess={(saved) => {
                  viewer.replaceNote(saved, note);
                  invalidate(`document:${document.id}`);
                }}
              />
            </div>
          {:else}
            <Note {note} />
          {/if}
        {/each}
      </div>
    {/if}

    <div
      bind:this={container}
      class={["page-container", orientation, visible && "visible"]}
      class:visible
      class:debug
      style:--aspect={aspectRatio}
      style:--width="{layoutWidth}px"
      style:--height="{height}px"
      style:--scale-factor={pxScale}
      data-loaded={loaded}
      onclick={checkForHighlightClick}
      onkeydown={checkForHighlightClick}
      role="none"
      tabindex="-1"
    >
      <canvas bind:this={canvas} {width} {height}></canvas>

      {#if !drawn}
        <div class="page-loading" role="img" aria-label={$_("common.loading")}>
          <Sync16 class="spin" fill="var(--gray-4)" />
        </div>
      {/if}

      {#if text.length > 0}
        <div
          bind:this={textContainer}
          class="selectable-text"
          {@attach selection(setSelection)}
        >
          {#each text as word}
            <span
              role="presentation"
              class="word"
              style="left: {word.x1 * 100}%; top: {word.y1 * 100}%;"
              >{word.text}</span
            >
          {/each}
        </div>
      {:else}
        <div
          bind:this={textContainer}
          class="selectable-text embedded"
          {@attach selection(setSelection)}
        >
          <!-- pdfjs.renderTextLayer will fill this in -->
        </div>
      {/if}

      <!-- Before the note layer, so open notes and their tabs stay clickable. -->
      {#if viewing && canEdit && viewer.activeTool === "rectangle"}
        <RectangleSelectLayer page_number={index} />
      {/if}

      {#if viewing}
        <AnnotationLayer page_number={index} />
      {/if}

      {#if redactions_for_page.length > 0}
        <RedactionLayer page_number={index} id={document.id.toString()} />
      {/if}

      {#if viewing && canEdit && currentSelection && viewer.activeTool === "text"}
        <SelectionToolbar
          page_number={page_number - 1}
          source={textSource(currentSelection, textContainer!)}
          ondone={() => window.getSelection()?.removeAllRanges()}
        />
      {/if}
    </div>
  {/snippet}
</Page>

<style>
  .page-container {
    aspect-ratio: var(--aspect);
    margin: 0;
    position: relative;

    background-color: var(--white, white);
    box-shadow: var(--shadow-1);
    width: var(--width, "100%");
    content-visibility: auto;
  }

  /* Onscreen pages can't use content-visiblity: auto because it clips the annotation layer */
  .visible {
    content-visibility: visible;
  }

  .page-notes {
    display: flex;
    flex-flow: column nowrap;
    gap: 1rem;
    width: 100%;
    margin-bottom: 1rem;
  }

  .page-note-form {
    padding: 1rem;
    background: var(--white);
    border: 1px solid var(--gray-2);
    box-shadow: var(--shadow-2);
  }

  .selectable-text {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 100%;
  }

  .word {
    color: transparent;
    position: absolute;
    cursor: text;
  }

  .selectable-text.embedded {
    position: absolute;
    text-align: initial;
    inset: 0;
    overflow: hidden;
    opacity: 1;
    line-height: 1;
    -webkit-text-size-adjust: none;
    -moz-text-size-adjust: none;
    text-size-adjust: none;
    forced-color-adjust: none;
    transform-origin: 0 0;
    caret-color: CanvasText;
  }

  .selectable-text.embedded :global(:is(span, br)) {
    color: transparent;
    position: absolute;
    white-space: pre;
    cursor: text;
    transform-origin: 0% 0%;
  }

  .debug .selectable-text.embedded :global(:is(span, br)) {
    color: red;
  }

  .selectable-text :global(br) {
    user-select: none;
  }

  .selectable-text :global(mark) {
    background-color: var(--note-public, mark);
    color: transparent;
    opacity: 0.35;
  }

  .selectable-text :global(::selection) {
    color: transparent;
    background: var(--selection-bg, Highlight);
  }

  /* pdfjs's TextLayer adds the rotation to a data attribute
  but never actually applies the transform */
  .selectable-text:global([data-main-rotation="90"]) {
    transform: rotate(90deg) translateY(-100%);
  }

  .selectable-text:global([data-main-rotation="180"]) {
    transform: rotate(180deg) translate(-100%, -100%);
  }

  .selectable-text:global([data-main-rotation="270"]) {
    transform: rotate(270deg) translateX(-100%);
  }

  /* Delayed so pages that draw quickly never flash it. */
  .page-loading {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    opacity: 0;
    animation: fade-in 0.2s ease-out 0.3s forwards;
  }

  @keyframes fade-in {
    to {
      opacity: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .page-loading :global(.spin) {
      animation: none;
    }
  }

  canvas {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 100%;
  }

  /* pdfjs creates this */
  :global(.hiddenCanvasElement) {
    display: none;
  }
</style>
