import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigureLetter } from "../../../../lib/figure/drawn";
import type { FigureRead } from "../../../../lib/figure/read";
import aldol from "../../../../lib/figure/fixtures/aldol-rdkitrxn.json";
import camphor from "../../../../lib/figure/fixtures/camphor-rdkitacs.json";
import acetate from "../../../../lib/figure/fixtures/sodium-acetate-rdkit.json";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { schemeDrawn } from "./figures";
import { figuresOf, type PageObject } from "../../../../lib/pdf/figures";
import { centreWithin, figureOn, pageStructuresOf, structureAt, structuresOf, type PageStructure } from "./pageStructures";

const read = (s: PageStructure) => {
  if ("none" in s.read) throw new Error(s.read.none);
  return s.read.model;
};
/** What of a structure taken in part is not read - its atoms' unsure words - or why none of it is taken. */
const UNREAD = /^"[^"]*" lies (beside it|at this end|within it)|^Lines drawn beside it|^Words at this end/;
const unread = (s: PageStructure): string[] => ("none" in s.read ? [s.read.none] : s.read.model.atoms.flatMap((a) => (a.unsure?.said ?? []).filter((t) => UNREAD.test(t))));
const formula = (s: PageStructure) => {
  const count = new Map<string, number>();
  for (const a of read(s).atoms) count.set(a.el, (count.get(a.el) ?? 0) + 1);
  return [...count].sort(([p], [q]) => p.localeCompare(q)).map(([el, n]) => `${el}${n}`).join(" ");
};
const middle = ([a, b]: [{ x: number; y: number }, { x: number; y: number }]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

describe("the structures of a figure, each taken whole", () => {
  // (an aldol addition as RDKit draws a reaction: two acetaldehydes, "+", the arrow, the aldol)
  const scheme = aldol as unknown as FigureDrawn;

  it("splits a scheme into its structures - never its arrow, its + or its words - each read on its own", () => {
    const found = structuresOf(scheme, 2, "pdf", 4, []);
    expect(found.map((s) => s.key)).toEqual(["2:0", "2:1", "2:2"]);
    expect(found.map(formula).sort()).toEqual(["C2 O1", "C2 O1", "C4 O2"]);
  });

  it("ties each atom of what it reads to where it lies on the page", () => {
    const [s] = structuresOf(scheme, 0, "pdf", 4, []);
    for (const [k, a] of read(s).atoms.entries()) expect(a.seen).toMatchObject({ sha256: "pdf", page: 4, x: s.atoms[k].x, y: s.atoms[k].y });
  });

  it("takes a lone ion with the structure it lies by: sodium acetate is one structure", () => {
    const found = structuresOf(acetate as unknown as FigureDrawn, 0, "pdf", 0, []);
    expect(found).toHaveLength(1);
    expect(formula(found[0])).toContain("Na1");
  });

  describe("a lone ion by a structure", () => {
    const L = 14.4;
    type P = [number, number];
    const stroke = (...pts: P[]) => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y]) }) as FigureDrawn["paths"][number];
    const step = (p: P, deg: number): P => [p[0] + L * Math.cos((deg * Math.PI) / 180), p[1] - L * Math.sin((deg * Math.PI) / 180)];
    const towards = (p: P, q: P, share = 0.6): P => [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share];
    const letters = (text: string, [x, y]: P) => [...text].map((c, i) => ({ c, box: [x - 3.4 + 6.8 * i, y - 3.6, x + 3.4 + 6.8 * i, y + 3.6] as [number, number, number, number], at: [x - 3.4 + 6.8 * i, y + 3.6] as [number, number], size: 10 }));
    /** A two-carbon chain ending in a label at `[100, 200]` and on: acetaldehyde's C-C=O, or ethylammonium's C-C-NH3+. */
    const chain = (label: string, double: boolean): FigureDrawn => {
      const a: P = [100, 200];
      const b = step(a, 30);
      const x = step(b, -30);
      const end = towards(b, x);
      const off: [P, P] = [
        [b[0] + 1.8 * Math.sin(-Math.PI / 6), b[1] + 1.8 * Math.cos(-Math.PI / 6)],
        [end[0] + 1.8 * Math.sin(-Math.PI / 6), end[1] + 1.8 * Math.cos(-Math.PI / 6)],
      ];
      return { paths: [stroke(a, b), stroke(b, end), ...(double ? [stroke(...off)] : [])], letters: letters(label, x), pictures: [] };
    };
    /** `drawn` with an ion's label set 1.1 bonds below its middle carbon - and a "+" between them, where asked. */
    const withIon = (drawn: FigureDrawn, ion: string, plus = false): FigureDrawn => {
      const b = step([100, 200], 30);
      const at: P = [b[0], b[1] + 1.1 * L];
      return { ...drawn, letters: [...drawn.letters, ...letters(ion, at), ...(plus ? letters("+", [b[0], b[1] + 0.55 * L]) : [])] };
    };
    const charge = (s: PageStructure) => read(s).atoms.reduce((t, a) => t + (a.charge ?? 0), 0);

    it("leaves a Cl- by a neutral molecule its own: acetaldehyde is C2 O, and the Cl- apart", () => {
      const found = structuresOf(withIon(chain("O", true), "Cl−"), 0, "pdf", 0, []);
      expect(found.map((s) => [formula(s), charge(s)]).sort()).toEqual([["C2 O1", 0], ["Cl1", -1]]);
    });

    it("takes a Cl- with the ammonium it lies by: the two neutral, one structure", () => {
      const found = structuresOf(withIon(chain("NH3+", false), "Cl−"), 0, "pdf", 0, []);
      expect(found.map((s) => [formula(s), charge(s)])).toEqual([["C2 Cl1 N1", 0]]);
    });

    it("leaves a \"Na+\" of a caption below the figure, two bonds off - past 1.6 bonds and the box of its bonds - a word: no structure of its own", () => {
      const drawn = chain("O", true);
      const found = structuresOf({ ...drawn, letters: [...drawn.letters, ...letters("Na+", [100, 200 + 2 * L])] }, 0, "pdf", 0, []);
      expect(found.map(formula)).toEqual(["C2 O1"]);
    });

    it("never takes an ion across a \"+\": the ammonium and the Cl- each their own", () => {
      const found = structuresOf(withIon(chain("NH3+", false), "Cl−", true), 0, "pdf", 0, []);
      expect(found.map((s) => [formula(s), charge(s)]).sort()).toEqual([["C2 N1", 1], ["Cl1", -1]]);
    });
  });

  describe("a salt drawn with its counter-ion in a row beside it, more than 1.6 bonds off", () => {
    const L = 14.4;
    type P = [number, number];
    const stroke = (...pts: P[]) => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y]) }) as FigureDrawn["paths"][number];
    const step = (p: P, deg: number): P => [p[0] + L * Math.cos((deg * Math.PI) / 180), p[1] - L * Math.sin((deg * Math.PI) / 180)];
    const towards = (p: P, q: P, share = 0.6): P => [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share];
    const letters = (text: string, [x, y]: P) => [...text].map((c, i) => ({ c, box: [x - 3.4 + 6.8 * i, y - 3.6, x + 3.4 + 6.8 * i, y + 3.6] as [number, number, number, number], at: [x - 3.4 + 6.8 * i, y + 3.6] as [number, number], size: 10 }));
    /** A bond from `p` to `q`, short of a label at either end. */
    const bond = (p: P, q: P, labelled: [boolean, boolean] = [false, false]) => stroke(labelled[0] ? towards(q, p) : p, labelled[1] ? towards(p, q) : q);
    /** A second line beside a bond, `by` to its left: a double bond's. */
    const beside = (p: P, q: P, by = 1.8) => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const [nx, ny] = [(-(q[1] - p[1]) / l) * by, ((q[0] - p[0]) / l) * by];
      return stroke([p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny]);
    };
    /** A six-membered ring about `c`, its first atom at the right. */
    const ring = (c: P): P[] => [0, 1, 2, 3, 4, 5].map((k): P => [c[0] + L * Math.cos((k * Math.PI) / 3), c[1] - L * Math.sin((k * Math.PI) / 3)]);
    const one = (drawn: FigureDrawn) => structuresOf(drawn, 0, "pdf", 0, []).map((s) => [formula(s), read(s).atoms.reduce((t, a) => t + (a.charge ?? 0), 0)]);
    /** An ion's label 2.4 bonds to the right of `p`, level with it. */
    const right = (p: P, ion: string) => letters(ion, [p[0] + 2.4 * L, p[1]]);

    it("takes the Br- of tetramethylammonium bromide with it: NMe4+ Br- one structure, neutral", () => {
      const n: P = [150, 200];
      const ends = [step(n, 0), step(n, 90), step(n, 180), step(n, 270)];
      const drawn: FigureDrawn = { paths: ends.map((e) => bond(e, n, [false, true])), letters: [...letters("N+", n), ...right(ends[0], "Br−")], pictures: [] };
      expect(one(drawn)).toEqual([["Br1 C4 N1", 0]]);
    });

    it("takes the Cl- of pyridinium chloride with it", () => {
      const r = ring([150, 200]);
      const paths = r.map((p, k) => bond(p, r[(k + 1) % 6], [k === 0, k === 5]));
      const drawn: FigureDrawn = { paths: [...paths, beside(r[1], r[2], -1.8), beside(r[3], r[4], -1.8)], letters: [...letters("N+", r[0]), ...right(r[0], "Cl−")], pictures: [] };
      expect(one(drawn)).toEqual([["C5 Cl1 N1", 0]]);
    });

    it("takes the Na+ of sodium benzoate with it", () => {
      const r = ring([120, 200]);
      const c = step(r[0], 0);
      const o1 = step(c, 60);
      const o2 = step(c, -60);
      const paths = [...r.map((p, k) => bond(p, r[(k + 1) % 6])), bond(r[0], c), bond(c, o1, [false, true]), beside(c, towards(c, o1), 1.8), bond(c, o2, [false, true])];
      const drawn: FigureDrawn = { paths, letters: [...letters("O", o1), ...letters("O−", o2), ...right(o2, "Na+")], pictures: [] };
      expect(one(drawn)).toEqual([["C7 Na1 O2", 0]]);
    });

    it("takes the K+ of a potassium enolate with it", () => {
      const a: P = [100, 200];
      const b = step(a, 30);
      const o = step(b, -30);
      const drawn: FigureDrawn = { paths: [bond(a, b), beside(a, b, -1.8), bond(b, o, [false, true])], letters: [...letters("O−", o), ...right(o, "K+")], pictures: [] };
      expect(one(drawn)).toEqual([["C2 K1 O1", 0]]);
    });

    it("but leaves a counter-ion as far off not level with the structure a word, and one by a neutral molecule its own", () => {
      const a: P = [100, 200];
      const b = step(a, 30);
      const o = step(b, -30);
      const enolate = [bond(a, b), beside(a, b, -1.8), bond(b, o, [false, true])];
      const below: FigureDrawn = { paths: enolate, letters: [...letters("O−", o), ...letters("K+", [o[0] + 2 * L, o[1] + 1.4 * L])], pictures: [] };
      expect(one(below)).toEqual([["C2 O1", -1]]);
      const neutral: FigureDrawn = { paths: enolate, letters: [...letters("OH", o), ...right(o, "Br−")], pictures: [] };
      expect(one(neutral).sort()).toEqual([["Br1", -1], ["C2 O1", 0]]);
    });

    /** What of each structure is said to be unsure of an ion by it. */
    const unsure = (drawn: FigureDrawn) => structuresOf(drawn, 0, "pdf", 0, []).map((s) => read(s).atoms.flatMap((a) => (a.unsure?.said ?? []).filter((t) => t.includes("counter-ion"))));
    /** An ion's label `by` bonds to the right of `p`, level with the middle of `atoms` - as Meno lays a salt out, its pieces in a row, each centred on it. */
    const inRow = (atoms: P[], p: P, by: number, ion: string) => letters(ion, [p[0] + by * L, (Math.min(...atoms.map((q) => q[1])) + Math.max(...atoms.map((q) => q[1]))) / 2]);

    it("takes a counter-ion set level with the structure's middle, as Meno lays a salt out, though off level with the atom nearest it: NMe4+ Br-, an enolate's K+, a picolinium's Cl-", () => {
      // (its methyls at 40 degrees: the Br- 0.64 of a bond off level with the nearest, 1.9 bonds from it)
      const n: P = [150, 200];
      const ends = [step(n, 40), step(n, 140), step(n, 220), step(n, 320)];
      const ammonium: FigureDrawn = { paths: ends.map((e) => bond(e, n, [false, true])), letters: [...letters("N+", n), ...inRow([n, ...ends], ends[0], 1.8, "Br−")], pictures: [] };
      expect([one(ammonium), unsure(ammonium)]).toEqual([[["Br1 C4 N1", 0]], [[]]]);
      // (a methyl over the enolate's middle C: the K+ 0.75 of a bond off level with the O-)
      const a: P = [100, 200];
      const b = step(a, 30);
      const o = step(b, -30);
      const m = step(b, 90);
      const enolate: FigureDrawn = { paths: [bond(a, b), beside(a, b, -1.8), bond(b, o, [false, true]), bond(b, m)], letters: [...letters("O−", o), ...inRow([a, b, o, m], o, 2.2, "K+")], pictures: [] };
      expect([one(enolate), unsure(enolate)]).toEqual([[["C3 K1 O1", 0]], [[]]]);
      // (a ring stood on its point, N+ at the top, a methyl down to the right: the Cl- a bond off level with that methyl, 1.64 bonds from it)
      const c: P = [150, 200];
      const r = [90, 150, 210, 270, 330, 30].map((deg): P => [c[0] + L * Math.cos((deg * Math.PI) / 180), c[1] - L * Math.sin((deg * Math.PI) / 180)]);
      const me = step(r[4], -30);
      const ring = r.map((p, k) => bond(p, r[(k + 1) % 6], [k === 0, k === 5]));
      const picolinium: FigureDrawn = { paths: [...ring, beside(r[1], r[2], -1.8), beside(r[3], r[4], -1.8), beside(r[5], r[0], -1.8), bond(r[4], me)], letters: [...letters("N+", r[0]), ...inRow([...r, me], me, 1.3, "Cl−")], pictures: [] };
      expect([one(picolinium), unsure(picolinium)]).toEqual([[["C6 Cl1 N1", 0]], [[]]]);
    });

    it("takes a counter-ion in a row 3 bonds and more from the atom by it, its label's ink within 3 of that atom's: a pyridinium's Cl- level with its ring's middle", () => {
      const r = ring([150, 200]);
      const paths = r.map((p, k) => bond(p, r[(k + 1) % 6], [k === 0, k === 5]));
      const drawn: FigureDrawn = { paths: [...paths, beside(r[1], r[2], -1.8), beside(r[3], r[4], -1.8), beside(r[5], r[0], -1.8)], letters: [...letters("N+", r[0]), ...letters("Cl−", [r[0][0] + 3.05 * L, 200])], pictures: [] };
      expect([one(drawn), unsure(drawn)]).toEqual([[["C5 Cl1 N1", 0]], [[]]]);
    });

    it("says a structure charged still is unsure of an ion further than it takes one from: as far again as a piece is set from the next", () => {
      const a: P = [100, 200];
      const b = step(a, 30);
      const o = step(b, -30);
      // (4.2 bonds off, level - its label's ink 3.3 from the O-'s: past what it takes, within what it says - and a word)
      const far: FigureDrawn = { paths: [bond(a, b), beside(a, b, -1.8), bond(b, o, [false, true])], letters: [...letters("O−", o), ...letters("K+", [o[0] + 4.2 * L, o[1]])], pictures: [] };
      expect(one(far)).toEqual([["C2 O1", -1]]);
      expect(unsure(far)).toContainEqual(['"K+" beside it is not taken with it: a counter-ion of it, perhaps.']);
      // (but not one a "+" stands between: set apart, as two things are)
      const plus = { c: "+", box: [o[0] + 2 * L - 3, o[1] - 3, o[0] + 2 * L + 3, o[1] + 3] as [number, number, number, number], at: [o[0] + 2 * L - 3, o[1] + 3] as [number, number], size: 10 };
      const apart: FigureDrawn = { ...far, letters: [...far.letters, plus] };
      expect(unsure(apart)).toEqual([[]]);
    });

    it("says a structure charged still is unsure of an ion written out as one word that reads as no label - Bu4N+ - within as far, either sign", () => {
      const a: P = [100, 200];
      const b = step(a, 30);
      const o = step(b, -30);
      const enolate = [bond(a, b), beside(a, b, -1.8), bond(b, o, [false, true])];
      const by = (word: string, bonds: number): FigureDrawn => ({ paths: enolate, letters: [...letters("O−", o), ...letters(word, [o[0] + bonds * L, o[1]])], pictures: [] });
      const said = '"Bu4N+" beside it is not taken with it: a counter-ion of it, perhaps.';
      for (const at of [2, 4]) {
        expect(one(by("Bu4N+", at))).toEqual([["C2 O1", -1]]);
        expect(unsure(by("Bu4N+", at))).toEqual([[said]]);
      }
      expect(unsure(by("Bu4N+", 6))).toEqual([[]]);
      // (and an anion so by a cation: a pyridinium's triflate)
      const r = ring([150, 200]);
      const paths = r.map((p, k) => bond(p, r[(k + 1) % 6], [k === 0, k === 5]));
      const pyridinium: FigureDrawn = { paths: [...paths, beside(r[1], r[2], -1.8), beside(r[3], r[4], -1.8), beside(r[5], r[0], -1.8)], letters: [...letters("N+", r[0]), ...letters("OTf−", [r[0][0] + 4 * L, 200])], pictures: [] };
      expect(unsure(pyridinium)).toEqual([['"OTf−" beside it is not taken with it: a counter-ion of it, perhaps.']]);
    });

    it("leaves an ion in a row that would not make the structure neutral apart - and the structure, charged still, unsure, saying so; one with no ion by it sure", () => {
      const a: P = [100, 200];
      const b = step(a, 30);
      const o = step(b, -30);
      const enolate = [bond(a, b), beside(a, b, -1.8), bond(b, o, [false, true])];
      const calcium: FigureDrawn = { paths: enolate, letters: [...letters("O−", o), ...right(o, "Ca2+")], pictures: [] };
      expect(one(calcium).sort()).toEqual([["C2 O1", -1], ["Ca1", 2]]);
      expect(unsure(calcium)).toContainEqual(['"Ca2+" beside it is not taken with it: a counter-ion of it, perhaps.']);
      // (and one as far off, not level with it: a word, the structure as unsure)
      const below: FigureDrawn = { paths: enolate, letters: [...letters("O−", o), ...letters("K+", [o[0] + 2 * L, o[1] + 1.4 * L])], pictures: [] };
      expect(unsure(below)).toEqual([['"K+" beside it is not taken with it: a counter-ion of it, perhaps.']]);
      const alone: FigureDrawn = { paths: enolate, letters: letters("O−", o), pictures: [] };
      expect([one(alone), unsure(alone)]).toEqual([[["C2 O1", -1]], [[]]]);
    });
  });

  describe("a small piece, part of it not read", () => {
    const L = 14.4;
    type P = [number, number];
    const stroke = (p: P, q: P) => ({ fill: null, stroke: "#000000ff", width: 0.6, d: [["M", ...p], ["L", ...q]] }) as FigureDrawn["paths"][number];
    /** A zigzag chain of `n` carbons, and - `stray` - a letter no atom takes beside the middle of its first bond. */
    const chain = (n: number, stray: boolean): FigureDrawn => {
      const pts = Array.from({ length: n }, (_, i): P => [100 + i * L * 0.866, 200 + (i % 2 ? -L / 2 : 0)]);
      const mid: P = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2 + 3];
      const letter = { c: "§", box: [mid[0] - 1.5, mid[1] - 2, mid[0] + 1.5, mid[1] + 2] as [number, number, number, number], at: [mid[0] - 1.5, mid[1] + 2] as [number, number], size: 6 };
      return { paths: pts.slice(1).map((p, i) => stroke(pts[i], p)), letters: stray ? [letter] : [], pictures: [] };
    };
    const one = (d: FigureDrawn) => structuresOf(d, 0, "pdf", 0, []).map((s) => ("none" in s.read ? s.read.none : [formula(s), unread(s)]));

    it("is refused, as before, at three heavy atoms or fewer - most likely a cut-off bit, or none - but taken unmarked; at four, taken, marked", () => {
      expect(one(chain(3, true))).toEqual(['Part of this structure could not be read ("§"), so none of it is taken.']);
      expect(one(chain(3, false))).toEqual([["C3", []]]);
      expect(one(chain(4, true))).toEqual([["C4", ['"§" lies within it, not read as part of it.']]]);
    });
  });

  it("finds none in one line with no label - a chart's tick, a table's rule - nor in a lone word: they are no structures", () => {
    const line: FigureDrawn = { paths: [{ fill: null, stroke: "#000000ff", width: 0.6, d: [["M", 100, 100], ["L", 120, 100]] }], letters: [], pictures: [] };
    expect(structuresOf(line, 0, "pdf", 0, [])).toEqual([]);
    const lone: FigureDrawn = { paths: [], letters: [{ c: "H", box: [100, 100, 106, 108], at: [100, 108], size: 9 }], pictures: [] };
    expect(structuresOf(lone, 0, "pdf", 0, [])).toEqual([]);
  });

  it("finds none in a figure with no lines: a picture", () => {
    expect(structuresOf({ paths: [], letters: [], pictures: [[0, 0, 100, 100]] }, 0, "pdf", 0, [])).toEqual([]);
  });

  it("takes a structure with letters inside it that no atom took, the atom nearest them unsure, saying so - what is read taken", () => {
    const drawn = camphor as unknown as FigureDrawn;
    const [whole] = structuresOf(drawn, 0, "pdf", 0, []);
    // (in the middle of it, among its bonds, where no label goes)
    const at = { x: (whole.box[0] + whole.box[2]) / 2, y: (whole.box[1] + whole.box[3]) / 2 };
    const stray = { c: "§", box: [at.x - 1.5, at.y - 2, at.x + 1.5, at.y + 2] as [number, number, number, number], at: [at.x - 1.5, at.y + 2] as [number, number], size: 6 };
    const [s] = structuresOf({ ...drawn, letters: [...drawn.letters, stray] }, 0, "pdf", 0, []);
    expect(["model" in s.read, unread(s)]).toEqual([true, ['"§" lies within it, not read as part of it.']]);
  });
});

