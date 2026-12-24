import { describe, expect, it } from "vitest";
import { measured } from "../../../../testing/timeouts";
import { fitsRead, type DrawnAtom, type DrawnBond } from "../stereo/from2d";
import { cageFits } from "./cageFit";
import { freeOfCage, groupPlaces, wordToward, type FreeOfCage } from "./cageWords";
import { ringShape } from "./ringShape";

// Known answers, from the forms of the rings as every textbook of organic chemistry gives them: adamantane is four chairs, bicyclo[2.2.2]octane
// three boats, twistane twist-boats, norbornane two envelopes over a boat, cubane squares; the six-membered ring of bicyclo[3.2.1]octane is
// a chair with the two-carbon bridge axial on it. Each cage is drawn here straight from its solid, its depth kept, turned to a view: so that
// one of its chairs lies as a textbook draws a chair, its axis up the page and seen from a little above, or to a view that shows none so.

type V3 = [number, number, number];

const less = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const by = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const times = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const one = (p: V3): V3 => [p[0] / Math.hypot(...p), p[1] / Math.hypot(...p), p[2] / Math.hypot(...p)];
const middle = (ps: V3[]): V3 => [0, 1, 2].map((k) => ps.reduce((m, p) => m + p[k], 0) / ps.length) as V3;

/** The view of a solid in which a ring of it lies: its axis up the page, seen from 20 degrees above, turned 10 degrees about the axis from an atom of it standing right. */
function lyingView(ring: V3[]): (p: V3) => V3 {
  const up = one(less(middle([ring[0], ring[2], ring[4]]), middle([ring[1], ring[3], ring[5]])));
  const out = less(ring[0], middle(ring));
  const right = one(less(out, up.map((u) => u * by(out, up)) as V3));
  const back = times(up, right);
  const [c, s, C, S] = [Math.cos(Math.PI / 18), Math.sin(Math.PI / 18), Math.cos(Math.PI / 9), Math.sin(Math.PI / 9)];
  return (p) => {
    const [r, b, u] = [by(p, right), by(p, back), by(p, up)];
    const [x, away] = [c * r - s * b, s * r + c * b];
    return [x, C * u + S * away, S * u - C * away];
  };
}

/** A cage of single-bonded carbons: how many atoms, its bonds, and the solid it is taken for, turned so that the ring `lying` lies, or to a view that shows no chair lying and no two places together. */
function cage(n: number, bonds: [number, number][], turn: { lying?: number[]; mirrored?: boolean } = {}): { atoms: DrawnAtom[]; bonds: DrawnBond[] } {
  const degree = Array.from({ length: n }, (_, a) => bonds.filter((b) => b.includes(a)).length);
  const flat = { atoms: degree.map((d): DrawnAtom => ({ x: 0, y: 0, z: 0, el: "C", hs: 4 - d })), bonds: bonds.map(([a, b]): DrawnBond => ({ a, b, order: 1 })) };
  // (asked of the fitter with places that make a frame of three directions, so that it gives the solid itself)
  const spread = flat.atoms.map((a, i) => ({ ...a, x: Math.cos(i * 2.4) * (1 + i), y: Math.sin(i * 2.4) * (1 + i), z: i % 3 }));
  const solid = cageFits(spread, flat.bonds).get(0)!.solid;
  const lying = turn.lying && lyingView(turn.lying.map((a) => solid.get(a)!));
  const seen = (at: V3): V3 => {
    if (lying) {
      const p = lying(at);
      return turn.mirrored ? [-p[0], p[1], p[2]] : p;
    }
    const [x, y, z] = at;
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
const CHAIR321 = [0, 1, 2, 3, 4, 7];
// adamantane with a two-carbon bridge, 0 and 1, between its CHs 2 and 6; the CHs 4 and 8 in both of its chairs, and 10 the CH2 between them
const HOMOADAMANTANE: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0], [6, 7], [7, 8], [8, 9], [9, 2], [8, 10], [10, 4]];
// bridgeheads 2 and 6, a chair and a boat in the solid it is taken for, 8 the CH2 both rings share
const BICYCLO331: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [6, 8], [8, 2]];
const BICYCLO222: [number, number][] = [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 3], [0, 6], [6, 7], [7, 3]];
const NORBORNANE: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [6, 3]];
const CUBANE: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const TWISTANE: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 2], [5, 0], [4, 8], [8, 9], [9, 7]];

