/**
 * A bridged ring system drawn ring by ring in clean forms - the way a chemist draws a cage such as aconitine's: a chair lying, the rings
 * on it each in a form a reader knows (a chair lying or standing upright, a flat six-ring, an envelope seen from the side or from the
 * front), every bond on the chair's own directions (those of its ring bonds, their mirror images and the vertical).
 *
 * From each chair of the solid laid on the chair template, the system grows ring by ring, the ring sharing the most atoms with what is
 * placed first: a bond leaving an atom of a chair form takes that atom's axial or equatorial direction, as the solid has it; the ring's
 * other bonds take directions such that it closes as a form - a six-ring's opposite sides parallel and equal, a five-ring's sides at
 * most one level, each 0.7 to 1.25 long. A placement with an atom on an atom or a bond, two bonds of an atom on one line, or a centre
 * that reads otherwise with the solid's depth is thrown out. Of the drawings in which every ring of five and six has a form, those that
 * keep the most of the solid's chairs as chairs, nearest the solid seen from the same side, are offered.
 *
 * Each centre is then read one way: (A) an atom of a chair form whose two free positions stand at least 24 degrees apart - its groups
 * plain in their axial and equatorial positions; (C) an atom where a chair form is fused on, one position free - read from the forms;
 * (D) an atom of an envelope seen from the side alone, its group's first bond leaving it the clearest way - that bond plain, read by the
 * drawing's depth as a chair's groups are, where that reading says the centre as it is; (B) every other centre with a group - its group
 * leaves the cage the clearest way, on a wedge or hashes chosen so that the mark, read flat as any wedge is read, says the centre as it
 * is; (F), read more widely (`widerReading`), a bridgehead with none of these whose partner across the bridges has one - the rings can be
 * joined one way only. The layout (engine `layoutSystem`) chooses among the drawings offered by what hangs from them, and takes the result only where it
 * has no fault (engine `ruleFaults`); anything else is drawn as before.
 */
import { insidePolygon, segmentsCross, type Point } from "./geometry";
import { markFaults } from "./marksRead";
import { notConvex, sixRingDrawn } from "../chem/perception/projection/recognise";
import { ringShape } from "../chem/perception/projection/ringShape";
import type { Molecule, RingSystem } from "./perceive";
import type { Configuration } from "../chem/smiles";
import { readStereo as readDrawn, sameConfiguration, type DrawnAtom, type DrawnBond } from "./drawn";
import {
  affineFit,
  bondAngle,
  bondsWithin,
  contentOf,
  crossV,
  dotV,
  embed,
  bySystem,
  KEPT_SOLIDS,
  normalise,
  outward,
  ringTemplate,
  subV,
  turnedConfigurations,
  type CageView,
  type Vec3,
} from "./cage";
import { SEEN_OFFERED, SEEN_TRIED, seenDrawings } from "./cageSeen";
import * as ownMath from "../ownMath";

/** How a stereocentre of a system drawn by forms is read (the module's comment): A, B, C, D, E (its bonds in the system alone, `cageSeen`), F, or none. */
export type CentreMeans = "A" | "B" | "C" | "D" | "E" | "F" | "none";

/** How far apart, in degrees, a chair form's atom's two free positions must stand for its groups to be read by their positions. */
const POSITIONS_APART_DEG = 24;

/** How many placements of the system are kept at each step of its growth, the nearest the solid first. */
const BEAM_WIDTH = 400;

/** How many finished placements each chair of the solid hands on. */
const FINISHED_KEPT = 6;

/** How many drawings are offered, with their groups set, to be chosen among by what hangs from them. */
const VIEWS_OFFERED = 12;

function planeNormal(P: readonly Vec3[]): Vec3 {
  const c: Vec3 = [0, 1, 2].map((k) => P.reduce((s, p) => s + p[k], 0) / P.length) as Vec3;
  let n: Vec3 = [0, 0, 0];
  P.forEach((p, i) => {
    const w = crossV(subV(p, c), subV(P[(i + 1) % P.length], c));
    n = [n[0] + w[0], n[1] + w[1], n[2] + w[2]];
  });
  return normalise(n);
}

/** How near, in bonds, an atom may come to another (not bonded) and to a bond before a view is thrown out. */
const RULE_NEAR = 0.45;
const RULE_ON_BOND = 0.2;

/** Whether a ring system holds a planar ring: one whose every atom is trigonal or straight (an aromatic ring above all). */
export function planarRingIn(mol: Molecule, sys: RingSystem): boolean {
  const trigonal = (a: number) => Math.abs(bondAngle(mol, a) - (2 * Math.PI) / 3) < 1e-6 || Math.abs(bondAngle(mol, a) - Math.PI) < 1e-6;
  return sys.rings.some((r) => mol.rings[r].every(trigonal));
}


/** The chair's directions: those of the chair template's ring bonds, their mirror images and the vertical, each with the length the template gives it. */
function chairDirections(): { x: number; y: number; len: number; name: string }[] {
  const out: { x: number; y: number; len: number; name: string }[] = [];
  const add = (x: number, y: number, len: number) => {
    const l = ownMath.hypot(x, y);
    for (const sg of [1, -1]) {
      const u = { x: (sg * x) / l, y: (sg * y) / l };
      if (out.some((d) => Math.abs(d.x - u.x) < 1e-6 && Math.abs(d.y - u.y) < 1e-6)) continue;
      out.push({ ...u, len, name: `${Math.round((ownMath.atan2(u.y, u.x) * 180) / Math.PI)}` });
    }
  };
  for (const [top, bottom] of [[1, -1], [-1, 1]])
    for (const hand of [1, -1]) {
      const t = ringTemplate(top, bottom, hand);
      t.forEach((p, k) => {
        const q = t[(k + 1) % 6];
        const len = ownMath.hypot(q.x - p.x, q.y - p.y);
        add(q.x - p.x, q.y - p.y, len);
        add(q.x - p.x, -(q.y - p.y), len); // its mirror image
      });
    }
  add(0, 1, 1); // the vertical, an axial bond's
  return out;
}

/** The directions of D nearest a vector, nearest first. */
function nearestDirs(v: Point): { x: number; y: number; len: number; name: string }[] {
  const l = ownMath.hypot(v.x, v.y) || 1;
  return chairDirections().sort((p, q) => (q.x * v.x + q.y * v.y) / l - (p.x * v.x + p.y * v.y) / l);
}

/** Least squares: positions of the free atoms that fit the bond vectors best, `held` atoms kept (x and y apart: one linear system each). */
function solveOnVectors(n: number, bonds: readonly [number, number][], vec: readonly Point[], held: ReadonlyMap<number, Point>): Point[] {
  const free = [...Array(n).keys()].filter((i) => !held.has(i));
  const col = new Map(free.map((i, k) => [i, k]));
  const m = free.length;
  const solve = (axis: "x" | "y") => {
    const A = Array.from({ length: m }, () => new Array(m).fill(0));
    const r = new Array(m).fill(0);
    bonds.forEach(([a, b], k) => {
      // p_b - p_a = v
      const v = vec[k][axis];
      const ca = col.get(a);
      const cb = col.get(b);
      const ka = held.get(a)?.[axis] ?? 0;
      const kb = held.get(b)?.[axis] ?? 0;
      if (cb != null) { A[cb][cb] += 1; if (ca != null) A[cb][ca] -= 1; r[cb] += v + (ca == null ? ka : 0); }
      if (ca != null) { A[ca][ca] += 1; if (cb != null) A[ca][cb] -= 1; r[ca] += -v + (cb == null ? kb : 0); }
    });
    // Gaussian elimination (small, symmetric positive definite where every free atom reaches a held one)
    for (let i = 0; i < m; i++) {
      let piv = i;
      for (let j = i + 1; j < m; j++) if (Math.abs(A[j][i]) > Math.abs(A[piv][i])) piv = j;
      [A[i], A[piv]] = [A[piv], A[i]];
      [r[i], r[piv]] = [r[piv], r[i]];
      const d = A[i][i] || 1e-12;
      for (let j = i + 1; j < m; j++) {
        const f = A[j][i] / d;
        if (!f) continue;
        for (let k = i; k < m; k++) A[j][k] -= f * A[i][k];
        r[j] -= f * r[i];
      }
    }
    const x = new Array(m).fill(0);
    for (let i = m - 1; i >= 0; i--) {
      let t = r[i];
      for (let k = i + 1; k < m; k++) t -= A[i][k] * x[k];
      x[i] = t / (A[i][i] || 1e-12);
    }
    return x;
  };
  const xs = solve("x");
  const ys = solve("y");
  return [...Array(n).keys()].map((i) => held.get(i) ?? { x: xs[col.get(i)!], y: ys[col.get(i)!] });
}

