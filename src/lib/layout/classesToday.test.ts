import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { faces, nucleoside, pyranose, ROW, seen, type Statement, steroid } from "./testdata/classStatements";

// The classes as ruled today, each statement asserted on main's drawing of the benchmark's molecule (docs/LAYOUT-2D.md: "Sugars and
// nucleosides", "the way steroids are always drawn"; and, for the sugars on a macrocycle, the lactones, the cages and the chains in the
// files classesToday*.test.ts beside it, "Rings hung on a macrocycle", "A macrolide has its lactone", "acids, and fatty acids, with the COOH on the right", "peptides from
// N-terminus", "A chain folded back on itself"). The rules they rest on: a flat ring shows its configuration by wedges (ST-1.10), one in
// perspective is seen from above and drawn with plain bonds (ST-3.1, ST-3.3), chains lie level and in zigzag (GR-3.2.1, GR-3.2.2,
// GR-4.1.1), a class's own orientation is preferred (GR-3.4.2, GR-3.6), a large ring is drawn as its own shape (GR-3.3.2). A statement
// that does not hold on main is recorded as it is, with what will change it. Atoms by their index in the SMILES; the page's y runs up.

const statements: Statement[] = [
  // Flat sugars. D-Glucose, C([C@@H]1[C@H]([C@@H]([C@H](C(O1)O)O)O)O)O: 0 C-6, 1 C-5, 2 C-4, 3 C-3, 4 C-2, 5 C-1, 6 the ring O, 7 O-1,
  // 8 O-2, 9 O-3, 10 O-4, 11 O-6
  ...pyranose("D-Glucose", [1, 2, 3, 4, 5, 6], 6, 5, 1, 0),
  // (D-glucose seen from above: O-2 and O-4 below, O-3 and C-6 above)
  faces("D-Glucose", [
    [4, 8, "back"],
    [3, 9, "front"],
    [2, 10, "back"],
    [1, 0, "front"],
  ]),
  // Lactose: the galactose as D-glucose to 6, then 7 the link's O, 8 C-4', 9 C-5', 10 the ring O', 11 C-1', 12 C-2', 13 C-3', 14 O-3',
  // 15 O-2', 16 O-1', 17 C-6', 18 O-6', 19 O-2, 20 O-3, 21 O-4, 22 O-6
  ...pyranose("Lactose", [1, 2, 3, 4, 5, 6], 6, 5, 1, 0).map((x, k) => (k === 0 || k === 2 ? { ...x, notYet: ROW } : x)),
  // (beta-D-galactose: O-2 below, O-3, O-4, C-6 and the beta link above)
  faces("Lactose", [
    [4, 19, "back"],
    [3, 20, "front"],
    [2, 21, "front"],
    [1, 0, "front"],
    [5, 7, "front"],
  ]),
  { molecule: "Lactose", says: "the glycosidic link runs left to right from C-1 5", holds: (s) => s.right(7, 5) && s.right(8, 7) },
  // Cellobiose: the same places as lactose's
  ...pyranose("Cellobiose", [1, 2, 3, 4, 5, 6], 6, 5, 1, 0).map((x, k) => (k === 0 || k === 2 ? { ...x, notYet: ROW } : x)),
  // (beta-D-glucose: O-2 and O-4 below, O-3, C-6 and the beta link above)
  faces("Cellobiose", [
    [4, 19, "back"],
    [3, 20, "front"],
    [2, 21, "back"],
    [1, 0, "front"],
    [5, 7, "front"],
  ]),
  { molecule: "Cellobiose", says: "the glycosidic link runs left to right from C-1 5", holds: (s) => s.right(7, 5) && s.right(8, 7) },

  // Furanoses and nucleosides. Adenosine, C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N: 6 N-9, 9 C-1', 10 C-2', 11 C-3',
  // 12 C-4', 13 the ring O, 14 C-5'
  ...nucleoside("Adenosine", [9, 10, 11, 12, 13], 13, 9, 6, 12, 14).map((x, k) => (k === 0 ? { ...x, notYet: ROW } : x)),
  // Adenosine triphosphate: as adenosine to 14, then 16, 20 and 24 its three P
  ...nucleoside("Adenosine triphosphate", [9, 10, 11, 12, 13], 13, 9, 6, 12, 14).map((x, k) => (k !== 1 ? { ...x, notYet: ROW } : x)),
  {
    molecule: "Adenosine triphosphate",
    says: "its three P 16, 20 and 24 on one level line to the left",
    holds: (s) => Math.abs(s.d.y[20] - s.d.y[16]) < 0.1 * s.L && Math.abs(s.d.y[24] - s.d.y[16]) < 0.1 * s.L && s.right(16, 20) && s.right(20, 24) && s.right(12, 16),
  },
  // Deoxycytidine, C1[C@@H]([C@H](O[C@H]1N2C=CC(=NC2=O)N)CO)O: 0 C-2', 1 C-3', 2 C-4', 3 the ring O, 4 C-1', 5 N-1, 13 C-5'
  ...nucleoside("Deoxycytidine", [0, 1, 2, 3, 4], 3, 4, 5, 2, 13).map((x, k) => (k !== 1 ? { ...x, notYet: ROW } : x)),
  // NAD+: the nicotinamide riboside - 4 its N+, 6 C-1', 7 C-2', 8 C-3', 9 C-4', 10 the ring O, 11 C-5'; the adenosine - 21 C-5'',
  // 22 C-4'', 23 C-3'', 24 C-2'', 25 C-1'', 26 the ring O, 27 N-9
  ...nucleoside("NAD+", [6, 7, 8, 9, 10], 10, 6, 4, 9, 11, "its nicotinamide riboside").map((x, k) => (k === 0 ? { ...x, notYet: ROW } : x)),
  ...nucleoside("NAD+", [22, 23, 24, 25, 26], 26, 25, 27, 22, 21, "its adenosine").map((x, k) => (k !== 1 ? { ...x, notYet: ROW } : x)),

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
  // 7 C-5, 8 C-6, 9 C-7, 10 C-8, 11 C-9, 12 C-11, 13 C-12, 14 C-13, 15 C-14, 16 C-15, 17 C-16, 18 C-17, 24 C-18
  // (its C-18 drawn 14 degrees off straight up, beside the 11-OH)
  ...steroid("Cortisol", [2, 3, 4, 6, 7, 1], [7, 8, 9, 10, 11, 1], [10, 11, 12, 13, 14, 15], [14, 15, 16, 17, 18], 4, 18, [
    [14, 24],
    [1, 0],
  ]).map((x, k) => (k === 4 ? { ...x, notYet: ROW } : x)),
];

describe("sugars, nucleosides and steroids as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
