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

/**
 * Saxitoxin, C1CN2C(=N[C@H]([C@H]3[C@]2(C1(O)O)NC(=N3)N)COC(=O)N)N: 4 3 2 7 6 5 its six-ring (N-1 to C-6), 12 the five-ring's guanidine
 * carbon C-8, 1 and 0 the pyrrolidine's C-10 and C-11, 15 the CH2 of the carbamate arm on C-6. Decarbamoylsaxitoxin the same atoms, 15
 * its CH2OH.
 */
const saxitoxin = (molecule: string): Statement => ({
  molecule,
  says: "the arm on C-6 up, above every ring atom; the guanidine carbon C-8 right of the six-ring; the pyrrolidine below it",
  holds: (s) => {
    const six = s.mid([4, 3, 2, 7, 6, 5]);
    return [0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13].every((a) => s.above(15, a)) && s.right(12, six) && s.above(six, s.mid([0, 1]));
  },
});

/**
 * Artemisinin, C[C@@H]1CC[C@H]2[C@H](C(=O)O[C@H]3[C@@]24...: 17 16 its peroxide's O-1 and O-2, 1 2 3 4 10 11 its cyclohexane, 6 the
 * lactone's carbonyl carbon C-10. Dihydroartemisinin the same atoms, 6 its lactol carbon.
 */
const artemisinin = (molecule: string): Statement => ({
  molecule,
  says: "the peroxide at the left, the cyclohexane to its right, C-10 of the lactone below both",
  holds: (s) => {
    const [peroxide, six] = [s.mid([17, 16]), s.mid([1, 2, 3, 4, 10, 11])];
    return s.right(six, peroxide) && s.above(peroxide, 6) && s.above(six, 6);
  },
});

/**
 * Gibberellic acid, C[C@@]12[C@H](C=C[C@@]3(...: 4 3 2 1 6 5 its ring A, 6 7 8 9 5 its ring B, 8 9 10 11 12 13 its ring C, 18 the
 * carboxyl's carbon C-7 on C-6. Gibberellin A1 the same atoms.
 */
const gibberellane = (molecule: string): Statement => ({
  molecule,
  says: "ring A at the left, ring C up and to the right of it, the carboxyl on C-6 below ring B",
  holds: (s) => {
    const [a, c] = [s.mid([4, 3, 2, 1, 6, 5]), s.mid([8, 9, 10, 11, 12, 13])];
    return s.right(c, a) && s.above(c, a) && s.above(s.mid([6, 7, 8, 9, 5]), 18);
  },
});

const statements: Statement[] = [
  ingenane("Ingenol"),
  ingenane("Ingenol 3-angelate"),
  saxitoxin("Saxitoxin"),
  saxitoxin("Decarbamoylsaxitoxin"),
  artemisinin("Artemisinin"),
  artemisinin("Dihydroartemisinin"),
  gibberellane("Gibberellic acid"),
  gibberellane("Gibberellin A1"),
];

describe("bridged and compact polycycles as their parent skeletons lie, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
