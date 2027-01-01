import { describe, expect, it } from "vitest";
import { ASIDE_MOST, endsAside } from "./endsAside";
import { layout2D, type Layout2D } from "./engine";
import { LABEL_CLEARANCE, landingOf } from "./labelsRead";
import type { LayoutInput } from "./perceive";
import { notAsGiven } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";

/** Each place where a bond or a label comes nearer to a label than `by` of the room the page keeps round one. */
const tight = (input: LayoutInput, d: Layout2D, by: number) => [...landingOf(input.atoms, input.bonds, (i) => ({ x: d.x[i], y: d.y[i] }), d, d.reads, by * LABEL_CLEARANCE, undefined, by * LABEL_CLEARANCE)].sort();
/** How far the bond from `on` to `end` leans off upright, in degrees. */
const off = (d: Layout2D, on: number, end: number) => Math.abs((Math.atan2(d.x[end] - d.x[on], Math.abs(d.y[end] - d.y[on])) * 180) / Math.PI);

const TACROLIMUS = "C[C@@H]1C[C@@H]([C@@H]2[C@H](C[C@H]([C@@](O2)(C(=O)C(=O)N3CCCC[C@H]3C(=O)O[C@@H]([C@@H]([C@H](CC(=O)[C@@H](/C=C(/C1)\\C)CC=C)O)C)/C(=C/[C@@H]4CC[C@H]([C@@H](C4)OC)O)/C)O)C)OC)OC";
const PHORBOL = "C[C@@H]1[C@H]([C@@]2([C@@H](C2(C)C)[C@H]3[C@]1([C@@H]4C=C(C(=O)[C@]4(CC(=C3)CO)O)C)O)O)O";
const FORSKOLIN = "CC(=O)O[C@H]1[C@H]([C@@H]2[C@]([C@H](CCC2(C)C)O)([C@@]3([C@@]1(O[C@@](CC3=O)(C)C=C)C)O)C)O";
const BILOBALIDE = "CC(C)(C)[C@@]1(C[C@H]2[C@@]3([C@]14[C@H](C(=O)O[C@H]4OC3=O)O)CC(=O)O2)O";

describe("an OH whose label meets a bond or a label is turned a little off it", () => {
  // (on the page before: tacrolimus's OH stood upright, its H 0.11 of a bond from the wedge of the methyl beside it; phorbol's, 4.3 degrees off upright, as far from a ring's bond)
  it.each([
    ["tacrolimus", TACROLIMUS, 8, 51, 7],
    ["phorbol", PHORBOL, 9, 23, 11.3],
  ])("%s: by seven degrees, twice the room round its label left", (_, smiles, on, end, deg) => {
    const input = fromSmiles(smiles);
    const d = layout2D(input);
    expect(tight(input, d, 2)).toEqual([]);
    expect(off(d, on, end)).toBeCloseTo(deg, 1);
    expect(Math.hypot(d.x[on] - d.x[end], d.y[on] - d.y[end])).toBeCloseTo(1, 6);
    expect(notAsGiven(input, d)).toEqual([]);
    const other = shuffled(input, SHUFFLE_SEEDS[0]);
    expect(asSeen(other, layout2D(other))).toEqual(asSeen(input, d));
  }, 60000);

  it("forskolin: its 9-OH four degrees off the wedge of the methyl beside it, 36 from the ring's bond", () => {
    const input = fromSmiles(FORSKOLIN);
    const d = layout2D(input);
    expect(tight(input, d, 1)).toEqual([]);
    const way = (a: number) => (Math.atan2(d.y[a] - d.y[15], d.x[a] - d.x[15]) * 180) / Math.PI;
    expect(way(26) - way(20)).toBeCloseTo(36, 1);
    expect(notAsGiven(input, d)).toEqual([]);
  }, 60000);

  it("bilobalide: off the H drawn on the same centre", () => {
    const input = fromSmiles(BILOBALIDE);
    const d = layout2D(input);
    expect(tight(input, d, 1)).toEqual([]);
    expect(notAsGiven(input, d)).toEqual([]);
  }, 60000);
});

