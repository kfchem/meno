import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { factsOf } from "./facts";
import { backbone, backboneOnward, residueRuns, type Residue } from "./residues";

// The residues of a peptide (./residues): known answers worked out by hand, atoms by their place in the SMILES.

function residuesIn(smiles: string) {
  return factsOf(fromSmiles(smiles)).residues;
}

/** Each residue as [alpha, N, carbonyl carbon, side chain's roots, next, previous], in the order of the alpha carbons. */
function read(smiles: string): [number, number, number, number[], number, number][] {
  return [...residuesIn(smiles).values()].map((r: Residue) => [r.alpha, r.n, r.carbonyl, [...r.side], r.next, r.previous]);
}

/** From each side of each residue - its N, its carbonyl carbon, each root of its side chain - what carries the main chain on. */
function fromEachSide(smiles: string): Record<number, Record<number, number | null>> {
  const residues = residuesIn(smiles);
  const out: Record<number, Record<number, number | null>> = {};
  for (const r of residues.values()) {
    out[r.alpha] = {};
    for (const from of [r.n, r.carbonyl, ...r.side]) out[r.alpha][from] = backboneOnward(residues, r.alpha, from);
  }
  return out;
}

describe("the residues of a peptide", () => {
  // aspartame, Asp-Phe-OMe: C0 O1 C2(=O3) C4(C5 C6..C11 phenyl) N12 C13(=O14) C15(C16 C17(=O18) O19) N20
  const aspartame = "COC(=O)[C@H](CC1=CC=CC=C1)NC(=O)[C@H](CC(=O)O)N";

  it("reads aspartame's two: phenylalanine's carbonyl the ester's, aspartate's the amide's, joined by the amide", () => {
    expect(read(aspartame)).toEqual([
      [4, 12, 2, [5], -1, 15],
      [15, 20, 13, [16], 4, -1],
    ]);
    // (the side chain's acid is no residue's: its carbon C16 has no N)
    expect(residuesIn(aspartame).has(16)).toBe(false);
    expect(residueRuns(residuesIn(aspartame))).toEqual([[15, 4]]);
  });

  it("knows each alpha carbon of aspartame from every side: from its N, its carbonyl carbon or its side chain", () => {
    expect(fromEachSide(aspartame)).toEqual({
      4: { 12: 2, 2: 12, 5: 2 },
      15: { 20: 13, 13: 20, 16: 13 },
    });
  });

  // glutathione, gamma-Glu-Cys-Gly: C0 C1 C2(=O3) N4 C5(C6 S7) C8(=O9) N10 C11 C12(=O13) O14 ; C15(C16(=O17) O18) N19 on C0
  const glutathione = "C(CC(=O)N[C@@H](CS)C(=O)NCC(=O)O)[C@@H](C(=O)O)N";

  it("reads glutathione's glutamate as a residue bound through its side chain: no peptide bond from it, none into the cysteine", () => {
    expect(read(glutathione)).toEqual([
      [5, 4, 8, [6], 11, -1],
      [11, 10, 12, [], -1, 5],
      [15, 19, 16, [0], -1, -1],
    ]);
    expect(residueRuns(residuesIn(glutathione))).toEqual([[5, 11], [15]]);
  });

  it("knows glutathione's glutamate from its side chain, the way the chain runs on through it: on to its acid, its NH2 branching", () => {
    expect(fromEachSide(glutathione)).toEqual({
      5: { 4: 8, 8: 4, 6: 8 },
      11: { 10: 12, 12: 10 },
      15: { 19: 16, 16: 19, 0: 16 },
    });
  });

  it("reads glutathione's glutamate bound to its cysteine through its side chain, and its main chain through it, N end to C end", () => {
    const residues = residuesIn(glutathione);
    expect([...residues.values()].map((r) => [r.alpha, r.sideNext, [...r.sideToNext]])).toEqual([
      [5, -1, []],
      [11, -1, []],
      [15, 5, [0, 1, 2]],
    ]);
    // (from the glutamate's N 19 and alpha carbon 15 along its side chain 0-1-2 to the cysteine's N 4, and on to the glycine's acid C 12)
    expect(backbone(residues, [5, 11])).toEqual([19, 15, 0, 1, 2, 4, 5, 8, 10, 11, 12]);
    expect(backbone(residues, [15])).toEqual([19, 15, 16]);
    // (aspartame's along its one run: its aspartate's side chain ends in an acid, no amide, and binds nothing)
    expect(backbone(residuesIn(aspartame), [15, 4])).toEqual([20, 15, 13, 12, 4, 2]);
    expect([...residuesIn(aspartame).values()].map((r) => r.sideNext)).toEqual([-1, -1]);
  });

  it("reads no side-chain link from an ester, a ketone, a ring, or to an N that has a residue before it", () => {
    // (gamma-Glu esterified on a glycine-like OH: HOOC-CH(NH2)-CH2CH2-C(=O)-O-CH2-COOH - an ester, no amide)
    expect([...residuesIn("N[C@@H](CCC(=O)OCC(=O)O)C(=O)O").values()].map((r) => r.sideNext)).toEqual([-1]);
    // (the side chain runs through a ring before its carbonyl: N-CH(COOH)-CH2-c1ccc(cc1)C(=O)-NH-CH2-COOH)
    expect([...residuesIn("N[C@@H](Cc1ccc(cc1)C(=O)NCC(=O)O)C(=O)O").values()].map((r) => r.sideNext)).toEqual([-1, -1]);
    // (Glu-Gly, an alanine on the glutamate's gamma carbonyl: N0 C1(C2 C3 C4(=O5) N6 C7(C8) C9(=O10) O11) C12(=O13) N14 C15 C16(=O17)
    // O18 - the glutamate joined on by its own carbonyl, a peptide bond, its side chain binds nothing: one link on, the peptide bond's)
    const branched = "N[C@@H](CCC(=O)N[C@@H](C)C(=O)O)C(=O)NCC(=O)O";
    expect([...residuesIn(branched).values()].map((r) => [r.alpha, r.next, r.previous, r.sideNext])).toEqual([
      [1, 15, -1, -1],
      [7, -1, -1, -1],
      [15, -1, 1, -1],
    ]);
  });

  it("reads an amino acid alone: an NH2 or proline's ring NH, a free acid, joined to nothing", () => {
    const alone = (smiles: string) => [...residuesIn(smiles).values()].map((r) => r.alone);
    // (L-alanine, L-proline, L-tryptophan, an amino acid's anion with its NH3+, kainic acid: each alone)
    expect(alone("C[C@@H](C(=O)O)N")).toEqual([true]);
    expect(alone("C1C[C@H](NC1)C(=O)O")).toEqual([true]);
    expect(alone("C1=CC=C2C(=C1)C(=CN2)C[C@@H](C(=O)O)N")).toEqual([true]);
    expect(alone("C[C@@H](C(=O)[O-])[NH3+]")).toEqual([true]);
    expect(alone("CC(=C)[C@H]1CN[C@@H]([C@H]1CC(=O)O)C(=O)O")).toEqual([true]);
    // (not an ester, an amide, an N-acetyl or N-methyl amino acid, nor any residue of a peptide or glutathione)
    expect(alone("C[C@@H](C(=O)OC)N")).toEqual([false]);
    expect(alone("C[C@@H](C(=O)N)N")).toEqual([false]);
    expect(alone("CC(=O)N[C@@H](C)C(=O)O")).toEqual([false]);
    expect(alone("CN[C@@H](C)C(=O)O")).toEqual([false]);
    expect(alone(aspartame)).toEqual([false, false]);
    expect(alone(glutathione)).toEqual([false, false, false]);
  });

  it("reads a proline in a chain, its N in its ring, joined both ways: Ala-Pro-Gly", () => {
    // C0 C1 N2 C3(=O4) N5 C6 C7 C8 C9(ring closed to N5) C10(=O11) N12 C13 C14(=O15) O16
    const apg = "C[C@H](N)C(=O)N1CCC[C@H]1C(=O)NCC(=O)O";
    expect(read(apg)).toEqual([
      [1, 2, 3, [0], 9, -1],
      [9, 5, 10, [8], 13, 1],
      [13, 12, 14, [], -1, 9],
    ]);
    expect(fromEachSide(apg)[9]).toEqual({ 5: 10, 10: 5, 8: 10 });
    expect(residueRuns(residuesIn(apg))).toEqual([[1, 9, 13]]);
  });

  it("reads an N-methyl residue: the methyl on its N is no side chain of it, and no residue", () => {
    // Ala-(N-Me)Ala: C0 C1 N2 C3(=O4) N5(C6) C7(C8) C9(=O10) O11
    const methylated = "C[C@H](N)C(=O)N(C)[C@@H](C)C(=O)O";
    expect(read(methylated)).toEqual([
      [1, 2, 3, [0], 7, -1],
      [7, 5, 9, [8], -1, 1],
    ]);
    expect(fromEachSide(methylated)[7]).toEqual({ 5: 9, 9: 5, 8: 9 });
  });

  it("reads a cyclic peptide's residues joined all the way round, its run from its residue first in the order of the atoms", () => {
    // cyclo(Ala-Gly-Gly): C0 C1(ring) C2(=O3) N4 C5 C6(=O7) N8 C9 C10(=O11) N12(ring closed to C1)
    const cyclic = "C[C@H]1C(=O)NCC(=O)NCC(=O)N1";
    expect(read(cyclic)).toEqual([
      [1, 12, 2, [0], 5, 9],
      [5, 4, 6, [], 9, 1],
      [9, 8, 10, [], 1, 5],
    ]);
    expect(fromEachSide(cyclic)).toEqual({ 1: { 12: 2, 2: 12, 0: 2 }, 5: { 4: 6, 6: 4 }, 9: { 8: 10, 10: 8 } });
    expect(residueRuns(residuesIn(cyclic))).toEqual([[1, 5, 9]]);
  });

  it("reads no residue in a depsipeptide's hydroxy acid; the amino acid whose carbonyl makes the ester is one, joined to nothing by it", () => {
    // Val esterified on lactic acid's OH: C0 C1(C2) C3(C4(=O5) O6 C7(C8) C9(=O10) O11) N12
    expect(read("CC(C)[C@@H](C(=O)O[C@@H](C)C(=O)O)N")).toEqual([[3, 12, 4, [1], -1, -1]]);
    // cyclo(Lac-Ala), the ring closed by an ester and an amide: C0 C1(ring) O2 C3(=O4) C5(C6) N7 C8(ring closed to C1)(=O9)
    expect(read("C[C@@H]1OC(=O)[C@H](C)NC1=O")).toEqual([[5, 7, 3, [6], -1, -1]]);
  });

  it("reads no residue where there is no amino acid: a ketone's carbon, a nitro group's, an imine's, an aromatic ring's", () => {
    // 3-aminobutan-2-one: the C=O a ketone's
    expect(read("CC(N)C(=O)C")).toEqual([]);
    // methyl nitroacetate: its N bonded twice to an O
    expect(read("O=[N+]([O-])CC(=O)OC")).toEqual([]);
    // an imine's N on the carbon: N=C
    expect(read("CC(N=C)C(=O)O")).toEqual([]);
    // caffeine, Kekule: its C5 between N7 and the C6 carbonyl, but on its aromatic imidazole
    expect(read("CN1C=NC2=C1C(=O)N(C(=O)N2C)C")).toEqual([]);
  });

  it("reads a dehydro residue whose double bond goes round a ring of its own, not aromatic: a cephalosporin's C-4", () => {
    // 7-amino-3-methyl-3-cephem-4-carboxylic acid: C0 C1(ring)=C2 C3(=O4)O5 N6(ring) C7(ring) S8 C9 C10(N11) C12(=O13), the
    // beta-lactam N6-C7-C10-C12: C2 between the ring N6 and the acid's C3, its double bond to C1 in its ring; C10 between its NH2 and
    // the lactam's carbonyl C12, which is bonded to N6 as a peptide bond is
    expect(read("CC1=C(C(=O)O)N2[C@@H](SC1)[C@@H](N)C2=O")).toEqual([
      [2, 6, 3, [1], -1, 10],
      [10, 11, 12, [7], 2, -1],
    ]);
  });

  it("reads a dehydro residue, its double bond out to its side chain; a glycine, with no side chain", () => {
    // N-acetyl dehydroalanine: C0 C1(=O2) N3 C4(=C5) C6(=O7) O8
    expect(read("CC(=O)NC(=C)C(=O)O")).toEqual([[4, 3, 6, [5], -1, -1]]);
    expect(read("NCC(=O)O")).toEqual([[1, 0, 2, [], -1, -1]]);
  });

  it("takes the first N or carbonyl carbon in the order of the alpha carbon's bonds where two would do, the other a root of its side chain", () => {
    // aminomalonic acid: N0 C1(C2(=O3)O4)C5(=O6)O7
    expect(read("NC(C(=O)O)C(=O)O")).toEqual([[1, 0, 2, [5], -1, -1]]);
  });

  it("knows no residue at an atom that is no alpha carbon, nor from an atom that is none of its residue's", () => {
    const residues = residuesIn(aspartame);
    expect(backboneOnward(residues, 16, 15)).toBe(null);
    expect(backboneOnward(residues, 12, 4)).toBe(null);
    expect(backboneOnward(residues, 4, 0)).toBe(null);
  });

  it("is worked out once per graph", () => {
    const g = fromSmiles(aspartame);
    expect(factsOf(g).residues).toBe(factsOf(g).residues);
  });
});
