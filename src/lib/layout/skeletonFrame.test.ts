import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { layout2D, type Layout2D } from "./engine";
import type { Point } from "./geometry";
import { perceive } from "./perceive";
import { liesAsParent, SKELETON_WITHIN, skeletonsIn, skeletonsLaid } from "./skeletonFrame";
import { fromSmiles } from "./testdata/fromSmiles";

// A bridged or compact polycycle laid as its parent skeleton lies (./skeletonFrame): which skeleton and how it lies are the core's
// (chem/perception/skeletonParents); here, whether a drawing lays it so, and which of a piece's drawings go on. Known answers: the
// engine's drawings of each parent and of one derivative of each, read against the core's facts.

const SMILES = {
  ingenol: "C[C@@H]1C[C@@H]2[C@@H](C2(C)C)[C@@H]3C=C([C@H]([C@]4([C@@]1(C3=O)C=C([C@@H]4O)C)O)O)CO",
  ingenol3Angelate: "C[C@@H]1C[C@@H]2[C@@H](C2(C)C)[C@@H]3C=C([C@H]([C@]4([C@@]1(C3=O)C=C([C@@H]4OC(=O)/C(C)=C\\C)C)O)O)CO",
  saxitoxin: "C1CN2C(=N[C@H]([C@H]3[C@]2(C1(O)O)NC(=N3)N)COC(=O)N)N",
  decarbamoylsaxitoxin: "C1CN2C(=N[C@H]([C@H]3[C@]2(C1(O)O)NC(=N3)N)CO)N",
  artemisinin: "C[C@@H]1CC[C@H]2[C@H](C(=O)O[C@H]3[C@@]24[C@H]1CC[C@](O3)(OO4)C)C",
  dihydroartemisinin: "C[C@@H]1CC[C@H]2[C@H](C(O)O[C@H]3[C@@]24[C@H]1CC[C@](O3)(OO4)C)C",
  gibberellicAcid: "C[C@@]12[C@H](C=C[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O",
  gibberellinA1: "C[C@@]12[C@H](CC[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O",
} as const;

/** A drawing's positions, turned by `degrees` about the origin and, where `mirrored`, left for right. */
function positions(d: Layout2D, degrees = 0, mirrored = false): Map<number, Point> {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return new Map(d.x.map((x0, k) => [k, { x: c * (mirrored ? -x0 : x0) - s * d.y[k], y: s * (mirrored ? -x0 : x0) + c * d.y[k] }]));
}

const all = (n: number) => Array.from({ length: n }, (_, k) => k);

describe("a bridged or compact polycycle as its parent skeleton lies", () => {
  it.each(Object.keys(SMILES) as (keyof typeof SMILES)[])(
    "%s as drawn lies so; mirrored, turned end for end, or turned twice the window either way it does not",
    (name) => {
      const g = fromSmiles(SMILES[name]);
      const mol = perceive(g);
      const [s, more] = skeletonsIn(mol, all(g.atoms.length));
      expect(more).toBeUndefined();
      const d = layout2D(g);
      expect(liesAsParent(s, positions(d))).toBe(true);
      expect(liesAsParent(s, positions(d, 0, true))).toBe(false);
      expect(liesAsParent(s, positions(d, 180))).toBe(false);
      expect(liesAsParent(s, positions(d, 2 * SKELETON_WITHIN))).toBe(false);
      expect(liesAsParent(s, positions(d, -2 * SKELETON_WITHIN))).toBe(false);
    },
    measured(4000),
  );

  it("the line from the left part to the right within the window of the rise, the part below it: turned to the window's edge it still lies so, past it not", () => {
    const g = fromSmiles(SMILES.ingenol);
    const [s] = skeletonsIn(perceive(g), all(g.atoms.length));
    // (the left part at the middle, the right part three bonds off at the rise, the part below a bond clockwise of the line between)
    const at = (degrees: number, r: number) => ({ x: r * Math.cos((degrees * Math.PI) / 180), y: r * Math.sin((degrees * Math.PI) / 180) });
    const laid = (turn: number, face = -90) => {
      const pos = new Map<number, Point>(all(g.atoms.length).map((a) => [a, { x: 0, y: 0 }]));
      for (const a of s.right) pos.set(a, at(s.rise + turn, 3));
      for (const a of s.below) pos.set(a, at(s.rise + turn + face, 1));
      return pos;
    };
    expect(liesAsParent(s, laid(0))).toBe(true);
    expect(liesAsParent(s, laid(SKELETON_WITHIN - 1))).toBe(true);
    expect(liesAsParent(s, laid(-(SKELETON_WITHIN - 1)))).toBe(true);
    expect(liesAsParent(s, laid(SKELETON_WITHIN + 1))).toBe(false);
    expect(liesAsParent(s, laid(-(SKELETON_WITHIN + 1)))).toBe(false);
    // (the part below set above the line: the skeleton seen from its other face)
    expect(liesAsParent(s, laid(0, 90))).toBe(false);
  });

  it("of drawings of a piece, those that lay its skeleton so go on; all of them where none does, or where it has none", () => {
    const g = fromSmiles(SMILES.ingenol);
    const [s] = skeletonsIn(perceive(g), all(g.atoms.length));
    const d = layout2D(g);
    const drawn = { pos: positions(d) };
    const mirrored = { pos: positions(d, 0, true) };
    const turned = { pos: positions(d, 180) };
    expect(skeletonsLaid([s], [mirrored, drawn, turned])).toEqual([drawn]);
    expect(skeletonsLaid([s], [mirrored, turned])).toEqual([mirrored, turned]);
    expect(skeletonsLaid([], [mirrored, turned])).toEqual([mirrored, turned]);
  });

  it("a piece's skeletons are its own: ingenol beside a salt has its skeleton in its own piece, none in the salt's", () => {
    const g = fromSmiles(`${SMILES.ingenol}.[Na+].[Cl-]`);
    const mol = perceive(g);
    const n = g.atoms.length;
    expect(skeletonsIn(mol, all(n - 2)).map((s) => s.name)).toEqual(["ingenane"]);
    expect(skeletonsIn(mol, [n - 2])).toEqual([]);
    expect(skeletonsIn(mol, [n - 1])).toEqual([]);
    // (a structure with none: cholesterol, its own frame)
    const c = fromSmiles("C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C");
    expect(skeletonsIn(perceive(c), all(c.atoms.length))).toEqual([]);
  });
});
