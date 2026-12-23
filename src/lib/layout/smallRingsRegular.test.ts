import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { closedAgain, closedBetween, closedWhole, FREE, type Bend } from "./closedRound";
import { layout2D, measureLaidOut, type Layout2D } from "./engine";
import type { Point } from "./geometry";
import { perceive, type LayoutInput } from "./perceive";
import { notAsGiven } from "./readBack";
import { anglesOwn } from "./ringClasses";
import { macrocycleVariants } from "./ringSystem";
import benchmark from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";

// A large ring lies on the lattice, and a small one on it is fitted to that, up to 19 degrees out of shape in the rings here: a drawing
// with no fault stays so. One that has a fault - a small ring that has lost its shape, an atom on another, a centre or a double bond
// not as given - is drawn again with the large ring giving to the small ones (`LayoutInput.largeRingGives`, engine.ts `givenWay`):
// it takes the small ring's own angle where the two share an atom with nothing else to say it, and closes exactly, every bond 1, bent
// at as few of its other atoms as will do it (ringClasses.ts `anglesOwn`; ringSystem.ts `smallRegular`, `placeHeldRun`, `closedHolding`;
// closedRound.ts; docs/LAYOUT-2D.md, *Macrocycles*). The known answers are geometry's: a regular ring of k atoms has 180 - 360 / k
// degrees at each; two on neighbouring sides of the large ring leave it 360 less the two at the atom between; a ring that is wholly
// outside another has none of its other atoms within the other's polygon. Atoms by their index in the SMILES.

/** A small ring on the large one: fused on its side from atom `at` to the next, or run through from `at` by three atoms, the middle one an O; `k` its size. */
type On = { at: number; kind: "fused" | "through"; k: number };

/** The SMILES of a large ring of `n` with small rings on it, all carbon but for the oxygens run through. */
function ringWith(n: number, on: readonly On[]): string {
  const atoms = Array.from({ length: n }, () => ({ el: "C", open: "", hung: "" }));
  on.forEach(({ at, kind, k }, i) => {
    const span = kind === "fused" ? 2 : 3;
    const bond = `%${12 + i}`;
    atoms[at].open = bond;
    atoms[at + span - 1].hung = `(${"C".repeat(k - span)}${bond})`;
    if (kind === "through") atoms[at + 1].el = "O";
  });
  return atoms.map(({ el, open, hung }, i) => `${el}${i ? "" : "1"}${open}${i === n - 1 ? "1" : ""}${hung}`).join("");
}

const angle = (p: Point, a: Point, q: Point) => {
  const [ux, uy, vx, vy] = [p.x - a.x, p.y - a.y, q.x - a.x, q.y - a.y];
  return (Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) * 180) / Math.PI;
};
const anglesOf = (pts: readonly Point[]) => pts.map((p, i) => angle(pts[(i - 1 + pts.length) % pts.length], p, pts[(i + 1) % pts.length]));
const sidesOf = (pts: readonly Point[]) => pts.map((p, i) => Math.hypot(p.x - pts[(i + 1) % pts.length].x, p.y - pts[(i + 1) % pts.length].y));
const within = (p: Point, poly: readonly Point[]) =>
  poly.reduce((odd, u, i) => {
    const v = poly[(i + 1) % poly.length];
    return u.y > p.y !== v.y > p.y && p.x < ((v.x - u.x) * (p.y - u.y)) / (v.y - u.y) + u.x ? !odd : odd;
  }, false);

/** A drawing in bonds of its own (the median), its large ring and the small ones on it, each its atoms and their places in order. */
function drawn(input: LayoutInput) {
  const d: Layout2D = layout2D(input);
  const lengths = input.bonds.map((b) => Math.hypot(d.x[b.a] - d.x[b.b], d.y[b.a] - d.y[b.b])).sort((p, q) => p - q);
  const L = lengths[lengths.length >> 1];
  const rings = perceive(input).rings.map((atoms) => ({ atoms, pts: atoms.map((a) => ({ x: d.x[a] / L, y: d.y[a] / L })) }));
  const big = rings.reduce((p, q) => (q.atoms.length > p.atoms.length ? q : p));
  const { overlaps, crossings, clashes, misshapenRings, wrongDoubles } = measureLaidOut(input, d);
  return { d, big, small: rings.filter((r) => r !== big), faults: { overlaps, crossings, clashes, misshapenRings, wrongDoubles }, bonds: lengths.map((l) => l / L) };
}
/** The structure to be laid out with its large ring giving to the small ones, whatever its drawing without has. */
const giving = (smiles: string): LayoutInput => ({ ...fromSmiles(smiles), largeRingGives: true });
/** How far, at most, an angle of the small rings is from the regular ring's, in degrees. */
const mostOff = ({ small }: ReturnType<typeof drawn>) => Math.max(...small.flatMap(({ pts }) => anglesOf(pts).map((a) => Math.abs(a - (180 - 360 / pts.length)))));
const NONE = { overlaps: 0, crossings: 0, clashes: 0, misshapenRings: 0, wrongDoubles: 0 };

