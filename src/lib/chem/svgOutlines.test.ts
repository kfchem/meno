import { describe, expect, it } from "vitest";
import type { GlyphCommand } from "./glyphHull";
import { LEANED } from "./labelFonts";
import { outlinedRun } from "./svgOutlines";

/** A box half an em wide and as high, standing on the baseline: y down, as font readers give a letter. */
const BOX: GlyphCommand[] = [{ type: "M", x: 0, y: 0 }, { type: "L", x: 0.5, y: 0 }, { type: "L", x: 0.5, y: -0.5 }, { type: "L", x: 0, y: -0.5 }, { type: "Z" }];
/** A typeface of boxes, an em apart: all it has but "x", whose shape is curved, and "e", of which it holds a picture only; `has` leaves out what no file has. */
const boxes = (own?: (ch: string) => boolean) => ({
  advance: () => 1,
  outline: (ch: string): readonly GlyphCommand[] | undefined =>
    /[\u{1F600}\u{1F9EA}]/u.test(ch) ? undefined : ch.trim() === "" || ch === "e" ? [] : ch === "x" ? [{ type: "M", x: 0, y: 0 }, { type: "Q", x1: 0.25, y1: -1, x: 0.5, y: 0 }, { type: "C", x1: 0.4, y1: 0.1, x2: 0.1, y2: 0.1, x: 0, y: 0 }, { type: "Z" }] : BOX,
  ...(own ? { owns: own } : {}),
});

describe("a run's letters drawn as shapes", () => {
  it("stand on the run's baseline, each at its own place and size, spaces left empty", () => {
    expect(outlinedRun(boxes(), "a b", 10, 20, 2)).toEqual({
      d: "M10 20L11 20L11 19L10 19Z" + "M14 20L15 20L15 19L14 19Z",
      thickened: "",
    });
    expect(outlinedRun(boxes(), "x", 0, 0, 2)?.d).toBe("M0 0Q0.5 -2 1 0C0.8 0.2 0.2 0.2 0 0Z");
  });

  it("stand where the canvas draws them, kerned", () => {
    const kerned = { ...boxes(), places: (text: string) => [...text, ""].map((_, i) => i * 0.75) };
    expect(outlinedRun(kerned, "aa", 0, 0, 4)?.d).toBe("M0 0L2 0L2 -2L0 -2Z" + "M3 0L5 0L5 -2L3 -2Z");
  });

  it("lean, or are thickened, where they stand in for an italic or a bold the typeface has not - and only there", () => {
    const top = Math.round(0.5 * LEANED * 1e5) / 1e5;
    const leaned = `M0 0L0.5 0L${0.5 + top} -0.5L${top} -0.5Z`;
    expect(LEANED).toBeCloseTo(0.21256, 5);
    expect(outlinedRun(boxes(), "a", 0, 0, 1, { italic: true })).toEqual({ d: leaned, thickened: "" });
    expect(outlinedRun(boxes(), "a", 0, 0, 1, { bold: true, italic: true })).toEqual({ d: "", thickened: leaned });
    // (the first of the cut's own file, the second an upright one)
    expect(outlinedRun(boxes((ch) => ch === "a"), "ab", 0, 0, 1, { bold: true })).toEqual({
      d: "M0 0L0.5 0L0.5 -0.5L0 -0.5Z",
      thickened: "M1 0L1.5 0L1.5 -0.5L1 -0.5Z",
    });
  });

  it("leave out what shows nothing, held by the files or not: a space, a joiner", () => {
    expect(outlinedRun({ ...boxes(), outline: (ch) => (ch === "a" ? BOX : undefined) }, "a\u2009\u200B\u3000a", 0, 0, 1)?.d.match(/M/g)).toHaveLength(2);
  });

  it("are none, the whole run left as text, where no file has a shape for one: an emoji, a letter held as a picture", () => {
    for (const text of ["a \u{1F9EA} b", "\u{1F600}", "ae"]) expect(outlinedRun(boxes(), text, 0, 0, 1)).toBeUndefined();
  });

  it("are none where a letter does not stand by itself, though the files hold it: joined, from the right, changing places, a mark on the one before", () => {
    for (const text of ["\u0645\u0627\u0621 12", "\u05DE\u05D9\u05DD 25 a", "\u0939\u093F", "\u0E19\u0E49\u0E33", "\u304B\u3099", "ca\u0301"])
      expect(outlinedRun(boxes(), text, 0, 0, 1), text).toBeUndefined();
    // (and Greek, Cyrillic, Chinese, Japanese and Korean letters do)
    for (const text of ["\u03B1-D", "\u0432\u043E\u0434\u0430", "\u6C34", "\u30A2\u3042", "\uC218"]) expect(outlinedRun(boxes(), text, 0, 0, 1), text).toBeDefined();
  });
});
