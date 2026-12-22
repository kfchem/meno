import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { chainsOnTheirLines, fattyAcid, lipid, offLevel, peptide, seen, type Statement } from "./testdata/classStatements";

// The classes as ruled today, the chains: amino acids, peptides, fatty acids and lipids (see ./classesToday.test.ts for the rulings and
// the rules they rest on), each statement asserted on main's drawing of the benchmark's molecule, one that does not hold recorded as it
// is. Atoms by their index in the SMILES; the page's y runs up.

/**
 * Amino acids: [molecule, C-alpha, the carboxyl C, its =O, N, the side chain's first atom]. L-Alanine, C[C@@H](C(=O)O)N: 0 the methyl,
 * 1 C-alpha, 2 the carboxyl C, 3 its =O, 5 N. L-Tryptophan, ...C[C@@H](C(=O)O)N: 9 C-beta, 10 C-alpha, 11, 12, 14 N. L-Cysteine,
 * C([C@@H](C(=O)O)N)S: 0 C-beta, 1 C-alpha, 2, 3, 5 N. L-Proline, C1C[C@H](NC1)C(=O)O: 2 C-alpha, 5, 6, 3 its ring N, 1 C-beta.
 * L-Valine, CC(C)[C@@H](C(=O)O)N: 1 C-beta, 3 C-alpha, 4, 5, 7 N. L-Threonine, C[C@H]([C@@H](C(=O)O)N)O: 1 C-beta, 2 C-alpha, 3, 4,
 * 6 N. L-Phenylalanine, C1=CC=C(C=C1)C[C@@H](C(=O)O)N: 6 C-beta, 7 C-alpha, 8, 9, 11 N. L-Histidine, C1=C(NC=N1)C[C@@H](C(=O)O)N: 5
 * C-beta, 6 C-alpha, 7, 8, 10 N. L-Glutamic acid, C(CC(=O)O)[C@@H](C(=O)O)N: 0 C-beta, 5 C-alpha, 6, 7, 9 N. L-Lysine,
 * C(CCN)C[C@@H](C(=O)O)N: 4 C-beta, 5 C-alpha, 6, 7, 9 N.
 */
const aminoAcids = [
  ["L-Alanine", 1, 2, 3, 5, 0],
  ["L-Tryptophan", 10, 11, 12, 14, 9],
  ["L-Cysteine", 1, 2, 3, 5, 0],
  ["L-Proline", 2, 5, 6, 3, 1],
  ["L-Valine", 3, 4, 5, 7, 1],
  ["L-Threonine", 2, 3, 4, 6, 1],
  ["L-Phenylalanine", 7, 8, 9, 11, 6],
  ["L-Histidine", 6, 7, 8, 10, 5],
  ["L-Glutamic acid", 5, 6, 7, 9, 0],
  ["L-Lysine", 5, 6, 7, 9, 4],
] as const;

/** Phenylalanine's backbone and the bond into it, as [C-beta's ring atom, C-beta, C-alpha, carboxyl C, its =O, N]: tryptophan's lie on its angles. */
const PHE = [3, 6, 7, 8, 9, 11];
const TRP = [6, 9, 10, 11, 12, 14];
const pairs = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [2, 5],
];

