/**
 * Pictures holding more than one structure, made from Meno's own drawings (lib/figure/fixtures: each a structure typed in, drawn by
 * Meno in its own style and printed to PDF, as the PDF reader gives it), painted at 300 dpi with their letters given, and read as a
 * picture is (lib/figure/tracedRead `readTracedPicture`). What stands apart is read right, or said:
 * - a salt drawn as two ions apart, its acetate's minus lost: the O left with one bond says so (`openLabels`), however far the Na stands,
 *   and the Na, read as no atom, is said with it as its counter-ion, once (`valenceUnread`, `wordsApart`);;
 * - two neutral molecules apart, alanine beside a ring: each read right, nothing said;
 * - ibuprofen with the bond to its carboxyl left out: the carboxyl, one bond off, is said to be apart (`tinyPieces`);
 * - alanine's OH set half a bond off its bond: the bond's end says the letters that belong to no atom (lib/figure/trace `unreadInk`).
 */
import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigurePath, PathStep } from "../../../../lib/figure/drawn";
import { readFigure, type FigureRead } from "../../../../lib/figure/read";
import { readDrawnLabel } from "../../../../lib/figure/structure";
import { APART_SAID, openIonSaid, readTracedPicture } from "../../../../lib/figure/tracedRead";
import { partFormula } from "../chem/formulasWritten";
import { identityOfDrawn } from "../chem/identityOf";
import { figureLabels, pictureResult } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";
import { measured } from "../../../../testing/timeouts";
import { painted } from "../../../../testing/paintedFigure";
import sodiumAcetate from "../../../../lib/figure/fixtures/sodium-acetate-meno.json";
import alanine from "../../../../lib/figure/fixtures/l-alanine-meno.json";
import dimethylcyclohexane from "../../../../lib/figure/fixtures/dimethylcyclohexane-meno.json";
import ibuprofen from "../../../../lib/figure/fixtures/ibuprofen-meno.json";

const SHA = "a".repeat(64);

/** A drawing moved by `dx`, `dy` points: its paths and its letters. */
function moved(f: FigureDrawn, dx: number, dy = 0): FigureDrawn {
  const step = (s: PathStep): PathStep => [s[0], ...s.slice(1).map((v, i) => (v as number) + (i % 2 ? dy : dx))] as PathStep;
  return {
    paths: f.paths.map((p): FigurePath => ({ ...p, d: p.d.map(step) })),
    letters: f.letters.map((l) => ({ ...l, box: [l.box[0] + dx, l.box[1] + dy, l.box[2] + dx, l.box[3] + dy], ...(l.at ? { at: [l.at[0] + dx, l.at[1] + dy] } : {}), ...(l.loose ? { loose: [l.loose[0] + dx, l.loose[1] + dy, l.loose[2] + dx, l.loose[3] + dy] } : {}) })),
    pictures: [],
  } as FigureDrawn;
}

/** Drawings set side by side in one picture. */
const together = (...fs: FigureDrawn[]): FigureDrawn => ({ paths: fs.flatMap((f) => f.paths), letters: fs.flatMap((f) => f.letters), pictures: [] });

/** Whether all a path's points lie within `r` of a point. */
const within = (p: FigurePath, x: number, y: number, r: number) => p.d.every((s) => s.length < 3 || Math.hypot((s[s.length - 2] as number) - x, (s[s.length - 1] as number) - y) <= r);

function read(f: FigureDrawn): FigureRead {
  const { pixels, at } = painted(f);
  const r = readTracedPicture(pixels, at, [], (l) => readDrawnLabel(l, figureLabels).read, f.letters);
  if ("none" in r) throw new Error(r.none);
  return r;
}

const truth = (smiles: string) => {
  const m = drawnFromSmiles(smiles);
  return { identity: identityOfDrawn(m).text, formula: partFormula(m) };
};

