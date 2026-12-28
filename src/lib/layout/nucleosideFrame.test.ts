import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { sideAtoms } from "./assemble";
import { layout2D, measureLaidOut, type Layout2D } from "./engine";
import type { Point } from "./geometry";
import { apexFrames, liesAsNucleoside, liesStacked, nucleosidesIn, nucleosidesLaid, stackedDinucleotides } from "./nucleosideFrame";
import { orderOf, perceive } from "./perceive";
import { fromSmiles } from "./testdata/fromSmiles";

// A nucleoside laid as its furanose is drawn (./nucleosideFrame): the ring O at the apex, C-1' right with the base to its right, C-5' up
// and left of C-4'; a dinucleotide's two nucleosides one above the other, the diphosphate upright on the left. Known answers: the
// convention's directions, and the engine's drawings read against them; the atoms by their place in the SMILES.

const SMILES = {
  adenosine: "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N",
  deoxycytidine: "C1[C@@H]([C@H](O[C@H]1N2C=CC(=NC2=O)N)CO)O",
  nad: "C1=CC(=C[N+](=C1)[C@H]2[C@@H]([C@@H]([C@H](O2)COP(=O)([O-])OP(=O)(O)OC[C@@H]3[C@H]([C@H]([C@@H](O3)N4C=NC5=C(N=CN=C54)N)O)O)O)O)C(=O)N",
  // (NAD+ written with each P's =O after its other O: the same atoms in the same places but 14 and 15, 18 and 19 swapped)
  nadOtherWay: "C1=CC(=C[N+](=C1)[C@H]2[C@@H]([C@@H]([C@H](O2)COP([O-])(=O)OP(O)(=O)OC[C@@H]3[C@H]([C@H]([C@@H](O3)N4C=NC5=C(N=CN=C54)N)O)O)O)O)C(=O)N",
  // (an H on one P: three atoms on it; a methyl on one P's O: more off it)
  nadPH: "C1=CC(=C[N+](=C1)[C@H]2[C@@H]([C@@H]([C@H](O2)CO[PH](=O)OP(=O)(O)OC[C@@H]3[C@H]([C@H]([C@@H](O3)N4C=NC5=C(N=CN=C54)N)O)O)O)O)C(=O)N",
  nadMethyl: "C1=CC(=C[N+](=C1)[C@H]2[C@@H]([C@@H]([C@H](O2)COP(=O)(OC)OP(=O)(O)OC[C@@H]3[C@H]([C@H]([C@@H](O3)N4C=NC5=C(N=CN=C54)N)O)O)O)O)C(=O)N",
  // (adenosine with a sodium chloride beside it: two pieces more)
  adenosineSalt: "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N.[Na+].[Cl-]",
  guanosine: "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N=C(NC2=O)N",
  uridine: "C1=CN(C(=O)NC1=O)[C@H]2[C@@H]([C@@H]([C@H](O2)CO)O)O",
  thymidine: "CC1=CN(C(=O)NC1=O)[C@H]2C[C@@H]([C@H](O2)CO)O",
  // (adenosine's O5' on a cyclododecane: a piece with a ring of twelve)
  cyclododecylAdenosine: "C1CCCCCCCCCCC1OC[C@H]1O[C@@H](n2cnc3c(N)ncnc32)[C@H](O)[C@@H]1O",
} as const;

/** A drawing's positions, turned by `degrees` about the origin and, where `mirrored`, left for right. */
function positions(d: Layout2D, degrees = 0, mirrored = false): Map<number, Point> {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return new Map(d.x.map((x0, k) => [k, { x: c * (mirrored ? -x0 : x0) - s * d.y[k], y: s * (mirrored ? -x0 : x0) + c * d.y[k] }]));
}

/** The positions with the atoms of `moved` each moved by `by`. */
function moved(pos: Map<number, Point>, by: Point, ...atoms: number[]): Map<number, Point> {
  const out = new Map(pos);
  for (const a of atoms) out.set(a, { x: pos.get(a)!.x + by.x, y: pos.get(a)!.y + by.y });
  return out;
}

