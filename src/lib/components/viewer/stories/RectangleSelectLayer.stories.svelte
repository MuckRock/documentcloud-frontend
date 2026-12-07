<script module lang="ts">
  import { defineMeta } from "@storybook/addon-svelte-csf";
  import RectangleSelectLayer from "../RectangleSelectLayer.svelte";
  import ViewerContext from "../ViewerContext.svelte";

  import { document } from "@/test/fixtures/documents";

  const { Story } = defineMeta({
    title: "Viewer / Rectangle Select Layer",
    component: RectangleSelectLayer,
    parameters: { layout: "centered" },
  });
</script>

<!-- Drag on the page to draw a box, then move or resize it with its handles. -->
<Story name="Default" asChild>
  <ViewerContext {document} notes={[]} loadPdf={false}>
    <div class="page">
      <p>
        The Santa Ana winds come down through the mountain passes and blow up to
        one hundred miles an hour.
      </p>
      <RectangleSelectLayer page_number={0} />
    </div>
  </ViewerContext>
</Story>

<style>
  .page {
    position: relative;
    width: 612px;
    height: 792px;
    padding: 3rem;
    box-sizing: border-box;
    background: var(--white);
    box-shadow: var(--shadow-1);
  }
</style>
