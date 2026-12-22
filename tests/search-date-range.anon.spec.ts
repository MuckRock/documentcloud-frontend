import { test, expect, type Page } from "@playwright/test";

import { FROM_PAGE_TOP, press, tabTo } from "./helpers/keyboard";

// Regression coverage for #1312: date-range searches must reach Solr as a
// working filter. Two things are required and both regressed before:
//   1. Bare YYYY-MM-DD bounds need `T00:00:00Z` / `T23:59:59Z` time suffixes.
//   2. The colons in those timestamps must be escaped (`T00\:00\:00Z`) or Solr
//      silently drops the whole range clause and returns every document.
// These run logged out against the public document list, which renders the
// same search editor.

/** Read the current `q` search param from the page URL. */
function currentQuery(page: Page): string {
  return new URL(page.url()).searchParams.get("q") ?? "";
}

/**
 * Open the search editor on the document list and focus it, by clicking or, with
 * `keyboard`, by tabbing.
 */
async function focusSearchEditor(page: Page, { keyboard = false } = {}) {
  await page.goto("/documents/");
  // ProseMirror mounts its contenteditable as a `.ProseMirror` child, but only
  // after the page hydrates and the document list finishes loading. That can
  // take well over the default 5s on a cold start (especially headed), so give
  // the mount explicit headroom.
  const editor = page.locator(".prosemirror-editor .ProseMirror");
  await expect(editor).toBeVisible({ timeout: 15_000 });
  if (keyboard) await tabTo(page, editor, { max: FROM_PAGE_TOP });
  else await editor.click();
  return editor;
}

/** Type a field name and press Enter to drop into its range builder. */
async function openRangeBuilder(page: Page, field: string) {
  const editor = page.locator(".prosemirror-editor .ProseMirror");
  await expect(editor).toBeFocused();
  // The autocomplete plugin needs real keystrokes to detect the field trigger.
  await page.keyboard.type(field);
  // The field-suggestion dropdown should appear with the typed field.
  await expect(page.locator(".search-autocomplete")).toBeVisible();
  // Enter selects the highlighted field suggestion and enters the range stage.
  await page.keyboard.press("Enter");
  await expect(page.locator(".search-ac-range")).toBeVisible();
}

test("custom date range builder produces an escaped, filtering query", async ({
  page,
}) => {
  await focusSearchEditor(page);
  await openRangeBuilder(page, "created_at");

  // An impossible past range: a working filter returns zero documents, while a
  // dropped clause (the bug) returns the entire public corpus.
  const builder = page.locator(".search-ac-range");
  await builder.locator('input[id$="-start"]').fill("1900-01-01");
  await builder.locator('input[id$="-end"]').fill("1900-12-31");

  // Capture the search API call the auto-submit triggers. Match on the
  // `created_at` field so we don't accidentally grab the document list's
  // initial empty-`q` load search, which can fire late on a cold start.
  const searchResponse = page.waitForResponse(
    (r) =>
      r.url().includes("/api/documents/search/?") &&
      r.url().includes("created_at"),
  );

  // The range section's Insert button is the second one in the dropdown.
  await builder.locator(".search-ac-insert-btn").nth(1).click();

  // Colons must be escaped in the serialized query.
  await page.waitForURL((url) =>
    (url.searchParams.get("q") ?? "").includes("created_at:["),
  );
  expect(currentQuery(page)).toContain(
    "created_at:[1900-01-01T00\\:00\\:00Z TO 1900-12-31T23\\:59\\:59Z]",
  );

  // And Solr actually applies the filter: nothing exists in 1900.
  const resp = await searchResponse;
  expect(resp.status()).toBe(200);
  const body = await resp.json();
  expect(decodeURIComponent(resp.url())).toContain("1900-01-01T00\\:00\\:00Z");
  expect(body.count).toBe(0);
});

test("fixed single day becomes an escaped, day-spanning range", async ({
  page,
}) => {
  await focusSearchEditor(page);
  await openRangeBuilder(page, "created_at");

  const builder = page.locator(".search-ac-range");
  await builder.locator('input[id$="-fixed"]').fill("2024-06-15");

  // The Fixed section's Insert button is the first one in the dropdown.
  await builder.locator(".search-ac-insert-btn").nth(0).click();

  await page.waitForURL((url) =>
    (url.searchParams.get("q") ?? "").includes("created_at:["),
  );
  // A single day must span the whole day (not match only midnight UTC), with
  // escaped colons.
  expect(currentQuery(page)).toContain(
    "created_at:[2024-06-15T00\\:00\\:00Z TO 2024-06-15T23\\:59\\:59Z]",
  );
});

