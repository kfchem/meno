import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";
import { describe, expect, it } from "vitest";
import {
  ACS_LABEL_SET,
  labelHulls,
  placeLabel,
  runsPlaces,
  runsWidth,
  type TextItem,
} from "./layout2d";
import { ARIAL, arialHeight, CAP_HEIGHT, X_HEIGHT } from "./arial";
import { IBM_PLEX_SANS } from "./fonts/ibmPlexSans";
import { readKerning } from "./kerning";
import {
  addFallbackGlyphs,
  advanceIn,
  cutParts,
  hasLabelFont,
  inkHullIn,
  labelFont,
  letterPlaces,
  readGlyphs,
  registerCut,
  registerGlyphs,
  STAND_IN,
  tableGlyphs,
  type GlyphSource,
} from "./labelFonts";

const cl: TextItem = {
  x: 0,
  y: 0,
  text: "Cl",
  fontPx: 10,
  runs: [{ text: "Cl" }],
  anchorRun: 0,
};

function read(path: string) {
  const b = readFileSync(new URL(path, import.meta.url));
  return parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

describe("label typefaces", () => {
  it("knows Arial, Helvetica by Arial's widths, and IBM Plex Sans, whatever the case", () => {
    expect(labelFont("Arial").advance("N")).toBe(advanceIn(ARIAL, "N"));
    expect(labelFont("helvetica").advance("N")).toBe(advanceIn(ARIAL, "N"));
    expect(labelFont("IBM Plex Sans").advance("N")).toBe(
      advanceIn(IBM_PLEX_SANS, "N"),
    );
    expect(hasLabelFont("ibm plex sans")).toBe(true);
  });

  it("sets a typeface it has nothing of in IBM Plex Sans, as the canvas then draws it", () => {
    expect(hasLabelFont("Comic Sans MS")).toBe(false);
    const f = labelFont("Comic Sans MS");
    expect(f.family).toBe("IBM Plex Sans");
    expect(f.advance("N")).toBe(advanceIn(IBM_PLEX_SANS, "N"));
    expect(labelFont(undefined).family).toBe("IBM Plex Sans");
  });

  it("has an advance for every printable character and ink for all but the space", () => {
    for (const font of [ARIAL, IBM_PLEX_SANS]) {
      expect(font.advances).toHaveLength(95);
      for (let code = 0x21; code <= 0x7e; code++) {
        const ch = String.fromCharCode(code);
        expect(
          inkHullIn(font, ch).length,
          `${font.family} ${ch}`,
        ).toBeGreaterThanOrEqual(3);
      }
      expect(inkHullIn(font, " ")).toEqual([]);
    }
  });

  it("places and clears a label by its own typeface's letters", () => {
    const size = 10;
    const inArial = placeLabel(cl, size, ACS_LABEL_SET);
    const plex = { ...ACS_LABEL_SET, fontFamily: "IBM Plex Sans" };
    const inPlex = placeLabel(cl, size, plex);
    // the C centred on the atom, by each font's own C
    expect(inArial[0].x).toBeCloseTo((-advanceIn(ARIAL, "C") * size) / 2, 12);
    expect(inPlex[0].x).toBeCloseTo(
      (-advanceIn(IBM_PLEX_SANS, "C") * size) / 2,
      12,
    );
    expect(inPlex[0].x).not.toBeCloseTo(inArial[0].x, 6);
    // Plex's l has a tail: its ink reaches further right than Arial's l
    const right = (hulls: { x: number }[][]) =>
      Math.max(...hulls[1].map((p) => p.x));
    expect(right(labelHulls(cl, size, plex))).not.toBeCloseTo(
      right(labelHulls(cl, size, ACS_LABEL_SET)),
      3,
    );
  });
});

describe("Arial's table, before the system's Arial is read", () => {
  const top = (ch: string) => Math.max(...inkHullIn(ARIAL, ch).map((p) => p.y)) * ARIAL.unitsPerEm;
  const bottom = (ch: string) => Math.min(...inkHullIn(ARIAL, ch).map((p) => p.y)) * ARIAL.unitsPerEm;
  const left = (ch: string) => Math.min(...inkHullIn(ARIAL, ch).map((p) => p.x)) * ARIAL.unitsPerEm;

  it("has its capitals standing at Arial's capital height, Arimo's raised by one scale", () => {
    for (const ch of "HEIT") {
      expect(top(ch), ch).toBeCloseTo(CAP_HEIGHT, 6);
      expect(bottom(ch), ch).toBe(0);
    }
    expect(CAP_HEIGHT / ARIAL.unitsPerEm).toBeCloseTo(0.716, 3);
    // (and its digits with them, standing as tall as the capitals, as Arial's do)
    for (const ch of "0129") expect(arialHeight(ch, 1409), ch).toBeCloseTo(CAP_HEIGHT, 6);
  });

  it("has its lowercase at Arial's x-height, its ascenders up to the capitals' height, what goes below the line as Arimo's", () => {
    for (const ch of "xzvw") expect(top(ch), ch).toBeCloseTo(X_HEIGHT, 6);
    expect(X_HEIGHT / ARIAL.unitsPerEm).toBeCloseTo(0.519, 3);
    // (an o's overshoot by the same scale)
    expect(Math.abs(top("o") - (1093 * X_HEIGHT) / 1082)).toBeLessThanOrEqual(1);
    // (every point of a lowercase letter up to Arimo's x-height by that one scale - not the ascenders' band - its overshoots past it too)
    for (const ch of "eacs") expect(arialHeight(ch, 1000), ch).toBeCloseTo((1000 * X_HEIGHT) / 1082, 6);
    expect(Math.abs(top("e") - (1093 * X_HEIGHT) / 1082)).toBeLessThanOrEqual(1);
    for (const ch of "bdhkl") expect(top(ch), ch).toBeCloseTo(CAP_HEIGHT, 6);
    // (a t's or an f's top, between the x-height and the ascenders', in their band)
    for (const ch of "tf") expect(arialHeight(ch, 1283), ch).toBeCloseTo(X_HEIGHT + ((1283 - 1082) * (CAP_HEIGHT - X_HEIGHT)) / (1484 - 1082), 6);
    expect(bottom("g")).toBe(-425);
    expect(bottom("p")).toBe(-425);
  });

  it("leaves brackets and signs as Arimo has them, and moves nothing across", () => {
    expect(top("(")).toBe(1484);
    expect(bottom("(")).toBe(-424);
    expect(arialHeight("+", 1182)).toBe(1182);
    expect(left("H")).toBe(168);
    expect(advanceIn(ARIAL, "H")).toBeCloseTo(1479 / ARIAL.unitsPerEm, 9);
  });
});

describe("a font read from its file", () => {
  const plexFile = readGlyphs(
    read("../../assets/fonts/IBMPlexSans-Regular.ttf"),
  );

  it("comes to what its table says, within the hull's tolerance", () => {
    const table = tableGlyphs(IBM_PLEX_SANS);
    for (const ch of "CNOSPFHClBrI2") {
      expect(plexFile.advance(ch)).toBeCloseTo(table.advance(ch), 3);
      const top = (h: { y: number }[]) => Math.max(...h.map((p) => p.y));
      const left = (h: { x: number }[]) => Math.min(...h.map((p) => p.x));
      expect(top(plexFile.hull(ch))).toBeCloseTo(top(table.hull(ch)), 2);
      expect(left(plexFile.hull(ch))).toBeCloseTo(left(table.hull(ch)), 2);
    }
    expect(plexFile.capHeight).toBeCloseTo(0.698, 3);
    expect(plexFile.has("α")).toBe(true);
    expect(plexFile.has("化")).toBe(false);
  });

  it("gives a typeface what its table has not, and Japanese from the fallback", () => {
    registerGlyphs("Test Sans", tableGlyphs(IBM_PLEX_SANS));
    const before = labelFont("Test Sans");
    // not in the table, and nothing else yet: a capital's box
    const box = before.hull("α");
    expect(box).toHaveLength(4);
    registerGlyphs("Test Sans", plexFile);
    const withFile = labelFont("Test Sans");
    expect(withFile.hull("α").length).toBeGreaterThan(4);
    // ASCII still by the table
    expect(withFile.advance("N")).toBe(advanceIn(IBM_PLEX_SANS, "N"));

    const jp = readGlyphs(read("../../assets/fonts/IBMPlexSansJP-Regular.ttf"));
    addFallbackGlyphs(jp);
    const f = labelFont("Test Sans");
    expect(f.advance("化")).toBeCloseTo(1, 6);
    const ink = f.hull("化");
    expect(Math.max(...ink.map((p) => p.y))).toBeGreaterThan(0.75);
    expect(Math.min(...ink.map((p) => p.y))).toBeLessThan(0);
  });

  it("draws a letter none of its typefaces has as a white square, and measures it so - once one of them has the square", () => {
    // (the fallback read - as the test before reads it: a typeface with the square)
    registerGlyphs("Square Sans", tableGlyphs(IBM_PLEX_SANS));
    if (!labelFont("Square Sans").has(STAND_IN)) addFallbackGlyphs(readGlyphs(read("../../assets/fonts/IBMPlexSansJP-Regular.ttf")));
    const f = labelFont("Square Sans");
    expect(f.has(STAND_IN)).toBe(true);
    // (an emoji: the square; one with its variation selector and a joiner: a square each, nothing for those)
    expect(f.shown("K2CO3, \u{1F4A6}")).toBe(`K2CO3, ${STAND_IN}`);
    expect(f.shown("\u2764\uFE0F")).toBe(f.has("\u2764") ? "\u2764\uFE0F" : STAND_IN);
    expect(f.shown("\u{1F468}\u200D\u{1F469}")).toBe(STAND_IN + STAND_IN);
    expect(f.advance("\u{1F4A6}")).toBe(f.advance(STAND_IN));
    expect(f.advance("\u200D")).toBe(0);
    // (half a letter, left by a cut through it: nothing)
    expect(f.shown("a\uD83Db\uDE00")).toBe("ab");
    expect(f.advance("\uD83D")).toBe(0);
    // (what it has, as it is)
    expect(f.shown("Pd(PPh3)4, 水")).toBe("Pd(PPh3)4, 水");
  });
});

describe("a wide letter no typeface of Meno's has", () => {
  // (Korean, which Plex Sans JP has not, and an emoji: the reader's own typefaces write them, about an em wide)
  const table = tableGlyphs(IBM_PLEX_SANS);
  /** A typeface with a white square of its own, narrower than an em, as Arial has. */
  const square: GlyphSource = { ...table, has: (ch) => ch === STAND_IN || table.has(ch), advance: (ch) => (ch === STAND_IN ? 0.6 : table.advance(ch)), kern: () => 0 };

  it("is measured an em wide, whatever stands in for it on the canvas, so that a picture written with it is not cut off", () => {
    registerGlyphs("Narrow Square", square);
    const f = labelFont("Narrow Square");
    for (const ch of ["\uAC00", "\uD658", "\u{1F4A6}"]) {
      expect(f.has(ch)).toBe(false);
      expect(f.shown(ch)).toBe(STAND_IN);
      expect(f.advance(ch)).toBe(1);
      expect(Math.max(...f.hull(ch).map((p) => p.x))).toBe(1);
    }
    expect(letterPlaces(f, "\uAC00o\uD658")).toEqual([0, 1, 1 + f.advance("o"), 2 + f.advance("o")]);
    // (a letter it has keeps its own width; a half-width one is measured as the square it is drawn as)
    expect(f.advance("H")).toBe(table.advance("H"));
    expect(f.advance("\uFFA1")).toBe(0.6);
  });

  it("gives no room to a mark that comes with a kana - its voicing typed apart, as in the names of files from some computers", () => {
    registerGlyphs("Narrow Square", square);
    const f = labelFont("Narrow Square");
    for (const mark of ["\u3099", "\u309A"]) {
      expect(f.has(mark)).toBe(false);
      expect(f.advance(mark)).toBe(0);
      expect(f.shown(`\uAC00${mark}`)).toBe(STAND_IN);
    }
    expect(letterPlaces(f, "\uAC00\u3099\uD658\u309Ao")).toEqual([0, 1, 1, 2, 2, 2 + f.advance("o")]);
  });
});

describe("a typeface's own bold and italic", () => {
  const file = (path: string) => {
    const b = readFileSync(new URL(path, import.meta.url));
    const bytes = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    return readGlyphs(parse(bytes), readKerning(bytes));
  };
  const upright = file("../../assets/fonts/IBMPlexSans-Regular.ttf");
  const bold = file("../../../src-tauri/resources/fonts/IBMPlexSans-Bold.ttf");
  const italic = file("../../../src-tauri/resources/fonts/IBMPlexSans-Italic.ttf");
  registerGlyphs("Cut Sans", upright);
  const font = () => labelFont("Cut Sans");

  it("are its upright letters until their file is read, and then their own: widths, ink and kerning", () => {
    expect(font().cut({ bold: true })).toBe(font());
    registerCut("Cut Sans", { bold: true }, bold);
    const cut = font().cut({ bold: true });
    expect(cut).not.toBe(font());
    expect(cut.advance("m")).toBe(bold.advance("m"));
    expect(cut.advance("m")).not.toBeCloseTo(upright.advance("m"), 3);
    expect(cut.hull("m")).toEqual(bold.hull("m"));
    // (V and A drawn together, as its own file says)
    expect(bold.kern!("V", "A")).toBeLessThan(0);
    expect(letterPlaces(cut, "VA")[1]).toBeCloseTo(bold.advance("V") + bold.kern!("V", "A"), 12);
    // (asked for as neither, and as one not read: upright)
    expect(font().cut({})).toBe(font());
    expect(font().cut({ bold: true, italic: true })).toBe(font());
    expect(font().cut({ italic: true })).toBe(font());
    // (the same each time, its own cut itself)
    expect(font().cut({ bold: true })).toBe(cut);
    expect(cut.cut({ bold: true })).toBe(cut);
  });

  it("take a letter they lack from the upright ones, or where those get it: drawn as a part of its own, white space and marks with the letter before", () => {
    registerCut("Cut Sans", { italic: true }, italic);
    const japanese = file("../../assets/fonts/IBMPlexSansJP-Regular.ttf");
    addFallbackGlyphs(japanese);
    const cut = font().cut({ italic: true });
    const text = "in \u6c34 \u4e2d at";
    expect(italic.has("\u6c34")).toBe(false);
    expect(cut.advance("\u6c34")).toBe(japanese.advance("\u6c34"));
    const parts = cutParts(cut, text);
    expect(parts.map((p) => [p.text, p.own])).toEqual([["in ", true], ["\u6c34 \u4e2d ", false], ["at", true]]);
    const places = letterPlaces(cut, text);
    expect(parts.map((p) => p.at)).toEqual([places[0], places[3], places[7]]);
    // (the space after a Japanese letter as wide as that typeface's)
    expect(places[5] - places[4]).toBeCloseTo(japanese.advance(" "), 12);
    expect(cutParts(cut, "e\u0301")).toHaveLength(1);
    // (a typeface with no such cut: all of it upright)
    expect(cutParts(font(), "at").every((p) => !p.own)).toBe(true);
  });

  it("are the default typeface's where the typeface itself cannot be had, as its letters are", () => {
    registerCut("IBM Plex Sans", { bold: true }, bold);
    expect(labelFont("No Such Sans").cut({ bold: true }).advance("m")).toBe(bold.advance("m"));
  });

  it("measure a bold run where a drawing is drawn, and never where it is cleaned up", () => {
    const runs = [{ text: "with " }, { text: "warm", bold: true }];
    const plain = { ...ACS_LABEL_SET, fontFamily: "Cut Sans" };
    const drawn = { ...plain, ownCuts: true };
    // (as wide as its letters are drawn: each file's own advances, and its own pairs nearer together)
    const wide = (f: GlyphSource, text: string) => [...text].reduce((w, ch, i, all) => w + f.advance(ch) + (i ? f.kern!(all[i - 1], ch) : 0), 0) * 10;
    expect(bold.kern!("w", "a")).not.toBe(0);
    expect(runsWidth(runs, 10, plain)).toBeCloseTo(wide(upright, "with ") + wide(upright, "warm"), 9);
    expect(runsWidth(runs, 10, drawn)).toBeCloseTo(wide(upright, "with ") + wide(bold, "warm"), 9);
    const places = runsPlaces(runs, 10, drawn);
    expect(places[5]).toBeCloseTo(wide(upright, "with "), 9);
    expect(places[7]).toBeCloseTo(wide(upright, "with ") + wide(bold, "wa"), 9);
    const item: TextItem = { x: 0, y: 0, text: "warm", fontPx: 10, runs: [runs[1]], anchorRun: 0 };
    expect(placeLabel(item, 10, drawn)[0].x).toBeCloseTo((-bold.advance("w") * 10) / 2, 9);
    expect(placeLabel(item, 10, plain)[0].x).toBeCloseTo((-upright.advance("w") * 10) / 2, 9);
    expect(labelHulls(item, 10, drawn)).not.toEqual(labelHulls(item, 10, plain));
  });
});