type Box = { x0: number; x1: number; y0: number; y1: number };
/** The middle of the part of segment p-q inside box b (Liang-Barsky), or null where it misses it. */
function segInBox(p: Point, q: Point, b: Box): number | null {
  let t0 = 0;
  let t1 = 1;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const clip = (pp: number, qq: number) => {
    if (Math.abs(pp) < 1e-12) return qq >= 0;
    const r = qq / pp;
    if (pp < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (clip(-dx, p.x - b.x0) && clip(dx, b.x1 - p.x) && clip(-dy, p.y - b.y0) && clip(dy, b.y1 - p.y)) return t1 - t0 > 0.02 ? (t0 + t1) / 2 : null;
  return null;
}

type Dir = { x: number; y: number; deg: number };
const degOf = (v: Point) => (((ownMath.atan2(v.y, v.x) * 180) / Math.PI) % 360 + 360) % 360;
/** The chair's directions (`chairDirections`) as unit vectors, both ways along each line. */
function directions(): Dir[] {
  return chairDirections().map((d) => ({ x: d.x, y: d.y, deg: Math.round(degOf(d)) }));
}
const LEVEL: Dir[] = [{ x: 1, y: 0, deg: 0 }, { x: -1, y: 0, deg: 180 }];

/** Every simple cycle of `len` atoms through the given atoms, each in order round it. */
function cyclesOf(mol: Molecule, atoms: readonly number[], len: number): number[][] {
  const inside = new Set(atoms);
  const found = new Map<string, number[]>();
  const walk = (path: number[]) => {
    const last = path[path.length - 1];
    if (path.length === len) {
      if (mol.neighbours[last].includes(path[0])) {
        const k = [...path].sort((a, b) => a - b).join(",");
        if (!found.has(k)) found.set(k, path);
      }
      return;
    }
    for (const b of mol.neighbours[last]) if (inside.has(b) && !path.includes(b) && b > path[0]) walk([...path, b]);
  };
  for (const a of atoms) walk([a]);
  return [...found.values()];
}

type Placement = {
  pos: (Point | null)[];
  chairs: number[][];
  done: Set<number>;
  cost: number;
  forms: Map<number, string>;
};

type SideSpec = { fixed: Point } | { dir: Dir; lam: number };
/**
 * What a drawing of a ring system by its forms says beyond its places: how far down its ranking it came (`rank`), whether the rest of the
 * system stands above the chair it grew from (`restUp`), how far its bonds lie from the solid's seen from the same side (`cost`), each ring's
 * form, the wedge or hashes on each centre that needs one, how each centre is read, and each bond out of the system as it was set.
 */
export type FormsInfo = {
  rank: number;
  restUp: boolean;
  cost: number;
  forms: { ring: number[]; form: string; kind: string }[];
  wedges: { from: number; to: number; stereo: "up" | "down" }[];
  read: { atom: number; how: CentreMeans; angle?: number; forms: string[]; mark?: "wedge" | "hashes"; deg?: number; len?: number }[];
  exits: { from: number; to: number; deg: number; how: "axial" | "equatorial" | "snapped" | "free" | "marked" | "plain"; len?: number }[];
};

/** What two directions make with each other, for each two of `opts` (`p * opts.length + q`): whether they lie on one line, and how far a side on the second, within [0.7, 1.25], reaches least and most across the first and along it. */
type Between = { opts: readonly Dir[]; inLine: Uint8Array; across: [Float64Array, Float64Array]; along: [Float64Array, Float64Array] };

/** Whether two directions lie on one line. */
const onOneLine = (p: Point, q: Point) => Math.abs(p.x * q.y - p.y * q.x) / (ownMath.hypot(p.x, p.y) * ownMath.hypot(q.x, q.y)) < 1e-6;

function betweenEach(opts: readonly Dir[]): Between {
  const m = opts.length;
  const table = () => new Float64Array(m * m);
  const between: Between = { opts, inLine: new Uint8Array(m * m), across: [table(), table()], along: [table(), table()] };
  opts.forEach((g, p) =>
    opts.forEach((h, q) => {
      between.inLine[p * m + q] = onOneLine(g, h) ? 1 : 0;
      for (const [[least, most], d] of [[between.across, -g.y * h.x + g.x * h.y], [between.along, g.x * h.x + g.y * h.y]] as const) {
        least[p * m + q] = Math.min(0.7 * d, 1.25 * d);
        most[p * m + q] = Math.max(0.7 * d, 1.25 * d);
      }
    }),
  );
  return between;
}

/**
 * Whether a choice of directions for a five-ring's free sides (`choice`, one for each side of `free`, among `between`'s) can give no
 * form, by its directions alone, its other sides as `specs` has them and its atoms where `places` does: two sides level; two in a row on
 * one line - an atom's two ring bonds on one line; or a run of sides between two atoms placed that cannot reach from the one to the
 * other with every free side within [0.7, 1.25] - the sum of such sides is a zonotope, tested on the normals of its sides, outside which
 * the least squares cannot give a form in the band. Asked for each of the thousands of choices there are, so read from tables.
 */
function thrownOut(specs: readonly (Point | null)[], free: readonly number[], places: readonly (Point | null)[], between: Between): (choice: readonly number[]) => boolean {
  const L = specs.length;
  const { opts, inLine, across, along } = between;
  const m = opts.length;
  const levelOpts = opts.map((d) => Math.abs(d.y) < 1e-9);
  const level = specs.filter((v) => v && Math.abs(v.y) < 1e-6 * ownMath.hypot(v.x, v.y) + 1e-9).length;
  const always = level > 1 || specs.some((v, k) => v && specs[(k + 1) % L] && onOneLine(v, specs[(k + 1) % L]!));
  // each free side against a given one next to it, and against the next where that is free too
  const againstGiven = free.map((k) => opts.map((d) => [specs[(k + 1) % L], specs[(k + L - 1) % L]].some((v) => v && onOneLine(d, v))));
  const nextFree = free.map((k) => free.indexOf((k + 1) % L));
  // the runs of sides from each atom placed to the next round the ring: their free sides, and what these have to reach
  const placed = places.flatMap((p, k) => (p ? [k] : []));
  const runs = placed.flatMap((from, t) => {
    const to = placed[(t + 1) % placed.length];
    const sides = Array.from({ length: ((to - from + L - 1) % L) + 1 }, (_, d) => (from + d) % L);
    const reach = { x: places[to]!.x - places[from]!.x, y: places[to]!.y - places[from]!.y };
    for (const k of sides) {
      if (!specs[k]) continue;
      reach.x -= specs[k]!.x;
      reach.y -= specs[k]!.y;
    }
    const of = sides.flatMap((k) => (specs[k] ? [] : [free.indexOf(k)]));
    return of.length ? [{ of, across: opts.map((g) => -g.y * reach.x + g.x * reach.y), along: opts.map((g) => g.x * reach.x + g.y * reach.y) }] : [];
  });
  const outside = (of: readonly number[], choice: readonly number[], g: number, [least, most]: [Float64Array, Float64Array], reach: number) => {
    let lo = 0;
    let hi = 0;
    for (const h of of) {
      const at = g * m + choice[h];
      lo += least[at];
      hi += most[at];
    }
    return reach < lo - 2e-3 || reach > hi + 2e-3;
  };
  return (choice) => {
    if (always) return true;
    let levels = level;
    for (let g = 0; g < free.length; g++) {
      if (againstGiven[g][choice[g]]) return true;
      if (levelOpts[choice[g]] && ++levels > 1) return true;
      if (nextFree[g] >= 0 && inLine[choice[g] * m + choice[nextFree[g]]]) return true;
    }
    for (const run of runs) {
      for (const h of run.of) {
        const g = choice[h];
        if (outside(run.of, choice, g, across, run.across[g]) || outside(run.of, choice, g, along, run.along[g])) return true;
      }
    }
    return false;
  };
}

/** One equation: the unknowns it holds (`at`) and by what (`by`), what they come to (`r`), and its weight. */
type Row = { at: number[]; by: number[]; r: number; w: number };

/** Weighted least squares by the normal equations (small systems). */
function leastSquares(rows: readonly Row[], n: number): Float64Array | null {
  const A = Array.from({ length: n }, () => new Float64Array(n));
  const b = new Float64Array(n);
  for (const { at, by, r, w } of rows) {
    for (let p = 0; p < at.length; p++) {
      const weighed = w * by[p];
      b[at[p]] += weighed * r;
      for (let q = 0; q < at.length; q++) A[at[p]][at[q]] += weighed * by[q];
    }
  }
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[piv][i])) piv = j;
    if (piv !== i) {
      const [row, right] = [A[i], b[i]];
      A[i] = A[piv];
      b[i] = b[piv];
      A[piv] = row;
      b[piv] = right;
    }
    const from = A[i];
    if (Math.abs(from[i]) < 1e-12) return null;
    for (let j = i + 1; j < n; j++) {
      const row = A[j];
      const f = row[i] / from[i];
      if (!f) continue;
      for (let k = i; k < n; k++) row[k] -= f * from[k];
      b[j] -= f * b[i];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let t = b[i];
    for (let k = i + 1; k < n; k++) t -= A[i][k] * x[k];
    x[i] = t / A[i][i];
  }
  return x;
}

/**
 * Whether forms are read more widely than they were at first (engine `byWiderReading`): a bridgehead shown by its partner (F) counts as
 * shown, and two labels one above the other as apart once they do not touch. `could`: whether a view was let go that this would have kept.
 */
export const widerReading = { on: false, could: false };

/** The drawings found for the systems drawn last, by the molecule and the system's atoms: found once, however often the layout asks. */
const viewsFound = new Map<string, CageView | null>();

/**
 * A bridged ring system drawn ring by ring in clean forms (the module's comment), with its groups set and its centres marked: the best
 * drawing, its others (`views`) to be chosen among by what hangs from them. Null where no chair of the solid grows into a drawing in which
 * every ring of five and six has a form.
 */
export function formsView(mol: Molecule, given: RingSystem): CageView | null {
  const key = `${contentOf(mol)}#${[...given.atoms].sort((p, q) => p - q).join(",")}`;
  if (viewsFound.has(key)) return hopeful(viewsFound.get(key)!);
  const view = findFormsView(mol, given);
  viewsFound.set(key, view);
  if (viewsFound.size > KEPT_SOLIDS) viewsFound.delete(viewsFound.keys().next().value!);
  return hopeful(view);
}

/**
 * Of the views found, those whose drawing could still be taken (engine `ruleFaults`): every ring of five and six in a form a reader
 * knows, and every stereocentre shown by a chair's position, a chair fused on, or a mark of its own. None left: none, and the system is
 * laid out as it was before at once, not laid out by forms first to be refused at the end.
 */
function hopeful(found: CageView | null): CageView | null {
  if (!found) return null;
  const all = (found as CageView & { views?: CageView[] }).views ?? [found];
  const formed = all.filter((v) => v.rule && !v.rule.forms.some((f) => /other/.test(f.kind)) && !v.rule.read.some((r) => r.how === "none"));
  const left = widerReading.on ? formed : formed.filter((v) => !v.rule!.read.some((r) => r.how === "F"));
  if (left.length < formed.length) widerReading.could = true;
  if (!left.length) return null;
  if (left.length === all.length) return found;
  const first = left[0] as CageView & { views?: CageView[] };
  return { ...first, views: left } as CageView;
}

/** The most atoms round a bicycle's two larger bridges for its bridgeheads to be tied to each other: larger, one may point into the cage. */
const TIED_ROUND = 8;

/**
 * The bridgeheads tied to atom `a`: two small rings of the system that share a path of three atoms or more are a bicycle, the path's ends
 * its bridgeheads, and where the ring round the two is small as well (`TIED_ROUND`) only one of the two configurations of the one can be
 * built with the other's.
 */
export function bridgeheadsWith(mol: Molecule, sys: RingSystem, a: number): number[] {
  const rings = sys.rings.map((r) => mol.rings[r]).filter((r) => r.includes(a) && r.length <= TIED_ROUND);
  const tied = new Set<number>();
  rings.forEach((r, k) => {
    for (const q of rings.slice(k + 1)) {
      const shared = r.filter((x) => q.includes(x));
      if (shared.length < 3 || r.length + q.length - 2 * shared.length + 2 > TIED_ROUND) continue;
      // (an end of the shared path: one of its two neighbours in the ring shared, the other not)
      const ends = shared.filter((x) => mol.neighbours[x].filter((y) => shared.includes(y)).length === 1);
      if (ends.length === 2 && ends.includes(a)) tied.add(ends[0] === a ? ends[1] : ends[0]);
    }
  });
  return [...tied];
}

/** The faults of a drawing that no setting of the rest of its groups takes away: a group's first bond across another bond, its first atom on an atom or on a bond. */
const BARE_KINDS: ReadonlySet<string> = new Set(["group's bond across a ring bond, no break seen", "group's bond across another group's", "atom on a bond", "atom on an atom"]);

/**
 * Whether a drawing of a system as its solid is seen, bare - the system and each group's first atom where the drawing set it - could
 * not be taken whatever is laid out from it: a group's first bond across a bond of the system where no break can be seen, or across
 * another group's; or a group's first atom on an atom or on a bond, or inside a ring of the system as drawn. (The system's own faults
 * - atoms on atoms or bonds, a crossing unclear, a centre read the other way - the search has left out already.)
 */
export function bareFaults(mol: Molecule, atoms: readonly number[], view: CageView): boolean {
  const pos = new Map(view.pos);
  const depth: (number | undefined)[] = [];
  view.depth.forEach((z, a) => (depth[a] = z));
  view.hints.forEach((m, a) =>
    m.forEach((p, b) => {
      pos.set(b, p);
      depth[b] = view.depth.get(a);
    }),
  );
  if (formFaults(mol, [...pos.keys()], pos, atoms, { wedges: view.rule?.wedges ?? [], depth }).faults.some((f) => BARE_KINDS.has(f.kind))) return true;
  // (a group begun inside a ring of the drawing: it leaves across a bond, or stays where the ring's own bonds are read)
  const inSys = new Set(atoms);
  const rings = mol.rings.filter((r) => r.every((a) => inSys.has(a))).map((r) => r.map((a) => view.pos.get(a)!));
  for (const m of view.hints.values()) for (const p of m.values()) if (rings.some((r) => insidePolygon(p, r))) return true;
  return false;
}

/** How near the ring's axis the solid must have a bond for the bond to be drawn axial off a chair form, in degrees. */
const AXIAL_WITHIN_DEG = 25;

/**
 * The same of a bridged ring system as its solid is seen (cageSeen.ts): where no chair grows into a drawing, or the system holds a planar
 * ring - drawn in the plane the solid has it, its opposite sides parallel. Its groups set and its centres marked as the forms' are. Only
 * with fewer crossings than `fewerThan`, those of the drawing it would replace.
 */
export function seenFormsView(mol: Molecule, given: RingSystem, fewerThan: number): CageView | null {
  const key = `seen<${fewerThan}#${contentOf(mol)}#${[...given.atoms].sort((p, q) => p - q).join(",")}`;
  if (viewsFound.has(key)) return hopeful(viewsFound.get(key)!);
  const view = findFormsView(mol, given, true, fewerThan);
  viewsFound.set(key, view);
  if (viewsFound.size > KEPT_SOLIDS) viewsFound.delete(viewsFound.keys().next().value!);
  return hopeful(view);
}

