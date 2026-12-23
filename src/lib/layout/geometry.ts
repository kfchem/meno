/** Plane geometry for the layout engine: points, turns and mirrors. */

import * as ownMath from "../ownMath";

export type Point = { x: number; y: number };

// (the sign of a volume as drawn is the core's: lib/chem/perception/stereo/senses)
export { drawnVolume } from "../chem/perception/stereo/senses";

export const pt = (x: number, y: number): Point => ({ x, y });
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
export const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;
export const len = (a: Point): number => ownMath.hypot(a.x, a.y);
export const dist = (a: Point, b: Point): number => ownMath.hypot(a.x - b.x, a.y - b.y);
export const angleOf = (a: Point): number => ownMath.atan2(a.y, a.x);
/**
 * How near two measures of a drawing - two strains, an angle and its limit - may come and still be one, a tie that exact arithmetic
 * would make and a stated rule breaks, not the last bits of how each was worked out: far above a last bit, far below anything seen
 * (docs/LAYOUT-2D.md, *The same drawing in every engine*).
 */
export const TIE = 1e-9;
/** The unit vector at `angle` radians. */
export const dir = (angle: number): Point => ({ x: ownMath.cos(angle), y: ownMath.sin(angle) });
export const rad = (deg: number): number => (deg * Math.PI) / 180;
export const deg = (r: number): number => (r * 180) / Math.PI;

export function norm(a: Point): Point {
  const l = len(a);
  return l > 1e-12 ? { x: a.x / l, y: a.y / l } : { x: 1, y: 0 };
}

export function rotate(a: Point, angle: number): Point {
  const c = ownMath.cos(angle);
  const s = ownMath.sin(angle);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}

/** An angle brought into (-pi, pi]. */
export function wrap(angle: number): number {
  let a = angle % (2 * Math.PI);
  if (a <= -Math.PI) a += 2 * Math.PI;
  if (a > Math.PI) a -= 2 * Math.PI;
  return a;
}

/** The reflection of `p` in the line through `a` and `b`. */
export function mirror(p: Point, a: Point, b: Point): Point {
  const d = norm(sub(b, a));
  const v = sub(p, a);
  const along = scale(d, dot(v, d));
  const across = sub(v, along);
  return add(a, sub(along, across));
}

export function centroid(points: readonly Point[]): Point {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  const n = Math.max(points.length, 1);
  return { x: x / n, y: y / n };
}

/**
 * How near, in bond lengths, an atom's mirror image must land on its partner
 * for a drawing to be its own mirror image: a drawing laid out symmetric is,
 * one with an atom a tenth of a bond off it is not.
 */
export const MIRROR_TOL = 0.05;

/**
 * The lines a drawing is its own mirror image in, as their directions in
 * radians (0 to pi): every point reflected lands within `tol` of a point of
 * the same kind, and every edge on an edge of the same kind. Such a line
 * passes through the points' centroid, and either the first point lies on
 * it or its partner lies across it: its partners give every line there can
 * be.
 */
export function mirrorLines(
  points: readonly Point[],
  kinds: readonly string[],
  edges: readonly (readonly [number, number, string])[],
  tol: number,
): number[] {
  const n = points.length;
  if (n < 2) return [];
  const c = centroid(points);
  const edgeKind = new Map<string, string>();
  for (const [a, b, k] of edges) edgeKind.set(a < b ? `${a},${b}` : `${b},${a}`, k);
  const r0 = dist(points[0], c);
  const lines: number[] = [];
  for (let j = 0; j < n; j++) {
    if (kinds[j] !== kinds[0] || Math.abs(dist(points[j], c) - r0) > tol) continue;
    // (the line through the first point, where it is its own partner; the
    // perpendicular bisector of the two otherwise)
    let t: number;
    if (j === 0) {
      if (r0 <= tol) continue;
      t = angleOf(sub(points[0], c));
    } else {
      const d = sub(points[j], points[0]);
      if (len(d) <= tol) continue;
      t = angleOf(d) + Math.PI / 2;
    }
    t = ((t % Math.PI) + Math.PI) % Math.PI;
    if (lines.some((u) => Math.abs(wrap(2 * (u - t))) < 1e-6)) continue;
    const far = add(c, dir(t));
    const image: number[] = [];
    for (let a = 0; a < n; a++) {
      const m = mirror(points[a], c, far);
      const b = points.findIndex((q, i) => kinds[i] === kinds[a] && dist(q, m) <= tol);
      if (b < 0) break;
      image.push(b);
    }
    if (image.length < n) continue;
    const kept = edges.every(([a, b, k]) => {
      const p = image[a];
      const q = image[b];
      return edgeKind.get(p < q ? `${p},${q}` : `${q},${p}`) === k;
    });
    if (kept) lines.push(t);
  }
  return lines;
}

