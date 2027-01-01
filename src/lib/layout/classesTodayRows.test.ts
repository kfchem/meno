import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { rowRises, seen, systemRings, type Statement } from "./testdata/classStatements";

// The classes as ruled today, rows of fused rings and two ring systems on one bond (see ./classesToday.test.ts for the rulings and the
// rules they rest on; docs/LAYOUT-2D.md, "A row of fused rings rising to the right"): a fused ring system lies more or less level, its
// extra rings toward the right and the top (GR-3.4.2), and the principal of two ring systems (GR-3.4.1) at the lower left of the
// other (GR-3.4.3). Each statement asserted on main's drawing of the molecule; atoms by their index in the SMILES; the page's y runs up.

const statements: Statement[] = [
  // Abietic acid, CC(C)C1=CC2=CC[C@@H]3[C@@]([C@H]2CC1)(CCC[C@@]3(C)C(=O)O)C: 3 to 12 its rings C and B, 8 9 13 14 15 16 ring A - the
  // acid ring, 18 the acid's carbon on C-4 (16)
  rowRises("Abietic acid", 3),
  {
    molecule: "Abietic acid",
    says: "the acid ring is lower left: to the left of the other rings, above neither",
    holds: (s) => {
      const acid = s.rings.find((r) => r.length === 6 && r.includes(16))!;
      return systemRings(s, 16)
        .filter((r) => r !== acid)
        .every((r) => s.right(s.mid(r), s.mid(acid)) && !s.above(s.mid(acid), s.mid(r)));
    },
  },
  // Forskolin, CC(=O)O[C@H]1...: 4 a ring atom of its three rings
  rowRises("Forskolin", 4),
  // Phorbol, C[C@@H]1[C@H](...: 1 a ring atom of its four rings
  rowRises("Phorbol", 1),
  // Nicotine, CN1CCC[C@H]1C2=CN=CC=C2: 1 to 5 the pyrrolidine, 6 to 11 the pyridine
  {
    molecule: "Nicotine",
    says: "the aromatic ring is lower left of the saturated one",
    holds: (s) => s.right(s.mid([1, 2, 3, 4, 5]), s.mid([6, 7, 8, 9, 10, 11])) && s.above(s.mid([1, 2, 3, 4, 5]), s.mid([6, 7, 8, 9, 10, 11])),
  },

  // Holding today, stated so that they stay. Cholesterol, C[C@H](CCCC(C)C)[C@H]1...: 8 C-17; testosterone, C[C@]12...: 1 C-13
  rowRises("Cholesterol", 8),
  rowRises("Testosterone", 1),
  // Aflatoxin B1, COC1=C2...: 2 a ring atom of its five rings; colchicine, CC(=O)N[C@H]1...: 4 C-7 of its ring B; camptothecin,
  // CC[C@@]1(...: 2 C-20 of its ring E; berberine, COC1=C(...: 2 a ring atom of its ring A
  rowRises("Aflatoxin B1", 2),
  rowRises("Colchicine", 4),
  rowRises("Camptothecin", 2),
  rowRises("Berberine", 2),
  // Mycophenolic acid, CC1=C2COC(=O)C2=C(C(=C1OC)C/C=C(\C)/CCC(=O)O)O: 2 3 4 5 7 the lactone ring, 1 2 7 8 9 10 the benzene ring,
  // 19 the acid's carbon at the end of the chain
  {
    molecule: "Mycophenolic acid",
    says: "the lactone ring to the left of the benzene ring, level with it",
    holds: (s) => s.right(s.mid([1, 2, 7, 8, 9, 10]), s.mid([2, 3, 4, 5, 7])) && Math.abs(s.mid([1, 2, 7, 8, 9, 10]).y - s.mid([2, 3, 4, 5, 7]).y) < 0.25 * s.L,
  },
  { molecule: "Mycophenolic acid", says: "the rings to the left of the chain's acid carbon 19", holds: (s) => s.right(19, s.mid([1, 2, 7, 8, 9, 10])) },
  // Kainic acid, CC(=C)[C@H]1CN[C@@H]([C@H]1CC(=O)O)C(=O)O, as drawn: 3 4 5 6 7 its ring, 5 the NH, 12 the 2-carboxyl's carbon, 1 the
  // isopropenyl's first carbon, 8 the CH2 of the CH2COOH
  { molecule: "Kainic acid", says: "the NH 5 at the bottom of its ring", holds: (s) => [3, 4, 6, 7].every((a) => s.above(a, 5)) },
  { molecule: "Kainic acid", says: "the 2-carboxyl 12 at the lower right of the ring", holds: (s) => s.right(12, s.mid([3, 4, 5, 6, 7])) && s.above(s.mid([3, 4, 5, 6, 7]), 12) },
  { molecule: "Kainic acid", says: "the isopropenyl 1 at the upper left of the ring", holds: (s) => s.right(s.mid([3, 4, 5, 6, 7]), 1) && s.above(1, s.mid([3, 4, 5, 6, 7])) },
  { molecule: "Kainic acid", says: "the CH2COOH 8 at the upper right of the ring", holds: (s) => s.right(8, s.mid([3, 4, 5, 6, 7])) && s.above(8, s.mid([3, 4, 5, 6, 7])) },
];

describe("rows of fused rings and ring systems on one bond as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