function findFormsView(mol: Molecule, given: RingSystem, asSeen = false, fewerThan = Infinity): CageView | null {
  // (the system in the order its own structure gives, as its solid is found: what hangs from it changes neither)
  const sys = { ...given, atoms: [...given.atoms].sort(bySystem(mol, given.atoms)) };
  const atoms = sys.atoms;
  const n = atoms.length;
  const index = new Map(atoms.map((a, i) => [a, i]));
  const bonds = bondsWithin(mol, index);
  // (as seen: the solid the system's other drawings are found from)
  const X = embed(mol, atoms, !asSeen);
  const at = (a: number) => X[index.get(a)!];
  const bonded = new Uint8Array(n * n);
  for (const [a, b] of bonds) bonded[a * n + b] = 1;
  const isBond = (a: number, b: number) => bonded[Math.min(a, b) * n + Math.max(a, b)] === 1;
  const D = directions();
  const lines = D.filter((d) => d.deg < 180);
  // (what a five-ring's sides may lie on: the chair's directions, or level)
  const fiveBetween = betweenEach([...D, ...LEVEL]);
  // the rings asked a form: the system's own rings of five and six, its smallest set (system indices, in order round) - not every five- or
  // six-cycle: a cycle round a fused three-ring is no ring
  const rings = sys.rings
    .map((r) => mol.rings[r])
    .filter((r) => r.length === 5 || r.length === 6)
    .map((r) => r.map((a) => index.get(a)!));
  const normalOf = new Map<string, Vec3>();
  const ringNormal = (ring: number[]) => {
    const k = [...ring].sort((p, q) => p - q).join(",");
    if (!normalOf.has(k)) normalOf.set(k, planeNormal(ring.map((i) => X[i])));
    return normalOf.get(k)!;
  };
  const meanBond3 = bonds.reduce((s, [a, b]) => s + ownMath.hypotOf(subV(X[a], X[b])), 0) / bonds.length;
  const name = (i: number) => atoms[i];
  const formsKept = new Map<string, { set: [number, Point][]; form: string; chair: boolean }[]>();
  type RootResult = { ring: number[]; ok: boolean; cost?: number; state?: Placement; rv?: Point[]; view?: Vec3; fit?: { x: number[]; y: number[] }; finals?: Placement[] };
  const results: RootResult[] = [];
  const ringKeys = new Set(rings.map((r) => r.map(name).sort((p, q) => p - q).join(",")));
  const chairCycles = (asSeen ? [] : cyclesOf(mol, atoms, 6)).filter((r) => ringShape(mol, r, at).kind === "chair" && ringKeys.has([...r].sort((p, q) => p - q).join(",")));
  const kinds = [[1, -1], [-1, 1]];
  const grownRoots: { order: number[]; place: Point[]; res: ReturnType<typeof growFrom> }[] = [];
  for (const cycle of chairCycles) {
    const R = cycle.map(at);
    const c: Vec3 = [0, 1, 2].map((k) => R.reduce((sum, p) => sum + p[k], 0) / 6) as Vec3;
    const nrm = planeNormal(R);
    const h = R.map((p) => dotV(subV(p, c), nrm));
    for (const turn of [1, -1]) {
      for (let start = 0; start < 6; start++) {
        const k6 = (k: number) => (start + turn * k + 12) % 6;
        const order = [0, 1, 2, 3, 4, 5].map((k) => cycle[k6(k)]);
        const out0 = h[k6(0)] - (h[k6(1)] + h[k6(5)]) / 2;
        const out3 = h[k6(3)] - (h[k6(2)] + h[k6(4)]) / 2;
        for (const [top, bottom] of kinds) {
          for (const hand of [1, -1]) {
            const place = ringTemplate(top, bottom, hand);
            const fit = affineFit(order.map(at), place);
            if (fit.residual > 0.25) continue;
            const lx: Vec3 = [fit.x[0], fit.x[1], fit.x[2]];
            const ly: Vec3 = [fit.y[0], fit.y[1], fit.y[2]];
            const up = Math.sign(dotV(ly, nrm));
            if (Math.sign(out0) * up !== -top || Math.sign(out3) * up !== -bottom) continue;
            const view = normalise(crossV(lx, ly));
            if (dotV(subV(at(order[3]), at(order[0])), view) <= 0) continue;
            // (a chair laid as an earlier one turned half round, or mirrored in the page - the solid then seen from its other side, every
            // depth reversed - grows as that one did, turned or mirrored alike: taken so, not searched again)
            const MOVES: [number, number][] = [[-1, -1], [1, -1], [-1, 1]];
            let twin: (typeof grownRoots)[number] | undefined;
            let mv: [number, number] = [1, 1];
            for (const g of grownRoots) {
              if (!order.every((a) => g.order.includes(a))) continue;
              const j0 = g.order.indexOf(order[0]);
              const m = MOVES.find(([sx, sy]) => {
                const t = { x: place[0].x - sx * g.place[j0].x, y: place[0].y - sy * g.place[j0].y };
                return order.every((a, k) => {
                  const j = g.order.indexOf(a);
                  return Math.abs(sx * g.place[j].x + t.x - place[k].x) < 1e-9 && Math.abs(sy * g.place[j].y + t.y - place[k].y) < 1e-9;
                });
              });
              if (m) {
                twin = g;
                mv = m;
                break;
              }
            }
            let res: ReturnType<typeof growFrom>;
            if (twin) {
              const [sx, sy] = mv;
              const j0 = twin.order.indexOf(order[0]);
              const t = { x: place[0].x - sx * twin.place[j0].x, y: place[0].y - sy * twin.place[j0].y };
              const turnP = (p: Point | null) => (p ? { x: sx * p.x + t.x, y: sy * p.y + t.y } : null);
              const turnDeg = (d: number) => (((sx < 0 && sy < 0 ? d + 180 : sy < 0 ? 360 - d : 180 - d) % 360) + 360) % 360;
              const turnForm = (f: string) => f.replace(/\(([^)]*)\)/, (_m, list: string) => "(" + list.split(",").map((d) => d.replace(/^(\d+)/, (x) => String(turnDeg(Number(x))))).join(",") + ")");
              const turnS = (st: Placement): Placement => ({ ...st, pos: st.pos.map(turnP), forms: new Map([...st.forms].map(([r, f]) => [r, turnForm(f)])) });
              const g = twin.res;
              res = { ...g, ...(g.state ? { state: turnS(g.state) } : {}), ...(g.finals ? { finals: g.finals.map(turnS) } : {}), ...(g.rv ? { rv: bonds.map(([a, b]) => { const v = subV(X[b], X[a]); return { x: fit.x[0] * v[0] + fit.x[1] * v[1] + fit.x[2] * v[2], y: fit.y[0] * v[0] + fit.y[1] * v[1] + fit.y[2] * v[2] }; }) } : {}) };
            } else {
              res = growFrom(order.map((a) => index.get(a)!), place, fit, view);
              grownRoots.push({ order, place, res });
            }
            results.push({ ring: order, ...res, view, fit });
          }
        }
      }
    }
  }

  function growFrom(root: number[], place: Point[], fit: { x: number[]; y: number[] }, view: Vec3): { ok: boolean; cost?: number; state?: Placement; rv?: Point[]; finals?: Placement[] } {
    const proj = (p: Vec3): Point => ({ x: fit.x[0] * p[0] + fit.x[1] * p[1] + fit.x[2] * p[2], y: fit.y[0] * p[0] + fit.y[1] * p[1] + fit.y[2] * p[2] });
    const rv = bonds.map(([a, b]) => {
      const p = proj(subV(X[b], X[a]));
      return p;
    });
    const depth = new Map(atoms.map((a, i) => [a, dotV(X[i], view) / meanBond3]));
    const costOf = (pos: (Point | null)[]) => {
      let s = 0;
      bonds.forEach(([a, b], k) => {
        const p = pos[a];
        const q = pos[b];
        if (!p || !q) return;
        const v = { x: q.x - p.x, y: q.y - p.y };
        const w = rv[k];
        const lw = ownMath.hypot(w.x, w.y);
        const lv = ownMath.hypot(v.x, v.y);
        if (!lw || !lv) return;
        const cosA = Math.max(-1, Math.min(1, (v.x * w.x + v.y * w.y) / (lv * lw)));
        s += ownMath.acos(cosA) * lw;
      });
      return s;
    };
    const pos0: (Point | null)[] = new Array(n).fill(null);
    root.forEach((i, k) => (pos0[i] = place[k]));
    const rootKey = [...root].sort((p, q) => p - q).join(",");
    const rootRing = rings.findIndex((r) => [...r].sort((p, q) => p - q).join(",") === rootKey);
    const start: Placement = { pos: pos0, chairs: [root], done: new Set([rootRing]), cost: 0, forms: new Map([[rootRing, "root lying chair"]]) };
    // the direction a bond leaving atom a of a chair form for b is held to: axial or equatorial, as the solid has it
    const forced = (s: Placement, a: number, b: number): Point | null => {
      const ch = s.chairs.find((r) => r.includes(a) && !r.includes(b));
      if (!ch) return null;
      const k = ch.indexOf(a);
      const p = ch.map((i) => s.pos[i]!);
      const e = (m: number) => {
        const u = p[((m % 6) + 6) % 6];
        const v = p[(((m + 1) % 6) + 6) % 6];
        return { x: v.x - u.x, y: v.y - u.y };
      };
      const ringN = ringNormal(ch);
      const u = normalise(subV(X[b], X[a]));
      // (the textbook's axial: along the ring's axis on the side this atom puckers to - adjacent atoms' axial bonds point opposite ways)
      const side = Math.sign(dotV(subV(X[a], X[ch[(k + 1) % 6]]), ringN) + dotV(subV(X[a], X[ch[(k + 5) % 6]]), ringN)) || 1;
      const axial = dotV(u, ringN) * side > 0.5;
      // (a bond is held axial only where the solid has it within AXIAL_WITHIN_DEG of the ring's axis; otherwise it is free among the
      // chair's directions and the forms compete by how near they lie to the solid)
      if (axial && Math.abs(dotV(u, ringN)) < ownMath.cos((AXIAL_WITHIN_DEG * Math.PI) / 180)) return null;
      const nb = { x: p[(k + 5) % 6].x - p[k].x + p[(k + 1) % 6].x - p[k].x, y: p[(k + 5) % 6].y - p[k].y + p[(k + 1) % 6].y - p[k].y };
      if (axial) {
        const e0 = e(0), e1 = e(1), e2 = e(2);
        const A = { x: e0.x - e1.x + e2.x, y: e0.y - e1.y + e2.y };
        const used = [e0, e1, e2].map((v) => {
          const l = ownMath.hypot(v.x, v.y);
          return { x: v.x / l, y: v.y / l };
        });
        const cand = [...lines, { x: 0, y: 1, deg: 90 }].filter((d) => used.every((v) => Math.abs(v.x * d.y - v.y * d.x) > 1e-3));
        cand.sort((P, Q) => Math.abs(Q.x * A.x + Q.y * A.y) - Math.abs(P.x * A.x + P.y * A.y));
        const d = cand[0];
        const sgn = d.x * nb.x + d.y * nb.y;
        if (Math.abs(sgn) < 1e-6) {
          const w = proj(subV(X[b], X[a]));
          return w.x * d.x + w.y * d.y >= 0 ? { x: d.x, y: d.y } : { x: -d.x, y: -d.y };
        }
        return sgn > 0 ? { x: -d.x, y: -d.y } : { x: d.x, y: d.y };
      }
      const q = e(k + 1);
      const l = ownMath.hypot(q.x, q.y);
      const d = { x: q.x / l, y: q.y / l };
      const cx = p.reduce((t, v) => t + v.x, 0) / 6;
      const cy = p.reduce((t, v) => t + v.y, 0) / 6;
      return d.x * (p[k].x - cx) + d.y * (p[k].y - cy) > 0 ? d : { x: -d.x, y: -d.y };
    };
    // the placement's own fault over the atoms placed, if any: an atom on an atom or a bond, two bonds of an atom on one line, a centre
    // that reads otherwise with the solid's depth
    // (`was`: the drawing it was grown from, its atoms' faults looked for already - only what is new in it is looked at)
    const faultIn = (pos: (Point | null)[], was: (Point | null)[] | null): string | null => {
      const placed: number[] = [];
      for (let i = 0; i < n; i++) if (pos[i]) placed.push(i);
      const fresh = (i: number) => !was?.[i];
      for (const i of placed)
        for (const j of placed) {
          if (i >= j || !(fresh(i) || fresh(j)) || isBond(i, j)) continue;
          // (a length only where it may be short enough)
          const dx = pos[i]!.x - pos[j]!.x;
          const dy = pos[i]!.y - pos[j]!.y;
          if (Math.abs(dx) < RULE_NEAR && Math.abs(dy) < RULE_NEAR && ownMath.hypot(dx, dy) < RULE_NEAR) return "atom on atom";
        }
      const pb = bonds.filter(([a, b]) => pos[a] && pos[b]);
      for (const [a, b] of pb) {
        const P = pos[a]!;
        const vx = pos[b]!.x - P.x;
        const vy = pos[b]!.y - P.y;
        const l2 = vx * vx + vy * vy;
        const set = fresh(a) || fresh(b);
        for (const i of placed) {
          if (a === i || b === i || !(set || fresh(i))) continue;
          const S = pos[i]!;
          const t = Math.max(0, Math.min(1, ((S.x - P.x) * vx + (S.y - P.y) * vy) / l2));
          const dx = S.x - (P.x + t * vx);
          const dy = S.y - (P.y + t * vy);
          if (Math.abs(dx) < RULE_ON_BOND && Math.abs(dy) < RULE_ON_BOND && ownMath.hypot(dx, dy) < RULE_ON_BOND) return "atom on bond";
        }
      }
      const touched = new Set<number>();
      for (const [a, b] of pb) if (fresh(a) || fresh(b)) touched.add(a).add(b);
      for (const i of touched) {
        const vs = pb.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])).map((j) => {
          const v = { x: pos[j]!.x - pos[i]!.x, y: pos[j]!.y - pos[i]!.y };
          const l = ownMath.hypot(v.x, v.y);
          return { x: v.x / l, y: v.y / l };
        });
        for (let p = 0; p < vs.length; p++) for (let q = p + 1; q < vs.length; q++) if (Math.abs(vs[p].x * vs[q].y - vs[p].y * vs[q].x) < 0.05) return "two bonds on one line";
      }
      const pm = new Map(placed.map((i) => [atoms[i], pos[i]!]));
      if (turnedConfigurations(mol, placed.map(name), pm, depth) > 0) return "centre misread";
      return null;
    };
    // the forms ring `r` can take in placement `s`: each a new pos array, its form's name, and whether it is a chair form
    const forcedEdges = (s: Placement, r: number): number[] => {
      const ring = rings[r];
      const L = ring.length;
      return ring.flatMap((a, k) => {
        const b = ring[(k + 1) % L];
        if (!!s.pos[a] === !!s.pos[b]) return [];
        return (s.pos[a] ? forced(s, a, b) : forced(s, b, a)) ? [k] : [];
      });
    };
    // (an atom's place written out once: it stands in every drawing grown on from the one it was placed in)
    const texts = new WeakMap<Point, string>();
    const written = (p: Point) => {
      let text = texts.get(p);
      if (text === undefined) texts.set(p, (text = `${p.x.toFixed(9)},${p.y.toFixed(9)}`));
      return text;
    };
    const formsOf = (s: Placement, r: number, relax: ReadonlySet<number> = new Set()): { pos: (Point | null)[]; form: string; chair: boolean }[] => {
      const ring = rings[r];
      const L = ring.length;
      const specs: (Point | null)[] = ring.map((a, k) => {
        const b = ring[(k + 1) % L];
        const p = s.pos[a];
        const q = s.pos[b];
        if (p && q) return { x: q.x - p.x, y: q.y - p.y };
        if (relax.has(k)) return null;
        if (p) return forced(s, a, b);
        if (q) {
          const f = forced(s, b, a);
          return f ? { x: -f.x, y: -f.y } : null;
        }
        return null;
      });
      // (the forms a ring takes depend only on its placed atoms and its sides' given directions: kept, not worked out again for the next
      // placement that has them alike)
      const memoKey = `${r}|${[...relax].sort().join(",")}|${specs.map((v) => (v ? `${v.x.toFixed(9)},${v.y.toFixed(9)}` : "-")).join(";")}|${ring.map((a) => (s.pos[a] ? written(s.pos[a]!) : "-")).join(";")}`;
      const memo = formsKept.get(memoKey);
      if (memo) {
        return memo.map((m) => {
          const pos = [...s.pos];
          for (const [a, p] of m.set) pos[a] = p;
          return { pos, form: m.form, chair: m.chair };
        });
      }
      const result = formsOfRun(s, r, ring, L, specs);
      formsKept.set(memoKey, result.map((f) => ({ set: ring.filter((a) => !s.pos[a]).map((a) => [a, f.pos[a]!] as [number, Point]), form: f.form, chair: f.chair })));
      return result;
    };
    const formsOfRun = (s: Placement, _r: number, ring: number[], L: number, specs: (Point | null)[]): { pos: (Point | null)[]; form: string; chair: boolean }[] => {
      // free items: six-ring pairs (k, k+3) with neither known; five-ring edges not known
      let groups: number[][];
      if (L === 6) {
        groups = [];
        for (let k = 0; k < 3; k++) {
          const A = specs[k], B = specs[k + 3];
          if (A && B) {
            if (ownMath.hypot(A.x + B.x, A.y + B.y) > 1e-3 * 0 + 0.02) {
              // a known pair that is not antiparallel and equal: the same direction with another length is allowed only if lengths can follow
              return [];
            }
          } else if (A) specs[k + 3] = { x: -A.x, y: -A.y };
          else if (B) specs[k] = { x: -B.x, y: -B.y };
          else groups.push([k, k + 3]);
        }
      } else groups = specs.flatMap((v, k) => (v ? [] : [[k]]));
      if (groups.length > 4) return [];
      const opts = L === 6 ? D : [...D, ...LEVEL];
      const out: { pos: (Point | null)[]; form: string; chair: boolean }[] = [];
      const unknown = ring.filter((a) => !s.pos[a]);
      const varOf = new Map(unknown.map((a, i) => [a, 2 * i]));
      const nv = 2 * unknown.length + groups.length;
      const choice = groups.map(() => 0);
      const total = groups.reduce((t) => t * opts.length, 1);
      const outright = L === 5 ? thrownOut(specs, groups.map(([k]) => k), ring.map((a) => s.pos[a]), fiveBetween) : null;
      for (let combo = 0; combo < total; combo++) {
        let t = combo;
        for (let g = 0; g < groups.length; g++) {
          choice[g] = t % opts.length;
          t = Math.floor(t / opts.length);
        }
        if (outright?.(choice)) continue;
        const edge: SideSpec[] = specs.map((v) => (v ? { fixed: v } : { dir: D[0], lam: -1 }));
        groups.forEach((g, gi) => {
          const d = opts[choice[gi]];
          edge[g[0]] = { dir: d, lam: 2 * unknown.length + gi };
          if (g.length === 2) edge[g[1]] = { dir: { x: -d.x, y: -d.y, deg: (d.deg + 180) % 360 }, lam: 2 * unknown.length + gi };
        });
        if (L === 6) {
          // the three directions must be three lines
          const vs = [0, 1, 2].map((k) => ("dir" in edge[k] ? (edge[k] as { dir: Dir }).dir : (edge[k] as { fixed: Point }).fixed));
          let same = false;
          for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
            const lp = ownMath.hypot(vs[p].x, vs[p].y), lq = ownMath.hypot(vs[q].x, vs[q].y);
            if (Math.abs(vs[p].x * vs[q].y - vs[p].y * vs[q].x) / (lp * lq) < 0.05) same = true;
          }
          if (same) continue;
        }
        const rows: Row[] = [];
        for (let k = 0; k < L; k++) {
          const a = ring[k];
          const b = ring[(k + 1) % L];
          const e = edge[k];
          for (const ax of ["x", "y"] as const) {
            const row: Row = { at: [], by: [], r: 0, w: 1e4 };
            const add = (i: number, v: number) => {
              row.at.push(i);
              row.by.push(v);
            };
            const o = ax === "x" ? 0 : 1;
            if (s.pos[b]) row.r -= s.pos[b]![ax];
            else add(varOf.get(b)! + o, 1);
            if (s.pos[a]) row.r += s.pos[a]![ax];
            else add(varOf.get(a)! + o, -1);
            if ("fixed" in e) row.r += e.fixed[ax];
            else add(e.lam, -e.dir[ax]);
            if (row.at.length || Math.abs(row.r) > 1e-3) rows.push(row);
          }
        }
        // (a side between two atoms placed that is not as given)
        if (rows.some((row) => !row.at.length)) continue;
        for (let g = 0; g < groups.length; g++) rows.push({ at: [2 * unknown.length + g], by: [1], r: 1, w: 1 });
        const sol = nv ? leastSquares(rows, nv) : new Float64Array(0);
        if (!sol) continue;
        const bad = rows.some(({ at, by, r, w }) => w === 1e4 && Math.abs(at.reduce((v, i, p) => v + by[p] * sol[i], 0) - r) > 1e-3);
        if (bad) continue;
        const lams = groups.map((_, g) => sol[2 * unknown.length + g]);
        if (lams.some((l) => l < 0.7 || l > 1.25)) continue;
        const pos = [...s.pos];
        unknown.forEach((a) => (pos[a] = { x: sol[varOf.get(a)!], y: sol[varOf.get(a)! + 1] }));
        const P = ring.map((a) => pos[a]!);
        // the ring's own outline simple
        let crossing = false;
        for (let p = 0; p < L; p++)
          for (let q = p + 2; q < L; q++) {
            if (p === 0 && q === L - 1) continue;
            if (segmentsCross(P[p], P[(p + 1) % L], P[q], P[(q + 1) % L])) crossing = true;
          }
        if (crossing) continue;
        const E = P.map((p, k) => ({ x: P[(k + 1) % L].x - p.x, y: P[(k + 1) % L].y - p.y }));
        // every side on D (a five-ring: or horizontal, once), every length within the band
        const onD = (e: Point) => {
          const l = ownMath.hypot(e.x, e.y);
          return [...D, ...(L === 5 ? LEVEL : [])].some((d) => Math.abs(d.x * e.y - d.y * e.x) / l < 1e-3 && d.x * e.x + d.y * e.y > 0);
        };
        if (!E.every(onD)) continue;
        if (E.filter((e) => Math.abs(e.y) < 1e-6).length > (L === 5 ? 1 : 0)) continue;
        if (E.some((e) => ownMath.hypot(e.x, e.y) < 0.7 - 1e-6 || ownMath.hypot(e.x, e.y) > 1.25 + 1e-6)) continue;
        const convex = !notConvex(P);
        const dirs = E.map((e) => `${Math.round(degOf(e))}${Math.abs(ownMath.hypot(e.x, e.y) - 1) > 0.02 ? `:${ownMath.hypot(e.x, e.y).toFixed(2)}` : ""}`).join(",");
        let form: string;
        let chair = false;
        if (L === 6) {
          // (a ring with its opposite sides parallel: flat, or a chair - lying or upright, told where the drawing is finished, `kindOf`)
          chair = !convex;
          form = `${chair ? "chair" : "flat six-ring"} (${dirs})`;
        } else form = `five-ring ${convex ? "convex" : "concave"} (${dirs})`;
        out.push({ pos, form, chair });
      }
      return out;
    };
    let beam: Placement[] = [start];
    const target = rings.length;
    for (let level = 1; level < target; level++) {
      const next: Placement[] = [];
      const seen = new Set<string>();
      for (const s of beam) {
        const counts = rings.map((r, i) => (s.done.has(i) ? -1 : r.filter((a) => s.pos[a]).length));
        const most = Math.max(...counts);
        if (most < 2) continue;
        for (let r = 0; r < rings.length; r++) {
          if (counts[r] !== most) continue;
          // (a bond's axial or equatorial direction off a chair form is let go - free among the chair's directions - only where its ring
          // has no form with it; the fewest let go first)
          const fe = forcedEdges(s, r);
          const subsets: number[][] = [[]];
          for (let size = 1; size <= fe.length; size++) {
            const pick = (from: number, acc: number[]) => {
              if (acc.length === size) return void subsets.push(acc);
              for (let q = from; q < fe.length; q++) pick(q + 1, [...acc, fe[q]]);
            };
            pick(0, []);
          }
          let relaxedSize = -1;
          for (const sub of subsets) {
          if (relaxedSize >= 0 && sub.length > relaxedSize) break;
          for (const f of formsOf(s, r, new Set(sub))) {
            if (faultIn(f.pos, level > 1 ? s.pos : null)) continue;
            const child: Placement = { pos: f.pos, chairs: f.chair ? [...s.chairs, rings[r]] : s.chairs, done: new Set([...s.done, r]), cost: 0, forms: new Map([...s.forms, [r, f.form]]) };
            // rings now closed by others: each must be a form as it stands
            let ok = true;
            for (let q = 0; q < rings.length && ok; q++) {
              if (child.done.has(q) || !rings[q].every((a) => child.pos[a])) continue;
              const g = formsOf(child, q);
              if (!g.length) {
                ok = false;
                break;
              }
              child.done.add(q);
              child.forms.set(q, g[0].form + " (closed by others)");
              if (g[0].chair) child.chairs = [...child.chairs, rings[q]];
            }
            if (!ok) continue;
            const key = child.pos.map((p) => (p ? `${p.x.toFixed(3)},${p.y.toFixed(3)}` : "-")).join(";");
            if (seen.has(key)) continue;
            seen.add(key);
            child.cost = costOf(child.pos);
            next.push(child);
            relaxedSize = sub.length;
          }
          }
        }
      }
      next.sort((p, q) => p.cost - q.cost);
      beam = next.slice(0, BEAM_WIDTH);
      const finished = beam.filter((s) => s.done.size === target);
      if (finished.length) return { ok: true, cost: finished[0].cost, state: finished[0], rv, finals: finished.slice(0, FINISHED_KEPT) };
      if (!beam.length) return { ok: false };
    }
    const fin = beam.find((s) => s.done.size === target);
    return fin ? { ok: true, cost: fin.cost, state: fin, rv } : { ok: false };
  }

  // Of the drawings grown: first those with the most of the solid's chairs drawn as chair forms, then the least deviation from the solid
  // seen from the same side
  const solidChairs = new Set(chairCycles.map((r) => [...r].sort((p, q) => p - q).join(",")));
  const chairsKept = (st: Placement) => [...st.forms].filter(([r, f]) => solidChairs.has(rings[r].map(name).sort((p, q) => p - q).join(",")) && /chair/.test(f) && !/flat/.test(f)).length;
  // (ties in deviation - the same drawing turned half round - to the one with the rest of the system above its root, the lying chair below)
  const restUp = (o: RootResult) => {
    const rootSet = new Set(o.ring.map((a) => index.get(a)!));
    const ys = (inRoot: boolean) => o.state!.pos.flatMap((p, i) => (p && rootSet.has(i) === inRoot ? [p.y] : []));
    const mean = (v: number[]) => v.reduce((t, x) => t + x, 0) / (v.length || 1);
    return mean(ys(false)) > mean(ys(true)) ? 1 : 0;
  };
  const ok = results
    .filter((r) => r.ok)
    .sort((p, q) => chairsKept(q.state!) - chairsKept(p.state!) || (Math.abs(p.cost! - q.cost!) > 1e-6 ? p.cost! - q.cost! : restUp(q) - restUp(p)));
  // Every drawing that keeps the most chairs offered, the best few: its groups set and its centres marked (`withGroups`); the layout
  // sets what hangs from each and keeps the one with the fewest faults
  if (ok.length) {
    const most = Math.max(...ok.map((o) => chairsKept(o.state!)));
    const seenKey = new Set<string>();
    const cands: { o: RootResult; st: Placement }[] = [];
    for (const o of ok) {
      if (chairsKept(o.state!) !== most) continue;
      for (const st of o.finals ?? [o.state!]) {
        if (chairsKept(st) !== most) continue;
        // (the same drawing reached from another root or start: alike up to where it stands on the page)
        const placed = st.pos.filter((p): p is Point => !!p);
        const cx = placed.reduce((t, p) => t + p.x, 0) / placed.length;
        const cy = placed.reduce((t, p) => t + p.y, 0) / placed.length;
        const key = st.pos.map((p) => (p ? `${(p.x - cx).toFixed(2)},${(p.y - cy).toFixed(2)}` : "-")).join(";");
        if (seenKey.has(key)) continue;
        seenKey.add(key);
        cands.push({ o, st });
      }
    }
    cands.sort((p, q) => p.st.cost - q.st.cost);
    // (of two offered that are one drawing turned half round or mirrored, only the one with the rest above its chair is offered: the other
    // ties with it on everything but that)
    const offered = cands.slice(0, VIEWS_OFFERED).map((c, rank) => ({ ...c, rank }));
    const upOf = (c: { o: RootResult; st: Placement }) => {
      const rootSet = new Set(c.o.ring.map((a) => index.get(a)!));
      const ys = (inRoot: boolean) => c.st.pos.flatMap((p, i) => (p && rootSet.has(i) === inRoot ? [p.y] : []));
      const mean = (v: number[]) => v.reduce((t, x) => t + x, 0) / (v.length || 1);
      return mean(ys(false)) > mean(ys(true));
    };
    const centred = (st: Placement) => {
      const placed = st.pos.filter((p): p is Point => !!p);
      const cx = placed.reduce((t, p) => t + p.x, 0) / placed.length;
      const cy = placed.reduce((t, p) => t + p.y, 0) / placed.length;
      return st.pos.map((p) => (p ? { x: p.x - cx, y: p.y - cy } : null));
    };
    const same = (P: (Point | null)[], Q: (Point | null)[], sx: number, sy: number) =>
      P.every((p, i) => (!p && !Q[i]) || (!!p && !!Q[i] && Math.abs(sx * p.x - Q[i]!.x) < 1e-3 && Math.abs(sy * p.y - Q[i]!.y) < 1e-3));
    const kept = offered.filter((c) => {
      const twin = offered.find((d) => d !== c && ([[-1, -1], [1, -1], [-1, 1]] as const).some(([sx, sy]) => same(centred(c.st), centred(d.st), sx, sy)));
      if (!twin) return true;
      if (upOf(c) !== upOf(twin)) return upOf(c);
      return c.rank < twin.rank;
    });
    const views = kept.map(({ o, st, rank }) => withGroups(o, st, rank));
    const first = views[0] as CageView & { views?: CageView[] };
    first.views = views;
    return first;
  }
  if (asSeen) {
    const lines = [...new Set(D.map((d) => d.deg % 180))].sort((p, q) => p - q);
    // (each drawing with its groups' first bonds set, judged bare before it is offered: one that could not be taken (`bareFaults`)
    // is not laid out at all)
    const views: CageView[] = [];
    for (const d of seenDrawings(mol, sys, atoms, X, lines, SEEN_TRIED, fewerThan)) {
      const fit = { x: [...d.sx, 0], y: [...d.sy, 0] };
      const st: Placement = { pos: d.pts, chairs: [], done: new Set(rings.map((_, r) => r)), cost: d.cost, forms: new Map(rings.map((_, r) => [r, "as seen"])) };
      const view = withGroups({ ring: [], ok: true, cost: d.cost, state: st, view: d.toViewer, fit }, st, views.length);
      if (bareFaults(mol, atoms, view)) continue;
      views.push(view);
      if (views.length === SEEN_OFFERED) break;
    }
    if (!views.length) return null;
    const first = views[0] as CageView & { views?: CageView[] };
    first.views = views;
    return first;
  }
  function withGroups(o: RootResult, st: Placement, rank: number): CageView {
    let pts: Point[];
    // (a three-ring fused on one bond placed last, a regular triangle on its bond on the side the solid has it; asked no direction)
    const withThrees = [...st.pos];
    {
      const fit0 = o.fit!;
      const proj0 = (d: Vec3): Point => ({ x: fit0.x[0] * d[0] + fit0.x[1] * d[1] + fit0.x[2] * d[2], y: fit0.y[0] * d[0] + fit0.y[1] * d[1] + fit0.y[2] * d[2] });
      for (const r of sys.rings.map((q) => mol.rings[q]).filter((q) => q.length === 3)) {
        const ix = r.map((a) => index.get(a)!);
        const free = ix.filter((i) => !withThrees[i]);
        if (free.length !== 1) continue;
        const [p, q] = ix.filter((i) => withThrees[i]);
        const P = withThrees[p]!, Q = withThrees[q]!;
        const mid = { x: (P.x + Q.x) / 2, y: (P.y + Q.y) / 2 };
        const len = ownMath.hypot(Q.x - P.x, Q.y - P.y);
        const nrm = { x: -(Q.y - P.y) / len, y: (Q.x - P.x) / len };
        const s3 = proj0(subV(X[free[0]], X[p]));
        const e2 = { x: Q.x - P.x, y: Q.y - P.y };
        const side = Math.sign(e2.x * s3.y - e2.y * s3.x) || 1;
        const h = (Math.sqrt(3) / 2) * len;
        withThrees[free[0]] = { x: mid.x + side * nrm.x * h, y: mid.y + side * nrm.y * h };
      }
    }
    if (withThrees.every((p) => p)) pts = withThrees as Point[];
    else {
      const held = new Map<number, Point>();
      withThrees.forEach((p, i) => p && held.set(i, p));
      const vec = bonds.map((_, k) => {
        const d = nearestDirs(o.rv![k])[0];
        return { x: d.x * d.len, y: d.y * d.len };
      });
      pts = solveOnVectors(n, bonds, vec, held);
    }
    const fit = o.fit!;
    const view = o.view!;
    const proj = (d: Vec3): Point => ({ x: fit.x[0] * d[0] + fit.x[1] * d[1] + fit.x[2] * d[2], y: fit.y[0] * d[0] + fit.y[1] * d[1] + fit.y[2] * d[2] });
    const unit = (v: Point): Point => {
      const l = ownMath.hypot(v.x, v.y) || 1;
      return { x: v.x / l, y: v.y / l };
    };
    const degBetween = (u: Point, v: Point) => (ownMath.acos(Math.max(-1, Math.min(1, unit(u).x * unit(v).x + unit(u).y * unit(v).y))) * 180) / Math.PI;
    const posM = new Map<number, Point>();
    const depth = new Map<number, number>();
    atoms.forEach((a, i) => {
      posM.set(a, pts[i]);
      depth.set(a, dotV(X[i], view) / meanBond3);
    });
    // the kind of each ring's form, by name
    const kindOf = (r: number): string => {
      const f = st.forms.get(r) ?? "";
      if (/^as seen/.test(f)) return "as the solid is seen";
      if (/flat six-ring/.test(f)) return "flat six-ring";
      if (/chair/.test(f)) return sixRingDrawn(rings[r].map((i) => pts[i])) === "lying chair" ? "lying chair" : "upright chair";
      // (a five-ring by its sides: two vertical sides - an envelope seen from the side; a level side - one seen from the front)
      const m = f.match(/five-ring \w+ \(([^)]*)\)/);
      if (m) {
        const degs = m[1].split(",").map((t) => Number(t.split(":")[0]) % 360);
        if (degs.filter((d) => d === 90 || d === 270).length >= 2) return "envelope from the side";
        if (degs.some((d) => d === 0 || d === 180)) return "envelope from the front";
        return "five-ring other";
      }
      return "other";
    };
    // a chair form's axial and equatorial directions at its k-th atom, on the page (the textbook's rule: axial along the ring's axis, on
    // the side the atom puckers to; equatorial parallel to the ring bond one removed, pointing out)
    const axEq = (ch: number[], k: number): { ax: Point; eq: Point } => {
      const p = ch.map((i) => pts[i]);
      const e = (m: number) => {
        const u = p[((m % 6) + 6) % 6];
        const v = p[(((m + 1) % 6) + 6) % 6];
        return { x: v.x - u.x, y: v.y - u.y };
      };
      const nb = { x: p[(k + 5) % 6].x - p[k].x + p[(k + 1) % 6].x - p[k].x, y: p[(k + 5) % 6].y - p[k].y + p[(k + 1) % 6].y - p[k].y };
      const e0 = e(0), e1 = e(1), e2 = e(2);
      const A = { x: e0.x - e1.x + e2.x, y: e0.y - e1.y + e2.y };
      const used = [e0, e1, e2].map(unit);
      const cand = [...lines, { x: 0, y: 1, deg: 90 }].filter((d) => used.every((v) => Math.abs(v.x * d.y - v.y * d.x) > 1e-3));
      cand.sort((P, Q) => Math.abs(Q.x * A.x + Q.y * A.y) - Math.abs(P.x * A.x + P.y * A.y));
      const d = cand[0];
      const sgn = d.x * nb.x + d.y * nb.y;
      const ax = sgn > 0 ? { x: -d.x, y: -d.y } : { x: d.x, y: d.y };
      const q = unit(e(k + 1));
      const cx = p.reduce((t, v) => t + v.x, 0) / 6;
      const cy = p.reduce((t, v) => t + v.y, 0) / 6;
      const eq = q.x * (p[k].x - cx) + q.y * (p[k].y - cy) > 0 ? q : { x: -q.x, y: -q.y };
      return { ax, eq };
    };
    // how axial a direction u is at atom i of chair ch, as the textbook reads it (+ = axial side)
    const axialness = (ch: number[], i: number, u: Vec3) => {
      const k = ch.indexOf(i);
      const N = ringNormal(ch);
      const side = Math.sign(dotV(subV(X[i], X[ch[(k + 1) % 6]]), N) + dotV(subV(X[i], X[ch[(k + 5) % 6]]), N)) || 1;
      return dotV(u, N) * side;
    };
    const TEN = [...lines, { x: 0, y: 1, deg: 90 }].flatMap((d) => [{ x: d.x, y: d.y }, { x: -d.x, y: -d.y }]);
    const onLine = (u: Point, v: Point) => Math.abs(unit(u).x * unit(v).y - unit(u).y * unit(v).x) < 0.05;
    const snap = (target: Point, taken: Point[]): Point => {
      const t = unit(target);
      const free = TEN.filter((d) => taken.every((v) => !onLine(d, v)));
      const from = free.length ? free : TEN;
      return [...from].sort((p, q) => q.x * t.x + q.y * t.y - (p.x * t.x + p.y * t.y))[0];
    };
    const hints = new Map<number, Map<number, Point>>();
    // (a group's first atom set at q off atom i: what it lies on - ring atoms, ring bonds, groups' first atoms placed so far)
    const placedExits: Point[] = [];
    const clashOf = (i: number, q: Point, label: boolean): number => {
      let f = 0;
      const P = pts[i];
      for (let j = 0; j < n; j++) if (j !== i && ownMath.hypot(pts[j].x - q.x, pts[j].y - q.y) < (label ? 0.6 : RULE_NEAR)) f++;
      for (const e of placedExits) if (ownMath.hypot(e.x - q.x, e.y - q.y) < (label ? 0.6 : RULE_NEAR)) f++;
      // (and inside a ring's outline)
      for (const r of rings) {
        if (r.includes(i)) {
          // (a ring of the atom's own: inside it only past the atom's place)
        }
        let inside = false;
        for (let k = 0, l = r.length - 1; k < r.length; l = k++) {
          const A = pts[r[k]];
          const B = pts[r[l]];
          if (A.y > q.y !== B.y > q.y && q.x < ((B.x - A.x) * (q.y - A.y)) / (B.y - A.y) + A.x) inside = !inside;
        }
        if (inside) f++;
      }
      for (const [a2, b2] of bonds) {
        if (a2 === i || b2 === i) continue;
        const A = pts[a2];
        const B = pts[b2];
        if (segmentsCross(P, q, A, B)) f++;
        const vx = B.x - A.x;
        const vy = B.y - A.y;
        const l2 = vx * vx + vy * vy || 1;
        const t = Math.max(0, Math.min(1, ((q.x - A.x) * vx + (q.y - A.y) * vy) / l2));
        if (ownMath.hypot(q.x - (A.x + t * vx), q.y - (A.y + t * vy)) < (label ? 0.35 : RULE_ON_BOND + 0.1)) f++;
      }
      return f;
    };
    const wedges: { from: number; to: number; stereo: "up" | "down" }[] = [];
    const read: FormsInfo["read"] = [];
    const exitsInfo: FormsInfo["exits"] = [];
    // the centres to be marked, their groups set after all others (`placeMarkedGroups`); how each other centre is read
    type Marked = { a: number; i: number; out: number[]; inside: number[]; pageBonds: Point[]; dirs: Vec3[]; forms: string[]; sp2: boolean };
    const deferred: Marked[] = [];
    const means = new Map<number, { how: CentreMeans; angle?: number; forms: string[] }>();
    // (every group's first atom placed so far: the system atom it hangs from, where it is)
    const firstAtoms: { i: number; b: number; p: Point }[] = [];
    const singleOut = (a: number, b: number) => {
      const bi = mol.bondIndex.get(a < b ? `${a},${b}` : `${b},${a}`);
      return bi != null && mol.bonds[bi].order === 1 && mol.el[b] !== "H";
    };
    atoms.forEach((a, i) => {
      const out = mol.neighbours[a].filter((b) => !index.has(b));
      const inside = mol.neighbours[a].filter((b) => index.has(b)).map((b) => index.get(b)!);
      const pageBonds = inside.map((j) => unit({ x: pts[j].x - pts[i].x, y: pts[j].y - pts[i].y }));
      const dirs = out.length ? outward(mol, a, i, X, index, out) : [];
      const sp2 = mol.neighbours[a].some((b) => {
        const bi = mol.bondIndex.get(a < b ? `${a},${b}` : `${b},${a}`);
        return bi != null && mol.bonds[bi].order >= 2;
      });
      const chairs = st.chairs.filter((ch) => ch.includes(i)).map((ch) => {
        const { ax, eq } = axEq(ch, ch.indexOf(i));
        return { ch, ax, eq, angle: degBetween(ax, eq) };
      });
      chairs.sort((p, q) => q.angle - p.angle);
      const chair = chairs[0];
      const m = new Map<number, Point>();
      const taken = [...pageBonds];
      // on a chair form: axial or equatorial as the solid says; two groups: the more axial one axial
      let assigned: Point[] = [];
      // (a position on one line with a bond of the atom - a fused ring's bond there - is taken: the group goes to the other)
      const freeAx = chair && !pageBonds.some((v) => onLine(v, chair.ax));
      const freeEq = chair && !pageBonds.some((v) => onLine(v, chair.eq));
      if (mol.tetra.has(a)) {
        // (how the centre is read: A - an atom of a chair form whose two free positions stand at least 24 degrees apart, its groups in
        // their positions; C - one free position, a chair form fused on; B - every other centre that carries a group, by a wedge or hashes;
        // none - no group, no chair fused)
        const formsHere = rings.map((r, ri) => (r.includes(i) ? ri : -1)).filter((ri) => ri >= 0).map(kindOf);
        let how: CentreMeans;
        if (chair && inside.length === 2 && chair.angle >= POSITIONS_APART_DEG && !sp2) how = "A";
        else if (chair && inside.length >= 3) how = "C";
        else if (out.some((b) => singleOut(a, b))) how = "B";
        // (E: a centre with three bonds or more in a system drawn as its solid is seen - shown by where its atoms are and which is behind)
        else if (asSeen && inside.length >= 3) how = "E";
        else how = "none";
        if (how === "B") {
          deferred.push({ a, i, out, inside, pageBonds, dirs, forms: formsHere, sp2 });
          return;
        }
        means.set(a, { how, ...(chair && how === "A" ? { angle: Math.round(chair.angle) } : {}), forms: formsHere });
      }
      if (chair && !sp2 && (freeAx || freeEq)) {
        const ax = dirs.map((d) => axialness(chair.ch, i, d));
        assigned = dirs.map((_, k) => (ax[k] > 0.5 ? (freeAx ? chair.ax : chair.eq) : freeEq ? chair.eq : chair.ax));
        if (dirs.length === 2 && onLine(assigned[0], assigned[1])) {
          const top = ax[0] >= ax[1] ? 0 : 1;
          assigned = [0, 1].map((k) => (k === top ? chair.ax : chair.eq));
        }
      } else {
        // elsewhere: on the chair's directions, nearest its direction in the solid seen from the same side (a double bond's: the
        // bisector), never on one line with a bond of the atom
        let bis = { x: 0, y: 0 };
        for (const v of pageBonds) bis = { x: bis.x - v.x, y: bis.y - v.y };
        assigned = dirs.map((d, k) => {
          const target = sp2 && ownMath.hypot(bis.x, bis.y) > 0.2 ? bis : proj(d);
          let s2 = snap(target, taken);
          // (of the directions within 60 degrees of the nearest, the one whose first atom and its label clear the ring system and the
          // groups set so far - the nearest first among equals)
          {
            const t = unit(target);
            const near = TEN.filter((c) => taken.every((v) => !onLine(c, v)) && degBetween(c, s2) <= 60.5);
            near.sort((p, q) => q.x * t.x + q.y * t.y - (p.x * t.x + p.y * t.y));
            const label = mol.el[out[k]] !== "C";
            let bestF = Infinity;
            for (const c of near) {
              const f = clashOf(i, { x: pts[i].x + c.x, y: pts[i].y + c.y }, label);
              if (f < bestF) {
                bestF = f;
                s2 = c;
              }
            }
          }
          taken.push(s2);
          return s2;
        });
      }
      out.forEach((b, k) => m.set(b, { x: pts[i].x + assigned[k].x, y: pts[i].y + assigned[k].y }));
      out.forEach((_, k) => placedExits.push({ x: pts[i].x + assigned[k].x, y: pts[i].y + assigned[k].y }));
      out.forEach((b, k) => firstAtoms.push({ i, b, p: { x: pts[i].x + assigned[k].x, y: pts[i].y + assigned[k].y } }));
      out.forEach((b, k) => exitsInfo.push({ from: a, to: b, deg: Math.round(degOf(assigned[k])), how: chair && !sp2 && (freeAx || freeEq) ? (assigned[k] === chair.ax ? "axial" : "equatorial") : "snapped" }));
      if (out.length) hints.set(a, m);
      // how each stereocentre is read
      if (mol.tetra.has(a)) read.push({ atom: a, ...means.get(a)! });
    });
    placeMarkedGroups();
    // (F: a bridgehead no other way shown whose partner across the bridges is: the rings can be joined one way only, so the one says the
    // other)
    for (const r of read) {
      if (r.how !== "none") continue;
      if (bridgeheadsWith(mol, sys, r.atom).some((b) => read.some((q) => q.atom === b && q.how !== "none" && q.how !== "F"))) r.how = "F";
    }
    // Each centre to be marked: its groups set free of the solid's directions, by the keys of `keysOf` in order; its mark, a wedge or
    // hashes, the one that reads as the centre is both flat and with the drawing's depth (`depthThatReads`)
    function placeMarkedGroups(): void {
      const sysLabel = (j: number) => mol.el[atoms[j]] !== "C";
      const boxAt = (p: Point, el: string, hs: number, bondDirs: Point[]) => {
        if (el === "C") return null;
        const sx = bondDirs.reduce((t, v) => t + v.x, 0);
        const h = hydrogensWide(hs);
        return { x0: p.x - 0.24 - (sx > 0 ? h : 0), x1: p.x + 0.24 + (sx <= 0 ? h : 0), y0: p.y - 0.27, y1: p.y + 0.27 };
      };
      const ringBoxes = atoms.flatMap((a, j) => {
        if (!sysLabel(j)) return [];
        const dirsJ = mol.neighbours[a].filter((b) => index.has(b)).map((b) => unit({ x: pts[index.get(b)!].x - pts[j].x, y: pts[index.get(b)!].y - pts[j].y }));
        return [{ j, box: boxAt(pts[j], mol.el[a], mol.hs[a], dirsJ)! }];
      });
      const groupBox = (g: { i: number; b: number; p: Point }) => boxAt(g.p, mol.el[g.b], mol.hs[g.b], [unit({ x: pts[g.i].x - g.p.x, y: pts[g.i].y - g.p.y })]);
      const boxesMeet = (A: Box, B: Box) => A.x0 < B.x1 && B.x0 < A.x1 && A.y0 < B.y1 && B.y0 < A.y1;
      const inBox = (p: Point, B: Box) => p.x > B.x0 && p.x < B.x1 && p.y > B.y0 && p.y < B.y1;
      const segDist = (q: Point, A: Point, B: Point) => {
        const vx = B.x - A.x, vy = B.y - A.y;
        const l2 = vx * vx + vy * vy || 1;
        const t = Math.max(0, Math.min(1, ((q.x - A.x) * vx + (q.y - A.y) * vy) / l2));
        return ownMath.hypot(q.x - (A.x + t * vx), q.y - (A.y + t * vy));
      };
      const insideRing = (q: Point) =>
        rings.some((r) => {
          let inside = false;
          for (let k = 0, l = r.length - 1; k < r.length; l = k++) {
            const A = pts[r[k]], B = pts[r[l]];
            if (A.y > q.y !== B.y > q.y && q.x < ((B.x - A.x) * (q.y - A.y)) / (B.y - A.y) + A.x) inside = !inside;
          }
          return inside;
        });
      const rot = (v: Point, deg: number) => {
        const t = (deg * Math.PI) / 180;
        return { x: v.x * ownMath.cos(t) - v.y * ownMath.sin(t), y: v.x * ownMath.sin(t) + v.y * ownMath.cos(t) };
      };
      // the keys of a group's first bond in direction c off system atom i to atom b: (1) its label on no bond, label or atom; (2) the fewest
      // ring-system bonds crossed by its first two bonds, then the fewest other groups' first bonds; (3) its label outside every ring of five
      // and six before inside one; (4) nearest the way pointing away from the atom's ring bonds; (5) nearest the solid's direction
      const keysOf = (d: Marked, b: number, c: Point) => {
        const P = pts[d.i];
        const otherBonds = bonds.filter(([p, q]) => p !== d.i && q !== d.i);
        const crossedAt = (L: number) => otherBonds.filter(([p, q]) => segmentsCross(P, { x: P.x + c.x * L, y: P.y + c.y * L }, pts[p], pts[q]));
        const next = mol.neighbours[b].filter((x) => x !== d.a && mol.el[x] !== "H");
        const clearOf = (Q: Point, bs: [number, number][], second: Point | null) => {
          const box = boxAt(Q, mol.el[b], mol.hs[b], [{ x: -c.x, y: -c.y }, ...(second ? [second] : [])]);
          return bs.every(([p, q]) => (box ? segInBox(pts[p], pts[q], box) == null : segDist(Q, pts[p], pts[q]) >= RULE_ON_BOND + 0.1));
        };
        // (the first bond 1 long; where it crosses a ring bond, longer - to 1.4 at most - until the label clears that bond)
        let L = 1;
        const crossed = crossedAt(1);
        if (crossed.length)
          for (let l = 1; l <= 1.4 + 1e-9; l += 0.05) {
            if (clearOf({ x: P.x + c.x * l, y: P.y + c.y * l }, crossed, null)) {
              L = l;
              break;
            }
          }
        const Q = { x: P.x + c.x * L, y: P.y + c.y * L };
        const others = firstAtoms.filter((g) => g.b !== b);
        const crossCount = (A: Point, B: Point) => otherBonds.filter(([p, q]) => segmentsCross(A, B, pts[p], pts[q])).length;
        const groupCross = (A: Point, B: Point) => others.filter((g) => g.i !== d.i && segmentsCross(A, B, pts[g.i], g.p)).length;
        // (the second bond, where there is one: of the engine's two ways at a bond angle of 120 degrees, the one crossing less)
        let second: Point | null = null;
        let k2 = crossCount(P, Q);
        let k2b = groupCross(P, Q);
        if (next.length) {
          const opts = [rot(c, 60), rot(c, -60)].map((sv) => {
            const R = { x: Q.x + sv.x, y: Q.y + sv.y };
            return { sv, ring: crossCount(Q, R), grp: groupCross(Q, R) };
          });
          opts.sort((p, q) => p.ring - q.ring || p.grp - q.grp);
          second = opts[0].sv;
          k2 += opts[0].ring;
          k2b += opts[0].grp;
        }
        const box = boxAt(Q, mol.el[b], mol.hs[b], [{ x: -c.x, y: -c.y }, ...(second ? [second] : [])]);
        // (1) a label on a bond, a label or an atom - and a label set over this group's own first bond
        let k1 = 0;
        for (const [p, q] of otherBonds) if (box ? segInBox(pts[p], pts[q], box) != null : segDist(Q, pts[p], pts[q]) < RULE_ON_BOND + 0.1) k1++;
        for (const g of others) {
          if (g.i === d.i) continue;
          if (box ? segInBox(pts[g.i], g.p, box) != null : segDist(Q, pts[g.i], g.p) < RULE_ON_BOND + 0.1) k1++;
          const gb = groupBox(g);
          if (gb && segInBox(P, Q, gb) != null) k1++;
          if (gb && (box ? boxesMeet(box, gb) : inBox(Q, gb))) k1++;
          else if (!gb && (box ? inBox(g.p, box) : ownMath.hypot(g.p.x - Q.x, g.p.y - Q.y) < RULE_NEAR)) k1++;
        }
        for (const rb of ringBoxes) {
          if (rb.j === d.i) continue;
          if (segInBox(P, Q, rb.box) != null) k1++;
          if (box ? boxesMeet(box, rb.box) : inBox(Q, rb.box)) k1++;
        }
        for (let j = 0; j < n; j++) if (j !== d.i && !sysLabel(j) && (box ? inBox(pts[j], box) : ownMath.hypot(pts[j].x - Q.x, pts[j].y - Q.y) < RULE_NEAR)) k1++;
        const k3 = insideRing(Q) ? 1 : 0;
        let away = { x: 0, y: 0 };
        for (const v of d.pageBonds) away = { x: away.x - v.x, y: away.y - v.y };
        const k4 = ownMath.hypot(away.x, away.y) > 1e-6 ? degBetween(c, away) : 0;
        const k5 = degBetween(c, proj(d.dirs[d.out.indexOf(b)]));
        return { L, Q, k1, k2, k2b, k3, k4, k5 };
      };
      type Way = ReturnType<typeof keysOf> & { c: Point };
      const byKeys = (p: Way, q: Way) => p.k1 - q.k1 || p.k2 - q.k2 || p.k2b - q.k2b || p.k3 - q.k3 || (Math.abs(p.k4 - q.k4) > 0.5 ? p.k4 - q.k4 : 0) || p.k5 - q.k5;
      const tenWays = TEN.filter((c, k) => TEN.findIndex((e) => Math.abs(e.x - c.x) < 1e-9 && Math.abs(e.y - c.y) < 1e-9) === k);
      const candsOf = (d: Marked, b: number, taken: Point[]): Way[] =>
        tenWays.filter((c) => taken.every((v) => !onLine(c, v)))
          .map((c) => ({ ...keysOf(d, b, c), c }))
          .sort(byKeys);
      // (Meno's reader on the drawing as it will be - the system, this centre's groups - read twice: flat, its depth dropped, the ring
      // bonds taken as lying in the paper, as a reader of a page reads a wedge among plain bonds (a file written for such a reader); and
      // with the depth stored with the drawing - the system's own, a group's first atom at the depth of the atom it hangs from - as Meno
      // reads the page. The depth that reads so: the centre's own in the solid; else, where the centre has two ring bonds, the middle of
      // its two ring neighbours' depths - the two ring bonds then rising and falling alike, their depth saying no more than the mark.
      // None: the mark is not taken that way)
      const depthThatReads = (d: Marked, placedHere: Map<number, Point>, mark: { to: number; stereo: "up" | "down" }): number | null => {
        if (!readsAs(d, placedHere, mark, null)) return null;
        const own = depth.get(d.a)!;
        if (readsAs(d, placedHere, mark, own)) return own;
        if (d.inside.length !== 2) return null;
        const mid = d.inside.reduce((t, j) => t + depth.get(atoms[j])!, 0) / 2;
        return readsAs(d, placedHere, mark, mid) ? mid : null;
      };
      /** Whether the centre reads as given: flat (`zc` null), or with the drawing's depth and the centre at depth `zc`. */
      const readsAs = (d: Marked, placedHere: Map<number, Point>, mark: { to: number; stereo: "up" | "down" } | null, zc: number | null) => {
        const ids = [...atoms, ...placedHere.keys()];
        const local = new Map(ids.map((a, k) => [a, k]));
        const at = (a: number) => (index.has(a) ? pts[index.get(a)!] : placedHere.get(a)!);
        const bondsD: DrawnBond[] = [];
        for (const a of ids) for (const b of mol.neighbours[a]) if (a < b && local.has(b)) {
          const bi = mol.bondIndex.get(`${a},${b}`)!;
          const bond: DrawnBond = { a: local.get(a)!, b: local.get(b)!, order: mol.bonds[bi].order };
          if (mark && ((a === d.a && b === mark.to) || (b === d.a && a === mark.to))) bond.wedge = { narrow: local.get(d.a)!, stereo: mark.stereo };
          bondsD.push(bond);
        }
        const drawnA: DrawnAtom[] = ids.map((a) => {
          const p = at(a);
          const z = zc == null ? undefined : index.has(a) && a !== d.a ? depth.get(a) : zc;
          return { x: p.x, y: p.y, el: mol.el[a], hs: mol.hs[a] ?? 0, ...(a === d.a ? { centre: true } : {}), ...(z != null ? { z } : {}) };
        });
        const u = readDrawn(drawnA, bondsD).tetra.get(local.get(d.a)!);
        if (!u) return false;
        const back = { neighbours: u.neighbours.map((k) => (k < 0 ? k : ids[k])), volume: u.volume };
        return sameConfiguration(mol.tetra.get(d.a)! as Configuration, back as Configuration);
      };
      // (a centre's own depth in the solid, as the solid gives it before any mark asks it moved)
      const solidDepth = new Map(deferred.map((d) => [d.a, depth.get(d.a)!]));
      const own = (d: Marked) => solidDepth.get(d.a)!;
      const todo = [...deferred];
      while (todo.length) {
        // (the centre with the fewest clean ways first)
        const clean = todo.map((d) => {
          const b = d.out.find((x) => singleOut(d.a, x))!;
          return candsOf(d, b, d.pageBonds).filter((c) => !c.k1 && !c.k2).length;
        });
        const k = clean.indexOf(Math.min(...clean));
        const d = todo.splice(k, 1)[0];
        const taken = [...d.pageBonds];
        // the group to mark: a single bond out to an atom other than H, one that is no centre itself if there is one; the others first
        const ks = d.out.filter((b) => singleOut(d.a, b)).sort((p, q) => Number(mol.tetra.has(p)) - Number(mol.tetra.has(q)));
        const markTo = ks[0];
        const placedHere = new Map<number, Point>();
        const m = hints.get(d.a) ?? new Map<number, Point>();
        const put = (b: number, cd: Way, how: "free" | "marked" | "plain") => {
          placedHere.set(b, cd.Q);
          m.set(b, cd.Q);
          firstAtoms.push({ i: d.i, b, p: cd.Q });
          placedExits.push(cd.Q);
          taken.push(cd.c);
          exitsInfo.push({ from: d.a, to: b, deg: Math.round(degOf(cd.c)), how, len: cd.L });
        };
        for (const b of d.out.filter((x) => x !== markTo)) put(b, candsOf(d, b, taken)[0], "free");
        const cands = candsOf(d, markTo, taken);
        const solidMark: "up" | "down" = dotV(d.dirs[d.out.indexOf(markTo)], view) > 0 ? "up" : "down";
        // (the first way by the keys in which a wedge or hashes reads as the centre is, flat and with its depth - the centre's depth set
        // as that reading asks; where none does, the first way with
        // the mark the solid gives - a drawing that then reads otherwise is not taken: engine `ruleFaults`)
        let chosen: { cd: Way; stereo: "up" | "down" } | null = null;
        for (const cd of cands) {
          placedHere.set(markTo, cd.Q);
          for (const stereo of [solidMark, solidMark === "up" ? "down" : "up"] as const) {
            const z = depthThatReads(d, placedHere, { to: markTo, stereo });
            if (z == null) continue;
            chosen = { cd, stereo };
            depth.set(d.a, z);
            break;
          }
          if (chosen) break;
        }
        if (!chosen) {
          placedHere.set(markTo, cands[0].Q);
          chosen = { cd: cands[0], stereo: solidMark };
        }
        // (D: a centre of an envelope seen from the side alone - every ring of its own drawn so - shown in perspective as a chair's centre
        // is: its group's bond where the mark would go, plain, the centre at its own depth in the solid and read by the drawing's depth)
        const onSideEnvelope = d.forms.length > 0 && d.forms.every((f) => f === "envelope from the side");
        if (onSideEnvelope && readsAs(d, placedHere, null, own(d))) {
          depth.set(d.a, own(d));
          put(markTo, chosen.cd, "plain");
          hints.set(d.a, m);
          read.push({ atom: d.a, how: "D", forms: d.forms, deg: Math.round(degOf(chosen.cd.c)), len: chosen.cd.L });
          continue;
        }
        put(markTo, chosen.cd, "marked");
        hints.set(d.a, m);
        wedges.push({ from: d.a, to: markTo, stereo: chosen.stereo });
        read.push({ atom: d.a, how: "B", forms: d.forms, mark: chosen.stereo === "up" ? "wedge" : "hashes", deg: Math.round(degOf(chosen.cd.c)), len: chosen.cd.L });
      }
    }
    const rootSet = new Set(o.ring.map((a) => index.get(a)!));
    const meanY = (inRoot: boolean) => {
      const ys = pts.flatMap((p, i) => (rootSet.has(i) === inRoot ? [p.y] : []));
      return ys.reduce((t, y) => t + y, 0) / (ys.length || 1);
    };
    const rule: FormsInfo = {
      rank,
      restUp: meanY(false) > meanY(true),
      cost: st.cost,
      forms: [...st.forms].map(([r, f]) => ({ ring: rings[r].map(name), form: f, kind: kindOf(r) })),
      wedges,
      read,
      exits: exitsInfo,
    };
    return { pos: posM, depth, hints, cost: st.cost, tied: true, rule };
  }
  return null;
}

