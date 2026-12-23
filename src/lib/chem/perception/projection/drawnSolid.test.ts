import { describe, expect, it } from "vitest";
import { drawnSolid, type DrawnSolid } from "./drawnSolid";

// Known answers, by the solids themselves: adamantane is a piece of diamond, every bond one long and every angle tetrahedral; so are its kin with
// no strain, bicyclo[2.2.2]octane three boats round one axis; cubane is a cube. Each is pulled out of shape by a linear map - what a drawing in
// perspective does, turned, squeezed, its depth another scale - and must come back as the solid it was: its lengths, its angles and its hand.

type V3 = [number, number, number];
type Cage = { at: V3[]; bonds: [number, number][] };

const r3 = Math.sqrt(3);
const bondsOf = (at: V3[]): [number, number][] =>
  at.flatMap((p, i) => at.slice(i + 1).flatMap((q, k): [number, number][] => (Math.abs(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) - 1) < 1e-6 ? [[i, i + 1 + k]] : [])));
const caged = (at: V3[]): Cage => ({ at, bonds: bondsOf(at) });

// (diamond's own places: the four CH at the corners of a tetrahedron, the six CH2 on the axes)
const ADAMANTANE = caged([
  ...([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] as V3[]),
  ...([[2, 0, 0], [-2, 0, 0], [0, 2, 0], [0, -2, 0], [0, 0, 2], [0, 0, -2]] as V3[]),
].map((p) => p.map((x) => x / r3) as V3));
const out = Math.sqrt(8) / 3;
const about = (k: number, z: number): V3 => [out * Math.cos((2 * Math.PI * k) / 3), out * Math.sin((2 * Math.PI * k) / 3), z];
const OCTANE222 = caged([[0, 0, 0], [0, 0, 5 / 3], ...[0, 1, 2].flatMap((k) => [about(k, 1 / 3), about(k, 4 / 3)])]);
const CUBANE = caged([0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z): V3 => [x, y, z]))));

/** Linear maps as a drawing has them: turned, squeezed along ways of their own, the depth on another scale; the last its mirror image. */
const MAPS: V3[][] = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[14, 3, -5], [2, 9, 6], [-4, 7, 11]],
  [[30, -8, 4], [12, 11, 9], [-20, 5, 3]],
  [[-14, -3, 5], [2, 9, 6], [-4, 7, 11]],
];
const by = (m: V3[], v: V3): V3 => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as V3;
const less = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const long = (v: V3) => Math.hypot(...v);
const dot = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const volume = (p: V3, q: V3, r: V3) => p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0]);

const drawn = (cage: Cage, map: V3[], from: V3 = [70, -40, 5]) => new Map(cage.at.map((p, i): [number, V3] => [i, by(map, p).map((x, k) => x + from[k]) as V3]));
const read = (cage: Cage, map: V3[], flat: (a: number) => boolean = () => false): DrawnSolid => drawnSolid(drawn(cage, map), cage.bonds, flat)!;
const angle = (s: DrawnSolid, p: number, at: number, q: number) => {
  const [u, v] = [less(s.solid.get(p)!, s.solid.get(at)!), less(s.solid.get(q)!, s.solid.get(at)!)];
  return (Math.acos(dot(u, v) / (long(u) * long(v))) * 180) / Math.PI;
};

