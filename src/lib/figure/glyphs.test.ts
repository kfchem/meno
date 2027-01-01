import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigurePath, PathStep, Point } from "./drawn";
import { shapesOf } from "./drawn";
import { glyphShape, inkOf, shapeLetters, type GlyphShape } from "./glyphs";
import { GRID } from "./letters";
import { readFigure } from "./read";
import { readDrawnLabel, structureOf, type LabelReader } from "./structure";

// A small typeface of the test's own, in ems, y down, the line at naught,
// its capitals 0.72 tall: an O, an H, an N, a C, an l and a minus.
type Glyph = { parts: [number, number][][]; advance: number };
const ring = (cx: number, cy: number, rx: number, ry: number, n = 24): [number, number][] =>
  Array.from({ length: n }, (_, k) => [cx + rx * Math.cos((2 * Math.PI * k) / n), cy + ry * Math.sin((2 * Math.PI * k) / n)]);
const FACE: Record<string, Glyph> = {
  O: { parts: [ring(0.39, -0.36, 0.36, 0.37), ring(0.39, -0.36, 0.26, 0.28).reverse()], advance: 0.78 },
  H: {
    parts: [[[0.08, -0.72], [0.18, -0.72], [0.18, -0.41], [0.54, -0.41], [0.54, -0.72], [0.64, -0.72], [0.64, 0], [0.54, 0], [0.54, -0.32], [0.18, -0.32], [0.18, 0], [0.08, 0]]],
    advance: 0.72,
  },
  N: { parts: [[[0.08, -0.72], [0.19, -0.72], [0.54, -0.16], [0.54, -0.72], [0.64, -0.72], [0.64, 0], [0.53, 0], [0.18, -0.56], [0.18, 0], [0.08, 0]]], advance: 0.72 },
  C: {
    parts: [
      [
        ...Array.from({ length: 19 }, (_, k): [number, number] => {
          const a = Math.PI / 4 + (k / 18) * (1.5 * Math.PI);
          return [0.4 + 0.35 * Math.cos(a), -0.36 - 0.37 * Math.sin(a)];
        }),
        ...Array.from({ length: 19 }, (_, k): [number, number] => {
          const a = Math.PI / 4 + ((18 - k) / 18) * (1.5 * Math.PI);
          return [0.4 + 0.25 * Math.cos(a), -0.36 - 0.27 * Math.sin(a)];
        }),
      ],
    ],
    advance: 0.72,
  },
  l: { parts: [[[0.07, -0.72], [0.16, -0.72], [0.16, 0], [0.07, 0]]], advance: 0.22 },
  "-": { parts: [[[0.05, -0.3], [0.5, -0.3], [0.5, -0.24], [0.05, -0.24]]], advance: 0.58 },
};
const pts = (ps: [number, number][], k = 1, dx = 0, dy = 0): Point[] => ps.map(([x, y]) => ({ x: x * k + dx, y: y * k + dy }));
const KNOWN: GlyphShape[] = Object.entries(FACE).map(([c, g]) => glyphShape(c, g.parts.map((p) => pts(p)), 0.72));

/** A word drawn as outlines from the line at (x, y), 10 points large: each letter a filled path, its holes in it. */
function outlined(text: string, x: number, y: number, size = 10): FigurePath[] {
  const out: FigurePath[] = [];
  let left = x;
  for (const c of text) {
    const g = FACE[c];
    const d: PathStep[] = g.parts.flatMap((p) => [...pts(p, size, left, y).map((q, i): PathStep => [i ? "L" : "M", q.x, q.y]), ["Z"] as PathStep]);
    out.push({ fill: "#000000ff", stroke: null, width: 0, d });
    left += g.advance * size;
  }
  return out;
}
const stroke = (a: [number, number], b: [number, number]): FigurePath => ({ fill: null, stroke: "#000000ff", width: 0.6, d: [["M", ...a], ["L", ...b]] });
const reads: LabelReader = (label) => {
  const m = /^([A-Z][a-z]?)(H\d*)?([+-]?)$/.exec(label);
  return m && ["C", "N", "O", "Cl"].includes(m[1]) ? { el: m[1], charge: m[3] === "-" ? -1 : m[3] === "+" ? 1 : 0 } : null;
};

