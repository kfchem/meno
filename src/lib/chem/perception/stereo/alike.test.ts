/**
 * Where two groups at a place are alike: the one test (./alike `alikeIn`), and identity's asking of it (lib/chem/identity `groupsAlike`).
 * Each answer worked out by hand from the structure's symmetry, the reason in its comment.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../../layout/smilesInput";
import { groupsAlike, unitsOf, type IdentityInput } from "../../identity";
import { symmetryOrbits, type SymmetryInput } from "../symmetry";
import { alikeIn } from "./alike";
import { compared, type Said } from "./compare";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;

describe("two groups alike at a centre: the structure maps one onto the other and keeps the centre", () => {
  it("an isopropyl's CH and a ring carbon with two methyls: alike, whatever the CH's own wedge says", () => {
    // (3-methylbutan-2-ol, its C3 given: C0 C1(C2) C3 ... - swapping C0 and C2 keeps C1 and all else)
    expect(alikeIn(smilesInput("CC(C)[C@@H](C)O"))(1)).toBe(true);
    // (its own configuration is not read: propan-2-ol wedged at its CH is still two methyls on it)
    expect(alikeIn(smilesInput("C[C@H](C)O"))(1)).toBe(true);
    // (1,1-dimethylcyclohexane's C1: its two methyls)
    expect(alikeIn(smilesInput("CC1(C)CCCCC1"))(1)).toBe(true);
    // (butan-2-ol's C2: methyl, ethyl, OH, H - no two alike)
    expect(alikeIn(smilesInput("CC(O)CC"))(1)).toBe(false);
  });

  it("pentane-2,3,4-triol's C3: alike between two centres of one sense, not between an R and an S", () => {
    // ((2R,4R): a turn of half a circle takes C2 onto C4 and keeps every sense - C3 sets nothing)
    expect(alikeIn(smilesInput("C[C@@H](O)C(O)[C@@H](C)O"))(3)).toBe(true);
    // ((2R,4S), the meso form: its two arms are mirror images, and no map that keeps every sense takes one onto the other - C3 is
    //  a pseudoasymmetric centre)
    expect(alikeIn(smilesInput("C[C@@H](O)C(O)[C@H](C)O"))(3)).toBe(false);
  });

  it("a 1,4-disubstituted cyclohexane's ring carbon: its two ring branches alike while the far carbon is not given, not once it is", () => {
    // (the far carbon C4 not given: the ring's mirror through C1 and C4 is a map that keeps all, so C1's wedge says nothing alone)
    expect(alikeIn(smilesInput("C[C@H]1CCC(C)CC1"))(1)).toBe(true);
    // (C4 given too, cis or trans: the mirror would turn C4 over, so it is no map; turning C1 makes the other isomer - a unit, as
    //  identity says)
    for (const smiles of ["C[C@H]1CC[C@@H](C)CC1", "C[C@H]1CC[C@H](C)CC1"]) {
      expect(alikeIn(smilesInput(smiles))(1)).toBe(false);
      expect(alikeIn(smilesInput(smiles))(4)).toBe(false);
      expect(unitsOf(input(smiles))({ kind: "centre", at: 1 })).toBe(true);
    }
  });

  it("two SF4Cl groups on one carbon: alike where both are trans, not where one is cis", () => {
    // (C0 with an OH, an H and two S, each S with a Cl and four F: the Cl across from the carbon, or beside it - two groups, and C0 a centre)
    const f4cl = (first: number) => ["Cl", "F", "F", "F", "F"].map((el, k) => ({ el, to: first, at: first + 1 + k }));
    const round = [...f4cl(2), ...f4cl(8)];
    const atoms = [{ el: "C", hs: 1 }, { el: "O", hs: 1 }, { el: "S", hs: 0 }, ...round.slice(0, 5).map((x) => ({ el: x.el, hs: 0 })), { el: "S", hs: 0 }, ...round.slice(5).map((x) => ({ el: x.el, hs: 0 }))];
    const bonds = [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }, { a: 0, b: 8, order: 1 }, ...round.map((x) => ({ a: x.to, b: x.at, order: 1 }))];
    const at = (s: number, trans: boolean) => ({ metal: s, pairs: (trans ? [[0, s + 1], [s + 2, s + 3], [s + 4, s + 5]] : [[0, s + 2], [s + 1, s + 3], [s + 4, s + 5]]) as [number, number][] });
    const both = (one: boolean, other: boolean) => alikeIn({ atoms, bonds, arrangements: [at(2, one), at(8, other)] })(0);
    expect([both(true, true), both(false, false), both(true, false), both(false, true)]).toEqual([true, true, false, false]);
    // (with none given, they are alike)
    expect(alikeIn({ atoms, bonds })(0)).toBe(true);
  });

  it("two cuneanyl groups on one carbon, joined at atoms of two orbits of the cage: not alike", () => {
    // (cuneane's eight carbons are three orbits: a group joined at one of them is no image of one joined at another)
    const cu = smilesInput("C12C3C4C3C2C5C4C51");
    const { orbit } = symmetryOrbits(cu);
    const p = orbit.findIndex((o) => o === orbit[0]);
    const q = orbit.findIndex((o) => o !== orbit[0]);
    const n = cu.atoms.length;
    const atoms = [...cu.atoms, ...cu.atoms, { el: "C", hs: 1 }, { el: "O", hs: 1 }].map((a, i) => ({ ...a, ...(i === p || i === n + q ? { hs: (a.hs ?? 1) - 1 } : {}) }));
    const bonds = [...cu.bonds, ...cu.bonds.map((b) => ({ ...b, a: b.a + n, b: b.b + n })), { a: 2 * n, b: p, order: 1 }, { a: 2 * n, b: n + q, order: 1 }, { a: 2 * n, b: 2 * n + 1, order: 1 }];
    const g: SymmetryInput = { atoms, bonds };
    expect(alikeIn(g)(2 * n)).toBe(false);
    // (joined at one atom each, the same atom of the cage: alike)
    const same: SymmetryInput = { atoms: atoms.map((a, i) => (i === n + q ? { ...a, hs: (a.hs ?? 0) + 1 } : i === n + p ? { ...a, hs: (a.hs ?? 1) - 1 } : a)), bonds: bonds.map((b) => (b.b === n + q && b.a === 2 * n ? { ...b, b: n + p } : b)) };
    expect(alikeIn(same)(2 * n)).toBe(true);
  });

  it("which pairs are alike, by atom, two hydrogens not drawn as one pair", () => {
    // (neopentane's C: its four methyls, every pair of them)
    expect(alikeIn(smilesInput("CC(C)(C)C")).pairs(1)).toHaveLength(6);
    // (ethanol's CH2: its two H not drawn)
    expect(alikeIn(smilesInput("CCO")).pairs(1)).toEqual([[-1, -1]]);
  });
});

describe("two groups alike at a double bond's end: swapping them turns the bond over and keeps the other end's groups", () => {
  it("a CH=C(CH3)2's end of two methyls is; its CH end is not; an end of a methyl and an ethyl is not", () => {
    const g = smilesInput("CC=C(C)C");
    expect(alikeIn(g)(2, 1)).toBe(true);
    expect(alikeIn(g)(1, 2)).toBe(false);
    expect(alikeIn(smilesInput("C/C=C(/C)CC"))(2, 1)).toBe(false);
  });

  it("a ring's far end does not count: cyclohexylidene's two ring branches alike, as long as the ring states nothing", () => {
    // ((4-methylcyclohexylidene)acetic acid: C4 not given, the ring's two branches on the double bond's end alike)
    expect(alikeIn(smilesInput("OC(=O)C=C1CCC(C)CC1"))(4, 3)).toBe(true);
  });
});

describe("identity's asking of it: the structure as identity compares it, by the input's atoms", () => {
  it("a plain H drawn as an atom is one of its atom's hydrogens: ethanol's CH2 drawn with both H, alike", () => {
    const g = input("[H]C([H])(C)O");
    expect(groupsAlike(g)(1)).toBe(true);
    expect(groupsAlike(g).pairs(1)).toEqual([[-1, -1]]);
    // (an atom that is a plain H has no groups)
    expect(groupsAlike(g)(0)).toBe(false);
  });

  it("agrees with identity's units at every centre given: alike where turning the centre writes the same", () => {
    for (const smiles of ["CC(C)[C@@H](C)O", "C[C@@H](O)C(O)[C@@H](C)O", "C[C@@H](O)[C@H](O)[C@@H](C)O", "C[C@H]1CC[C@@H](C)CC1", "O[C@H](c1ccccc1)c1ccccc1", "C[C@H](N)C(=O)O"]) {
      const g = input(smiles);
      const unit = unitsOf(g);
      const alike = groupsAlike(g);
      g.atoms.forEach((a, i) => a.tetra && expect([smiles, i, alike(i)]).toEqual([smiles, i, !unit({ kind: "centre", at: i })]));
    }
  });
});

describe("two end chalcogens of one element on a P, As, Sb, S, Se or Te: alike, as identity writes them", () => {
  it("a phosphate diester's =O and O-H: alike, drawn so and as identity compares it - its P is no centre", () => {
    // (MeO-P(=O)(OH)-OEt: atom 2 the P, 3 its =O, 4 its O-H. They share the P's double bond and the H, so either drawn double is one
    //  structure; asked of the drawing, and of identity's form, where they are written one way and numbered apart)
    expect(alikeIn(smilesInput("COP(=O)(O)OCC")).pairs(2)).toEqual([[3, 4]]);
    expect(groupsAlike(input("COP(=O)(O)OCC")).pairs(2)).toEqual([[3, 4]]);
    // (an anion, its charge on either O; a phosphinic acid; a sulfinate anion)
    for (const [smiles, at] of [["COP(=O)([O-])OCC", 2], ["CP(=O)(O)CC", 1], ["CS(=O)[O-]", 1]] as const) {
      expect([smiles, alikeIn(smilesInput(smiles))(at), groupsAlike(input(smiles))(at)]).toEqual([smiles, true, true]);
    }
  });

  it("ends of two elements, an end with another atom, or an end by its mass number: not alike", () => {
    // (a phosphorothioate: O and S; a sulfinate ester: its O-Me is no end; a phosphonic diester's two O-alkyls are no ends)
    for (const [smiles, at] of [["COP(=S)(O)OCC", 2], ["CS(=O)OC", 1], ["CP(=O)(OC)OCC", 1]] as const) {
      expect([smiles, alikeIn(smilesInput(smiles))(at), groupsAlike(input(smiles))(at)]).toEqual([smiles, false, false]);
    }
    // (its =O an 18O: kept apart, as identity keeps it)
    const g = input("COP(=O)(O)OCC");
    expect(groupsAlike({ ...g, atoms: g.atoms.map((a, k) => (k === 3 ? { ...a, isotope: 18 } : a)) })(2)).toBe(false);
  });

  it("agrees with identity's units at a P given: alike where turning it writes the same", () => {
    for (const smiles of ["CO[P@](=O)(O)OCC", "CO[P@](=O)([O-])OCC", "CO[P@](=S)(O)OCC", "C[P@](=O)(O)CC", "C[P@](=O)(OC)CC"]) {
      const g = input(smiles);
      const at = g.atoms.findIndex((a) => a.el === "P");
      expect([smiles, groupsAlike(g)(at)]).toEqual([smiles, !unitsOf(g)({ kind: "centre", at })]);
    }
  });
});

describe("the one comparison, with the one test: asked whether a configuration changed, a unit stated where its groups were alike said nothing", () => {
  const said = (centres: [number, number[], 1 | -1][], hydrogens: [number, number][] = []): Said => ({
    centres: new Map(centres.map(([c, neighbours, volume]) => [c, { neighbours, volume }])),
    doubles: new Map(),
    axes: new Map(),
    hydrogens: new Map(hydrogens),
    plain: new Set(),
  });
  it("a wedge at an isopropyl's CH lost or turned changes nothing; at a centre, it is opened or inverted", () => {
    const alike = (at: number) => at === 2;
    const both = { was: alike, now: alike };
    // (the CH, atom 2, with a wedge, then none, then turned: nothing either way)
    expect(compared(said([[2, [1, 3, 4, -1], 1]]), said([]), new Map(), both, "configuration changed")).toEqual([]);
    expect(compared(said([[2, [1, 3, 4, -1], 1]]), said([[2, [1, 3, 4, -1], -1]]), new Map(), both, "configuration changed")).toEqual([]);
    // (a centre, atom 5: opened, inverted)
    expect(compared(said([[5, [1, 3, 4, -1], 1]]), said([]), new Map(), both, "configuration changed")).toEqual([{ kind: "centre", at: 5, how: "opened" }]);
    expect(compared(said([[5, [1, 3, 4, -1], 1]]), said([[5, [1, 3, 4, -1], -1]]), new Map(), both, "configuration changed")).toEqual([{ kind: "centre", at: 5, how: "inverted" }]);
    // (alike now and not before: no longer a unit)
    expect(compared(said([[2, [1, 3, 4, -1], 1]]), said([]), new Map(), { was: () => false, now: alike }, "configuration changed")).toEqual([{ kind: "centre", at: 2, how: "alike" }]);
  });

  it("asked whether every group is on the face it was drawn on - the default - compares the wedge at an isopropyl's CH as drawn", () => {
    // (a chair drawn from the drawing must put the methyl drawn on a wedge up, though the wedge states no configuration)
    const alike = (at: number) => at === 2;
    const both = { was: alike, now: alike };
    expect(compared(said([[2, [1, 3, 4, -1], 1]]), said([]), new Map(), both)).toEqual([{ kind: "centre", at: 2, how: "opened" }]);
    expect(compared(said([[2, [1, 3, 4, -1], 1]]), said([[2, [1, 3, 4, -1], -1]]), new Map(), both, "faces kept")).toEqual([{ kind: "centre", at: 2, how: "inverted" }]);
  });
});
