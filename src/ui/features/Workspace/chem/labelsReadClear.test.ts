import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { identityText } from "../../../../lib/chem/identity";
import { bondValenceSums, labelHydrogens, type Atom, type Bond } from "../../../../lib/chem/layout2d";
import { MENO } from "../../../../lib/chem/style";
import { LABEL_CLEARANCE, labelsLanding } from "../../../../lib/layout/labelsRead";
import type { Model } from "../store/types";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { laidOut } from "./cleanUp";
import { smilesDrawing } from "./fromSmiles";
import { identityOfDrawn } from "./identityOf";

// The labels of a six-bond metal's donors, once they stand on the bonds of its shape: none runs into the next, in either hand and in none.
// And a peptide's side chains whose end met a label (docs/LAYOUT-2D.md, the labels no bond may run through). Read on the glyphs as the page
// draws them.

/** Where a page's labels come nearer to a bond or to each other than the room the page keeps round one. */
function near(m: Model): string[] {
  const place = new Map(m.atoms.map((a, i) => [a.id, i]));
  const bonds: Bond[] = m.bonds.map((b) => ({ a1: place.get(b.a)!, a2: place.get(b.b)!, order: b.order as 1 | 2 | 3 }));
  const sums = bondValenceSums(m.atoms as Atom[], bonds);
  const atoms = m.atoms.map((a, i) => ({ x: a.x / L, y: a.y / L, el: a.el, hs: labelHydrogens(a as Atom, i, sums, {}), charge: a.charge, side: a.labelSide, reads: a.reads }));
  const drawn = m.bonds.map((b) => ({ a: place.get(b.a)!, b: place.get(b.b)!, order: b.order, ...(b.stereo === "up" || b.stereo === "down" ? { stereo: b.stereo, narrow: place.get(b.narrow ?? b.a)! } : {}) }));
  return [...labelsLanding(atoms, drawn, String, LABEL_CLEARANCE, undefined, LABEL_CLEARANCE)];
}

const three = (mark: string, charge: string, l: (n: number, m: number) => string) => `[Co${mark}${charge}]123456.${l(1, 2)}.${l(3, 4)}.${l(5, 6)}`;
const en = (n: number, m: number) => `[NH2]${n}CC[NH2]${m}`;
const pn = (n: number, m: number) => `[NH2]${n}CCC[NH2]${m}`;
const gly = (n: number, m: number) => `[NH2]${n}CC(=O)O${m}`;

describe("the labels of three chelates at one metal", () => {
  it.each([
    ["[Co(en)3]3+", (k: string) => three(k, "+3", en)],
    ["[Co(pn)3]3+, of propane-1,3-diamine", (k: string) => three(k, "+3", pn)],
    ["Co(gly)3", (k: string) => three(k, "", gly)],
  ] as const)("%s: no NH2 runs into the next, in either hand and in none, the complex the same", async (_name, smiles) => {
    for (const mark of ["@OH1", "@OH2", ""]) {
      const m = await smilesDrawing(smiles(mark), MENO);
      expect(near(m), mark).toEqual([]);
      expect(identityOfDrawn(m).text, mark).toBe(identityText(smilesUnplaced(smiles(mark)).input));
    }
  });

  it("[Co(en)3]3+: in both hands two hashed bonds above and two wedges below, and an N straight over or under the metal that has the next H2 beside it has its own on the side away from the metal", async () => {
    const under = [];
    for (const mark of ["@OH1", "@OH2"]) {
      const m = await smilesDrawing(three(mark, "+3", en), MENO);
      const co = m.atoms.find((a) => a.el === "Co")!;
      const at = new Map(m.atoms.map((a) => [a.id, a]));
      for (const b of m.bonds.filter((b) => b.stereo)) expect(at.get(b.a === co.id ? b.b : b.a)!.y > co.y ? "down" : "up").toBe(b.stereo);
      expect(m.bonds.filter((b) => b.stereo)).toHaveLength(4);
      under.push(m.atoms.filter((a) => a.reads).map((a) => [a.reads, Math.abs(a.x - co.x) < 1e-6 && a.y < co.y === (a.reads === "below")]));
    }
    expect(under).toEqual([[["below", true], ["above", true]], []]);
  });
});

describe("a group at the end of one bond", () => {
  // (a ring's bond comes near it as the drawing is set: it is turned a little off that, lib/layout/endsAside, and reads as before)
  it("is written on its row, not over or under itself, where a bond comes near and does not touch it: phorbol's OH", async () => {
    const m = await smilesDrawing("C[C@@H]1[C@H]([C@@]2([C@@H](C2(C)C)[C@H]3[C@]1([C@@H]4C=C(C(=O)[C@]4(CC(=C3)CO)O)C)O)O)O", MENO);
    expect(near(m)).toEqual([]);
    expect(m.atoms.filter((a) => a.reads === "above" || a.reads === "below")).toEqual([]);
  });
});

describe("a peptide's side chain that ends at a label", () => {
  /** The atoms round one, and the way from one atom to another, in degrees. */
  const round = (m: Model, id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : [])).map((i) => m.atoms.find((a) => a.id === i)!);
  const way = (p: { x: number; y: number }, q: { x: number; y: number }) => (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;

  it.each([
    ["Ala-Asn-Pro-Gly", "N[C@@H](C)C(=O)N[C@@H](CC(=O)N)C(=O)N1CCC[C@H]1C(=O)NCC(=O)O"],
    ["the same written from its other end", "OC(=O)CNC(=O)[C@@H]1CCCN1C(=O)[C@H](CC(N)=O)NC(=O)[C@H](C)N"],
  ])("an asparagine's before a proline has its O by the main chain and its NH2 in the open, no label on a bond: %s", async (_name, smiles) => {
    const m = await smilesDrawing(smiles, MENO);
    expect(near(m)).toEqual([]);
    expect(identityOfDrawn(m).text).toBe(identityText(smilesUnplaced(smiles).input));
    // (the amide's carbon: the one with an O and an N that has no other bond)
    const c = m.atoms.find((a) => a.el === "C" && round(m, a.id).some((n) => n.el === "N" && round(m, n.id).length === 1) && round(m, a.id).some((o) => o.el === "O"))!;
    const [n, o] = ["N", "O"].map((el) => round(m, c.id).find((a) => a.el === el)!);
    const main = m.atoms.filter((a) => a.el === "N" && round(m, a.id).length > 1).reduce((sum, a, _i, all) => sum + a.y / all.length, 0);
    expect(Math.abs(o.y - main)).toBeLessThan(Math.abs(n.y - main));
    // (each on the lattice, as before)
    for (const a of [n, o]) expect(Math.abs(way(c, a))).toBeCloseTo(90, 6);
  });

  it("a methionine's CH3 at the main chain's N end runs on along its chain, not up to the H2N; cleaned up again, the same", async () => {
    const m = await smilesDrawing("N[C@@H](CCSC)C(=O)N[C@@H](C(C)C)C(=O)N[C@@H](CC(C)C)C(=O)O", MENO);
    for (const drawn of [m, await laidOut(m, MENO)]) {
      const s = drawn.atoms.find((a) => a.el === "S")!;
      const [me, g] = round(drawn, s.id).sort((p, q) => round(drawn, p.id).length - round(drawn, q.id).length);
      const b = round(drawn, g.id).find((a) => a.id !== s.id)!;
      expect(Math.abs(way(me, s) - way(g, b))).toBeLessThan(1e-6);
      expect(near(drawn)).toEqual([]);
    }
  });
});
