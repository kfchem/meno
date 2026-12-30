/**
 * A label's small i in a picture - a stem and a dot over it, each smaller or thinner than a letter - is read as an i, and ink beside a label
 * that is read as nothing is said. The pictures are painted here, in Meno's own typeface upright, bold and leaning, with a capital I and a small
 * l drawn as plain bars, as most sans-serif typefaces draw them: an i, an I and an l then differ by the dot and by a stem's height alone.
 */
import { readFileSync } from "node:fs";
import { parse, type Font } from "opentype.js/dist/opentype.mjs";
import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigurePath, PathStep, Point } from "../../../../lib/figure/drawn";
import { glyphShape, type GlyphShape } from "../../../../lib/figure/glyphs";
import { LETTERS } from "../../../../lib/figure/letters";
import { BOLD_BAR } from "../../../../lib/figure/structure";
import { painted } from "../../../../testing/paintedFigure";
import { measured } from "../../../../testing/timeouts";
import { partFormula } from "../chem/formulasWritten";
import { figureFrom, pictureResult } from "./figures";
import { pictureRead } from "./tracedPicture";

const FACES = ["Regular", "Bold", "Italic"] as const;
type Face = (typeof FACES)[number];
const fonts = Object.fromEntries(
  FACES.map((f) => {
    const b = readFileSync(`src-tauri/resources/fonts/IBMPlexSans-${f}.ttf`);
    return [f, parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)];
  }),
) as Record<Face, Font>;

/** A letter's outlines in ems, y down, and how far on the next one stands. */
function letter(c: string, face: Face): { parts: Point[][]; on: number } {
  const stem = face === "Bold" ? 0.15 : 0.09;
  if (c === "I" || c === "l") {
    const [h, lean] = [c === "I" ? 0.698 : 0.74, face === "Italic" ? 0.2 : 0];
    const at = (x: number, y: number): Point => ({ x: x - y * lean, y });
    return { parts: [[at(0.08, -h), at(0.08 + stem, -h), at(0.08 + stem, 0), at(0.08, 0)]], on: 0.16 + stem };
  }
  const g = fonts[face].charToGlyph(c);
  const parts: Point[][] = [];
  let p: Point = { x: 0, y: 0 };
  for (const s of g.getPath(0, 0, 1).commands) {
    if (s.type === "Z") continue;
    const q = { x: s.x, y: s.y };
    if (s.type === "M") parts.push([q]);
    else if (s.type === "L") parts[parts.length - 1].push(q);
    else {
      const c1 = { x: s.x1, y: s.y1 };
      const c2 = s.type === "C" ? { x: s.x2, y: s.y2 } : null;
      const mix = (...ps: [Point, number][]): Point => ({ x: ps.reduce((t, [r, k]) => t + r.x * k, 0), y: ps.reduce((t, [r, k]) => t + r.y * k, 0) });
      for (let i = 1; i <= 6; i++) {
        const [t, u] = [i / 6, 1 - i / 6];
        parts[parts.length - 1].push(c2 ? mix([p, u * u * u], [c1, 3 * u * u * t], [c2, 3 * u * t * t], [q, t * t * t]) : mix([p, u * u], [c1, 2 * u * t], [q, t * t]));
      }
    }
    p = q;
  }
  return { parts, on: (g.advanceWidth ?? 500) / 1000 };
}

const KNOWN: GlyphShape[] = [...LETTERS].map((c) => glyphShape(c, letter(c, "Regular").parts, 0.698));

type Ink = (p: Point) => FigurePath[];
/**
 * A benzene ring with one label, as a chemist's picture has it: the label's letters from `text` - a digit small and low - the letter `anchor`
 * of it where the atom is, at the ring's right or left; what `more` draws beside it, given where that letter is.
 */
