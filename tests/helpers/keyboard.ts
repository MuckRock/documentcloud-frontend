import type { Locator, Page } from "@playwright/test";

import { expect } from "@playwright/test";

// None of these call `.focus()`, which also works on elements a keyboard user
// can't reach. Only `tabTo` moves focus, and it does so by pressing Tab.

/** Enough Tab presses to reach any control from the top of a page. */
export const FROM_PAGE_TOP = 150;

/** Press a key on an element, failing unless it already has focus. */
export async function press(target: Locator, key: string): Promise<void> {
  await expect(target).toBeFocused();
  await target.page().keyboard.press(key);
}

/**
 * Replace a text field's value with keystrokes, failing unless it already has
 * focus.
 */
export async function typeInto(field: Locator, value: string): Promise<void> {
  await press(field, "ControlOrMeta+a");
  await field.page().keyboard.type(value);
  await expect(field).toHaveValue(value);
}

/**
 * Press Tab (or Shift+Tab, with `back`) until `target` has focus, failing if it
 * takes more than `max` presses. Starts from whatever is focused now, and does
 * nothing if that is already the target.
 */
export async function tabTo(
  page: Page,
  target: Locator,
  { max = 10, back = false }: { max?: number; back?: boolean } = {},
): Promise<void> {
  const isFocused = () =>
    target.evaluate((el) => el === el.ownerDocument.activeElement);

  if (await isFocused()) return;
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(back ? "Shift+Tab" : "Tab");
    if (await isFocused()) return;
  }
  await expect(target, `not reached in ${max} Tab presses`).toBeFocused();
}

/** Tab to an access-level radio group and arrow from "private" to "public". */
export async function choosePublicAccess(form: Locator): Promise<void> {
  const page = form.page();
  const privateOption = form.locator('input[name="access"][value="private"]');
  const publicOption = form.locator('input[name="access"][value="public"]');
  await expect(privateOption).toBeChecked();

  // private → organization → public
  await tabTo(page, privateOption);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(publicOption).toBeChecked();
  await expect(publicOption).toBeFocused();
  // The radios are visually hidden, so their container shows the focus.
  await expect(
    form.locator(".option", { has: page.locator('[value="public"]') }),
  ).toHaveCSS("outline-style", "solid");
}
