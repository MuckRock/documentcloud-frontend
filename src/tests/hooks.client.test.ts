import { describe, test, expect, vi, beforeEach } from "vitest";

import { handleError } from "../hooks.client";

vi.mock("$app/environment", () => ({ version: "test-version" }));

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
    const result = handleError({
      error,
      event: {
        url: new URL(
          "https://embed.documentcloud.org/documents/1/annotations/2/?embed=1",
        ),
        route: { id: "/embed/documents/[id]/annotations/[note_id]" },
      } as any,
      status: 500,
      message: "Internal Error",
    });

    expect(result).toEqual({ message: "Internal Error" });
    expect(navigator.sendBeacon).toHaveBeenCalledOnce();

    const [endpoint, blob] = vi.mocked(navigator.sendBeacon).mock.calls[0]!;
    expect(endpoint).toBe("/embed/client-errors");
    const report = JSON.parse(await (blob as Blob).text());
    expect(report).toMatchObject({
      status: 500,
      error: `TypeError: ${error.message}`,
      route: "/embed/documents/[id]/annotations/[note_id]",
      version: "test-version",
    });
  });
});
