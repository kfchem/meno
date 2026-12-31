/** A surface on its way into another (surfaceWay), by shapes whose size at every moment is known: spheres, two that join, an orbital and its negative. */
import { describe, expect, it } from "vitest";
import { coloursOf, isosurface, type MeshGrid, type Vec3 } from "./isosurface";
import { coloursIn, gridsOf, kept, Ways, ways, type Drawn, type Seen, type Shape } from "./surfaceWay";

/** `f` on `n` points a side of a box from -`half` to `half`. */
function gridOf(f: (x: number, y: number, z: number) => number, n = 41, half = 5): MeshGrid {
  const d = (2 * half) / (n - 1);
  const values = new Float32Array(n ** 3);
  let q = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) values[q++] = f(i * d - half, j * d - half, k * d - half);
  return { values, counts: [n, n, n], origin: [-half, -half, -half], axes: [[d, 0, 0], [0, d, 0], [0, 0, d]] };
}
const r = Math.hypot;
const PAIR = { plus: [1, 0.5, 0] as Vec3, minus: [0, 0.5, 1] as Vec3 };
const LOOK: Vec3 = [0, 0, -1];
const waysOf = (grids: Record<string, MeshGrid>, most?: number) => {
  const all = Object.fromEntries(Object.entries(grids).map(([k, g]) => [k, kept(g)]));
  const w = new Ways<string>((g) => all[g], most);
  return (s: Seen<string>) => w.drawn(s, PAIR, LOOK);
};
const at = (grid: string, iso: number, more: Partial<Shape<string>> = {}): Shape<string> => ({ grid, iso, signed: false, ...more });
/** How far its points are from `c`: the least and the most. */
function reach(d: Drawn | null, c: Vec3 = [0, 0, 0]): [number, number] {
  let lo = Infinity;
  let hi = 0;
  for (let i = 0; i < d!.positions.length; i += 3) {
    const q = r(d!.positions[i] - c[0], d!.positions[i + 1] - c[1], d!.positions[i + 2] - c[2]);
    lo = Math.min(lo, q);
    hi = Math.max(hi, q);
  }
  return [lo, hi];
}
function isSphere(d: Drawn | null, radius: number, within = 0.02) {
  const [lo, hi] = reach(d);
  expect(Math.abs(lo - radius)).toBeLessThan(within);
  expect(Math.abs(hi - radius)).toBeLessThan(within);
}
/** How many pieces its triangles make. */
function pieces(d: Drawn | null): number {
  const of = new Map<string, string>();
  const root = (k: string): string => (of.get(k) === k ? k : root(of.get(k)!));
  const p = d!.positions;
  for (let t = 0; t < p.length; t += 9) {
    const [a, b, c] = [0, 3, 6].map((o) => [0, 1, 2].map((x) => Math.round(p[t + o + x] * 1e4)).join());
    for (const k of [a, b, c]) if (!of.has(k)) of.set(k, k);
    of.set(root(b), root(a));
    of.set(root(c), root(a));
  }
  return [...of.keys()].filter((k) => of.get(k) === k).length;
}
const falls = gridOf((x, y, z) => Math.exp(-r(x, y, z)));

