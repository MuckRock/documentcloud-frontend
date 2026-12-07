<!-- @component
Switches between the Text Select and Rectangle Select tools.

Must be a child of a ViewerContext
-->
<script lang="ts">
  import type { LucideIcon } from "@lucide/svelte";
  import type { Tool } from "$lib/state/viewer.svelte";

  import { _ } from "svelte-i18n";
  import { SquareDashed, TextCursor } from "@lucide/svelte/icons";

  import { getViewerState } from "$lib/state/viewer.svelte";

  const viewer = getViewerState();

  const tools: [Tool, LucideIcon, string][] = [
    ["text", TextCursor, "tools.text"],
    ["rectangle", SquareDashed, "tools.rectangle"],
  ];

  function choose(tool: Tool) {
    // A selection made with the other tool would keep its popup open.
    window.getSelection()?.removeAllRanges();
    viewer.setTool(tool);
  }
</script>

<div class="tools" role="group" aria-label={$_("tools.label")}>
  {#each tools as [tool, Icon, label]}
    <button
      type="button"
      class="tool"
      aria-pressed={viewer.tool === tool}
      aria-label={$_(label)}
      title={$_(label)}
      onclick={() => choose(tool)}
    >
      <Icon size={16} />
    </button>
  {/each}
</div>

<style>
  .tools {
    display: inline-flex;
    flex: 0 0 auto;
    gap: 0.125rem;
    padding: 0.125rem;
    border-radius: 0.5rem;
    background: var(--gray-1);
  }

  .tool {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0.25rem 0.375rem;
    border: none;
    border-radius: 0.375rem;
    background: transparent;
    color: var(--gray-4);
    cursor: pointer;
  }

  .tool:hover {
    color: var(--gray-5);
    background: var(--gray-2);
  }

  .tool[aria-pressed="true"] {
    color: var(--blue-4);
    background: var(--white);
    box-shadow: var(--shadow-1);
  }

  .tool:focus-visible {
    outline: 2px solid var(--blue-3);
    outline-offset: 1px;
  }
</style>
