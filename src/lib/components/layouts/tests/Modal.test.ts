import { afterEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";

import Modal from "../Modal.svelte";

const snippet = (html: string) =>
  createRawSnippet(() => ({ render: () => html }));

function addButton(label: string) {
  const button = document.createElement("button");
  button.textContent = label;
  document.body.append(button);
  return button;
}

describe("Modal", () => {
  afterEach(() => {
    document.querySelectorAll("body > button").forEach((b) => b.remove());
  });

  it("takes focus when it opens", async () => {
    addButton("Open").focus();
    render(Modal, {
      title: snippet("<h1>Edit</h1>"),
      children: snippet("<input />"),
    });

    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Edit" })).toHaveFocus(),
    );
  });

  it("focuses an autofocus field over the dialog", async () => {
    addButton("Open").focus();
    render(Modal, {
      children: snippet(
        "<div><input /><input autofocus aria-label='Title' /></div>",
      ),
    });

    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveFocus());
  });

  it("returns focus to the opener when it closes", async () => {
    const opener = addButton("Open");
    opener.focus();
    const { unmount } = render(Modal, { children: snippet("<input />") });
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveFocus());

    unmount();

    expect(opener).toHaveFocus();
  });

  it("leaves focus alone on close if it has moved elsewhere", async () => {
    addButton("Open").focus();
    const elsewhere = addButton("Elsewhere");
    const { unmount } = render(Modal, { children: snippet("<input />") });
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveFocus());
    elsewhere.focus();

    unmount();

    expect(elsewhere).toHaveFocus();
  });
});
