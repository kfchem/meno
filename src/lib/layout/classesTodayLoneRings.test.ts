import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { loneRing, seen, type Statement } from "./testdata/classStatements";

// The classes as ruled today, a lone ring (see ./classesToday.test.ts for the rulings and the rules they rest on; docs/LAYOUT-2D.md, "A
// lone six-ring standing on its axis"): a lone six-ring that is its piece's parent, with groups on two opposite ring atoms, stands on that
// axis upright, the end the core puts on top above the other - an acyl carbon's end, else the end with less hanging from it - and the
// principal group off the axis to the right (GR-3.1.2). Each statement asserted on main's drawing of the molecule; atoms by their index in
// the SMILES; the page's y runs up.

const statements: Statement[] = [
  // Menthol, C[C@@H]1CC[C@H]([C@@H](C1)O)C(C)C: 1 to 6 its ring, 0 the methyl on 1, 8 the isopropyl on 4, 7 the OH on 5
  ...loneRing("Menthol", [1, 4], 0, [8], 7),
  // Shikimic acid, C1[C@H]([C@@H]([C@@H](C=C1C(=O)O)O)O)O: 0 to 5 its ring, 6 the carboxyl's carbon on 5, 9 10 11 the OH on 3, 2, 1
  ...loneRing("Shikimic acid", [5, 2], 6, [9, 10, 11]),
  // (R)-Limonene, CC1=CC[C@@H](CC1)C(C)=C: 1 to 6 its ring, 0 the methyl on 1, 7 the isopropenyl on 4
  ...loneRing("(R)-Limonene", [1, 4], 0, [7]),
  // (R)-Carvone, CC1=CC[C@H](CC1=O)C(C)=C: 1 to 6 its ring, 0 the methyl on 1, 8 the isopropenyl on 4, 7 the ring C=O's O on 6
  ...loneRing("(R)-Carvone", [1, 4], 0, [8], 7),

  // Holding today, stated so that they stay: a lone ring with no axis lies as any ring does, its acid to the upper right, its C=O up.
  // Salicylic acid, OC(=O)c1ccccc1O: 1 the acid's carbon, 2 its =O, 3 to 8 the ring, 9 the OH on 8; cyclohexanecarboxylic acid,
  // OC(=O)C1CCCCC1: 1 the acid's carbon, 2 its =O, 3 to 8 the ring
  ...["Salicylic acid", "Cyclohexanecarboxylic acid"].map(
    (molecule): Statement => ({
      molecule,
      says: "the acid's carbon 1 at the upper right of the ring, its C=O 2 up",
      holds: (s) => s.right(1, s.mid([3, 4, 5, 6, 7, 8])) && s.above(1, s.mid([3, 4, 5, 6, 7, 8])) && s.above(2, 1),
    }),
  ),
  { molecule: "Salicylic acid", says: "the OH 9 below the acid's carbon 1", holds: (s) => s.above(1, 9) },
];

describe("lone rings as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
