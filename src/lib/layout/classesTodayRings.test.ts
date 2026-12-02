import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { bigRing, ROW, seen, sixRing, type Statement } from "./testdata/classStatements";

// The classes as ruled today, the large rings - a macrolide's sugars, its lactone - and the cages (see ./classesToday.test.ts for the rulings and the rules they rest on): each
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

/**
 * Cages: [molecule, the cage's atoms]. Adamantane, norbornane, cubane, DABCO: every atom. Camphor, CC1(C2CCC1(C(=O)C2)C)C: 1, 2, 3, 4, 5,
 * 6, 8. Cocaine, CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)...: 1 to 8. Quinine, ...[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O: 13 to 20.
 */
const cages = [
  ["Adamantane", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]],
  ["Norbornane", [0, 1, 2, 3, 4, 5, 6]],
  ["Cubane", [0, 1, 2, 3, 4, 5, 6, 7]],
  ["DABCO", [0, 1, 2, 3, 4, 5, 6, 7]],
  ["Camphor", [1, 2, 3, 4, 5, 6, 8]],
  ["Cocaine", [1, 2, 3, 4, 5, 6, 7, 8]],
  ["Quinine", [13, 14, 15, 16, 17, 18, 19, 20]],
] as const;

const statements: Statement[] = [
  // Sugars on a macrocycle. Erythromycin, azithromycin, clarithromycin: cladinose, its ring O 25 and anomeric carbon 20, and desosamine,
  // its ring O 38 and anomeric carbon 33 (each the carbon beside the ring O that carries the O to the big ring)
  ...(["Erythromycin", "Azithromycin", "Clarithromycin"] as const).flatMap((molecule): Statement[] => [
    {
      molecule,
      says: "its sugars to the right of and below the big ring",
      holds: (s) => [25, 38].every((o) => s.right(s.mid(sixRing(s, o)), s.mid(bigRing(s))) && s.above(s.mid(bigRing(s)), s.mid(sixRing(s, o)))),
    },
    {
      molecule,
      says: "each sugar's anomeric carbon toward the big ring",
      holds: (s) => {
        const c = s.mid(bigRing(s));
        const far = (p: { x: number; y: number }) => Math.hypot(p.x - c.x, p.y - c.y);
        return [
          [25, 20],
          [38, 33],
        ].every(([o, c1]) => far({ x: s.d.x[c1], y: s.d.y[c1] }) < far(s.mid(sixRing(s, o))));
      },
    },
  ]),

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
  ...cages.flatMap(([molecule, cage]): Statement[] => [
    { molecule, says: "every cage atom carries a depth", holds: (s) => cage.every((a) => s.d.depth[a] != null) },
    { molecule, says: "no bond between two cage atoms is a wedge", holds: (s) => !s.d.wedges.some((w) => (cage as readonly number[]).includes(w.from) && (cage as readonly number[]).includes(w.to)) },
  ]),
  { molecule: "Morphine", says: "no atom carries a depth: flat, with wedges", holds: (s) => s.d.depth.every((z) => z == null) && s.d.wedges.length > 0, notYet: ROW },
  { molecule: "Strychnine", says: "no atom carries a depth: flat, with wedges", holds: (s) => s.d.depth.every((z) => z == null) && s.d.wedges.length > 0 },
];

describe("sugars on a macrocycle, macrocyclic lactones and cages as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
