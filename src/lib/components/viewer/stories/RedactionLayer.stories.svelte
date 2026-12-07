<script module lang="ts">
  import { defineMeta } from "@storybook/addon-svelte-csf";
  import RedactionLayer, { pending } from "../RedactionLayer.svelte";
  import ViewerContext from "../ViewerContext.svelte";
  import Flex from "../../common/Flex.svelte";

  import { document } from "@/test/fixtures/documents";
  import redacted from "@/test/fixtures/documents/redactions.json";

  const { Story } = defineMeta({
    title: "Viewer / Redaction Layer",
    component: RedactionLayer,
    parameters: { layout: "centered" },
    render: template,
  });

  const id = String(document.id);

  // Seed saved redactions so the layers have something to display.
  pending.set({ [id]: redacted });
</script>

{#snippet template(args)}
  <ViewerContext {document} notes={[]} loadPdf={false}>
    <Flex class="pages" direction="column" gap={1}>
      {#each redacted as page}
        <div class="page">
          <RedactionLayer {...args} page_number={page.page_number} {id} />
        </div>
      {/each}
    </Flex>
  </ViewerContext>
{/snippet}

<Story name="display redactions" />

<style>
  .page {
    position: relative;
    width: 88ch;
    aspect-ratio: 2 / 3;
    box-shadow: var(--shadow-1);
  }
</style>
