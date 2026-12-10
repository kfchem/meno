import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { fattyAcid, lipid, offLevel, ROW, seen, type Seen, type Statement } from "./testdata/classStatements";

// The classes as ruled today, the chains: amino acids, peptides, fatty acids and lipids (see ./classesToday.test.ts for the rulings and
// the rules they rest on), each statement asserted on main's drawing of the benchmark's molecule, one that does not hold recorded as it
// is. Atoms by their index in the SMILES; the page's y runs up.

/**
 * Amino acids: [molecule, C-alpha, the carboxyl C, its =O, N, the side chain's first atom]. L-Alanine, C[C@@H](C(=O)O)N: 0 the methyl,
 * 1 C-alpha, 2 the carboxyl C, 3 its =O, 5 N. L-Tryptophan, ...C[C@@H](C(=O)O)N: 9 C-beta, 10 C-alpha, 11, 12, 14 N. L-Cysteine,
 * C([C@@H](C(=O)O)N)S: 0 C-beta, 1 C-alpha, 2, 3, 5 N.
 */
const aminoAcids = [
  ["L-Alanine", 1, 2, 3, 5, 0],
  ["L-Tryptophan", 10, 11, 12, 14, 9],
  ["L-Cysteine", 1, 2, 3, 5, 0],
] as const;

/** The axis of a chain's zigzag - the line through the midpoints of its bonds, fitted - in degrees anticlockwise from the page's right. */
function axisOf(s: Seen, chain: readonly number[]): number {
  const mids = chain.slice(1).map((b, i) => s.mid([chain[i], b]));
  const m = { x: mids.reduce((t, p) => t + p.x, 0) / mids.length, y: mids.reduce((t, p) => t + p.y, 0) / mids.length };
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const p of mids) [xx, yy, xy] = [xx + (p.x - m.x) ** 2, yy + (p.y - m.y) ** 2, xy + (p.x - m.x) * (p.y - m.y)];
  return (0.5 * Math.atan2(2 * xy, xx - yy) * 180) / Math.PI;
}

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
  // (and its chain HOOC-CH2-CH(NH2)-C(=O)-NH-CH(CH2Ph)-C(=O)OMe level: the aspartate's acid C 17, its CH2 16, C-alpha 15 and C=O
  //  carbon 13, then the phenylalanine's N 12, C-alpha 4 and C=O carbon 2 - the main chain carried on through the aspartate's side
  //  chain, its NH2 20 hanging below its C-alpha, the acid's C=O 18 up)
  { molecule: "Aspartame", says: "its chain 17-16-15-13-12-4-2 level, within 10 degrees", holds: (s) => offLevel(axisOf(s, [17, 16, 15, 13, 12, 4, 2])) < 10 },
  { molecule: "Aspartame", says: "NH2 20 below its C-alpha 15", holds: (s) => s.above(15, 20) },
  { molecule: "Aspartame", says: "the acid's C=O 18 up from its carbon 17", holds: (s) => s.above(18, 17) },
  // Fatty acids. Oleic acid, CCCCCCCC/C=C\CCCCCCCC(=O)O: 17 C-1, 18 its =O, 0 C-18, the C=C 8=9. Arachidonic acid,
  // CCCCC/C=C\C/C=C\C/C=C\C/C=C\CCCC(=O)O: 19 C-1, 20 its =O, 0 C-20, the C=C's 5=6, 8=9, 11=12, 14=15.
  ...fattyAcid("Oleic acid", 17, 18, 0, [[8, 9]]),
  ...fattyAcid("Arachidonic acid", 19, 20, 0, [
    [5, 6],
    [8, 9],
    [11, 12],
    [14, 15],
  ]).map((x, k) => (k === 1 ? { ...x, notYet: ROW } : x)),
  // Lipids. Triolein: its oleoyls from 17 (=O 18) to 0, from 23 (=O 24) to 41, from 44 (=O 45) to 62. POPC: its palmitoyl from 15
  // (=O 16) to 0, its oleoyl from 33 (=O 34) to 51.
  ...lipid("Triolein", [
    [17, 18, 0],
    [23, 24, 41],
    [44, 45, 62],
  ]).map((x) => ({ ...x, notYet: ROW })),
  ...lipid("POPC", [
    [15, 16, 0],
    [33, 34, 51],
  ]),
];

describe("amino acids, peptides, fatty acids and lipids as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(6000));
});