describe("the structure under the pointer", () => {
  const scheme = aldol as unknown as FigureDrawn;
  const found = structuresOf(scheme, 0, "pdf", 0, []);

  it("is the one whose bond the pointer is on", () => {
    for (const s of found) {
      const p = middle(s.bonds[0]);
      expect(structureAt(found, p.x, p.y)?.key).toBe(s.key);
    }
  });

  it("is the one whose label the pointer is on: its labels are its own, not words", () => {
    const s = found.find((x) => x.labels.length)!;
    const [x0, y0, x1, y1] = s.labels[0];
    expect(structureAt(found, (x0 + x1) / 2, (y0 + y1) / 2)?.key).toBe(s.key);
  });

  it("is none on the arrow, none on the + between two structures, and none in the space beside them", () => {
    const { read } = schemeDrawn(scheme);
    const { marks } = figureOn(scheme, 0, "pdf", 0, []);
    const arrow = read.arrows[0];
    expect(structureAt(found, (arrow.tail.x + arrow.point.x) / 2, (arrow.tail.y + arrow.point.y) / 2, marks)).toBeNull();
    const plus = read.pluses[0];
    expect(structureAt(found, plus.x, plus.y, marks)).toBeNull();
    const [a] = [...found].sort((p, q) => p.box[0] - q.box[0]);
    expect(structureAt(found, a.box[0] - 2 * a.reach, (a.box[1] + a.box[3]) / 2, marks)).toBeNull();
  });

  it("is the nearer of two, never both: half a bond from each, the pointer goes to the nearer", () => {
    const [a] = found;
    const p = middle(a.bonds[0]);
    // (a copy of it a bond and a quarter to the right: the point is the first's)
    const moved: PageStructure = { ...a, key: "copy", bonds: a.bonds.map(([u, v]) => [{ x: u.x + 2.5 * a.reach, y: u.y }, { x: v.x + 2.5 * a.reach, y: v.y }]), atoms: a.atoms.map((u) => ({ x: u.x + 2.5 * a.reach, y: u.y })), labels: [], box: [a.box[0] + 2.5 * a.reach, a.box[1], a.box[2] + 2.5 * a.reach, a.box[3]] };
    expect(structureAt([moved, a], p.x, p.y)?.key).toBe(a.key);
  });
});

