import { test, expect } from "./helpers/fixtures";
import {
  drawBox,
  expectPdfRendered,
  fetchDoc,
  openModalForm,
  waitForProcessed,
} from "./helpers/documents";
import { FROM_PAGE_TOP, press, tabTo } from "./helpers/keyboard";

// Document operations that re-trigger processing: redacting and reprocessing.
// Each test gets a fresh document from the `processedDoc` fixture, which also
// deletes it in teardown.

test("redact a document", async ({ page, processedDoc }) => {
  // Redaction reprocesses the document, so budget for two processing waits.
  test.setTimeout(180_000);
  // Accept the "unsaved redactions" leave prompt if it ever fires.
  page.on("dialog", (dialog) => dialog.accept());

  const { docApiUrl, viewerUrl } = processedDoc;

  // Render first so the redaction layer is sized.
  await page.goto(`${viewerUrl}?mode=redacting`);
  await expectPdfRendered(page);

  // The layer's pointer handlers attach on hydration, so retry the drag until a
  // redaction box actually registers.
  const layer = page.locator('.redactions.active[role="application"]').first();
  await expect(layer).toBeVisible();
  await expect(async () => {
    await drawBox(page, layer);
    await expect(page.locator(".redaction").first()).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });

  // The toolbar "Save" opens a confirmation modal whose form posts to
  // `?/redact`; confirm there.
  const redactForm = page.locator('form[action*="?/redact"]');
  await openModalForm(
    page.getByRole("button", { name: "Save", exact: true }),
    redactForm,
  );
  const redactResponse = page.waitForResponse(
    (r) => r.url().includes("?/redact") && r.request().method() === "POST",
  );
  await redactForm.getByRole("button", { name: "Save", exact: true }).click();
  const redactResult = await redactResponse;
  expect(redactResult.ok()).toBeTruthy();
  // A success result means the drawn box serialized and the API accepted it.
  expect(await redactResult.text()).toContain('"type":"success"');

  // Redacting kicks the document back into processing, so it leaves "success".
  // We don't wait for it to finish: redaction reprocessing errors on the dev
  // backend (infra, not a frontend concern) — submitting the redaction is what's
  // under test.
  await expect
    .poll(async () => (await fetchDoc(page, docApiUrl))?.status, {
      timeout: 30_000,
    })
    .not.toBe("success");
});

test("reprocess a document", async ({ page, processedDoc }) => {
  test.setTimeout(180_000);

  const { docApiUrl, viewerUrl } = processedDoc;

  await page.goto(viewerUrl);

  // Open the Reprocess modal from the sidebar. Identify it by the force-OCR
  // checkbox (the sidebar trigger and the modal's confirm both read
  // "Reprocess").
  const reprocessForm = page.locator('form:has(input[name="force_ocr"])');
  await openModalForm(
    page.getByRole("button", { name: "Reprocess", exact: true }),
    reprocessForm,
  );

  // Confirm with defaults — a plain reprocess (forcing OCR errors on the dev
  // backend). This posts directly to the process API from the browser.
  const processResponse = page.waitForResponse(
    (r) =>
      r.url().includes("/documents/process/") &&
      r.request().method() === "POST",
  );
  await reprocessForm
    .getByRole("button", { name: "Reprocess", exact: true })
    .click();
  expect((await processResponse).ok()).toBeTruthy();

  // Reprocessing cycles the document back through pending to success.
  await waitForProcessed(page.request, docApiUrl);
});

