import { describe, expect, it } from "vitest";
import { apart, carried, centred, eigenvalues, fitted, fittedNear, fixesTurn, rmsd, rmsdCentred, rmsdOver, spread } from "./rigidFit";

// four atoms, not in a plane
const water = [0, 0, 0, 0.96, 0, 0, -0.24, 0.93, 0, 0.3, 0.2, 0.8];

/** `xyz` turned by `angle` about the axis (1, 1, 1), and moved by (5, -2, 3). */
function turned(xyz: readonly number[], angle: number): number[] {
  const k = [1, 1, 1].map((v) => v / Math.sqrt(3));
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const out: number[] = [];
  for (let i = 0; i < xyz.length; i += 3) {
    const v = [xyz[i], xyz[i + 1], xyz[i + 2]];
    const dot = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
    const cross = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
    // Rodrigues' rotation
    for (let a = 0; a < 3; a++) out.push(v[a] * c + cross[a] * s + k[a] * dot * (1 - c) + [5, -2, 3][a]);
  }
  return out;
}

describe("rmsd", () => {
  it("is nought for a geometry and itself, moved and turned", () => {
    expect(rmsd(water, water)).toBeCloseTo(0, 6);
    expect(rmsd(water, turned(water, 1.1))).toBeCloseTo(0, 6);
    expect(rmsd(turned(water, -2.5), water)).toBeCloseTo(0, 6);
  });

  it("is the atoms' deviation where no turn brings them closer", () => {
    // two atoms each 0.1 out along the line between them: nothing turns that back
    const a = [0, 0, 0, 1, 0, 0];
    const b = [-0.1, 0, 0, 1.1, 0, 0];
    expect(rmsd(a, b)).toBeCloseTo(0.1, 6);
  });

  it("does not see symmetric atoms swapped", () => {
    const swapped = [water[3], water[4], water[5], water[0], water[1], water[2], ...water.slice(6)];
    expect(rmsd(water, swapped)).toBeGreaterThan(0.1);
  });
});

describe("eigenvalues", () => {
  it("are a diagonal matrix's diagonal, and a symmetric one's roots", () => {
    expect(eigenvalues([[3, 0], [0, -1]]).sort()).toEqual([-1, 3]);
    const got = eigenvalues([[2, 1], [1, 2]]).sort((p, q) => p - q);
    expect(got[0]).toBeCloseTo(1, 10);
    expect(got[1]).toBeCloseTo(3, 10);
  });
});

describe("the RMSD, worked out fast", () => {
  /** The RMSD as the quaternion method has it, its largest eigenvalue found by Jacobi's rotations alone: what the fast way must agree with. */
  function byJacobi(p: readonly number[], q: readonly number[]): number {
    const n = p.length / 3;
    const c = (x: readonly number[]) => [0, 1, 2].map((a) => x.filter((_, i) => i % 3 === a).reduce((s, v) => s + v, 0) / n);
    const cp = c(p);
    const cq = c(q);
    const s = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let spread = 0;
    for (let i = 0; i < n; i++)
      for (let a = 0; a < 3; a++) {
        spread += (p[3 * i + a] - cp[a]) ** 2 + (q[3 * i + a] - cq[a]) ** 2;
        for (let b = 0; b < 3; b++) s[3 * a + b] += (p[3 * i + a] - cp[a]) * (q[3 * i + b] - cq[b]);
      }
    const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = s;
    const m = [
      [xx + yy + zz, yz - zy, zx - xz, xy - yx],
      [yz - zy, xx - yy - zz, xy + yx, zx + xz],
      [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
      [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
    ];
    return Math.sqrt(Math.max(0, (spread - 2 * Math.max(...eigenvalues(m))) / n));
  }

  it("agrees with Jacobi's to a millionth of an ångström - near copies, straight molecules and copies alike", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 4 - 2;
    let worst = 0;
    for (let k = 0; k < 6000; k++) {
      const n = 1 + (k % 40);
      // (straight: every atom on one line)
      const p = k % 5 === 4 ? Array.from({ length: n }, () => rnd()).flatMap((t) => [t, 2 * t, -t]) : Array.from({ length: 3 * n }, rnd);
      const q = k % 3 === 0 ? p.map((v) => v + 0.01 * rnd()) : k % 3 === 1 ? turned(p, 1.1) : Array.from({ length: 3 * n }, rnd);
      worst = Math.max(worst, Math.abs(rmsd(p, q) - byJacobi(p, q)));
    }
    expect(worst).toBeLessThan(1e-6);
  });

  it("is never less than the difference of the two geometries' spreads about their centres", () => {
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 6 - 3;
    for (let k = 0; k < 500; k++) {
      const n = 2 + (k % 20);
      const p = Array.from({ length: 3 * n }, rnd);
      const q = Array.from({ length: 3 * n }, rnd);
      expect(rmsd(p, q)).toBeGreaterThanOrEqual(Math.abs(spread(p) - spread(q)) - 1e-12);
      expect(rmsdCentred(centred(p), centred(q))).toBeCloseTo(rmsd(p, q), 12);
    }
  });
});

/** A turn's determinant: 1, a turn; -1, a reflection. */
const det = (r: number[][]) => r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) - r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0]) + r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
const points = (...ps: [number, number, number][]) => ps.map(([x, y, z]) => ({ x, y, z }));

