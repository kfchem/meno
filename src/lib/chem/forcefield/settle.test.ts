import { describe, expect, it } from "vitest";
import { torsion } from "../perception/projection/solids";
import { apart, gradientOff, lennardJones, numbers, springs } from "./clusters.fixtures";
import type { Energy } from "./lbfgs";
import { heldEnergy, heldOf, missedAt, type Held, type Restraint } from "./restraints";
import { settled, type Settled } from "./settle";

const at = (...v: number[]) => Float64Array.from(v);
const held = (rows: readonly Restraint[], n: number) => heldOf(rows, n) as Held;
const only = (rows: readonly Restraint[], n: number): Energy => (x, g) => (g.fill(0), heldEnergy(held(rows, n), x, g));
const done = (s: ReturnType<typeof settled>) => s as Settled;
const place = (x: Float64Array, a: number) => [x[3 * a], x[3 * a + 1], x[3 * a + 2]] as const;
const degrees = (x: Float64Array) => (torsion(place(x, 0), place(x, 1), place(x, 2), place(x, 3)) * 180) / Math.PI;
const none: Energy = (_, g) => (g.fill(0), 0);
/** Four atoms in a row, turned by `turn` degrees about the middle bond. */
const four = (turn: number) => at(0.9, 0, 0, 0, 0, 0, 0, 0, 1.5, 0.8 * Math.cos((turn * Math.PI) / 180), 0.8 * Math.sin((turn * Math.PI) / 180), 2);

describe("what a molecule is held to", () => {
  it("has the energy an entry's restraint says: k d^2 / 2, and k a^2 / 2 in radians, the shorter way round", () => {
    const energy = (r: Restraint, x: Float64Array) => heldEnergy(held([r], x.length / 3), x, null);
    expect(energy({ kind: "distance", atoms: [0, 1], value: 1.2, strength: 500 }, at(0, 0, 0, 0, 1.5, 0))).toBeCloseTo(22.5, 10);
    expect(energy({ kind: "angle", atoms: [0, 1, 2], value: 120, strength: 100 }, at(1, 0, 0, 0, 0, 0, 0, 2, 0))).toBeCloseTo((50 * (Math.PI / 6) ** 2), 10);
    // (from -170 to 170 degrees it is 20, not 340)
    for (const [turn, value, off] of [[60, 0, 60], [-170, 170, 20], [170, -170, 20], [90, 300, 150], [180, -180, 0], [-60, 300, 0]]) expect(energy({ kind: "dihedral", atoms: [0, 1, 2, 3], value, strength: 50 }, four(turn))).toBeCloseTo(25 * ((off * Math.PI) / 180) ** 2, 8);
  });

  it("reads a dihedral with the sign Meno shows it with", () => {
    for (const turn of [-150, -60, 0, 30, 110]) {
      expect(degrees(four(turn))).toBeCloseTo(turn, 8);
      expect(missedAt(held([{ kind: "dihedral", atoms: [0, 1, 2, 3], value: turn + 7, strength: 1 }], 4), four(turn)).dihedral).toBeCloseTo(7, 8);
    }
  });

  it("has the gradient its energy shows, and neither pushes nor turns the molecule as a whole", () => {
    const next = numbers(21);
    const rows: Restraint[] = [
      { kind: "distance", atoms: [0, 3], value: 2, strength: 500 }, { kind: "angle", atoms: [1, 4, 2], value: 95, strength: 80 },
      { kind: "dihedral", atoms: [0, 1, 2, 3], value: 100, strength: 50 }, { kind: "dihedral", atoms: [4, 2, 0, 1], value: -75, strength: 30 },
    ];
    for (let k = 0; k < 20; k++) {
      const x = Float64Array.from({ length: 15 }, () => 3 * next());
      for (const r of rows) {
        // (a dihedral a half turn off, where the shorter way changes, has no one gradient)
        if ((missedAt(held([r], 5), x).dihedral ?? 0) > 179) continue;
        const g = new Float64Array(15);
        const size = only([r], 5)(x, g) + 1;
        expect(gradientOff(only([r], 5), x, 1e-6) / size, `${r.kind} ${k}`).toBeLessThan(2e-6);
        const sum = [0, 0, 0, 0, 0, 0];
        for (let i = 0; i < 15; i += 3) {
          for (const c of [0, 1, 2]) {
            const [p, q] = [(c + 1) % 3, (c + 2) % 3];
            sum[c] += g[i + c];
            sum[3 + c] += x[i + p] * g[i + q] - x[i + q] * g[i + p];
          }
        }
        for (const v of sum) expect(Math.abs(v) / size).toBeLessThan(1e-9);
      }
    }
  });

  it("gives no number that is none where atoms are in line or on one place", () => {
    const rows: Restraint[] = [{ kind: "distance", atoms: [0, 1], value: 1, strength: 5 }, { kind: "angle", atoms: [0, 1, 2], value: 100, strength: 5 }, { kind: "dihedral", atoms: [0, 1, 2, 3], value: 40, strength: 5 }];
    for (const x of [at(0, 0, 0, 0, 0, 1, 0, 0, 2, 0, 0, 3), new Float64Array(12)]) {
      const g = new Float64Array(12);
      expect(Number.isFinite(only(rows, 4)(x, g))).toBe(true);
      expect(g.every(Number.isFinite)).toBe(true);
    }
  });

  it("is refused in words where it cannot be held", () => {
    const why = (r: Restraint) => (heldOf([{ kind: "fixed", atoms: [0] }, r], 4) as { refused: string[] }).refused;
    expect(why({ kind: "distance", atoms: [0, 1, 2], value: 1, strength: 1 })).toEqual(["Restraint 2, a distance, names 3 atoms"]);
    expect(why({ kind: "fixed", atoms: [] })).toEqual(["Restraint 2, atoms fixed, names 0 atoms"]);
    expect(why({ kind: "angle", atoms: [0, 1, 4], value: 1, strength: 1 })).toEqual(["Restraint 2, an angle, names an atom the molecule does not have"]);
    expect(why({ kind: "dihedral", atoms: [0, 1, 2, 0], value: 1, strength: 1 })).toEqual(["Restraint 2, a dihedral, names an atom twice"]);
    expect(why({ kind: "distance", atoms: [0, 1], value: 1, exact: true })).toEqual(["Restraint 2, a distance, is to be held exactly, and here one is held only by a strength"]);
    for (const r of [{ value: 1 }, { strength: 1 }, { value: NaN, strength: 1 }, { value: 1, strength: 0 }, { value: 1, strength: -2 }]) expect(why({ kind: "distance", atoms: [0, 1], ...r })).toEqual(["Restraint 2, a distance, has no value or strength to hold it by"]);
  });
});