/** A fault of a drawing by forms (`formFaults`): what it is, and the atoms it concerns. */
export type FormFault = { kind: string; atoms: number[] };

/** Two labels nearer than two are read apart, neither on the other: the one fault of a drawing with nothing lying on anything else in it. */
export const LABELS_NEAR = "labels too near to read apart";

/** How wide a label's hydrogens are written, in bond lengths: the H, and the number after it where there are two or more. */
const hydrogensWide = (hs: number): number => (hs > 1 ? 0.66 : hs > 0 ? 0.42 : 0);

/** The margin round a label's letters within which a bond or another label touches it, in bond lengths. */
export const LABEL_MARGIN = 0.06;
/**
 * How far apart two labels' letters must stand, in bond lengths, not to be read as one word: a quarter of a bond. Two OH labels closer
 * than that read as "OHOH"; the nearest two labels of aconitine's drawing stand about a third of a bond apart.
 */
const LABELS_APART = 0.25;
/**
 * How much of a bond a label at its end hides, the gap a break cuts each side of a crossing, and the least piece of a bond that must show
 * on each side of a crossing for the break to read, in bond lengths: the label's trim about what Meno's display trims.
 */
const LABEL_TRIM = 0.35;
const BREAK_GAP = 0.1;
const LEAST_SEEN = 0.2;

