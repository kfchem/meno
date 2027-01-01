import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { OrbitalPage } from "../../../../lib/chem/orbitals";
import type { Relation } from "../../../../lib/chem/relation";
import { orbitalCatch, orbitalSizeSnapped, orbitalTurnStops, wayToward } from "./orbitalCatch";
import { turnSnapped } from "./selection";

// What an orbital carried over the page catches on, and what its turn and its size by hand stop at (docs/EDITOR-2D.md, *Orbital
// lobes*). Known answers by hand, a bond's length the unit: the reach is 0.4 of it.

const L = NOMINAL_BOND_LENGTH;
type M = Parameters<typeof orbitalCatch>[0];
const model = (at: [number, number][], bonds: [number, number][], more: object = {}): M =>
  ({ atoms: at.map(([x, y], i) => ({ id: i + 1, x: x * L, y: y * L, el: "C", ...more })), bonds: bonds.map(([a, b], i) => ({ id: 101 + i, a, b, order: 1 })) }) as unknown as M;
const p = (x: number, y: number) => ({ x: x * L, y: y * L });
/** Propane's three carbons, the middle one at the page's middle: bonds up to the left and up to the right. */
const [c30, s30] = [Math.cos(Math.PI / 6), 0.5];
const propane = model([[-c30, s30], [0, 0], [c30, s30]], [[1, 2], [2, 3]]);

describe("what an orbital carried over the page catches on", () => {
  it.each(["s", "p", "sp", "sp2", "sp3"] as const)("%s: the nearest atom within 0.4 of a bond, else nothing", (form) => {
    expect(orbitalCatch(propane, form, p(0.05, -0.3))).toEqual({ atom: 2 });
    expect(orbitalCatch(propane, form, p(0, -0.39))).toEqual({ atom: 2 });
    expect(orbitalCatch(propane, form, p(0, -0.41))).toBeNull();
    expect(orbitalCatch(propane, form, p(c30, s30 + 0.2))).toEqual({ atom: 3 });
    expect(orbitalCatch(propane, form, p(3, 3))).toBeNull();
  });

  it("an atom's, near the middle of a bond: the nearer of its two atoms", () => {
    // (a hair past the middle of the bond from 2 to 3, a third of a bond to its side)
    const past = 0.52;
    expect(orbitalCatch(propane, "p", p(past * c30 + 0.33 * 0.5, past * s30 - 0.33 * c30))).toEqual({ atom: 3 });
    expect(orbitalCatch(propane, "p", p(0.48 * c30 + 0.33 * 0.5, 0.48 * s30 - 0.33 * c30))).toEqual({ atom: 2 });
  });

  it.each(["sigma", "pi"] as const)("%s: the nearest bond within 0.4 of a bond of its line; over an atom, the one of its bonds nearest", (form) => {
    expect(orbitalCatch(propane, form, p(0.5 * c30, 0.5 * s30))).toEqual({ bond: 102 });
    expect(orbitalCatch(propane, form, p(0.5 * c30 + 0.39 * 0.5, 0.5 * s30 - 0.39 * c30))).toEqual({ bond: 102 });
    expect(orbitalCatch(propane, form, p(0.5 * c30 + 0.41 * 0.5, 0.5 * s30 - 0.41 * c30))).toBeNull();
    expect(orbitalCatch(propane, form, p(0.05, 0))).toEqual({ bond: 102 });
    expect(orbitalCatch(propane, form, p(-0.05, 0))).toEqual({ bond: 101 });
    // (under the atom, both its bonds as far: the one whose middle is nearer)
    expect(orbitalCatch(propane, form, p(0.05, -0.3))).toEqual({ bond: 102 });
    expect(orbitalCatch(propane, form, p(-0.05, -0.3))).toEqual({ bond: 101 });
    // (whichever comes first in the drawing)
    expect(orbitalCatch({ ...propane, bonds: [...propane.bonds].reverse() }, form, p(0.05, -0.3))).toEqual({ bond: 102 });
  });

  it("a bond's catches on no atom without a bond; nothing on an empty page", () => {
    expect(orbitalCatch(model([[0, 0]], []), "pi", p(0, 0))).toBeNull();
    expect(orbitalCatch(model([[0, 0]], []), "p", p(0, 0))).toEqual({ atom: 1 });
    expect(orbitalCatch(model([], []), "p", p(0, 0))).toBeNull();
  });

  it("reaches as much further as a structure is shown larger", () => {
    const large = model([[0, 0], [2, 0]], [[1, 2]], { magnified: 2 });
    expect(orbitalCatch(large, "p", p(0, -0.79))).toEqual({ atom: 1 });
    expect(orbitalCatch(large, "p", p(0, -0.81))).toBeNull();
  });
});