describe("a picture of structures standing apart, made from Meno's drawings", () => {
  it("a salt as two ions far apart, the acetate's minus lost: its O with one bond is said, not read as an acid's", () => {
    const salt = sodiumAcetate as unknown as FigureDrawn;
    // (Meno draws a charge as its sign in a ring beside the atom: the acetate's minus by its single-bonded O, the sodium's plus by the Na)
    const minus = (p: FigurePath) => within(p, 106.9, 96.8, 3.2);
    const plus = (p: FigurePath) => within(p, 146.7, 86, 3.2);
    const anion: FigureDrawn = { paths: salt.paths.filter((p) => !minus(p) && !plus(p)), letters: salt.letters.filter((l) => l.c === "O"), pictures: [] };
    const cation: FigureDrawn = { paths: salt.paths.filter(plus), letters: salt.letters.filter((l) => l.c !== "O"), pictures: [] };
    for (const off of [0, 60, 150]) {
      const r = read(together(anion, moved(cation, off)));
      // (said once, on the O: its sign lost, the Na its counter-ion - not again by the Na)
      const said = r.atoms.flatMap((a) => (a.unsure ?? []).map((u) => [a.label ?? "C", u]));
      expect(said, String(off)).toEqual([["O", openIonSaid("Na")]]);
    }
    // (its minus drawn in its ring, the Na apart: however that ring is traced, the read says something - never an acid in silence)
    const whole: FigureDrawn = { paths: salt.paths.filter((p) => !plus(p)), letters: salt.letters.filter((l) => l.c === "O"), pictures: [] };
    const r = read(together(whole, moved(cation, 150)));
    expect(r.atoms.some((a) => a.unsure?.length)).toBe(true);
  }, measured(6000));

  it("a salt's sodium with its plus in a ring, read alike from its lines and from its picture traced, however far it stands", () => {
    const salt = sodiumAcetate as unknown as FigureDrawn;
    const minus = (p: FigurePath) => within(p, 106.9, 96.8, 3.2);
    const plus = (p: FigurePath) => within(p, 146.7, 86, 3.2);
    const anion: FigureDrawn = { paths: salt.paths.filter((p) => !minus(p) && !plus(p)), letters: salt.letters.filter((l) => l.c === "O"), pictures: [] };
    const cation: FigureDrawn = { paths: salt.paths.filter(plus), letters: salt.letters.filter((l) => l.c !== "O"), pictures: [] };
    // (each atom with its charge, and the letters left: the plus drawn in a ring of pieces, or traced into one filled ring)
    const seen = (r: FigureRead) => ({ atoms: r.atoms.map((a) => `${a.label ?? a.el ?? "C"}${(a.marked ?? a.charge ?? 0) > 0 ? "+" : ""}`), left: r.left.letters.map((l) => l.c).join("") });
    const lines = (f: FigureDrawn) => readFigure(f, (l) => readDrawnLabel(l, figureLabels).read);
    // (set where Meno sets it, the Na is the acetate's ion, its plus its own; a bond or more further off, a word apart, its plus no atom's)
    const expected = { 0: { atoms: ["O", "O", "C", "C", "Na+"], left: "" }, 60: { atoms: ["O", "O", "C", "C"], left: "Na" }, 150: { atoms: ["O", "O", "C", "C"], left: "Na" } };
    for (const off of [0, 60, 150] as const) {
      const f = together(anion, moved(cation, off));
      expect(seen(lines(f)), String(off)).toEqual(expected[off]);
      expect(seen(read(f)), String(off)).toEqual(expected[off]);
    }
  }, measured(6000));

  it("two neutral molecules apart, alanine beside a ring: each read right, nothing said", () => {
    const r = read(together(alanine as unknown as FigureDrawn, moved(dimethylcyclohexane as unknown as FigureDrawn, 90)));
    expect(r.atoms.filter((a) => a.unsure?.length).map((a) => [a.label ?? "C", a.unsure])).toEqual([]);
    const got = pictureResult(r, (x, y) => ({ sha256: SHA, page: 0, x, y, bond: r.bond }));
    if ("none" in got) throw new Error(got.none);
    const t = truth("C[C@@H](C(=O)O)N.C[C@@H]1CCCC[C@H]1C");
    expect(partFormula(got.model)).toBe(t.formula);
    expect(identityOfDrawn(got.model).text).toBe(t.identity);
  }, measured(3000));

  it("ibuprofen with the bond to its carboxyl left out: the carboxyl, a bond off, is said to be apart", () => {
    const f = ibuprofen as unknown as FigureDrawn;
    // (the bond from the CH to the carboxyl's carbon: from (150.1, 104.1) to (162.6, 96.9))
    const cut = (p: FigurePath) => !!p.stroke && within(p, 156.35, 100.5, 7.3) && p.d.length === 2;
    expect(f.paths.filter(cut)).toHaveLength(1);
    const r = read({ ...f, paths: f.paths.filter((p) => !cut(p)) });
    const apart = r.atoms.filter((a) => a.unsure?.includes(APART_SAID));
    expect(apart.map((a) => a.label ?? "C").sort()).toEqual(["C", "O", "OH"]);
  }, measured(3000));
  it("a group's word set off its bond - alanine's OH half a bond too far: the bond's free end says the letters that belong to no atom", () => {
    const f = alanine as unknown as FigureDrawn;
    // (its bond runs from (100.6, 92.6) to (109.0, 97.4): the O and the H moved on along it by half a bond)
    const off = (l: FigureDrawn["letters"][number]) => l.box[1] > 95 && l.box[1] < 98;
    const away: FigureDrawn = { ...f, letters: [...f.letters.filter((l) => !off(l)), ...moved({ paths: [], letters: f.letters.filter(off), pictures: [] }, 6.2, 3.6).letters] };
    const r = read(away);
    const said = r.atoms.flatMap((a) => (a.unsure ?? []).map((u) => [a.label ?? "C", u]));
    // (`unreadInk`: the letters within reach of the bond's end, read in no atom - the end not taken for a methyl in silence)
    expect(said).toEqual([["C", 'A letter or sign beside it in the picture, read as "O", belongs to no atom: a letter of an atom\'s symbol, or a charge\'s sign, was not read.']]);
  }, measured(3000));
});
