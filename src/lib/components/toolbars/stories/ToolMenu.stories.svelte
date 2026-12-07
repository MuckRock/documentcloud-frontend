<script module lang="ts">
  import { defineMeta } from "@storybook/addon-svelte-csf";
  import ToolMenu from "../ToolMenu.svelte";
  import ViewerContext from "$lib/components/viewer/ViewerContext.svelte";
  import { document } from "@/test/fixtures/documents";

  const { Story } = defineMeta({
    title: "Toolbars / Tool Menu",
    component: ToolMenu,
    parameters: { layout: "centered" },
  });
</script>

<Story name="Default" asChild>
  <ViewerContext {document} notes={[]} loadPdf={false}>
    <ToolMenu />
  </ViewerContext>
</Story>
