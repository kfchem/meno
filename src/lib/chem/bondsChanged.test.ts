import { describe, expect, it } from "vitest";
import { bondsChanged } from "./bondsChanged";
import { ZWITTERION } from "./bondsChanged.fixtures";
import { COORDINATION_BOND } from "./molecule";

/** Atoms by hand, "El x y z" a line, in ångströms; bonds as "0-1" or, of an order, "0=1", "0~1" (coordination), "0.1" (hydrogen bond). */
const said = (atoms: string, bonds: string, more: Partial<Parameters<typeof bondsChanged>[0]> = {}) => {
  const rows = atoms.trim().split("\n").map((l) => l.trim().split(/\s+/));
  const order: Record<string, number> = { "-": 1, "=": 2, "~": COORDINATION_BOND, ".": 10 };
  return bondsChanged({
    els: rows.map((r) => r[0]),
    xyz: rows.flatMap((r) => [1, 2, 3].map((k) => Number(r[k] ?? 0))),
    bonds: bonds.trim().split(/\s+/).map((b) => {
      const [, a, o, c] = /^(\d+)([-=~.])(\d+)$/.exec(b)!;
      return { a1: Number(a), a2: Number(c), order: order[o] };
    }),
    ...more,
  });
};

/** An O and an N of a molecule 2.7 Å apart on a line, their H between them at `x` from the O, bonded to the N as given: 1.03 Å is N-H's radii together, 0.95 O-H's. */
const between = (x: number, bonds = "0-1 2-3 2-4") => said(`C -1.4 0\nO 0 0\nN 2.7 0\nC 3.4 1.3\nH ${x} 0`, bonds);