function regularOutside({ big, small }: ReturnType<typeof drawn>, count: number) {
  expect(small.length).toBe(count);
  for (const ring of small) {
    for (const a of anglesOf(ring.pts)) expect(Math.abs(a - (180 - 360 / ring.atoms.length))).toBeLessThan(1);
    for (const l of sidesOf(ring.pts)) expect(Math.abs(l - 1)).toBeLessThan(0.01);
    ring.atoms.forEach((a, i) => big.atoms.includes(a) || expect(within(ring.pts[i], big.pts), `atom ${a} inside the large ring`).toBe(false));
  }
}
/** How many of the large ring's atoms are bent off the lattice. */
const bentIn = ({ big }: ReturnType<typeof drawn>) => anglesOf(big.pts).filter((a) => Math.abs(a - 120) > 1.5).length;

describe("small rings on a large one that gives to them, each regular and outside it", () => {
  const one = [12, 14, 16, 20, 22].flatMap((n) =>
    [5, 6].flatMap((k): [string, number, On[]][] => [
      [`a ring of ${k} fused on one of ${n}`, n, [{ at: 1, kind: "fused", k }]],
      [`a ring of ${k} that one of ${n} runs through`, n, [{ at: 1, kind: "through", k }]],
    ]),
  );
  const more = [14, 18, 20, 22].flatMap((n): [string, number, On[]][] => [
    [`a six fused two atoms from a five run through, on ${n}`, n, [{ at: 1, kind: "fused", k: 6 }, { at: 5, kind: "through", k: 5 }]],
    [`a six fused two atoms from a six run through, on ${n}`, n, [{ at: 1, kind: "fused", k: 6 }, { at: 5, kind: "through", k: 6 }]],
    ...(n >= 18 ? [[`two fives and a six run through, on ${n}`, n, [{ at: 1, kind: "through", k: 5 }, { at: 5, kind: "through", k: 5 }, { at: 10, kind: "through", k: 6 }]] as [string, number, On[]]] : []),
  ]);
  it.each([...one, ...more])("%s", (_name, n, on) => {
    const it = drawn(giving(ringWith(n, on)));
    expect(it.faults).toEqual(NONE);
    regularOutside(it, on.length);
    expect(Math.min(...it.bonds)).toBeGreaterThan(0.99);
    expect(Math.max(...it.bonds)).toBeLessThan(1.01);
    // (a pyran's 120 degrees lie on the lattice, and bend nothing; a tetrahydrofuran's 108 ask for itself and two atoms more, three
    //  where the ring is small)
    expect(bentIn(it)).toBeLessThanOrEqual(5 * on.filter((r) => r.kind === "through" && r.k === 5).length);
  }, measured(1500));

  it("keeps a way whose small rings are regular already: a six and a five fused on fifteen, their sides within a fiftieth of a bond", () => {
    const it = drawn(giving(ringWith(15, [{ at: 3, kind: "fused", k: 6 }, { at: 7, kind: "fused", k: 5 }])));
    expect(it.faults).toEqual(NONE);
    for (const ring of it.small) for (const l of sidesOf(ring.pts)) expect(Math.abs(l - 1)).toBeLessThan(0.02);
  }, measured(1500));

  it("keeps a double bond and stereocentres as given while the ring is closed again", () => {
    // (a lactone of sixteen through a tetrahydrofuran, an E double bond in it, a methyl beside the furan, its centres given)
    const input = giving("O=C1CC/C=C/CCC[C@@H](C)[C@H]2CC[C@@H](O2)CCO1");
    const it = drawn(input);
    expect(it.faults).toEqual(NONE);
    regularOutside(it, 1);
    expect(notAsGiven(input, it.d)).toEqual([]);
  }, measured(1500));

  it.each([
    ["a tetrahydrofuran on sixteen", ringWith(16, [{ at: 1, kind: "through", k: 5 }])],
    ["two sixes on fifteen, closed whole", ringWith(15, [{ at: 1, kind: "through", k: 6 }, { at: 6, kind: "through", k: 6 }])],
  ])("%s: the same drawing in other orders of the atoms", (_name, smiles) => {
    const g = giving(smiles);
    const seen = asSeen(g, layout2D(g));
    for (const seed of SHUFFLE_SEEDS.slice(0, 4)) {
      const other: LayoutInput = { ...shuffled(g, seed), largeRingGives: true };
      expect(asSeen(other, layout2D(other))).toBe(seen);
    }
  }, measured(6000));
});

