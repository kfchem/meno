/**
 * How one set of points in 3D lies on another, laid over it by one rigid move as well as it goes: the move - a turn and a shift - and the
 * root-mean-square deviation it leaves. By the quaternion method (B. K. P. Horn, J. Opt. Soc. Am. A 4, 629 (1987); E. A. Coutsias, C. Seok
 * and K. A. Dill, J. Comput. Chem. 25, 1849 (2004)): of the unit quaternions, the one that turns the one set nearest to the other is the
 * eigenvector of the largest eigenvalue of a 4 x 4 matrix built from the two (`turnMatrix`), and the eigenvalue alone gives the RMSD. A
 * quaternion is a turn and never a reflection, so a shape and its mirror image are never laid on each other as if they were one. Every
 * point weighs alike. Points are paired in their own order: which atom is which is asked elsewhere (./pairing, ./align, ./superpose).
 *
 * The RMSD alone, for many geometries of one molecule compared with each other (`rmsd`, `centred`, `rmsdCentred`), takes x, y and z by atom
 * in turn; the move (`fitted`, `carried`), points. Pure.
 */

/** The RMSD between two geometries, x, y and z by atom in turn, of as many atoms, after the best fit; in their units. */
export function rmsd(p: readonly number[], q: readonly number[]): number {
  const n = Math.min(p.length, q.length) / 3;
  if (n < 1) return 0;
  return rmsdCentred(centred(p, n), centred(q, n));
}

/** A geometry about its centre - x, y and z by atom in turn - and the sum of its atoms' squared distances from it: what `rmsdCentred` takes, worked out once for a geometry compared with many. */
export type Centred = { xyz: Float64Array; g: number };

/** A geometry's first `n` atoms about their centre (`n`, all of them). */
export function centred(xyz: readonly number[], n = Math.floor(xyz.length / 3)): Centred {
  const c = centre(xyz, n);
  const out = new Float64Array(3 * n);
  let g = 0;
  for (let i = 0; i < 3 * n; i++) {
    out[i] = xyz[i] - c[i % 3];
    g += out[i] * out[i];
  }
  return { xyz: out, g };
}

/** The RMSD between two geometries about their centres, of as many atoms, after the best fit. */
export function rmsdCentred(a: Centred, b: Centred): number {
  const n = Math.min(a.xyz.length, b.xyz.length) / 3;
  if (n < 1) return 0;
  const m = turnMatrix(a.xyz, b.xyz);
  const most = largest(m, (a.g + b.g) / 2);
  return Math.sqrt(Math.max(0, (a.g + b.g - 2 * most) / n));
}

/**
 * Horn's symmetric, traceless 4 x 4 matrix for two sets of points, each about its own centre, `p` onto `q`: of the unit quaternions, the one
 * that turns `p` nearest to `q` is the eigenvector of its largest eigenvalue. A quaternion is a turn, never a reflection.
 */
export function turnMatrix(p: Float64Array, q: Float64Array): number[][] {
  // the correlation of the two
  let xx = 0, xy = 0, xz = 0, yx = 0, yy = 0, yz = 0, zx = 0, zy = 0, zz = 0;
  const n = Math.min(p.length, q.length);
  for (let i = 0; i < n; i += 3) {
    const [px, py, pz, qx, qy, qz] = [p[i], p[i + 1], p[i + 2], q[i], q[i + 1], q[i + 2]];
    xx += px * qx; xy += px * qy; xz += px * qz;
    yx += py * qx; yy += py * qy; yz += py * qz;
    zx += pz * qx; zy += pz * qy; zz += pz * qz;
  }
  return [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ];
}

/**
 * The largest eigenvalue of the symmetric, traceless 4 x 4 matrix above:
 * the largest root of its characteristic polynomial - λ⁴ - (t₂/2) λ² -
 * (t₃/3) λ + det, its coefficients from the traces of its square (t₂) and
 * cube (t₃), Newton's identities - found by Newton's method from `above`,
 * a bound no root is over (half the two geometries' summed squares). Its
 * roots all real, the steps come down to the largest root and no further,
 * each lower than the last until the numbers can go no lower. Where the
 * largest root is there more than once (a straight molecule's), Jacobi's
 * rotations find it.
 */