describe("letters drawn as their outlines", () => {
  it("lays a shape's ink on the grid, holes left empty", () => {
    const o = FACE.O.parts.map((p) => pts(p));
    const ink = inkOf(o, [0.03, -0.73, 0.75, 0.01]);
    expect(ink).toHaveLength(GRID * GRID);
    // (the middle is the O's hole; its side is ink)
    expect(ink[(GRID / 2) * GRID + GRID / 2]).toBe(0);
    expect(ink[(GRID / 2) * GRID + 0]).toBeGreaterThan(0.5);
  });

  it("reads each shape as the letter it matches, a hole with its letter", () => {
    const f: FigureDrawn = { paths: [...outlined("NOH", 100, 100), stroke([60, 96], [99, 96]), stroke([40, 106], [60, 96])], letters: [], pictures: [] };
    const read = shapeLetters(shapesOf(f), 14.4, KNOWN);
    expect([...read].sort((p, q) => p.box[0] - q.box[0]).map((l) => l.c).join("")).toBe("NOH");
    expect(read.every((l) => l.sure > 0.8)).toBe(true);
  });

  it("reads a figure whose labels are outlines: OH on a chain, N in a ring", () => {
    const f: FigureDrawn = {
      paths: [
        stroke([60, 112], [80, 100]),
        stroke([80, 100], [100, 112]),
        // (to the O, cut short of its letters)
        stroke([100, 112], [114, 104]),
        ...outlined("OH", 115, 104),
      ],
      letters: [],
      pictures: [],
    };
    const s = structureOf(readFigure(f, (l) => readDrawnLabel(l, reads).read, KNOWN), reads);
    expect(s.atoms.map((a) => a.el).sort()).toEqual(["C", "C", "C", "O"]);
    expect(s.atoms.some((a) => a.unsure)).toBe(false);
  });

  it("takes an upright bar beside a letter as a letter's stem: Cl", () => {
    const f: FigureDrawn = { paths: [stroke([60, 96], [99, 96]), stroke([40, 106], [60, 96]), ...outlined("C", 100, 100), { ...outlined("l", 107.2, 100)[0] }], letters: [], pictures: [] };
    const s = structureOf(readFigure(f, (l) => readDrawnLabel(l, reads).read, KNOWN), reads);
    expect(s.atoms.map((a) => a.el).sort()).toEqual(["C", "C", "Cl"]);
  });

  it("reads no solid round dot as a letter: a mark set at a chain's end", () => {
    // (a filled disc, its round outline given as the points along its curve, at the chain's free end - as a scheme marks where a
    // group goes)
    const disc = (cx: number, cy: number, r: number): FigurePath => ({
      fill: "#073f80ff",
      stroke: null,
      width: 0,
      d: [...ring(cx, cy, r, r, 32).map(([x, y], i): PathStep => [i ? "C" : "M", x, y]), ["Z"]],
    });
    const f: FigureDrawn = {
      paths: [disc(60, 112, 2.6), stroke([60, 112], [80, 100]), stroke([80, 100], [100, 112]), stroke([100, 112], [114, 104]), ...outlined("OH", 115, 104)],
      letters: [],
      pictures: [],
    };
    // (the typeface's own e, heavy - nearly all ink but for its small eye - as like a dot as any letter is)
    const e = glyphShape("e", [pts(ring(0.3, -0.27, 0.27, 0.27)), pts(ring(0.3, -0.3, 0.03, 0.02).reverse())], 0.72);
    expect(shapeLetters(shapesOf(f), 14.4, [e, ...KNOWN]).map((l) => l.c).sort()).toEqual(["H", "O"]);
    const s = structureOf(readFigure(f, (l) => readDrawnLabel(l, reads).read, [e, ...KNOWN]), reads);
    expect(s.atoms.map((a) => a.el).sort()).toEqual(["C", "C", "C", "O"]);
  });

  it("tells a round letter set alone by the figure's capitals: an O at a bond's end, as tall as the NH elsewhere", () => {
    // (a small o drawn as the capital is, only smaller - matched as well as the O, and taken first)
    const o = glyphShape("o", FACE.O.parts.map((p) => pts(p)), 0.72);
    const f: FigureDrawn = {
      paths: [stroke([60, 112], [80, 100]), stroke([80, 100], [100, 112]), stroke([100, 112], [114, 104]), ...outlined("O", 115, 104), stroke([40, 106], [60, 112]), ...outlined("NH", 20, 112)],
      letters: [],
      pictures: [],
    };
    const read = shapeLetters(shapesOf(f), 14.4, [o, ...KNOWN]);
    expect([...read].sort((p, q) => p.box[0] - q.box[0]).map((l) => l.c).join("")).toBe("NHO");
  });

  it("tells a round letter between round letters by the capitals one letter further: the small o of an HOOoCCH", () => {
    const o = glyphShape("o", FACE.O.parts.map((p) => pts(p)), 0.72);
    const word = (small: number): FigureDrawn => ({ paths: [...outlined("HOO", 100, 100), ...outlined("O", 122.8, 100, small), ...outlined("CCH", 122.8 + 0.78 * small, 100)], letters: [], pictures: [] });
    const text = (f: FigureDrawn, known = [o, ...KNOWN]) => shapeLetters(shapesOf(f), 14.4, known).sort((p, q) => p.box[0] - q.box[0]).map((l) => l.c).join("");
    expect([text(word(7)), text(word(10))]).toEqual(["HOOoCCH", "HOOOCCH"]);
    // (one set low between an H and a C, a count there, is told by none of them: only the O before the H stands low enough to be on its line)
    const count: FigureDrawn = { paths: [...outlined("H", 100, 100), ...outlined("O", 107.4, 100.8), ...outlined("H", 115.2, 100), ...outlined("O", 122.6, 101.9, 6), ...outlined("C", 127.6, 100)], letters: [], pictures: [] };
    expect(text(count, [...KNOWN, o])).toBe("HOHOC");
    // (a capital by them it is, whatever stands nearest: the O of a CO2 matched as a small o, its count off its line)
    const low: FigureDrawn = { paths: [...outlined("HC", 100, 100), ...outlined("O", 114.4, 100), ...outlined("N", 122.4, 102.2, 6)], letters: [], pictures: [] };
    expect(text(low)).toBe("HCON");
  });

  it("reads a stem with a dot over it, both plain strokes, as an i where the stem is lower than the letters beside it: as tall as they, it is an l and a mark of its own", () => {
    const i = glyphShape("i", [pts([[0.07, -0.52], [0.16, -0.52], [0.16, 0], [0.07, 0]]), pts([[0.06, -0.73], [0.17, -0.73], [0.17, -0.62], [0.06, -0.62]])], 0.72);
    const box = (x0: number, y0: number, x1: number, y1: number): FigurePath => ({ fill: "#000000ff", stroke: null, width: 0, d: [["M", x0, y0], ["L", x1, y0], ["L", x1, y1], ["L", x0, y1], ["Z"]] });
    const stem = (tall: number): FigureDrawn => ({
      paths: [...outlined("H", 100, 100), { ...stroke([108, 100], [108, 100 - tall]), width: 0.9 }, box(107.45, 98 - tall, 108.55, 99.1 - tall)],
      letters: [],
      pictures: [],
    });
    const text = (tall: number) => shapeLetters(shapesOf(stem(tall)), 14.4, [i, ...KNOWN]).sort((p, q) => p.box[0] - q.box[0]).map((l) => l.c).join("");
    expect([text(5.2), text(7.2)]).toEqual(["Hi", "Hl"]);
  });

  it("keeps what a letter is as near to, and doubts one drawn far less often than another of its shape", () => {
    const like = (c: string, of: string) => glyphShape(c, FACE[of].parts.map((p) => pts(p)), 0.72);
    const label = (text: string | FigurePath[], known: GlyphShape[] = KNOWN) => {
      const f: FigureDrawn = { paths: [stroke([60, 112], [80, 100]), stroke([80, 100], [100, 112]), stroke([100, 112], [114, 104]), ...(typeof text === "string" ? outlined(text, 115, 104) : text)], letters: [], pictures: [] };
      const a = readFigure(f, () => true, known).atoms.find((x) => x.label)!;
      return [a.label, a.near, a.unsure];
    };
    expect(label("NH")).toEqual(["NH", undefined, undefined]);
    // (an M of an N's very shape: either may have been drawn; a capital is not told as a small letter, whose height it has not)
    expect(label("NH", [like("M", "N"), ...KNOWN])).toEqual(["MH", ["NH"], undefined]);
    expect(label("NH", [...KNOWN, like("n", "N")])[1]).toBeUndefined();
    // (a D of an O's: the O is offered, an O's never the D; a CI, a CO's Co are said whatever they read as)
    expect(label("OH", [like("D", "O"), ...KNOWN])).toEqual(["DH", ["OH"], undefined]);
    expect(label("Cl", [like("I", "l"), ...KNOWN])).toEqual(["CI", ["Cl"], ['Its letters are drawn as shapes: read as "CI".']]);
    expect(label("OH", [...KNOWN, like("D", "O")])).toEqual(["OH", undefined, undefined]);
    // (nor is a count told as a letter)
    expect(label("NH", [like("2", "N"), ...KNOWN]).slice(0, 2)).toEqual(["2H", undefined]);
    // (a small o by a C, before or after it, is a carbonyl's O sooner than a cobalt's; an s after an O a sulfonyl's S sooner than an
    //  osmium's, a count between them or not)
    const o = [like("o", "O"), ...KNOWN];
    const s = [like("s", "C"), like("S", "C"), like("2", "N"), ...KNOWN.filter((k) => k.c !== "C" && k.c !== "N")];
    const doubted = (l: string) => [`Its letters are drawn as shapes: read as "${l}".`];
    expect(label([...outlined("C", 115, 104), ...outlined("O", 122.4, 104, 8)], o)).toEqual(["Co", ["CO"], doubted("Co")]);
    expect(label([...outlined("O", 115, 104, 8), ...outlined("C", 121.4, 104)], o)).toEqual(["oC", ["OC"], doubted("oC")]);
    expect(label([...outlined("O", 115, 104), ...outlined("C", 123, 104, 8)], s)).toEqual(["Os", ["OS"], doubted("Os")]);
    // (a sO at the beginning is an Os turned round; after a T it is a tosylate's)
    const t = [like("T", "l"), ...s];
    expect(label([...outlined("C", 115, 104, 8), ...outlined("O", 121, 104)], s)).toEqual(["sO", ["SO"], doubted("sO")]);
    expect(label([...outlined("l", 115, 104), ...outlined("C", 117.4, 104, 8), ...outlined("O", 123.6, 104)], t)[2]).toBeUndefined();
    expect(label([...outlined("O", 115, 104), ...outlined("N", 122.8, 106, 6), ...outlined("C", 127.4, 104, 8)], s)[2]).toEqual(doubted("O2s"));
  });

  /** A star, filled: its middle, how far its points and the corners between them lie, its arms. */
  const star = (cx: number, cy: number, r: number, inner: number, arms = 6): FigurePath => ({
    fill: "#000000ff",
    stroke: null,
    width: 0,
    d: [...Array.from({ length: 2 * arms }, (_, k): PathStep => [k ? "L" : "M", cx + (k % 2 ? inner : r) * Math.sin((k * Math.PI) / arms), cy - (k % 2 ? inner : r) * Math.cos((k * Math.PI) / arms)]), ["Z"]],
  });
  const CHAIN = [stroke([60, 112], [80, 100]), stroke([80, 100], [100, 112]), stroke([100, 112], [114, 104]), ...outlined("OH", 115, 104)];

  it("takes a small round dot by an atom for a radical's electron, and no star: it fills half of its box", () => {
    const dots = (mark: FigurePath) => readFigure({ paths: [...CHAIN, mark], letters: [], pictures: [] }, () => true, KNOWN).atoms.reduce((t, a) => t + (a.dots ?? 0), 0);
    const disc: FigurePath = { fill: "#000000ff", stroke: null, width: 0, d: [...ring(80, 94, 1.3, 1.3).map(([x, y], i): PathStep => [i ? "L" : "M", x, y]), ["Z"]] };
    expect([dots(disc), dots(star(80, 94, 1.4, 0.45))]).toEqual([1, 0]);
  });

  it("takes a star after a label for the plus it is as near to, and says so: a plus is taken without a word", () => {
    const cross: [number, number][] = [[0.2, -0.6], [0.3, -0.6], [0.3, -0.4], [0.5, -0.4], [0.5, -0.3], [0.3, -0.3], [0.3, -0.1], [0.2, -0.1], [0.2, -0.3], [0, -0.3], [0, -0.4], [0.2, -0.4]];
    const known = [...KNOWN, glyphShape("+", [pts(cross)], 0.72)];
    const plus: FigurePath = { fill: "#000000ff", stroke: null, width: 0, d: [...pts(cross, 10, 131, 102).map((q, i): PathStep => [i ? "L" : "M", q.x, q.y]), ["Z"]] };
    const by = (mark: FigurePath) => {
      const a = readFigure({ paths: [...CHAIN, mark], letters: [], pictures: [] }, () => true, known).atoms.find((x) => x.label)!;
      return [a.label, a.marked, a.unsure];
    };
    expect(by(plus)).toEqual(["OH", 1, undefined]);
    expect(by(star(133.5, 98.5, 2.5, 0.7, 5))).toEqual(["OH", 1, ['The mark by it is drawn as a shape: read as "+".']]);
  });

  it("reads nothing as letters without the letters' shapes to match", () => {
    const f: FigureDrawn = { paths: outlined("OH", 100, 100), letters: [], pictures: [] };
    expect(shapeLetters(shapesOf(f), 14.4, [])).toEqual([]);
  });
});