describe("a molecule brought to its lowest energy with restraints", () => {
  it("reaches a distance, an angle and a dihedral where nothing is against them", () => {
    const chain = springs([[0, 1, 1.5, 600], [1, 2, 1.5, 600], [2, 3, 1.5, 600]]);
    for (const value of [180, -65, 5, 140]) {
      const rows: Restraint[] = [{ kind: "dihedral", atoms: [0, 1, 2, 3], value, strength: 50 }, { kind: "angle", atoms: [0, 1, 2], value: 112, strength: 80 }, { kind: "angle", atoms: [1, 2, 3], value: 109, strength: 80 }];
      const end = done(settled(chain, four(100), { restraints: rows, gradient: 1e-7 }));
      expect(end.why).toBe("arrived");
      expect(Math.abs(((degrees(end.places) - value + 540) % 360) - 180)).toBeLessThan(1e-4);
      expect(end.missed.dihedral).toBeLessThan(1e-4);
      expect(end.missed.angle).toBeLessThan(1e-4);
      expect(end.missed.distance).toBeNull();
      expect(end.energy).toBeLessThan(1e-9);
    }
  });

  it("misses one the field pulls against by what the two strengths say, and says the field's energy alone", () => {
    // (a spring of 300 at 1.5 and a restraint of 100 at 2.1 meet at 1.65)
    const spring = springs([[0, 1, 1.5, 300]]);
    const end = done(settled(spring, at(0, 0, 0, 1, 0, 0), { restraints: [{ kind: "distance", atoms: [0, 1], value: 2.1, strength: 100 }], gradient: 1e-8 }));
    expect(apart(end.places, 0, 1)).toBeCloseTo(1.65, 8);
    expect(end.missed).toEqual({ distance: expect.closeTo(0.45, 8), angle: null, dihedral: null });
    expect(end.energy).toBeCloseTo((300 * 0.15 * 0.15) / 2, 8);
  });

  it("never moves a fixed atom by a bit, and the others are at rest about it", () => {
    const next = numbers(8);
    const start = Float64Array.from({ length: 24 }, () => 2.6 * next());
    const end = done(settled(lennardJones, start, { restraints: [{ kind: "fixed", atoms: [2, 5] }, { kind: "fixed", atoms: [5, 6] }], gradient: 1e-8 }));
    expect(end.why).toBe("arrived");
    const g = new Float64Array(24);
    lennardJones(end.places, g);
    for (let i = 0; i < 24; i++) {
      if ([2, 5, 6].includes(Math.floor(i / 3))) expect(Object.is(end.places[i], start[i])).toBe(true);
      else expect(Math.abs(g[i])).toBeLessThanOrEqual(1e-8);
    }
    expect([2, 5, 6].some((a) => Math.abs(g[3 * a]) > 1e-3)).toBe(true);
    // (all of them fixed: nothing to do, its energy said)
    const still = done(settled(lennardJones, start, { restraints: [{ kind: "fixed", atoms: [0, 1, 2, 3, 4, 5, 6, 7] }] }));
    expect(still).toMatchObject({ why: "arrived", steps: 0, places: start, energy: lennardJones(start, g) });
  });

  it("refuses two atoms on one place by their numbers, and a restraint it cannot hold", () => {
    expect(settled(none, at(0, 0, 0, 1, 1, 1, 0, 0, 1e-9))).toEqual({ refused: ["Atoms 1 and 3 are on one place"] });
    expect(settled(none, at(0, 0, 0, 1, 1, 1), { restraints: [{ kind: "distance", atoms: [0, 7], value: 1, strength: 1 }] })).toEqual({ refused: ["Restraint 1, a distance, names an atom the molecule does not have"] });
  });

  it("leaves a plane, a line or a square that is no lowest place, and comes back to one that is", () => {
    const pairs = springs([0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].filter((b) => b < a).map((b) => [a, b, 1, 100] as const)));
    // (four atoms each a length from the others are a tetrahedron, and from a plane tilted in space no force leads there)
    const plane = Float64Array.from([[0, 0], [1.1, 0], [1, 0.9], [0.1, 1]].flatMap(([u, v]) => [u, 0.6 * v, 0.8 * v]));
    expect(done(settled(pairs, plane)).energy).toBeLessThan(1e-6);
    const best = Math.pow(2, 1 / 6);
    expect(done(settled(lennardJones, at(0, 0, 0, 0, 0, 1.12, 0, 0, 2.24))).energy).toBeCloseTo(-3, 6);
    const triangle = at(0, 0, 0, best, 0, 0, best / 2, (best * Math.sqrt(3)) / 2, 0);
    const end = done(settled(lennardJones, triangle));
    expect(end.why).toBe("arrived");
    triangle.forEach((v, i) => expect(Math.abs(end.places[i] - v)).toBeLessThan(1e-5));
  });

  it("is never higher, field and restraints together, than it was given, whenever it ends", () => {
    const rows: Restraint[] = [{ kind: "distance", atoms: [0, 4], value: 1.5, strength: 40 }];
    const total = (x: Float64Array) => lennardJones(x, new Float64Array(x.length)) + heldEnergy(held(rows, 5), x, null);
    const next = numbers(17);
    for (let k = 0; k < 40; k++) {
      const start = Float64Array.from({ length: 15 }, () => 2.2 * next());
      for (const x of [start, done(settled(lennardJones, start, { restraints: rows, gradient: 1e-10 })).places]) {
        const end = done(settled(lennardJones, x, { restraints: rows, steps: k % 9 }));
        expect(total(end.places)).toBeLessThanOrEqual(total(x));
        expect(end.energy).toBe(lennardJones(end.places, new Float64Array(15)));
        // (given at rest, it is given back at rest)
        if (x !== start) expect([end.why, end.gradient < 1e-9]).toEqual(["arrived", true]);
      }
    }
  });
});
