/**
 * What a structure in 3D is made with before any chemistry: the random numbers, the bounds and their smoothing, places from distances,
 * the error and its gradient, the minimiser - each against an answer known without it.
 */
import { describe, expect, it } from "vitest";
import { acrossThree, acrossTwo, smoothedBounds } from "./bounds";
import { largest, placesFrom } from "./embed";
import { errorOf, farthestOut, termsOf, type Volume } from "./errorFunction";
import { minimise } from "./minimise";
import { plainReference, structureOf } from "./plainGeometry.fixtures";
import { philox, streamOf } from "./random";
import { shapeOf } from "./shape";
import { openBounds, setBounds, smooth, type Bounds } from "./smooth";

/** `count` places in `dimensions`, each coordinate drawn within `half` of 0. */
function scattered(count: number, dimensions: number, half: number, seed: number): Float64Array {
  const random = streamOf(seed, 0, 0);
  return new Float64Array(count * dimensions).map(() => half * (2 * random() - 1));
}

const apart = (x: Float64Array, i: number, j: number, D = 3) => Math.sqrt(Array.from({ length: D }, (_, d) => (x[D * i + d] - x[D * j + d]) ** 2).reduce((s, v) => s + v, 0));

/** The bounds of a rigid set of points: every distance its own, both ways. */
function rigid(x: Float64Array): Bounds {
  const b = openBounds(x.length / 3);
  for (let i = 0; i < b.n; i++) for (let j = 0; j < i; j++) setBounds(b, i, j, apart(x, i, j), apart(x, i, j));
  return b;
}

describe("the random numbers", () => {
  // the known answers published with the generator, for the counter and the key all 0, all 1 and the digits of pi
  it.each([
    ["0", [0, 0, 0, 0], [0, 0], [0x6627e8d5, 0xe169c58d, 0xbc57ac4c, 0x9b00dbd8]],
    ["1", [0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff], [0xffffffff, 0xffffffff], [0x408f276d, 0x41c83b0e, 0xa20bc7c6, 0x6d5451fd]],
    ["pi", [0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344], [0xa4093822, 0x299f31d0], [0xd16cfe09, 0x94fdcceb, 0x5001e420, 0x24126ea1]],
  ] as const)("are Philox4x32-10's, of a counter and a key of %s", (_, counter, key, words) => {
    expect(philox(counter, key)).toEqual(words);
  });

  it("are the C++ standard's philox4x32: its 10 000th number, from the seed the standard gives it", () => {
    // (the working draft's [rand.predef]: the last word of the 2500th counter, the key the seed 20111115 and 0)
    expect(philox([2499, 0, 0, 0], [20111115, 0])[3]).toBe(1955073260);
  });

  it("are one stream for each seed, draw and index, spread evenly from 0 to 1", () => {
    const taken = (seed: number, draw: number, index: number) => { const r = streamOf(seed, draw, index); return Array.from({ length: 5 }, r); };
    expect(taken(1, 2, 3)).toEqual(taken(1, 2, 3));
    expect(new Set([taken(1, 2, 3), taken(2, 2, 3), taken(1, 3, 3), taken(1, 2, 4)].flat()).size).toBe(20);
    const r = streamOf(5, 0, 0);
    const many = Array.from({ length: 20_000 }, r);
    // (the mean of 20 000 is within 0.01 of a half: nearly five times its standard deviation, 0.0020)
    expect(Math.abs(many.reduce((s, x) => s + x, 0) / many.length - 0.5)).toBeLessThan(0.01);
    expect(many.every((x) => x >= 0 && x < 1)).toBe(true);
  });
});