describe("a structure the page's figures may have cut in two", () => {
  // (camphor, a structure whole in its figure; what lies beside it outside its figure placed by its bond as drawn)
  const drawn = camphor as unknown as FigureDrawn;
  const [whole] = structuresOf(drawn, 0, "pdf", 0, []);
  const bond = whole.reach * 3;
  const right = Math.max(...whole.atoms.map((a) => a.x));
  const atRight = whole.atoms.find((a) => a.x === right)!;
  const label = (gap: number, width: number) => ({ box: [right + gap, atRight.y - 4, right + gap + width, atRight.y + 4] as [number, number, number, number], text: "OSiPh2tBu" });

  it("is taken, marked, where a wide label outside its figure lies right by it - a 60 point label, its other half beyond - naming the words", () => {
    const [s] = structuresOf(drawn, 0, "pdf", 0, [label(0.2 * bond, 60)]);
    expect(unread(s)).toContain('"OSiPh2tBu" lies beside it, outside its figure: part of it may lie there.');
  });

  it("is taken, marked, where a label lies most of a bond off: 30 points wide, 12 off a 14 point bond", () => {
    const [s] = structuresOf(drawn, 0, "pdf", 0, [label((12 / 14) * bond, (30 / 14) * bond)]);
    expect("model" in s.read && unread(s).some((t) => /^"[^"]*" lies (beside it|at this end|within it)|^Lines drawn beside it|^Words at this end/.test(t))).toBe(true);
  });

  it("is taken, marked, where lines outside its figure lie by it", () => {
    const [s] = structuresOf(drawn, 0, "pdf", 0, [{ box: [right + 0.5 * bond, atRight.y - 1, right + 2 * bond, atRight.y + 1] }]);
    expect(unread(s)).toContain("Lines drawn beside it lie outside its figure: part of it may lie there.");
  });

  it("is read whole where what lies outside its figure is more than a bond off", () => {
    const [s] = structuresOf(drawn, 0, "pdf", 0, [label(1.5 * bond, 60)]);
    expect("model" in s.read).toBe(true);
  });

  it("keeps a compound's number under it, in its own figure, as text: the structure whole, and the number no part of it", () => {
    const low = Math.max(...whole.atoms.map((a) => a.y), ...whole.labels.map((l) => l[3]));
    const mid = (whole.box[0] + whole.box[2]) / 2;
    const number = [{ c: "1", box: [mid - 2, low + 0.8 * bond, mid + 2, low + 0.8 * bond + 7] as [number, number, number, number], at: [mid - 2, low + 0.8 * bond + 7] as [number, number], size: 9 }, { c: "a", box: [mid + 2.5, low + 0.8 * bond + 2, mid + 6.5, low + 0.8 * bond + 7] as [number, number, number, number], at: [mid + 2.5, low + 0.8 * bond + 7] as [number, number], size: 9 }];
    const { structures, marks } = figureOn({ ...drawn, letters: [...drawn.letters, ...number] }, 0, "pdf", 0, []);
    expect(structures).toHaveLength(1);
    expect(formula(structures[0])).toBe(formula(whole));
    expect(structureAt(structures, mid, low + 0.8 * bond + 4, marks)).toBeNull();
  });
});

describe("a line of words, its signs read as bonds", () => {
  type P = [number, number];
  const stroke = (...pts: P[]) => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y]) }) as FigureDrawn["paths"][number];
  const word = (text: string, x: number, y = 300) => [...text].map((c, i) => ({ c, box: [x + i * 6, y - 3.6, x + 5.5 + i * 6, y + 3.6] as [number, number, number, number], at: [x + i * 6, y + 3.6] as [number, number], size: 10 }));
  // (a chain beside, so that the figure has a bond's length to go by)
  const chain = [stroke([100, 360], [112.5, 352.8], [125, 360], [137.5, 352.8])];
  const reads = (paths: FigureDrawn["paths"], letters: FigureDrawn["letters"]) => structuresOf({ paths: [...chain, ...paths], letters, pictures: [] }, 0, "pdf", 0, []).map((st) => ("none" in st.read ? st.read.none : "whole"));

  it("refuses \"R2 = SPh\" - its = read as a double bond between two labels on one line - saying it is a line of words", () => {
    const out = reads([stroke([114, 298.6], [124, 298.6]), stroke([114, 301.4], [124, 301.4])], [...word("R2", 100), ...word("SPh", 126)]);
    expect(out).toContain('It is a line of words ("R2", "SPh"), not a structure drawn, so none of it is taken.');
  });

  it("refuses a line whose sign joins a label that reads as nothing - an italic t read as f before a hyphen", () => {
    const out = reads([stroke([106, 300], [113, 300])], [...word("f", 100), ...word("BuNH2", 115)]);
    expect(out.some((o) => o.startsWith("It is a line of words"))).toBe(true);
  });

  it("refuses \"PG = Boc\", \"LG = SEt\", \"Ar = Ph\" and \"n = 1\": a name of a kind of group, or a legend's term, at an end of the =", () => {
    for (const [l, r] of [["PG", "Boc"], ["LG", "SEt"], ["Ar", "Ph"]]) {
      const out = reads([stroke([114, 298.6], [124, 298.6]), stroke([114, 301.4], [124, 301.4])], [...word(l, 100), ...word(r, 126)]);
      expect(out).toContain(`It is a line of words ("${l}", "${r}"), not a structure drawn, so none of it is taken.`);
    }
    // ("n = 1": its 1 taken for a compound's number, its = for a double bond from the n to nothing - a legend all the same)
    const n = reads([stroke([108, 298.6], [118, 298.6]), stroke([108, 301.4], [118, 301.4])], [...word("n", 100), ...word("1", 120)]);
    expect(n).toContain('It is a line of words ("n"), not a structure drawn, so none of it is taken.');
  });

  /** A molecule written on one line: its labels, each with the bonds after it - single, double, triple - as strokes beside each other. */
  const written = (parts: [string, number][]) => {
    const paths: FigureDrawn["paths"] = [];
    const letters: FigureDrawn["letters"] = [];
    let x = 100;
    for (const [label, order] of parts) {
      letters.push(...word(label, x));
      x += label.length * 6 + 2;
      if (order) {
        for (let k = 0; k < order; k++) paths.push(stroke([x, 300 + (k - (order - 1) / 2) * 2.4], [x + 10, 300 + (k - (order - 1) / 2) * 2.4]));
        x += 12;
      }
    }
    return reads(paths, letters);
  };

  it("but reads molecules written on one line, their labels all elements or groups - O=C=O, S=C=S, MeC≡CMe, Me3SiC≡CSiMe3, PhN=NPh, N≡N, MeC≡N, HC≡CH, Cl-Hg-Cl", () => {
    const molecules: [string, number][][] = [
      [["O", 2], ["C", 2], ["O", 0]],
      [["S", 2], ["C", 2], ["S", 0]],
      [["H3C", 1], ["C", 3], ["C", 1], ["CH3", 0]],
      [["Me3Si", 1], ["C", 3], ["C", 1], ["SiMe3", 0]],
      [["Ph", 1], ["N", 2], ["N", 1], ["Ph", 0]],
      [["N", 3], ["N", 0]],
      [["CH3", 1], ["C", 3], ["N", 0]],
      [["HC", 3], ["CH", 0]],
      [["Cl", 1], ["Hg", 1], ["Cl", 0]],
    ];
    for (const m of molecules) expect([m.map((p) => p[0]).join(""), written(m)]).toEqual([m.map((p) => p[0]).join(""), ["whole", "whole"]]);
  });
});

