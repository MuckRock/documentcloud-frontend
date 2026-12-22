import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";

import Switch from "../Switch.svelte";

describe("Switch", () => {
  it("toggles when clicked", async () => {
    const user = userEvent.setup();
    render(Switch, { name: "private" });

    const button = screen.getByRole("switch");
    await user.click(button);
    expect(button).toHaveAttribute("aria-checked", "true");

    await user.click(button);
    expect(button).toHaveAttribute("aria-checked", "false");
  });

  // user-event doesn't click a form's default button on Enter, so the
  // button type is the closest observable stand-in here.
  it("cannot be a form's default submit button", () => {
    render(Switch, { name: "private" });

    expect(screen.getByRole("switch")).toHaveProperty("type", "button");
  });
});
