/**
 * The filled pieces that round off a drawing's joints: a ring drawn alone, or a chain with narrow corners, has more of them than bonds. Each is read
 * from Meno's drawing of it, in every style, turned and mirrored, as the molecule it was drawn from, nothing said; and a wedge with a thick
 * line's end beside it - a bar, a band, a highlight - stays the bond it is.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import type { FigureDrawn, FigureLetter, FigurePath } from "../../../../lib/figure/drawn";
import { figureOfSvg, letterAt } from "../../../../testing/drawnFigure";
import { measured } from "../../../../testing/timeouts";
import { partFormula } from "../chem/cleanUp";
import { identityOfDrawn } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import type { Model } from "../store/types";
import { figureFrom } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";

const doc = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings } as unknown as Parameters<typeof drawingSvg>[1];

type Place = (x: number, y: number, i: number) => [number, number];
const asDrawn: Place = (x, y) => [x, y];

/** Meno's drawing of a structure in a style, its atoms where `place` has them, turned, and mirrored where `flip`. */
function drawn(smiles: string, preset: string, turn: number, flip: boolean, place = asDrawn): { model: Model; figure: FigureDrawn } {
  const plain = drawnFromSmiles(smiles) as Model;
  const [c, s, f] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180), flip ? -1 : 1];
  const atoms = plain.atoms.map((a, i) => {
    const [x, y] = place(a.x, a.y, i);
    return { ...a, x: f * x * c - y * s, y: f * x * s + y * c };
  });
  const model = { ...plain, atoms };
  const style = styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]);
  return { model, figure: figureOfSvg(drawingSvg(model, aromatic, style, false)) };
}

/** What a figure is read as: its formula, and all that is said of it. */
function told(figure: FigureDrawn): { formula: string; said: string[]; model: Model } {
  const r = figureFrom(figure, "a".repeat(64), 0);
  if ("none" in r) throw new Error(r.none);
  const said = [...r.model.atoms, ...r.model.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []);
  return { formula: partFormula(r.model), said: [...said, ...(r.left ? [r.left] : [])], model: r.model };
}

/** Whether a structure is read as itself in every style and three ways round. */
function readsInEveryStyle(smiles: string, formula: string, place?: Place): void {
  for (const { id } of STYLE_PRESETS)
    for (const [turn, flip] of [[0, false], [13, true], [100, false]] as const) {
      const { model, figure } = drawn(smiles, id, turn, flip, place);
      const r = told(figure);
      expect([id, turn, r.formula, r.said]).toEqual([id, turn, formula, []]);
      expect(identityOfDrawn(r.model).text).toBe(identityOfDrawn(model).text);
    }
}

/** A ring of `n` even about its middle, its bonds 1.5 long; pressed flat to `q` of its height. */
const even = (n: number, q = 1): Place => (_x, _y, i) => {
  const [turn, r] = [(2 * Math.PI * i) / n, 0.75 / Math.sin(Math.PI / n)];
  return [r * Math.cos(turn), q * r * Math.sin(turn)];
};
/** A chain's atoms up and down, its corners `deg` wide, its bonds 1.5 long. */
const zigzag = (deg: number): Place => (_x, _y, i) => [i * 1.5 * Math.sin((deg * Math.PI) / 360), i % 2 ? 1.5 * Math.cos((deg * Math.PI) / 360) : 0];

