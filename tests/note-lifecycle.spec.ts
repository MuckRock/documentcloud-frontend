import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/fixtures";
import { drawBox, expectPdfRendered, uniqueTitle } from "./helpers/documents";
import {
  FROM_PAGE_TOP,
  choosePublicAccess,
  press,
  tabTo,
  typeInto,
} from "./helpers/keyboard";

// The note lifecycle on the document viewer: create a note by drawing on the
// page, edit it, change its access, then delete it. Note CRUD happens via
// direct browser→API calls, so each step is verified from that call's response.
// The `processedDoc` fixture supplies and deletes the document.

/**
 * Open the (single) existing note for editing in annotating mode by clicking
 * its margin tab, retrying until the edit form appears (the tab's handler only
 * fires once the viewer has hydrated). Returns the note form locator. With
 * `keyboard`, tabs to it and presses Enter instead.
 */
async function openNoteForEditing(page: Page, { keyboard = false } = {}) {
  const noteForm = page.locator(".note.card form");
  await expect(async () => {
    const tab = page.locator("a.note-tab").first();
    if (keyboard) {
      await tabTo(page, tab, { max: FROM_PAGE_TOP });
      await press(tab, "Enter");
    } else {
      await tab.click();
    }
    await expect(noteForm.locator('input[name="title"]')).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 20_000 });
  return noteForm;
}

test("create → edit → change access → delete a note", async ({
  page,
  processedDoc,
}) => {
  test.setTimeout(180_000);

  const { docApiUrl, viewerUrl } = processedDoc;
  const notesUrl = `${docApiUrl}notes/`;
  const noteTitle = uniqueTitle("E2E note");
  const editedNoteTitle = `${noteTitle} (edited)`;

  // --- CREATE -----------------------------------------------------------
  await page.goto(`${viewerUrl}?mode=annotating`);
  await expectPdfRendered(page);

  // Drag a region on the first page to open the new-note form. The layer's
  // pointer handlers attach on hydration, so retry until the form appears.
  const noteForm = page.locator(".note.card form");
  const layer = page.locator('.notes[role="application"]').first();
  await expect(async () => {
    await drawBox(page, layer);
    await expect(noteForm.locator('input[name="title"]')).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 20_000 });

  await noteForm.locator('input[name="title"]').fill(noteTitle);
  await noteForm
    .locator('textarea[name="content"]')
    .fill("Created by the note e2e test.");

  const createResponse = page.waitForResponse(
    (r) => r.url().endsWith("/notes/") && r.request().method() === "POST",
  );
  await noteForm.getByRole("button", { name: "Save", exact: true }).click();
  const created = await createResponse;
  expect(created.ok()).toBeTruthy();
  const note = await created.json();
  expect(note.id, "create response should include a note id").toBeTruthy();

  // It renders in notes mode.
  await page.goto(`${viewerUrl}?mode=notes`);
  await expect(page.getByText(noteTitle).first()).toBeVisible({
    timeout: 15_000,
  });

  // --- EDIT -------------------------------------------------------------
  // Reload annotating mode fresh so no pending invalidation resets the form.
  await page.goto(`${viewerUrl}?mode=annotating`);
  let form = await openNoteForEditing(page);
  await form.locator('input[name="title"]').fill(editedNoteTitle);
  const editResponse = page.waitForResponse(
    (r) =>
      r.url().includes(`/notes/${note.id}/`) &&
      r.request().method() === "PATCH",
  );
  await form.getByRole("button", { name: "Save", exact: true }).click();
  expect((await (await editResponse).json()).title).toBe(editedNoteTitle);

  // --- CHANGE ACCESS ----------------------------------------------------
  await page.goto(`${viewerUrl}?mode=annotating`);
  form = await openNoteForEditing(page);
  await form.locator('label[for="public"]').click();
  const accessResponse = page.waitForResponse(
    (r) =>
      r.url().includes(`/notes/${note.id}/`) &&
      r.request().method() === "PATCH",
  );
  await form.getByRole("button", { name: "Save", exact: true }).click();
  expect((await (await accessResponse).json()).access).toBe("public");

  // --- DELETE -----------------------------------------------------------
  await page.goto(`${viewerUrl}?mode=annotating`);
  form = await openNoteForEditing(page);
  const deleteResponse = page.waitForResponse(
    (r) =>
      r.url().includes(`/notes/${note.id}/`) &&
      r.request().method() === "DELETE",
  );
  await form.getByRole("button", { name: "Delete", exact: true }).click();
  expect((await deleteResponse).ok()).toBeTruthy();

  // The note list is now empty.
  await expect
    .poll(
      async () => {
        const r = await page.request.get(notesUrl);
        return r.ok() ? (await r.json()).results.length : -1;
      },
      { timeout: 15_000 },
    )
    .toBe(0);
});

test("create → edit → delete a note from the keyboard", async ({
  page,
  processedDoc,
}) => {
  test.setTimeout(180_000);

  const annotateUrl = `${processedDoc.viewerUrl}?mode=annotating`;
  const noteTitle = uniqueTitle("E2E note keyboard");
  const editedNoteTitle = `${noteTitle} (edited)`;

  // --- CREATE -----------------------------------------------------------
  await page.goto(annotateUrl);
  await expectPdfRendered(page);

  // Drawing is pointer-only; the form it opens is not.
  const noteForm = page.locator(".note.card form");
  const titleInput = noteForm.locator('input[name="title"]');
  const layer = page.locator('.notes[role="application"]').first();
  await expect(async () => {
    await drawBox(page, layer);
    await expect(titleInput).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });

  await tabTo(page, titleInput);
  await typeInto(titleInput, noteTitle);
  await tabTo(page, noteForm.locator('textarea[name="content"]'), { max: 1 });
  await page.keyboard.type("Created from the keyboard.");

  const createResponse = page.waitForResponse(
    (r) => r.url().endsWith("/notes/") && r.request().method() === "POST",
  );
  await tabTo(page, titleInput, { max: 1, back: true });
  await press(titleInput, "Enter");
  const created = await createResponse;
  expect(created.ok()).toBeTruthy();
  const note = await created.json();
  expect(note).toMatchObject({
    title: noteTitle,
    content: "Created from the keyboard.",
    access: "private",
  });

  // --- EDIT & CHANGE ACCESS ---------------------------------------------
  // A fresh load, so no pending invalidation resets the form.
  await page.goto(annotateUrl);
  await openNoteForEditing(page, { keyboard: true });
  await tabTo(page, titleInput);
  await typeInto(titleInput, editedNoteTitle);
  await choosePublicAccess(noteForm);
  const editResponse = page.waitForResponse(
    (r) =>
      r.url().includes(`/notes/${note.id}/`) &&
      r.request().method() === "PATCH",
  );
  await page.keyboard.press("Enter");
  expect(await (await editResponse).json()).toMatchObject({
    title: editedNoteTitle,
    access: "public",
  });

  // --- DELETE -----------------------------------------------------------
  await page.goto(annotateUrl);
  await openNoteForEditing(page, { keyboard: true });
  const deleteResponse = page.waitForResponse(
    (r) =>
      r.url().includes(`/notes/${note.id}/`) &&
      r.request().method() === "DELETE",
  );
  const remove = noteForm.getByRole("button", { name: "Delete", exact: true });
  await tabTo(page, remove);
  await press(remove, "Enter");
  expect((await deleteResponse).ok()).toBeTruthy();
});