/**
 * Whether a group's bond `ab` (p-q) and a ring-system bond `cd` (r-s) cross so that the break drawn at the crossing reads: both single,
 * and on each side of the crossing each shows at least `LEAST_SEEN` of itself past its label's trim and the gap.
 */
function cleanCrossing(mol: Molecule, p: Point, q: Point, r: Point, s: Point, ab: [number, number], cd: [number, number]): boolean {
  for (const [x, y] of [ab, cd]) {
    const bi = mol.bondIndex.get(x < y ? `${x},${y}` : `${y},${x}`);
    if (bi == null || mol.bonds[bi].order !== 1) return false;
  }
  const d1x = q.x - p.x, d1y = q.y - p.y, d2x = s.x - r.x, d2y = s.y - r.y;
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) < 1e-9) return false;
  const t = ((r.x - p.x) * d2y - (r.y - p.y) * d2x) / den;
  const u = ((r.x - p.x) * d1y - (r.y - p.y) * d1x) / den;
  const shows = (len: number, f: number, [e0, e1]: [number, number]) => {
    const trim = (e: number) => (mol.el[e] !== "C" ? LABEL_TRIM : 0);
    return f * len - trim(e0) - BREAK_GAP >= LEAST_SEEN && (1 - f) * len - trim(e1) - BREAK_GAP >= LEAST_SEEN;
  };
  return shows(ownMath.hypot(d1x, d1y), t, ab) && shows(ownMath.hypot(d2x, d2y), u, cd);
}