const RINGS: [string, string, string, Place?][] = [
  ["cycloheptane", "C1CCCCCC1", "C7H14"],
  ["cyclooctane", "C1CCCCCCC1", "C8H16"],
  ["cyclooctatetraene", "C1=CC=CC=CC=C1", "C8H8"],
  ["1,5-cyclooctadiene", "C1CC=CCCC=C1", "C8H12"],
  ["the tropylium ion", "[CH+]1C=CC=CC=C1", "C7H7+"],
  ["methylcyclooctane", "CC1CCCCCCC1", "C9H18"],
  ["azulene", "c1ccc2cccc2cc1", "C10H8"],
  ["two rings of seven", "C1CCCCCC1.C1CCCCCC1", "C14H28"],
  ["cyclononane, an even ring", "C1CCCCCCCC1", "C9H18", even(9)],
  ["cyclodecane, an even ring", "C1CCCCCCCCC1", "C10H20", even(10)],
  ["cyclohexadecane, an even ring", "C1CCCCCCCCCCCCCCC1", "C16H32", even(16)],
  ["cyclopentane pressed flat", "C1CCCC1", "C5H10", even(5, 0.5)],
  ["cyclohexane pressed flat", "C1CCCCC1", "C6H12", even(6, 0.5)],
  ["cyclodecane pressed flat", "C1CCCCCCCCC1", "C10H20", even(10, 0.5)],
  ["a chain of five with corners of 42 degrees", "CCCCC", "C5H12", zigzag(42)],
  ["a chain of five with corners of 30 degrees", "CCCCC", "C5H12", zigzag(30)],
];

describe("a structure with more joints than bonds, its corners' pieces no wedges", () => {
  for (const [name, smiles, formula, place] of RINGS)
    it(`reads ${name} as ${formula} in every style`, { timeout: measured(1500) }, () => readsInEveryStyle(smiles, formula, place));
});

describe("a ring among other bonds, read as before", () => {
  // (these guard what the pieces must not move: a ring whose bonds are the more by themselves, and one beside another structure)
  for (const [name, smiles, formula] of [
    ["cyclopentane", "C1CCCC1", "C5H10"],
    ["cyclohexane", "C1CCCCC1", "C6H12"],
    ["guaiazulene", "CC(C)c1ccc(C)c2ccc(C)c2c1", "C15H18"],
    ["benzocycloheptene", "C1CCc2ccccc2CC1", "C11H14"],
    ["a ring of eight beside ethanol", "C1CCCCCCC1.CCO", "C10H22O"],
    ["azulene beside benzene", "c1ccc2cccc2cc1.c1ccccc1", "C16H14"],
  ] as const)
    it(`reads ${name} as ${formula} in every style`, { timeout: measured(1500) }, () => readsInEveryStyle(smiles, formula));
});

type At = [number, number];
const BOND = 14.4;
const to = ([x, y]: At, deg: number, n = 1): At => [x + n * BOND * Math.cos((deg * Math.PI) / 180), y - n * BOND * Math.sin((deg * Math.PI) / 180)];
const line = (width: number, ...pts: At[]): FigurePath => ({ fill: null, stroke: "#000000ff", width, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y]) });
/** A filled wedge from a point, 2.4 wide at its far end. */
const wedge = (p: At, q: At): FigurePath => {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const [nx, ny] = [(-1.2 * (q[1] - p[1])) / d, (1.2 * (q[0] - p[0])) / d];
  return { fill: "#000000ff", stroke: null, width: 0, d: [["M", ...p], ["L", q[0] + nx, q[1] + ny], ["L", q[0] - nx, q[1] - ny], ["Z"]] };
};
/** A label's letters in a row, the middle of the first at a point; a digit small and low. */
function label(text: string, [x, y]: At): FigureLetter[] {
  const out: FigureLetter[] = [];
  let left = NaN;
  for (const c of text) {
    const digit = /\d/.test(c);
    const [size, foot] = [digit ? 7 : 10, digit ? y + 5.6 : y + 3.6];
    const room = letterAt(c, 0, foot, size).loose![2];
    if (Number.isNaN(left)) left = x - room / 2;
    out.push(letterAt(c, left, foot, size));
    left += room;
  }
  return out;
}

