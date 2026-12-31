/**
 * The terms of the Universal Force Field laid out for its inner loops, and their energy with its gradient. Each kind's lists are flat: the
 * atoms of a term as offsets into the coordinates, its numbers beside them. Angles and torsions are polynomials in a cosine, so no angle
 * is worked out and none has an exception.
 */

/** Two atoms' offsets; half the force constant, the natural length. */
export type Bonds = { at: Int32Array; of: Float64Array };
/** Three atoms' offsets, the middle one second; the five coefficients in the cosine's powers. */
export type Angles = { at: Int32Array; of: Float64Array };
/** Four atoms' offsets along the turn; half the barrier's share, with the sign of its best angle, and the fold. */
export type Torsions = { at: Int32Array; of: Float64Array };
/** The atom's offset, those of two neighbours that make the plane, and the third's; the constant's three products. */
export type Inversions = { at: Int32Array; of: Float64Array };
/** For each atom `i`, its partners' indices from `first[i]` to `first[i + 1]`; each atom's distance and the root of its depth. */
export type Contacts = { first: Int32Array; others: Int32Array; distance: Float64Array; depth: Float64Array };

/** A centre's offset, those of the atoms it is held in the middle of, and by how much. */
export type Centres = readonly { star: number; atoms: readonly number[]; constant: number }[];

/** An atom's offset, those of its neighbours, the numbers of `freeEnergy`, three for each neighbour, and by how much. */
export type Free = readonly { centre: number; atoms: readonly number[]; square: number; along: readonly (readonly [number, number, number])[]; constant: number }[];

/** Under this square of a sine an angle at a torsion's middle atoms is a straight one, and the torsion says nothing (0.6 degrees). */
const STRAIGHT = 1e-4;
/** The least cosine an inversion's gradient divides by: at a bond square to the plane the energy has an edge. */
const SQUARE = 1e-6;

