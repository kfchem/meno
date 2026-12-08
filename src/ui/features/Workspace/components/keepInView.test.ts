import { describe, expect, it } from "vitest";
import { keepInView, seenBox } from "./keepInView";

const view = { x0: 0, x1: 100, y0: 0, y1: 50 };

describe("keepInView", () => {
  it("leaves a place inside the view as it is", () => {
    const at = { x: 40, y: 20 };
    expect(keepInView(at, view, 3)).toBe(at);
  });
  it("brings a place over the top edge to the margin below it, its other coordinate unchanged", () => {
    expect(keepInView({ x: 40, y: 60 }, view, 3)).toEqual({ x: 40, y: 47 });
  });
  it("brings a place inside the margin to the margin", () => {
    expect(keepInView({ x: 2, y: 49 }, view, 3)).toEqual({ x: 3, y: 47 });
  });
  it("brings a place past the right or the bottom edge in", () => {
    expect(keepInView({ x: 130, y: -9 }, view, 3)).toEqual({ x: 97, y: 3 });
  });
  it("follows the view continuously as it moves", () => {
    const at = { x: 40, y: 60 };
    const a = keepInView(at, { ...view, y1: 50 }, 3).y;
    const b = keepInView(at, { ...view, y1: 50.5 }, 3).y;
    expect(b - a).toBeCloseTo(0.5);
    // (and once the view has room for it, it is where it would be)
    expect(keepInView(at, { ...view, y1: 70 }, 3).y).toBe(60);
  });
  it("stands in the middle of a view too small for the margins", () => {
    expect(keepInView({ x: 9, y: 9 }, { x0: 0, x1: 4, y0: 0, y1: 4 }, 3)).toEqual({ x: 2, y: 2 });
  });
  it("leaves a place as it is where there is no view yet", () => {
    expect(keepInView({ x: 1, y: 2 }, null, 3)).toEqual({ x: 1, y: 2 });
  });
});

describe("seenBox", () => {
  it("is the canvas over the zoom about where the camera looks, less the column", () => {
    expect(seenBox({ zoom: 2, position: { x: 10, y: 5 } }, 400, 200, 40)).toEqual({ x0: -90, x1: 90, y0: -45, y1: 55 });
  });
  it("is none without a zoom or a size", () => {
    expect(seenBox({ zoom: 0, position: { x: 0, y: 0 } }, 400, 200, 0)).toBeNull();
    expect(seenBox({ zoom: 1, position: { x: 0, y: 0 } }, 0, 200, 0)).toBeNull();
  });
});
