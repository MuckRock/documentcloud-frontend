import { describe, test, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/svelte";
import { locale, waitLocale } from "svelte-i18n";

vi.mock("$app/state", () => ({
  page: {
    status: 500,
    error: null as App.Error | null,
    data: {},
    url: new URL("https://embed.documentcloud.org/documents/1/"),
  },
}));

import { page } from "$app/state";
import ErrorPage from "../+error.svelte";

describe("root error page", () => {
  beforeEach(async () => {
    locale.set("en");
    await waitLocale();
    page.status = 500;
  });

  test("explains a failed module load and shows its log reference", () => {
    page.error = {
      message: "Internal Error",
      id: "a3f9c2e1",
      version: "1796846182094",
      kind: "load",
    };

    render(ErrorPage);

    expect(
      screen.getByText("Part of this page didn't load. Reloading may fix it."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Ref a3f9c2e1 · build 1796846182094"),
    ).toBeInTheDocument();
  });

  test("shows the error message and reference for an unexpected error", () => {
    page.error = {
      message: "Internal Error",
      id: "0b1c2d3e",
      version: "1796846182094",
      kind: "unexpected",
    };

    render(ErrorPage);

    expect(screen.getByText("Internal Error")).toBeInTheDocument();
    expect(
      screen.getByText("Ref 0b1c2d3e · build 1796846182094"),
    ).toBeInTheDocument();
  });

  test("shows no reference for a server error without one", () => {
    page.error = { message: "Internal Error" };

    render(ErrorPage);

    expect(screen.getByText("Internal Error")).toBeInTheDocument();
    expect(screen.queryByText(/^Ref /)).not.toBeInTheDocument();
  });
});
