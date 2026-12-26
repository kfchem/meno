import { describe, expect, it } from "vitest";
import { pointFor } from "../../../../lib/pdf/layout";
import { FIRST_PAPER, PAPER_CHOICES, frameOfPaper, paperName, paperPt, printFrameAround, samePaper, talkOf, withPaper } from "./printFrames";

// The page's units in a point at ACS 1996's style: a bond of 1.8 units printed 14.4 pt long.
const POINT = pointFor(14.4);

describe("a print frame's paper", () => {
  it("is A4 at 595.28 by 841.89 pt, or Letter at 612 by 792 pt, standing", () => {
    const [w, h] = paperPt({ size: "a4" });
    expect(w).toBeCloseTo(595.28, 2);
    expect(h).toBeCloseTo(841.89, 2);
    expect(paperPt({ size: "letter" })).toEqual([612, 792]);
  });

  it("lies on its side wider than tall: landscape swaps the two", () => {
    const [w, h] = paperPt({ size: "a4", landscape: true });
    expect(w).toBeCloseTo(841.89, 2);
    expect(h).toBeCloseTo(595.28, 2);
    expect(paperPt({ size: "letter", landscape: true })).toEqual([792, 612]);
  });

  it("is A4 as a frame is made, and is offered as four - each size standing, then on its side - named by size and way", () => {
    expect(FIRST_PAPER).toBe("a4");
    expect(PAPER_CHOICES.map(paperName)).toEqual(["A4 portrait", "A4 landscape", "Letter portrait", "Letter landscape"]);
    expect(samePaper({ size: "a4" }, { size: "a4" })).toBe(true);
    expect(samePaper({ size: "a4" }, { size: "a4", landscape: true })).toBe(false);
    expect(samePaper({ size: "a4" }, { size: "letter" })).toBe(false);
  });
});

describe("a print frame on the page", () => {
  it("is its paper at its true size: 1 pt of paper is a point of the page's units", () => {
    const f = frameOfPaper({ size: "letter" }, { x: 3, y: 4 }, POINT);
    expect(f).toEqual({ x: 3, y: 4, w: 612 * POINT, h: 792 * POINT, paper: { size: "letter" } });
    // (the same paper at another style's point: as many points, more or fewer units)
    expect(frameOfPaper({ size: "letter" }, { x: 0, y: 0 }, pointFor(10)).w / pointFor(10)).toBeCloseTo(612, 9);
  });

  it("made round a selection is centred on it, on its side for a wide one and standing for a tall one", () => {
    const wide = printFrameAround({ x0: 0, y0: 0, x1: 40, y1: 10 }, POINT);
    expect(wide).toMatchObject({ x: 20, y: 5, paper: { size: "a4", landscape: true } });
    expect(wide.w / POINT).toBeCloseTo(841.89, 2);
    const tall = printFrameAround({ x0: -5, y0: -30, x1: 5, y1: 10 }, POINT);
    expect(tall).toMatchObject({ x: 0, y: -10, paper: { size: "a4" } });
    expect(tall.h / POINT).toBeCloseTo(841.89, 2);
    // (square: standing)
    expect(printFrameAround({ x0: 0, y0: 0, x1: 10, y1: 10 }, POINT).paper).toEqual({ size: "a4" });
  });

  it("round a selection larger than its paper stays its paper's size: it grows no larger, and nothing is made smaller", () => {
    const huge = { x0: 0, y0: 0, x1: 5000, y1: 100 };
    const f = printFrameAround(huge, POINT);
    expect(f.w / POINT).toBeCloseTo(841.89, 2);
    expect(f.h / POINT).toBeCloseTo(595.28, 2);
    expect(f.x).toBe(2500);
  });

  it("given another paper, or turned, keeps its middle and is that paper's size", () => {
    const f = withPaper({ x: 7, y: -2, h: 1 }, { size: "a4", landscape: true }, POINT);
    expect(f).toMatchObject({ x: 7, y: -2, paper: { size: "a4", landscape: true } });
    expect(f.w).toBeGreaterThan(f.h);
    expect(f.h / POINT).toBeCloseTo(595.28, 2);
  });
});

describe("the talk", () => {
  it("is given from the slides alone, in their order: print frames are in no talk", () => {
    const slides = [
      { id: 1, x: 0, y: 0, w: 32, h: 18 },
      { id: 2, x: 0, y: 0, w: 10, h: 14, paper: { size: "a4" as const } },
      { id: 3, x: 50, y: 0, w: 32, h: 18 },
    ];
    expect(talkOf(slides).map((s) => s.id)).toEqual([1, 3]);
  });
});