describe("a surface on its way", () => {
  it("to another value goes through the grid's own surfaces between: where the values fall by as many times each step, by as much each step", () => {
    const drawn = waysOf({ falls });
    for (const e of [0.25, 0.5, 0.75]) {
      const d = drawn({ was: at("falls", Math.exp(-1.5)), is: at("falls", Math.exp(-3.5)), e });
      isSphere(d, 1.5 + 2 * e);
      expect(d!.iso).toBeCloseTo(Math.exp(-1.5 - 2 * e), 6);
    }
  });

  it("from nothing grows from a small one, a fifth of the way from the grid's greatest value, and back to it", () => {
    const drawn = waysOf({ falls });
    const start = 0.6;
    for (const e of [0.2, 0.6]) {
      isSphere(drawn({ was: null, is: at("falls", Math.exp(-3)), e }), start + (3 - start) * e);
      isSphere(drawn({ was: at("falls", Math.exp(-3)), is: null, e }), 3 + (start - 3) * e);
    }
    expect(drawn(null)).toBeNull();
  });

  it("to another grid's is where the two mixed come to 1, each by its own value", () => {
    const drawn = waysOf({ falls, larger: gridOf((x, y, z) => 7 * Math.exp(-r(x, y, z))) });
    const [a, b] = [Math.exp(-1), 7 * Math.exp(-3)];
    for (const e of [0.3, 0.5, 0.8]) isSphere(drawn({ was: at("falls", a), is: at("larger", b), e }), Math.log((1 - e) / a + (7 * e) / b));
  });

  it("joins two spheres where the values between them come to the surface's, and not before", () => {
    // (between two, at 1.5 each side, the values are least at the middle: 2 exp(-1.5))
    const middle = 2 * Math.exp(-1.5);
    const drawn = waysOf({ two: gridOf((x, y, z) => Math.exp(-r(x - 1.5, y, z)) + Math.exp(-r(x + 1.5, y, z)), 61) });
    const [was, is] = [at("two", middle * 1.4), at("two", middle / 1.4)];
    expect([0.1, 0.4, 0.6, 0.9].map((e) => pieces(drawn({ was, is, e })))).toEqual([2, 2, 1, 1]);
  });

  it("takes an orbital into its negative through nothing, step by step: it shrinks, is gone, and grows in the other phase", () => {
    const p = (x: number, y: number, z: number) => x * Math.exp(-r(x, y, z));
    const drawn = waysOf({ p: gridOf(p), minus: gridOf((x, y, z) => -p(x, y, z)) });
    const [was, is] = [at("p", 0.1, { signed: true }), at("minus", 0.1, { signed: true })];
    const far = (e: number) => {
      const d = drawn({ was, is, e });
      // (along x, the positive phase's farthest: where x exp(-x) comes to 0.1 / |1 - 2e|, none past exp(-1))
      let most = 0;
      for (let i = 0; i < 3 * d!.split; i += 3) if (Math.abs(d!.positions[i]) > Math.abs(most)) most = d!.positions[i];
      return most;
    };
    const known = (e: number) => {
      const v = 0.1 / Math.abs(1 - 2 * e);
      if (v >= Math.exp(-1)) return 0;
      let [lo, hi] = [1, 20];
      for (let k = 0; k < 60; k++) if (((lo + hi) / 2) * Math.exp(-(lo + hi) / 2) > v) lo = (lo + hi) / 2;
      else hi = (lo + hi) / 2;
      return e < 0.5 ? lo : -lo;
    };
    for (const e of [0.05, 0.15, 0.25, 0.32]) {
      expect(far(e)).toBeCloseTo(known(e), 1);
      expect(far(1 - e)).toBeCloseTo(known(1 - e), 1);
    }
    for (const e of [0.4, 0.5, 0.6]) expect(drawn({ was, is, e })!.index).toHaveLength(0);
  });

  it("between grids of other boxes and points is worked out where either reaches", () => {
    // (one round -2, the other round 2 on more and closer points, each outside the other's box)
    const near = { ...gridOf((x, y, z) => Math.exp(-r(x, y, z)), 21, 2.5), origin: [-4.5, -2.5, -2.5] as Vec3 };
    const far = { ...gridOf((x, y, z) => Math.exp(-r(x, y, z)), 31, 2.5), origin: [-0.5, -2.5, -2.5] as Vec3 };
    const drawn = waysOf({ near, far });
    const d = drawn({ was: at("near", Math.exp(-1.5)), is: at("far", Math.exp(-1.5)), e: 0.5 });
    expect(pieces(d)).toBe(2);
    // (each alone at half its strength: at exp(-1.5) twice over)
    const xs = Array.from(d!.positions).filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeCloseTo(-2 - (1.5 - Math.log(2)), 1);
    expect(Math.max(...xs)).toBeCloseTo(2 + (1.5 - Math.log(2)), 1);
    expect(pieces(drawn({ was: at("far", Math.exp(-1.5)), is: at("near", Math.exp(-1.5)), e: 0.5 }))).toBe(2);
  });

  it("sets off from another way where that is", () => {
    const drawn = waysOf({ falls, larger: gridOf((x, y, z) => 7 * Math.exp(-r(x, y, z))) });
    const [a, b] = [Math.exp(-1), 7 * Math.exp(-3)];
    const first: Seen<string> = { was: at("falls", a), is: at("larger", b), e: 0.4 };
    isSphere(drawn({ was: first, is: at("falls", a), e: 0.5 }), Math.log(0.5 * (0.6 / a + (0.4 * 7) / b) + 0.5 / a));
    expect(ways({ was: first, is: null, e: 0.5 })).toBe(2);
    expect(gridsOf({ was: first, is: null, e: 0.5 })).toEqual(["falls", "larger"]);
  });

  it("is a picture's own surface at rest, whole; on its way on fewer points where there are many, and the same to a hundredth", () => {
    const fine = gridOf((x, y, z) => Math.exp(-r(x, y, z)), 61);
    const drawn = waysOf({ fine, twice: gridOf((x, y, z) => 2 * Math.exp(-r(x, y, z)), 61) }, 31 ** 3);
    const rest = drawn(at("fine", Math.exp(-3)))!;
    expect(rest.positions).toEqual(isosurface(fine, Math.exp(-3)).positions);
    const way = drawn({ was: at("fine", Math.exp(-3)), is: at("fine", Math.exp(-3.001)), e: 0.5 })!;
    expect(way.index.length).toBeLessThan(rest.index.length / 3);
    isSphere(way, 3, 0.02);
    const mixed = drawn({ was: at("fine", Math.exp(-3)), is: at("twice", 2 * Math.exp(-3)), e: 0.5 })!;
    expect(mixed.index.length).toBeLessThan(rest.index.length / 3);
    isSphere(mixed, 3, 0.02);
  });

  it("draws in, as it goes, by the slope at its surface: a sphere by the logarithm of its smallest over its value", () => {
    const d = waysOf({ falls })(at("falls", Math.exp(-3)))!;
    expect(d.drawsIn).toBeCloseTo(2.4, 1);
  });
});