function drawing(text: string, anchor: number, side: "right" | "left", face: Face, bond: number, more?: Ink): FigureDrawn {
  const s = side === "right" ? 1 : -1;
  const size = 0.7 * bond;
  const ink = "#000000ff";
  const line = (a: Point, b: Point): FigurePath => ({ fill: null, stroke: ink, width: 0.045 * bond, d: [["M", a.x, a.y], ["L", b.x, b.y]] });
  const corner = (k: number, r = 1): Point => ({ x: r * bond * Math.cos((k * Math.PI) / 3), y: r * bond * Math.sin((k * Math.PI) / 3) });
  const paths: FigurePath[] = [];
  for (let k = 0; k < 6; k++) {
    paths.push(line(corner(k), corner(k + 1)));
    if (k % 2) {
      const [a, b] = [corner(k, 0.8), corner(k + 1, 0.8)];
      paths.push(line(a, b));
    }
  }
  const atom = { x: 2 * s * bond, y: 0 };
  const small = (c: string) => (/\d/.test(c) ? 0.72 : 1);
  const on = (c: string) => letter(c, face).on * small(c) * size;
  let x = atom.x - on(text[anchor]) / 2 - [...text.slice(0, anchor)].reduce((t, c) => t + on(c), 0);
  for (const c of text) {
    const y = 0.35 * size + (small(c) < 1 ? 0.18 * size : 0);
    const d = letter(c, face).parts.flatMap((ps) => [...ps.map((q, i): PathStep => [i ? "L" : "M", x + q.x * small(c) * size, y + q.y * small(c) * size]), ["Z"] as PathStep]);
    paths.push({ fill: ink, stroke: null, width: 0, d });
    x += on(c);
  }
  // (the bond ends before the letter of the label that is nearest the ring)
  const before = (s > 0 ? [...text.slice(0, anchor)] : [...text.slice(anchor + 1)]).reduce((t, c) => t + on(c), 0);
  const near = atom.x - s * (before + on(text[anchor]) / 2 + 0.12 * bond);
  paths.push(line({ x: s * bond, y: 0 }, { x: near, y: 0 }), ...(more?.(atom) ?? []));
  return { paths, letters: [], pictures: [] };
}
const picture = (...of: Parameters<typeof drawing>) => painted(drawing(...of));

/** What a picture's structure is read as - its formula - and what is said of it anywhere. */
function told(p: ReturnType<typeof picture>): [string, string[]] {
  const { width, height, data } = p.pixels;
  const r = pictureRead({ width, height, data: data.buffer as ArrayBuffer, at: p.at, known: KNOWN, letters: [] });
  if ("none" in r) return [r.none, []];
  return toldOf(pictureResult(r, (x, y) => ({ sha256: "a".repeat(64), x, y, bond: r.bond })));
}
function toldOf(g: ReturnType<typeof pictureResult>): [string, string[]] {
  // (refused, none of it taken: why is what is said)
  if ("none" in g) return [g.none, [g.none]];
  const said = [...g.model.atoms, ...g.model.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []);
  return [partFormula(g.model), [...said, ...(g.left ? [g.left] : [])]];
}

// (each label as it is written to the right of a ring, and to its left; the letter that is the atom, by its place; the formula with its phenyl)
const LABELS: [string, number, string, number, string][] = [
  ["SiMe3", 0, "Me3Si", 3, "C6H5SiMe3"],
  ["OSiMe3", 0, "Me3SiO", 5, "C6H5OSiMe3"],
  ["SitBuMe2", 0, "Me2tBuSi", 6, "C6H5SitBuMe2"],
  ["SiiPr3", 0, "iPr3Si", 4, "C6H5SiiPr3"],
  ["OiPr", 0, "iPrO", 3, "C6H5OiPr"],
  ["CO2iPr", 0, "iPrO2C", 5, "C6H5CO2iPr"],
  ["NiPr2", 0, "iPr2N", 4, "C6H5NiPr2"],
  ["iPr", 0, "iPr", 2, "C6H5iPr"],
  ["iBu", 0, "iBu", 2, "C6H5iBu"],
  ["Li", 0, "Li", 0, "C6H5Li"],
  ["SiH3", 0, "H3Si", 2, "C6H8Si"],
  ["TiCl3", 0, "Cl3Ti", 3, "C6H5TiCl3"],
];

/** Every label of a list at a ring's right and left, at two sizes: its name and size, and what is read and said. */
const each = (labels: typeof LABELS, face: Face) =>
  labels.flatMap(([right, i, left, j, formula]) =>
    [14.4, 28.8].flatMap((bond) => [
      { which: `${right} right ${bond}`, formula, told: told(picture(right, i, "right", face, bond)) },
      { which: `${left} left ${bond}`, formula, told: told(picture(left, j, "left", face, bond)) },
    ]),
  );
/** Those read as something else with nothing said. */
const silent = (labels: typeof LABELS, face: Face) => each(labels, face).filter((r) => r.told[0] !== r.formula && !r.told[1].length);

