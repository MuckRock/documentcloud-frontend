<script module lang="ts">
  import { defineMeta } from "@storybook/addon-svelte-csf";
  import PendingRedactions from "../PendingRedactions.svelte";
  import SeedRedactions from "./SeedRedactions.svelte";
  import ViewerContext from "$lib/components/viewer/ViewerContext.svelte";
  import { document } from "@/test/fixtures/documents";
  import redacted from "@/test/fixtures/documents/redactions.json";

  const { Story } = defineMeta({
    title: "Toolbars / Pending Redactions",
    component: PendingRedactions,
    parameters: { layout: "fullscreen" },
  });
</script>

<!-- The bar floats below its positioned parent, like the viewer's header. -->
<Story name="Default" asChild>
  <ViewerContext {document} notes={[]} loadPdf={false}>
    <SeedRedactions redactions={redacted} />
    <div class="header">
      <PendingRedactions />
    </div>
  </ViewerContext>
</Story>

<Story name="One redaction" asChild>
  <ViewerContext {document} notes={[]} loadPdf={false}>
    <SeedRedactions redactions={redacted.slice(0, 1)} />
    <div class="header">
      <PendingRedactions />
    </div>
  </ViewerContext>
</Story>

<style>
  .header {
    position: relative;
    height: 2.5rem;
    background: var(--white);
    border-bottom: 1px solid var(--gray-2);
  }
</style>
