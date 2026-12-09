import { describe, expect, it } from "vitest";
import { apartFrom, clearOfPort, keepInView, keptBeside, seenBox } from "./keepInView";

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

describe("keptBeside", () => {
  const sel = { x0: 10, x1: 30, y0: 40, y1: 60 };
  it("keeps a place in view as it is drawn back, while the selection is well seen", () => {
    // (the selection reaches 60, the view's top is 50: 10 of it seen up and 20 across, band 10)
    expect(keptBeside({ x: 20, y: 62 }, sel, view, 3, 10)).toEqual({ x: 20, y: 47 });
  });
  it("leaves a place at its own where none of the selection is in view", () => {
    expect(keptBeside({ x: 20, y: 62 }, { x0: 10, x1: 30, y0: 50, y1: 60 }, view, 3, 10)).toEqual({ x: 20, y: 62 });
    expect(keptBeside({ x: 20, y: 92 }, { x0: 10, x1: 30, y0: 80, y1: 90 }, view, 3, 10)).toEqual({ x: 20, y: 92 });
  });
  it("is drawn back by a straight share while the selection leaves: continuous", () => {
    // 5 of the selection's height seen, band 10: half way between 62 and 47
    expect(keptBeside({ x: 20, y: 62 }, { x0: 10, x1: 30, y0: 45, y1: 60 }, view, 3, 10).y).toBeCloseTo(54.5);
    // (just short of none seen: almost its own place)
    expect(keptBeside({ x: 20, y: 62 }, { x0: 10, x1: 30, y0: 49.99, y1: 70 }, view, 3, 10).y).toBeCloseTo(62, 1);
  });
  it("is always kept with no box", () => {
    expect(keptBeside({ x: 20, y: 62 }, null, view, 3, 10)).toEqual({ x: 20, y: 47 });
  });
});

describe("apartFrom", () => {
  it("leaves a button clear of the handle as it is", () => {
    const b = { x: 20, y: 10 };
    expect(apartFrom(b, { x: 5, y: 10 }, 8)).toBe(b);
  });
  it("moves a button nearer than the gap straight down to the gap", () => {
    // (a 3-4-5: 3 across, so 4 down for a gap of 5)
    expect(apartFrom({ x: 13, y: 10 }, { x: 10, y: 10 }, 5)).toEqual({ x: 13, y: 6 });
    expect(apartFrom({ x: 10, y: 10 }, { x: 10, y: 10 }, 5)).toEqual({ x: 10, y: 5 });
  });
  it("asks none of it with no share, and half the gap with half", () => {
    const b = { x: 11, y: 10 };
    expect(apartFrom(b, { x: 10, y: 10 }, 5, 0)).toBe(b);
    expect(apartFrom({ x: 10, y: 10 }, { x: 10, y: 10 }, 5, 0.5)).toEqual({ x: 10, y: 7.5 });
  });
  it("keeps a handle and a button apart, and in view, in the corner both are brought to", () => {
    // (view 0..100 across, 0..50 up; a selection reaching past the top right corner: handle and button both brought to the top)
    const sel = { x0: 90, x1: 100, y0: 30, y1: 60 };
    const handle = keptBeside({ x: 95, y: 64 }, sel, view, 3, 10);
    const button = keptBeside({ x: 97, y: 64 }, sel, view, 3, 10);
    expect(handle).toEqual({ x: 95, y: 47 });
    expect(button).toEqual({ x: 97, y: 47 });
    // (2 apart across, for a gap of 8: straight down by sqrt(64 - 4))
    const placed = apartFrom(button, handle, 8);
    expect(placed.x).toBe(97);
    expect(placed.y).toBeCloseTo(47 - Math.sqrt(60));
  });
});

describe("clearOfPort", () => {
  const port = { x: 20, y: 40 };
  const natural = { x: 20, y: 62 };
  it("stops a button brought down onto the port at the gap above it (a flat selection cut at the top)", () => {
    // (brought down to 38, 2 below the port's middle; a gap of 8: it stands at 48)
    expect(clearOfPort({ x: 20, y: 38 }, natural, port, 8)).toEqual({ x: 20, y: 48 });
  });
  it("counts the gap round, not straight down, where the button is a little across", () => {
    // (a 3-4-5: 6 across, a gap of 10, so 8 up)
    expect(clearOfPort({ x: 26, y: 40 }, natural, port, 10)).toEqual({ x: 26, y: 48 });
  });
  it("leaves a button clear of the port as it is (a tall selection: the port is far below)", () => {
    const at = { x: 20, y: 47 };
    expect(clearOfPort(at, natural, { x: 20, y: 10 }, 8)).toBe(at);
    expect(clearOfPort(at, natural, { x: 40, y: 40 }, 8)).toBe(at);
    expect(clearOfPort(at, natural, null, 8)).toBe(at);
  });
  it("stands the button above the view's edge where no clear place is inside it: out, moving on with the view", () => {
    // (the view's top is 50, the port at 47 leaves the clear place at 55, above the edge)
    expect(clearOfPort({ x: 20, y: 47 }, natural, { x: 20, y: 47 }, 8)).toEqual({ x: 20, y: 55 });
    // (the view moving up by 1 moves it by 1 with the port: continuous)
    expect(clearOfPort({ x: 20, y: 47 }, natural, { x: 20, y: 48 }, 8).y).toBe(56);
  });
  it("never lifts a button above the place it has by itself", () => {
    expect(clearOfPort({ x: 20, y: 38 }, { x: 20, y: 41 }, port, 8)).toEqual({ x: 20, y: 41 });
  });
});
