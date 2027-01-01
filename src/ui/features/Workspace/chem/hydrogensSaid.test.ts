import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { hydrogenJobsOf, hydrogensSaidOf } from "./hydrogensSaid";
import { cipMarksOf } from "./cipMarks";
import { hydrogensSaidAsked } from "./cipRun";
import { keepsAny, keptFrom, withKept } from "../configuration/kept";
import { readingOf } from "../configuration/changes";

/**
 * Known answers, each worked out by hand from the drawing (y up): the H raised to deuterium ranks third, above the other H and below
 * the atom's two other groups; with the lowest group away from the viewer, the other three running clockwise make the centre R, and
 * the raised H is pro-R (K. R. Hanson, J. Am. Chem. Soc. 1966, 88, 2731-2742).
 */

type Wedge = "up" | "down" | undefined;
const bond = (id: number, a: number, b: number, stereo?: Wedge) => ({ id, a, b, order: 1 as const, ...(stereo ? { stereo } : {}) });

/**
 * Ethanol, its CH2 drawn with both H's: C1 (1) at the middle, its methyl C (2) down left, its O (3) down right, H 4 straight up and
 * H 5 up right - each on a wedge (`up`), a hash (`down`) or flat. `mirror`: drawn turned over left to right.
 */
const ethanol = (w4: Wedge, w5: Wedge, mirror = false): Model => {
  const x = (v: number) => (mirror ? -v : v);
  return {
    atoms: [
      { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
      { id: 2, x: x(-1.3), y: -0.75, r: 0.9, el: "C" },
      { id: 3, x: x(1.3), y: -0.75, r: 0.9, el: "O" },
      { id: 4, x: 0, y: 1.5, r: 0.9, el: "H" },
      { id: 5, x: x(1.3), y: 0.75, r: 0.9, el: "H" },
    ],
    bonds: [bond(11, 1, 2), bond(12, 1, 3), bond(13, 1, 4, w4), bond(14, 1, 5, w5)],
  };
};

/**
 * 3-Methylcyclohexan-1-ol drawn as a hexagon, its C2 (2) at the top and both its H's drawn - H 8 up left, H 9 up right - its C1 (1)
 * down left of C2, a centre, with its OH (7) on a wedge; C3 (3) down right of C2, with its methyl (10).
 */
const cyclohexanol = (w8: Wedge, w9: Wedge, oh: Wedge = "up"): Model => ({
  atoms: [
    { id: 1, x: -1.3, y: -0.75, r: 0.9, el: "C" },
    { id: 2, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 3, x: 1.3, y: -0.75, r: 0.9, el: "C" },
    { id: 4, x: 1.3, y: -2.25, r: 0.9, el: "C" },
    { id: 5, x: 0, y: -3, r: 0.9, el: "C" },
    { id: 6, x: -1.3, y: -2.25, r: 0.9, el: "C" },
    { id: 7, x: -2.6, y: 0, r: 0.9, el: "O" },
    { id: 8, x: -0.5, y: 1.4, r: 0.9, el: "H" },
    { id: 9, x: 0.5, y: 1.4, r: 0.9, el: "H" },
    { id: 10, x: 2.6, y: 0, r: 0.9, el: "C" },
  ],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4), bond(14, 4, 5), bond(15, 5, 6), bond(16, 6, 1), bond(17, 1, 7, oh), bond(18, 2, 8, w8), bond(19, 2, 9, w9), bond(20, 3, 10)],
});

/**
 * Pentane-2,4-diol as a zigzag, its C3 (3) at the top with both H's drawn - H 8 up left, H 9 up right - and both OH's (6 on C2, 7 on
 * C4) on wedges: the meso diol, C2 S and C4 R (worked out below).
 */