describe("which group is turned, and how far", () => {
  // (atom 0 with a chain up to its left and another up to its right, and an OH straight down; another molecule's atom, 3 + k, beside the OH)
  const input = (over: Partial<Record<number, object>> = {}, order = 1): LayoutInput => ({
    atoms: [{ el: "C" }, { el: "C" }, { el: "C" }, { el: "O", hs: 1 }, { el: "N", hs: 3 }].map((a, i) => ({ hs: 0, charge: 0, ...a, ...over[i] })),
    bonds: [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }, { a: 0, b: 3, order }],
  } as LayoutInput);
  const laid = (over: Partial<Layout2D> = {}): Layout2D => ({ x: [0, -0.866, 0.866, 0, 0.3], y: [0, 0.5, 0.5, -1, -1], depth: [null, null, null, null, null], solid: [false, false, false, false, false], wedges: [], hydrogens: [], ...over } as Layout2D);
  /** One place, met while the OH and atom 4 lie nearer than `at` bonds, times the room asked for. */
  const near = (at: number) => (d: Layout2D, by: number) => new Set(Math.hypot(d.x[3] - d.x[4], d.y[3] - d.y[4]) < at * by ? ["3~4"] : []);
  const turned = (d: Layout2D) => (Math.atan2(d.x[3], -d.y[3]) * 180) / Math.PI;

  it("by the least angle that gives it twice the room, away from what it meets", () => {
    const d = endsAside(input(), laid(), near(0.31), () => true);
    expect(d.x[4]).toBe(0.3);
    // (0.62 from (0.3, -1): nineteen degrees; the chains stay)
    expect(turned(d)).toBeCloseTo(-19, 6);
    expect([d.x.slice(0, 3), d.y.slice(0, 3)]).toEqual([laid().x.slice(0, 3), laid().y.slice(0, 3)]);
  });

  it("for less room where there is not as much, and not at all past its most", () => {
    expect(turned(endsAside(input(), laid(), near(0.4), () => true))).toBeCloseTo(-18, 6);
    expect(turned(endsAside(input(), laid(), near(0.6), () => true))).toBeCloseTo(-18, 6);
    const none = endsAside(input(), laid(), near(0.7), () => true);
    expect(none.x).toEqual(laid().x);
    expect(ASIDE_MOST).toBe(20);
  });

  it("not where the drawing would be worse for it, or another place come", () => {
    expect(endsAside(input(), laid(), near(0.31), () => false).x).toEqual(laid().x);
    const other = (d: Layout2D, by: number) => new Set([...near(0.31)(d, by), ...(d.x[3] < -0.01 ? ["1/0-3"] : [])]);
    expect(endsAside(input(), laid(), other, () => true).x).toEqual(laid().x);
  });

  it("not on a metal, in depth, bound face-on to a metal, or by a double bond; and less far where a bond stands beside it", () => {
    const of = (i: LayoutInput, l = laid()) => endsAside(i, l, near(0.31), () => true).x;
    expect(of(input({ 0: { el: "Pd" } }))).toEqual(laid().x);
    expect(of(input(), laid({ depth: [0, null, null, null, null] }))).toEqual(laid().x);
    expect(of(input(), laid({ depth: [null, null, null, 0, null] }))).toEqual(laid().x);
    expect(of(input({ 4: { el: "*", pi: [0, 1, 3] } }))).toEqual(laid().x);
    expect(of(input({}, 2))).toEqual(laid().x);
    // (a bond 52 degrees off it to its left: turned nineteen it would stand 33 from it; ten give it half as much room again)
    expect(turned(endsAside(input(), laid({ x: [0, -0.788, 0.866, 0, 0.3], y: [0, -0.616, 0.5, -1, -1] }), near(0.31), () => true))).toBeCloseTo(-10, 6);
  });
});
