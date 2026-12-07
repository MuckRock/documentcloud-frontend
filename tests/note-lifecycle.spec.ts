import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/fixtures";
import {
  chooseAreaTool,
  drawBox,
  expectPdfRendered,
  uniqueTitle,
} from "./helpers/documents";

// The note lifecycle on the document viewer: create a note by drawing on the
// page, edit it, change its access, then delete it. Note CRUD happens via
// direct browser→API calls, so each step is verified from that call's response.
// The `processedDoc` fixture supplies and deletes the document.

/**
 * Open the (single) existing note by clicking its margin tab, then choose Edit
 * on its card, retrying until the edit form appears (the handlers only fire
 * once the viewer has hydrated). Returns the note form locator.
 */
async function openNoteForEditing(page: Page, viewerUrl: string) {
  await page.goto(viewerUrl);
  const noteCard = page.locator(".note.card");
  const noteForm = noteCard.locator("form");
  await expect(async () => {
    await page.locator("a.note-tab").first().click();
    await noteCard
      .getByRole("button", { name: "Edit", exact: true })
      .click({ timeout: 2_000 });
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
  await page.goto(viewerUrl);
  await expectPdfRendered(page);

  // Draw a box on the first page with the area tool, then choose Annotate from
  // the selection popup to open the new-note form.
  const noteForm = page.locator(".note.card form");
  const layer = await chooseAreaTool(page);
  await expect(async () => {
    await drawBox(page, layer);
    await page
      .getByRole("button", { name: "Annotate", exact: true })
      .click({ timeout: 2_000 });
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
  // Reload fresh so no pending invalidation resets the form.
  let form = await openNoteForEditing(page, viewerUrl);
  await form.locator('input[name="title"]').fill(editedNoteTitle);
  const editResponse = page.waitForResponse(
    (r) =>
      r.url().includes(`/notes/${note.id}/`) &&
      r.request().method() === "PATCH",
  );
  await form.getByRole("button", { name: "Save", exact: true }).click();
  expect((await (await editResponse).json()).title).toBe(editedNoteTitle);

  // --- CHANGE ACCESS ----------------------------------------------------
  form = await openNoteForEditing(page, viewerUrl);
  await form.locator('label[for="public"]').click();
  const accessResponse = page.waitForResponse(
    (r) =>
      r.url().includes(`/notes/${note.id}/`) &&
      r.request().method() === "PATCH",
  );
  await form.getByRole("button", { name: "Save", exact: true }).click();
  expect((await (await accessResponse).json()).access).toBe("public");

  // --- DELETE -----------------------------------------------------------
  form = await openNoteForEditing(page, viewerUrl);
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