const all = (n: number) => Array.from({ length: n }, (_, k) => k);

describe("a nucleoside as its furanose is drawn", () => {
  it("adenosine and deoxycytidine as drawn lie so; mirrored, turned end for end, or turned 30 degrees either way they do not", () => {
    for (const name of ["adenosine", "deoxycytidine"] as const) {
      const g = fromSmiles(SMILES[name]);
      const [s] = perceive(g).nucleosides;
      const d = layout2D(g);
      expect(liesAsNucleoside(s, positions(d)), name).toBe(true);
      expect(liesAsNucleoside(s, positions(d, 0, true)), name).toBe(false);
      expect(liesAsNucleoside(s, positions(d, 180)), name).toBe(false);
      expect(liesAsNucleoside(s, positions(d, 30)), name).toBe(false);
      expect(liesAsNucleoside(s, positions(d, -30)), name).toBe(false);
    }
  });

  it("adenosine as drawn: its ring O at the top, C-1' right with N9 right of it, C-5' up and left of C-4' - with any one moved out of its place, it does not lie so", () => {
    // (atoms: 6 N9, 9 C1', 12 C4', 13 O4', 14 C5')
    const g = fromSmiles(SMILES.adenosine);
    const [s] = perceive(g).nucleosides;
    const pos = positions(layout2D(g));
    expect(liesAsNucleoside(s, pos)).toBe(true);
    expect(liesAsNucleoside(s, moved(pos, { x: 0, y: -1 }, 13))).toBe(false);
    expect(liesAsNucleoside(s, moved(pos, { x: -1.5, y: 0 }, 9))).toBe(false);
    expect(liesAsNucleoside(s, moved(pos, { x: -1.5, y: 0 }, 6))).toBe(false);
    expect(liesAsNucleoside(s, moved(pos, { x: 0, y: -1 }, 14))).toBe(false);
    expect(liesAsNucleoside(s, moved(pos, { x: 1.5, y: 0 }, 14))).toBe(false);
  });

  it("of drawings of a piece, those that lay the most of its nucleosides so go on; all of them where none does, or where it has none", () => {
    const g = fromSmiles(SMILES.adenosine);
    const mol = perceive(g);
    const d = layout2D(g);
    const [drawn, mirrored, turned] = [positions(d), positions(d, 0, true), positions(d, 180)].map((pos) => ({ pos }));
    expect(nucleosidesLaid(mol, mol.nucleosides, [mirrored, drawn, turned])).toEqual([drawn]);
    expect(nucleosidesLaid(mol, mol.nucleosides, [mirrored, turned])).toEqual([mirrored, turned]);
    expect(nucleosidesLaid(mol, [], [mirrored, turned])).toEqual([mirrored, turned]);
  });

  it("the frames: from each nucleoside's ring O, both ways round, straight up and turned 18 degrees clockwise", () => {
    // (atoms: 13 O4')
    const g = fromSmiles(SMILES.adenosine);
    const mol = perceive(g);
    const frames = apexFrames(mol, all(g.atoms.length));
    expect(frames.map((f) => [f.mirrored, Math.round((f.turn * 180) / Math.PI)])).toEqual([
      [false, 0],
      [false, -18],
      [true, 0],
      [true, -18],
    ]);
    for (const f of frames) expect([f.root, f.ref]).toEqual([mol.systemOf[13], 13]);
  });

  it(
    "a purine's furanose with its ring O straight up, a pyrimidine's turned 18 degrees so that the bond from C-1' to the base is level",
    () => {
      const direction = (d: Layout2D, a: number, b: number) => (Math.atan2(d.y[b] - d.y[a], d.x[b] - d.x[a]) * 180) / Math.PI;
      const middle = (d: Layout2D, ring: readonly number[]) => ({ x: ring.reduce((m, a) => m + d.x[a], 0) / ring.length, y: ring.reduce((m, a) => m + d.y[a], 0) / ring.length });
      for (const name of ["adenosine", "guanosine"] as const) {
        const g = fromSmiles(SMILES[name]);
        const [s] = perceive(g).nucleosides;
        const d = layout2D(g);
        const m = middle(d, s.atoms);
        expect((Math.atan2(d.y[s.o] - m.y, d.x[s.o] - m.x) * 180) / Math.PI, name).toBeCloseTo(90, 1);
      }
      for (const name of ["deoxycytidine", "uridine", "thymidine"] as const) {
        const g = fromSmiles(SMILES[name]);
        const [s] = perceive(g).nucleosides;
        expect(direction(layout2D(g), s.c1, s.base), name).toBeCloseTo(0, 1);
      }
    },
    measured(4000),
  );

  it("a piece with a ring of twelve has none: it lies as its macrocycle's drawing sets it; nor a piece without the nucleoside", () => {
    const g = fromSmiles(SMILES.cyclododecylAdenosine);
    const mol = perceive(g);
    expect(mol.nucleosides).toHaveLength(1);
    expect(nucleosidesIn(mol, all(g.atoms.length))).toEqual([]);
    expect(apexFrames(mol, all(g.atoms.length))).toEqual([]);
    // (adenosine's piece its first nineteen atoms; the ions one each)
    const salt = perceive(fromSmiles(SMILES.adenosineSalt));
    expect(nucleosidesIn(salt, all(19))).toEqual(salt.nucleosides);
    expect(nucleosidesIn(salt, [19])).toEqual([]);
    expect(nucleosidesIn(salt, [20])).toEqual([]);
  });

});

