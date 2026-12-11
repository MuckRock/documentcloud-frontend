import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";

import { POST } from "../+server";

function event(body: string) {
  const request = new Request(
    "https://embed.documentcloud.org/embed/client-errors",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "test-agent",
      },
      body,
    },
  );
  return { request } as unknown as Parameters<typeof POST>[0];
}

describe("client error reports", () => {
  let logged: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logged = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    logged.mockRestore();
  });

  test("logs a hydration failure report to the server log", async () => {
    const report = {
      id: "a3f9c2e1",
      kind: "load",
      status: 500,
      message: "Internal Error",
      error:
        "TypeError: Failed to fetch dynamically imported module: /_app/immutable/nodes/35.abc.js",
      url: "https://embed.documentcloud.org/documents/1/annotations/2/?embed=1",
      route: "/embed/documents/[id]/annotations/[note_id]",
      referrer: "https://www.muckrock.com/news/",
      version: "1796846182094",
    };

    const response = await POST(event(JSON.stringify(report)));

    expect(response.status).toBe(204);
    expect(logged).toHaveBeenCalledOnce();
    const row = JSON.parse(logged.mock.calls[0]![0] as string);
    expect(row).toMatchObject({
      ...report,
      status: "500",
      type: "client-error",
      userAgent: "test-agent",
    });
  });

  test("drops unknown fields and truncates long ones", async () => {
    const response = await POST(
      event(JSON.stringify({ error: "x".repeat(5000), injected: "nope" })),
    );

    expect(response.status).toBe(204);
    const row = JSON.parse(logged.mock.calls[0]![0] as string);
    expect(row.error).toHaveLength(1000);
    expect(row).not.toHaveProperty("injected");
  });

  test("accepts a malformed report without logging it", async () => {
    const response = await POST(event("not json"));

    expect(response.status).toBe(204);
    expect(logged).not.toHaveBeenCalled();
  });
});