describe("the solid a cage's drawing shows", () => {
  it("adamantane and bicyclo[2.2.2]octane, however pulled: every length of the solid, to the last digits", () => {
    for (const cage of [ADAMANTANE, OCTANE222])
      for (const map of MAPS) {
        const s = read(cage, map);
        cage.at.forEach((p, i) => cage.at.forEach((q, j) => expect(long(less(s.solid.get(i)!, s.solid.get(j)!))).toBeCloseTo(long(less(p, q)), 9)));
      }
  });

  it("the same hand as drawn: the drawing's mirror image gives the solid's", () => {
    const three = (s: DrawnSolid) => volume(...([4, 6, 8].map((k) => less(s.solid.get(k)!, s.solid.get(0)!)) as [V3, V3, V3]));
    const [one, other] = [read(ADAMANTANE, MAPS[1]), read(ADAMANTANE, MAPS[3])];
    expect(Math.abs(three(one))).toBeCloseTo(Math.abs(three(other)), 9);
    expect(Math.sign(three(one))).toBe(-Math.sign(three(other)));
  });

  it("takes a way in the solid to where the drawing has it: each bond onto its own line on the page and its own depth", () => {
    for (const cage of [ADAMANTANE, CUBANE])
      for (const map of MAPS) {
        const at = drawn(cage, map);
        const s = drawnSolid(at, cage.bonds, () => false)!;
        for (const [a, b] of cage.bonds) {
          const w = s.map(less(s.solid.get(b)!, s.solid.get(a)!));
          less(at.get(b)!, at.get(a)!).forEach((x, k) => expect(w[k]).toBeCloseTo(x, 7));
        }
      }
  });

  it("cubane: a cube, its four-membered rings square", () => {
    for (const map of MAPS) {
      const s = read(CUBANE, map);
      expect(angle(s, 1, 0, 2)).toBeCloseTo(90, 7);
      for (const [a, b] of CUBANE.bonds) expect(long(less(s.solid.get(a)!, s.solid.get(b)!))).toBeCloseTo(long(less(s.solid.get(0)!, s.solid.get(1)!)), 9);
    }
  });

  it("prismane: two three-membered rings of 60 degrees, one above the other, the four-membered rings between them square", () => {
    const PRISMANE = caged([0, 1].flatMap((z) => [0, 1, 2].map((k): V3 => [Math.cos((2 * Math.PI * k) / 3) / r3, Math.sin((2 * Math.PI * k) / 3) / r3, z])));
    expect(PRISMANE.bonds).toHaveLength(9);
    for (const map of MAPS) {
      const s = read(PRISMANE, map);
      expect(angle(s, 1, 0, 2)).toBeCloseTo(60, 7);
      expect(angle(s, 1, 0, 3)).toBeCloseTo(90, 7);
      const [side, up] = [[0, 1], [0, 3]].map(([a, b]) => long(less(s.solid.get(a)!, s.solid.get(b)!)));
      expect(Math.abs(side / up - 1)).toBeLessThan(0.01);
    }
  });

  it("norbornane: its one-carbon bridge drawn in to about 95 degrees, its two-carbon bridges' corners about 103, as every textbook has them", () => {
    // (C2v: C1 and C4 on x, C7 above, C2 C3 C5 C6 below; C-C 1.54 to 1.57 A, in units of 1.55)
    const NORBORNANE: Cage = {
      at: ([[-1.13, 0, 0.33], [-0.78, 1.21, -0.54], [0.78, 1.21, -0.54], [1.13, 0, 0.33], [0.78, -1.21, -0.54], [-0.78, -1.21, -0.54], [0, 0, 1.38]] as V3[]).map((p) => p.map((x) => x / 1.55) as V3),
      bonds: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [3, 6]],
    };
    for (const map of MAPS) {
      const s = read(NORBORNANE, map);
      expect(Math.abs(angle(s, 0, 6, 3) - 95)).toBeLessThan(3);
      expect(Math.abs(angle(s, 0, 1, 2) - 103)).toBeLessThan(3);
      // (and every length of it: 0.04 of a bond off in the mean square at the most)
      const off = NORBORNANE.at.flatMap((p, i) => NORBORNANE.at.slice(i + 1).map((q, k) => long(less(s.solid.get(i)!, s.solid.get(i + 1 + k)!)) - long(less(p, q))));
      expect(Math.hypot(...off) / Math.sqrt(off.length)).toBeLessThan(0.04);
    }
  });

  it("opens the corner at a double bond's end", () => {
    const at = 4;
    const [p, q] = ADAMANTANE.bonds.flatMap(([a, b]) => (a === at ? [b] : b === at ? [a] : []));
    expect(angle(read(ADAMANTANE, MAPS[1], (a) => a === at), p, at, q)).toBeGreaterThan(angle(read(ADAMANTANE, MAPS[1]), p, at, q) + 1);
  });

  it("is none where the drawing shows none: every atom at one depth, all on a slanting plane, all in one place", () => {
    const flat = (z: (p: V3) => number) => new Map(ADAMANTANE.at.map((p, i): [number, V3] => [i, [p[0] + 0.3 * p[2], p[1] - 0.4 * p[2], z(p)]]));
    expect(drawnSolid(flat(() => 0), ADAMANTANE.bonds, () => false)).toBeNull();
    expect(drawnSolid(flat((p) => 0.5 * (p[0] + 0.3 * p[2]) - 2 * (p[1] - 0.4 * p[2])), ADAMANTANE.bonds, () => false)).toBeNull();
    expect(drawnSolid(new Map(ADAMANTANE.at.map((_, i) => [i, [1, 2, 3] as V3])), ADAMANTANE.bonds, () => false)).toBeNull();
    // (a hundred planes: on none does what the figures leave over by their rounding pass for a depth)
    for (let k = 0; k < 100; k++) expect(drawnSolid(flat((p) => Math.sin(k) * 3 * (p[0] + 0.3 * p[2]) + Math.cos(k * 1.7) * 2 * (p[1] - 0.4 * p[2]) + k / 7), ADAMANTANE.bonds, () => false), `plane ${k}`).toBeNull();
  });

  it("is none where no measure of length fits what is drawn: the ten atoms put down anywhere", () => {
    const anywhere: V3[] = [[4, 4, 0], [0, 4, 0], [2, 4, 4], [2, 4, 3], [3, 2, 1], [0, 1, 0], [0, 1, 2], [4, 0, 2], [0, 0, 3], [0, 4, 3]];
    expect(drawnSolid(new Map(anywhere.map((p, i) => [i, p])), ADAMANTANE.bonds, () => false)).toBeNull();
  });
});
