/**
 * What a molecule is held to while it is brought to its lowest energy, each its own energy added to any field's (src/lib/entry.ts
 * `Restraint` says the same of the ones an entry carries, and an entry's are taken as they are):
 * - a distance between two atoms, `value` in angstroms: E = k d^2 / 2, d its distance from the value, k in kcal/mol/A^2;
 * - an angle of three, the middle one second, `value` in degrees: E = k a^2 / 2, a its angle from the value in radians, k in kcal/mol/rad^2;
 * - a dihedral of four, `value` in degrees as IUPAC signs it: E = k a^2 / 2, a the shorter way round;
 * - atoms fixed where they are: no spring, their places are no variables (./settle).
 * The gradient of the dihedral is that of A. Blondel and M. Karplus (J. Comput. Chem. 1996, 17, 1132-1141), which has no sine to divide by.
 */
import * as ownMath from "../../ownMath";

export type Restraint = { kind: "distance" | "angle" | "dihedral" | "fixed"; atoms: readonly number[]; value?: number; strength?: number; exact?: true };

/** The restraints laid out for the loop: the atoms' offsets into the places, four for each; the kind by how many atoms it takes; the value (angles in radians) and the strength. Fixed atoms apart. */
export type Held = { at: Int32Array; atoms: Uint8Array; of: Float64Array; fixed: ReadonlySet<number> };

/** The largest miss of each kind: a distance's in angstroms, an angle's and a dihedral's in degrees, the shorter way round; none where none of the kind is held. */
export type Missed = { distance: number | null; angle: number | null; dihedral: number | null };

const RADIAN = Math.PI / 180;
const TAKES = { distance: 2, angle: 3, dihedral: 4 } as const;
/** Under this sine an angle is a straight one, or none at all, and which way it would open or turn is not known: no force. */
const STRAIGHT = 1e-9;

/** `rows` as they are held for a molecule of `n` atoms; or, in words, why one of them cannot be. */
export function heldOf(rows: readonly Restraint[], n: number): Held | { refused: readonly string[] } {
  const refused: string[] = [];
  const terms: Restraint[] = [];
  const fixed = new Set<number>();
  rows.forEach((r, k) => {
    const said = `Restraint ${k + 1}, ${r.kind === "fixed" ? "atoms fixed" : r.kind === "angle" ? "an angle" : `a ${r.kind}`},`;
    const takes = r.kind === "fixed" ? null : TAKES[r.kind];
    if (takes === null ? !r.atoms.length : r.atoms.length !== takes) refused.push(`${said} names ${r.atoms.length} atoms`);
    else if (r.atoms.some((a) => !Number.isInteger(a) || a < 0 || a >= n)) refused.push(`${said} names an atom the molecule does not have`);
    else if (takes === null) for (const a of r.atoms) fixed.add(a);
    else if (new Set(r.atoms).size !== takes) refused.push(`${said} names an atom twice`);
    else if (r.exact) refused.push(`${said} is to be held exactly, and here one is held only by a strength`);
    else if (!Number.isFinite(r.value) || !Number.isFinite(r.strength) || !(r.strength! > 0)) refused.push(`${said} has no value or strength to hold it by`);
    else terms.push(r);
  });
  if (refused.length) return { refused };
  return {
    at: Int32Array.from(terms.flatMap(({ atoms: [a, b, c = 0, d = 0] }) => [3 * a, 3 * b, 3 * c, 3 * d])),
    atoms: Uint8Array.from(terms, (r) => r.atoms.length),
    of: Float64Array.from(terms.flatMap((r) => [r.kind === "distance" ? r.value! : r.value! * RADIAN, r.strength!])),
    fixed,
  };
}

/** `angle`, in radians, the shorter way round: from minus a half turn to a half turn. */
const shorter = (angle: number): number => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

