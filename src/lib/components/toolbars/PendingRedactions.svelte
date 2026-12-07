<!-- @component
Floating bar for unsaved redactions: undo, discard, or apply them.
Renders nothing while there are none, but stays mounted: it owns the leave warning.

Must be a child of a ViewerContext
-->

<script lang="ts">
  import { beforeNavigate } from "$app/navigation";

  import { _ } from "svelte-i18n";
  import { fly } from "svelte/transition";
  import { Check16, EyeClosed16, Undo16, X16 } from "svelte-octicons";

  import Button from "$lib/components/common/Button.svelte";
  import ConfirmRedaction from "$lib/components/forms/ConfirmRedaction.svelte";
  import Portal from "$lib/components/layouts/Portal.svelte";
  import Modal from "$lib/components/layouts/Modal.svelte";

  import { remToPx } from "$lib/utils/layout";
  import { getViewerState } from "$lib/state/viewer.svelte";

  const viewer = getViewerState();
  let document = $derived(viewer.document!);

  let width: number = $state(800);
  let confirmOpen = $state(false);

  let showLabels = $derived(width > remToPx(28));

  function onDiscard() {
    if (confirm($_("redact.cancelWarning"))) {
      viewer.clearRedactions();
    }
  }

  // Mode and hash changes keep the stack; only leaving the document loses it.
  beforeNavigate(({ from, to, willUnload, cancel }) => {
    if (viewer.redactions.length === 0) return;
    // The browser shows its own prompt when a cancelled navigation would unload the page.
    if (willUnload) return cancel();
    if (from?.url.pathname === to?.url.pathname) return;
    if (!confirm($_("redact.leaveWarning"))) return cancel();
    viewer.clearRedactions();
  });
</script>

{#if viewer.redactions.length > 0}
  <div
    class="pending-redactions"
    role="region"
    aria-label={$_("redact.title")}
    bind:clientWidth={width}
    transition:fly={{ duration: 150, y: -8 }}
  >
    <span class="count">
      <EyeClosed16 />
      {$_("redact.pending", { values: { n: viewer.redactions.length } })}
    </span>
    <Button
      ghost
      size="small"
      minW={false}
      title={$_("redact.undo")}
      onclick={viewer.undoRedactions}
    >
      <Undo16 />
      {#if showLabels}{$_("redact.undo")}{/if}
    </Button>
    <Button
      ghost
      size="small"
      mode="danger"
      minW={false}
      title={$_("redact.cancel")}
      onclick={onDiscard}
    >
      <X16 />
      {#if showLabels}{$_("redact.cancel")}{/if}
    </Button>
    <Button
      size="small"
      mode="primary"
      minW={false}
      title={$_("redact.apply")}
      onclick={() => (confirmOpen = true)}
    >
      <Check16 />
      {$_("redact.apply")}
    </Button>
  </div>
{/if}

{#if confirmOpen}
  <Portal>
    <Modal onclose={() => (confirmOpen = false)}>
      {#snippet title()}
        <h1>{$_("redact.confirmTitle")}</h1>
      {/snippet}
      <ConfirmRedaction {document} onclose={() => (confirmOpen = false)} />
    </Modal>
  </Portal>
{/if}

<style>
  .pending-redactions {
    position: absolute;
    top: calc(100% + 0.5rem);
    left: 50%;
    translate: -50% 0;
    max-width: calc(100% - 1rem);
    box-sizing: border-box;

    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.25rem 0.25rem 0.25rem 0.75rem;

    background: var(--white);
    border: 1px solid var(--gray-2);
    border-radius: 0.75rem;
    box-shadow: var(--shadow-2);
    white-space: nowrap;
  }

  .count {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    margin-right: 0.5rem;
    font-size: var(--font-sm);
    font-weight: var(--font-semibold);
  }
</style>