describe("the bounds, smoothed", () => {
  it("leave the true distances of a rigid set of points as they are", () => {
    const b = rigid(scattered(12, 3, 4, 1));
    const [lower, upper] = [b.lower.slice(), b.upper.slice()];
    expect(smooth(b)).toBe(true);
    b.lower.forEach((l, k) => expect(l).toBeCloseTo(lower[k], 9));
    b.upper.forEach((u, k) => expect(u).toBeCloseTo(upper[k], 9));
  });

  it("are a triangle's worked by hand", () => {
    // 0-1 from 3 to 4 and 1-2 exactly 1: 0-2 at most 4 + 1, at least 3 - 1
    const b = openBounds(3);
    setBounds(b, 0, 1, 3, 4);
    setBounds(b, 1, 2, 1, 1);
    expect(smooth(b)).toBe(true);
    expect([b.lower[2], b.upper[2]]).toEqual([2, 5]);
    // a chain of four, 1 apart at most, its ends 2.5 apart at least: 0-2 at most 2, at least 2.5 - 1
    const c = openBounds(4);
    for (const [i, j] of [[0, 1], [1, 2], [2, 3]]) setBounds(c, i, j, 0, 1);
    setBounds(c, 0, 3, 2.5, Infinity);
    expect(smooth(c)).toBe(true);
    expect([c.lower[2], c.upper[2], c.lower[3], c.upper[3]]).toEqual([1.5, 2, 2.5, 3]);
    // sides of 1, 1 and at least 2.5 are no triangle's
    const none = openBounds(3);
    setBounds(none, 0, 1, 1, 1);
    setBounds(none, 1, 2, 1, 1);
    setBounds(none, 0, 2, 2.5, 9);
    expect(smooth(none)).toBe(false);
  });

  it("are, after one pass, the tightest every triangle gives, as going over all of them till none changes finds", () => {
    const random = streamOf(9, 0, 0);
    for (let round = 0; round < 20; round++) {
      const x = scattered(9, 3, 3, 100 + round);
      const b = openBounds(9);
      // (each pair's own distance inside its bounds, a third of them open: some places fit)
      for (let i = 0; i < 9; i++) for (let j = 0; j < i; j++) if (random() < 0.67) setBounds(b, i, j, apart(x, i, j) * random(), apart(x, i, j) * (1 + random()));
      const slow = { n: 9, lower: b.lower.slice(), upper: b.upper.slice() };
      for (let changed = true; changed; ) {
        changed = false;
        for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) for (let k = 0; k < 9; k++) {
          if (i === j || j === k || i === k) continue;
          const u = slow.upper[i * 9 + k] + slow.upper[k * 9 + j];
          const l = slow.lower[i * 9 + k] - slow.upper[k * 9 + j];
          if (u < slow.upper[i * 9 + j] - 1e-12) { setBounds(slow, i, j, slow.lower[i * 9 + j], u); changed = true; }
          if (l > slow.lower[i * 9 + j] + 1e-12) { setBounds(slow, i, j, l, slow.upper[i * 9 + j]); changed = true; }
        }
      }
      expect(smooth(b)).toBe(true);
      b.lower.forEach((l, k) => expect(l).toBeCloseTo(slow.lower[k], 9));
      b.upper.forEach((u, k) => expect(u).toBeCloseTo(slow.upper[k], 9));
    }
  });

  it.each([8, 12, 20])("let no two atoms of a ring of %i be farther apart than the shorter way round it, stretched", (n) => {
    const s = structureOf(`C1${"C".repeat(n - 2)}C1`);
    const ref = plainReference(s, 0);
    const { bounds } = smoothedBounds(s, shapeOf(s), ref)!;
    // (a chain stretched flat, all its turns trans: two bonds on is one step of the zigzag, an odd one the trans distance of three)
    const [bond, step] = [ref.length(0, 1), acrossTwo(ref.length(0, 1), ref.length(1, 2), ref.angle(0, 1, 2)!)];
    const trans = acrossThree(bond, bond, bond, ref.angle(0, 1, 2)!, ref.angle(0, 1, 2)!, -1);
    const stretched = (k: number) => (k === 1 ? bond : k % 2 ? trans + ((k - 3) / 2) * step : (k / 2) * step);
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) expect(bounds.upper[i * bounds.n + j]).toBeLessThanOrEqual(stretched(Math.min(i - j, n - i + j)) + 1e-9);
  });

  it("across three bonds are the distances of the places they are worked out from", () => {
    const [r, L, s, A, D] = [1.4, 1.5, 1.1, 1.9, 2.1];
    for (const w of [0, 0.7, Math.PI / 2, 2.5, Math.PI]) {
      const [a, d] = [[r * Math.cos(A), r * Math.sin(A), 0], [L - s * Math.cos(D), s * Math.sin(D) * Math.cos(w), s * Math.sin(D) * Math.sin(w)]];
      expect(acrossThree(r, L, s, A, D, Math.cos(w))).toBeCloseTo(Math.hypot(a[0] - d[0], a[1] - d[1], a[2] - d[2]), 12);
    }
  });
});

describe("places from distances", () => {
  const squared = (x: Float64Array, n: number) => new Float64Array(n * n).map((_, k) => apart(x, Math.floor(k / n), k % n) ** 2);
  const cube = Float64Array.from([0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => [k & 1, (k >> 1) & 1, k >> 2]));
  // (a cube's three eigenvalues are equal: one run of the method alone finds one of them)
  it.each([["points anywhere", scattered(15, 3, 4, 2)], ["more points than the method takes steps", scattered(70, 3, 6, 3)], ["a cube", cube]] as const)("are the points themselves, turned or mirrored: %s", (_, x) => {
    const n = x.length / 3;
    const back = placesFrom(squared(x, n), n, 3, streamOf(1, 0, 0));
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) expect(apart(back, i, j)).toBeCloseTo(apart(x, i, j), 7);
  });

  it("come from the largest eigenvalues, equal ones each with a vector of its own", () => {
    const across = [5, -9, 3, 5, 1];
    const m = new Float64Array(25).map((_, k) => (k % 6 ? 0 : across[k / 6]));
    const { values } = largest(m, 5, 3, streamOf(2, 0, 0));
    [5, 5, 3].forEach((v, k) => expect(values[k]).toBeCloseTo(v, 10));
    // (of a matrix of nothing but 0 every vector is one: three square to each other all the same)
    const { values: none, vectors } = largest(new Float64Array(25), 5, 3, streamOf(2, 0, 0));
    expect(none).toEqual([0, 0, 0]);
    vectors.forEach((v, p) => vectors.forEach((w, q) => expect(v.reduce((sum, c, k) => sum + c * w[k], 0)).toBeCloseTo(p === q ? 1 : 0, 10)));
  });

  it("have a fourth coordinate of their own where the distances give none", () => {
    const back = placesFrom(squared(cube, 8), 8, 4, streamOf(1, 0, 0));
    const fourth = Array.from({ length: 8 }, (_, i) => Math.abs(back[4 * i + 3]));
    expect(Math.max(...fourth)).toBeGreaterThan(0.01);
    expect(Math.max(...fourth)).toBeLessThanOrEqual(0.2);
  });
});

