/**
 * The terms of MMFF94 laid out for its inner loops, and their energy with its gradient (T. A. Halgren, J. Comput. Chem. 1996, 17, 490,
 * equations 2 to 8 and 13). Each kind's lists are flat: the atoms of a term as offsets into the coordinates, its numbers beside them.
 * Nothing is made in a call. Energies in kcal/mol, lengths in angstroms, angles in degrees as the paper's constants are.
 */

/** Two atoms' offsets; half the force constant in kcal/mol, the length. */
export type Bonds = { at: Int32Array; of: Float64Array };
/** Three atoms' offsets, the middle one second; whether in line; half the force constant, the size, the lengths of the two bonds, their stretch-bend constants. */
export type Angles = { at: Int32Array; line: Uint8Array; of: Float64Array };
/** Four atoms' offsets, the centre second; half the constant, one for the three angles. */
export type OutOfPlane = { at: Int32Array; of: Float64Array };
/** Four atoms' offsets along the turn; half of V1, V2 and V3. */
export type Torsions = { at: Int32Array; of: Float64Array };
/** For each atom `i`, its partners' offsets from `first[i]` to `first[i + 1]`; for each pair one over its distance, its depth, and the product of the charges in kcal/mol A. `square`: a dielectric that grows with the distance. */
export type Pairs = { first: Int32Array; others: Int32Array; of: Float64Array; square: boolean };

const RADIAN = Math.PI / 180;
/** From md A to kcal/mol; and the same with an angle in degrees, once and squared (the paper prints these two rounded, 2.51210 and 0.043844). */
export const STRETCH = 143.9325;
export const STRETCH_BEND = STRETCH * RADIAN;
export const BEND = STRETCH * RADIAN * RADIAN;
export const COULOMB = 332.0716;
const CUBIC_STRETCH = -2;
const QUARTIC_STRETCH = (7 / 12) * CUBIC_STRETCH * CUBIC_STRETCH;
/** The cubic part of the bend, for a degree (0.4 for a radian). */
const CUBIC_BEND = -0.4 * RADIAN;
const BUFFER = 0.05;
const DEGREES = 1 / RADIAN;
/** Under this sine an angle is a straight one, and which way it would open is not known: no force. */
const STRAIGHT = 1e-8;
/** Under this square of a sine an angle at a torsion's middle atoms is a straight one, and the torsion says nothing. */
const IN_LINE = 1e-10;