/** Whether p lies inside the polygon (even-odd). */
export function insidePolygon(p: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Whether segments ab and cd cross (not merely touch at an end). */
export function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  // (written out, nothing made: asked for each step of each run of a macrocycle against every bond placed)
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const c1 = abx * (c.y - a.y) - aby * (c.x - a.x);
  const d1 = abx * (d.y - a.y) - aby * (d.x - a.x);
  if (!((c1 > 0 && d1 < 0) || (c1 < 0 && d1 > 0))) return false;
  const cdx = d.x - c.x;
  const cdy = d.y - c.y;
  const a1 = cdx * (a.y - c.y) - cdy * (a.x - c.x);
  const b1 = cdx * (b.y - c.y) - cdy * (b.x - c.x);
  return (a1 > 0 && b1 < 0) || (a1 < 0 && b1 > 0);
}

/**
 * The directions free round a ring atom: `count` of them splitting evenly the
 * widest gap between its bonds that no ring lies in (a ring lies in the gap
 * its centre is seen in). At a fusion of three rings every gap is 120
 * degrees, and only one of them is outside. Two of them - a pair on one
 * ring atom - `pairHalf` either side of straight out (`TIP_PAIR_HALF` on
 * the tip of a three-membered ring fused on another).
 */
export function splitOutside(
  taken: readonly number[],
  ringCentres: readonly number[],
  count: number,
  pairHalf = Math.PI / 6,
): number[] {
  if (count <= 0) return [];
  const sorted = [...taken].sort((p, q) => p - q);
  if (sorted.length < 2) return splitWidestGap(taken, count);
  let from = sorted[0];
  let gap = -1;
  sorted.forEach((t, i) => {
    const next = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 2 * Math.PI;
    const inside = ringCentres.some((c) => {
      let u = c - t;
      while (u < 0) u += 2 * Math.PI;
      while (u >= 2 * Math.PI) u -= 2 * Math.PI;
      return u > 1e-6 && u < next - t - 1e-6;
    });
    if (!inside && next - t > gap + 1e-9) {
      gap = next - t;
      from = t;
    }
  });
  if (gap < 0) return splitWidestGap(taken, count);
  // two on one ring atom - a gem-dimethyl - close together, 60 degrees
  // apart either side of straight out, as they are always drawn (IUPAC 2008
  // GR-4.2.3); not spread evenly over the room. (On a three-membered ring's
  // tip, 90 degrees apart: `TIP_PAIR_HALF`)
  if (count === 2 && gap > Math.PI / 2) {
    const mid = from + gap / 2;
    const half = Math.min(pairHalf, gap / 4);
    return [mid - half, mid + half];
  }
  return Array.from({ length: count }, (_, i) => from + (gap * (i + 1)) / (count + 1));
}

/**
 * How far either side of straight out a pair of groups on the tip of a three-membered ring fused on another ring is drawn: 45
 * degrees, the two 90 apart. At 30, IUPAC 2008 GR-4.2.3's 60 degrees apart, each carries on one of the triangle's sides, and
 * with the larger ring's bond through the fusion atom in line too (a six-membered ring's), one straight line runs on through
 * ring bond, side and group, the other group crossing it: the triangle is hard to see. GR-4.2.3 allows 90 on four-membered rings;
 * on a three-membered ring's tip it is the maintainer's ruling.
 */
export const TIP_PAIR_HALF = Math.PI / 4;

/**
 * The directions free around a point, given the directions already taken:
 * `count` directions splitting the widest gap between them evenly. With
 * nothing taken, `count` directions evenly round, the first at `start`.
 */
export function splitWidestGap(taken: readonly number[], count: number, start = 0): number[] {
  if (count <= 0) return [];
  if (!taken.length) {
    return Array.from({ length: count }, (_, i) => start + (i * 2 * Math.PI) / count);
  }
  const sorted = [...taken].sort((p, q) => p - q);
  let from = sorted[0];
  let gap = -1;
  sorted.forEach((t, i) => {
    const next = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 2 * Math.PI;
    if (next - t > gap + 1e-9) {
      gap = next - t;
      from = t;
    }
  });
  return Array.from({ length: count }, (_, i) => from + (gap * (i + 1)) / (count + 1));
}