test("modify a document", async ({ page, processedDoc }) => {
  // Saving reprocesses the document.
  test.setTimeout(180_000);

  const { docApiUrl, viewerUrl } = processedDoc;
  await page.goto(`${viewerUrl}?mode=edit`);
  await expectPdfRendered(page);

  const firstPage = page.locator(`[id="document/p1"]`);

  await expect(async () => {
    await firstPage.getByRole("button", { name: "Rotate clockwise" }).click();
    await expect(firstPage.locator(".page-container")).toHaveClass(
      /horizontal/,
    );
  }).toPass({ timeout: 20_000 });

  const modifyResponse = page.waitForResponse(
    (r) => r.url().includes("?/modify") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save" }).click();
  const response = await modifyResponse;

  const request = response.request();
  const field = new URLSearchParams(request.postData() ?? "").get(
    "modifications",
  );
  expect(JSON.parse(field ?? "null")).toEqual([
    { page: "0", modifications: [{ type: "rotate", angle: "cc" }] },
  ]);
  expect(response.ok()).toBeTruthy();
  expect(await response.text()).toContain('"type":"success"');

  // Saving leaves edit mode, and the fixture's single 612x792pt page comes back
  // landscape once reprocessed.
  await expect(page).not.toHaveURL(/mode=edit/);

  // While processing, a reload still shows the saved layout, not the old page spec.
  await page.reload();
  await expect(firstPage.locator(".page-container")).toHaveClass(/horizontal/);

  await expect
    .poll(
      async () => {
        const doc = await (await page.request.get(docApiUrl)).json();
        return doc.status === "success" ? doc.page_spec : doc.status;
      },
      { timeout: 60_000 },
    )
    .toMatch(/^792(\.0+)?x612(\.0+)?:0$/);

  await page.reload();
  await expectPdfRendered(page);
  await expect(firstPage.locator(".page-container")).toHaveClass(/horizontal/);
});

// These stop once the submission is accepted: the tests above cover the
// reprocessing that follows, which is slow.

test("confirm a redaction from the keyboard", async ({
  page,
  processedDoc,
}) => {
  test.setTimeout(180_000);
  page.on("dialog", (dialog) => dialog.accept());

  await page.goto(`${processedDoc.viewerUrl}?mode=redacting`);
  await expectPdfRendered(page);

  // Drawing is pointer-only; the form that confirms it is not.
  const layer = page.locator('.redactions.active[role="application"]').first();
  await expect(async () => {
    await drawBox(page, layer);
    await expect(page.locator(".redaction").first()).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });

  const redactForm = page.locator('form[action*="?/redact"]');
  await openModalForm(
    page.getByRole("button", { name: "Save", exact: true }),
    redactForm,
    { keyboard: true },
  );
  const redactResponse = page.waitForResponse(
    (r) => r.url().includes("?/redact") && r.request().method() === "POST",
  );
  const confirm = redactForm.getByRole("button", { name: "Save", exact: true });
  await tabTo(page, confirm);
  await press(confirm, "Enter");
  expect(await (await redactResponse).text()).toContain('"type":"success"');
});

test("reprocess a document from the keyboard", async ({
  page,
  processedDoc,
}) => {
  test.setTimeout(180_000);

  await page.goto(processedDoc.viewerUrl);
  const forceOcr = page.locator('input[name="force_ocr"]');
  const reprocessForm = page.locator('form:has(input[name="force_ocr"])');
  await openModalForm(
    page.getByRole("button", { name: "Reprocess", exact: true }),
    reprocessForm,
    { keyboard: true },
  );

  // Leave it off: forcing OCR errors on the dev backend.
  await tabTo(page, forceOcr);
  await press(forceOcr, "Space");
  await expect(forceOcr).toBeChecked();
  await page.keyboard.press("Space");
  await expect(forceOcr).not.toBeChecked();

  const processResponse = page.waitForResponse(
    (r) =>
      r.url().includes("/documents/process/") &&
      r.request().method() === "POST",
  );
  await tabTo(
    page,
    reprocessForm.getByRole("button", { name: "Reprocess", exact: true }),
    { max: 1 },
  );
  await page.keyboard.press("Enter");
  expect((await processResponse).ok()).toBeTruthy();
});

test("modify a document from the keyboard", async ({ page, processedDoc }) => {
  test.setTimeout(180_000);

  await page.goto(`${processedDoc.viewerUrl}?mode=edit`);
  await expectPdfRendered(page);

  const firstPage = page.locator(`[id="document/p1"]`);
  const rotate = firstPage.getByRole("button", { name: "Rotate clockwise" });
  await tabTo(page, rotate, { max: FROM_PAGE_TOP });
  await expect(async () => {
    await press(rotate, "Enter");
    await expect(firstPage.locator(".page-container")).toHaveClass(
      /horizontal/,
    );
  }).toPass({ timeout: 20_000 });

  const modifyResponse = page.waitForResponse(
    (r) => r.url().includes("?/modify") && r.request().method() === "POST",
  );
  const save = page.getByRole("button", { name: "Save" });
  await tabTo(page, save, { max: FROM_PAGE_TOP });
  await press(save, "Enter");
  const response = await modifyResponse;

  const field = new URLSearchParams(response.request().postData() ?? "").get(
    "modifications",
  );
  expect(JSON.parse(field ?? "null")).toEqual([
    { page: "0", modifications: [{ type: "rotate", angle: "cc" }] },
  ]);
  expect(await response.text()).toContain('"type":"success"');
});