describe("a large ring through two small ones that share one atom", () => {
  // (geometry: the two take 180 - 360 / k degrees each of the 360 round the atom, both outside the large ring; what is left is shared
  //  between the large ring's own angle there and the gap between the two on its far side - 60 degrees each beside two sixes)
  const pairs: [string, On[], number][] = [
    ["two sixes run through", [{ at: 1, kind: "through", k: 6 }, { at: 3, kind: "through", k: 6 }], 60],
    ["a five and a six run through", [{ at: 1, kind: "through", k: 5 }, { at: 3, kind: "through", k: 6 }], 66],
    ["two fives run through", [{ at: 1, kind: "through", k: 5 }, { at: 3, kind: "through", k: 5 }], 72],
    ["a six fused on a side and a six run through", [{ at: 1, kind: "fused", k: 6 }, { at: 2, kind: "through", k: 6 }], 60],
  ];
  it.each(pairs)("%s: the angle the two leave the large ring", (_name, on, angle) => {
    const { rings } = perceive(fromSmiles(ringWith(16, on)));
    const big = rings.reduce((p, q) => (q.length > p.length ? q : p));
    const shared = big.filter((a) => rings.filter((r) => r.includes(a)).length === 3);
    expect(shared.length).toBe(1);
    expect(anglesOwn(big, rings)![big.indexOf(shared[0])]).toBeCloseTo(angle, 9);
  });

  it("and says nothing where the two share a side, or a third ring is at the atom", () => {
    const large = Array.from({ length: 16 }, (_, i) => i);
    // (run through from 0 to 2 and fused on 2-3, the side 2-20 theirs both: the atom has no bond left to share the room with)
    const through = [0, 1, 2, 20, 21, 22];
    expect(anglesOwn(large, [large, through, [2, 3, 30, 31, 20]])![2]).toBeUndefined();
    // (a third ring in the gap on the far side takes some of it)
    expect(anglesOwn(large, [large, through, [2, 3, 4, 30, 31, 32]])![2]).toBeCloseTo(60, 9);
    expect(anglesOwn(large, [large, through, [2, 3, 4, 30, 31, 32], [2, 20, 40, 32]])![2]).toBeUndefined();
  });

  const sizes = [12, 13, 14, 15, 16, 18, 22, 30];
  const onEach = pairs.flatMap(([name, on, angle]) => sizes.map((n): [string, number, On[], number] => [name, n, on, angle]));
  it.each(onEach)("%s on %i, giving: both regular and outside it, the room left at the atom shared alike", (_name, n, on, angle) => {
    const it = drawn(giving(ringWith(n, on)));
    expect(it.faults).toEqual(NONE);
    regularOutside(it, 2);
    const { atoms, pts } = it.big;
    const i = atoms.findIndex((a) => it.small.every((r) => r.atoms.includes(a)));
    expect(Math.abs(anglesOf(pts)[i] - angle)).toBeLessThan(1);
  }, measured(3000));

  // (on the lattice one of two sixes is bent in at the atom beside the one they share; a five there is 12 to 20 degrees out, and stays)
  it.each(sizes)("two sixes on %i are drawn so with nothing asked", (n) => {
    const it = drawn(fromSmiles(ringWith(n, pairs[0][1])));
    expect(it.faults).toEqual(NONE);
    regularOutside(it, 2);
  }, measured(3000));
  it("a five and a six on eighteen stay as the lattice has them", () => {
    const it = drawn(fromSmiles(ringWith(18, pairs[1][1])));
    expect(it.faults).toEqual(NONE);
    expect(mostOff(it)).toBeCloseTo(18, 0);
  }, measured(3000));

  // (a six and a seven fused on neighbouring sides, and further round a chain of three run through, each sharing an atom with the next:
  //  three corners off the lattice, so that a walk on it ends far from its start. On the lattice the six and the seven lie over each other)
  const chain = (n: number, k: number) => ringWith(n, [{ at: 1, kind: "fused", k: 6 }, { at: 2, kind: "fused", k }, { at: 8, kind: "through", k: 6 }, { at: 10, kind: "through", k: 5 }, { at: 12, kind: "through", k: 5 }]);
  it.each([
    [17, 7],
    [18, 6],
    [18, 7],
    [19, 7],
    [20, 7],
    [22, 7],
    [24, 7],
  ])("five small rings on one of %i, a six and a %i on neighbouring sides, drawn with nothing asked: none over another", (n, k) => {
    const it = drawn(fromSmiles(chain(n, k)));
    expect(it.faults).toEqual(NONE);
    regularOutside(it, 5);
  }, measured(6000));

  // (natural products: PubChem's structures)
  it.each([
    ["13-desmethyl spirolide C, its six and its imine's seven", "CC1CC23CCC(=C(C2/C=C(\\C(CC4CCC5(O4)CCC6(O5)C(CCC(O6)CC(=C)CCCC3=NCC1C)(C)O)O)/C)C)C7C=C(C(=O)O7)C"],
    ["aplysiatoxin", "C[C@@H]1CC([C@@]23C[C@@H]([C@@H]([C@H](O2)[C@@H](C)CC[C@@H](C4=C(C=CC(=C4)O)Br)OC)C)OC(=O)C[C@@H](OC(=O)C[C@@]1(O3)O)[C@@H](C)O)(C)C"],
    ["goniodomin A", "CC1CCOC(C1C)(C2/C=C\\CC(C(C(=C)C3CCC(O3)C4C=CCC(O4)C5CCC(=C)C6(O5)CC(C(=C)C(O6)C7C(CC(=C)C(O7)C(=O)O2)O)C)O)O)O"],
    ["spongistatin 1, two such atoms in its ring of thirty-two", "C[C@H]1[C@H]2CCC/C=C\\[C@H]3C[C@@H](C[C@]4(O3)C[C@H](C[C@H](O4)CC(=O)[C@H]([C@H]([C@@H](C(=C)C[C@H]5C[C@](C[C@]6(O5)C[C@H](C[C@@H](O6)CC(=O)O[C@@H]7[C@H]([C@H]([C@@H]([C@](O2)(C[C@@H]1O)O)O)O[C@@H]([C@H]7O)CC(=C)C[C@@H](/C=C/C(=C)Cl)O)C)OC(=O)C)(C)O)C)OC(=O)C)C)OC)O"],
  ])("%s: no ring bent in or over another, every centre and double bond as given", (_name, smiles) => {
    const input = fromSmiles(smiles);
    const it = drawn(input);
    expect(it.faults).toEqual(NONE);
    expect(notAsGiven(input, it.d)).toEqual([]);
  }, measured(20000));

  it("the same drawing in other orders of the atoms", () => {
    const g = fromSmiles(ringWith(18, pairs[0][1]));
    const seen = asSeen(g, layout2D(g));
    for (const seed of SHUFFLE_SEEDS.slice(0, 4)) {
      const other = shuffled(g, seed);
      expect(asSeen(other, layout2D(other))).toBe(seen);
    }
  }, measured(6000));
});

