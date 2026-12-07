<script lang="ts">
  import type { Document, Note } from "$lib/api/types";

  import { _ } from "svelte-i18n";
  import { Note16, Note24 } from "svelte-octicons";

  import Button from "$lib/components/common/Button.svelte";
  import Empty from "$lib/components/common/Empty.svelte";
  import SidebarGroup from "$lib/components/sidebar/SidebarGroup.svelte";
  import NavItem from "$lib/components/common/NavItem.svelte";

  import { canonicalUrl, pageUrl } from "$lib/api/documents";
  import { noteUrl, isPageLevel } from "$lib/api/notes";
  import { getViewerState } from "$lib/state/viewer.svelte";

  interface Props {
    document: Document;
    notes: Note[];
  }

  let { document, notes }: Props = $props();

  const viewer = getViewerState();
  let annotate = $derived(canonicalUrl(document).href);
</script>

<SidebarGroup name="notes">
  {#snippet title()}
    <NavItem>
      {#snippet start()}
        <Note16 />
      {/snippet}
      {$_("sidebar.toc.notes")}
    </NavItem>
  {/snippet}

  <ol class="notes">
    {#each notes as note}
      {@const href = isPageLevel(note)
        ? pageUrl(document, note.page_number + 1).href
        : noteUrl(document, note).href}
      <li>
        <NavItem {href} small>
          <span class="note_title">{note.title}</span>
          {#snippet start()}
            <span class="page_number">
              {$_("sidebar.toc.pageAbbrev")}
              {note.page_number + 1}
            </span>
          {/snippet}
        </NavItem>
      </li>
    {:else}
      <Empty>
        <Note24 />
        <p>{$_("notes.empty")}</p>
        {#if document.edit_access}
          <Button
            ghost
            mode="primary"
            href={annotate}
            onclick={() => viewer.setTool("rectangle")}
          >
            {$_("notes.cta")}
          </Button>
        {/if}
      </Empty>
    {/each}
  </ol>
</SidebarGroup>

<style>
  ol {
    list-style: none;
    padding: 0;
    margin-bottom: 1rem;
  }

  span.page_number {
    color: var(--gray-4);
    font-size: var(--font-sm);
  }

  .note_title {
    flex: 1 1 auto;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