/**
 * The faults of a drawing of a ring system by forms with what hangs from it, bond length 1 - a label on a bond, a label or an atom, two
 * labels too near to read apart; a
 * group's bond across a ring-system bond where no break can be seen (`cleanCrossing`); a group's bond across another group's, or a label
 * on another group's bond; an atom on an atom or on a bond - and how many bonds cross. A label is a heteroatom's: a box round it, wider by
 * an H on the side its bonds leave free, with a margin.
 */
export function formFaults(
  mol: Molecule,
  piece: readonly number[],
  pos: ReadonlyMap<number, Point>,
  sysAtoms: readonly number[],
  marks?: { wedges: readonly { from: number; to: number; stereo: "up" | "down" }[]; depth: readonly (number | null | undefined)[] },
): { faults: FormFault[]; crossings: number } {
  const inSys = new Set(sysAtoms);
  const here = piece.filter((a) => pos.has(a) && mol.el[a] !== "H");
  const set = new Set(here);
  const bonds: [number, number][] = [];
  for (const a of here) for (const b of mol.neighbours[a]) if (a < b && set.has(b)) bonds.push([a, b]);
  const P = (a: number) => pos.get(a)!;
  const box = (a: number) => {
    const p = P(a);
    let sx = 0;
    for (const b of mol.neighbours[a]) if (set.has(b)) sx += P(b).x - p.x;
    const h = hydrogensWide(mol.hs[a]);
    // (a label is clear only with a margin round its letters: touching counts)
    const w = 0.24 + LABEL_MARGIN;
    const hy = 0.27 + LABEL_MARGIN;
    // the H to the side away from the bonds (left where they go right)
    const x0 = p.x - w - (sx > 0 ? h : 0);
    const x1 = p.x + w + (sx <= 0 ? h : 0);
    return { x0, x1, y0: p.y - hy, y1: p.y + hy };
  };
  const labels = here.filter((a) => mol.el[a] !== "C");
  const boxes = new Map(labels.map((a) => [a, box(a)]));
  const segBox = (p: Point, q: Point, b: { x0: number; x1: number; y0: number; y1: number }) => {
    // the segment's part inside the box (Liang-Barsky)
    let t0 = 0;
    let t1 = 1;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const clip = (pp: number, qq: number) => {
      if (Math.abs(pp) < 1e-12) return qq >= 0;
      const r = qq / pp;
      if (pp < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
      return true;
    };
    if (clip(-dx, p.x - b.x0) && clip(dx, b.x1 - p.x) && clip(-dy, p.y - b.y0) && clip(dy, b.y1 - p.y)) return t1 - t0 > 0.02 ? (t0 + t1) / 2 : null;
    return null;
  };
  const faults: FormFault[] = [];
  // (each atom outside the system by the group it is in: the system atom it hangs from)
  const groupOf = new Map<number, number>();
  for (const s0 of sysAtoms)
    for (const b0 of mol.neighbours[s0]) {
      if (inSys.has(b0) || !set.has(b0) || groupOf.has(b0)) continue;
      const todo = [b0];
      groupOf.set(b0, s0);
      while (todo.length) {
        const u = todo.pop()!;
        for (const v of mol.neighbours[u])
          if (!inSys.has(v) && set.has(v) && !groupOf.has(v)) {
            groupOf.set(v, s0);
            todo.push(v);
          }
      }
    }
  const bondGroup = (p: number, q: number) => groupOf.get(inSys.has(p) ? q : p) ?? -1;
  // (each group bond drawn as the page draws it reads as what it is: its hash marks, its wedge, the pieces either side of a break -
  //  marksRead; a group's atoms beyond the system at the depth of the atom it hangs from where they have none of their own)
  if (marks) {
    const z = (a: number): number | null => marks.depth[a] ?? (groupOf.has(a) ? (marks.depth[groupOf.get(a)!] ?? null) : null);
    const isMarked = (p: number, q: number) => marks.wedges.some((w) => (w.from === p && w.to === q) || (w.from === q && w.to === p));
    const asked = [
      ...marks.wedges.filter((w) => w.to >= 0 && set.has(w.from) && set.has(w.to) && !inSys.has(w.to)),
      ...bonds.filter(([p, q]) => !(inSys.has(p) && inSys.has(q)) && !isMarked(p, q)).map(([p, q]) => ({ from: p, to: q })),
    ];
    faults.push(...markFaults(mol, pos, z, asked));
  }
  for (const a of labels)
    for (const [p, q] of bonds) {
      if (p === a || q === a) continue;
      const t = segBox(P(p), P(q), boxes.get(a)!);
      if (t == null) continue;
      const g = inSys.has(p) && inSys.has(q) ? -1 : bondGroup(p, q);
      const own = inSys.has(a) ? -2 : groupOf.get(a);
      faults.push({ kind: g >= 0 && g !== own ? "label on another group's bond" : "label on a bond", atoms: [a, p, q] });
    }
  for (let i = 0; i < labels.length; i++)
    for (let j = i + 1; j < labels.length; j++) {
      const A = boxes.get(labels[i])!;
      const B = boxes.get(labels[j])!;
      if (A.x0 < B.x1 && B.x0 < A.x1 && A.y0 < B.y1 && B.y0 < A.y1) faults.push({ kind: "label on a label", atoms: [labels[i], labels[j]] });
      // (and two labels whose letters stand nearer than LABELS_APART read as one word - two OH side by side as "OHOH")
      // (side by side, that is: one above the other they are two lines, and only touching counts)
      else if (
        widerReading.on
          ? A.y0 < B.y1 && B.y0 < A.y1 && Math.max(A.x0 - B.x1, B.x0 - A.x1) + 2 * LABEL_MARGIN < LABELS_APART
          : Math.max(A.x0 - B.x1, B.x0 - A.x1, A.y0 - B.y1, B.y0 - A.y1) + 2 * LABEL_MARGIN < LABELS_APART
      )
        faults.push({ kind: LABELS_NEAR, atoms: [labels[i], labels[j]] });
    }
  let crossings = 0;
  for (let i = 0; i < bonds.length; i++)
    for (let j = i + 1; j < bonds.length; j++) {
      const [a, b] = bonds[i];
      const [c, d] = bonds[j];
      if (a === c || a === d || b === c || b === d) continue;
      if (!segmentsCross(P(a), P(b), P(c), P(d))) continue;
      crossings++;
      const sysI = inSys.has(a) && inSys.has(b);
      const sysJ = inSys.has(c) && inSys.has(d);
      if (sysI !== sysJ) {
        // (a group's bond across a ring-system bond is a crossing, drawn with a break, not a fault - where the break can be seen:
        // `cleanCrossing`)
        if (cleanCrossing(mol, P(a), P(b), P(c), P(d), [a, b], [c, d])) continue;
        faults.push({ kind: "group's bond across a ring bond, no break seen", atoms: [a, b, c, d] });
      } else if (!sysI && !sysJ && bondGroup(a, b) !== bondGroup(c, d)) faults.push({ kind: "group's bond across another group's", atoms: [a, b, c, d] });
    }
  for (let i = 0; i < here.length; i++)
    for (let j = i + 1; j < here.length; j++) {
      const a = here[i];
      const b = here[j];
      if (mol.neighbours[a].includes(b)) continue;
      if (ownMath.hypot(P(a).x - P(b).x, P(a).y - P(b).y) < RULE_NEAR) faults.push({ kind: "atom on an atom", atoms: [a, b] });
    }
  for (const i of here)
    for (const [a, b] of bonds) {
      if (a === i || b === i) continue;
      const p = P(a);
      const q = P(b);
      const S = P(i);
      const vx = q.x - p.x;
      const vy = q.y - p.y;
      const l2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((S.x - p.x) * vx + (S.y - p.y) * vy) / l2));
      if (ownMath.hypot(S.x - (p.x + t * vx), S.y - (p.y + t * vy)) < RULE_ON_BOND) faults.push({ kind: "atom on a bond", atoms: [i, a, b] });
    }
  return { faults, crossings };
}

