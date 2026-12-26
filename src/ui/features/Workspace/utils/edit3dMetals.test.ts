import { describe, expect, it } from "vitest";
import { movingAtoms, stereoAfter, valueOf, withValue } from "./edit3d";

const RADIANS = Math.PI / 180;
const flat = (ps: number[][]) => ps.flat();
const bond = (a1: number, a2: number) => ({ a1, a2, order: 1 });
const distance = (xyz: number[], a: number, b: number) => Math.hypot(...[0, 1, 2].map((k) => xyz[3 * a + k] - xyz[3 * b + k]));

describe("the hand of a centre, as an angle or a torsion of it is set", () => {
  /** A carbon and four unlike atoms at a tetrahedron's corners, the first of them with one more beyond. */
  const els = ["C", "C", "F", "Cl", "Br", "O"];
  const places = flat([[0, 0, 0], [0.88, 0.88, 0.88], [-0.78, -0.78, 0.78], [-1.02, 1.02, -1.02], [1.12, -1.12, -1.12], [0.9, 2.3, 0.9]]);
  /** Which way round its four neighbours stand: the volume of the solid they are the corners of. */
  const hand = (xyz: number[]) => {
    const [p, q, r, s] = [1, 2, 3, 4].map((i) => xyz.slice(3 * i, 3 * i + 3));
    const [u, v, w] = [p, q, r].map((x) => x.map((c, k) => c - s[k]));
    return Math.sign(u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]));
  };
  const orders = [[1, 2, 3, 4], [2, 3, 4, 1], [3, 4, 1, 2], [4, 1, 2, 3]];

  it("keeps R through every turn about its bond, and swaps it only where an angle set puts it inside out, whatever order its bonds are in", () => {
    for (const order of orders) {
      const m = { atoms: els.map((el, i) => ({ el, x: places[3 * i], y: places[3 * i + 1], z: places[3 * i + 2] })), bonds: [...order.map((n) => bond(0, n)), bond(1, 5)], stereo: { atoms: { 0: "R" }, bonds: {} } };
      const set = (path: number[], value: number) => {
        const after = withValue(places, path, value, movingAtoms(m, path)!);
        return { after, letter: stereoAfter(m, places, after)!.atoms[0] };
      };
      for (let t = -170; t <= 180; t += 10) {
        expect(set([5, 1, 0, 2], t).letter).toBe("R");
        expect(set([2, 0, 1, 5], t).letter).toBe("R");
      }
      for (const [a, b] of [[1, 2], [2, 3], [3, 4], [4, 1], [1, 3], [2, 4]]) {
        for (let angle = 10; angle <= 170; angle += 10) {
          const { after, letter } = set([a, 0, b], angle);
          expect(letter, `${order} ${a}-0-${b} ${angle}`).toBe(hand(after) === hand(places) ? "R" : "S");
        }
      }
    }
  });
});

describe("a ring bound face-on to a metal", () => {
  /** A half-sandwich: a ring of five over the metal, a methyl's carbon on the ring, two carbonyls under it. */
  const ring = [0, 1, 2, 3, 4].map((k) => [1.2 * Math.cos(72 * k * RADIANS), 1.2 * Math.sin(72 * k * RADIANS), 1.7]);
  const els = ["Fe", "C", "C", "C", "C", "C", "C", "C", "O", "P", "C"];
  const places = flat([[0, 0, 0], ...ring, [2.7, 0, 1.75], [1.2, 0, -1.3], [1.95, 0, -2.1], [-1.4, 1, -1.3], [-3.1, 0.6, -1.5]]);
  const own = [...[1, 2, 3, 4, 5].map((k) => bond(k, (k % 5) + 1)), bond(1, 6), bond(0, 7), bond(7, 8), bond(0, 9), bond(9, 10)];
  const atoms = els.map((el) => ({ el }));
  const ways: [string, Parameters<typeof movingAtoms>[0]][] = [
    ["by a bond to its middle", { atoms, bonds: own, centres: [{ metal: 0, atoms: [1, 2, 3, 4, 5] }] }],
    ["by a bond to each atom", { atoms, bonds: [...own, ...[1, 2, 3, 4, 5].map((k) => bond(0, k))] }],
  ];
  const held = (xyz: number[]) => {
    for (const k of [1, 2, 3, 4, 5]) {
      expect(distance(xyz, 0, k)).toBeCloseTo(distance(places, 0, k), 6);
      expect(distance(xyz, k, (k % 5) + 1)).toBeCloseTo(distance(places, k, (k % 5) + 1), 6);
    }
    expect(distance(xyz, 1, 6)).toBeCloseTo(distance(places, 1, 6), 6);
  };

  it.each(ways)("%s goes with it as a bond of the metal's is turned, and as an angle at the metal is set", (_, m) => {
    // (the metal's side turned about its bond to the phosphorus)
    const torsion = [10, 9, 0, 7];
    const side = movingAtoms(m, torsion)!;
    expect(side).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const turned = withValue(places, torsion, valueOf(places, torsion) > 0 ? -100 : 100, side);
    held(turned);
    const angle = [9, 0, 1];
    const ligand = movingAtoms(m, angle)!;
    expect(ligand).toEqual([1, 2, 3, 4, 5, 6]);
    held(withValue(places, angle, valueOf(places, angle) - 25, ligand));
  });
});
