import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";
import { measured } from "../../testing/timeouts";
import { closedRound, FREE, type Round } from "./closedRound";
import { layout2D, layoutFlat, measureLaidOut, type Layout2D } from "./engine";
import { perceive, type LayoutInput } from "./perceive";
import { notAsGiven } from "./readBack";
import { roundFromSmall } from "./ringSystem";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";

// A large ring that meets two small rings at an atom - the two sharing a side, one of them on a side of the large ring, the other
// touching it at that atom alone - is closed round from them (ringSystem.ts `roundFromSmall`, closedRound.ts; docs/LAYOUT-2D.md,
// *Macrocycles*). The known answers are geometry's: a regular pentagon and hexagon sharing a side leave 360 - 108 - 120 = 132 degrees
// outside them at an end of it, two hexagons 120, and a ring on the far side closes with every bond 1. Atoms by their index in the
// SMILES.

const smilesOf = (name: string) => [...benchmark.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles!;

const biggest = (rings: readonly number[][]) => rings.reduce((b, r) => (r.length > b.length ? r : b));

/** The angle at `a` between its bonds to `p` and `q`, in degrees. */
function angleAt(d: Pick<Layout2D, "x" | "y">, a: number, p: number, q: number): number {
  const [ux, uy, vx, vy] = [d.x[p] - d.x[a], d.y[p] - d.y[a], d.x[q] - d.x[a], d.y[q] - d.y[a]];
  return (Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) * 180) / Math.PI;
}
const ringAngles = (d: Pick<Layout2D, "x" | "y">, ring: readonly number[]) => ring.map((a, i) => angleAt(d, a, ring[(i - 1 + ring.length) % ring.length], ring[(i + 1) % ring.length]));

/** A drawing and what is asked of it: its rings' bonds over the drawing's bond (the median), its faults. */
function drawn(input: LayoutInput) {
  const d = layout2D(input);
  const mol = perceive(input);
  const lengths = input.bonds.map((b) => Math.hypot(d.x[b.a] - d.x[b.b], d.y[b.a] - d.y[b.b])).sort((p, q) => p - q);
  const L = lengths[lengths.length >> 1];
  const bonds = mol.rings.flatMap((r) => r.map((a, i) => Math.hypot(d.x[a] - d.x[r[(i + 1) % r.length]], d.y[a] - d.y[r[(i + 1) % r.length]]) / L));
  const { overlaps, crossings, clashes, misshapenRings } = measureLaidOut(input, d);
  return { d, mol, L, bonds, faults: { overlaps, crossings, clashes, misshapenRings } };
}
const NONE = { overlaps: 0, crossings: 0, clashes: 0, misshapenRings: 0 };

/** The skeletons: a six-membered ring, a small ring on its side and a ring of 9 to 14 round both; the numbers the ring's sizes. */
const TAIL: Record<number, string> = { 9: "CCC1", 10: "CC=CC1", 11: "CC=CCC1", 12: "CC=CCCC1", 13: "CC=CCCCC1", 14: "CC=CCCCCC1" };
const skeletons: [string, string][] = [
  ...[9, 10, 11, 12, 13, 14].flatMap((n): [string, string][] => [
    [`6/5/${n}, a lactam`, `C1CC=CC2CCCC3CNC(=O)C23${TAIL[n]}`],
    [`6/5/${n}, all carbon`, `C1CC=CC2CCCC3CCCC23${TAIL[n]}`],
  ]),
  ["6/6/10, all carbon", `C1CC=CC2CCCC3CCCCC23${TAIL[10]}`],
  ["6/6/11, all carbon", `C1CC=CC2CCCC3CCCCC23${TAIL[11]}`],
];

