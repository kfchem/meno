/**
 * The bounds a structure sets on every distance between its atoms (G. M. Crippen, T. F. Havel, Distance Geometry and Molecular
 * Conformation, Research Studies Press, 1988; the practice for small molecules: J. M. Blaney, J. S. Dixon, Rev. Comput. Chem. 1994, 5,
 * 299-335): a bond's length; across two bonds, what the angle between them puts apart; across three, from cis to trans, or one of them where a double bond, a ring held flat
 * or a run of double bonds fixes it; past three, no nearer than a share of the two atoms' van der Waals radii. The lengths and angles are the caller's
 * (`Reference`) - a force field's own, or a plain filling: no number of one is here.
 *
 * **Across three bonds, worked out here.** Of a-b-c-d with b at the origin and c along x at L: a = (r cos A, r sin A, 0) and
 * d = (L - s cos D, s sin D cos w, s sin D sin w), A the angle at b, D the one at c, w the torsion. So
 * d(a,d)^2 = (L - r cos A - s cos D)^2 + (r sin A)^2 + (s sin D)^2 - 2 r s sin A sin D cos w: rising all the way from cis (w = 0) to trans. A
 * run of double bonds is one bond as long as all of it.
 */
import { vdwRadius } from "../elements";
import { smooth, openBounds, setBounds, type Bounds } from "./smooth";
import { sameSide, type Shape, type Structure3d, type Turn } from "./shape";
import * as ownMath from "../../ownMath";

/** The lengths and angles a structure is held to, from whoever knows them; in angstroms and radians. */
export type Reference = {
  /** How long the bond between two atoms is. */
  length(a: number, b: number): number;
  /** The angle a-b-c, of two atoms bonded to `b`; null where none is known (round a metal). */
  angle(a: number, b: number, c: number): number | null;
  /** How far a bond's length may be from it: twice that across two bonds, three times across three. */
  slack: number;
};

/** The nearest two atoms come, as a share of their van der Waals radii together: two bonds apart round an atom whose angles are not known, four, or farther. Meno's own, for a start only. */
const SHARE = { two: 0.55, four: 0.7, farther: 0.8, hydrogenBond: 0.65 } as const;
/** An H on one of these comes nearer to another of them: a hydrogen bond. */
const POLAR: ReadonlySet<string> = new Set(["N", "O", "F"]);
/** How far a flat bond's groups may turn out of the plane, and an allene's from square, in radians: 20 degrees. */
const OUT_OF_TURN = Math.PI / 9;
/** How much farther than the longest molecule two that no bond joins may be apart, in angstroms. */
const APART = 5;
/** How often the slack is doubled where the lengths and angles do not fit each other, a strained cage's: past it, no distances do. */
const LOOSENED_MOST = 3;

/** The distance a-d of a chain a-b-c-d (see the header), from its three lengths, its two angles and the cosine of its torsion. */
export function acrossThree(r: number, middle: number, s: number, atB: number, atC: number, cosTurn: number): number {
  const along = middle - r * ownMath.cos(atB) - s * ownMath.cos(atC);
  const [x, y] = [r * ownMath.sin(atB), s * ownMath.sin(atC)];
  return Math.sqrt(Math.max(0, along * along + x * x + y * y - 2 * x * y * cosTurn));
}

/** The distance a-c across two bonds, by the law of cosines. */
export const acrossTwo = (r: number, s: number, angle: number): number => Math.sqrt(Math.max(0, r * r + s * s - 2 * r * s * ownMath.cos(angle)));

type Range = [number, number];

