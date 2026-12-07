import { describe, expect, it } from "vitest";

import {
  clampBox,
  fromPoints,
  moveBox,
  resizeBox,
  toPageBox,
  toPagePoint,
} from "../rect";

const box = { x1: 0.2, x2: 0.4, y1: 0.2, y2: 0.5 };

describe("fromPoints", () => {
  it("normalizes a box dragged up and to the left", () => {
    expect(fromPoints([0.6, 0.7], [0.1, 0.2])).toEqual({
      x1: 0.1,
      x2: 0.6,
      y1: 0.2,
      y2: 0.7,
    });
  });

  it("trims a box dragged off the page", () => {
    expect(fromPoints([-0.2, 0.5], [0.5, 1.3])).toEqual({
      x1: 0,
      x2: 0.5,
      y1: 0.5,
      y2: 1,
    });
  });
});

describe("clampBox", () => {
  it("leaves a box inside the page alone", () => {
    expect(clampBox(box)).toEqual(box);
  });
});

describe("moveBox", () => {
  it("moves a box by the offset", () => {
    const moved = moveBox(box, 0.1, -0.1);
    expect(moved.x1).toBeCloseTo(0.3);
    expect(moved.x2).toBeCloseTo(0.5);
    expect(moved.y1).toBeCloseTo(0.1);
    expect(moved.y2).toBeCloseTo(0.4);
  });

  it("stops at the page edge without shrinking", () => {
    const moved = moveBox(box, 0.9, -0.9);
    expect(moved.x2).toBeCloseTo(1);
    expect(moved.x2 - moved.x1).toBeCloseTo(0.2);
    expect(moved.y1).toBeCloseTo(0);
    expect(moved.y2 - moved.y1).toBeCloseTo(0.3);
  });
});

describe("resizeBox", () => {
  it.each([
    ["n", { y1: 0.1 }],
    ["s", { y2: 0.6 }],
    ["e", { x2: 0.5 }],
    ["w", { x1: 0.1 }],
    ["ne", { y1: 0.1, x2: 0.5 }],
    ["nw", { y1: 0.1, x1: 0.1 }],
    ["se", { y2: 0.6, x2: 0.5 }],
    ["sw", { y2: 0.6, x1: 0.1 }],
  ] as const)("moves only the edges under the %s handle", (handle, edges) => {
    const dx = handle.includes("w") ? -0.1 : 0.1;
    const dy = handle.includes("n") ? -0.1 : 0.1;

    const resized = resizeBox(box, handle, dx, dy);

    const expected = { ...box, ...edges };
    (Object.keys(expected) as (keyof typeof expected)[]).forEach((key) =>
      expect(resized[key]).toBeCloseTo(expected[key]),
    );
  });

  it("flips the box when an edge is dragged past the opposite one", () => {
    const resized = resizeBox(box, "e", -0.3, 0);
    expect(resized.x1).toBeCloseTo(0.1);
    expect(resized.x2).toBeCloseTo(0.2);
  });

  it("keeps a resized box on the page", () => {
    expect(resizeBox(box, "se", 2, 2)).toEqual({ ...box, x2: 1, y2: 1 });
  });
});

describe("page coordinates", () => {
  const page = { left: 100, top: 50, width: 200, height: 400 };

  it("converts a client rect to page fractions", () => {
    expect(
      toPageBox({ left: 120, right: 200, top: 90, bottom: 130 }, page),
    ).toEqual({ x1: 0.1, x2: 0.5, y1: 0.1, y2: 0.2 });
  });

  it("converts a pointer position to page fractions, clamped to the page", () => {
    expect(toPagePoint({ clientX: 200, clientY: 250 }, page)).toEqual([
      0.5, 0.5,
    ]);
    expect(toPagePoint({ clientX: 0, clientY: 900 }, page)).toEqual([0, 1]);
  });
});
