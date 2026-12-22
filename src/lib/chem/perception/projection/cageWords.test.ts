import { describe, expect, it } from "vitest";
import { measured } from "../../../../testing/timeouts";
import type { DrawnAtom, DrawnBond } from "../stereo/from2d";
import { cageFits } from "./cageFit";
import { freeOfCage, wordToward, type FreeOfCage } from "./cageWords";

// Known answers, from the forms of the rings as every textbook of organic chemistry gives them: adamantane is four chairs, bicyclo[2.2.2]octane
// three boats, twistane twist-boats, norbornane two envelopes over a boat, cubane squares; the six-membered ring of bicyclo[3.2.1]octane is
// a chair with the two-carbon bridge axial on it. Each cage is drawn here straight from its solid, turned to a view, its depth kept.

type V3 = [number, number, number];

/** A cage of single-bonded carbons: how many atoms, its bonds, and the solid it is taken for, turned to a view where no two places are seen together. */
function cage(n: number, bonds: [number, number][], turn: { mirrored?: boolean } = {}): { atoms: DrawnAtom[]; bonds: DrawnBond[] } {
  const degree = Array.from({ length: n }, (_, a) => bonds.filter((b) => b.includes(a)).length);
  const flat = { atoms: degree.map((d): DrawnAtom => ({ x: 0, y: 0, z: 0, el: "C", hs: 4 - d })), bonds: bonds.map(([a, b]): DrawnBond => ({ a, b, order: 1 })) };
  // (asked of the fitter with places that make a frame of three directions, so that it gives the solid itself)
  const spread = flat.atoms.map((a, i) => ({ ...a, x: Math.cos(i * 2.4) * (1 + i), y: Math.sin(i * 2.4) * (1 + i), z: i % 3 }));
  const solid = cageFits(spread, flat.bonds).get(0)!.solid;
  const seen = ([x, y, z]: V3): V3 => {
    const [c, s, C, S] = [Math.cos(0.5), Math.sin(0.5), Math.cos(0.7), Math.sin(0.7)];
    const [u, v, w] = [c * x + s * z, y, c * z - s * x];
    const p: V3 = [u, C * v - S * w, S * v + C * w];
    return turn.mirrored ? [-p[0], p[1], p[2]] : p;
  };
  return {
    atoms: flat.atoms.map((a, i) => {
      const [x, y, z] = seen(solid.get(i)!);
      return { ...a, x, y, z, centre: true };
    }),
    bonds: flat.bonds,
  };
}
type Cage = ReturnType<typeof cage>;

/** The words of an atom's places, in alphabetical order, a place with none as "-". */
const words = (d: Cage, a: number) => (freeOfCage(d.atoms, d.bonds).get(a)?.places ?? []).map((p) => p.word ?? "-").sort();
const every = (d: Cage) => d.atoms.map((_, a) => words(d, a).join(" "));

// C1 to C10 as 0 to 9: the CHs 0, 2, 4, 6
const ADAMANTANE: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [4, 7], [7, 6], [6, 8], [8, 0], [6, 9], [9, 2]];
// bridgeheads 0 and 4; 1, 2, 3 the three-carbon bridge, 5 and 6 the two-carbon one, 7 the one-carbon one
const BICYCLO321: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0], [0, 7], [7, 4]];
// adamantane with a two-carbon bridge, 0 and 1, between its CHs 2 and 6; the CHs 4 and 8 in both of its chairs, and 10 the CH2 between them
const HOMOADAMANTANE: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0], [6, 7], [7, 8], [8, 9], [9, 2], [8, 10], [10, 4]];
const BICYCLO222: [number, number][] = [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 3], [0, 6], [6, 7], [7, 3]];
const NORBORNANE: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [6, 3]];
const CUBANE: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const TWISTANE: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 2], [5, 0], [4, 8], [8, 9], [9, 7]];