describe("a large ring closed round from two small rings it meets at an atom", () => {
  it.each(skeletons)("%s: the small rings regular, the large one round them with every bond the same, no fault", (_name, smiles) => {
    const { d, mol, bonds, faults } = drawn(fromSmiles(smiles));
    expect(faults).toEqual(NONE);
    expect(Math.min(...bonds)).toBeGreaterThan(0.98);
    expect(Math.max(...bonds)).toBeLessThan(1.02);
    const big = biggest(mol.rings);
    const small = mol.rings.filter((r) => r !== big);
    expect(small.length).toBe(2);
    for (const r of small) for (const a of ringAngles(d, r)) expect(Math.abs(a - (180 - 360 / r.length))).toBeLessThan(0.5);
    // where the three meet: the angle left is shared by the large ring and the small one beside it, so the large ring has less than all
    const angles = ringAngles(d, big);
    const meet = big.findIndex((a) => small.every((r) => r.includes(a)));
    const left = 360 - small.reduce((s, r) => s + 180 - 360 / r.length, 0);
    expect(angles[meet]).toBeGreaterThan(55);
    expect(angles[meet]).toBeLessThan(left - 40);
    // and every other atom of it bends within a hexagon's angle and what a chain is still read at
    angles.forEach((a, i) => i !== meet && expect(a).toBeGreaterThan(95));
  }, measured(1200));

  // (PubChem's structure. Which side its phenyl goes hangs on the last digits of the ring: closed less exactly it went to the other, and the drawing read worse by 4)
  it("cytochalasin B: the ring settled to the last digits, its phenyl on the side that reads better", () => {
    const g = fromSmiles("C[C@@H]1CCC[C@H](/C=C/C(=O)O[C@]23[C@@H](/C=C/C1)[C@@H](C(=C)[C@H]([C@H]2[C@@H](NC3=O)CC4=CC=CC=C4)C)O)O");
    const { d, faults } = drawn(g);
    expect(faults).toEqual(NONE);
    expect(measureLaidOut(g, d).score).toBeLessThan(11);
  }, measured(3000));

  it("cytochalasin D: its isoindolone regular, no fault, its centres as given, and the acetate's O and the lactam's clear of each other", () => {
    const g = fromSmiles(smilesOf("Cytochalasin D"));
    const { d, L, bonds, faults } = drawn(g);
    expect(faults).toEqual(NONE);
    expect(Math.min(...bonds)).toBeGreaterThan(0.75);
    expect(Math.max(...bonds)).toBeLessThan(1.33);
    expect(notAsGiven(g, d)).toEqual([]);
    expect(Math.hypot(d.x[20] - d.x[25], d.y[20] - d.y[25]) / L).toBeGreaterThan(0.8);
    // (the two turned apart alike, neither further than 39 degrees off its line)
    expect(measureLaidOut(g, d).bisectorMiss).toBeLessThan(39.5);
  }, measured(1500));

  it("has at 120 degrees what need not bend for it to close", () => {
    const { d, mol } = drawn(fromSmiles(skeletons.find(([name]) => name === "6/5/14, a lactam")![1]));
    expect(ringAngles(d, biggest(mol.rings)).filter((a) => Math.abs(a - 120) < 1).length).toBeGreaterThanOrEqual(5);
  });

  // The same with groups and rings on the large ring, each its own way to go wrong: an OH beside the lactam's C=O; a C=O in the ring; an
  // acetate there with a C=O, an OH and methyls round the ring; a pyran the ring runs through
  it.each([
    ["an OH beside the lactam's C=O", "CC1CC=CC2CCCC3CNC(=O)C23C(O)C=CC(=O)CC1", 0.98, 1.02],
    ["an ester in the ring", "C1CC=CC2CCCC3CNC(=O)C23OC(=O)C=CCCC1", 0.98, 1.02],
    ["an acetate, a ketone, an OH and two methyls", "CC1CC=CC2CCCC3CNC(=O)C23C(OC(C)=O)C=CC(C)(O)C1=O", 0.75, 1.33],
    ["a tetrahydropyran it runs through", "C1CC=CC2CCCC3CNC(=O)C23CC=CC4CCCC(O4)CCC1", 0.98, 1.02],
  ])("with %s: no fault, no bond squeezed or stretched to make room", (_what, smiles, least, most) => {
    const input = fromSmiles(smiles);
    const { d, L, faults } = drawn(input);
    expect(faults).toEqual(NONE);
    const all = input.bonds.map((b) => Math.hypot(d.x[b.a] - d.x[b.b], d.y[b.a] - d.y[b.b]) / L);
    expect(Math.min(...all)).toBeGreaterThan(least);
    expect(Math.max(...all)).toBeLessThan(most);
  }, measured(2000));

  it("is laid with the groups either side of the gap where the rings meet turned apart, each away from the other", () => {
    const mol = perceive(fromSmiles("CC1CC=CC2CCCC3CNC(=O)C23C(O)C=CC(=O)CC1"));
    const at = (el: string, on: number) => mol.neighbours[on].find((b) => mol.el[b] === el && mol.neighbours[b].length === 1)!;
    const meet = mol.neighbours.findIndex((ns) => ns.length === 4);
    const [c, x] = [mol.neighbours[meet].find((a) => at("O", a) != null && mol.neighbours[a].some((b) => mol.el[b] === "N"))!, mol.neighbours[meet].find((a) => at("O", a) != null && !mol.neighbours[a].some((b) => mol.el[b] === "N"))!];
    const { pos, hints } = layoutFlat(mol, mol.systems[0]);
    const [toC, toX] = [hints!.get(c)!.get(at("O", c))!, hints!.get(x)!.get(at("O", x))!];
    expect(Math.hypot(toC.x - pos.get(c)!.x, toC.y - pos.get(c)!.y)).toBeCloseTo(1, 6);
    expect(Math.hypot(toC.x - toX.x, toC.y - toX.y)).toBeGreaterThan(Math.hypot(pos.get(c)!.x - pos.get(x)!.x, pos.get(c)!.y - pos.get(x)!.y) - 0.1);
    expect(Math.hypot(toC.x - toX.x, toC.y - toX.y)).toBeGreaterThan(0.7);
  });

  it("comes out the same in other orders of the atoms", () => {
    const g = fromSmiles(skeletons.find(([name]) => name === "6/5/12, a lactam")![1]);
    const seen = asSeen(g, layout2D(g));
    for (const seed of SHUFFLE_SEEDS.slice(0, 4)) {
      const other = shuffled(g, seed);
      expect(asSeen(other, layout2D(other))).toBe(seen);
    }
  }, measured(3000));

  it("is closed so only where one small ring meets the large one at the shared atom alone", () => {
    const taken = (smiles: string) => {
      const mol = perceive(fromSmiles(smiles));
      return mol.systems.map((sys) => roundFromSmall(mol, sys)).some((r) => r);
    };
    expect(taken(skeletons[0][1])).toBe(true);
    // (two small rings each on a side of the large ring, sharing the atom between; a pyran it runs through; one small ring on a side)
    for (const smiles of [smilesOf("Avermectin B1a"), smilesOf("Ivermectin"), smilesOf("Chlorophyll a"), "C1CCCCC2CCCC(O2)CCCC3CCCCC31", "C1CCCCCCCC2CCCCC12"]) expect(taken(smiles)).toBe(false);
  });
});