describe("a small i in a picture's label", () => {
  it("is read as an i in the typeface the letters are known in, with nothing said", { timeout: measured(9000) }, () => {
    // (three are said to be unsure: Li, whose L is read as bonds, an iPr whose r is by the bond's end, and Me2tBuSi set small)
    const doubtful = ["Li right 14.4", "Li right 28.8", "iPr left 14.4", "iPr left 28.8", "Li left 14.4", "Li left 28.8", "Me2tBuSi left 14.4"];
    const all = each(LABELS, "Regular");
    expect(all.filter((r) => r.told[0] === r.formula && !r.told[1].length).map((r) => r.which)).toEqual(all.map((r) => r.which).filter((w) => !doubtful.includes(w)));
    expect(all.filter((r) => doubtful.includes(r.which) && !r.told[1].length)).toEqual([]);
  });

  it("is never lost in silence in bold or leaning letters", { timeout: measured(18000) }, () => {
    for (const face of ["Bold", "Italic"] as const) expect([face, silent(LABELS, face)]).toEqual([face, []]);
  });

  it("is told from an I, an l and a 1: a chlorine drawn with either, an iodine, a pivalate, a boronate, each itself or said", { timeout: measured(18000) }, () => {
    const others: typeof LABELS = [
      ["Cl", 0, "Cl", 0, "C6H5Cl"],
      ["CI", 0, "CI", 0, "C6H5Cl"],
      ["COCl", 0, "ClOC", 3, "C6H5COCl"],
      ["SO2Cl", 0, "ClO2S", 4, "C6H5SO2Cl"],
      ["I", 0, "I", 0, "C6H5I"],
      ["OI", 0, "IO", 1, "C6H5OI"],
      ["OPiv", 0, "PivO", 3, "C6H5OPiv"],
      ["BPin", 0, "PinB", 3, "C6H5BPin"],
      ["Bpin", 0, "pinB", 3, "C6H5Bpin"],
    ];
    for (const face of FACES) expect([face, silent(others, face)]).toEqual([face, []]);
    const sure = each(others, "Regular").filter((r) => r.told[0] === r.formula && !r.told[1].length);
    expect(sure.map((r) => r.which)).toEqual(expect.arrayContaining(["Cl left 14.4", "CI left 14.4", "OPiv right 14.4", "PivO left 28.8", "ClO2S left 28.8"]));
  });
});

describe("a picture's label whose letters' strokes lie on one line with one another", () => {
  it("is read by its letters, none taken for the corner of a bond drawn behind another", { timeout: measured(4000) }, () => {
    // (each at the size where a stroke of one letter runs on in the next: S and 3, C and 3, F and 3, O and e, s and H)
    const set: [string, number, "right" | "left", number, string][] = [
      ["H3Si", 2, "left", 14.4, "C6H8Si"],
      ["F3C", 2, "left", 20, "C6H5CF3"],
      ["F3CO", 3, "left", 20, "C6H5OCF3"],
      ["OCF3", 0, "right", 17, "C6H5OCF3"],
      ["MeO", 2, "left", 14.4, "C6H5OMe"],
      ["AsH2", 0, "right", 14.4, "C6H7As"],
    ];
    expect(set.map(([text, i, side, bond]) => [text, told(picture(text, i, side, "Regular", bond))])).toEqual(set.map(([text, , , , formula]) => [text, [formula, []]]));
  });
});