/** The distances `structure` allows, as its bonds and the caller's lengths and angles give them, before they are smoothed. */
export function boundsOf(structure: Structure3d, { around, turns }: Shape, ref: Reference, loosened = 1): Bounds {
  const { atoms, bonds } = structure;
  const n = atoms.length;
  const slack = ref.slack * loosened;
  const b = openBounds(n);
  const met = (i: number, j: number) => vdwRadius(atoms[i].el) + vdwRadius(atoms[j].el);
  const near = new Map<number, Range>();
  const key = (i: number, j: number) => (i < j ? i * n + j : j * n + i);
  for (const { a, b: c } of bonds) {
    const l = ref.length(a, c);
    near.set(key(a, c), [l - slack, l + slack]);
  }
  /** Puts the ranges found over each way from one atom to another together by `join`, into those of the pairs that have none yet. */
  const found = (each: Map<number, Range[]>, join: (ranges: Range[]) => Range) => {
    for (const [k, ranges] of each) if (!near.has(k)) near.set(k, join(ranges));
  };
  const least = (rs: Range[]) => Math.min(...rs.map((r) => r[0]));
  const most = (rs: Range[]) => Math.max(...rs.map((r) => r[1]));
  const into = (each: Map<number, Range[]>, i: number, j: number, r: Range) => each.set(key(i, j), [...(each.get(key(i, j)) ?? []), r]);

  const two = new Map<number, Range[]>();
  around.forEach((of, c) => of.forEach((x, k) => of.slice(k + 1).forEach((y) => {
    const [angle, r, s] = [ref.angle(x, c, y), ref.length(x, c), ref.length(c, y)];
    const d = angle == null ? 0 : acrossTwo(r, s, angle);
    into(two, x, y, angle == null ? [SHARE.two * met(x, y), r + s] : [d - 2 * slack, Math.min(d + 2 * slack, r + s + 2 * slack)]);
  })));
  // (two ways round a ring of four: what either gives)
  found(two, (rs) => [least(rs), most(rs)]);

  const turned = new Map<string, Turn>();
  for (const t of turns) if (t.along.length === 2) turned.set(t.along.join(), t);
  const three = new Map<number, Range[]>();
  const across = (x: number, along: readonly number[], y: number, turn: Turn | undefined) => {
    const [i, j] = [along[0], along[along.length - 1]];
    const [r, s] = [ref.length(x, i), ref.length(j, y)];
    const long = along.slice(1).reduce((sum, a, k) => sum + ref.length(along[k], a), 0);
    const [p, q] = [ref.angle(x, i, along[1]), ref.angle(along[along.length - 2], j, y)];
    if (p == null || q == null) return into(three, x, y, [SHARE.four * met(x, y), r + long + s]);
    const at = (w: number) => acrossThree(r, long, s, p, q, ownMath.cos(w));
    const cis = turn?.flat ? sameSide(turn, x, y) : null;
    const [from, to] = turn && !turn.flat ? [Math.PI / 2 - OUT_OF_TURN, Math.PI / 2 + OUT_OF_TURN] : cis == null ? [0, Math.PI] : cis ? [0, OUT_OF_TURN] : [Math.PI - OUT_OF_TURN, Math.PI];
    into(three, x, y, [at(from) - 3 * slack, at(to) + 3 * slack]);
  };
  for (const { a, b: c } of bonds)
    for (const x of around[a]) for (const y of around[c]) if (x !== c && y !== a && x !== y) across(x, [a, c], y, turned.get(`${a},${c}`));
  for (const t of turns) if (t.along.length > 2) for (const x of t.groups[0]) for (const y of t.groups[1]) if (x !== y) across(x, t.along, y, t);
  // (more than one way of three bonds, across a ring of six: what all of them allow - or, where they do not agree, what any does)
  found(three, (rs) => {
    const [lo, hi] = [Math.max(...rs.map((r) => r[0])), Math.min(...rs.map((r) => r[1]))];
    return lo <= hi ? [lo, hi] : [least(rs), most(rs)];
  });

  const fourApart = new Set<number>();
  around.forEach((of) => of.forEach((x) => of.forEach((y) => { if (x < y) for (const p of around[x]) for (const q of around[y]) if (p !== q) fourApart.add(key(p, q)); })));
  const donor = (h: number) => atoms[h].el === "H" && around[h].some((x) => POLAR.has(atoms[x].el));
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const r = near.get(key(i, j));
      if (r) setBounds(b, i, j, Math.max(0, r[0]), r[1]);
      else {
        const bonded = (donor(i) && POLAR.has(atoms[j].el)) || (donor(j) && POLAR.has(atoms[i].el));
        setBounds(b, i, j, met(i, j) * (bonded ? SHARE.hydrogenBond : fourApart.has(key(i, j)) ? SHARE.four : SHARE.farther), Infinity);
      }
    }
  return b;
}

/**
 * The smoothed bounds of `structure` - with the slack doubled, as often as `LOOSENED_MOST`, where the lengths and angles do not fit each
 * other - and how many times it was; null where none fit.
 */
export function smoothedBounds(structure: Structure3d, shape: Shape, ref: Reference): { bounds: Bounds; loosened: number } | null {
  for (let k = 0; k <= LOOSENED_MOST; k++) {
    const bounds = boundsOf(structure, shape, ref, 1 << k);
    if (!smooth(bounds)) continue;
    // (molecules no bond joins: no farther apart than the longest is long, and a little)
    if (bounds.upper.includes(Infinity)) {
      const far = bounds.upper.reduce((m, u) => (u === Infinity ? m : Math.max(m, u)), 0) + APART;
      bounds.upper.forEach((u, at) => { if (u === Infinity) bounds.upper[at] = far; });
      if (!smooth(bounds)) continue;
    }
    return { bounds, loosened: k };
  }
  return null;
}
