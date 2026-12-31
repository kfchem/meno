import { describe, expect, it } from "vitest";
import { apart, gradientOff, lennardJones, numbers, springs, type Spring } from "./clusters.fixtures";
import { lowest, type Energy } from "./lbfgs";
import { lineSearch, type Point } from "./lineSearch";

const bowl = (curved: readonly number[], middle: readonly number[]): Energy => (x, g) => x.reduce((sum, v, i) => ((g[i] = curved[i] * (v - middle[i])), sum + (curved[i] * (v - middle[i]) * (v - middle[i])) / 2), 0);
const rosenbrock: Energy = (x, g) => {
  let sum = 0;
  g.fill(0);
  for (let i = 0; i + 1 < x.length; i += 2) {
    const [up, on] = [x[i + 1] - x[i] * x[i], 1 - x[i]];
    sum += 100 * up * up + on * on;
    g[i] = -400 * up * x[i] - 2 * on;
    g[i + 1] = 200 * up;
  }
  return sum;
};
const at = (...v: number[]) => Float64Array.from(v);

describe("the lowest place of an energy whose lowest place is known", () => {
  it("is a bowl's middle, however unlike its curves, and the start is left as it was", () => {
    const curved = [1, 30, 1000, 0.05];
    const start = at(5, -4, 3, 7);
    const end = lowest(bowl(curved, [1, 2, 3, 4]), start, { gradient: 1e-9 });
    expect(end.why).toBe("arrived");
    [1, 2, 3, 4].forEach((v, i) => expect(end.x[i]).toBeCloseTo(v, 7));
    expect(end.gradient).toBeLessThanOrEqual(1e-9);
    expect([...start]).toEqual([5, -4, 3, 7]);
    expect(end.calls).toBeLessThan(55);
  });

  it("is the end of Rosenbrock's valley, (1, 1), of two and of twenty numbers, in few calls", () => {
    for (const pairs of [1, 10]) {
      const end = lowest(rosenbrock, Float64Array.from({ length: 2 * pairs }, (_, i) => (i % 2 ? 1 : -1.2)), { gradient: 1e-8 });
      expect(end.why).toBe("arrived");
      for (const v of end.x) expect(v).toBeCloseTo(1, 7);
      expect(end.calls).toBeLessThan(57);
    }
  });

  it("is every spring of a chain at its length", () => {
    const chain: Spring[] = [[0, 1, 1.5, 300], [1, 2, 1.2, 40], [2, 3, 0.9, 700], [3, 4, 2, 5]];
    const start = at(0, 0, 0, 1, 0.2, 0, 2, 0, 0.4, 2.5, 1, 0, 3, 1, 1);
    expect(gradientOff(springs(chain), start)).toBeLessThan(1e-6);
    const end = lowest(springs(chain), start, { gradient: 1e-9 });
    expect(end.energy).toBeLessThan(1e-18);
    expect(end.calls).toBeLessThan(30);
    for (const [a, b, length] of chain) expect(apart(end.x, a, b)).toBeCloseTo(length, 9);
  });

  it("is, of 2, 3 and 4 atoms that draw each other, every pair at the best distance", () => {
    const next = numbers(5);
    for (const [n, energy] of [[2, -1], [3, -3], [4, -6]]) {
      const start = Float64Array.from({ length: 3 * n }, () => 1.6 * next());
      const end = lowest(lennardJones, start, { gradient: 1e-9 });
      expect(end.energy).toBeCloseTo(energy, 10);
      for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) expect(apart(end.x, a, b)).toBeCloseTo(Math.pow(2, 1 / 6), 7);
    }
  });

  it("is, of 13, the icosahedron's -44.3268, one about which the other twelve stand", () => {
    const gold = (1 + Math.sqrt(5)) / 2;
    const corners = [-1, 1].flatMap((a) => [-gold, gold].flatMap((b) => [[0, a, b], [a, b, 0], [b, 0, a]]));
    const next = numbers(11);
    // (its size left wrong by a quarter and every atom moved)
    const start = Float64Array.from([[0, 0, 0], ...corners.map((c) => c.map((v) => 0.75 * v))].flat(), (v) => v + 0.2 * (next() - 0.5));
    expect(gradientOff(lennardJones, start)).toBeLessThan(1e-4);
    const end = lowest(lennardJones, start, { gradient: 1e-8 });
    expect(end.energy).toBeCloseTo(-44.326801, 6);
    const out = corners.map((_, k) => apart(end.x, 0, k + 1));
    expect(Math.max(...out) - Math.min(...out)).toBeLessThan(1e-7);
  });
});