describe("the colours of a surface on its way", () => {
  const by = gridOf((x) => x);
  const scale = { grid: "by", from: -2, to: 2 };

  it("are its phases', and another grid's, each by its share", () => {
    const drawn = waysOf({ falls, by });
    const was = at("falls", Math.exp(-2));
    const d = drawn({ was, is: { ...was, colour: scale }, e: 0.25 })!;
    const own = coloursOf(d, by, -2, 2);
    d.colours.forEach((c, i) => expect(c).toBeCloseTo(0.75 * PAIR.plus[i % 3] + 0.25 * own[i], 5));
    isSphere(d, 2);
    expect(coloursIn({ was, is: { ...was, colour: scale }, e: 0.25 })).toEqual([{ scale: undefined, share: 0.75 }, { scale, share: 0.25 }]);
    expect(coloursIn({ was: null, is: was, e: 0.25 })).toEqual([{ scale: undefined, share: 1 }]);
    expect(coloursIn({ was: { ...was, colour: scale }, is: { ...was, colour: { ...scale } }, e: 0.25 })).toEqual([{ scale, share: 1 }]);
  });

  it("leave a two-signed grid's negative phase, which a coloured surface has not, to go by its shape", () => {
    const p = gridOf((x, y, z) => x * Math.exp(-r(x, y, z)));
    const drawn = waysOf({ p, by });
    const was = at("p", 0.1, { signed: true });
    const lobes = [0, 0.4, 0.7, 0.9].map((e) => drawn(e ? { was, is: at("p", 0.1, { colour: scale }), e } : was)!);
    const negative = lobes.map((d) => d.index.length - d.split);
    expect(negative[0]).toBe(lobes[0].split);
    expect(negative[1]).toBeLessThan(negative[0]);
    expect(negative[2]).toBeLessThan(negative[1]);
    expect(negative[3]).toBe(0);
    for (const d of lobes) expect(Math.abs(d.split - lobes[0].split)).toBeLessThan(0.1 * lobes[0].split);
  });

  it("are drawn in order for the way it is looked along: the farthest triangle first", () => {
    const d = waysOf({ falls })(at("falls", Math.exp(-2)))!;
    const z = (i: number) => d.positions[3 * d.index[i] + 2];
    expect(z(0)).toBeLessThan(-1.7);
    expect(z(d.index.length - 1)).toBeGreaterThan(1.7);
  });
});
