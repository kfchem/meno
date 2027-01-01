import { describe, expect, it } from "vitest";
import { openedView, opensWith } from "./openingFit";

describe("the view for a file that came onto an empty page", () => {
  const canvas = { w: 800, h: 600, cover: 0, lift: 0 };
  /** What reaches `half` across and 2 up and down round (10, 5), fitted no nearer than 20 px to a unit. */
  const about = (half: number, w = 800) => ({ zoom: Math.min(20, (w - 96) / (2 * half)), cx: 10, cy: 5, box: { x0: 10 - half, x1: 10 + half, y0: 3, y1: 7 } });

  it("has its middle in the middle, though what it reaches is more to one side", () => {
    expect(openedView({ x: 9, y: 5 }, about(4), canvas, 48)).toEqual({ zoom: 20, x: 9, y: 5 });
  });

  it("is moved as little as shows it with its margin, where some of it is past the edge", () => {
    // (its right end at 26, 20 units from the middle being the edge, 2.4 the margin)
    expect(openedView({ x: 4, y: 5 }, about(16), canvas, 48)).toEqual({ zoom: 20, x: 26 + 2.4 - 20, y: 5 });
  });

  it("is farther out where it does not fit, what it reaches in the middle", () => {
    expect(openedView({ x: 4, y: 5 }, about(40), canvas, 48)).toEqual({ zoom: 8.8, x: 10, y: 5 });
  });

  it("is in the middle of what the column leaves", () => {
    // (300 px of the right covered: the canvas's own middle 150 px, 7.5 units, to the right)
    expect(openedView({ x: 9, y: 5 }, about(4, 500), { ...canvas, cover: 300 }, 48)).toEqual({ zoom: 20, x: 16.5, y: 5 });
  });
});

describe("the fit a canvas opens with", () => {
  const at = (o: Partial<Parameters<typeof opensWith>[0]>) => opensWith({ firstView: false, firstContent: false, asked: false, fittedBefore: false, ...o });

  it("is the fit of what it holds as its view comes up - a file read before the view was there", () => {
    expect(at({ firstView: true, firstContent: true })).toBe(true);
  });

  it("is the fit of the first thing it is given, asked for after the view came up empty - a file read in Meno's worker", () => {
    expect(at({ firstContent: true, asked: true })).toBe(true);
  });

  it("is no other: not one asked for after something was drawn there, nor after a fit", () => {
    // (drawn first, then Fit: a fit that fits whole)
    expect(at({ firstContent: false, asked: true })).toBe(false);
    expect(at({ firstContent: true, asked: true, fittedBefore: true })).toBe(false);
    // (the first bond drawn on an empty canvas asks for none)
    expect(at({ firstContent: true, asked: false })).toBe(false);
  });
});