export function bondEnergy({ at, of }: Bonds, x: Float64Array, g: Float64Array | null): number {
  let sum = 0;
  for (let t = 0; t < at.length; t += 2) {
    const [i, j] = [at[t], at[t + 1]];
    const dx = x[i] - x[j];
    const dy = x[i + 1] - x[j + 1];
    const dz = x[i + 2] - x[j + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const out = d - of[t + 1];
    sum += of[t] * out * out;
    if (!g || d === 0) continue;
    const f = (2 * of[t] * out) / d;
    g[i] += f * dx;
    g[i + 1] += f * dy;
    g[i + 2] += f * dz;
    g[j] -= f * dx;
    g[j + 1] -= f * dy;
    g[j + 2] -= f * dz;
  }
  return sum;
}

export function centreEnergy(centres: Centres, x: Float64Array, g: Float64Array | null): number {
  let sum = 0;
  for (const { star, atoms, constant } of centres)
    for (let k = 0; k < 3; k++) {
      let middle = 0;
      for (const i of atoms) middle += x[i + k];
      const out = x[star + k] - middle / atoms.length;
      sum += (constant / 2) * out * out;
      if (!g) continue;
      g[star + k] += constant * out;
      for (const i of atoms) g[i + k] -= (constant * out) / atoms.length;
    }
  return sum;
}

export function angleEnergy({ at, of }: Angles, x: Float64Array, g: Float64Array | null): number {
  let sum = 0;
  for (let t = 0, p = 0; t < at.length; t += 3, p += 5) {
    const i = at[t];
    const j = at[t + 1];
    const k = at[t + 2];
    const ax = x[i] - x[j];
    const ay = x[i + 1] - x[j + 1];
    const az = x[i + 2] - x[j + 2];
    const bx = x[k] - x[j];
    const by = x[k + 1] - x[j + 1];
    const bz = x[k + 2] - x[j + 2];
    const aa = ax * ax + ay * ay + az * az;
    const bb = bx * bx + by * by + bz * bz;
    if (aa === 0 || bb === 0) continue;
    const per = 1 / Math.sqrt(aa * bb);
    const c = (ax * bx + ay * by + az * bz) * per;
    sum += of[p] + c * (of[p + 1] + c * (of[p + 2] + c * (of[p + 3] + c * of[p + 4])));
    if (!g) continue;
    const f = of[p + 1] + c * (2 * of[p + 2] + c * (3 * of[p + 3] + 4 * c * of[p + 4]));
    const [u, v, w] = [f * per, (f * c) / aa, (f * c) / bb];
    const [px, py, pz] = [u * bx - v * ax, u * by - v * ay, u * bz - v * az];
    const [qx, qy, qz] = [u * ax - w * bx, u * ay - w * by, u * az - w * bz];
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
  return sum;
}

/**
 * The energy of the bonds round an atom with pairs of electrons among them, by the sum of the bonds' directions: the constant times the square
 * of what the sum's own square is out of `square` by, and times that of each direction's own polynomial in its product with the sum (`along`, the
 * lowest power first), whose roots are what the product may be.
 */
export function freeEnergy(terms: Free, x: Float64Array, g: Float64Array | null): number {
  let energy = 0;
  for (const { centre: j, atoms, square, along, constant } of terms) {
    const bonds = atoms.map((i) => {
      const d = [x[i] - x[j], x[i + 1] - x[j + 1], x[i + 2] - x[j + 2]];
      const per = 1 / (Math.hypot(d[0], d[1], d[2]) || 1);
      return { i, per, u: d.map((v) => v * per) };
    });
    const sum = [0, 1, 2].map((k) => bonds.reduce((t, { u }) => t + u[k], 0));
    const out = sum[0] ** 2 + sum[1] ** 2 + sum[2] ** 2 - square;
    const on = bonds.map(({ u }) => u[0] * sum[0] + u[1] * sum[1] + u[2] * sum[2]);
    energy += constant * (out * out + on.reduce((t, p, n) => t + (along[n][0] + p * (along[n][1] + p * along[n][2])) ** 2, 0));
    if (!g) continue;
    // (by each direction: through the sum, the same for all, and through its own product)
    const slopes = on.map((p, n) => 2 * (along[n][0] + p * (along[n][1] + p * along[n][2])) * (along[n][1] + 2 * p * along[n][2]));
    const all = [0, 1, 2].map((k) => 4 * out * sum[k] + bonds.reduce((t, { u }, n) => t + slopes[n] * u[k], 0));
    bonds.forEach(({ i, per, u }, n) => {
      const by = all.map((v, k) => v + slopes[n] * sum[k]);
      const inLine = by[0] * u[0] + by[1] * u[1] + by[2] * u[2];
      for (let k = 0; k < 3; k++) {
        const f = constant * per * (by[k] - inLine * u[k]);
        g[i + k] += f;
        g[j + k] -= f;
      }
    });
  }
  return energy;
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
    if (mm <= STRAIGHT * bb * (ax * ax + ay * ay + az * az) || nn <= STRAIGHT * bb * (cx * cx + cy * cy + cz * cz)) continue;
    const per = 1 / Math.sqrt(mm * nn);
    const c = (mx * nx + my * ny + mz * nz) * per;
    const half = of[p];
    const best = of[p + 1];
    const fold = of[p + 2];
    const c2 = c * c;
    const many = fold === 2 ? 2 * c2 - 1 : fold === 3 ? c * (4 * c2 - 3) : c2 * (c2 * (32 * c2 - 48) + 18) - 1;
    sum += half * (1 - best * many);
    if (!g) continue;
    const slope = fold === 2 ? 4 * c : fold === 3 ? 12 * c2 - 3 : c * (c2 * (192 * c2 - 192) + 36);
    const f = -half * best * slope;
    // (the cosine's gradient at m and at n, then through the products to the bonds)
    const [u, v, w] = [f * per, (f * c) / mm, (f * c) / nn];
    const [mx1, my1, mz1] = [u * nx - v * mx, u * ny - v * my, u * nz - v * mz];
    const [nx1, ny1, nz1] = [u * mx - w * nx, u * my - w * ny, u * mz - w * nz];
    const [gax, gay, gaz] = [by * mz1 - bz * my1, bz * mx1 - bx * mz1, bx * my1 - by * mx1];
    const [gcx, gcy, gcz] = [ny1 * bz - nz1 * by, nz1 * bx - nx1 * bz, nx1 * by - ny1 * bx];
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

export function inversionEnergy({ at, of }: Inversions, x: Float64Array, g: Float64Array | null): number {
  let sum = 0;
  for (let t = 0, p = 0; t < at.length; t += 4, p += 3) {
    const o = at[t];
    const i = at[t + 1];
    const j = at[t + 2];
    const k = at[t + 3];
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
    // (s: the sine of the angle between the third bond and the plane of the two)
    const s = (nx * cx + ny * cy + nz * cz) * per;
    const cos = Math.sqrt(Math.max(0, 1 - s * s));
    sum += of[p] + of[p + 1] * cos + of[p + 2] * (1 - 2 * s * s);
    if (!g) continue;
    const f = -(of[p + 1] * s) / Math.max(cos, SQUARE) - 4 * of[p + 2] * s;
    const [u, v, w] = [f * per, (f * s) / nn, (f * s) / cc];
    const [nx1, ny1, nz1] = [u * cx - v * nx, u * cy - v * ny, u * cz - v * nz];
    const [gcx, gcy, gcz] = [u * nx - w * cx, u * ny - w * cy, u * nz - w * cz];
    const [gax, gay, gaz] = [by * nz1 - bz * ny1, bz * nx1 - bx * nz1, bx * ny1 - by * nx1];
    const [gbx, gby, gbz] = [ny1 * az - nz1 * ay, nz1 * ax - nx1 * az, nx1 * ay - ny1 * ax];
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
  return sum;
}

export function contactEnergy({ first, others, distance, depth }: Contacts, x: Float64Array, g: Float64Array | null): number {
  let sum = 0;
  for (let i = 0; i < distance.length; i++) {
    const I = 3 * i;
    const xi = x[I];
    const yi = x[I + 1];
    const zi = x[I + 2];
    const [di, ei] = [distance[i], depth[i]];
    let gx = 0;
    let gy = 0;
    let gz = 0;
    for (let k = first[i]; k < first[i + 1]; k++) {
      const j = others[k];
      const J = 3 * j;
      const dx = xi - x[J];
      const dy = yi - x[J + 1];
      const dz = zi - x[J + 2];
      const per = 1 / (dx * dx + dy * dy + dz * dz);
      const q = di * distance[j] * per;
      const q3 = q * q * q;
      const e = ei * depth[j] * q3;
      sum += e * (q3 - 2);
      if (!g) continue;
      const f = -12 * e * (q3 - 1) * per;
      gx += f * dx;
      gy += f * dy;
      gz += f * dz;
      g[J] -= f * dx;
      g[J + 1] -= f * dy;
      g[J + 2] -= f * dz;
    }
    if (!g) continue;
    g[I] += gx;
    g[I + 1] += gy;
    g[I + 2] += gz;
  }
  return sum;
}
