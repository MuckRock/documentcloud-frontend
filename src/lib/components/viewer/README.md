# Viewer

Viewer is, in many ways, the heart of DocumentCloud.
It loads and renders PDFs for reading and writing.

## State

`ViewerContext.svelte` creates one `ViewerState` (`src/lib/state/viewer.svelte.ts`) and provides it through Svelte context; read it with `getViewerState()`. It holds the document, notes, text and PDF, the current mode, page and zoom, and the interaction state below.

## Modes

Viewer has multiple modes for presenting and interacting with a document:

### File

In File mode, we render each page of the PDF to a `<canvas>` element, the layer on elements with selectable/searchable text, annotations, and pending redactions. Any saved redactions are baked into the PDF file. In File mode, the document can be zoomed to a scale factor, or a fit factor.

### Text

In Text mode, we render each page of OCR-generated text from a PDF.

### Grid

In Grid mode, we render thumbnail images for each page of the PDF. Clicking on a page will navigate to the page in File mode.

### Notes

In Notes mode, we render just the document's annotations in a list.

### Edit and bulk edit

Edit mode reorders, rotates, duplicates and deletes pages; bulk edit does the same from the grid.

## Selection tools

In File mode, editors choose how to select from the page:

- **Text Select** (default) highlights text.
- **Rectangle Select** draws a box, which can be moved and resized with its handles. Touch screens only offer Text Select.

Either selection opens the same popup (`SelectionToolbar`), which turns it into a note or a redaction.

- **Notes** open their form on the page right away. An existing note's Edit button switches its card to the same form.
- **Redactions** stay unsaved on a stack in `ViewerState` until applied from the bar under the toolbar. Undo removes the last selection's redactions together. Applying reprocesses the document to burn them into the PDF and rerun OCR without the redacted text.

## Navigation

Navigating the viewer is done through URL, which ensures viewer state flows one way, and that viewer states are linkable.