describe("when a large ring gives", () => {
  // The rings the lattice draws with a fault, each closed whole from its corners held: odd ones, and one of twenty-two whose double
  // bonds leave its corners no other way
  it.each([
    ["two sixes run through two atoms apart on fifteen, one bent in", 2, ringWith(15, [{ at: 1, kind: "through", k: 6 }, { at: 6, kind: "through", k: 6 }])],
    ["a five and a six fused in a lactone of fifteen with a double bond, an atom on another", 2, "C1(=O)OCCC/C=C/CC2C(CCC2)C3C(CCCC3)CCC1"],
    ["a six fused in a lactone of seventeen with two double bonds, an atom on another", 1, "C1(=O)OCCC(OC)C(OC)CC2C(CCCC2)/C=C\\CC/C=C\\CC1"],
    ["a five fused and two sixes run through in a lactone of twenty-two, a double bond turned", 3, "C1(=O)O/C=C\\C2C(CCC2)CC3OC(CCC3)C(=O)C(C)C4OC(CCC4)/C=C\\C(O)CC(C)C(=O)C1"],
  ])("where the drawing has a fault without: %s", (_name, count, smiles) => {
    const it = drawn(fromSmiles(smiles));
    expect(it.faults).toEqual(NONE);
    regularOutside(it, count);
  }, measured(4500));

  // (a five run through at a corner of the lattice has 120 degrees there for its 108; at the most, on thirteen, 19 out)
  it.each([
    [13, 19],
    [14, 12],
    [15, 14.1],
    [16, 12],
    [22, 12],
  ])("not where it has none: a five that a ring of %i runs through stays %f degrees out of shape", (n, off) => {
    const smiles = ringWith(n, [{ at: 1, kind: "through", k: 5 }]);
    const it = drawn(fromSmiles(smiles));
    expect(it.faults).toEqual(NONE);
    expect(mostOff(it)).toBeCloseTo(off, 0);
    expect(mostOff(drawn(giving(smiles)))).toBeLessThan(1);
  }, measured(3000));

  // (natural products: PubChem's structures)
  it.each([
    ["cepharanthine, an atom on another", "CN1CCC2=CC3=C(C4=C2[C@@H]1CC5=CC=C(C=C5)OC6=C(C=CC(=C6)C[C@@H]7C8=CC(=C(C=C8CCN7C)OC)O4)OC)OCO3"],
    ["chivosazol A, two double bonds turned", "C[C@H]1/C=C\\C=C\\C=C\\[C@@H](C[C@H]([C@H](C2=NC(=CO2)/C=C/C=C\\[C@@H]([C@@H](/C=C(/C=C\\C=C\\C=C/C(=O)O[C@@H]1[C@@H](C)[C@H](C[C@@H](C)O)O)\\C)C)O[C@@H]3[C@@H]([C@H]([C@@H]([C@H](O3)C)O)OC)OC)C)OC)O"],
  ])("where the drawing has a fault without: %s", (_name, smiles) => {
    const input = fromSmiles(smiles);
    const it = drawn(input);
    expect(it.faults).toEqual(NONE);
    expect(notAsGiven(input, it.d)).toEqual([]);
  }, measured(9000));

  // (one kind of drawing tried on the way to it has a centre misread and an atom on another, and put right it was taken for the finished
  // one, its five regular and its groups worse set)
  it("not where the finished drawing has none, whatever was tried on the way: eprinomectin's five 12 degrees out", () => {
    const it = drawn(fromSmiles("C[C@H]1/C=C\\C=C/2\\CO[C@H]3[C@@]2([C@@H](C=C([C@H]3O)C)C(=O)O[C@H]4C[C@@H](C/C=C(\\[C@H]1O[C@H]5C[C@@H]([C@@H]([C@@H](O5)C)O[C@H]6C[C@H]([C@@H]([C@@H](O6)C)NC(=O)C)OC)OC)/C)O[C@]7(C4)C=C[C@@H]([C@H](O7)C(C)C)C)O"));
    expect(it.faults).toEqual(NONE);
    expect(mostOff(it)).toBeCloseTo(12, 1);
  }, measured(9000));

  const smilesOf = (name: string) => [...benchmark.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles!;
  // (tetrodotoxin's rings drawn by their forms make a fault, so whatever holds it is laid out without them: engine.ts `layout2DAfterForms`)
  it("also where the molecule is laid out again without its forms: two pyrans two atoms apart on fifteen, tetrodotoxin beside them", () => {
    const it = drawn(fromSmiles(`C1C%12OC(CCC%12)CCC%13OC(CCC%13)CCCCCC1.${smilesOf("Tetrodotoxin")}`));
    expect(it.faults).toEqual(NONE);
  }, measured(9000));

  // (relatives of halichondrin B, its run longer or shorter between the tetrahydrofuran it goes through, its cage and its ester)
  const relative = (cage: number, furans: number, ester: number) => {
    const made = [["[C@@H]2CC[C@H]3C(=C)", `[C@@H]2${"C".repeat(furans)}[C@H]3C(=C)`], ["(O3)CC[C@]45", `(O3)${"C".repeat(cage)}[C@]45`], ["(O8)CC(=O)O", `(O8)${"C".repeat(ester)}C(=O)O`]];
    return made.reduce((s, [was, is]) => {
      expect(s.split(was).length).toBe(2);
      return s.replace(was, is);
    }, smilesOf("Halichondrin B"));
  };
  /** How far the one five that the large ring runs through is out of shape. */
  const furanOff = (it: ReturnType<typeof drawn>) => {
    const furans = it.small.filter(({ atoms }) => atoms.length === 5 && atoms.filter((a) => it.big.atoms.includes(a)).length === 3 && !it.small.some((r) => r.atoms !== atoms && r.atoms.some((a) => atoms.includes(a))));
    expect(furans.length).toBe(1);
    return mostOff({ ...it, small: furans });
  };

  it("where it takes away a centre misread: three more atoms to the cage, one fewer between the furans, one more to the ester", () => {
    const input = fromSmiles(relative(5, 1, 2));
    const it = drawn(input);
    expect(notAsGiven(input, it.d)).toEqual([]);
    expect(it.faults).toMatchObject({ overlaps: 0, wrongDoubles: 0, misshapenRings: 0 });
  }, measured(9000));

  it("where it takes away an atom on another, a crossing with it: one more atom to the cage, one fewer between the furans, two more to the ester", () => {
    const input = fromSmiles(relative(3, 1, 3));
    const it = drawn(input);
    // (the crossing left is the cage's own)
    expect(it.faults).toMatchObject({ overlaps: 0, crossings: 1, wrongDoubles: 0, misshapenRings: 0 });
    expect(notAsGiven(input, it.d)).toEqual([]);
  }, measured(9000));

  it("not where the fault stays all the same: one fewer atom between the furans, one more to the ester, an atom of the cage on another either way", () => {
    const smiles = relative(2, 1, 2);
    const [it, given] = [drawn(fromSmiles(smiles)), drawn(giving(smiles))];
    expect(it.faults.overlaps).toBe(1);
    expect(given.faults.overlaps).toBe(1);
    expect(furanOff(given)).toBeLessThan(1);
    expect(furanOff(it)).toBeCloseTo(12, 1);
  }, measured(12000));

  it("not where it would trade one fault for another - a crossing for an atom on an atom: one more atom between the furans, two more to the ester", () => {
    const smiles = relative(2, 3, 3);
    // (one of the two crossings is the cage's own)
    expect(drawn(fromSmiles(smiles)).faults).toMatchObject({ overlaps: 0, crossings: 2 });
    expect(drawn(giving(smiles)).faults.overlaps).toBe(1);
  }, measured(12000));

  it("not where only its cage's own bonds cross, as halichondrin B's do: its tetrahydrofuran 12 degrees out, its ring on the lattice", () => {
    const it = drawn(fromSmiles(smilesOf("Halichondrin B")));
    expect(it.faults).toMatchObject({ overlaps: 0, crossings: 1 });
    expect(furanOff(it)).toBeCloseTo(12, 1);
  }, measured(4500));
});

describe("the ways a large ring is tried in", () => {
  const waysOf = (smiles: string) => {
    const mol = perceive(giving(smiles));
    const ring = mol.rings.reduce((p, q) => (q.length > p.length ? q : p));
    return { ring, ways: macrocycleVariants(mol, ring, mol.rings).map(({ shape, at }) => ring.map((_, i) => shape[at(i)])) };
  };
  const counterclockwise = (pts: readonly Point[]) => pts.reduce((s, p, i) => s + p.x * pts[(i + 1) % pts.length].y - pts[(i + 1) % pts.length].x * p.y, 0) > 0;

  it("are each large ring's own in a molecule of two, asked for one after the other and again", () => {
    // (a fourteen and an eighteen joined by a bond, a tetrahydropyran run through in each)
    const [a, b] = [ringWith(14, [{ at: 1, kind: "through", k: 6 }]), ringWith(18, [{ at: 1, kind: "through", k: 6 }])];
    const mol = perceive(giving(`${a}${b}`));
    const large = mol.rings.filter((r) => r.length > 8);
    expect(large.map((r) => r.length).sort((p, q) => p - q)).toEqual([14, 18]);
    const ways = () => large.map((ring) => macrocycleVariants(mol, ring, mol.rings).map(({ shape }) => shape));
    const first = ways();
    first.forEach((shapes, i) => {
      expect(shapes.length).toBeGreaterThan(0);
      for (const shape of shapes) expect(shape.length).toBe(large[i].length);
    });
    expect(ways()).toEqual(first);
  });

  it("are left as they were where the small ring is within five degrees of its shape: an odd ring's, bent a little all the way round", () => {
    const { ring, ways } = waysOf(ringWith(15, [{ at: 1, kind: "through", k: 6 }]));
    for (const pts of ways) {
      const angles = anglesOf(pts);
      expect(Math.abs(angles[ring.indexOf(2)] - 120)).toBeLessThan(5);
      // (closed again, it would have most of its atoms at 120 degrees and a few bent to 108 or 135)
      expect(angles.filter((a) => Math.abs(a - 120) > 0.5).length).toBeGreaterThan(10);
    }
  });

  it("lie as they did when closed again: round the same way as with a pyran, whose outline is not", () => {
    // (a tetrahydrofuran and a pyran hold the same three corners, the pyran on the lattice)
    const [five, six] = [5, 6].map((k) => waysOf(ringWith(16, [{ at: 1, kind: "through", k }])).ways);
    expect(five.map(counterclockwise)).toEqual(six.map(counterclockwise));
    // (the clockwise ones closed as their mirror images and turned back over)
    expect(six.map(counterclockwise)).toContain(false);
    for (const pts of five) for (const l of sidesOf(pts)) expect(l).toBeCloseTo(1, 5);
  });
});

describe("the angle a large ring takes from the small ones", () => {
  const own = (smiles: string) => {
    const mol = perceive(fromSmiles(smiles));
    const ring = mol.rings.reduce((p, q) => (q.length > p.length ? q : p));
    const at = anglesOwn(ring, mol.rings);
    return at && new Map(ring.flatMap((a, i) => (at[i] === undefined ? [] : [[a, at[i]!] as const])));
  };
  it("is the small ring's own at the middle of three atoms run through, and free elsewhere", () => {
    expect([...own(ringWith(16, [{ at: 1, kind: "through", k: 5 }]))!]).toEqual([[2, 108]]);
    expect([...own(ringWith(16, [{ at: 1, kind: "through", k: 6 }]))!]).toEqual([[2, 120]]);
    expect([...own(ringWith(16, [{ at: 1, kind: "fused", k: 5 }]))!]).toEqual([]);
  });
  it("is what two small rings on neighbouring sides leave at the atom between", () => {
    // (a five on the side 13-21 of a ring of sixteen and a six on its next, 20-21, the two sharing the bond 16-21)
    const at = own("C1CCCCCCCCCCCCC2CCC3CCCC1C23")!;
    expect([...at]).toEqual([[21, 132]]);
  });
  it("is none on a ring too small to hold any", () => {
    expect(own("C1CC2CCCC(O2)CCC1")).toBeNull();
  });
});

describe("a large ring's outline closed again", () => {
  // (a six-fold outline of eighteen: two corners out and one in, six times)
  const turned = (word: string) => [...word].map((c) => c === "+");
  const HEXAGONAL = turned("++-++-++-++-++-++-");
  const free = (): Bend[] => HEXAGONAL.map(() => FREE);

  it("is left on the lattice where nothing asks it to bend", () => {
    const { pts, cost } = closedAgain(HEXAGONAL, free())!;
    expect(cost).toBeCloseTo(0, 6);
    for (const a of anglesOf(pts)) expect(a).toBeCloseTo(120, 4);
  });

  it("takes an angle given exactly and closes with every bond 1, the most of its atoms at 120 degrees", () => {
    const { pts } = closedAgain(HEXAGONAL, free().map((b, i) => (i === 2 ? { best: 108, least: 108, most: 108, gives: 0 } : b)))!;
    for (const l of sidesOf(pts)) expect(l).toBeCloseTo(1, 5);
    const angles = anglesOf(pts);
    expect(angles[2]).toBeCloseTo(108, 4);
    expect(angles.filter((a) => Math.abs(a - 120) > 0.1).length).toBeLessThanOrEqual(5);
  });

  // (the last digits count: a tie elsewhere in a drawing can hang on them)
  it("has the same angles whichever atom it is closed from, to a ten millionth of a degree", () => {
    const outline = turned("++-++-+-++-++-++-+-++-");
    const [n, exactly] = [outline.length, new Map([[4, 108], [9, 108], [12, 130]])];
    const bends = outline.map((_, i): Bend => (exactly.has(i) ? { best: exactly.get(i)!, least: exactly.get(i)!, most: exactly.get(i)!, gives: 0 } : FREE));
    const from = <T,>(all: readonly T[], k: number) => all.map((_, i) => all[(i + k + n) % n]);
    const one = anglesOf(closedAgain(outline, bends)!.pts);
    for (const k of [1, 4, 9]) from(anglesOf(closedAgain(from(outline, k), from(bends, k))!.pts), -k).forEach((a, i) => expect(a).toBeCloseTo(one[i], 7));
  });

  it("closes whole with its corners held, bent within 108 to 135 degrees where the ring is odd", () => {
    const HELD = 1000;
    const out = new Map([[0, true], [1, false], [2, true]]);
    const costs = { atom: (i: number, convex: boolean) => (out.has(i) && out.get(i) !== convex ? HELD : 0), pair: () => 0 };
    const found = closedWhole(Array.from({ length: 15 }, () => FREE), costs, HELD / 2, 3);
    expect(found.length).toBe(3);
    for (const pts of found) {
      for (const l of sidesOf(pts)) expect(l).toBeCloseTo(1, 5);
      const area = pts.reduce((s, p, i) => s + p.x * pts[(i + 1) % 15].y - pts[(i + 1) % 15].x * p.y, 0);
      expect(area).toBeGreaterThan(0);
      const turn = (i: number) => {
        const [p, q, r] = [pts[(i + 14) % 15], pts[i], pts[(i + 1) % 15]];
        return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) > 0;
      };
      for (const [i, o] of out) expect(turn(i)).toBe(o);
    }
    for (const a of anglesOf(found[0])) {
      expect(a).toBeGreaterThan(107);
      expect(a).toBeLessThan(136);
    }
  });
});