test("date ranges can be entered from the keyboard", async ({ page }) => {
  await focusSearchEditor(page, { keyboard: true });
  await openRangeBuilder(page, "created_at");

  // Date inputs take digits in the browser's locale order; Playwright's
  // default is en-US.
  const builder = page.locator(".search-ac-range");
  const start = builder.locator('input[id$="-start"]');
  const end = builder.locator('input[id$="-end"]');
  await tabTo(page, start, { max: 20 });
  await page.keyboard.type("01011900");
  await expect(start).toHaveValue("1900-01-01");
  await tabTo(page, end, { max: 3 });
  await page.keyboard.type("12311900");
  await expect(end).toHaveValue("1900-12-31");
  await page.keyboard.press("Enter");

  await page.waitForURL((url) =>
    (url.searchParams.get("q") ?? "").includes("created_at:["),
  );
  expect(currentQuery(page)).toContain(
    "created_at:[1900-01-01T00\\:00\\:00Z TO 1900-12-31T23\\:59\\:59Z]",
  );
});

test("a fixed date can be entered from the keyboard", async ({ page }) => {
  await focusSearchEditor(page, { keyboard: true });
  await openRangeBuilder(page, "created_at");

  const fixed = page.locator('.search-ac-range input[id$="-fixed"]');
  await tabTo(page, fixed, { max: 2 });
  await page.keyboard.type("06152024");
  await expect(fixed).toHaveValue("2024-06-15");
  await press(fixed, "Enter");

  await page.waitForURL((url) =>
    (url.searchParams.get("q") ?? "").includes("created_at:["),
  );
  expect(currentQuery(page)).toContain(
    "created_at:[2024-06-15T00\\:00\\:00Z TO 2024-06-15T23\\:59\\:59Z]",
  );
});

for (const key of ["Enter", "Space"]) {
  test(`${key} activates the range builder's Insert buttons`, async ({
    page,
  }) => {
    const insertButton = page.locator(".search-ac-range .search-ac-insert-btn");

    await focusSearchEditor(page, { keyboard: true });
    await openRangeBuilder(page, "created_at");
    await tabTo(page, page.locator('.search-ac-range input[id$="-fixed"]'), {
      max: 2,
    });
    await page.keyboard.type("06152024");
    await tabTo(page, insertButton.first(), { max: 3 });
    await page.keyboard.press(key);
    await expect.poll(() => currentQuery(page)).toContain("2024-06-15T00");

    await focusSearchEditor(page, { keyboard: true });
    await openRangeBuilder(page, "created_at");
    await tabTo(page, page.locator('.search-ac-range input[id$="-end"]'), {
      max: 20,
    });
    await page.keyboard.type("12311900");
    await tabTo(page, insertButton.last(), { max: 3 });
    await page.keyboard.press(key);
    await expect
      .poll(() => currentQuery(page))
      .toContain("[* TO 1900-12-31T23");
  });
}

test("clicking a range shortcut inserts it", async ({ page }) => {
  await focusSearchEditor(page);
  await openRangeBuilder(page, "created_at");

  // Focusing an input first moves focus out of the editor.
  await page.locator('.search-ac-range input[id$="-fixed"]').click();
  await page.locator(".search-ac-range").getByRole("option").first().click();

  await expect.poll(() => currentQuery(page)).toContain("created_at:[");
  await expect(page.locator(".search-ac-range")).toBeHidden();
});

test("a bare-date range loaded from the URL is normalized on submit", async ({
  page,
}) => {
  // Simulates a pasted query or saved search with bare dates (the original
  // report). The editor deserializes it, and re-submitting must emit escaped
  // timestamps.
  await page.goto("/documents/?q=created_at:[2024-01-01 TO 2024-01-31]");

  const editor = page.locator(".prosemirror-editor");
  await expect(editor).toBeVisible();
  // The deserialized range renders as an atom inside the editor.
  await expect(editor.getByText(/created_at/)).toBeVisible();

  await editor.click();
  await page.keyboard.press("Enter");

  await page.waitForURL((url) =>
    (url.searchParams.get("q") ?? "").includes("T00\\:00\\:00Z"),
  );
  expect(currentQuery(page)).toContain(
    "created_at:[2024-01-01T00\\:00\\:00Z TO 2024-01-31T23\\:59\\:59Z]",
  );
});