export function bondEnergy({ at, of }: Bonds, x: Float64Array, g: Float64Array | null): number {
  let sum = 0;
  for (let t = 0; t < at.length; t += 2) {
    const i = at[t];
    const j = at[t + 1];
    const dx = x[i] - x[j];
    const dy = x[i + 1] - x[j + 1];
    const dz = x[i + 2] - x[j + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const out = d - of[t + 1];
    sum += of[t] * out * out * (1 + out * (CUBIC_STRETCH + out * QUARTIC_STRETCH));
    if (!g || d === 0) continue;
    const f = (of[t] * out * (2 + out * (3 * CUBIC_STRETCH + out * 4 * QUARTIC_STRETCH))) / d;
    g[i] += f * dx;
    g[i + 1] += f * dy;
    g[i + 2] += f * dz;
    g[j] -= f * dx;
    g[j + 1] -= f * dy;
    g[j + 2] -= f * dz;
  }
  return sum;
}

/** The angles' energy, and the stretch-bends' apart in `coupled[0]`: both need the same angle. */
export function angleEnergy({ at, line, of }: Angles, x: Float64Array, g: Float64Array | null, coupled: Float64Array): number {
  let sum = 0;
  let both = 0;
  for (let t = 0, m = 0, p = 0; t < at.length; t += 3, m++, p += 6) {
    const i = at[t];
    const j = at[t + 1];
    const k = at[t + 2];
    const ax = x[i] - x[j];
    const ay = x[i + 1] - x[j + 1];
    const az = x[i + 2] - x[j + 2];
    const bx = x[k] - x[j];
    const by = x[k + 1] - x[j + 1];
    const bz = x[k + 2] - x[j + 2];
    const a = Math.sqrt(ax * ax + ay * ay + az * az);
    const b = Math.sqrt(bx * bx + by * by + bz * bz);
    if (a === 0 || b === 0) continue;
    const c = (ax * bx + ay * by + az * bz) / (a * b);
    // (f: by the cosine; u and w: by the two lengths)
    let f = 0;
    let u = 0;
    let w = 0;
    if (line[m]) {
      sum += of[p] * (1 + c);
      f = of[p];
    } else {
      const nx = ay * bz - az * by;
      const ny = az * bx - ax * bz;
      const nz = ax * by - ay * bx;
      const s = Math.sqrt(nx * nx + ny * ny + nz * nz) / (a * b);
      const open = Math.atan2(s, c) * DEGREES - of[p + 1];
      const first = of[p + 4];
      const second = of[p + 5];
      const pull = first * (a - of[p + 2]) + second * (b - of[p + 3]);
      sum += of[p] * open * open * (1 + CUBIC_BEND * open);
      both += pull * open;
      if (s > STRAIGHT) f = (-DEGREES * (of[p] * open * (2 + 3 * CUBIC_BEND * open) + pull)) / s;
      u = (first * open) / a;
      w = (second * open) / b;
    }
    if (!g) continue;
    const per = f / (a * b);
    const v = u - (f * c) / (a * a);
    const z = w - (f * c) / (b * b);
    const px = per * bx + v * ax;
    const py = per * by + v * ay;
    const pz = per * bz + v * az;
    const qx = per * ax + z * bx;
    const qy = per * ay + z * by;
    const qz = per * az + z * bz;
    g[i] += px;
    g[i + 1] += py;
    g[i + 2] += pz;
    g[k] += qx;
    g[k + 1] += qy;
    g[k + 2] += qz;
    g[j] -= px + qx;
    g[j + 1] -= py + qy;
    g[j + 2] -= pz + qz;
  }
  coupled[0] = both;
  return sum;
}

/** Each of the three neighbours in turn out of the plane of the centre and the other two. */
export function outOfPlaneEnergy({ at, of }: OutOfPlane, x: Float64Array, g: Float64Array | null): number {
  let sum = 0;
  for (let t = 0, p = 0; t < at.length; t += 4, p++) {
    const o = at[t + 1];
    for (let turn = 0; turn < 3; turn++) {
      const i = at[turn === 2 ? t + 2 : t];
      const j = at[turn === 0 ? t + 2 : t + 3];
      const k = at[turn === 0 ? t + 3 : turn === 1 ? t + 2 : t];
      const ax = x[i] - x[o];
      const ay = x[i + 1] - x[o + 1];
      const az = x[i + 2] - x[o + 2];
      const bx = x[j] - x[o];
      const by = x[j + 1] - x[o + 1];
      const bz = x[j + 2] - x[o + 2];
      const cx = x[k] - x[o];
      const cy = x[k + 1] - x[o + 1];
      const cz = x[k + 2] - x[o + 2];
      const nx = ay * bz - az * by;
      const ny = az * bx - ax * bz;
      const nz = ax * by - ay * bx;
      const nn = nx * nx + ny * ny + nz * nz;
      const cc = cx * cx + cy * cy + cz * cz;
      if (nn === 0 || cc === 0) continue;
      const per = 1 / Math.sqrt(nn * cc);
      const s = Math.max(-1, Math.min(1, (nx * cx + ny * cy + nz * cz) * per));
      const angle = Math.asin(s) * DEGREES;
      sum += of[p] * angle * angle;
      if (!g) continue;
      const cos = Math.sqrt(1 - s * s);
      if (cos < STRAIGHT) continue;
      const f = (2 * DEGREES * of[p] * angle) / cos;
      const u = f * per;
      const v = (f * s) / nn;
      const w = (f * s) / cc;
      const mx = u * cx - v * nx;
      const my = u * cy - v * ny;
      const mz = u * cz - v * nz;
      const gcx = u * nx - w * cx;
      const gcy = u * ny - w * cy;
      const gcz = u * nz - w * cz;
      const gax = by * mz - bz * my;
      const gay = bz * mx - bx * mz;
      const gaz = bx * my - by * mx;
      const gbx = my * az - mz * ay;
      const gby = mz * ax - mx * az;
      const gbz = mx * ay - my * ax;
      g[i] += gax;
      g[i + 1] += gay;
      g[i + 2] += gaz;
      g[j] += gbx;
      g[j + 1] += gby;
      g[j + 2] += gbz;
      g[k] += gcx;
      g[k + 1] += gcy;
      g[k + 2] += gcz;
      g[o] -= gax + gbx + gcx;
      g[o + 1] -= gay + gby + gcy;
      g[o + 2] -= gaz + gbz + gcz;
    }
  }
  return sum;
}

export function torsionEnergy({ at, of }: Torsions, x: Float64Array, g: Float64Array | null): number {
  let sum = 0;
  for (let t = 0, p = 0; t < at.length; t += 4, p += 3) {
    const i = at[t];
    const j = at[t + 1];
    const k = at[t + 2];
    const l = at[t + 3];
    // (a, b, c: the three bonds in turn; m and n square to the two planes)
    const ax = x[j] - x[i];
    const ay = x[j + 1] - x[i + 1];
    const az = x[j + 2] - x[i + 2];
    const bx = x[k] - x[j];
    const by = x[k + 1] - x[j + 1];
    const bz = x[k + 2] - x[j + 2];
    const cx = x[l] - x[k];
    const cy = x[l + 1] - x[k + 1];
    const cz = x[l + 2] - x[k + 2];
    const mx = ay * bz - az * by;
    const my = az * bx - ax * bz;
    const mz = ax * by - ay * bx;
    const nx = by * cz - bz * cy;
    const ny = bz * cx - bx * cz;
    const nz = bx * cy - by * cx;
    const mm = mx * mx + my * my + mz * mz;
    const nn = nx * nx + ny * ny + nz * nz;
    const bb = bx * bx + by * by + bz * bz;
    if (mm <= IN_LINE * bb * (ax * ax + ay * ay + az * az) || nn <= IN_LINE * bb * (cx * cx + cy * cy + cz * cz)) continue;
    const per = 1 / Math.sqrt(mm * nn);
    const c = (mx * nx + my * ny + mz * nz) * per;
    const v1 = of[p];
    const v2 = of[p + 1];
    const v3 = of[p + 2];
    sum += v1 * (1 + c) + 2 * v2 * (1 - c * c) + v3 * (1 + c * (4 * c * c - 3));
    if (!g) continue;
    const f = v1 - 4 * v2 * c + v3 * (12 * c * c - 3);
    // (the cosine's gradient at m and at n, then through the products to the bonds)
    const u = f * per;
    const v = (f * c) / mm;
    const w = (f * c) / nn;
    const mx1 = u * nx - v * mx;
    const my1 = u * ny - v * my;
    const mz1 = u * nz - v * mz;
    const nx1 = u * mx - w * nx;
    const ny1 = u * my - w * ny;
    const nz1 = u * mz - w * nz;
    const gax = by * mz1 - bz * my1;
    const gay = bz * mx1 - bx * mz1;
    const gaz = bx * my1 - by * mx1;
    const gcx = ny1 * bz - nz1 * by;
    const gcy = nz1 * bx - nx1 * bz;
    const gcz = nx1 * by - ny1 * bx;
    const gbx = my1 * az - mz1 * ay + cy * nz1 - cz * ny1;
    const gby = mz1 * ax - mx1 * az + cz * nx1 - cx * nz1;
    const gbz = mx1 * ay - my1 * ax + cx * ny1 - cy * nx1;
    g[i] -= gax;
    g[i + 1] -= gay;
    g[i + 2] -= gaz;
    g[j] += gax - gbx;
    g[j + 1] += gay - gby;
    g[j + 2] += gaz - gbz;
    g[k] += gbx - gcx;
    g[k + 1] += gby - gcy;
    g[k + 2] += gbz - gcz;
    g[l] += gcx;
    g[l + 1] += gcy;
    g[l + 2] += gcz;
  }
  return sum;
}

/** The van der Waals energy of the pairs, and that of their charges apart in `charged[0]`: both need the same distance. */
export function pairEnergy({ first, others, of, square }: Pairs, x: Float64Array, g: Float64Array | null, charged: Float64Array): number {
  let sum = 0;
  let charges = 0;
  for (let i = 0; i < first.length - 1; i++) {
    const I = 3 * i;
    const xi = x[I];
    const yi = x[I + 1];
    const zi = x[I + 2];
    let gx = 0;
    let gy = 0;
    let gz = 0;
    for (let m = first[i], p = 3 * first[i]; m < first[i + 1]; m++, p += 3) {
      const J = others[m];
      const dx = xi - x[J];
      const dy = yi - x[J + 1];
      const dz = zi - x[J + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const per = of[p];
      const r = d * per;
      const r2 = r * r;
      const r6 = r2 * r2 * r2;
      const near = 1 / (r + 0.07);
      const s = 1.07 * near;
      const s2 = s * s;
      const far = 1 / (r6 * r + 0.12);
      const deep = of[p + 1] * s2 * s2 * s2 * s;
      const well = 1.12 * far - 2;
      sum += deep * well;
      const apart = 1 / (d + BUFFER);
      const q = square ? of[p + 2] * apart * apart : of[p + 2] * apart;
      charges += q;
      if (!g || d === 0) continue;
      const f = (-7 * deep * (near * well + 1.12 * r6 * far * far) * per - (square ? 2 * q : q) * apart) / d;
      const fx = f * dx;
      const fy = f * dy;
      const fz = f * dz;
      gx += fx;
      gy += fy;
      gz += fz;
      g[J] -= fx;
      g[J + 1] -= fy;
      g[J + 2] -= fz;
    }
    if (!g) continue;
    g[I] += gx;
    g[I + 1] += gy;
    g[I + 2] += gz;
  }
  charged[0] = charges;
  return sum;
}