describe("a chain of a large ring closed between two atoms placed", () => {
  // (the two ends of a bond a hexagon has been drawn on; the chain of twelve closes a ring of fourteen on its far side)
  const hexagon = Array.from({ length: 6 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 3), y: Math.sin((i * Math.PI) / 3) }));
  const [from, to] = [hexagon[0], hexagon[1]];
  const chain = (bends: Bend[], costs = { atom: () => 0, pair: () => 0 }, besides = () => 0) =>
    ({ from, to, leaves: [from], arrives: [to], side: 1 as const, size: bends.length + 2, costs, never: 500, bends, clear: hexagon.slice(2), besides });
  // (side 1: the ring on the left of the line from `to` to `from`, which is away from the hexagon's middle)
  const twelve = () => Array.from({ length: 12 }, (): Bend => FREE);

  it("lands on both ends exactly, a bond from each, clear of what is placed", () => {
    const { pts } = closedBetween(chain(twelve()), Infinity)!;
    const line = [from, ...pts, to];
    for (let i = 0; i + 1 < line.length; i++) expect(Math.hypot(line[i].x - line[i + 1].x, line[i].y - line[i + 1].y)).toBeCloseTo(1, 5);
    for (const p of pts) for (const q of hexagon.slice(2)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(0.9);
  });

  it("has a bond's way given exactly, or some sixties more, where one is asked for", () => {
    const way = (level?: { i: number; way: number }) => {
      const { pts } = closedBetween({ ...chain(twelve().map((b, i) => (i === 2 ? { best: 108, least: 108, most: 108, gives: 0 } : b))), level }, Infinity)!;
      const [p, q] = [pts[6], pts[7]];
      return (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    };
    const off = (t: number, by: number) => Math.abs(t - by - 60 * Math.round((t - by) / 60));
    for (const by of [0, 10, 25, 47]) expect(off(way({ i: 6, way: by }), by)).toBeLessThan(1e-3);
    // (left to itself, it goes some other way than two of those at least)
    expect([0, 10, 25, 47].filter((by) => off(way(), by) > 1).length).toBeGreaterThanOrEqual(2);
  });

  it("has an angle given exactly, and is refused where it costs as much as one already had", () => {
    const bends = twelve().map((b, i) => (i === 5 ? { best: 108, least: 108, most: 108, gives: 0 } : b));
    const { pts, cost } = closedBetween(chain(bends), Infinity)!;
    expect(angle(pts[4], pts[5], pts[6])).toBeCloseTo(108, 4);
    expect(closedBetween(chain(bends), cost)).toBeNull();
    expect(closedBetween(chain(bends, undefined, () => Infinity), Infinity)).toBeNull();
  });

  it("turns two of the lattice's sixties at an atom two small rings share, and bends few of the others for it", () => {
    const { pts } = closedBetween(chain(twelve().map((b, i) => (i === 5 ? { best: 60, least: 60, most: 60, gives: 0 } : b))), Infinity)!;
    const line = [from, ...pts, to];
    expect(angle(pts[4], pts[5], pts[6])).toBeCloseTo(60, 4);
    for (let i = 0; i + 1 < line.length; i++) expect(Math.hypot(line[i].x - line[i + 1].x, line[i].y - line[i + 1].y)).toBeCloseTo(1, 5);
    const bent = pts.slice(1, -1).filter((p, i) => i + 1 !== 5 && Math.abs(angle(pts[i], p, pts[i + 2]) - 120) > 0.5).length;
    expect(bent).toBeLessThanOrEqual(4);
  });
});