describe("a wedge with a thick line's end beside it is a bond", () => {
  const c: At = [300, 300];
  const thick = (width: number, from: number, long: number, deg: number) => line(width, to(c, deg, from / BOND), to(c, deg, (from + long) / BOND));
  /** Bonds round one carbon: a filled wedge or a line each, to a label or a methyl. */
  const around = (bonds: [number, "wedge" | "line", string][]) => ({
    paths: bonds.map(([deg, kind, text]) => {
      const end = to(c, deg, text ? 0.58 : 1);
      return kind === "wedge" ? wedge(c, end) : line(0.6, c, end);
    }),
    letters: bonds.flatMap(([deg, , text]) => (text ? label(text, to(c, deg)) : [])),
  });
  const amino = around([[30, "wedge", "OH"], [150, "line", "NH2"]]);
  const chloro = around([[30, "wedge", "F"], [150, "wedge", "Cl"], [270, "wedge", ""]]);
  const read = (f: { paths: FigurePath[]; letters: FigureLetter[] }, ...more: FigurePath[]) => told({ paths: [...f.paths, ...more], letters: f.letters, pictures: [] });

  it("aminomethanol beside a bar: one wedge, one line, both to labels", () => {
    expect(read(amino)).toMatchObject({ formula: "CH5NO", said: [] });
    for (const [width, from, long, deg] of [[7, 0, 60, 45], [7, 2, 80, 10], [7, 6, 80, 10], [9, 6, 80, 10], [12, 12, 60, 10]] as const)
      expect([width, from, read(amino, thick(width, from, long, deg)).formula]).toEqual([width, from, "CH5NO"]);
  });

  it("1-chloro-1-fluoroethane beside a band: its three bonds wedges, two to labels", () => {
    expect(read(chloro)).toMatchObject({ formula: "C2H4ClF", said: [] });
    for (const [width, from, long, deg] of [[7, 6, 60, 10], [9, 6, 60, 10], [9, 12, 80, 10], [12, 12, 60, 45]] as const)
      expect([width, from, read(chloro, thick(width, from, long, deg)).formula]).toEqual([width, from, "C2H4ClF"]);
  });

  it("isobutane and neopentane without a letter, a highlight over them", () => {
    const butane = around([[30, "wedge", ""], [150, "wedge", ""], [270, "wedge", ""]]);
    for (const [width, from] of [[12, 2], [12, 6], [16, 12]] as const) expect([width, from, read(butane, thick(width, from, 80, 90)).formula]).toEqual([width, from, "C4H10"]);
    const neo = around([[0, "wedge", ""], [90, "wedge", ""], [180, "wedge", ""], [270, "line", ""]]);
    const small: At = [380, 300];
    const propane = line(0.6, small, to(small, 30, 0.5), to(to(small, 30, 0.5), -30, 0.5));
    for (const width of [12, 16]) expect([width, read(neo, propane, thick(width, 0, 60, 45)).formula]).toEqual([width, "C8H20"]);
  });

  it("1-chloro-1-fluoroethane with a bar beside each of its three bonds' far ends: one line's end at each, no joint", () => {
    const beside = (width: number) => [30, 150, 270].map((deg) => line(width, to(to(c, deg), deg + 20, 3 / BOND), to(to(c, deg), deg + 20, 2 + 3 / BOND)));
    for (const width of [9, 12]) expect([width, read(chloro, ...beside(width)).formula]).toEqual([width, "C2H4ClF"]);
  });

  it("1-chloro-1-fluoroethane at the corner of a thick frame, where two lines end", () => {
    // (the wedge's tip lies by the ends of two alike lines, as a joint's piece does, but at this one corner only)
    for (const width of [7, 9]) {
      const [p, q] = [to(c, 230, 3 / BOND), to(to(c, 230, 3 / BOND), 185, 2.5)];
      const [r, s] = [to(q, 275, 2.5), to(p, 275, 2.5)];
      expect([width, read(chloro, line(width, p, q), line(width, q, r), line(width, r, s), line(width, s, p)).formula]).toEqual([width, "C2H4ClF"]);
    }
  });
});