describe("axial and equatorial at the atoms of a cage in perspective", () => {
  it("adamantane: a CH's one place is equatorial to its three chairs; a CH2's are each axial to one chair and equatorial to the other, so neither", () => {
    const d = cage(10, ADAMANTANE);
    for (const ch of [0, 2, 4, 6]) expect(words(d, ch)).toEqual(["equatorial"]);
    for (const ch2 of [1, 3, 5, 7, 8, 9]) expect(words(d, ch2)).toEqual(["-", "-"]);
  });

  it("bicyclo[3.2.1]octane: the chair's CH2s have one of each, its bridgeheads their place equatorial, the two-carbon bridge neither", () => {
    const d = cage(8, BICYCLO321);
    for (const ch2 of [1, 2, 3, 7]) expect(words(d, ch2)).toEqual(["axial", "equatorial"]);
    for (const bridgehead of [0, 4]) expect(words(d, bridgehead)).toEqual(["equatorial"]);
    for (const bridge of [5, 6]) expect(words(d, bridge)).toEqual(["-", "-"]);
  });

  it("homoadamantane: its two chairs, opened by the longer bridge, are named as adamantane's, and the bridge's atoms, in no ring of six, neither", () => {
    const d = cage(11, HOMOADAMANTANE);
    for (const ch of [2, 4, 6, 8]) expect(words(d, ch)).toEqual(["equatorial"]);
    for (const ch2 of [3, 5, 7, 9]) expect(words(d, ch2)).toEqual(["axial", "equatorial"]);
    for (const none of [0, 1, 10]) expect(words(d, none)).toEqual(["-", "-"]);
  }, measured(600));

  it("says nothing of a boat's atoms, a twist-boat's, or those of rings of four and five", () => {
    for (const d of [cage(8, BICYCLO222), cage(7, NORBORNANE), cage(8, CUBANE), cage(10, TWISTANE)]) {
      expect(freeOfCage(d.atoms, d.bonds).size).toBe(d.atoms.length);
      expect(every(d).join("")).not.toMatch(/axial|equatorial/);
    }
  }, measured(380));

  it("says the same of the mirror image of the drawing", () => {
    expect(every(cage(10, ADAMANTANE, { mirrored: true }))).toEqual(every(cage(10, ADAMANTANE)));
    expect(every(cage(8, BICYCLO321, { mirrored: true }))).toEqual(every(cage(8, BICYCLO321)));
  });

  it("says nothing at an atom of a double bond, at a full one, or where a wedge states the configuration", () => {
    const d = cage(8, BICYCLO321);
    // (an O double-bonded to C3, the middle of the three-carbon bridge: the chair stays one, and its CH2s beside it keep their words)
    const O = { x: d.atoms[2].x + 1, y: d.atoms[2].y, hs: 0, el: "O" };
    const ketone = { atoms: [...d.atoms.map((a, i) => (i === 2 ? { ...a, hs: 0 } : a)), O], bonds: [...d.bonds, { a: 2, b: 8, order: 2 }] };
    expect(words(ketone, 2)).toEqual([]);
    expect(words(ketone, 1)).toEqual(["axial", "equatorial"]);
    const full = { atoms: [...d.atoms, { ...O, el: "F" }, { ...O, el: "F", y: O.y + 1 }], bonds: [...d.bonds, { a: 2, b: 8, order: 1 }, { a: 2, b: 9, order: 1 }] };
    expect(words(full, 2)).toEqual([]);
    const wedged = { atoms: d.atoms, bonds: d.bonds.map((b, i) => (i === 1 ? { ...b, wedge: { narrow: 2, stereo: "down" as const } } : b)) };
    expect(words(wedged, 2)).toEqual([]);
    expect(words(wedged, 1)).toEqual(["axial", "equatorial"]);
  });

  it("says nothing of a chair drawn as a boat, its flap on the other side; against the chair, that solid says nothing of its atoms", () => {
    const d = cage(8, BICYCLO321);
    // (C3 moved through the plane of C2, C4, C1 and C5: the ring drawn as a boat)
    const [p, q] = [d.atoms[1], d.atoms[3]];
    const [r, s] = [d.atoms[0], d.atoms[4]];
    const over = (k: "x" | "y" | "z") => 0.75 * (p[k]! + q[k]!) - 0.25 * (r[k]! + s[k]!);
    const flap = d.atoms[2];
    const boat = { ...d, atoms: d.atoms.map((a, i) => (i === 2 ? { ...a, x: 2 * over("x") - flap.x, y: 2 * over("y") - flap.y, z: 2 * over("z") - flap.z! } : a)) };
    // (the solid it is read against holds the centres as drawn: a boat there, whose places have no word)
    expect(every(boat)).toEqual(["-", "- -", "- -", "- -", "-", "- -", "- -", "- -"]);
    const free = freeOfCage(boat.atoms, boat.bonds, cageFits(boat.atoms, boat.bonds));
    for (const inChair of [0, 1, 2, 3, 4, 7]) expect(free.has(inChair)).toBe(false);
    for (const bridge of [5, 6]) expect(free.get(bridge)!.places.map((p) => p.word)).toEqual([null, null]);
  });

  it("has nothing to say of a drawing with no depth", () => {
    const d = cage(8, BICYCLO321);
    expect(freeOfCage(d.atoms.map(({ z: _z, ...a }) => a), d.bonds).size).toBe(0);
    expect(freeOfCage(d.atoms.map((a, i) => (i === 5 ? { ...a, z: undefined } : a)), d.bonds).size).toBe(0);
  });
});

