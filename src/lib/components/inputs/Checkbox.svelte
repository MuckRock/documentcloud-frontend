<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";

  import { Check16, Dash16 } from "svelte-octicons";

  interface Props extends HTMLInputAttributes {
    name?: undefined | string;
    disabled?: boolean;
    value?: boolean;
    defaultValue?: boolean;
    indeterminate?: boolean;
    label?: string;
    sronly?: boolean;
  }

  let {
    name = undefined,
    disabled = false,
    value = $bindable(false),
    defaultValue = undefined,
    indeterminate = $bindable(false),
    label = "",
    sronly = false,
    ...rest
  }: Props = $props();
</script>

<label>
  <input
    {...rest}
    type="checkbox"
    {name}
    {disabled}
    defaultChecked={defaultValue}
    bind:checked={value}
    bind:indeterminate
  />
  <span>
    {#if value}
      <Check16 />
    {:else if indeterminate}
      <Dash16 />
    {/if}
  </span>
  {#if sronly}
    <span class="sr-only">{label}</span>
  {:else}
    {label}
  {/if}
</label>

<style>
  label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  input {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    border: 0;
  }

  span {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 1.25rem;
    border: solid 1px var(--gray-4, #5c717c);
    border-radius: 0.25rem;
    cursor: pointer;
    flex-shrink: 0;
    transition:
      box-shadow 0.2s ease,
      border 0.2s ease;
    user-select: none;
    width: 1.25em;
    box-sizing: border-box;
    background: var(--white, #ffffff);
    fill: var(--white, #ffffff);
  }

  span:hover {
    border: solid 1px var(--primary, #4294f0);
  }

  input:focus + span {
    box-shadow: 0 0 0 2px var(--blue-2, #b5ceed);
  }

  input:checked + span,
  input:indeterminate + span {
    background: var(--blue-3, #4294f0);
    border: solid 1px var(--blue-4, #1367d0);
  }

  input:checked:focus + span {
    border: solid 1px var(--blue-4, #1367d0);
  }

  input:disabled + span {
    background: var(--gray-3, #99a8b3);
    cursor: default;
  }

  input:disabled + span:hover {
    border: solid 1px var(--gray-4, #5c717c);
  }

  input:checked:disabled + span {
    background: var(--gray-3, #99a8b3);
    border: solid 1px var(--gray-4, #5c717c);
  }

  input:checked:disabled + span:hover {
    border: solid 1px var(--gray-4, #5c717c);
  }
</style>