describe("every structure on a page", () => {
  const drawn = camphor as unknown as FigureDrawn;
  const [whole] = structuresOf(drawn, 0, "pdf", 0, []);
  const bond = whole.reach * 3;
  const figure = [whole.box[0] - 2, whole.box[1] - 2, whole.box[2] + 2, whole.box[3] + 2] as [number, number, number, number];
  const right = Math.max(...whole.atoms.map((a) => a.x));
  const y = whole.atoms.find((a) => a.x === right)!.y;

  it("reads each figure with all of the page outside it beside it: a label outside its figure marks it, named", () => {
    const outside = { kind: "text" as const, box: [figure[2] + 0.2 * bond, y - 4, figure[2] + 0.2 * bond + 60, y + 4] as [number, number, number, number] };
    const inside = { kind: "path" as const, box: whole.box };
    const { structures } = pageStructuresOf({ objects: [inside, outside], wordsIn: () => "OSiPh2tBu" }, [figure], () => drawn, "pdf", 0);
    expect(structures.map(unread)).toEqual([['"OSiPh2tBu" lies beside it, outside its figure: part of it may lie there.']]);
  });

  it("reads a structure whole whose own label's box passes its figure's edge a little - a letter's full height - as PDFium boxes one", () => {
    const own = { kind: "text" as const, box: [right - 2, y - 6, figure[2] + 3, y + 6] as [number, number, number, number] };
    const { structures } = pageStructuresOf({ objects: [own], wordsIn: () => "O" }, [figure], () => drawn, "pdf", 0);
    expect("model" in structures[0].read).toBe(true);
  });

  it("marks a structure whose wide label straddles its figure's edge and the next figure's - reaching into both, most of it outside - naming the words", () => {
    // (60 points of label from 3 points inside its figure, the other half's bonds 2 points past its end)
    const label = { kind: "text" as const, box: [figure[2] - 3, y - 4, figure[2] + 57, y + 4] as [number, number, number, number] };
    const halfB = { kind: "path" as const, box: [figure[2] + 59, y - 8, figure[2] + 59 + 3 * bond, y + 8] as [number, number, number, number] };
    const figureB = [figure[2] + 50, y - 10, figure[2] + 60 + 3 * bond, y + 10] as [number, number, number, number];
    const { structures } = pageStructuresOf({ objects: [label, halfB], wordsIn: () => "OSiPh2tBu" }, [figure, figureB], (k) => (k === 0 ? drawn : null), "pdf", 0);
    expect("model" in structures[0].read && unread(structures[0]).some((t) => /^"[^"]*" lies (beside it|at this end|within it)|^Lines drawn beside it|^Words at this end/.test(t))).toBe(true);
  });

  it("reads a structure whole on a page with a background behind all of it - three full-page paths, as a browser prints a page", () => {
    const page = { kind: "path" as const, box: [0, 0, 612, 792] as [number, number, number, number] };
    const { structures } = pageStructuresOf({ objects: [page, page, page, { kind: "path", box: whole.box }] }, [figure], () => drawn, "pdf", 0);
    expect("model" in structures[0].read).toBe(true);
  });

  it("reads a structure whole in a frame drawn round it, and two whole on a coloured panel behind both", () => {
    const frame = { kind: "path" as const, box: [figure[0] - 0.5 * bond, figure[1] - 0.5 * bond, figure[2] + 0.5 * bond, figure[3] + 0.5 * bond] as [number, number, number, number] };
    expect("model" in pageStructuresOf({ objects: [frame] }, [figure], () => drawn, "pdf", 0).structures[0].read).toBe(true);
    // (the same structure again, four bonds to the right, in a figure of its own: a panel behind both, its middle between them)
    const shift = (b: [number, number, number, number], dx: number) => [b[0] + dx, b[1], b[2] + dx, b[3]] as [number, number, number, number];
    const dx = figure[2] - figure[0] + 4 * bond;
    const moved: FigureDrawn = { ...drawn, paths: drawn.paths.map((p) => ({ ...p, d: p.d.map((st) => (st[0] === "Z" ? st : ([st[0], st[1] + dx, st[2]] as typeof st))) })), letters: drawn.letters.map((l) => ({ ...l, box: shift(l.box, dx), at: l.at ? ([l.at[0] + dx, l.at[1]] as [number, number]) : l.at })) };
    const panel = { kind: "shading" as const, box: [figure[0] - bond, figure[1] - bond, figure[2] + dx + bond, figure[3] + bond] as [number, number, number, number] };
    const { structures } = pageStructuresOf({ objects: [panel] }, [figure, shift(figure, dx)], (k) => (k === 0 ? drawn : moved), "pdf", 0);
    expect(structures.map((s) => "model" in s.read)).toEqual([true, true]);
  });

  it("still marks a structure where lines cross into it from outside its figure, though a background lies behind all", () => {
    const page = { kind: "path" as const, box: [0, 0, 612, 792] as [number, number, number, number] };
    const crossing = { kind: "path" as const, box: [figure[2] - 0.5 * bond, y - 2, figure[2] + 3 * bond, y + 2] as [number, number, number, number] };
    const { structures } = pageStructuresOf({ objects: [page, crossing] }, [figure], () => drawn, "pdf", 0);
    expect(unread(structures[0])).toContain("Lines drawn beside it lie outside its figure: part of it may lie there.");
  });

  it("reads a structure whole where all else on the page lies far from it", () => {
    const far = { kind: "text" as const, box: [figure[2] + 3 * bond, y - 4, figure[2] + 3 * bond + 60, y + 4] as [number, number, number, number] };
    const { structures } = pageStructuresOf({ objects: [far] }, [figure], () => drawn, "pdf", 0);
    expect("model" in structures[0].read).toBe(true);
  });
});

describe("a page drawn as Meno draws one", () => {
  const L = 14.4;
  type P = [number, number];
  const stroke = (...pts: P[]) => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y]) }) as FigureDrawn["paths"][number];
  const letters = (text: string, [x, y]: P) => [...text].map((c, i) => ({ c, box: [x - 3.4 + 6.8 * i, y - 3.6, x + 3.4 + 6.8 * i, y + 3.6] as [number, number, number, number], at: [x - 3.4 + 6.8 * i, y + 3.6] as [number, number], size: 10 }));
  const boxOf = (p: FigureDrawn["paths"][number]): [number, number, number, number] => {
    const xs = p.d.flatMap((st) => (st[0] === "Z" ? [] : [st[1]]));
    const ys = p.d.flatMap((st) => (st[0] === "Z" ? [] : [st[2]]));
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  /** Its structures, as the column finds them: the page's objects from what is drawn, its figures from those. */
  const picked = (drawn: FigureDrawn, extra: PageObject[] = []) => {
    // (a label's letters one text object, as a PDF sets a word)
    const words: [number, number, number, number][] = [];
    for (const l of drawn.letters) {
      const last = words[words.length - 1];
      if (last && l.box[0] - last[2] < 1 && Math.abs(l.box[1] - last[1]) < 1) last[2] = l.box[2];
      else words.push([...l.box]);
    }
    const objects: PageObject[] = [...drawn.paths.map((p) => ({ kind: "path" as const, box: boxOf(p) })), ...words.map((box) => ({ kind: "text" as const, box })), ...extra];
    const figures = figuresOf(objects, (b) => drawn.letters.filter((l) => l.box[0] >= b[0] - 0.01 && l.box[2] <= b[2] + 0.01 && l.box[1] >= b[1] - 0.01 && l.box[3] <= b[3] + 0.01).map((l) => l.c).join(""));
    return pageStructuresOf({ objects }, figures, () => drawn, "pdf", 0).structures;
  };
  /** A zigzag of four bonds from `x`. */
  const zigzag = (x: number) => stroke(...[0, 1, 2, 3, 4].map((i): P => [x + i * L * 0.866, 300 + (i % 2) * L * 0.5]));

  it("reads two compounds whole with a \"+\" drawn with lines a bond from each - no line beside either", () => {
    const right = 100 + 4 * L * 0.866;
    const mid = right + L * 1.3;
    const cross = [stroke([mid - 3, 303.6], [mid + 3, 303.6]), stroke([mid, 300.6], [mid, 306.6])];
    const found = picked({ paths: [zigzag(100), ...cross, zigzag(right + 2.6 * L)], letters: [], pictures: [] });
    expect(found.map((s) => "model" in s.read)).toEqual([true, true]);
  });

  it("reads two compounds whole with a \"+\" written between them, in figures of their own", () => {
    const right = 100 + 4 * L * 0.866;
    const mid = right + L * 1.3;
    const plus: PageObject = { kind: "plus", box: [mid - 3, 300.6, mid + 3, 306.6] };
    const found = picked({ paths: [zigzag(100), zigzag(right + 2.6 * L)], letters: [], pictures: [] }, [plus]);
    expect(found.map((s) => "model" in s.read)).toEqual([true, true]);
  });

  it("finds no figure in a rule with a word or a number at its end - \"Date ____\", \"____ 12\", a 12-point word with an 11-point rule", () => {
    const word = (text: string, x: number, size = 10): PageObject => ({ kind: "text", box: [x, 300, x + text.length * 0.6 * size, 300 + size] });
    const said = new Map<string, string>();
    const at = (o: PageObject, text: string) => (said.set(o.box.join(","), text), o);
    const wordsIn = (b: [number, number, number, number]) => said.get(b.join(",")) ?? "";
    const rule = (x0: number, x1: number): PageObject => ({ kind: "path", box: [x0, 303.8, x1, 304.3] });
    expect(figuresOf([at(word("Date", 100), "Date"), rule(126, 166)], wordsIn)).toEqual([]);
    expect(figuresOf([rule(100, 140), at(word("12", 143), "12")], wordsIn)).toEqual([]);
    expect(figuresOf([at(word("Note", 100, 12), "Note"), rule(131, 142)], wordsIn)).toEqual([]);
    // (and the same rule with an atom's label at its end, a bond long: one)
    expect(figuresOf([rule(100, 113), at(word("NH3+", 115), "NH3+")], wordsIn)).toHaveLength(1);
  });

  it("finds a structure of one bond with a label: CH3NH3+", () => {
    const found = picked({ paths: [stroke([100, 300], [100 + 0.6 * L, 300])], letters: letters("NH3+", [100 + L, 300]), pictures: [] });
    expect(found.map((s) => ("model" in s.read ? [formula(s), s.read.model.atoms.reduce((t, a) => t + (a.charge ?? 0), 0)] : s.read.none))).toEqual([["C1 N1", 1]]);
  });
});