function largest(m: readonly (readonly number[])[], above: number): number {
  let t2 = 0;
  let t3 = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      t2 += m[i][j] * m[j][i];
      for (let k = 0; k < 4; k++) t3 += m[i][j] * m[j][k] * m[k][i];
    }
  }
  const c2 = -t2 / 2;
  const c1 = -t3 / 3;
  const c0 = det4(m);
  // (down from above, each step lower, until one is not: then as near as the numbers go - an RMSD of two near copies is the difference of two near sums, and wants the last digit)
  const at = (x: number) => {
    const x2 = x * x;
    return { f: x2 * x2 + c2 * x2 + c1 * x + c0, df: 4 * x2 * x + 2 * c2 * x + c1, scale: 4 * Math.abs(x2 * x) + 2 * Math.abs(c2 * x) + Math.abs(c1) };
  };
  let x = above;
  for (let step = 0; step < 100; step++) {
    const { f, df } = at(x);
    // (at the root, or past it by the numbers: there)
    if (!(f > 0) || !(df > 0)) break;
    const next = x - f / df;
    if (!(next < x)) break;
    x = next;
  }
  // (a root more than once - two eigenvalues alike, as a straight molecule's are - is where the slope is nought: Newton's steps neither find it surely nor fast, and Jacobi's rotations do)
  const { df, scale } = at(x);
  return df > 1e-6 * scale ? x : Math.max(...eigenvalues(m));
}

/** A 4 x 4 matrix's determinant, by its first row's cofactors. */
function det4(m: readonly (readonly number[])[]): number {
  const d3 = (a: number, b: number, c: number, r: readonly number[][]) =>
    r[0][a] * (r[1][b] * r[2][c] - r[1][c] * r[2][b]) - r[0][b] * (r[1][a] * r[2][c] - r[1][c] * r[2][a]) + r[0][c] * (r[1][a] * r[2][b] - r[1][b] * r[2][a]);
  const rest = [m[1], m[2], m[3]] as number[][];
  return m[0][0] * d3(1, 2, 3, rest) - m[0][1] * d3(0, 2, 3, rest) + m[0][2] * d3(0, 1, 3, rest) - m[0][3] * d3(0, 1, 2, rest);
}

/**
 * How far a geometry's atoms spread about their centre: the root-mean-square
 * of their distances from it (the radius of gyration, every atom counted
 * alike). Two geometries' RMSD after the best fit is never less than the
 * difference of theirs - turned or not, a geometry about its centre is as
 * long as it was, and the difference of two is at least as long as the
 * difference of their lengths - so a pair whose spreads differ by more
 * than a bound is farther apart than it without being laid over each other.
 */
export function spread(xyz: readonly number[]): number {
  const n = xyz.length / 3;
  if (n < 1) return 0;
  const c = centre(xyz, n);
  let sum = 0;
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) sum += (xyz[3 * i + a] - c[a]) ** 2;
  return Math.sqrt(sum / n);
}

function centre(xyz: readonly number[], n: number): [number, number, number] {
  const c: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) c[a] += xyz[3 * i + a] / n;
  return c;
}

/** A symmetric matrix's eigenvalues (`eigen`). */
export const eigenvalues = (given: readonly (readonly number[])[]): number[] => eigen(given).values;

/** A symmetric matrix's eigenvalues, and its eigenvectors as columns in their order, by Jacobi's rotations: each off-diagonal element turned to nought in turn until none is left. */
export function eigen(given: readonly (readonly number[])[]): { values: number[]; vectors: number[][] } {
  const a = given.map((r) => r.slice());
  const n = a.length;
  const v: number[][] = a.map((_, i) => a.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
    if (off < 1e-24) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const kp = a[k][p];
          const kq = a[k][q];
          a[k][p] = c * kp - s * kq;
          a[k][q] = s * kp + c * kq;
        }
        for (let k = 0; k < n; k++) {
          const pk = a[p][k];
          const qk = a[q][k];
          a[p][k] = c * pk - s * qk;
          a[q][k] = s * pk + c * qk;
        }
        for (let k = 0; k < n; k++) {
          const kp = v[k][p];
          const kq = v[k][q];
          v[k][p] = c * kp - s * kq;
          v[k][q] = s * kp + c * kq;
        }
      }
    }
  }
  return { values: a.map((r, i) => r[i]), vectors: v };
}

export type Point = { x: number; y: number; z: number };

/** A rigid move: a turn, as a unit quaternion (w, x, y, z), about the point `from`, which is carried to `to`. What a page keeps of a superposition. */
export type RigidMove = { q: [number, number, number, number]; from: Point; to: Point };

/** A rigid move with its turn as a matrix, by rows. */
export type Fit = RigidMove & { r: number[][] };

/**
 * The turn that lays centred `p` over centred `q` at their best, and the largest eigenvalue it comes from (Horn, above). `turn` takes a
 * point of `p` to its place over `q`; `quaternion` is the same turn.
 */
export function bestTurn(p: Float64Array, q: Float64Array): { lambda: number; turn: number[][]; quaternion: [number, number, number, number] } {
  const { values, vectors } = eigen(turnMatrix(p, q));
  let k = 0;
  for (let i = 1; i < 4; i++) if (values[i] > values[k]) k = i;
  const quaternion = vectors.map((r) => r[k]) as [number, number, number, number];
  return { lambda: values[k], turn: turnOf(quaternion), quaternion };
}

/** A unit quaternion's turn as a matrix, by rows. */
export function turnOf([w, x, y, z]: readonly [number, number, number, number]): number[][] {
  return [
    [w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z],
  ];
}

