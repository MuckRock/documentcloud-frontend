<!-- @component
Renders a page's notes, the open note's card, and the form for a new note.
New note boxes come from the selection tools via `viewer.newNote`.

Only one note can be added/edited at a time.

Must be a child of a ViewerContext
-->
<script lang="ts">
  import type { BBox, Maybe, Note as NoteType, Nullable } from "$lib/api/types";

  import { invalidate, goto } from "$app/navigation";

  import { fly } from "svelte/transition";

  import Note from "../notes/Note.svelte";
  import EditNote from "../forms/EditNote.svelte";
  import NoteTab from "./NoteTab.svelte";

  import { width, height, isPageLevel, noteHashUrl } from "$lib/api/notes";
  import { getViewerState } from "$lib/state/viewer.svelte";
  import { getNotes, getViewerHref } from "$lib/utils/viewer";
  import Tooltip from "../common/Tooltip.svelte";

  interface Props {
    scale?: number;
    page_number: number; // zero-indexed
  }

  let { scale = 1.5, page_number }: Props = $props();

  const viewer = getViewerState();

  let document = $derived(viewer.document!);
  let notes = $derived(
    getNotes(viewer.notes)[page_number]?.filter((note) => !isPageLevel(note)) ??
      [],
  );
  // Page-level notes show above the page, not in a card.
  let openNote = $derived(
    viewer.currentNote &&
      !viewer.newNote &&
      !isPageLevel(viewer.currentNote) &&
      viewer.currentNote.page_number === page_number
      ? viewer.currentNote
      : null,
  );
  let editing = $derived(
    openNote !== null && viewer.editingNoteId === openNote.id,
  );

  function getNoteId(note: NoteType) {
    return noteHashUrl(note).split("#")[1];
  }

  function positionNote(note: BBox, offset: number) {
    const isLastPage = page_number + 1 === document.page_count;
    if (isLastPage && note.y2 > 0.5) {
      return `bottom: calc(calc(100% - ${note.y1 * 100}%) + ${offset}rem);`;
    } else {
      return `top: calc(${note.y2 * 100}% + ${offset}rem);`;
    }
  }

  function selectNote(e: MouseEvent, note: NoteType) {
    const target = e.target as HTMLAnchorElement;
    const href =
      target?.href ||
      getViewerHref({ document, note, mode: viewer.mode, embed: viewer.embed });
    viewer.currentNote = note;
    viewer.newNote = null;
    viewer.editingNoteId = null;
    goto(href);
  }

  function closeNote() {
    viewer.newNote = null;
    viewer.currentNote = null;
    viewer.editingNoteId = null;
    const href = getViewerHref({
      document,
      mode: viewer.mode,
      embed: viewer.embed,
    });
    goto(href);
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key !== "Escape") return;
    if (viewer.newNote?.page_number === page_number || openNote) closeNote();
  }

  function onEditNoteSuccess(
    note: Maybe<Nullable<NoteType>>,
    oldNote: Maybe<Nullable<NoteType>>,
  ) {
    viewer.replaceNote(note ?? undefined, oldNote);
    // The refetched notes replace the optimistic update.
    invalidate(`document:${document.id}`);
  }
</script>

<svelte:window {onkeydown} />

<div class="notes">
  {#each notes as note (note.id)}
    <a
      id={getNoteId(note)}
      class="note-tab"
      href={getViewerHref({
        document,
        note,
        mode: viewer.mode,
        embed: viewer.embed,
      })}
      title={note.title}
      style:top="calc({note.y1} * 100%)"
      onclick={(e) => selectNote(e, note)}
    >
      <Tooltip caption={note.title}><NoteTab access={note.access} /></Tooltip>
    </a>
    <a
      href={getViewerHref({
        document,
        note,
        mode: viewer.mode,
        embed: viewer.embed,
      })}
      class="note-highlight {note.access}"
      class:active={viewer.currentNote?.id === note.id}
      title={note.title}
      style:top="{note.y1 * 100}%"
      style:left="{note.x1 * 100}%"
      style:width="{width(note) * 100}%"
      style:height="{height(note) * 100}%"
      onclick={(e) => selectNote(e, note)}
    >
      {note.title}
    </a>
  {/each}

  {#if openNote}
    <div
      class="note card pin-x"
      style={positionNote(openNote, 1.5)}
      transition:fly={{ duration: 250, y: "-1.1rem" }}
    >
      {#if editing}
        <EditNote
          note={openNote}
          {document}
          {page_number}
          onclose={closeNote}
          onsuccess={(note) => onEditNoteSuccess(note, openNote)}
        />
      {:else}
        {#key openNote.id}
          <Note
            note={openNote}
            showExcerpt={false}
            {scale}
            onclose={closeNote}
          />
        {/key}
      {/if}
    </div>
  {/if}

  {#if viewer.newNote && viewer.newNote.page_number === page_number}
    <div
      class="box {viewer.newNote.access}"
      style:top="{viewer.newNote.y1 * 100}%"
      style:left="{viewer.newNote.x1 * 100}%"
      style:width="{width(viewer.newNote) * 100}%"
      style:height="{height(viewer.newNote) * 100}%"
    ></div>

    <div
      class="note card pin-x"
      style={positionNote(viewer.newNote, 1.5)}
      transition:fly={{ duration: 250, y: "-1.1rem" }}
    >
      <EditNote
        {document}
        note={viewer.newNote}
        onclose={closeNote}
        onsuccess={(note) => onEditNoteSuccess(note, undefined)}
      />
    </div>
  {/if}
</div>

<style>
  .notes {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 100%;
    pointer-events: none;
  }

  .notes :global(*) {
    pointer-events: all;
  }

  .note-tab {
    left: -3rem;
    position: absolute;
    pointer-events: all;

    scroll-margin-top: 6rem;
  }

  .note {
    position: absolute;
    left: -1.5rem;
    width: 44rem;
    z-index: var(--z-note);
    background: var(--white);
    border: 1px solid var(--gray-2);
    box-shadow: var(--shadow-2);
  }

  .card {
    padding: 1rem;
  }

  .box {
    position: absolute;
    border: 4px solid transparent;
    border-color: color-mix(in srgb, var(--note-private), var(--gray-4));
    background: var(--note-private);
    opacity: 0.75;
    mix-blend-mode: multiply;
    pointer-events: stroke;
    padding: 0.5rem;
    border-radius: 0.125rem;
  }

  .box.public {
    border-color: color-mix(in srgb, var(--note-public), var(--gray-4));
    background: var(--note-public);
  }

  .box.organization {
    border-color: color-mix(in srgb, var(--note-org), var(--gray-4));
    background: var(--note-org);
  }

  .box.private {
    border-color: color-mix(in srgb, var(--note-private), var(--gray-4));
    background: var(--note-private);
  }

  a.note-highlight {
    border: 4px solid transparent;
    border-radius: 0.125rem;
    color: transparent;
    position: absolute;
    opacity: 0.5;
    pointer-events: all;
    mix-blend-mode: multiply;
    pointer-events: none;
  }

  a.note-highlight.public {
    background-color: var(--note-public);
    &.active {
      border-color: color-mix(in srgb, var(--yellow-3), var(--gray-4));
    }
  }

  a.note-highlight.private {
    background-color: var(--note-private);
    &.active {
      border-color: color-mix(in srgb, var(--note-private), var(--gray-4));
    }
  }

  a.note-highlight.organization {
    background-color: var(--note-org);
    &.active {
      border-color: color-mix(in srgb, var(--note-org), var(--gray-4));
    }
  }
</style>