describe("an energy that leads nowhere is answered", () => {
  it("has none at the start: infinite, not a number, or a gradient that is none", () => {
    const none: Energy[] = [() => NaN, () => Infinity, (_, g) => (g.set([NaN, 1]), 1)];
    for (const energy of none) expect(lowest(energy, at(1, 2))).toMatchObject({ why: "no energy", steps: 0, calls: 1, x: at(1, 2) });
    // (two atoms on one place: one over nothing)
    expect(lowest(lennardJones, at(0, 0, 0, 0, 0, 0)).why).toBe("no energy");
  });

  it("is flat everywhere, or there is nothing to move: arrived, no step taken", () => {
    expect(lowest((_, g) => (g.fill(0), 3), at(1, 2))).toMatchObject({ why: "arrived", energy: 3, steps: 0, calls: 1 });
    expect(lowest((_, g) => (g.fill(0), 3), at())).toMatchObject({ why: "arrived", energy: 3, gradient: 0 });
  });

  it("ends beyond the wall of one that is none past it, and never stands where there is no energy", () => {
    const wall = (beyond: number): Energy => (x, g) => ((g[0] = x[0] > 1 ? NaN : 2 * (x[0] - 0.9999)), x[0] > 1 ? beyond : (x[0] - 0.9999) * (x[0] - 0.9999));
    for (const beyond of [NaN, Infinity, -Infinity]) {
      const end = lowest(wall(beyond), at(-3), { gradient: 1e-9 });
      expect(end.why).toBe("arrived");
      expect(end.x[0]).toBeCloseTo(0.9999, 8);
    }
  });

  it("falls for ever: out of steps, each no longer than asked", () => {
    const end = lowest((x, g) => ((g[0] = -1), -x[0]), at(0), { steps: 7, farthest: 0.25 });
    expect(end).toMatchObject({ why: "steps", steps: 7 });
    expect(end.x[0]).toBeLessThanOrEqual(7 * 0.25);
    expect(end.x[0]).toBeGreaterThan(1);
  });

  it("has a gradient that is not its own: stuck, at the start", () => {
    const end = lowest((x, g) => ((g[0] = -1), x[0]), at(2));
    expect(end).toMatchObject({ why: "stuck", energy: 2, x: at(2) });
    expect(end.calls).toBeLessThan(100);
  });

  it("is stopped between steps by the one who asked", () => {
    let asked = 0;
    const end = lowest(rosenbrock, at(-1.2, 1), { stop: () => ++asked > 3 });
    expect(end).toMatchObject({ why: "stopped", steps: 3 });
    expect(end.energy).toBeLessThan(rosenbrock(at(-1.2, 1), at(0, 0)));
  });
});

describe("no answer is of a higher energy than its start", () => {
  it("from many places, after any number of steps", () => {
    const next = numbers(3);
    for (let k = 0; k < 60; k++) {
      const start = Float64Array.from({ length: 21 }, () => 2.5 * next());
      const end = lowest(lennardJones, start, { steps: k % 12 });
      expect(end.energy).toBeLessThanOrEqual(lennardJones(start, new Float64Array(21)));
      expect(end.energy).toBe(lennardJones(end.x, new Float64Array(21)));
    }
  });

  it("where the energy's own rounding hides the way: as given, or no higher", () => {
    // (a bowl under a million kcal/mol: the last digits of its value say nothing long before its gradient does)
    const deep: Energy = (x, g) => 1e6 + bowl([1, 50, 2], [0, 0, 0])(x, g);
    const next = numbers(9);
    let calls = 0;
    for (let k = 0; k < 40; k++) {
      const start = Float64Array.from({ length: 3 }, () => 1e-5 * (next() - 0.5));
      const end = lowest(deep, start, { gradient: 1e-10 });
      expect(end.energy).toBeLessThanOrEqual(deep(start, new Float64Array(3)));
      expect(end.gradient).toBeLessThan(1e-7);
      calls += end.calls;
    }
    expect(calls).toBeLessThan(600);
  });
});