describe("words at a bond's open end, in the structure's own figure", () => {
  const drawn = camphor as unknown as FigureDrawn;
  const { read, back } = schemeDrawn(drawn);
  const f = read.figure;
  const degree = new Map<number, number>();
  for (const b of f.bonds) for (const e of [b.a, b.b]) degree.set(e, (degree.get(e) ?? 0) + 1);
  const end = f.atoms.find((a, i) => degree.get(i) === 1 && !a.label)!;
  // (letters set as words - 150 points of them, too wide for a label - starting a tenth of a bond past the open end)
  const word = (text: string, x0: number, y0: number) =>
    [...text].map((c, k) => ({ c, box: [x0 + k * 6, y0, x0 + 5 + k * 6, y0 + 7] as [number, number, number, number], at: [x0 + k * 6, y0 + 7] as [number, number], size: 9 }));

  it("mark a structure with 150 points of words at a bond's end, the rest of it past them in the next figure - each half marked", () => {
    const long = word("OSiPh2tBuprotectedalcohol", end.x + 0.1 * f.bond, end.y - 3.5);
    const withLong = { ...drawn, letters: [...drawn.letters, ...long] };
    const [own] = structuresOf(withLong, 0, "pdf", 0, []);
    const figureA = [own.box[0] - 1, own.box[1] - 1, own.box[2] + 1, own.box[3] + 1] as [number, number, number, number];
    // (the other half: bonds starting 3 points past the words, in a figure of its own)
    const x = Math.max(...long.map((l) => l.box[2])) + 3;
    const halfB = { kind: "path" as const, box: [x, end.y - 6, x + 3 * f.bond, end.y + 6] as [number, number, number, number] };
    const { structures } = pageStructuresOf({ objects: [halfB] }, [figureA], () => withLong, "pdf", 0);
    expect("model" in structures[0].read && unread(structures[0]).some((t) => /^"[^"]*" lies (beside it|at this end|within it)|^Lines drawn beside it|^Words at this end/.test(t))).toBe(true);
    void back;
  });

  it("never read a structure whole in silence with a 30-point label 6 points off a bond's open end - refused, or its label marked unsure", () => {
    const label = word("OTBDPS", end.x + 6, end.y - 3.5);
    const [s] = structuresOf({ ...drawn, letters: [...drawn.letters, ...label] }, 0, "pdf", 0, []);
    const silent = "model" in s.read && !s.read.model.atoms.some((a) => a.unsure);
    expect(silent).toBe(false);
  });

  it("mark a label they could not read as unsure, where the structure is read: never taken for a known group in silence", () => {
    const long = word("OSiPh2tBuprotectedalcohol", end.x + 0.1 * f.bond, end.y - 3.5);
    const [s] = structuresOf({ ...drawn, letters: [...drawn.letters, ...long] }, 0, "pdf", 0, []);
    if ("none" in s.read) return;
    const odd = s.read.model.atoms.filter((a) => a.el.length > 3);
    expect(odd.every((a) => !!a.unsure)).toBe(true);
  });
});

describe("what of a page is a figure's own", () => {
  it("is what has its middle within it: a label passing its edge by a letter's height is its own, one mostly outside is not", () => {
    expect(centreWithin([90, 10, 102, 22], [0, 0, 100, 100])).toBe(true);
    expect(centreWithin([97, 10, 157, 18], [0, 0, 100, 100])).toBe(false);
    expect(centreWithin([120, 10, 130, 20], [0, 0, 100, 100])).toBe(false);
  });
});

describe("a structure cut in two at a wide label reaching into both its halves' figures", () => {
  const drawn = camphor as unknown as FigureDrawn;
  const [one] = structuresOf(drawn, 0, "pdf", 0, []);
  const shifted = (d: FigureDrawn, dx: number): FigureDrawn => ({
    ...d,
    paths: d.paths.map((p) => ({ ...p, d: p.d.map((st) => (st[0] === "Z" ? st : ([st[0], st[1] + dx, st[2]] as typeof st))) })),
    letters: d.letters.map((l) => ({ ...l, box: [l.box[0] + dx, l.box[1], l.box[2] + dx, l.box[3]] as typeof l.box, at: l.at ? ([l.at[0] + dx, l.at[1]] as [number, number]) : l.at })),
  });
  const y = (one.box[1] + one.box[3]) / 2;
  for (const overlap of [2, 5]) {
    it(`marks both halves, naming the label: 130 points of it reaching ${overlap} points into each`, () => {
      const figA = [one.box[0] - 1, one.box[1] - 1, one.box[2] + 1, one.box[3] + 1] as [number, number, number, number];
      const label = { kind: "text" as const, box: [figA[2] - overlap, y - 4, figA[2] - overlap + 130, y + 4] as [number, number, number, number] };
      const dx = label.box[2] - overlap - figA[0];
      const figB = [figA[0] + dx, figA[1], figA[2] + dx, figA[3]] as [number, number, number, number];
      const pathsA = { kind: "path" as const, box: one.box };
      const pathsB = { kind: "path" as const, box: [one.box[0] + dx, one.box[1], one.box[2] + dx, one.box[3]] as [number, number, number, number] };
      const { structures } = pageStructuresOf({ objects: [pathsA, label, pathsB], wordsIn: () => "OSiPh2tBuOTBDPSlongname" }, [figA, figB], (k) => (k === 0 ? drawn : shifted(drawn, dx)), "pdf", 0);
      expect(structures.map((s) => "model" in s.read && unread(s).some((t) => t.startsWith('"OSiPh2tBuOTBDPSlongname"')))).toEqual([true, true]);
    });
  }
});

describe("a label between a structure's two halves, as the page's objects have it (the review desk's probe)", () => {
  const drawn = camphor as unknown as FigureDrawn;
  const [one] = structuresOf(drawn, 0, "p", 0, []);
  const shift = (d: FigureDrawn, dx: number): FigureDrawn => ({
    ...d,
    paths: d.paths.map((p) => ({ ...p, d: p.d.map((st) => (st.length === 3 ? ([st[0], st[1] + dx, st[2]] as typeof st) : st)) })),
    letters: d.letters.map((l) => ({ ...l, box: [l.box[0] + dx, l.box[1], l.box[2] + dx, l.box[3]] as typeof l.box, at: l.at ? ([l.at[0] + dx, l.at[1]] as [number, number]) : l.at, ...(l.loose ? { loose: [l.loose[0] + dx, l.loose[1], l.loose[2] + dx, l.loose[3]] as typeof l.box } : {}) })),
  });
  const bondBoxes = (dx: number) => one.bonds.map(([a, b]) => ({ kind: "path" as const, box: [Math.min(a.x, b.x) + dx, Math.min(a.y, b.y), Math.max(a.x, b.x) + dx, Math.max(a.y, b.y)] as [number, number, number, number] }));
  const y = (one.box[1] + one.box[3]) / 2;
  const read = (label: number, gap: number) => {
    const x0 = one.box[2] + gap;
    const dxB = x0 + label + gap - one.box[0];
    const objects = [...bondBoxes(0), { kind: "text" as const, box: [x0, y - 4, x0 + label, y + 4] as [number, number, number, number] }, ...bondBoxes(dxB)];
    const figs = figuresOf(objects);
    const r = pageStructuresOf({ objects, wordsIn: () => "OSiPh2tBu" }, figs, (k) => (figs[k][0] < one.box[2] + 1 ? drawn : shift(drawn, dxB)), "p", 0);
    return { figures: figs.length, kinds: r.structures.map((st) => ("none" in st.read ? "refused" : unread(st).length ? "marked" : "read")) };
  };

  it("reads a whole structure whole where a word lies 6 points off one of its ring atoms - no open end there, as a compound's name beside it", () => {
    expect(read(30, 6).kinds[0]).toBe("read");
  });

  it("marks a structure where a 30-point word of its own figure, none of its labels, lies 6 points past one of its open ends - a label its drawing did not hold - at that end", () => {
    const end = one.ends[0];
    const word = { kind: "text" as const, box: [end.x - 15, end.y + 6, end.x + 15, end.y + 14] as [number, number, number, number] };
    const fig = [one.box[0] - 1, one.box[1] - 1, one.box[2] + 1, end.y + 15] as [number, number, number, number];
    const r = pageStructuresOf({ objects: [...bondBoxes(0), word], wordsIn: () => "OSiPh2tBu" }, [fig], () => drawn, "p", 0);
    expect(unread(r.structures[0])).toEqual(['"OSiPh2tBu" lies at this end, not read as its label.']);
  });

  for (const overlap of [2, 5]) {
    it(`marks both halves where a 130-point label reaches ${overlap} points into each`, () => {
      const r = read(130, -overlap);
      expect(r.kinds.every((k) => k === "marked")).toBe(true);
    });
  }
});

describe("structures of one figure drawn at different sizes", () => {
  type P = [number, number];
  const stroke = (p: P, q: P) => ({ fill: null, stroke: "#000000ff", width: 0.6, d: [["M", ...p], ["L", ...q]] }) as FigureDrawn["paths"][number];
  /** A ring of six drawn about `c`, its bonds `l` long. */
  const ring = (c: P, l: number) => {
    const pts = Array.from({ length: 6 }, (_, i): P => [c[0] + l * Math.cos((Math.PI / 3) * i + Math.PI / 6), c[1] + l * Math.sin((Math.PI / 3) * i + Math.PI / 6)]);
    return pts.map((p, i) => stroke(p, pts[(i + 1) % 6]));
  };
  const bondsOf = (s: PageStructure) => {
    if ("none" in s.read) throw new Error(s.read.none);
    const m = s.read.model;
    const at = new Map(m.atoms.map((a) => [a.id, a]));
    return m.bonds.map((b) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y));
  };

  it("are each taken with a bond as long as Meno draws one, not the figure's: a ring drawn small beside two drawn large comes in as large as they", () => {
    // (two rings drawn with bonds of 14.4 points - the figure's bond - and one with bonds half as long, all in one figure)
    const drawn: FigureDrawn = { paths: [...ring([100, 100], 14.4), ...ring([160, 100], 14.4), ...ring([215, 100], 7.2)], letters: [], pictures: [] };
    const found = structuresOf(drawn, 0, "pdf", 0, []);
    expect(found).toHaveLength(3);
    for (const s of found) for (const l of bondsOf(s)) expect(l).toBeCloseTo(NOMINAL_BOND_LENGTH, 6);
  });
});

