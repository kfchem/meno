import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { bigRing, ROW, seen, type Statement } from "./testdata/classStatements";

// The classes as ruled today, a macrolide's lactone (see ./classesToday.test.ts for the rulings and the rules they rest on): each
// statement asserted on main's drawing of the benchmark's molecule, one that does not hold recorded as it is. Atoms by their index in the
// SMILES; the page's y runs up.

/**
 * Macrocyclic lactones: [molecule, the carbonyl carbon C-1 of the lactone, its ring O, C-2 (C-1's other ring neighbour)]. Erythromycin,
 * CC[C@@H]1...C(=O)O1: 15 C-1, 17 the ring O closing the ring, 14 C-2. Epothilone B, C[C@H]1CCC[C@@]2([C@@H](O2)C[C@H](OC(=O)C...: 10 the
 * ring O, 11 C-1, 13 C-2. Sirolimus, ...C[C@H](OC(=O)[C@@H]3...: 27 the ring O, 28 C-1, 30 C-2 (the pipecolate's alpha carbon).
 * Tacrolimus, ...C(=O)O[C@@H](...: 20 C-1, 22 the ring O, 19 C-2 (the pipecolate's alpha carbon). Ivermectin, ...C(=O)O3: 34 C-1, 36 the
 * ring O, 28 C-2. Amphotericin B, ...CC(=O)O[C@H](...: 35 C-1, 37 the ring O, 34 C-2.
 */
const lactones = [
  ["Erythromycin", 15, 17, 14],
  ["Epothilone B", 11, 10, 13],
  ["Sirolimus", 28, 27, 30],
  ["Tacrolimus", 20, 22, 19],
  ["Ivermectin", 34, 36, 28],
  ["Amphotericin B", 35, 37, 34],
] as const;

/** Where the ester does not sit at the lower left, or the ring runs the other way, on main. */
const notYet = new Set(["Sirolimus lower left", "Sirolimus counterclockwise", "Tacrolimus lower left", "Tacrolimus counterclockwise", "Ivermectin lower left", "Ivermectin counterclockwise", "Amphotericin B lower left"]);

const statements: Statement[] = [
  ...lactones.flatMap(([molecule, c1, o, c2]): Statement[] => [
    {
      molecule,
      says: "the big ring is not a regular polygon",
      // (its atoms' distances from its middle differ by more than a tenth of their mean)
      holds: (s) => {
        const ring = bigRing(s, c1);
        const c = s.mid(ring);
        const r = ring.map((a) => Math.hypot(s.d.x[a] - c.x, s.d.y[a] - c.y));
        return (Math.max(...r) - Math.min(...r)) / (r.reduce((t, x) => t + x, 0) / r.length) > 0.1;
      },
    },
    { molecule, says: `the ester - C-1 ${c1}, ring O ${o} - at the lower left`, holds: (s) => [c1, o].every((a) => s.right(s.mid(bigRing(s, c1)), a) && s.above(s.mid(bigRing(s, c1)), a)), ...(notYet.has(`${molecule} lower left`) ? { notYet: ROW } : {}) },
    {
      molecule,
      says: `round the ring from C-1 ${c1} to C-2 ${c2} counterclockwise`,
      holds: (s) => {
        const c = s.mid(bigRing(s, c1));
        return (s.d.x[c1] - c.x) * (s.d.y[c2] - c.y) - (s.d.y[c1] - c.y) * (s.d.x[c2] - c.x) > 0;
      },
      ...(notYet.has(`${molecule} counterclockwise`) ? { notYet: ROW } : {}),
    },
  ]),
];

describe("macrocyclic lactones as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