describe("ink beside a label read as nothing", () => {
  const ink = "#000000ff";
  const dot = (x: number, y: number, r: number): FigurePath => ({
    fill: ink,
    stroke: null,
    width: 0,
    d: [...Array.from({ length: 16 }, (_, k): PathStep => [k ? "L" : "M", x + r * Math.cos((k * Math.PI) / 8), y + r * Math.sin((k * Math.PI) / 8)]), ["Z"]],
  });
  const bar = (x0: number, y0: number, x1: number, y1: number): FigurePath => ({ fill: null, stroke: ink, width: 0.05 * BOND, d: [["M", x0, y0], ["L", x1, y1]] });
  const BOND = 20;
  /** A sign set raised and small at a label's far end, `p` where the label's atom is. */
  const signBy = (c: string, text: string, anchor: number, side: "left" | "right", face: Face, p: Point): FigurePath => {
    const [size, k] = [0.7 * BOND, 0.6];
    const on = (t: string) => [...t].reduce((n, q) => n + letter(q, face).on * (/\d/.test(q) ? 0.72 : 1) * size, 0);
    const from = p.x - on(text[anchor]) / 2;
    const x = side === "left" ? from - on(text.slice(0, anchor)) - (letter(c, face).on * k + 0.02) * size : from + on(text) + 0.02 * size;
    const d = letter(c, face).parts.flatMap((ps) => [...ps.map((q, i): PathStep => [i ? "L" : "M", x + q.x * k * size, p.y - 0.1 * size + q.y * k * size]), ["Z"] as PathStep]);
    return { fill: ink, stroke: null, width: 0, d };
  };
  const phenol = (more: Ink) => told(picture("OH", 0, "right", "Regular", BOND, more));

  it("is said: a dot or two over it, a dash, a stop after it", { timeout: measured(3000) }, () => {
    const marks: Record<string, Ink> = {
      pair: (p) => [dot(p.x - 0.08 * BOND, p.y - 0.42 * BOND, 0.035 * BOND), dot(p.x + 0.08 * BOND, p.y - 0.42 * BOND, 0.035 * BOND)],
      dot: (p) => [dot(p.x, p.y - 0.42 * BOND, 0.045 * BOND)],
      dash: (p) => [bar(p.x + 0.75 * BOND, p.y - 0.4 * BOND, p.x + 0.95 * BOND, p.y - 0.4 * BOND)],
      stop: (p) => [dot(p.x + 0.85 * BOND, p.y + 0.22 * BOND, 0.045 * BOND)],
    };
    for (const [name, more] of Object.entries(marks)) {
      const [formula, said] = phenol(more);
      expect([name, formula, said.length > 0]).toEqual([name, "C6H6O", true]);
    }
  });

  it("is said by any letter of a label, however far from its atom: a sign, a star or a dash before a label written to the left, a star after one", { timeout: measured(9000) }, () => {
    for (const face of ["Regular", "Bold"] as const)
      for (const c of ["+", "*", "\u2013"])
        for (const [text, anchor, side] of [["Me2S", 3, "left"], ["Bu3P", 3, "left"], ["SMe2", 0, "right"]] as const) {
          if (c === "+" && side === "right") continue;
          const [formula, said] = told(picture(text, anchor, side, face, BOND, (p) => [signBy(c, text, anchor, side, face, p)]));
          expect([face, c, text, formula, said.length > 0]).toEqual([face, c, text, formula, true]);
        }
  });

  it("is said at a ring's bare carbon too: a radical's dot, which no picture's dot is read as", { timeout: measured(2000) }, () => {
    expect(phenol((p) => [dot(p.x - 3.42 * BOND, p.y, 0.05 * BOND)])[1]).toContain("Ink beside it in the picture was read as no letter.");
  });

  it("is not looked for a bond away, nor in the dots a line's ends are drawn with", { timeout: measured(2000) }, () => {
    expect(phenol(() => [])).toEqual(["C6H6O", []]);
    expect(phenol((p) => [dot(p.x, p.y + 1.6 * BOND, 0.05 * BOND)])).toEqual(["C6H6O", []]);
    expect(phenol((p) => [dot(p.x - BOND, p.y, 0.05 * BOND), dot(p.x - 3 * BOND, p.y, 0.05 * BOND)])).toEqual(["C6H6O", []]);
  });
});

describe("a picture's one bold bond", () => {
  it("is said, for it may be a wedge, a hash or two lines run together", { timeout: measured(1500) }, () => {
    const thick = (p: Point): FigurePath => ({ fill: null, stroke: "#000000ff", width: 5, d: [["M", p.x - 24, p.y], ["L", p.x - 36, p.y + 20.8]] });
    const [plain, bold] = [() => [], (p: Point) => [thick(p)]].map((more) => told(picture("OH", 0, "right", "Regular", 24, more)));
    expect(plain).toEqual(["C6H6O", []]);
    // (as thick as that, it is said of the bond too that it may be a bar)
    expect(bold).toEqual(["C6H6O", ["One bond alone is read as drawn bold: it may be a wedge, a hash or two lines run together.", BOLD_BAR]]);
  });
});

describe("a page's label drawn as outlines", () => {
  it("keeps a sign close after it, which is no scheme's plus: a silyl's is said, an ammonium's is its charge", { timeout: measured(1500) }, () => {
    const page = (text: string, gap: number) => {
      const size = 0.7 * 16;
      const on = [...text].reduce((n, q) => n + letter(q, "Regular").on * (/\d/.test(q) ? 0.72 : 1) * size, 0);
      const plus = (p: Point): FigurePath => {
        const [x, y] = [p.x - (letter(text[0], "Regular").on / 2) * size + on + gap * size, p.y - 0.1 * size];
        const d = letter("+", "Regular").parts.flatMap((ps) => [...ps.map((q, i): PathStep => [i ? "L" : "M", x + q.x * 0.6 * size, y + q.y * 0.6 * size]), ["Z"] as PathStep]);
        return { fill: "#000000ff", stroke: null, width: 0, d };
      };
      const g = figureFrom(drawing(text, 0, "right", "Regular", 16, (p) => [plus(p)]), "a".repeat(64), 0, KNOWN);
      return [...toldOf(g), "none" in g ? 0 : (g.scheme?.pluses?.length ?? 0)] as const;
    };
    expect(page("SiMe3", 0)[1].length).toBeGreaterThan(0);
    expect(page("SiMe3", 0)[2]).toBe(0);
    expect(page("NH3", 0)).toEqual(["C6H8N+", [], 0]);
    // (a space off it is a scheme's)
    expect(page("SiMe3", 0.45)[2]).toBe(1);
  });
});