describe("the error", () => {
  const volumes: Volume[] = [
    { from: 0, three: [1, 2, 3], least: 40, most: Infinity, per: 2 },
    { from: 4, three: [5, 6, 7], least: -Infinity, most: -40, per: 3 },
    { from: 1, three: [3, 5, 7], least: 0, most: 0, per: 1.5 },
  ];
  const bounds = () => {
    const b = openBounds(8);
    const random = streamOf(4, 0, 0);
    for (let i = 0; i < 8; i++) for (let j = 0; j < i; j++) { const l = 1 + 3 * random(); setBounds(b, i, j, l, l + random()); }
    return b;
  };

  it.each([[3, 0], [4, 0], [4, 0.7]] as const)("has the gradient that its own differences give, in %i dimensions, the fourth weighed %f", (D, fourth) => {
    const x = scattered(8, D, 2.5, 6);
    // (each kind of term alone, then all)
    const none = openBounds(8);
    for (const terms of [termsOf(bounds(), []), ...volumes.map((v) => termsOf(none, [v])), termsOf(bounds(), volumes)]) {
      const f = errorOf(terms, D, fourth);
      const [g, unused] = [new Float64Array(x.length), new Float64Array(x.length)];
      expect(f(x, g)).toBeGreaterThan(0);
      const h = 1e-5;
      x.forEach((was, k) => {
        const at = (v: number) => { x[k] = v; const e = f(x, unused); x[k] = was; return e; };
        const slope = (at(was + h) - at(was - h)) / (2 * h);
        expect(Math.abs(slope - g[k])).toBeLessThan(1e-6 * Math.max(1, Math.abs(g[k])));
      });
    }
  });

  it("is 0 where every distance and volume is as asked, and near a bound the square of what it is out by", () => {
    const x = Float64Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const g = new Float64Array(12);
    const held: Volume = { from: 0, three: [1, 2, 3], least: 0.9, most: 1.1, per: 1 };
    expect(errorOf(termsOf(rigid(x), [held]), 3)(x, g)).toBeLessThan(1e-24);
    // the same three seen the other way round span -1: 1.9 under the least
    expect(errorOf(termsOf(rigid(x), [{ ...held, three: [2, 1, 3] }]), 3)(x, g)).toBeCloseTo(1.9 ** 2, 12);
    const near = openBounds(2);
    setBounds(near, 0, 1, 1.5, 1.6);
    for (const [d, out] of [[1.601, 0.001], [1.499, 0.001]]) expect(Math.abs(errorOf(termsOf(near, []), 3)(Float64Array.from([0, 0, 0, d, 0, 0]), new Float64Array(6)) / out ** 2 - 1)).toBeLessThan(1e-3);
    expect(farthestOut(termsOf(near, []), Float64Array.from([0, 0, 0, 1.9, 0, 0]))).toBeCloseTo(0.3, 12);
    expect(farthestOut(termsOf(near, []), Float64Array.from([0, 0, 0, 1.1, 0, 0]))).toBeCloseTo(0.4, 12);
  });
});

describe("the minimiser", () => {
  const limits = { steps: 500, gradient: 1e-9, value: -Infinity };
  it("finds the least of a bowl, and of Rosenbrock's bent valley, at (1, 1)", () => {
    const bowl = Float64Array.from([5, -3, 2]);
    const ended = minimise((x, g) => { let v = 0; x.forEach((c, i) => { g[i] = 2 * (i + 1) * (c - i); v += (i + 1) * (c - i) ** 2; }); return v; }, bowl, limits);
    expect(ended.why).toBe("settled");
    bowl.forEach((c, i) => expect(c).toBeCloseTo(i, 8));
    const valley = Float64Array.from([-1.2, 1]);
    minimise(([x, y], g) => { g[0] = -400 * x * (y - x * x) - 2 * (1 - x); g[1] = 200 * (y - x * x); return 100 * (y - x * x) ** 2 + (1 - x) ** 2; }, valley, limits);
    expect(valley[0]).toBeCloseTo(1, 7);
    expect(valley[1]).toBeCloseTo(1, 7);
  });

  it("says when it ran out of steps", () => {
    expect(minimise((x, g) => { g[0] = 2 * x[0]; return x[0] ** 2; }, Float64Array.from([100]), { ...limits, steps: 1 })).toMatchObject({ steps: 1, why: "steps" });
  });
});
