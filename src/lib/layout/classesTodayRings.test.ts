import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { bigRing, seen, type Seen, type Statement } from "./testdata/classStatements";

// The classes as ruled today, a macrolide's lactone (see ./classesToday.test.ts for the rulings and the rules they rest on): each
// statement asserted on main's drawing of the benchmark's molecule, one that does not hold recorded as it is. Atoms by their index in the
// SMILES; the page's y runs up.

/**
 * Macrocyclic lactones whose big ring is drawn as its own shape: [molecule, the carbonyl carbon C-1 of the lactone]. Erythromycin,
 * CC[C@@H]1...C(=O)O1: 15 C-1. Epothilone B, C[C@H]1CCC[C@@]2([C@@H](O2)C[C@H](OC(=O)C...: 11 C-1. Sirolimus, ...C[C@H](OC(=O)[C@@H]3...:
 * 28 C-1. Tacrolimus, ...C(=O)O[C@@H](...: 20 C-1. Ivermectin, ...C(=O)O3: 34 C-1. Amphotericin B, ...CC(=O)O[C@H](...: 35 C-1.
 */
const shaped = [
  ["Erythromycin", 15],
  ["Epothilone B", 11],
  ["Sirolimus", 28],
  ["Tacrolimus", 20],
  ["Ivermectin", 34],
  ["Amphotericin B", 35],
] as const;

/**
 * Macrocyclic lactones laid by their lactone (./lactoneFrame): [molecule, C-1, its ring O, C-2 (C-1's other ring neighbour)]. As above
 * for erythromycin (17 the ring O closing the ring, 14 C-2), epothilone B (10 the ring O, 13 C-2), sirolimus (27 the ring O, 30 C-2, the
 * pipecolate's alpha carbon), tacrolimus (22 the ring O, 19 C-2, the pipecolate's alpha carbon) and amphotericin B (37 the ring O, 34
 * C-2). Azithromycin and clarithromycin, CC[C@@H]1...C(=O)O1, as erythromycin: 15 C-1, 17 the ring O, 14 C-2. Nystatin, ...CC(=O)O[C@H](...,
 * as amphotericin B: 35 C-1, 37 the ring O, 34 C-2. Natamycin, ...[C@H](O3)/C=C/C(=O)O1: 27 C-1, 29 the ring O, 26 C-2. Tylosin,
 * ...[C@@H](CC(=O)O1)O...: 17 C-1, 19 the ring O, 16 C-2. Bryostatin 1, ...C[C@@H](OC(=O)C[C@@H](...: 21 the ring O, 22 C-1, 24 C-2.
 * Zearalenone, C[C@H]1CCCC(=O)CCC/C=C/C2=C(C(=CC(=C2)O)O)C(=O)O1: 13 C-2 (the benzene's carbon), 20 C-1, 22 the ring O.
 */
const laid = [
  ["Erythromycin", 15, 17, 14],
  ["Epothilone B", 11, 10, 13],
  ["Sirolimus", 28, 27, 30],
  ["Tacrolimus", 20, 22, 19],
  ["Amphotericin B", 35, 37, 34],
  ["Azithromycin", 15, 17, 14],
  ["Clarithromycin", 15, 17, 14],
  ["Nystatin", 35, 37, 34],
  ["Natamycin", 27, 29, 26],
  ["Tylosin", 17, 19, 16],
  ["Bryostatin 1", 22, 21, 24],
  ["Zearalenone", 20, 22, 13],
] as const;

/**
 * Whether the big ring through C-1 `c1`, numbered from it through C-2 `c2` and on round to its ring O, runs counterclockwise: the ring,
 * taken in that order, encloses its inside on the left (its signed area positive). Read of the whole ring, not of C-1 and C-2 alone
 * about its middle: on a long ring those two lie at one end, and their own zigzag says nothing of the way the ring runs.
 */
function counterclockwise(s: Seen, c1: number, c2: number): boolean {
  const ring = bigRing(s, c1);
  const n = ring.length;
  const k = ring.indexOf(c1);
  const step = ring[(k + 1) % n] === c2 ? 1 : -1;
  const at = (i: number) => ring[(((k + step * i) % n) + n) % n];
  let area = 0;
  for (let i = 0; i < n; i++) area += s.d.x[at(i)] * s.d.y[at(i + 1)] - s.d.x[at(i + 1)] * s.d.y[at(i)];
  return area > 0;
}

/** C-1 and the ring O, each to the left of the big ring's middle and below it. */
const lowerLeft = (s: Seen, c1: number, o: number) => [c1, o].every((a) => s.right(s.mid(bigRing(s, c1)), a) && s.above(s.mid(bigRing(s, c1)), a));

