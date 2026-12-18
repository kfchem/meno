/**
 * A bridged ring system with no chair to start from, drawn in the forms'
 * directions all the same: its solid (cage `embed`) seen from a side, every
 * bond of it set on the chair's direction nearest to where that bond is seen
 * (cageForms `chairDirections`; a three-ring's bonds also on those of a
 * regular triangle), and the bonds' lengths eased, as little as closes every
 * ring exactly, within the forms' own band. So a flat six-ring comes out with
 * its opposite sides parallel, a five-ring as an envelope or a half-chair on
 * the chair's lines, a three-ring a triangle on the side the solid has it -
 * each as the solid has it from that side, none by a rule of its own.
 *
 * The side is searched: every side from which no atom lies on another or on
 * a bond, no two bonds of an atom lie on one line, every bond crossing has
 * one bond clearly behind the other (drawn with a break), and every
 * stereocentre reads as given from where its atoms are and how near each is.
 * Of those, the ones with the fewest crossings - fewer than the drawing to be
 * replaced has, or none - then those that turn their bonds least from where
 * they are seen and ease their lengths least. What a choice of lines gives,
 * and what faults and crossings that drawing has, is worked out once for the
 * choice, not once for each side that gives it.
 */
import { segmentsCross, type Point } from "./geometry";
import { orderOf, type Molecule, type RingSystem } from "./perceive";
import { bondsWithin, crossV, dotV, normalise, subV, turnedConfigurations, type Vec3 } from "./cage";
import * as ownMath from "../ownMath";

/** How many drawings are offered, to be chosen among by what hangs from each. */
export const SEEN_OFFERED = 4;
/** How many drawings are set with their groups' first bonds and judged bare, at most, to find those offered. */
export const SEEN_TRIED = 12;
/** How many sides of the solid are looked from, spread evenly over half of it. */
export const SEEN_SIDES = 200;
/** The step, in degrees, by which the page is turned about each of them. */
export const SEEN_TURN = 15;
/** The band a bond's length is kept in, in bonds: the forms' own. */
export const SEEN_SHORTEST = 0.7;
export const SEEN_LONGEST = 1.25;
/** How near an atom may come to another it is not bonded to, and to a bond, in bonds: the forms' own. */
const NEAR = 0.45;
const ON_BOND = 0.2;
/** How far apart in depth two crossing bonds are, in bonds, for one to read as behind the other. */
export const SEEN_BEHIND = 0.25;
/** What easing the lengths counts for beside turning the bonds, in choosing among sides with as few crossings. */
const UNEVEN = 3;

type Dir = { x: number; y: number; key: number };

const rad = (deg: number) => (deg * Math.PI) / 180;

/** The lines a regular triangle's sides lie on, with a side level or upright. */
const TRIANGLE_LINES = [0, 30, 150];

/** Solves a small symmetric system by elimination; null where it has no one answer. */
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
    if (Math.abs(M[p][i]) < 1e-9) return null;
    [M[i], M[p]] = [M[p], M[i]];
    for (let j = i + 1; j < n; j++) {
      const f = M[j][i] / M[i][i];
      if (f === 0) continue;
      for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let t = M[i][n];
    for (let k = i + 1; k < n; k++) t -= M[i][k] * x[k];
    x[i] = t / M[i][i];
  }
  return x;
}

/** How many pairs of the bonds cross, and how many of those with neither bond clearly behind the other. */
export function crossingsSeen(
  pts: readonly Point[],
  bonds: readonly (readonly [number, number])[],
  depth?: readonly number[],
  /** Which bonds are single: a break shows only in a single bond crossed by a single bond. */
  single?: readonly boolean[],
): { crossings: number; unclear: number } {
  let crossings = 0;
  let unclear = 0;
  for (let i = 0; i < bonds.length; i++)
    for (let j = i + 1; j < bonds.length; j++) {
      const [a, b] = bonds[i];
      const [c, d] = bonds[j];
      if (a === c || a === d || b === c || b === d) continue;
      if (!segmentsCross(pts[a], pts[b], pts[c], pts[d])) continue;
      crossings++;
      if ((single && !(single[i] && single[j])) || (depth && Math.abs((depth[a] + depth[b]) / 2 - (depth[c] + depth[d]) / 2) < SEEN_BEHIND)) unclear++;
    }
  return { crossings, unclear };
}