describe("a structure read that breaks valence is not taken (a bold front bond read as a triple bond)", () => {
  const L = 14.4;
  type P = [number, number];
  const stroke = (...pts: P[]) => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y]) }) as FigureDrawn["paths"][number];
  const step = (p: P, deg: number): P => [p[0] + L * Math.cos((deg * Math.PI) / 180), p[1] - L * Math.sin((deg * Math.PI) / 180)];

  it("is none, and says why, where an atom has more bonds than it takes; and is read as it was where no atom has", () => {
    const c: P = [150, 200];
    const four = [0, 90, 180, 270].map((d) => stroke(c, step(c, d)));
    const ok = structuresOf({ paths: four, letters: [], pictures: [] }, 0, "pdf", 0, []);
    expect(ok).toHaveLength(1);
    expect("model" in ok[0].read).toBe(true);
    // (a fifth line from the same carbon: no carbon has five bonds)
    const five = structuresOf({ paths: [...four, stroke(c, step(c, 45))], letters: [], pictures: [] }, 0, "pdf", 0, []);
    expect(five).toHaveLength(1);
    expect(five[0].read).toEqual({ none: "As read, more bonds meet at a carbon than it takes: none of it is taken." });
  });
});

describe("a figure that is a picture, traced and read", () => {
  // (as a traced picture gives one, where it lies on the page: a zigzag of four bonds 14.4 points long, its carbons plain)
  const L = 14.4;
  const atoms = [0, 1, 2, 3, 4].map((i) => ({ x: 100 + i * L * Math.cos(Math.PI / 6), y: 300 + (i % 2) * L * 0.5 }));
  const bonds = atoms.slice(1).map((_, i) => ({ a: i, b: i + 1, order: 1 as const }));
  const middleX = (atoms[0].x + atoms[4].x) / 2;
  /** Letters the picture's reading matched, set side by side from `x` on a line whose top is `y`, each 5 wide and 7 high. */
  const letters = (text: string, x: number, y: number): FigureLetter[] => [...text].map((c, i) => ({ c, box: [x + 5.5 * i, y, x + 5.5 * i + 5, y + 7], at: [x + 5.5 * i, y + 7], size: 10 }));
  const traced = (left: FigureLetter[]): FigureRead => ({ atoms, bonds, bond: L, left: { letters: left } });
  const nothingDrawn: FigureDrawn = { paths: [], letters: [], pictures: [] };
  const box: [number, number, number, number] = [90, 290, 170, 340];

  it("gives its structure the number drawn under it in the picture: the letters no atom took, read as words", () => {
    const under = letters("15", middleX - 5, 313);
    const { words } = figureOn(nothingDrawn, 0, "pdf", 0, [], undefined, traced(under));
    expect(words.map((w) => w.text)).toEqual(["15"]);
    const read = pageStructuresOf({ objects: [] }, [box], () => nothingDrawn, "pdf", 0, undefined, () => traced(under));
    expect(read.structures.map((s) => s.key)).toEqual(["0:0"]);
    expect(read.labels.map((l) => [l.label, l.key])).toEqual([["15", "0:0"]]);
  });

  it("has no words, and its structure no number, where its reading left no letters", () => {
    expect(figureOn(nothingDrawn, 0, "pdf", 0, [], undefined, traced([])).words).toEqual([]);
    const read = pageStructuresOf({ objects: [] }, [box], () => nothingDrawn, "pdf", 0, undefined, () => traced([]));
    expect(read.structures.map((s) => [s.key, "model" in s.read])).toEqual([["0:0", true]]);
    expect(read.labels).toEqual([]);
  });

  // (a picture's letters left inside a drawing are its atoms' numbers or a formula's script: only a number outside its structure's box,
  //  of a structure of three bonds or more, is the compound's)
  const labelsOf = (left: FigureLetter[], f: (left: FigureLetter[]) => FigureRead = traced) =>
    pageStructuresOf({ objects: [] }, [box], () => nothingDrawn, "pdf", 0, undefined, () => f(left)).labels.map((l) => [l.label, l.key]);

  // (a drawn figure, not a picture, keeps such a number where no caption lies under it: compoundLabels.test.ts, the locant's test)
  it("gives its structure no number whose middle lies inside the structure's box", () => {
    expect(labelsOf(letters("4", middleX - 2.5, 300))).toEqual([]);
  });

  it("gives a piece of two bonds no number, though it lies under the piece", () => {
    const piece = (left: FigureLetter[]): FigureRead => ({ atoms: atoms.slice(0, 3), bonds: bonds.slice(0, 2), bond: L, left: { letters: left } });
    expect(labelsOf(letters("15", atoms[1].x - 5, 313), piece)).toEqual([]);
  });

  it("gives its structure the number under it, not the one inside its box", () => {
    expect(labelsOf([...letters("4", atoms[1].x - 2.5, 300), ...letters("15", middleX - 5, 313)])).toEqual([["15", "0:0"]]);
  });
});