describe("a small ring fused on one bond in a system with a large ring", () => {
  it("is not squeezed flat on that bond where the system has two large rings, and is drawn from the one first", () => {
    // (a ring of ten as the skeletons', another ring of ten on its atom 16; 4 to 8 and 12 the ring of six, 8 to 12 the ring of five)
    const { mol, bonds } = drawn(fromSmiles("C1CCCC2CCCC3CCCC23CCCC14CCCCCCCCC4"));
    expect(mol.systems.length).toBe(1);
    expect(mol.systems.map((sys) => roundFromSmall(mol, sys))).toEqual([null]);
    expect(Math.min(...bonds)).toBeGreaterThan(0.75);
    expect(Math.max(...bonds)).toBeLessThan(1.33);
  });
});

describe("a large ring closed from a side of it", () => {
  // (a ring of eleven from a side of a hexagon that a pentagon shares its next side with, nothing asked of its turns)
  const bare = (turned: number, side: 1 | -1): Round => {
    const at = (x: number, y: number) => ({ x: 3 + x * Math.cos(turned) - side * y * Math.sin(turned), y: -2 + x * Math.sin(turned) + side * y * Math.cos(turned) });
    const way = (degrees: number) => at(Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180));
    return {
      size: 11,
      meet: at(0, 0),
      next: at(1, 0),
      side,
      // (the hexagon below the side, its next bond at -120 degrees; the pentagon's beyond that by 108, at -228)
      clear: [way(-120), way(-228)],
      bends: Array.from({ length: 11 }, (_, i) => (i ? FREE : { best: 66, least: 60, most: 78, gives: 2 })),
      costs: { atom: () => 0, pair: () => 0 },
      never: 500,
    };
  };
  const lengthsOf = (pts: readonly { x: number; y: number }[]) => pts.map((p, i) => Math.hypot(p.x - pts[(i + 1) % pts.length].x, p.y - pts[(i + 1) % pts.length].y));

  it("closes exactly, from the side it has, clear of the small rings and of itself", () => {
    const round = bare(0, 1);
    const found = closedRound(round, 4);
    expect(found.length).toBe(4);
    for (const pts of found) {
      expect(pts.length).toBe(11);
      expect(pts[0]).toEqual(round.meet);
      for (const l of lengthsOf(pts)) expect(l).toBeCloseTo(1, 5);
      pts.forEach((p, i) => {
        for (let j = i + 2; j < 11; j++) if (j - i < 10) expect(Math.hypot(p.x - pts[j].x, p.y - pts[j].y)).toBeGreaterThan(0.75);
        if (i > 1) for (const c of round.clear) expect(Math.hypot(p.x - c.x, p.y - c.y)).toBeGreaterThan(0.7);
      });
    }
  });

  it("closes the same wherever the side stands and whichever side of it the ring goes", () => {
    const apart = (pts: readonly { x: number; y: number }[]) => pts.flatMap((p) => pts.map((q) => Math.hypot(p.x - q.x, p.y - q.y).toFixed(4)));
    const as = closedRound(bare(0, 1), 1).map(apart);
    expect(closedRound(bare(0, -1), 1).map(apart)).toEqual(as);
    expect(closedRound(bare(1.234, 1), 1).map(apart)).toEqual(as);
    expect(closedRound(bare(-2.5, -1), 1).map(apart)).toEqual(as);
  });
});