describe("the stops of a turn by hand", () => {
  // (a carbon with bonds at 7 and 127 degrees, off every step from level)
  const at = (id: number, angle: number, far = 1) => ({ id, el: "C", x: far * L * Math.cos((angle * Math.PI) / 180), y: far * L * Math.sin((angle * Math.PI) / 180) });
  const page: OrbitalPage = { atoms: [at(1, 0, 0), at(2, 7), at(3, 127)] as OrbitalPage["atoms"], bonds: [{ id: 11, a: 1, b: 2 }, { id: 12, a: 1, b: 3 }] };
  const sp2 = (way: number): Relation => ({ id: 1, kind: "orbital", ends: [{ atom: 1 }], shape: { form: "sp2", way } });
  /** The way it is turned to with the pointer at `to`, from `way`. */
  const turnedTo = (r: Relation, to: number, relations: readonly Relation[] = [r], free = false) => {
    const stops = orbitalTurnStops(r, relations, page);
    const way = r.shape!.way!;
    const d = ((((to - way) % 360) + 540) % 360) - 180;
    return Math.round((((way + (turnSnapped((d * Math.PI) / 180, free, stops.from, stops.upright) * 180) / Math.PI) % 360) + 360) % 360 * 1e6) / 1e6;
  };

  it("the way Meno lays it, away from its two bonds, whichever way it pointed", () => {
    // (laid at 247: half-way round between the two)
    for (const from of [247, 200, 31.4]) {
      expect(turnedTo(sp2(from), 246)).toBe(247);
      expect(turnedTo(sp2(from), 249)).toBe(247);
    }
  });
  it("along and across each bond; level and upright; and the steps of 15 degrees from how it is laid, between them", () => {
    expect(turnedTo(sp2(247), 8.5)).toBe(7);
    expect(turnedTo(sp2(247), 99)).toBe(97);
    expect(turnedTo(sp2(247), 305)).toBe(307);
    expect(turnedTo(sp2(247), 359)).toBe(0);
    expect(turnedTo(sp2(247), 91)).toBe(90);
    expect(turnedTo(sp2(247), 230)).toBe(232);
  });
  it("the way an orbital beside it points", () => {
    const p2: Relation = { id: 2, kind: "orbital", ends: [{ atom: 2 }], shape: { form: "p", way: 51 } };
    expect(turnedTo(sp2(247), 50, [sp2(247), p2])).toBe(51);
    expect(turnedTo(sp2(247), 50)).toBe(52);
  });
  it("nowhere, once let go of them", () => {
    expect(turnedTo(sp2(247), 8.5, undefined, true)).toBe(8.5);
  });
  it("free on the page: level, upright and the steps between", () => {
    const free: Relation = { id: 1, kind: "orbital", ends: [], at: { x: 5, y: 5 }, shape: { form: "p", way: 33 } };
    expect(turnedTo(free, 88)).toBe(90);
    expect(turnedTo(free, 37)).toBe(30);
    expect(turnedTo(free, 38)).toBe(45);
  });
});

describe("the size a sizing by hand gives", () => {
  it("the regular one and those beside it near them, else a step of 5 %, freely once let go of them", () => {
    const beside = [1, 1.37];
    expect(orbitalSizeSnapped(1.04, beside, false)).toBe(1);
    expect(orbitalSizeSnapped(0.96, beside, false)).toBe(1);
    expect(orbitalSizeSnapped(1.34, beside, false)).toBe(1.37);
    expect(orbitalSizeSnapped(1.34, [1], false)).toBeCloseTo(1.35, 9);
    expect(orbitalSizeSnapped(1.21, beside, false)).toBeCloseTo(1.2, 9);
    expect(orbitalSizeSnapped(1.0413, beside, true)).toBe(1.0413);
  });
});

it("a pi's first lobe lies across its way, on the left; the others' along it", () => {
  expect(wayToward("pi", 90)).toBe(0);
  expect(wayToward("p", 90)).toBe(90);
  expect(wayToward("sp3", 90)).toBe(90);
  expect(wayToward("sigma", 90)).toBe(90);
});