const mesoDiol = (w8: Wedge, w9: Wedge): Model => ({
  atoms: [
    { id: 1, x: -2.6, y: 0, r: 0.9, el: "C" },
    { id: 2, x: -1.3, y: -0.75, r: 0.9, el: "C" },
    { id: 3, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 4, x: 1.3, y: -0.75, r: 0.9, el: "C" },
    { id: 5, x: 2.6, y: 0, r: 0.9, el: "C" },
    { id: 6, x: -1.3, y: -2.25, r: 0.9, el: "O" },
    { id: 7, x: 1.3, y: -2.25, r: 0.9, el: "O" },
    { id: 8, x: -0.5, y: 1.4, r: 0.9, el: "H" },
    { id: 9, x: 0.5, y: 1.4, r: 0.9, el: "H" },
  ],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4), bond(14, 4, 5), bond(15, 2, 6, "up"), bond(16, 4, 7, "up"), bond(17, 3, 8, w8), bond(18, 3, 9, w9)],
});

describe("which of the two H's on an atom a drawn H is", () => {
  it("says pro-R of the H on ethanol's CH2 that, raised to deuterium, makes it R - the other pro-S", () => {
    // (H 4 raised: O at -30 degrees, the methyl at 210, D at 90 - clockwise - H 5 on its hash away: R. H 5 raised: O, the methyl,
    //  D at 30 - clockwise - but H 4 on its wedge toward the viewer: S)
    expect(hydrogensSaidOf(ethanol("up", "down"), [4, 5])).toEqual(new Map([[4, "pro-R"], [5, "pro-S"]]));
    expect(hydrogensSaidOf(ethanol("down", "up"), [4, 5])).toEqual(new Map([[4, "pro-S"], [5, "pro-R"]]));
  });

  it("says the other of each where the drawing is turned over", () => {
    expect(hydrogensSaidOf(ethanol("up", "down", true), [4, 5])).toEqual(new Map([[4, "pro-S"], [5, "pro-R"]]));
  });

  it("says it where one H is wedged and the other flat: one wedge tells the two apart", () => {
    expect(hydrogensSaidOf(ethanol("up", undefined), [4, 5])).toEqual(new Map([[4, "pro-R"], [5, "pro-S"]]));
  });

  it("says nothing of two flat H's: the drawing does not tell them apart", () => {
    expect(hydrogensSaidOf(ethanol(undefined, undefined), [4, 5]).size).toBe(0);
  });

  it("says pro-R and pro-S of a ring CH2's H's beside a centre", () => {
    // (C1 a centre: its OH wedged, C2's side and C6's told apart at C3's methyl)
    const drawn = cyclohexanol("up", "down");
    expect(cipMarksOf({ ...drawn, atoms: drawn.atoms.map((a) => (a.id === 1 ? { ...a, stereoShown: true as const } : a)) }).centres.get(1)).toMatch(/^[RS]$/);
    // (H 8 raised at C2: C1 (O, C, H) at 210 degrees, C3 (C, C, H) at 330, D at about 110 - anticlockwise - H 9 on its hash away: S)
    const r = hydrogensSaidOf(drawn, [8, 9]);
    expect(r).toEqual(new Map([[8, "pro-S"], [9, "pro-R"]]));
    // (C1's own hand does not rank C1 against C3 there: the same with its OH hashed)
    expect(hydrogensSaidOf(cyclohexanol("up", "down", "down"), [8, 9])).toEqual(r);
  });

  it("says pro-r and pro-s of the H's between two centres alike in all but their hand", () => {
    // (C2: O at 270 degrees, C3 at 30, C1 at 150 - anticlockwise - its H away behind the wedged O: S; C4, its mirror image: R. H 8
    //  raised at C3: C4 (R) before C2 (S) by rule 5, C4 at 330, C2 at 210, D at about 110 - clockwise - H 9 away: r)
    const shown: Model = { ...mesoDiol("up", "down"), atoms: mesoDiol("up", "down").atoms.map((a) => (a.id === 2 || a.id === 4 ? { ...a, stereoShown: true as const } : a)) };
    expect(cipMarksOf(shown).centres).toEqual(new Map([[2, "S"], [4, "R"]]));
    expect(hydrogensSaidOf(mesoDiol("up", "down"), [8, 9])).toEqual(new Map([[8, "pro-r"], [9, "pro-s"]]));
  });

  it("says nothing of an H that is not one of two: a methyl's, or the one H on a centre", () => {
    // (ethanol's methyl drawn with one H on a wedge: two more not drawn)
    const methyl: Model = { ...ethanol(undefined, undefined), atoms: [...ethanol(undefined, undefined).atoms, { id: 6, x: -1.3, y: -2.25, r: 0.9, el: "H" }], bonds: [...ethanol(undefined, undefined).bonds, bond(15, 2, 6, "up")] };
    expect(hydrogensSaidOf(methyl, [6]).size).toBe(0);
    // (butan-2-ol's C2 with its one H drawn on a wedge: a centre already, its H no one of a pair)
    const butanol: Model = {
      atoms: [
        { id: 1, x: -1.3, y: -0.75, r: 0.9, el: "C" },
        { id: 2, x: 0, y: 0, r: 0.9, el: "C" },
        { id: 3, x: 1.3, y: -0.75, r: 0.9, el: "C" },
        { id: 4, x: 2.6, y: 0, r: 0.9, el: "C" },
        { id: 5, x: 0, y: 1.5, r: 0.9, el: "O" },
        { id: 6, x: 0.9, y: 1.1, r: 0.9, el: "H" },
      ],
      bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4), bond(14, 2, 5), bond(15, 2, 6, "up")],
    };
    expect(hydrogensSaidOf(butanol, [6]).size).toBe(0);
  });

  it("says nothing where the atom's two other groups are alike: propane's CH2", () => {
    const propane: Model = { ...ethanol("up", "down"), atoms: ethanol("up", "down").atoms.map((a) => (a.id === 3 ? { ...a, el: "C" } : a)) };
    expect(hydrogensSaidOf(propane, [4, 5]).size).toBe(0);
  });

  it("says it of a drawing that keeps its configuration, as one drawn on the page does: what it keeps of the atom is read again", () => {
    // (kept as the page keeps it after each change - configuration/watch - its CH2 kept as no centre: its two H's alike)
    const drawn = ethanol("up", "down");
    const ids = new Set(drawn.atoms.map((a) => a.id));
    const kept = withKept(drawn, ids, keptFrom(drawn, readingOf(drawn)));
    expect(keepsAny(kept)).toBe(true);
    expect(hydrogensSaidOf(kept, [4, 5])).toEqual(new Map([[4, "pro-R"], [5, "pro-S"]]));
    const ring = cyclohexanol("up", "down");
    const keptRing = withKept(ring, new Set(ring.atoms.map((a) => a.id)), keptFrom(ring, readingOf(ring)));
    expect(keptRing.atoms.find((a) => a.id === 1)?.config).toBeDefined();
    expect(hydrogensSaidOf(keptRing, [8, 9])).toEqual(hydrogensSaidOf(ring, [8, 9]));
  });

  it("is worked out as the page's R and S are, off the drawing's thread where there are workers, here where there are none", async () => {
    expect(await hydrogensSaidAsked(ethanol("up", "down"), [4, 5])).toEqual(new Map([[4, "pro-R"], [5, "pro-S"]]));
    expect((await hydrogensSaidAsked(ethanol("up", "down"), [1])).size).toBe(0);
  });

  it("asks only of plain H's drawn on one bond: not of a carbon, nor of an H with a mass number of its own", () => {
    expect(hydrogenJobsOf(ethanol("up", "down"), [1, 2, 3])).toEqual([]);
    const deuterium: Model = { ...ethanol("up", "down"), atoms: ethanol("up", "down").atoms.map((a) => (a.id === 4 ? { ...a, isotope: 2 } : a)) };
    expect(hydrogenJobsOf(deuterium, [4])).toEqual([]);
    // (with H 4 a D, H 5 is the one H on its atom: a centre already, nothing said of it)
    expect(hydrogensSaidOf(deuterium, [5]).size).toBe(0);
  });
});