describe("axial and equatorial at the atoms of a cage in perspective", () => {
  it("adamantane: at a CH of the chair that lies its one place is equatorial, to it and to its other two; a CH2's are each axial to one chair and equatorial to the other, so neither", () => {
    const d = cage(10, ADAMANTANE, { lying: [0, 1, 2, 3, 4, 5] });
    for (const ch of [0, 2, 4]) expect(words(d, ch)).toEqual(["equatorial"]);
    for (const ch2 of [1, 3, 5, 7, 8, 9]) expect(words(d, ch2)).toEqual(["-", "-"]);
    // (the fourth CH, over the chair that lies: its three rings are chairs too, and none of them lies)
    expect(words(d, 6)).toEqual(["-"]);
  });

  it("two adamantanes held together by two hydrogen bonds: each has the places it has alone", () => {
    const d = cage(10, ADAMANTANE, { lying: [0, 1, 2, 3, 4, 5] });
    const n = d.atoms.length;
    const two = {
      atoms: [...d.atoms, ...d.atoms.map((a) => ({ ...a, x: a.x + 8 }))],
      bonds: [
        ...d.bonds,
        ...d.bonds.map((b) => ({ ...b, a: b.a + n, b: b.b + n })),
        { a: 0, b: n + 2, order: 1, hydrogen: true },
        { a: 4, b: n + 6, order: 1, hydrogen: true },
      ],
    };
    expect(every(two)).toEqual([...every(d), ...every(d)]);
    // (read against the solids it is given, where it is given some: with none, nothing is free)
    expect(freeOfCage(two.atoms, two.bonds, new Map()).size).toBe(0);
  });

  it("a hydrogen bond drawn to an atom of a cage from another atom of it is no bond of the cage, and no group: a methyl stands at the place it has without one", () => {
    const d = cage(8, BICYCLO321, { lying: CHAIR321 });
    const led = freeOfCage(d.atoms, d.bonds).get(2)!.places.find((p) => p.word === "equatorial")!.way;
    const methyl = { atoms: [...d.atoms, { x: d.atoms[2].x + led.x, y: d.atoms[2].y + led.y, hs: 3 }], bonds: [...d.bonds, { a: 2, b: 8, order: 1 }] };
    expect(groupPlaces(methyl.atoms, methyl.bonds)(2)).toBe("named");
    const held = [...methyl.bonds, { a: 2, b: 5, order: 1, hydrogen: true }, { a: 2, b: 6, order: 1, hydrogen: true }];
    expect(groupPlaces(methyl.atoms, held)(2)).toBe("named");
  });

  it("says nothing of a chair not drawn as one a chemist knows at sight: the same cages turned so that no chair of theirs lies", () => {
    for (const d of [cage(10, ADAMANTANE), cage(8, BICYCLO321)]) {
      expect(freeOfCage(d.atoms, d.bonds).size).toBe(d.atoms.length);
      expect(every(d).join("")).not.toMatch(/axial|equatorial/);
    }
  });

  it("bicyclo[3.2.1]octane: the chair's CH2s have one of each, its bridgeheads their place equatorial, the two-carbon bridge neither", () => {
    const d = cage(8, BICYCLO321, { lying: CHAIR321 });
    for (const ch2 of [1, 2, 3, 7]) expect(words(d, ch2)).toEqual(["axial", "equatorial"]);
    for (const bridgehead of [0, 4]) expect(words(d, bridgehead)).toEqual(["equatorial"]);
    for (const bridge of [5, 6]) expect(words(d, bridge)).toEqual(["-", "-"]);
  });

  it("homoadamantane: its two chairs, opened by the longer bridge, are named as adamantane's, and the bridge's atoms, in no ring of six, neither", () => {
    for (const [lying, chs, ch2s] of [[[2, 3, 4, 10, 8, 9], [2, 4, 8], [3, 9]], [[6, 5, 4, 10, 8, 7], [6, 4, 8], [5, 7]]]) {
      const d = cage(11, HOMOADAMANTANE, { lying });
      for (const ch of chs) expect(words(d, ch)).toEqual(["equatorial"]);
      for (const ch2 of ch2s) expect(words(d, ch2)).toEqual(["axial", "equatorial"]);
      for (const none of [0, 1, 10]) expect(words(d, none)).toEqual(["-", "-"]);
    }
  }, measured(600));

  it("a chair with a boat fused across it: the words at the CH2s of the chair alone, and nothing where the boat meets it", () => {
    const [chair, boat] = [[0, 1, 2, 8, 6, 7], [2, 3, 4, 5, 6, 8]];
    const d = cage(9, BICYCLO331, { lying: chair });
    const solid = [...new Set(cageFits(d.atoms, d.bonds).values())][0].solid;
    const bondIndex = new Map(d.bonds.map(({ a, b }, i): [string, number] => [a < b ? `${a},${b}` : `${b},${a}`, i]));
    expect([chair, boat].map((ring) => ringShape({ bonds: d.bonds, bondIndex }, ring, (a) => solid.get(a)!).kind)).toEqual(["chair", "boat"]);
    for (const ch2 of [0, 1, 7]) expect(words(d, ch2)).toEqual(["axial", "equatorial"]);
    for (const bridgehead of [2, 6]) expect(words(d, bridgehead)).toEqual(["-"]);
    for (const other of [3, 4, 5, 8]) expect(words(d, other)).toEqual(["-", "-"]);
  });

  it("says nothing of a boat's atoms, a twist-boat's, or those of rings of four and five", () => {
    for (const d of [cage(8, BICYCLO222), cage(7, NORBORNANE), cage(8, CUBANE), cage(10, TWISTANE)]) {
      expect(freeOfCage(d.atoms, d.bonds).size).toBe(d.atoms.length);
      expect(every(d).join("")).not.toMatch(/axial|equatorial/);
    }
  }, measured(380));

  it("says the same of the mirror image of the drawing", () => {
    const lying = [0, 1, 2, 3, 4, 5];
    expect(every(cage(10, ADAMANTANE, { lying, mirrored: true }))).toEqual(every(cage(10, ADAMANTANE, { lying })));
    expect(every(cage(8, BICYCLO321, { lying: CHAIR321, mirrored: true }))).toEqual(every(cage(8, BICYCLO321, { lying: CHAIR321 })));
  });

  it("says nothing at an atom of a double bond, at a full one, or where a wedge states the configuration", () => {
    const d = cage(8, BICYCLO321, { lying: CHAIR321 });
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

  it.each([1, 4])("says the same with a ring closed over the cage by hand, its %i atoms with no depth and first in the list", (n) => {
    const d = cage(8, BICYCLO321, { lying: CHAIR321 });
    const later = Array.from({ length: n }, (_, k): DrawnAtom => ({ x: d.atoms[5].x + 1 + k, y: d.atoms[5].y - k, hs: 2 }));
    const chain: DrawnBond[] = [5 + n, ...later.keys(), 6 + n].flatMap((a, k, all) => (k ? [{ a: all[k - 1], b: a, order: 1 }] : []));
    const closed = { atoms: [...later, ...d.atoms], bonds: [...chain, ...d.bonds.map((b) => ({ ...b, a: b.a + n, b: b.b + n }))] };
    // (each atom of the cage but the two the ring is closed on, which hold a group each)
    for (const c of [0, 1, 2, 3, 4, 7]) expect(words(closed, c + n)).toEqual(words(d, c));
    expect(words(closed, 0)).toEqual([]);
  });

  it("says nothing of a chair drawn as a boat, its flap on the other side: a boat's places have no word", () => {
    const d = cage(8, BICYCLO321, { lying: CHAIR321 });
    // (C3 moved through the plane of C2, C4, C1 and C5: the ring drawn as a boat)
    const [p, q] = [d.atoms[1], d.atoms[3]];
    const [r, s] = [d.atoms[0], d.atoms[4]];
    const over = (k: "x" | "y" | "z") => 0.75 * (p[k]! + q[k]!) - 0.25 * (r[k]! + s[k]!);
    const flap = d.atoms[2];
    const boat = { ...d, atoms: d.atoms.map((a, i) => (i === 2 ? { ...a, x: 2 * over("x") - flap.x, y: 2 * over("y") - flap.y, z: 2 * over("z") - flap.z! } : a)) };
    // (the solid the drawing shows is a boat, whatever the structure's likeliest form)
    expect(every(boat)).toEqual(["-", "- -", "- -", "- -", "-", "- -", "- -", "- -"]);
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

  it("says nothing of a cage whose atoms are put down anywhere: it shows no solid, and nothing is read from a place there", () => {
    const anywhere: V3[] = [[4, 4, 0], [3, 2, 1], [0, 4, 0], [0, 4, 3], [2, 4, 4], [0, 1, 2], [2, 4, 3], [0, 1, 0], [0, 0, 3], [4, 0, 2]];
    const whole = cage(10, ADAMANTANE);
    const strewn = { ...whole, atoms: whole.atoms.map((a, i) => ({ ...a, x: anywhere[i][0], y: anywhere[i][1], z: anywhere[i][2] })) };
    const read = fitsRead(strewn.atoms, strewn.bonds, cageFits);
    expect(read.size).toBe(10);
    expect([...read.values()].every((r) => r.drawn === null)).toBe(true);
    expect(freeOfCage(strewn.atoms, strewn.bonds).size).toBe(0);
  });
});
