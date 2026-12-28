import { describe, expect, it } from "vitest";
import { ACS_1996, inPoints, type DrawingStyle } from "../chem/style";
import { AS_DRAWN, factorFor, mmOfPx, readWidth, sizedSvg, svgInPoints, tooLargeSaid, TYPED, widthAsked, widthName, widthSaid, type PictureDrawn } from "./askedWidth";

/** Millimetres in CSS pixels, by the inch's 25.4 and 96. */
const px = (mm: number) => (mm / 25.4) * 96;
/** A drawing so many millimetres wide, of bonds of 14.4 pt, letters of 6 pt and lines of 0.5 pt. */
const wide = (mm: number, more: Partial<PictureDrawn> = {}): PictureDrawn => ({ width: px(mm), height: px(100), bond: 14.4, letters: 6, smallest: 6, line: 0.5, ...more });

describe("a width asked for", () => {
  it("is as drawn, a column's, or one typed in millimetres or inches, a comma as good as a point", () => {
    expect(widthAsked({})).toBeNull();
    expect(widthAsked({ width: AS_DRAWN, typedWidth: "120 mm" })).toBeNull();
    expect(widthAsked({ width: "84", typedWidth: "120 mm" })).toBe(84);
    expect(widthAsked({ width: "178" })).toBe(178);
    expect(widthAsked({ width: TYPED, typedWidth: "4.5 in" })).toBeCloseTo(114.3, 9);
    // (none typed yet: as drawn)
    expect(widthAsked({ width: TYPED, typedWidth: "" })).toBeNull();
    expect([" 120 ", "120mm", "3,5 in", '2"', "0.04 in"].map(readWidth)).toEqual([120, 120, 88.9, 50.8, 1.016]);
    expect(["120", "3,5 IN", '2"'].map(widthName)).toEqual(["120 mm", "3.5 in", "2 in"]);
    for (const no of ["", "wide", "12 cm", "-5", "0", "0.9", "1e3", "12 mm mm", "."]) expect(readWidth(no), no).toBeNull();
  });

  it("makes a wider drawing smaller by one factor, and never a narrower one larger", () => {
    expect(factorFor(178, 184)).toBeCloseTo(178 / 184, 12);
    expect(factorFor(84, 60)).toBe(1);
    expect(factorFor(84, 84)).toBe(1);
    expect(factorFor(null, 184)).toBe(1);
  });

  it("changes the width and height an SVG says, and not a letter else", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -2 40 20" width="800" height="400" fill="none"><image width="5" height="6" /></svg>';
    expect(sizedSvg(svg, 1)).toBe(svg);
    expect(sizedSvg(svg, 0.5)).toBe(svg.replace('width="800" height="400"', 'width="400" height="200"'));
  });

  it("writes an SVG's size with its unit, in points: 96 px and 1 in are 72 pt, 84 mm 238.11 pt; its view and all in it as they were", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -2 40 20" width="96" height="317.48031496062993" fill="none"><path stroke-width="5" /><image width="5" height="6" /></svg>';
    expect(svgInPoints(svg)).toBe(svg.replace('width="96" height="317.48031496062993"', 'width="72pt" height="238.1102pt"'));
    // (one with its unit already: as it is)
    expect(svgInPoints(svgInPoints(svg))).toBe(svgInPoints(svg));
  });
});

describe("what is said of the width before a file is written", () => {
  it("names what the bonds, letters and lines come to, where the drawing is made smaller", () => {
    expect(widthSaid(wide(184), null)).toBe("As drawn: 184 mm wide.");
    expect(widthSaid(wide(184), 178)).toBe("184 mm made 178 mm: bonds 13.9 pt, letters 5.8 pt, lines 0.48 pt.");
    // (wider than the drawing: at its own size, no sizes named, and the width asked the most it may be - unless it is that wide)
    expect(widthSaid(wide(63.8), 84)).toBe("As drawn: 63.8 mm wide. 84 mm is the most.");
    expect(widthSaid(wide(63.8), 114.3)).toBe("As drawn: 63.8 mm wide. 114.3 mm is the most.");
    expect([84, 83.98].map((mm) => widthSaid(wide(mm), 84))).toEqual(["As drawn: 84 mm wide.", "As drawn: 84 mm wide."]);
  });

  it("names the smallest letters too, where some are smaller than the labels, and nothing the drawing has not", () => {
    expect(widthSaid(wide(184, { smallest: 5 }), 92)).toBe("184 mm made 92 mm: bonds 7.2 pt, letters 3 pt, the smallest 2.5 pt, lines 0.25 pt.");
    expect(widthSaid(wide(184, { smallest: 12 }), 92)).toBe("184 mm made 92 mm: bonds 7.2 pt, letters 3 pt, lines 0.25 pt.");
    expect(widthSaid(wide(184, { bond: null, letters: null, smallest: null, line: null }), 92)).toBe("184 mm made 92 mm.");
  });

  it("names the style's own sizes times the factor", () => {
    const style: DrawingStyle = ACS_1996;
    const d = wide(168, { bond: style.bondLengthPt, letters: inPoints(style.fontSize, style), smallest: inPoints(style.fontSize, style), line: inPoints(style.lineThickness, style) });
    // (half of 14.4, 10 and 0.6 pt)
    expect(widthSaid(d, 84)).toBe("168 mm made 84 mm: bonds 7.2 pt, letters 5 pt, lines 0.3 pt.");
  });

  it("says what fits, where a picture of pixels is too large: the finest resolution at that width, and the width at that resolution", () => {
    // (at most so many pixels on a side, as a canvas has it)
    const fits = (w: number, h: number, dpi: number) => Math.min(dpi, (4000 * 96) / Math.max(w, h));
    const offered = [300, 600, 1200];
    expect(tooLargeSaid(wide(150), null, 600, offered, fits)).toBeNull();
    // (150 mm at 1200 dpi is 7087 pixels; 4000 are 84.67 mm of it, or 677 dpi)
    expect(tooLargeSaid(wide(150), null, 1200, offered, fits)).toBe("Too large at 1200 dpi. 150 mm wide, it can be 600 dpi; at 1200 dpi, up to 84 mm wide.");
    expect(tooLargeSaid(wide(150, { height: px(50) }), 84, 1200, offered, fits)).toBeNull();
    // (too large at every one of them: how wide it may be alone)
    expect(tooLargeSaid(wide(500), null, 300, offered, fits)).toBe("Too large at 300 dpi. At 300 dpi, up to 338 mm wide.");
  });

  it("measures a pixel by the inch's 96 and 25.4 millimetres", () => {
    expect(mmOfPx(96)).toBe(25.4);
  });
});