describe("the move that lays points on points", () => {
  const five = points([1, 0, 0], [0, 2, 0], [0, 0, 3], [1, 1, 1], [-2, 1, 0.5]);

  it("leaves points on themselves where they are", () => {
    const fit = fitted(five, five);
    expect(rmsdOver(fit, five, five)).toBeLessThan(1e-9);
    expect(fit.q[0]).toBeCloseTo(1, 12);
    for (const v of fit.q.slice(1)) expect(v).toBeCloseTo(0, 9);
  });

  it("finds a known turn and shift again: 90 degrees about z, then (5, -2, 7)", () => {
    const from = five.slice(0, 4);
    const to = from.map(({ x, y, z }) => ({ x: 5 - y, y: x - 2, z: z + 7 }));
    const fit = fitted(from, to);
    expect(rmsdOver(fit, from, to)).toBeLessThan(1e-9);
    [Math.SQRT1_2, 0, 0, Math.SQRT1_2].forEach((v, i) => expect(fit.q[i]).toBeCloseTo(v, 9));
    // (where the origin goes is the shift)
    const at = carried(fit, { x: 0, y: 0, z: 0 });
    expect([at.x, at.y, at.z].map((v) => Math.round(v * 1e9) / 1e9 + 0)).toEqual([5, -2, 7]);
    // (and the move as a page keeps it, without its matrix, is the same one)
    const kept = carried({ q: fit.q, from: fit.from, to: fit.to }, from[3]);
    expect(apart(kept, to[3])).toBeLessThan(1e-9);
  });

  it("two points 1 apart on two 2 apart: 0.5 left at each end", () => {
    const [from, to] = [points([0, 0, 0], [1, 0, 0]), points([0, 0, 0], [2, 0, 0])];
    expect(rmsdOver(fitted(from, to), from, to)).toBeCloseTo(0.5, 12);
  });

  it("never reflects: a tetrahedron on itself with two corners exchanged is 2 off, by hand, and not 0", () => {
    const from = points([1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]);
    const to = [from[0], from[1], from[3], from[2]];
    const fit = fitted(from, to);
    expect(rmsdOver(fit, from, to)).toBeCloseTo(2, 9);
    expect(det(fit.r)).toBeCloseTo(1, 9);
  });

  it("says the same RMSD by the move as by the eigenvalue alone", () => {
    const to = points([1.2, 0, 0], [0, 1.8, 0.3], [0.1, 0, 3], [1, 1.4, 1], [-2, 0.7, 0.5]);
    const flat = (ps: typeof five) => ps.flatMap((p) => [p.x, p.y, p.z]);
    expect(rmsdOver(fitted(five, to), five, to)).toBeCloseTo(rmsd(flat(five), flat(to)), 9);
  });

  it("knows points that fix no turn: fewer than three, or in a line", () => {
    expect(fixesTurn([])).toBe(false);
    expect(fixesTurn(points([1, 2, 3]))).toBe(false);
    expect(fixesTurn(points([0, 0, 0], [1, 0.4, 0]))).toBe(false);
    expect(fixesTurn(points([0, 0, 0], [1, 1, 1], [3, 3, 3], [-2, -2, -2]))).toBe(false);
    expect(fixesTurn(points([0, 0, 0], [1.5, 0, 0], [2.3, 1.2, 0]))).toBe(true);
  });

  it("points in a line: of every turn that lays the line on its like, the one nearest to the turn asked for", () => {
    const line = points([-1, 0, 0], [0, 0, 0], [2, 0, 0]);
    const up = points([5, -1, 1], [5, 0, 1], [5, 2, 1]);
    const [a, b] = [Math.PI / 4, Math.PI / 9];
    // (a quarter round about z takes x to y; then 40 degrees about y itself)
    const [quarter, about]: [number, number, number, number][] = [[Math.cos(a), 0, 0, Math.sin(a)], [Math.cos(b), 0, Math.sin(b), 0]];
    const both: [number, number, number, number] = [about[0] * quarter[0], about[2] * quarter[3], about[2] * quarter[0], about[0] * quarter[3]];
    const same = (p: readonly number[], q: readonly number[]) => Math.abs(p.reduce((s, v, i) => s + v * q[i], 0));
    for (const [as, is] of [[[1, 0, 0, 0], quarter], [both, both]] as [typeof both, typeof both][]) {
      const move = fittedNear(line, up, as);
      expect(same(move.q, is)).toBeCloseTo(1, 12);
      line.forEach((p, i) => expect(apart(carried(move, p), up[i])).toBeLessThan(1e-9));
    }
    // (turned right round, every way is as far: one of them)
    const back = points([1, 0, 0], [0, 0, 0], [-2, 0, 0]);
    line.forEach((p, i) => expect(apart(carried(fittedNear(line, back, [1, 0, 0, 0]), p), back[i])).toBeLessThan(1e-9));
    // (on one point: the turn asked for itself)
    expect(fittedNear(points([1, 1, 1], [1, 1, 1], [1, 1, 1]), line, both)).toEqual({ q: both, from: { x: 1, y: 1, z: 1 }, to: { x: 1 / 3, y: 0, z: 0 } });
  });
});
