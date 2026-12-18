import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { chair, chairTurnedOver, faces, hydrogenFaces, nucleoside, seen, type Statement, steroid, sugarOnSteroid } from "./testdata/classStatements";

// The classes as ruled today, each statement asserted on main's drawing of the molecule - of the benchmark, of the held-out list, or
// one written in testdata/classStatements.ts (docs/LAYOUT-2D.md: "Sugars and
// nucleosides", "the way steroids are always drawn"; and, for the sugars on a macrocycle, the lactones, the cages and the chains in the
// files classesToday*.test.ts beside it, "Rings hung on a macrocycle", "A macrolide has its lactone", "acids, and fatty acids, with the COOH on the right", "peptides from
// N-terminus", "A chain folded back on itself"). The rules they rest on: a flat ring shows its configuration by wedges (ST-1.10), one in
// perspective is seen from above and drawn with plain bonds (ST-3.1, ST-3.3), chains lie level and in zigzag (GR-3.2.1, GR-3.2.2,
// GR-4.1.1), a class's own orientation is preferred (GR-3.4.2, GR-3.6), a large ring is drawn as its own shape (GR-3.3.2). A statement
// that does not hold on main is recorded as it is, with what will change it. Atoms by their index in the SMILES; the page's y runs up.

const statements: Statement[] = [
  // Sugars drawn as chairs: a free pyranose chain whose chairs are known. D-Glucose, C([C@@H]1[C@H]([C@@H]([C@H](C(O1)O)O)O)O)O: 0 C-6,
  // 1 C-5, 2 C-4, 3 C-3, 4 C-2, 5 C-1, 6 the ring O
  chair("D-Glucose", [5, 4, 3, 2, 1, 6]),
  // Lactose: the galactose as D-glucose to 6, then 7 the link's O, 8 C-4', 9 C-5', 10 the ring O', 11 C-1', 12 C-2', 13 C-3'
  // (the galactose, further out of the beta(1->4) link, turned over: the link 150 degrees at its O)
  chairTurnedOver("Lactose", [5, 4, 3, 2, 1, 6]),
  chair("Lactose", [11, 12, 13, 8, 9, 10]),
  { molecule: "Lactose", says: "the glycosidic link runs left to right from C-1 5", holds: (s) => s.right(7, 5) && s.right(8, 7) },
  // Cellobiose: the same places as lactose's
  chairTurnedOver("Cellobiose", [5, 4, 3, 2, 1, 6]),
  chair("Cellobiose", [11, 12, 13, 8, 9, 10]),
  { molecule: "Cellobiose", says: "the glycosidic link runs left to right from C-1 5", holds: (s) => s.right(7, 5) && s.right(8, 7) },

  // Furanoses and nucleosides. Adenosine, C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N: 6 N-9, 9 C-1', 10 C-2', 11 C-3',
  // 12 C-4', 13 the ring O, 14 C-5'
  ...nucleoside("Adenosine", [9, 10, 11, 12, 13], 13, 9, 6, 12, 14),
  // Adenosine triphosphate: as adenosine to 14, then 16, 20 and 24 its three P
  ...nucleoside("Adenosine triphosphate", [9, 10, 11, 12, 13], 13, 9, 6, 12, 14),
  {
    molecule: "Adenosine triphosphate",
    says: "its three P 16, 20 and 24 on one level line to the left",
    holds: (s) => Math.abs(s.d.y[20] - s.d.y[16]) < 0.1 * s.L && Math.abs(s.d.y[24] - s.d.y[16]) < 0.1 * s.L && s.right(16, 20) && s.right(20, 24) && s.right(12, 16),
  },
  // Deoxycytidine, C1[C@@H]([C@H](O[C@H]1N2C=CC(=NC2=O)N)CO)O: 0 C-2', 1 C-3', 2 C-4', 3 the ring O, 4 C-1', 5 N-1, 13 C-5'
  ...nucleoside("Deoxycytidine", [0, 1, 2, 3, 4], 3, 4, 5, 2, 13),
  // Guanosine, C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N=C(NC2=O)N: 4 N-9, 5 C-1', 6 C-2', 7 C-3', 8 C-4', 9 the ring O, 10 C-5'
  ...nucleoside("Guanosine", [5, 6, 7, 8, 9], 9, 5, 4, 8, 10),
  // Uridine, C1=CN(C(=O)NC1=O)[C@H]2[C@@H]([C@@H]([C@H](O2)CO)O)O: 2 N-1, 8 C-1', 9 C-2', 10 C-3', 11 C-4', 12 the ring O, 13 C-5'
  ...nucleoside("Uridine", [8, 9, 10, 11, 12], 12, 8, 2, 11, 13),
  // Thymidine, CC1=CN(C(=O)NC1=O)[C@H]2C[C@@H]([C@H](O2)CO)O: 3 N-1, 9 C-1', 10 C-2', 11 C-3', 12 C-4', 13 the ring O, 14 C-5'
  ...nucleoside("Thymidine", [9, 10, 11, 12, 13], 13, 9, 3, 12, 14),
  // Cyclic AMP, C1[C@@H]2[C@H]([C@H]([C@@H](O2)N3C=NC4=C(N=CN=C43)N)O)OP(=O)(O1)O: 0 C-5', 1 C-4', 2 C-3', 3 C-2', 4 C-1', 5 the ring O,
  // 6 N-9 - its furanose fused to the ring of its phosphate, a nucleoside's still
  ...nucleoside("Cyclic AMP", [1, 2, 3, 4, 5], 5, 4, 6, 1, 0),
  // NAD+: the nicotinamide riboside - 4 its N+, 6 C-1', 7 C-2', 8 C-3', 9 C-4', 10 the ring O, 11 C-5'; the adenosine - 21 C-5'',
  // 22 C-4'', 23 C-3'', 24 C-2'', 25 C-1'', 26 the ring O, 27 N-9
  // 13 and 17 its two P, 16 the O between them
  ...nucleoside("NAD+", [6, 7, 8, 9, 10], 10, 6, 4, 9, 11, "its nicotinamide riboside"),
  ...nucleoside("NAD+", [22, 23, 24, 25, 26], 26, 25, 27, 22, 21, "its adenosine"),
  {
    molecule: "NAD+",
    says: "its two nucleosides stacked, one furanose straight above the other",
    holds: (s) => Math.abs(s.mid([6, 7, 8, 9, 10]).x - s.mid([22, 23, 24, 25, 26]).x) < 0.5 * s.L && Math.abs(s.mid([6, 7, 8, 9, 10]).y - s.mid([22, 23, 24, 25, 26]).y) > 2 * s.L,
  },
  {
    molecule: "NAD+",
    says: "its diphosphate upright on the left: P 13, the O 16 and P 17 on one vertical line, left of both C-4' 9 and 22",
    holds: (s) => Math.abs(s.d.x[13] - s.d.x[17]) < 0.1 * s.L && Math.abs(s.d.x[16] - s.d.x[13]) < 0.1 * s.L && [13, 17].every((p) => s.right(9, p) && s.right(22, p)),
  },

  // Steroids. Cholesterol, C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C: 8 C-17, 9 C-16, 10 C-15,
  // 11 C-14, 12 C-13, 13 C-12, 14 C-11, 15 C-9, 16 C-8, 17 C-7, 18 C-6, 19 C-5, 20 C-10, 21 C-1, 22 C-2, 23 C-3, 24 C-4, 26 C-19, 27 C-18
  ...steroid("Cholesterol", [21, 22, 23, 24, 19, 20], [19, 18, 17, 16, 15, 20], [16, 15, 14, 13, 12, 11], [12, 11, 10, 9, 8], 23, 8, [
    [12, 27],
    [20, 26],
  ]),
  // Testosterone, C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=CC(=O)CC[C@]34C: 0 C-18, 1 C-13, 2 C-12, 3 C-11, 4 C-9, 5 C-8, 6 C-14,
  // 7 C-15, 8 C-16, 9 C-17, 11 C-7, 12 C-6, 13 C-5, 14 C-4, 15 C-3, 17 C-2, 18 C-1, 19 C-10, 20 C-19
  ...steroid("Testosterone", [18, 17, 15, 14, 13, 19], [13, 12, 11, 5, 4, 19], [5, 4, 3, 2, 1, 6], [1, 6, 7, 8, 9], 15, 9, [
    [1, 0],
    [19, 20],
  ]),
  // Estradiol, C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=C3C=CC(=C4)O: as testosterone to 12, then 13 C-5, 14 C-10, 15 C-1, 16 C-2,
  // 17 C-3, 18 C-4; no C-19
  ...steroid("Estradiol", [15, 16, 17, 18, 13, 14], [13, 12, 11, 5, 4, 14], [5, 4, 3, 2, 1, 6], [1, 6, 7, 8, 9], 17, 9, [[1, 0]]),
  // Cortisol, C[C@]12CCC(=O)C=C1CC[C@@H]3[C@@H]2[C@H](C[C@]4([C@H]3CC[C@@]4(C(=O)CO)O)C)O: 0 C-19, 1 C-10, 2 C-1, 3 C-2, 4 C-3, 6 C-4,
  // 7 C-5, 8 C-6, 9 C-7, 10 C-8, 11 C-9, 12 C-11, 13 C-12, 14 C-13, 15 C-14, 16 C-15, 17 C-16, 18 C-17, 24 C-18 (its C-18 straight up,
  // the 17-OH beside it turned to give its H room)
  ...steroid("Cortisol", [2, 3, 4, 6, 7, 1], [7, 8, 9, 10, 11, 1], [10, 11, 12, 13, 14, 15], [14, 15, 16, 17, 18], 4, 18, [
    [14, 24],
    [1, 0],
  ]),
  // Progesterone (testdata/classStatements.ts): 0 C-21, 1 C-20, 3 C-17, 4 C-16, 5 C-15, 6 C-14, 7 C-13, 8 C-12, 9 C-11, 10 C-9, 11 C-8,
  // 12 C-7, 13 C-6, 14 C-5, 15 C-4, 16 C-3, 18 C-2, 19 C-1, 20 C-10, 21 C-19, 22 C-18
  ...steroid("Progesterone", [19, 18, 16, 15, 14, 20], [14, 13, 12, 11, 10, 20], [11, 10, 9, 8, 7, 6], [7, 6, 5, 4, 3], 16, 3, [
    [7, 22],
    [20, 21],
  ]),
  // Digitoxigenin (testdata/classStatements.ts): 0 C-19, 1 C-10, 2 C-1, 3 C-2, 4 C-3, 5 C-4, 6 C-5, 7 C-6, 8 C-7, 9 C-8, 10 C-9, 11 C-11,
  // 12 C-12, 13 C-13, 14 C-14, 15 C-15, 16 C-16, 17 C-17, 18 to 23 the butenolide, 24 the 14-OH's O, 25 C-18, 26 the 3-OH's O
  ...steroid("Digitoxigenin", [2, 3, 4, 5, 6, 1], [6, 7, 8, 9, 10, 1], [9, 10, 11, 12, 13, 14], [13, 14, 15, 16, 17], 4, 17, [
    [13, 25],
    [1, 0],
  ]),
  // Diosgenin (testdata/classStatements.ts): 4 C-22, 5 C-20, 6 C-17, 7 C-16, 8 the ring E O, 9 C-15, 10 C-14, 11 C-13, 12 C-12, 13 C-11,
  // 14 C-9, 15 C-8, 16 C-7, 17 C-6, 18 C-5, 19 C-10, 20 C-1, 21 C-2, 22 C-3, 23 C-4, 25 C-19, 26 C-18
  ...steroid("Diosgenin", [20, 21, 22, 23, 18, 19], [18, 17, 16, 15, 14, 19], [15, 14, 13, 12, 11, 10], [11, 10, 9, 7, 6], 22, 6, [
    [11, 26],
    [19, 25],
  ]),
  // Ecdysterone (held out), C[C@]12CC[C@H]3C(=CC(=O)[C@H]4[C@@]3(C[C@@H]([C@@H](C4)O)O)C)[C@@]1(CC[C@@H]2[C@](C)([C@@H](CCC(C)(C)O)O)O)O:
  // 0 C-18, 1 C-13, 2 C-12, 3 C-11, 4 C-9, 5 C-8, 6 C-7, 7 C-6, 9 C-5, 10 C-10, 11 C-1, 12 C-2, 13 C-3, 14 C-4, 17 C-19, 18 C-14,
  // 19 C-15, 20 C-16, 21 C-17
  ...steroid("Ecdysterone", [11, 12, 13, 14, 9, 10], [9, 7, 6, 5, 4, 10], [5, 4, 3, 2, 1, 18], [1, 18, 19, 20, 21], 13, 21, [
    [1, 0],
    [10, 17],
  ]),
  // Cholic acid (held out), C[C@H](CCC(=O)O)[C@H]1CC[C@@H]2[C@@]1([C@H](C[C@H]3[C@H]2[C@@H](C[C@H]4[C@@]3(CC[C@H](C4)O)C)O)O)C: 1 C-20,
  // 7 C-17, 8 C-16, 9 C-15, 10 C-14, 11 C-13, 12 C-12, 13 C-11, 14 C-9, 15 C-8, 16 C-7, 17 C-6, 18 C-5, 19 C-10, 20 C-1, 21 C-2,
  // 22 C-3, 23 C-4, 24 the 3-OH's O, 25 C-19, 26 the 7-OH's O, 27 the 12-OH's O, 28 C-18. Its H's and groups as the steroid rules
  // read a 3alpha,7alpha,12alpha-trihydroxy-5beta-cholane (3S-1.4, 3S-1.5): beta (above, in front) on a solid wedge, alpha (below,
  // behind) on a hashed one - 5beta-H, 8beta-H, 9alpha-H, 14alpha-H, 17alpha-H with the side chain beta, the three OH alpha
  ...steroid("Cholic acid", [20, 21, 22, 23, 18, 19], [18, 17, 16, 15, 14, 19], [15, 14, 13, 12, 11, 10], [11, 10, 9, 8, 7], 22, 7, [
    [11, 28],
    [19, 25],
  ]),
  hydrogenFaces("Cholic acid", [
    [18, "front"],
    [15, "front"],
    [14, "back"],
    [10, "back"],
    [7, "back"],
  ]),
  faces("Cholic acid", [
    [22, 24, "back"],
    [16, 26, "back"],
    [12, 27, "back"],
    [7, 1, "front"],
  ]),
  // Withaferin A (held out): 10 C-17, 11 C-16, 12 C-15, 13 C-14, 14 C-13, 15 C-12, 16 C-11, 17 C-9, 18 C-8, 19 C-7, 20 C-6, 21 C-5,
  // 22 C-10, 23 C-1, 25 C-2, 26 C-3, 27 C-4, 29 C-19, 31 C-18 (its row of rings no longer falling to the right)
  ...steroid("Withaferin A", [23, 25, 26, 27, 21, 22], [21, 20, 19, 18, 17, 22], [18, 17, 16, 15, 14, 13], [14, 13, 12, 11, 10], 26, 10, [
    [14, 31],
    [22, 29],
  ]),
  // Ouabain (held out): 1 to 6 the rhamnose, 5 its C-1, 7 the glycosidic O; 8 C-3, 9 C-2, 10 C-1, 11 C-10, 12 C-9, 13 C-8, 14 C-7,
  // 15 C-6, 16 C-5, 17 C-4, 19 C-14, 20 C-15, 21 C-16, 22 C-17, 23 C-13, 24 C-12, 25 C-11, 27 C-18, 35 C-19 (its CH2OH) - no longer
  // drawn end for end: the skeleton sets the frame, and the 1-OH, the 11-OH and the CH2OH's O are moved round C-19 straight up
  ...steroid("Ouabain", [10, 9, 8, 17, 16, 11], [16, 15, 14, 13, 12, 11], [13, 12, 25, 24, 23, 19], [23, 19, 20, 21, 22], 8, 22, [
    [23, 27],
    [11, 35],
  ]),
  sugarOnSteroid("Ouabain", 8, [1, 2, 3, 4, 5, 6], 5),
  // Digoxin (held out): 16 to 21 the digitoxose on C-3, 19 its C-1, 23 the glycosidic O; 24 C-3, 25 C-2, 26 C-1, 27 C-10, 28 C-5,
  // 29 C-4, 30 C-6, 31 C-7, 32 C-8, 33 C-9, 34 C-11, 35 C-12, 36 C-13, 37 C-14, 38 C-15, 39 C-16, 40 C-17, 48 C-18, 50 C-19
  ...steroid("Digoxin", [26, 25, 24, 29, 28, 27], [28, 30, 31, 32, 33, 27], [32, 33, 34, 35, 36, 37], [36, 37, 38, 39, 40], 24, 40, [
    [36, 48],
    [27, 50],
  ]),
  sugarOnSteroid("Digoxin", 24, [16, 17, 18, 19, 20, 21], 19),
];

describe("sugars, nucleosides and steroids as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
