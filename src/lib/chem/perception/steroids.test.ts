import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { factsOf } from "./facts";
import type { ChemGraph } from "./graph";

// The steroid skeletons of a structure (./steroids): known answers numbered by hand from the steroid rules' numbering (3S-1.1), atoms by
// their place in the SMILES.

const steroidsIn = (smiles: string) => factsOf(fromSmiles(smiles)).steroids;

// cholesterol: C0 C1(C2 C3 C4 C5(C6)C7) C8 C9 C10 C11 C12 C13(C27) C14 C15 C16 C17 C18 C19=C20 C21 C22 C23 O24 C25 C26 - its side
// chain C1 to C7 on C-17 (C8), C-13 (C12) with C-18 (C27), C-10 (C19) with C-19 (C26), the 3-OH's O on C-3 (C23)
const CHOLESTEROL = "C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C";

describe("the steroid skeletons of a structure", () => {
  it("cholesterol: one, each of its seventeen carbons at its locant, C-18 on C-13 and C-19 on C-10", () => {
    expect(steroidsIn(CHOLESTEROL)).toEqual([{ at: [21, 22, 23, 24, 19, 18, 17, 16, 15, 20, 14, 13, 12, 11, 10, 9, 8], c18: 27, c19: 26 }]);
  });

  it("whatever the order of the atoms: the same skeleton, at the same locants", () => {
    const g = fromSmiles(CHOLESTEROL);
    const n = g.atoms.length;
    // (the atoms in the opposite order, each bond with them; configurations left out, as they are read by the order of the neighbours)
    const to = (a: number) => n - 1 - a;
    const reversed: ChemGraph = {
      atoms: [...g.atoms].reverse().map(({ el, charge, hs }) => ({ el, charge, hs })),
      bonds: g.bonds.map((b) => ({ a: to(b.a), b: to(b.b), order: b.order })),
    };
    const [s] = steroidsIn(CHOLESTEROL);
    expect(factsOf(reversed).steroids).toEqual([{ at: s.at.map(to), c18: to(s.c18), c19: to(s.c19) }]);
  });

  it("an aromatic ring A (estradiol): the skeleton, and no C-19", () => {
    // C0 C-18, C1 C-13, C2 C-12, C3 C-11, C4 C-9, C5 C-8, C6 C-14, C7 C-15, C8 C-16, C9 C-17 (O10), C11 C-7, C12 C-6, C13 C-5,
    // C14 C-10, C15 C-1, C16 C-2, C17 C-3 (O19), C18 C-4
    const [s] = steroidsIn("C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=C3C=CC(=C4)O");
    expect(s).toEqual({ at: [15, 16, 17, 18, 13, 12, 11, 5, 4, 14, 3, 2, 1, 6, 7, 8, 9], c18: 0, c19: -1 });
  });

  it("a sugar on C-3, an epoxide and a spiroketal fused on: the skeleton found all the same, once", () => {
    // ouabain's rhamnose on its O at C-3; withaferin A's 5,6-epoxide; diosgenin's spiroketal on C-16 and C-17
    for (const smiles of [
      "C[C@H]1[C@@H]([C@H]([C@H]([C@@H](O1)O[C@H]2C[C@H]([C@@]3([C@@H]4[C@@H](CC[C@@]3(C2)O)[C@]5(CC[C@@H]([C@]5(C[C@H]4O)C)C6=CC(=O)OC6)O)CO)O)O)O)O",
      "CC1=C(C(=O)O[C@H](C1)[C@@H](C)[C@H]2CC[C@@H]3[C@@]2(CC[C@H]4[C@H]3C[C@@H]5[C@]6([C@@]4(C(=O)C=C[C@@H]6O)C)O5)C)CO",
      "C[C@@H]1CC[C@@]2([C@H]([C@H]3[C@@H](O2)C[C@@H]4[C@@]3(CC[C@H]5[C@H]4CC=C6[C@@]5(CC[C@@H](C6)O)C)C)C)OC1",
    ]) {
      const found = steroidsIn(smiles);
      expect(found.length, smiles).toBe(1);
      expect(found[0].c18, smiles).toBeGreaterThanOrEqual(0);
      expect(found[0].c19, smiles).toBeGreaterThanOrEqual(0);
    }
    // ouabain: C-3 the carbon on the glycosidic O (C8, with the sugar's C5 on O7), C-19 its CH2OH's carbon (C35)
    const [ouabain] = steroidsIn(
      "C[C@H]1[C@@H]([C@H]([C@H]([C@@H](O1)O[C@H]2C[C@H]([C@@]3([C@@H]4[C@@H](CC[C@@]3(C2)O)[C@]5(CC[C@@H]([C@]5(C[C@H]4O)C)C6=CC(=O)OC6)O)CO)O)O)O)O",
    );
    expect([ouabain.at[2], ouabain.at[9], ouabain.at[12], ouabain.at[16], ouabain.c18, ouabain.c19]).toEqual([8, 11, 23, 22, 27, 35]);
  });

  it("two steroids joined by a chain: both, in the order of their C-10", () => {
    // two testosterones by their 17-O's through CH2CH2: the first written C0 (C-18), C1 (C-13), C9 (C-17), C42 (C-10), C43 (C-19); the
    // second, written inside it from its C-17, C14 (C-17), C27 (C-10), C28 (C-19), C33 (C-18)
    const found = steroidsIn("C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2OCCOC5CCC6C7CCC8=CC(=O)CCC8(C)C7CCC56C)CCC4=CC(=O)CC[C@]34C");
    expect(found.map((s) => [s.at[9], s.at[16], s.c18, s.c19])).toEqual([
      [27, 14, 33, 28],
      [42, 9, 0, 43],
    ]);
  });

  it("not a steroid: an N in a ring (an aza steroid), a ring of seven for D (D-homo), a bond across (3,5-cyclo), phenanthrene, C60", () => {
    for (const smiles of [
      // 4-aza: N at C-4
      "C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CC[C@@H]4NC(=O)CC[C@]34C",
      // D-homo: ring D of six
      "C[C@]12CC[C@H]3[C@H]([C@@H]1CCC[C@@H]2O)CCC4=CC(=O)CC[C@]34C",
      // 3,5-cyclo: C-3 bonded to C-5
      "C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CC[C@@]45C[C@@H]4CC[C@]35C",
      "c1ccc2c(c1)ccc1ccccc12",
      "c12c3c4c5c1c1c6c7c2c2c8c3c3c9c4c4c%10c5c5c1c1c6c6c%11c7c2c2c7c8c3c3c8c9c4c4c9c%10c5c5c1c1c6c6c%11c2c2c7c3c3c8c4c4c9c5c1c1c6c2c3c41",
    ]) {
      expect(steroidsIn(smiles), smiles).toEqual([]);
    }
  });
});
