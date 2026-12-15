<script lang="ts">
  import { page } from "$app/state";
  import { _ } from "svelte-i18n";
  import Error from "$lib/components/layouts/Error.svelte";
</script>

<Error status={page.status}>
  {#snippet message()}
    <p>
      {#if page.status === 404}
        {$_("notfound.content")}
      {:else if page.error?.kind === "load"}
        {$_("error.loadFailed")}
      {:else}
        {page.error?.message}
      {/if}
    </p>
    {#if page.error?.id}
      <p class="reference">
        {$_("error.reference", {
          values: { id: page.error.id, version: page.error.version ?? "" },
        })}
      </p>
    {/if}
  {/snippet}
</Error>

<style>
  .reference {
    font-size: var(--font-xs);
    color: var(--gray-4);
    font-family: var(--font-mono, monospace);
  }
</style>
