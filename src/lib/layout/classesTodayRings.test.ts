import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { bigRing, seen, pointUp, smallRingsRegular, smallRingsWhole, type Seen, type Statement } from "./testdata/classStatements";

// The classes as ruled today, a macrolide's lactone and a large ring that meets two small ones at an atom (see ./classesToday.test.ts for the rulings and the rules they rest on): each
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
 * Macrocyclic lactones laid by their lactone (./lactoneFrame): [molecule, C-1, its ring O]. As above for erythromycin (17 the ring O
 * closing the ring), epothilone B (10 the ring O), sirolimus (27 the ring O), tacrolimus (22 the ring O) and amphotericin B (37 the ring
 * O). Azithromycin and clarithromycin, CC[C@@H]1...C(=O)O1, as erythromycin: 15 C-1, 17 the ring O. Nystatin, ...CC(=O)O[C@H](..., as
 * amphotericin B: 35 C-1, 37 the ring O. Natamycin, ...[C@H](O3)/C=C/C(=O)O1: 27 C-1, 29 the ring O. Tylosin, ...[C@@H](CC(=O)O1)O...:
 * 17 C-1, 19 the ring O. Bryostatin 1, ...C[C@@H](OC(=O)C[C@@H](...: 21 the ring O, 22 C-1. Zearalenone,
 * C[C@H]1CCCC(=O)CCC/C=C/C2=C(C(=CC(=C2)O)O)C(=O)O1: 20 C-1, 22 the ring O. Brefeldin A,
 * C[C@H]1CCC/C=C/[C@@H]2C[C@@H](C[C@H]2[C@@H](/C=C/C(=O)O1)O)O: 15 C-1, 17 the ring O.
 */
const laid = [
  ["Erythromycin", 15, 17],
  ["Epothilone B", 11, 10],
  ["Sirolimus", 28, 27],
  ["Tacrolimus", 20, 22],
  ["Amphotericin B", 35, 37],
  ["Azithromycin", 15, 17],
  ["Clarithromycin", 15, 17],
  ["Nystatin", 35, 37],
  ["Natamycin", 27, 29],
  ["Tylosin", 17, 19],
  ["Bryostatin 1", 22, 21],
  ["Zearalenone", 20, 22],
  ["Brefeldin A", 15, 17],
] as const;

/** Where the drawing is not yet as ruled: tacrolimus's ester at the lower left, its pipecolate beside its pyran along the bottom. */
const SHAPE = "to change when the ring's shape is chosen with its ester's place: the score prefers this drawing to the one so";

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

/** C-1 and the ring O, each to the left of the big ring's middle. */
const onTheLeft = (s: Seen, c1: number, o: number) => [c1, o].every((a) => s.right(s.mid(bigRing(s, c1)), a));

/** C-1 and the ring O, each above the big ring's middle (`up`) or each below it. */
const upOrDown = (s: Seen, c1: number, o: number, up: boolean) => [c1, o].every((a) => (up ? s.above(a, s.mid(bigRing(s, c1))) : s.above(s.mid(bigRing(s, c1)), a)));

/** The ring of `size` atoms through atom `a`. */
const ringOf = (s: Seen, a: number, size: number) => s.rings.find((r) => r.length === size && r.includes(a))!;

/** C-1 and the ring O of a molecule of `laid`. */
const esterOf = (molecule: string) => laid.find((l) => l[0] === molecule)!.slice(1) as unknown as [number, number];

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
  // The ester on the left, up or down as the rest of the drawing has it
  ...laid.map(([molecule, c1, o]): Statement => ({ molecule, says: `the ester - C-1 ${c1}, ring O ${o} - on the left of the big ring`, holds: (s) => onTheLeft(s, c1, o) })),
  // Which way up, as these are usually drawn: erythromycin's and epothilone B's ester at the lower left; sirolimus's and tacrolimus's at
  // the upper left, the pipecolate there too and the pyran at the lower left; zearalenone's at the upper left, above its benzene;
  // amphotericin B's and nystatin's at the upper left, their polyol along the top and their sugar at the lower right
  ...(["Erythromycin", "Epothilone B"] as const).map((molecule): Statement => {
    const [c1, o] = esterOf(molecule);
    return { molecule, says: `the ester - C-1 ${c1}, ring O ${o} - at the lower left`, holds: (s) => upOrDown(s, c1, o, false) };
  }),
  ...(["Sirolimus", "Tacrolimus", "Zearalenone", "Amphotericin B", "Nystatin"] as const).map((molecule): Statement => {
    const [c1, o] = esterOf(molecule);
    return { molecule, says: `the ester - C-1 ${c1}, ring O ${o} - at the upper left`, holds: (s) => upOrDown(s, c1, o, true), ...(molecule === "Tacrolimus" ? { notYet: SHAPE } : {}) };
  }),
  // (sirolimus's pipecolate the ring through N 35, its pyran the ring through O 41; tacrolimus's through N 14 and O 9)
  ...(
    [
      ["Sirolimus", 35, 41],
      ["Tacrolimus", 14, 9],
    ] as const
  ).map(
    ([molecule, n, o]): Statement => ({
      molecule,
      says: `the pipecolate (the ring through N ${n}) above the pyran (the ring through O ${o}), both left of the big ring's middle`,
      holds: (s) => {
        const [pipecolate, pyran, mid] = [s.mid(ringOf(s, n, 6)), s.mid(ringOf(s, o, 6)), s.mid(bigRing(s, esterOf(molecule)[0]))];
        return s.above(pipecolate, pyran) && s.right(mid, pipecolate) && s.right(mid, pyran);
      },
      ...(molecule === "Tacrolimus" ? { notYet: SHAPE } : {}),
    }),
  ),
  ...(["Amphotericin B", "Nystatin"] as const).map(
    (molecule): Statement => ({
      molecule,
      says: "the sugar (the ring through O 60) to the right of the big ring's middle and below it",
      holds: (s) => s.right(s.mid(ringOf(s, 60, 6)), s.mid(bigRing(s, 35))) && s.above(s.mid(bigRing(s, 35)), s.mid(ringOf(s, 60, 6))),
    }),
  ),
  {
    molecule: "Zearalenone",
    says: "the benzene (the ring through C 12) left of the big ring's middle and not above it, the ester - C-1 20, ring O 22 - above it",
    holds: (s) => {
      const [benzene, mid] = [s.mid(ringOf(s, 12, 6)), s.mid(bigRing(s, 20))];
      return s.right(mid, benzene) && !s.above(benzene, mid) && [20, 22].every((a) => s.above(a, benzene));
    },
  },
  // Brefeldin A as main draws it, the drawing judged right as it lies: C-1 below the ring's middle, the ring O level with it
  {
    molecule: "Brefeldin A",
    says: "C-1 15 below the big ring's middle, the ring O 17 not above it",
    holds: (s) => {
      const c = s.mid(bigRing(s, 15));
      return s.above(c, 15) && !s.above(17, c);
    },
  },
  // Where the score leaves a drawing and the same turned over top to bottom alike, the one whose ring runs counterclockwise from C-1 is
  // taken (./lactoneFrame, `lactonesCounterclockwise`): sirolimus's, zearalenone's and brefeldin A's, their C-2 30, 13 and 14
  ...(
    [
      ["Sirolimus", 28, 30],
      ["Zearalenone", 20, 13],
      ["Brefeldin A", 15, 14],
    ] as const
  ).map(([molecule, c1, c2]): Statement => ({ molecule, says: `round the ring from C-1 ${c1} to C-2 ${c2} counterclockwise`, holds: (s) => counterclockwise(s, c1, c2) })),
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
  // Bryostatin 1, ...C[C@@H](OC(=O)C[C@@H](...: its big ring runs through three pyrans by their C-O-C (ringClasses `cornersHeld`) and is
  // drawn as it is usually drawn, turned over left to right to keep its ester - C-1 22, ring O 21 - on the left: the big ring about as
  // wide as it is tall, the pyrans through O 32 and O 44, joined by the CH2 33, side by side along its top, the pyran through O 49 along
  // its bottom, and its E-alkene C 45=C 46 and gem-dimethyl carbon C 47 down the side away from the ester
  {
    molecule: "Bryostatin 1",
    says: "the big ring no taller than it is wide",
    holds: (s) => {
      const ring = bigRing(s, 22);
      const [xs, ys] = [ring.map((a) => s.d.x[a]), ring.map((a) => s.d.y[a])];
      return Math.max(...ys) - Math.min(...ys) <= Math.max(...xs) - Math.min(...xs);
    },
  },
  {
    molecule: "Bryostatin 1",
    says: "the pyrans through O 32 and O 44 above the big ring's middle, side by side, level within a bond",
    holds: (s) => {
      const [a, b, mid] = [s.mid(ringOf(s, 32, 6)), s.mid(ringOf(s, 44, 6)), s.mid(bigRing(s, 22))];
      return s.above(a, mid) && s.above(b, mid) && s.right(b, a) && Math.abs(a.y - b.y) <= s.L;
    },
  },
  { molecule: "Bryostatin 1", says: "the pyran through O 49 below the big ring's middle", holds: (s) => s.above(s.mid(bigRing(s, 22)), s.mid(ringOf(s, 49, 6))) },
  {
    molecule: "Bryostatin 1",
    says: "the alkene C 45=C 46 and the gem-dimethyl carbon C 47 right of the big ring's middle",
    holds: (s) => [45, 46, 47].every((a) => s.right(a, s.mid(bigRing(s, 22)))),
  },
  // The small rings on these big rings regular and outside them, the big ring giving: sirolimus's pyran, through O 41; bryostatin 1's
  // three; ivermectin's and avermectin B1a's tetrahydrofuran, through O 25, beside the six fused on the next side of the big ring, and
  // the spiroketal's pyran on it, through O 14; halichondrin B's tetrahydrofuran through O 11 and its pyran through O 71
  ...smallRingsRegular("Sirolimus", 28, [[41, 6]]),
  ...smallRingsRegular("Bryostatin 1", 22, [[32, 6], [44, 6], [49, 6]]),
  ...(["Ivermectin", "Avermectin B1a"] as const).flatMap((molecule) => smallRingsRegular(molecule, 34, [[25, 5], [30, 6], [14, 6]])),
  ...smallRingsRegular("Halichondrin B", 11, [[11, 5], [71, 6]]),
  // (the row of rings its big ring carries, from the pyran fused on it at C 35 and C 72 to the last six, and the cage's own six)
  pointUp("Halichondrin B", "the cage's six through 19 and 20 and the row of rings from 71 to 58 point up, the row level", [[19, 20], [71, 72], [39, 40], [47, 48], [57, 58]]),
  // Cytochalasin D, C[C@H]1C/C=C/[C@H]2[C@@H](C(=C)[C@H]([C@@H]3[C@@]2([C@@H](...: its isoindolone - the six 5, 6, 7, 9, 10, 11 and the
  // lactam 10, 11, 24, 26, 27 - and its ring of eleven meet at 11, the ring of eleven on the six's side 5-11. On it the methyls 0 and 18,
  // the C=O 17, the OH 19 and the acetate's O 20; 25 the lactam's O, beside the acetate
  ...smallRingsWhole("Cytochalasin D", 12, [5, 6, 7, 9, 10, 11], [10, 11, 24, 26, 27], [0, 17, 18, 19, 20, 21, 25]),
];

describe("macrocyclic lactones and other large rings as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
