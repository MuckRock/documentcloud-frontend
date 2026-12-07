<!-- @component
Must be a child of a ViewerContext
 -->

<script lang="ts">
  import type { ReadMode, ViewerMode, WriteMode } from "$lib/api/types";

  import { page } from "$app/state";

  import { _ } from "svelte-i18n";
  import {
    Pencil16,
    File16,
    Typography16,
    Apps16,
    Note16,
    ChevronDown12,
    Search16,
    ThreeBars16,
  } from "svelte-octicons";

  import Button from "$lib/components/common/Button.svelte";
  import Dropdown from "$lib/components/common/Dropdown.svelte";
  import Flex from "$lib/components/common/Flex.svelte";
  import Menu from "$lib/components/common/Menu.svelte";
  import MenuItem from "$lib/components/common/MenuItem.svelte";
  import PageToolbar from "$lib/components/toolbars/PageToolbar.svelte";
  import Search from "$lib/components/forms/Search.svelte";
  import NavItem from "$lib/components/common/NavItem.svelte";
  import Tab from "$lib/components/common/Tab.svelte";
  import ToolMenu from "$lib/components/toolbars/ToolMenu.svelte";

  import { remToPx } from "$lib/utils/layout";
  import { getQuery } from "$lib/utils/search";
  import { getViewerHref } from "$lib/utils/viewer";
  import { getViewerState } from "$lib/state/viewer.svelte";

  let { query = getQuery(page.url, "q") } = $props();

  let width: number = $state(800);

  const viewer = getViewerState();

  const readModeTabs: Map<ReadMode, string> = new Map([
    ["document", $_("mode.document")],
    ["text", $_("mode.text")],
    ["grid", $_("mode.grid")],
    ["notes", $_("mode.notes")],
  ]);

  const readModeDropdownItems: Map<ReadMode, string> = new Map([
    ["document", $_("mode.document")],
    ["text", $_("mode.text")],
    ["grid", $_("mode.grid")],
    ["notes", $_("mode.notes")],
    ["search", $_("mode.search")],
  ]);

  const writeModes: Map<WriteMode, string> = new Map([
    ["edit", $_("mode.editing")],
  ]);

  const icons = {
    document: File16,
    text: Typography16,
    grid: Apps16,
    notes: Note16,
    edit: Pencil16,
    search: Search16,
  };

  let document = $derived(viewer.document!);
  let canWrite = $derived(!viewer.embed && document.edit_access);
  let BREAKPOINTS = $derived({
    MENU: width > remToPx(56),
    SEARCH_MENU: width < remToPx(32),
    COMPACT_MENU: width < remToPx(20),
  });

  let current = $derived(
    Array.from(readModeDropdownItems ?? []).find(
      ([value]) => value === viewer.mode,
    )?.[1],
  );

  // If the user is in grid mode, the edit button opens bulk edit.
  function getMode(mode: ViewerMode): ViewerMode {
    if (mode === "edit" && viewer.mode === "grid") return "bulk";
    return mode;
  }
</script>

<PageToolbar bind:width>
  {#snippet left()}
    {#if BREAKPOINTS.MENU}
      <div class="tabs" role="tablist">
        {#each readModeTabs.entries() as [value, name]}
          <Tab
            active={viewer.mode === value}
            href={getViewerHref({
              document,
              mode: value,
              embed: viewer.embed,
              query,
            })}
          >
            {@const TabIcon = icons[value]}
            {#if TabIcon}
              <TabIcon />
            {/if}
            {name}
          </Tab>
        {/each}
      </div>
    {:else}
      <div class="menus">
        <Dropdown position="bottom-start">
          {#snippet anchor()}
            <NavItem>
              {#snippet start()}
                {@const CurrentModeIcon = icons[viewer.mode]}
                {#if CurrentModeIcon && !BREAKPOINTS.COMPACT_MENU}
                  <CurrentModeIcon />
                {/if}
              {/snippet}
              {current}
              {#snippet end()}
                <ChevronDown12 />
              {/snippet}
            </NavItem>
          {/snippet}
          {#snippet inner({ close })}
            <Menu>
              {#each readModeDropdownItems.entries() as [value, name]}
                <MenuItem
                  selected={viewer.mode === value}
                  href={getViewerHref({
                    document,
                    mode: value,
                    embed: viewer.embed,
                    query,
                  })}
                  preserveQS
                  onclick={close}
                >
                  {@const ReadModeIcon = icons[value]}
                  {#if ReadModeIcon}
                    {#snippet icon()}<ReadModeIcon />{/snippet}
                  {/if}
                  {name}
                </MenuItem>
              {/each}
            </Menu>
          {/snippet}
        </Dropdown>
        {#if canWrite}
          <Dropdown position="bottom-start">
            {#snippet anchor()}
              <NavItem>
                {#snippet start()}
                  {#if !BREAKPOINTS.COMPACT_MENU}
                    <ThreeBars16 />
                  {/if}
                {/snippet}
                {$_("mode.modify")}
                {#snippet end()}
                  <ChevronDown12 />
                {/snippet}
              </NavItem>
            {/snippet}
            {#snippet inner({ close })}
              <Menu>
                {#each writeModes.entries() as [value, name]}
                  <MenuItem
                    href={getViewerHref({
                      document,
                      mode: getMode(value),
                      embed: viewer.embed,
                      query,
                    })}
                    onclick={close}
                  >
                    {name}
                  </MenuItem>
                {/each}
              </Menu>
            {/snippet}
          </Dropdown>
        {/if}
      </div>
    {/if}
  {/snippet}
  {#snippet right()}
    <Flex justify="end" align="center">
      {#if canWrite && viewer.canDrawBoxes && viewer.mode === "document"}
        <ToolMenu />
      {/if}
      {#if BREAKPOINTS.MENU && canWrite}
        {#each writeModes as [value, name]}
          <Button
            ghost
            minW={false}
            href={getViewerHref({
              document,
              mode: getMode(value),
              embed: viewer.embed,
              query,
            })}
          >
            {@const WriteModeIcon = icons[value]}
            {#if WriteModeIcon}
              <span class="icon"><WriteModeIcon /></span>
            {/if}
            {name}
          </Button>
        {/each}
      {/if}
      {#if BREAKPOINTS.SEARCH_MENU}
        <Dropdown position="bottom-end">
          {#snippet anchor()}
            <Button minW={false} ghost>
              <Search16 />
              {$_("common.search")}
            </Button>
          {/snippet}
          {#snippet inner()}
            <Menu>
              <Search name="q" {query} otherParams={{ mode: "search" }} />
            </Menu>
          {/snippet}
        </Dropdown>
      {:else}
        <Search name="q" {query} otherParams={{ mode: "search" }} />
      {/if}
    </Flex>
  {/snippet}
</PageToolbar>

<style>
  .tabs {
    display: flex;
    padding: 0 1rem;
  }

  .menus {
    white-space: nowrap;
  }

  .icon {
    flex: 0 0 auto;
    display: inline-flex;
  }
</style>