describe("a dinucleotide stacked", () => {
  // (NAD+: 13 and 17 its P, 16 the O between, 12 and 20 its O5', 9 and 22 its C-4')
  const g = fromSmiles(SMILES.nad);
  const mol = perceive(g);
  const [d] = mol.dinucleotides;

  it(
    "NAD+ as drawn: both nucleosides as each is drawn, one straight above the other, the diphosphate upright on the left; no fault",
    () => {
      const drawn = layout2D(g);
      const pos = positions(drawn);
      expect(mol.nucleosides.map((s) => liesAsNucleoside(s, pos))).toEqual([true, true]);
      expect(liesStacked(mol, d, pos)).toBe(true);
      const m = measureLaidOut(g, drawn);
      expect({ overlaps: m.overlaps, clashes: m.clashes, crossings: m.crossings }).toEqual({ overlaps: 0, clashes: 0, crossings: 0 });
    },
    measured(4000),
  );

  it(
    "not stacked: mirrored; with one P, or the O between, a tenth of a bond off the line; with the upright right of a C-4'",
    () => {
      const pos = positions(layout2D(g));
      expect(liesStacked(mol, d, pos)).toBe(true);
      expect(liesStacked(mol, d, positions(layout2D(g), 0, true))).toBe(false);
      expect(liesStacked(mol, d, moved(pos, { x: 0.1, y: 0 }, 13))).toBe(false);
      expect(liesStacked(mol, d, moved(pos, { x: 0.1, y: 0 }, 17))).toBe(false);
      expect(liesStacked(mol, d, moved(pos, { x: 0.1, y: 0 }, 16))).toBe(false);
      const right = Math.max(pos.get(9)!.x, pos.get(22)!.x) + 0.1 - pos.get(13)!.x;
      expect(liesStacked(mol, d, moved(pos, { x: right, y: 0 }, 13, 16, 17))).toBe(false);
      // (and a drawing stacked counts for one more than one not: the dinucleotide as well as its two nucleosides)
      const off = moved(pos, { x: 0.1, y: 0 }, 16);
      expect(nucleosidesLaid(mol, mol.nucleosides, [{ pos: off }, { pos }])).toEqual([{ pos }]);
    },
    measured(4000),
  );

  it.each(["nad", "nadOtherWay"] as const)(
    "%s, the drawings stacked: each way up, at three gaps; each P a cross, its O5' right, its =O left, its other O away; the halves a bond and a half apart",
    (name) => {
      // (each nucleoside's frame grown as the engine's own drawing lays the whole: both nucleosides lie so in it, so every frame is kept)
      const g = fromSmiles(SMILES[name]);
      const mol = perceive(g);
      const [d] = mol.dinucleotides;
      const piece = all(g.atoms.length);
      const d0 = layout2D(g);
      // (a frame mirrored grown mirrored: neither nucleoside lies so in it, and none of those is stacked)
      const grown = stackedDinucleotides(mol, piece, (frame) => positions(d0, 0, frame.mirrored));
      // (two frames for each nucleoside that lay it so, each pair of them each way up, three gaps)
      expect(grown).toHaveLength(2 * 2 * 2 * 3);
      const [one, other] = mol.nucleosides;
      expect(new Set(grown.map((pos) => pos.get(one.p)!.y > pos.get(other.p)!.y))).toEqual(new Set([true, false]));
      const gaps = new Map<boolean, Set<number>>([
        [true, new Set()],
        [false, new Set()],
      ]);
      for (const pos of grown) {
        expect(piece.every((a) => pos.has(a))).toBe(true);
        expect(liesStacked(mol, d, pos)).toBe(true);
        expect(mol.nucleosides.map((s) => liesAsNucleoside(s, pos))).toEqual([true, true]);
        const [top, bottom] = pos.get(one.p)!.y > pos.get(other.p)!.y ? [one, other] : [other, one];
        gaps.get(top === one)!.add(Math.round((pos.get(top.p)!.y - pos.get(bottom.p)!.y) * 100) / 100);
        expect(pos.get(d.bridge)!.y).toBeCloseTo((pos.get(top.p)!.y + pos.get(bottom.p)!.y) / 2, 9);
        for (const [n, away] of [
          [top, 1],
          [bottom, -1],
        ] as const) {
          const p = pos.get(n.p)!;
          const at = (a: number) => [Math.round((pos.get(a)!.x - p.x) * 1e6) / 1e6, Math.round((pos.get(a)!.y - p.y) * 1e6) / 1e6];
          const [double, single] = mol.neighbours[n.p].filter((v) => v !== n.o5 && v !== d.bridge).sort((u, v) => orderOf(mol, n.p, v) - orderOf(mol, n.p, u));
          expect([at(n.o5), at(double), at(single)].map(([x, y]) => [x + 0, y + 0])).toEqual([
            [1, 0],
            [-1, 0],
            [0, away],
          ]);
          // (and its O5' down to the left of its C-5')
          const c5 = pos.get(n.c5)!;
          const o5 = pos.get(n.o5)!;
          expect((Math.atan2(o5.y - c5.y, o5.x - c5.x) * 180) / Math.PI).toBeCloseTo(-150, 6);
        }
        const [upper, lower] = [top, bottom].map((n) => sideAtoms(mol, n.o5, n.c5).map((a) => pos.get(a)!));
        const nearest = Math.min(...upper.flatMap((a) => lower.map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
        expect(nearest).toBeGreaterThanOrEqual(1.5);
      }
      // (each way up, the least gap and a half and a whole bond more)
      for (const [, each] of gaps) {
        const least = Math.min(...each);
        expect([...each].sort((p, q) => p - q)).toEqual([least, least + 0.5, least + 1]);
      }
    },
    measured(20000),
  );

  it.each(["nadPH", "nadMethyl"] as const)("%s: a dinucleotide, none stacked - a P with three atoms on it, or more off a P's O", (name) => {
    const g = fromSmiles(SMILES[name]);
    const mol = perceive(g);
    expect(mol.dinucleotides).toHaveLength(1);
    const drawn = positions(layout2D(g));
    expect(stackedDinucleotides(mol, all(g.atoms.length), () => drawn)).toEqual([]);
  }, measured(1_600));
});