describe("what a calculation changed of a molecule's bonding, in a chemist's words", () => {
  it("an H that has left the one atom and is bonded to the other", () => {
    // (glycine's zwitterion: as given, nothing; its H gone over; that geometry bonded as it now is, nothing again)
    expect(bondsChanged({ ...ZWITTERION, xyz: ZWITTERION.given })).toEqual([]);
    expect(bondsChanged({ ...ZWITTERION, xyz: ZWITTERION.after })).toEqual(["H moved from N to O"]);
    expect(bondsChanged({ ...ZWITTERION, xyz: ZWITTERION.after, bonds: ZWITTERION.bonds.map((b) => (b.a2 === 5 ? { a1: 4, a2: 5, order: 1 } : b)) })).toEqual([]);
    // (given with its hydrogen bond drawn, the H gone over along it)
    expect(between(1.0, "0-1 2-3 2-4 1.4")).toEqual(["H moved from N to O"]);
    // (an acid's H on its other oxygen; two at once)
    expect(said("C 0 0\nO 1.2 0.6\nO -1.2 0.6\nH 2.0 0.05", "0=1 0-2 2-3")).toEqual(["H moved from one O to another"]);
    expect(said("N 0 0\nO 5 0\nH 4 0\nN 0 9\nO 5 9\nH 4 9", "0-2 3-5")).toEqual(["2 H moved from N to O"]);
  });

  it("a hydrogen bond, long or short, and an H shared by two atoms are none", () => {
    // (N-H of the N's side: 1.02 to 1.10 Å, its H 1.68 to 1.60 from the O)
    for (const x of [1.68, 1.64, 1.6]) expect(between(x), String(x)).toEqual([]);
    // (half way, as at the top of a proton's transfer: 1.35 Å from each; and nearer the O, not bonded to it yet)
    for (const x of [1.35, 1.3, 1.2, 1.12]) expect(between(x), String(x)).toEqual([]);
    expect(between(1.09)).toEqual(["H moved from N to O"]);
    // (a short one, its atoms 2.5 Å apart: the H 1.08 from the O, 1.42 from the N, held by both)
    expect(said("O 0 0\nH 1.08 0\nN 2.5 0", "1-2")).toEqual([]);
    // (two F with one H, 1.15 Å from each)
    expect(said("F 0 0\nH 1.15 0\nF 2.3 0", "0-1")).toEqual([]);
    // (a water dimer's, 2 Å; an H between two borons, 1.33 from each, the borons 1.77 apart and no bond)
    expect(said("O 0 0\nH 0.96 0\nH -0.24 0.93\nO 2.96 0\nH 3.3 0.9\nH 3.3 -0.9", "0-1 0-2 3-4 3-5")).toEqual([]);
    expect(said("B 0 0\nB 1.77 0\nH 0.885 0.99\nH 0.885 -0.99", "0-2 1-3")).toEqual([]);
    expect(said("B 0 0\nB 1.77 0\nH 0.885 0.99\nH 0.885 -0.99", "0-2 1-2 0-3 1-3")).toEqual([]);
  });

  it("a bond stretched is none; one whose atoms stand well apart is broken", () => {
    // (N-N of N2O3, 1.87 Å; a C-C half made at a transition state, 2.2; C-Cl half broken, 2.4)
    expect(said("O -1 0.6\nN 0 0\nN 1.87 0\nO 2.4 1.1\nO 2.4 -1.1", "0=1 1-2 2=3 2-4")).toEqual([]);
    expect(said("C 0 0\nC 2.2 0", "0-1")).toEqual([]);
    expect(said("Cl 0 0\nC 2.4 0\nCl 4.8 0", "0-1")).toEqual([]);
    expect(said("Cl 0 0\nC 3.0 0\nO 4.4 0", "0-1")).toEqual(["C-Cl bond broken", "C-O bond formed"]);
    expect(said("C 0 0\nC 2.9 0", "0-1")).toEqual(["C-C bond broken"]);
  });

  it("a metal's bonds, coordination bonds and elements with no radius are passed over", () => {
    expect(said("Fe 0 0\nC 3.5 0\nH 3.5 1.09", "0-1 1-2")).toEqual([]);
    // (an H gone from C to Pd: the metal's)
    expect(said("Pd 0 0\nC 3.2 0\nH 1.5 0", "1-2")).toEqual([]);
    expect(said("Al 0 0\nAl 2.4 0\nCl 1.2 2", "0-2 1-2")).toEqual([]);
    expect(said("B 0 0\nN 2.6 0\nF 0 1.3", "0~1 0-2")).toEqual([]);
    expect(said("B 0 0\nN 2.6 0\nF 0 1.3", "0-1 0-2")).toEqual(["B-N bond broken"]);
    expect(said("* 0 0\nC 5 0\nC 6.5 0", "0-1 1-2")).toEqual([]);
  });

  it("two atoms of one other may stand near and be no bond", () => {
    // (Si2O2's silicons, 2.4 Å across the ring; the same two with nothing between them)
    expect(said("Si 0 0\nO 1.2 1.15\nSi 2.4 0\nO 1.2 -1.15", "0-1 1-2 2-3 3-0")).toEqual([]);
    expect(said("Si 0 0\nO -1.2 1.15\nSi 2.4 0\nO 3.6 1.15", "0-1 2-3")).toEqual(["Si-Si bond formed"]);
    // (a methyl gone from one carbon to the next: both said, though the two were of one)
    expect(said("C 0 0\nC 1.5 0\nC 2.1 1.4", "0-1 0-2")).toEqual(["C-C bond broken", "C-C bond formed"]);
    // (a peroxide's O-O, 1.475 Å, a sixth past its radii: not said, rather than wrong)
    expect(said("C 0 0\nO 1.4 0\nO 1.4 1.475\nC 2.8 1.475", "0-1 2-3")).toEqual([]);
  });

  it("an H by itself, and H2", () => {
    expect(said("C 0 0\nH 4 0", "0-1")).toEqual(["H split off from C"]);
    // (gone from the one, not yet at the other: which has it is not said)
    expect(said("C 0 0\nH 2.0 0\nO 3.25 0", "0-1")).toEqual([]);
    // (one that two atoms held came from neither alone)
    expect(said("B 0 0\nB 2.4 0\nN 1.2 4\nH 1.2 3", "0-3 1-3")).toEqual(["N-H bond formed"]);
    expect(said("B 0 0\nN 1.6 0\nH 0.4 3\nH 1.14 3", "0-1 0-2 1-3")).toEqual(["H2 split off"]);
    expect(said("H 0 0\nH 3 0\nB 1.0 0.65\nN 3.6 0.8", "0-1")).toEqual(["H-H bond broken", "B-H bond formed", "N-H bond formed"]);
  });

  it("what the chemist held is not told back; a pair held apart, or fixed", () => {
    expect(said("C 0 0\nC 2.9 0", "0-1", { held: { pairs: [[1, 0]] } })).toEqual([]);
    expect(said("C 0 0\nC 2.9 0", "0-1", { held: { fixed: [0, 1] } })).toEqual([]);
    expect(said("C 0 0\nC 2.9 0", "0-1", { held: { fixed: [0] } })).toEqual(["C-C bond broken"]);
  });

  it("a bond the file left out is none made, unless another changed with it", () => {
    const xyz = "C 0 0\nC 1.5 0\nC 5 0\nC 6.5 0";
    const start = [0, 0, 0, 1.52, 0, 0, 5, 0, 0, 6.5, 0, 0];
    expect(said(xyz, "2-3", { start })).toEqual([]);
    expect(said(xyz, "2-3")).toEqual(["C-C bond formed"]);
    expect(said(xyz, "2-3", { start: start.map((v, i) => (i === 3 ? 3 : v)) })).toEqual(["C-C bond formed"]);
    expect(said("C 0 0\nC 1.5 0\nC 5 0\nCl 8.5 0", "2-3", { start })).toEqual(["C-Cl bond broken", "C-C bond formed"]);
  });

  it("many are counted, and past four kinds the rest only named; no atom by its number", () => {
    expect(said("C 0 0\nC 2.9 0\nC 0 9\nC 2.9 9", "0-1 2-3")).toEqual(["2 C-C bonds broken"]);
    const all = said("C 0 0\nC 4 0\nN 0 9\nC 4 9\nO 0 18\nC 4 18\nS 0 27\nO 4 27\nF 0 36\nC 4 36", "0-1 2-3 4-5 6-7 8-9");
    expect(all).toEqual(["C-C bond broken", "C-N bond broken", "C-O bond broken", "and other bonds changed"]);
  });
});