/** The ring of `size` atoms through atom `a`. */
const ringOf = (s: Seen, a: number, size: number) => s.rings.find((r) => r.length === size && r.includes(a))!;

const statements: Statement[] = [
  ...shaped.map(([molecule, c1]): Statement => ({
    molecule,
    says: "the big ring is not a regular polygon",
    // (its atoms' distances from its middle differ by more than a tenth of their mean)
    holds: (s) => {
      const ring = bigRing(s, c1);
      const c = s.mid(ring);
      const r = ring.map((a) => Math.hypot(s.d.x[a] - c.x, s.d.y[a] - c.y));
      return (Math.max(...r) - Math.min(...r)) / (r.reduce((t, x) => t + x, 0) / r.length) > 0.1;
    },
  })),
  ...laid.flatMap(([molecule, c1, o, c2]): Statement[] => [
    { molecule, says: `the ester - C-1 ${c1}, ring O ${o} - at the lower left`, holds: (s) => lowerLeft(s, c1, o) },
    { molecule, says: `round the ring from C-1 ${c1} to C-2 ${c2} counterclockwise`, holds: (s) => counterclockwise(s, c1, c2) },
  ]),
  // Brefeldin A, C[C@H]1CCC/C=C/[C@@H]2C[C@@H](C[C@H]2[C@@H](/C=C/C(=O)O1)O)O: 15 C-1, 17 the ring O, 14 C-2. No turn on the lattice
  // sets both C-1 and the ring O a quarter of a bond below the ring's middle with the ring running counterclockwise: the ring O lies
  // level with the middle, C-1 below it, on the ring's left
  {
    molecule: "Brefeldin A",
    says: "the ester - C-1 15, ring O 17 - at the left of the big ring, neither above its middle, C-1 below it",
    holds: (s) => {
      const c = s.mid(bigRing(s, 15));
      return [15, 17].every((a) => s.right(c, a) && !s.above(a, c)) && s.above(c, 15);
    },
  },
  { molecule: "Brefeldin A", says: "round the ring from C-1 15 to C-2 14 counterclockwise", holds: (s) => counterclockwise(s, 15, 14) },
  // Ivermectin and avermectin B1a, CC[C@H](C)[C@@H]1[C@H](C...C[C@@]2(O1)C[C@@H]3C[C@H](O2)C/C=C(/[C@H]([C@H](/C=C/C=C/4\CO[C@H]5[C@@]4(
  // [C@@H](C=C([C@H]5O)C)C(=O)O3)O)C)O[C@H]6C...: their big ring carries rings joined to one another - the spiroketal (the rings through
  // O 9 and O 14), the hexahydrobenzofuran (through O 25, and 26 to 31) - and lies as those rings set it, the drawing judged right as it
  // lies: the spiroketal at the upper right, the hexahydrobenzofuran below, the disaccharide (the rings through 40 and 48) on the left,
  // and the ester - C-1 34, ring O 36 - at the lower right, the ring numbered clockwise
  ...(["Ivermectin", "Avermectin B1a"] as const).flatMap((molecule): Statement[] => [
    {
      molecule,
      says: "the spiroketal (rings through O 9 and O 14) to the right of the big ring's middle and above it",
      holds: (s) => [9, 14].every((o) => s.right(s.mid(ringOf(s, o, 6)), s.mid(bigRing(s, 34))) && s.above(s.mid(ringOf(s, o, 6)), s.mid(bigRing(s, 34)))),
    },
    {
      molecule,
      says: "the hexahydrobenzofuran (rings through O 25 and C 30) below the big ring's middle",
      holds: (s) => [ringOf(s, 25, 5), ringOf(s, 30, 6)].every((r) => s.above(s.mid(bigRing(s, 34)), s.mid(r))),
    },
    {
      molecule,
      says: "the disaccharide (rings through 40 and 48) to the left of the big ring, the outer one further left",
      holds: (s) => s.right(s.mid(bigRing(s, 34)), s.mid(ringOf(s, 40, 6))) && s.right(s.mid(ringOf(s, 40, 6)), s.mid(ringOf(s, 48, 6))),
    },
    {
      molecule,
      says: "the ester - C-1 34, ring O 36 - at the lower right",
      holds: (s) => [34, 36].every((a) => s.right(a, s.mid(bigRing(s, 34))) && s.above(s.mid(bigRing(s, 34)), a)),
    },
    { molecule, says: "round the ring from C-1 34 to C-2 28 clockwise", holds: (s) => !counterclockwise(s, 34, 28) },
  ]),
];

describe("macrocyclic lactones as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