describe("a value that hides its fall in its last digit", () => {
  const ulp = 1.2e-10;
  it("ends no higher than it began", () => {
    const end = lowest((x, g) => ((g[0] = 1e-12 * (x[0] - 1)), x[0] === 0 ? 1e6 : 1e6 + ulp), at(0), { gradient: 1e-15 });
    expect(end).toMatchObject({ energy: 1e6, x: at(0), gradient: 1e-12 });
  });

  it("is followed by its slope", () => {
    const point = (t: number) => ({ t, value: t === 0 ? 1e6 : 1e6 + ulp, slope: 2e-12 * (t - 1) });
    expect(lineSearch(point, point(0), 0.9, 10)!.t).toBe(0.9);
  });
});

describe("a step along a line", () => {
  const search = (value: (t: number) => number, slope: (t: number) => number, first: number, most = 100) => {
    const seen: Point[] = [];
    const point = (t: number) => ({ t, value: value(t), slope: slope(t) });
    const found = lineSearch((t) => (seen.push(point(t)), seen[seen.length - 1]), point(0), first, most);
    return { found, seen, start: point(0) };
  };
  const quartic = [(t: number) => (t - 3) * (t - 3) * (t - 3) * (t - 3) - 20 * t, (t: number) => 4 * (t - 3) * (t - 3) * (t - 3) - 20] as const;

  it("falls enough and has eased, from a first try far too short, about right, or far too long", () => {
    for (const first of [1e-6, 0.01, 1, 4, 60]) {
      const { found, seen, start } = search(...quartic, first);
      expect(found!.value).toBeLessThanOrEqual(start.value + 1e-4 * found!.t * start.slope);
      expect(Math.abs(found!.slope)).toBeLessThanOrEqual(-0.9 * start.slope);
      // (the point given back is the last one looked at: what was worked out there still stands)
      expect(found).toEqual(seen[seen.length - 1]);
      expect(seen.length).toBeLessThan(15);
    }
  });

  it("goes no farther than asked", () => {
    const { found, seen } = search((t) => -t, () => -1, 1, 5);
    expect(found!.t).toBe(5);
    expect(Math.max(...seen.map((p) => p.t))).toBe(5);
    expect(seen.length).toBeLessThan(5);
    expect(search((t) => -t, () => -1, 9, 5).found!.t).toBe(5);
  });

  it("is not one that falls by nothing for how far it goes, nor one to where there is no value", () => {
    const far = search((t) => -t / (1 + t * t), (t) => (t * t - 1) / ((1 + t * t) * (1 + t * t)), 1e5, 1e6).found!;
    expect(far.value).toBeLessThanOrEqual(-1e-4 * far.t);
    expect(search((t) => (t > 1 ? -Infinity : -t), () => -1, 3).found!.value).toBeGreaterThanOrEqual(-1);
  });

  it("closes on a corner, where the slope never eases, and gives the lowest point it saw, looked at last", () => {
    for (const corner of [0.31, 0.7, 1, 1.23]) {
      const { found, seen } = search((t) => Math.abs(t - corner) - corner, (t) => (t < corner ? -1 : 1.1), 1.5);
      expect(found!.value).toBeCloseTo(-corner, 3);
      expect(found!.value).toBeCloseTo(Math.min(...seen.map((p) => p.value)), 12);
      expect(found).toEqual(seen[seen.length - 1]);
      expect(Math.max(...seen.map((p) => p.t))).toBe(1.5);
    }
  });

  it("finds none where every step is up", () => {
    expect(search((t) => t, () => -1, 1).found).toBeNull();
  });
});
