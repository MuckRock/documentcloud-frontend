import { describe, test, expect, vi, beforeEach } from "vitest";

import { handleError, isLoadFailure } from "../hooks.client";

vi.mock("$app/environment", () => ({ version: "test-version" }));

const event = {
  url: new URL(
    "https://embed.documentcloud.org/documents/1/annotations/2/?embed=1",
  ),
  route: { id: "/embed/documents/[id]/annotations/[note_id]" },
} as any;

async function sentReport() {
  const [endpoint, blob] = vi.mocked(navigator.sendBeacon).mock.calls[0]!;
  return { endpoint, report: JSON.parse(await (blob as Blob).text()) };
}

describe("client error hook", () => {
  beforeEach(() => {
    Object.defineProperty(navigator, "sendBeacon", {
      value: vi.fn(() => true),
      configurable: true,
    });
  });

  test("reports a failed chunk load during hydration to the server", async () => {
    const error = new TypeError(
      "Failed to fetch dynamically imported module: /_app/immutable/nodes/35.abc.js",
    );
    handleError({ error, event, status: 500, message: "Internal Error" });

    expect(navigator.sendBeacon).toHaveBeenCalledOnce();
    const { endpoint, report } = await sentReport();
    expect(endpoint).toBe("/embed/client-errors");
    expect(report).toMatchObject({
      status: 500,
      kind: "load",
      error: `TypeError: ${error.message}`,
      route: "/embed/documents/[id]/annotations/[note_id]",
      version: "test-version",
    });
  });

  test("gives the error page the same reference id that was reported", async () => {
    const result = handleError({
      error: new TypeError("Importing a module script failed."),
      event,
      status: 500,
      message: "Internal Error",
    });

    const { report } = await sentReport();
    expect(result).toEqual({
      message: "Internal Error",
      id: report.id,
      version: "test-version",
      kind: "load",
    });
    expect(report.id).toMatch(/^[0-9a-f]{8}$/);
  });

  test("marks a bug in our own code as unexpected", async () => {
    const result = handleError({
      error: new TypeError(
        "Cannot read properties of undefined (reading 'id')",
      ),
      event,
      status: 500,
      message: "Internal Error",
    });

    expect(result).toMatchObject({ kind: "unexpected" });
    expect((await sentReport()).report.kind).toBe("unexpected");
  });
});

describe("load failure detection", () => {
  test.each([
    [
      "Chrome",
      "Failed to fetch dynamically imported module: https://x/_app/immutable/nodes/35.a.js",
    ],
    [
      "Firefox",
      "error loading dynamically imported module: https://x/_app/immutable/nodes/35.a.js",
    ],
    ["Safari", "Importing a module script failed."],
  ])("recognizes %s's failed module load", (_browser, message) => {
    expect(isLoadFailure(new TypeError(message))).toBe(true);
  });

  test("ignores other errors and non-errors", () => {
    expect(isLoadFailure(new TypeError("x is not a function"))).toBe(false);
    expect(
      isLoadFailure("Failed to fetch dynamically imported module: a.js"),
    ).toBe(false);
  });
});