const middle = (ps: readonly Point[]): Point => {
  const n = ps.length;
  return { x: ps.reduce((s, p) => s + p.x, 0) / n, y: ps.reduce((s, p) => s + p.y, 0) / n, z: ps.reduce((s, p) => s + p.z, 0) / n };
};

const about = (ps: readonly Point[], c: Point): Float64Array => {
  const out = new Float64Array(3 * ps.length);
  ps.forEach((p, i) => {
    out[3 * i] = p.x - c.x;
    out[3 * i + 1] = p.y - c.y;
    out[3 * i + 2] = p.z - c.z;
  });
  return out;
};

/** The turn and shift that carry points `from` onto points `to`, each onto its own, as nearly as any can. One point gives a shift alone; two, a turn that lines them up. */
export function fitted(from: readonly Point[], to: readonly Point[]): Fit {
  const a = middle(from);
  const b = middle(to);
  const { turn, quaternion } = bestTurn(about(from, a), about(to, b));
  // (q and -q are one turn: written with the first number that is not nought above it)
  const sign = Math.sign(quaternion.find((v) => Math.abs(v) > 1e-12) ?? 1);
  return { q: quaternion.map((v) => v * sign + 0) as Fit["q"], from: a, to: b, r: turn };
}

/** How far points spread about their middle: the root of their mean square distance from it. */
const spreadOf = (centredOnes: Float64Array): number => Math.sqrt((3 * centredOnes.reduce((s, v) => s + v * v, 0)) / (centredOnes.length || 1));

/**
 * The turn and shift that carry points `from` onto points `to`, each onto its own, where they do not fix a turn (`fixesTurn`): those of one
 * or the other lie in a line, and any turn about it does as well. Of all those the one nearest to the turn `as`: what is turned so is turned on by the
 * least that lays the line on its like; on one point, not at all. The quaternions of the turns that do as well are those of the two largest
 * eigenvalues of Horn's matrix (above), which a line makes alike, and what they span; two turns are the nearer the larger their
 * quaternions' product is, so the nearest of them is `as` cast onto that.
 */
export function fittedNear(from: readonly Point[], to: readonly Point[], as: RigidMove["q"]): RigidMove {
  const [a, b] = [middle(from), middle(to)];
  const [p, q] = [about(from, a), about(to, b)];
  if (spreadOf(p) < OFF_LINE || spreadOf(q) < OFF_LINE) return { q: as, from: a, to: b };
  const { values, vectors } = eigen(turnMatrix(p, q));
  const alike = [0, 1, 2, 3].sort((i, j) => values[j] - values[i]).slice(0, 2).map((k) => vectors.map((r) => r[k]));
  const along = alike.map((v) => v.reduce((s, x, i) => s + x * as[i], 0));
  const cast = as.map((_, i) => along[0] * alike[0][i] + along[1] * alike[1][i]);
  const long = Math.hypot(...cast);
  // (a line that has to be turned right round: every way of it is as far)
  return { q: (long > 1e-9 ? cast.map((v) => v / long) : alike[0]) as RigidMove["q"], from: a, to: b };
}

/** A point carried by a rigid move; `r`, the move's turn as a matrix where it is known already (a `Fit` holds it). */
export function carried(move: RigidMove & { r?: number[][] }, p: Point): Point {
  const r = move.r ?? turnOf(move.q);
  const u = [p.x - move.from.x, p.y - move.from.y, p.z - move.from.z];
  const [x, y, z] = r.map((row) => row[0] * u[0] + row[1] * u[1] + row[2] * u[2]);
  return { x: x + move.to.x, y: y + move.to.y, z: z + move.to.z };
}

/** How far one point is from another. */
export const apart = (p: Point, q: Point): number => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);

/** The root-mean-square distance of `from`, carried by `fit`, from `to`: measured over the points themselves, so that two copies of one structure read 0. */
export function rmsdOver(fit: Fit, from: readonly Point[], to: readonly Point[]): number {
  if (!from.length) return 0;
  return Math.sqrt(from.reduce((s, p, i) => s + apart(carried(fit, p), to[i]) ** 2, 0) / from.length);
}

/** How far points must spread off the line that runs best through them, at least, for a turn about that line to be told: the root of their mean square distance from it, in ångströms. */
export const OFF_LINE = 0.1;

/** Whether points fix a turn: three or more, not in a line (`OFF_LINE`) - as two always are, and one. */
export function fixesTurn(ps: readonly Point[]): boolean {
  const v = about(ps, middle(ps));
  const m = [0, 1, 2].map(() => [0, 0, 0]);
  for (let i = 0; i < v.length; i += 3) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) m[j][k] += v[i + j] * v[i + k];
  const spread = eigen(m).values.sort((x, y) => y - x);
  return Math.sqrt(Math.max(0, spread[1] + spread[2]) / ps.length) > OFF_LINE;
}