/** How far restraint `t` is from its value at `x`, in angstroms or radians; the gradient of its energy added to `g`. */
function off({ at, atoms, of }: Held, t: number, x: Float64Array, g: Float64Array | null): number {
  const [value, k] = [of[2 * t], of[2 * t + 1]];
  const [i, j, l, m] = [at[4 * t], at[4 * t + 1], at[4 * t + 2], at[4 * t + 3]];
  // (the vectors along it: f from the second atom to the first, b from the second to the third)
  const [fx, fy, fz] = [x[i] - x[j], x[i + 1] - x[j + 1], x[i + 2] - x[j + 2]];
  const f = Math.sqrt(fx * fx + fy * fy + fz * fz);
  if (atoms[t] === 2) {
    const by = f - value;
    if (g && f > 0) push(g, i, j, (k * by * fx) / f, (k * by * fy) / f, (k * by * fz) / f);
    return by;
  }
  const [bx, by, bz] = [x[l] - x[j], x[l + 1] - x[j + 1], x[l + 2] - x[j + 2]];
  const b = Math.sqrt(bx * bx + by * by + bz * bz);
  // (the normal of the plane of the first three)
  const [px, py, pz] = [fy * bz - fz * by, fz * bx - fx * bz, fx * by - fy * bx];
  const p = Math.sqrt(px * px + py * py + pz * pz);
  if (atoms[t] === 3) {
    const wide = ownMath.atan2(p, fx * bx + fy * by + fz * bz) - value;
    if (g && p > STRAIGHT * f * b) {
      // (each end is pushed across its own bond, in the plane: the normal crossed with the bond)
      const [u, w] = [(k * wide) / (p * f * f), (k * wide) / (p * b * b)];
      push(g, i, j, u * (fy * pz - fz * py), u * (fz * px - fx * pz), u * (fx * py - fy * px));
      push(g, l, j, w * (py * bz - pz * by), w * (pz * bx - px * bz), w * (px * by - py * bx));
    }
    return wide;
  }
  const [hx, hy, hz] = [x[m] - x[l], x[m + 1] - x[l + 1], x[m + 2] - x[l + 2]];
  const h = Math.sqrt(hx * hx + hy * hy + hz * hz);
  // (the normal of the last three's plane: the two normals point one way where the four are cis)
  const [qx, qy, qz] = [hy * bz - hz * by, hz * bx - hx * bz, hx * by - hy * bx];
  const q = Math.sqrt(qx * qx + qy * qy + qz * qz);
  if (!(p > STRAIGHT * f * b && q > STRAIGHT * h * b)) return shorter(-value);
  const turn = shorter(ownMath.atan2(-along(px, py, pz, hx, hy, hz) * b, px * qx + py * qy + pz * qz) - value);
  if (g) {
    const [u, w] = [(k * turn * b) / (p * p), (-k * turn * b) / (q * q)];
    const [c, e] = [(fx * bx + fy * by + fz * bz) / (b * b), (hx * bx + hy * by + hz * bz) / (b * b)];
    // (the two outer atoms along the normals; the middle ones so that nothing moves or turns as a whole)
    push(g, i, j, u * px, u * py, u * pz);
    push(g, m, l, w * qx, w * qy, w * qz);
    push(g, j, l, c * u * px + e * w * qx, c * u * py + e * w * qy, c * u * pz + e * w * qz);
  }
  return turn;
}

const along = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): number => ax * bx + ay * by + az * bz;

/** A derivative added at one atom and taken from the other. */
function push(g: Float64Array, to: number, from: number, x: number, y: number, z: number): void {
  g[to] += x;
  g[to + 1] += y;
  g[to + 2] += z;
  g[from] -= x;
  g[from + 1] -= y;
  g[from + 2] -= z;
}

/** The restraints' own energy at `x`, its gradient added to `g`. */
export function heldEnergy(held: Held, x: Float64Array, g: Float64Array | null): number {
  let sum = 0;
  for (let t = 0; t < held.atoms.length; t++) {
    const by = off(held, t, x, g);
    sum += (held.of[2 * t + 1] * by * by) / 2;
  }
  return sum;
}

/** How far `x` came from what was to be held. */
export function missedAt(held: Held, x: Float64Array): Missed {
  const most: (number | null)[] = [null, null, null];
  held.atoms.forEach((takes, t) => (most[takes - 2] = Math.max(most[takes - 2] ?? 0, Math.abs(off(held, t, x, null)))));
  const degrees = (v: number | null) => (v === null ? null : v / RADIAN);
  return { distance: most[0], angle: degrees(most[1]), dihedral: degrees(most[2]) };
}