describe("the place a bond drawn out of a cage's atom takes", () => {
  const at = (deg: number, length = 1) => ({ x: length * Math.cos((deg * Math.PI) / 180), y: length * Math.sin((deg * Math.PI) / 180) });
  const free = (groups: number[] = [], second = 90): FreeOfCage => ({
    places: [
      { way: at(0), word: "equatorial" },
      { way: at(second), word: "axial" },
    ],
    groups: groups.map((g) => at(g)),
  });

  it("is the one seen nearest the way it is drawn, however long either is seen", () => {
    expect(wordToward(free(), at(10, 5))).toBe("equatorial");
    expect(wordToward(free(), at(100, 0.2))).toBe("axial");
    expect(wordToward(free(), at(-120))).toBe("equatorial");
    expect(wordToward(free(), at(-150))).toBe("axial");
  });

  it("is neither about half way between the two, nor where they are seen close together", () => {
    for (const between of [45, 35, 55, -135]) expect(wordToward(free(), at(between))).toBeNull();
    expect(wordToward(free(), at(30))).toBe("equatorial");
    expect(wordToward(free(), at(60))).toBe("axial");
    for (let deg = 0; deg < 360; deg += 10) expect(wordToward(free([], 20), at(deg))).toBeNull();
  });

  it("is the one the group already there leaves", () => {
    expect(wordToward(free([85]), at(0))).toBe("equatorial");
    // (led onto the place the group holds: the two of them the way that fits both, or neither)
    expect(wordToward(free([5]), at(80))).toBe("axial");
    expect(wordToward(free([0]), at(0))).toBeNull();
    // (a group drawn at -30 is on the place at 0, though the bond led to 40 is nearer it than the other)
    expect(wordToward(free([-30]), at(40))).toBe("axial");
  });

  it("is an atom's only place, however it is led; none once a group is on it, or where it has none", () => {
    const one: FreeOfCage = { places: [{ way: at(0), word: "equatorial" }], groups: [] };
    for (const deg of [0, 90, 180]) expect(wordToward(one, at(deg))).toBe("equatorial");
    expect(wordToward({ ...one, groups: [at(0)] }, at(0))).toBeNull();
    expect(wordToward({ places: [], groups: [] }, at(0))).toBeNull();
  });
});

describe("a cage in perspective, fitted by the core", () => {
  it("gives the solid it is drawn from: every atom lands where it is drawn", () => {
    for (const d of [cage(10, ADAMANTANE), cage(8, BICYCLO321), cage(8, BICYCLO222), cage(8, CUBANE)]) {
      const fits = cageFits(d.atoms, d.bonds);
      expect(fits.size).toBe(d.atoms.length);
      expect(Math.sqrt(fits.get(0)!.miss)).toBeLessThan(1e-9);
    }
  });

  it("fits none to a decalin or a lone chair, which have no one solid or need none", () => {
    const hexagon = (from: number): [number, number][] => [0, 1, 2, 3, 4, 5].map((k) => [from + k, from + ((k + 1) % 6)]);
    const placed = (n: number, bonds: [number, number][]) => ({ atoms: Array.from({ length: n }, (_, i): DrawnAtom => ({ x: Math.cos(i), y: Math.sin(i), z: i % 2, el: "C", hs: 2 })), bonds: bonds.map(([a, b]): DrawnBond => ({ a, b, order: 1 })) });
    const lone = placed(6, hexagon(0));
    const decalin = placed(10, [...hexagon(0), [0, 6], [6, 7], [7, 8], [8, 9], [9, 1]]);
    expect(cageFits(lone.atoms, lone.bonds).size).toBe(0);
    expect(cageFits(decalin.atoms, decalin.bonds).size).toBe(0);
  });
});