const statements: Statement[] = [
  ...aminoAcids.flatMap(([molecule, ca, c, o, n, side]): Statement[] => [
    { molecule, says: "the carboxyl at the right with its C=O up", holds: (s) => s.right(c, ca) && s.above(o, c) },
    { molecule, says: "NH2 below", holds: (s) => s.above(ca, n) },
    { molecule, says: "the side chain to the left", holds: (s) => s.right(ca, side) },
  ]),
  // Peptides. Glutathione, C(CC(=O)N[C@@H](CS)C(=O)NCC(=O)O)[C@@H](C(=O)O)N: 19 the N end (glutamate's N), 12 the C end (glycine's
  // carboxyl C). Aspartame, COC(=O)[C@H](CC1=CC=CC=C1)NC(=O)[C@H](CC(=O)O)N: 20 the N end (aspartate's N), 2 the C end (the ester's C).
  { molecule: "Glutathione", says: "N end 19 left, C end 12 right", holds: (s) => s.right(12, 19) },
  { molecule: "Aspartame", says: "N end 20 left, C end 2 right", holds: (s) => s.right(2, 20) },
  // (its aspartate's acid, hanging from its side chain, with its C=O 18 up from its carbon 17)
  { molecule: "Aspartame", says: "the acid's C=O 18 up from its carbon 17", holds: (s) => s.above(18, 17) },
  // (glutathione's glutamate's acid, off its level chain, with its C=O 17 up from its carbon 16)
  { molecule: "Glutathione", says: "the glutamate's acid's C=O 17 up from its carbon 16", holds: (s) => s.above(17, 16) },
  // (each main chain from its N end's N to its C end's carbonyl carbon through every alpha carbon, each side chain a branch however
  //  long. Glutathione: the glutamate's N 19 and C-alpha 15, its side chain 0-1-2 to the cysteine's N 4, C-alpha 5 and C=O carbon 8,
  //  the glycine's N 10, C-alpha 11 and carboxyl C 12. Aspartame: the aspartate's N 20, C-alpha 15 and C=O carbon 13, the
  //  phenylalanine's N 12, C-alpha 4 and the ester's C 2. Ala-Phe-Gly, C[C@H](N)C(=O)N[C@@H](Cc1ccccc1)C(=O)NCC(=O)O: N 2, 1, 3, N 5,
  //  6, 14, N 16, 17, 18. Leu-enkephalin, N[C@@H](Cc1ccc(O)cc1)C(=O)NCC(=O)NCC(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CC(C)C)C(=O)O: N 0,
  //  1, 10, N 12, 13, 14, N 16, 17, 18, N 20, 21, 29, N 31, 32, 37)
  ...peptide("Glutathione", [19, 15, 0, 1, 2, 4, 5, 8, 10, 11, 12]),
  ...peptide("Aspartame", [20, 15, 13, 12, 4, 2]),
  ...peptide("Ala-Phe-Gly", [2, 1, 3, 5, 6, 14, 16, 17, 18]),
  ...peptide("Leu-enkephalin", [0, 1, 10, 12, 13, 14, 16, 17, 18, 20, 21, 29, 31, 32, 37]),
  // (and one through its prolines: angiotensin II, Asp-Arg-Val-Tyr-Ile-His-Pro-Phe, its proline's N 56; bradykinin,
  //  Arg-Pro-Pro-Gly-Phe-Ser-Pro-Phe-Arg, its prolines' N's 11, 18 and 46)
  ...peptide("Angiotensin II", [0, 1, 6, 8, 9, 17, 19, 20, 24, 26, 27, 36, 38, 39, 44, 46, 47, 54, 56, 60, 61, 63, 64, 72], [56]),
  ...peptide("Bradykinin", [0, 1, 9, 11, 15, 16, 18, 22, 23, 25, 26, 27, 29, 30, 38, 40, 41, 44, 46, 50, 51, 53, 54, 62, 64, 65, 73], [11, 18, 46]),
  // (tryptophan drawn as phenylalanine is, its indole turned to fit: its C=O straight up, and its backbone, its NH2 and the bond into
  //  its CH2 on phenylalanine's angles, each within a degree)
  { molecule: "L-Tryptophan", says: "its C=O 11-12 straight up, within a degree", holds: (s) => Math.abs(s.direction(11, 12) - 90) < 1 },
  {
    molecule: "L-Tryptophan",
    says: "its backbone 6-9-10-11, C=O 11-12 and NH2 10-14 on L-phenylalanine's angles, within a degree",
    holds: (s) => pairs.every(([i, j]) => Math.abs(s.direction(TRP[i], TRP[j]) - seen("L-Phenylalanine").direction(PHE[i], PHE[j])) < 1),
  },
  // Fatty acids. Stearic acid, CCCCCCCCCCCCCCCCCC(=O)O: 17 C-1, 18 its =O, 0 C-18. Oleic acid, CCCCCCCC/C=C\CCCCCCCC(=O)O: 17 C-1,
  // 18 its =O, 0 C-18, the C=C 8=9. Arachidonic acid, CCCCC/C=C\C/C=C\C/C=C\C/C=C\CCCC(=O)O: 19 C-1, 20 its =O, 0 C-20, the C=C's
  // 5=6, 8=9, 11=12, 14=15 - four in a row, so folded.
  ...fattyAcid("Stearic acid", 17, 18, 0, []),
  ...fattyAcid("Oleic acid", 17, 18, 0, [[8, 9]]),
  ...fattyAcid("Arachidonic acid", 19, 20, 0, [
    [5, 6],
    [8, 9],
    [11, 12],
    [14, 15],
  ]),
  // Lipids. Triolein: its oleoyls from 17 (=O 18) to 0, the C=C 8=9; from 23 (=O 24) to 41, 32=33; from 44 (=O 45) to 62, 53=54 -
  // the first two to the left, the third to the right. POPC: its palmitoyl from 15 (=O 16) to 0, its oleoyl from 33 (=O 34) to 51,
  // the C=C 42=43.
  ...lipid("Triolein", [[17, 18, 0, [[8, 9]]], [23, 24, 41, [[32, 33]]]], [[44, 45, 62, [[53, 54]]]]),
  ...lipid("POPC", [[15, 16, 0], [33, 34, 51, [[42, 43]]]]),
  chainsOnTheirLines("POPC", [[15, 16, 0], [33, 34, 51, [[42, 43]]]]),
  // A fatty acyl on a ring's ester, laid level too. Bryostatin 1, CCC/C=C/C=C/C(=O)O[C@H]1...: its octadienoyl from 7 (=O 8) to 0, its
  // C=C's 3=4 and 5=6 trans - no step - on the ring's carbon 10 through its O 9; it hangs below its pyran, the ring along the bottom of
  // the big ring, as bryostatin 1 is usually drawn, so its C=O is down: with its ester O above the carbonyl carbon, a level chain
  // leaves no room for it up
  {
    molecule: "Bryostatin 1",
    says: "its octadienoyl from 7 to 0 level, within 15 degrees, its C=O down, below its ester O",
    holds: (s) => offLevel(s.direction(7, 0)) < 15 && s.above(7, 8) && s.above(9, 7),
  },
  chainsOnTheirLines("Bryostatin 1", [[7, 8, 0]]),
];

describe("amino acids, peptides, fatty acids and lipids as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(6000));
});
