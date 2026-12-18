import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { seen, type Statement } from "./testdata/classStatements";

// The classes as ruled today, bridged and compact polycycles that lie as their parent skeleton (see ./classesToday.test.ts for the
// rulings; docs/LAYOUT-2D.md, "A bridged or compact polycycle lies as its parent skeleton"): each parent drawn the one way the drawings
// of its class share, and a derivative of it the same. Each statement asserted on main's drawing of the molecule; atoms by their index
// in the SMILES; the page's y runs up.

/**
 * Ingenol, C[C@@H]1C[C@@H]2[C@@H](C2(C)C)[C@@H]3C=C(...: 16 17 18 12 13 its ring A, the five-ring; 3 4 5 its ring D, the cyclopropane;
 * 11 10 9 its ring B's C-5 to C-7. Ingenol 3-angelate the same atoms, its angelate after C-3's O (19).
 */
const ingenane = (molecule: string): Statement => ({
  molecule,
  says: "the five-ring at the left, the cyclopropane up and to the right of it, ring B's C-5 to C-7 to its right and below the cyclopropane",
  holds: (s) => {
    const [five, three, b] = [s.mid([16, 17, 18, 12, 13]), s.mid([3, 4, 5]), s.mid([11, 10, 9])];
    return s.right(three, five) && s.above(three, five) && s.right(b, five) && s.above(three, b);
  },
});

const statements: Statement[] = [
  ingenane("Ingenol"),
  ingenane("Ingenol 3-angelate"),
];

describe("bridged and compact polycycles as their parent skeletons lie, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