/** How many pairs of a system's bonds cross in a drawing of it. */
export function systemCrossings(mol: Molecule, sys: RingSystem, pos: Map<number, Point>): number {
  const index = new Map(sys.atoms.map((a, i) => [a, i]));
  return crossingsSeen(sys.atoms.map((a) => pos.get(a)!), bondsWithin(mol, index)).crossings;
}

/** The solid drawn so from one side: where each atom is, the side, and the page's axes in the solid. */
export type SeenDrawing = { pts: Point[]; toViewer: Vec3; sx: Vec3; sy: Vec3; crossings: number; cost: number };

/**
 * The drawings of a solid seen so (the file's comment), those with the fewest crossings - and fewer than `fewerThan`, the crossings of
 * the drawing they would replace: none otherwise - the best first, at most `most`. `atoms` are the system's, `X` their places in the
 * solid, `lines` the chair's lines in degrees. An atom of a three-ring with no other bond in the system is set last, a regular triangle
 * on its bond on the side the solid has it from there. A drawing turned half round on the page, or seen from the solid's other side
 * (the same drawing mirrored), is the same drawing: the sides of half the solid and half the turns are looked from.
 */
export function seenDrawings(mol: Molecule, sys: RingSystem, atoms: readonly number[], X: readonly Vec3[], lines: readonly number[], most: number, fewerThan = Infinity): SeenDrawing[] {
  const all = new Map(atoms.map((a, i) => [a, i]));
  const threes = sys.rings.map((r) => mol.rings[r]).filter((r) => r.length === 3);
  const lastOf = new Map<number, [number, number]>();
  for (const r of threes) {
    const free = r.filter((a) => mol.neighbours[a].filter((b) => all.has(b)).length === 2);
    if (free.length === 1) lastOf.set(all.get(free[0])!, r.filter((a) => a !== free[0]).map((a) => all.get(a)!) as [number, number]);
  }
  // (the atoms set on the lines first, then those set last; `place` each atom's place in that order)
  const order0 = [...atoms.keys()].filter((i) => !lastOf.has(i));
  const lasts = [...lastOf.keys()];
  const own = [...order0, ...lasts].map((i) => atoms[i]);
  const place = new Map([...order0, ...lasts].map((i, k) => [i, k]));
  const n = order0.length;
  const N = own.length;
  const P = [...order0, ...lasts].map((i) => X[i]);
  const index = new Map(own.map((a, k) => [a, k]));
  const every = bondsWithin(mol, index);
  // (the bonds set on the lines first, in their order; then those of the atoms set last)
  const bonds = [...every.filter(([a, b]) => a < n && b < n), ...every.filter(([a, b]) => a >= n || b >= n)];
  const E = bonds.findIndex(([a, b]) => a >= n || b >= n) < 0 ? bonds.length : bonds.findIndex(([a, b]) => a >= n || b >= n);
  if (!E) return [];
  const mean = bonds.reduce((s, [a, b]) => s + ownMath.hypotOf(subV(P[a], P[b])), 0) / bonds.length;
  // (the lines each bond may lie on: the chair's, and for a three-ring's bonds a regular triangle's too)
  const dirsOf = (ls: readonly number[]): Dir[] => ls.flatMap((deg) => [deg, deg + 180].map((d) => ({ x: ownMath.cos(rad(d)), y: ownMath.sin(rad(d)), key: d })));
  const D = dirsOf(lines);
  const D3 = dirsOf([...lines, ...TRIANGLE_LINES.filter((t) => !lines.includes(t))]);
  const inThree = new Set(threes.filter((r) => r.every((a) => index.get(a)! < n)).flatMap((r) => r.map((a, k) => [index.get(a)!, index.get(r[(k + 1) % 3])!].sort((p, q) => p - q).join(","))));
  const choices = bonds.slice(0, E).map(([a, b]) => (inThree.has([a, b].sort((p, q) => p - q).join(",")) ? D3 : D));
  // (a tree through the atoms, and the rings its other bonds close)
  const parent = new Array<number>(n).fill(-1);
  const by = new Array<number>(n).fill(-1);
  const order: number[] = [0];
  const reached = new Set([0]);
  for (let k = 0; k < order.length; k++) {
    const u = order[k];
    for (let e = 0; e < E; e++) {
      const [a, b] = bonds[e];
      const v = a === u ? b : b === u ? a : -1;
      if (v < 0 || reached.has(v)) continue;
      reached.add(v);
      parent[v] = u;
      by[v] = e;
      order.push(v);
    }
  }
  if (order.length < n) return [];
  const signOn = (v: number) => (bonds[by[v]][1] === v ? 1 : -1);
  const pathTo = (v: number) => {
    const m = new Map<number, number>();
    for (; parent[v] >= 0; v = parent[v]) m.set(by[v], signOn(v));
    return m;
  };
  const inTree = new Set(by.filter((e) => e >= 0));
  const cycles: [number, number][][] = [];
  for (let e = 0; e < E; e++) {
    if (inTree.has(e)) continue;
    const [a, b] = bonds[e];
    const m = pathTo(a);
    m.set(e, 1);
    for (const [f, s] of pathTo(b)) {
      const t = (m.get(f) ?? 0) - s;
      if (t) m.set(f, t);
      else m.delete(f);
    }
    cycles.push([...m]);
  }
  const single = bonds.map(([a, b]) => orderOf(mol, own[a], own[b]) === 1);
  const bonded = new Set(bonds.map(([a, b]) => `${Math.min(a, b)},${Math.max(a, b)}`));
  const ends = order0.map((_, i) => bonds.slice(0, E).flatMap(([a, b], e): [number, number][] => (a === i ? [[e, 0]] : b === i ? [[e, 180]] : [])));
  // (the atoms with a bond out of the system that is not single: it goes straight away from the atom's bonds, and no break shows in it)
  const stiff = own.flatMap((a, i) => (mol.neighbours[a].some((b) => !index.has(b) && orderOf(mol, a, b) !== 1) ? [i] : []));

  /** The atoms set on the lines, by a choice of lines: the bonds' lengths eased least from 1 with every ring closed; null where one leaves the band or two bonds of an atom lie on one line. */
  const onLines = new Map<string, Point[] | null>();
  const onLinesOf = (key: string, dir: readonly Dir[]): Point[] | null => {
    const known = onLines.get(key);
    if (known !== undefined) return known;
    const made = (() => {
      for (const es of ends) {
        const ways = es.map(([e, turn]) => (dir[e].key + turn) % 360);
        if (new Set(ways).size < ways.length) return null;
      }
      const C: number[][] = [];
      for (const cy of cycles) {
        const rx = new Array<number>(E).fill(0);
        const ry = new Array<number>(E).fill(0);
        for (const [e, s] of cy) {
          rx[e] = s * dir[e].x;
          ry[e] = s * dir[e].y;
        }
        C.push(rx, ry);
      }
      const G = C.map((p) => C.map((q) => p.reduce((s, v, e) => s + v * q[e], 0)));
      const mu = solve(G, C.map((p) => p.reduce((s, v) => s + v, 0)));
      if (!mu) return null;
      const len = dir.map((_, e) => 1 - C.reduce((s, p, i) => s + p[e] * mu[i], 0));
      if (len.some((l) => l < SEEN_SHORTEST - 1e-9 || l > SEEN_LONGEST + 1e-9)) return null;
      const pts = new Array<Point>(n);
      pts[0] = { x: 0, y: 0 };
      for (const u of order.slice(1)) {
        const e = by[u];
        const s = signOn(u);
        pts[u] = { x: pts[parent[u]].x + s * len[e] * dir[e].x, y: pts[parent[u]].y + s * len[e] * dir[e].y };
      }
      return pts;
    })();
    onLines.set(key, made);
    return made;
  };
  /** The whole drawing, the atoms set last on their sides: its crossings, each pair of bonds; null where it has a fault whatever the depth. */
  const wholes = new Map<string, { pts: Point[]; pairs: [number, number][]; uneven: number } | null>();
  const wholeOf = (key: string, base: Point[], sides: readonly number[]) => {
    const known = wholes.get(key);
    if (known !== undefined) return known;
    const made = (() => {
      const pts = [...base];
      lasts.forEach((i, k) => {
        const [p, q] = lastOf.get(i)!.map((j) => base[place.get(j)!]);
        const h = (Math.sqrt(3) / 2) * sides[k];
        pts.push({ x: (p.x + q.x) / 2 - (q.y - p.y) * h, y: (p.y + q.y) / 2 + (q.x - p.x) * h });
      });
      for (let i = 0; i < N; i++)
        for (let j = i + 1; j < N; j++) if (!bonded.has(`${i},${j}`) && ownMath.sq(pts[i].x - pts[j].x) + ownMath.sq(pts[i].y - pts[j].y) < NEAR * NEAR) return null;
      for (let i = 0; i < N; i++)
        for (const [a, b] of bonds) {
          if (a === i || b === i) continue;
          const v = { x: pts[b].x - pts[a].x, y: pts[b].y - pts[a].y };
          const t = Math.max(0, Math.min(1, ((pts[i].x - pts[a].x) * v.x + (pts[i].y - pts[a].y) * v.y) / (v.x * v.x + v.y * v.y)));
          if (ownMath.sq(pts[i].x - pts[a].x - t * v.x) + ownMath.sq(pts[i].y - pts[a].y - t * v.y) < ON_BOND * ON_BOND) return null;
        }
      // (a bond out that is not single, a bond's length straight away from its atom's bonds: across a bond of the system or another
      // such bond, or its end on an atom or on a bond - no break shows in it, and it is set no other way)
      const outs: { i: number; end: Point }[] = [];
      for (const i of stiff) {
        let away = { x: 0, y: 0 };
        for (const [a, b] of bonds) {
          const j = a === i ? b : b === i ? a : -1;
          if (j < 0) continue;
          const l = Math.sqrt(ownMath.sq(pts[j].x - pts[i].x) + ownMath.sq(pts[j].y - pts[i].y));
          away = { x: away.x - (pts[j].x - pts[i].x) / l, y: away.y - (pts[j].y - pts[i].y) / l };
        }
        const l = Math.sqrt(away.x * away.x + away.y * away.y);
        if (l > 1e-6) outs.push({ i, end: { x: pts[i].x + away.x / l, y: pts[i].y + away.y / l } });
      }
      const offLine = (p: Point, a: Point, b: Point) => {
        const v = { x: b.x - a.x, y: b.y - a.y };
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * v.x + (p.y - a.y) * v.y) / (v.x * v.x + v.y * v.y)));
        return Math.sqrt(ownMath.sq(p.x - a.x - t * v.x) + ownMath.sq(p.y - a.y - t * v.y));
      };
      for (const { i, end } of outs) {
        if (pts.some((p, j) => j !== i && ownMath.sq(p.x - end.x) + ownMath.sq(p.y - end.y) < NEAR * NEAR)) return null;
        if (bonds.some(([a, b]) => a !== i && b !== i && (segmentsCross(pts[i], end, pts[a], pts[b]) || offLine(end, pts[a], pts[b]) < ON_BOND))) return null;
        for (const o of outs) {
          if (o.i === i) continue;
          if (segmentsCross(pts[i], end, pts[o.i], o.end) || offLine(end, pts[o.i], o.end) < ON_BOND) return null;
        }
      }
      const pairs: [number, number][] = [];
      for (let i = 0; i < bonds.length; i++)
        for (let j = i + 1; j < bonds.length; j++) {
          const [a, b] = bonds[i];
          const [c, d] = bonds[j];
          if (a === c || a === d || b === c || b === d || !segmentsCross(pts[a], pts[b], pts[c], pts[d])) continue;
          // (a crossing with a bond not single: no break shows which is behind)
          if (!(single[i] && single[j])) return null;
          pairs.push([i, j]);
        }
      const uneven = bonds.reduce((sum, [a, b]) => sum + ownMath.sq(Math.sqrt(ownMath.sq(pts[a].x - pts[b].x) + ownMath.sq(pts[a].y - pts[b].y)) - 1), 0);
      return { pts, pairs, uneven };
    })();
    wholes.set(key, made);
    return made;
  };

  // (each drawing once, from the side that turns its bonds least; one that does not read as given from a side may from another)
  const found = new Map<string, { pts: Point[]; crossings: number; cost: number; toViewer: Vec3; sx: Vec3; sy: Vec3 }>();
  let fewest = fewerThan - 1;
  for (let k = 0; k < SEEN_SIDES; k++) {
    const z = 1 - (k + 0.5) / SEEN_SIDES;
    const r = Math.sqrt(1 - z * z);
    const t = k * Math.PI * (3 - Math.sqrt(5));
    const toViewer: Vec3 = [r * ownMath.cos(t), r * ownMath.sin(t), z];
    const helper: Vec3 = Math.abs(toViewer[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const y0 = normalise(crossV(toViewer, helper));
    const x0 = crossV(y0, toViewer);
    const depth = P.map((p) => dotV(p, toViewer) / mean);
    const depthOf = new Map(own.map((a, i) => [a, depth[i]]));
    for (let turn = 0; turn < 180; turn += SEEN_TURN) {
      const c = ownMath.cos(rad(turn));
      const s = ownMath.sin(rad(turn));
      const sy: Vec3 = [c * y0[0] + s * x0[0], c * y0[1] + s * x0[1], c * y0[2] + s * x0[2]];
      const sx = crossV(sy, toViewer);
      let turned = 0;
      let key = "";
      const dir: Dir[] = [];
      for (let e = 0; e < E; e++) {
        const d = subV(P[bonds[e][1]], P[bonds[e][0]]);
        const w = { x: dotV(d, sx) / mean, y: dotV(d, sy) / mean };
        let pick = choices[e][0];
        let along = -Infinity;
        for (const u of choices[e]) {
          const here = u.x * w.x + u.y * w.y;
          if (here > along + 1e-12) [pick, along] = [u, here];
        }
        turned += Math.sqrt(w.x * w.x + w.y * w.y) - along;
        dir.push(pick);
        key += `${pick.key},`;
      }
      const base = onLinesOf(key, dir);
      if (!base) continue;
      // (each atom set last on the side of its bond the solid has it, seen from here)
      const sides = lasts.map((i) => {
        const [p, q] = lastOf.get(i)!.map((j) => place.get(j)!);
        const e2 = { x: base[q].x - base[p].x, y: base[q].y - base[p].y };
        const d = subV(P[place.get(i)!], P[p]);
        return Math.sign(e2.x * dotV(d, sy) - e2.y * dotV(d, sx)) || 1;
      });
      const wholeKey = key + sides.join("");
      const whole = wholeOf(wholeKey, base, sides);
      if (!whole || whole.pairs.length > fewest) continue;
      if (whole.pairs.some(([i, j]) => Math.abs((depth[bonds[i][0]] + depth[bonds[i][1]]) / 2 - (depth[bonds[j][0]] + depth[bonds[j][1]]) / 2) < SEEN_BEHIND)) continue;
      const crossings = whole.pairs.length;
      const cost = turned + UNEVEN * whole.uneven;
      const had = found.get(wholeKey);
      if (had && had.crossings <= crossings && had.cost <= cost + 1e-9) continue;
      if (turnedConfigurations(mol, own, new Map(own.map((a, i) => [a, whole.pts[i]])), depthOf) > 0) continue;
      fewest = crossings;
      found.set(wholeKey, { pts: whole.pts, crossings, cost, toViewer, sx: [sx[0] / mean, sx[1] / mean, sx[2] / mean], sy: [sy[0] / mean, sy[1] / mean, sy[2] / mean] });
    }
  }
  return [...found.values()]
    .filter((f) => f.crossings === fewest)
    .sort((p, q) => p.cost - q.cost)
    .slice(0, most)
    .map((f) => ({ ...f, pts: atoms.map((_, i) => f.pts[place.get(i)!]) }));
}
