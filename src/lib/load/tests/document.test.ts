import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$lib/api/documents", async (importOriginal) => {
  const actual = await importOriginal<typeof import("$lib/api/documents")>();
  return {
    ...actual,
    get: vi.fn(),
    assetUrl: vi.fn(),
    searchWithin: vi.fn(),
  };
});
vi.mock("$lib/api/notes", () => ({ all: vi.fn() }));

import * as documents from "$lib/api/documents";
import * as notesApi from "$lib/api/notes";
import load from "../document";
import { document } from "@/test/fixtures/documents";

const base = "https://www.documentcloud.org/documents/2622-doc/";

function loadWithMode(mode?: string) {
  const url = new URL(base);
  if (mode) url.searchParams.set("mode", mode);
  return load({ fetch: vi.fn(), params: { id: "2622" }, url });
}

describe("loading a document for the viewer", () => {
  beforeEach(() => {
    vi.mocked(documents.get).mockResolvedValue({ data: document } as any);
    vi.mocked(documents.assetUrl).mockResolvedValue(new URL(base));
    vi.mocked(notesApi.all).mockResolvedValue({ data: { results: [] } } as any);
  });

  it("opens the document when no mode is given", async () => {
    expect((await loadWithMode()).mode).toBe("document");
  });

  it("keeps a mode the viewer supports", async () => {
    expect((await loadWithMode("grid")).mode).toBe("grid");
  });

  it.each(["redacting", "not-a-mode"])(
    "opens the document for an unsupported mode (%s)",
    async (mode) => {
      expect((await loadWithMode(mode)).mode).toBe("document");
    },
  );
});
