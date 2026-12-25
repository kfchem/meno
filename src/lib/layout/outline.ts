/**
 * A macrocycle's outline found from what each of its atoms wants (`ringClasses`): every closed walk on the 60-degree lattice,
 * one turn at each atom, that keeps the ring's atoms apart, weighed by what each atom carries - a group wants a corner pointing
 * out - and by how open the ring lies; the cheapest few, and those that keep the ring's own symmetry, reread for how they lie
 * and offered to the engine, which grows each and keeps the drawing that reads best.
 *
 * The walk is clockwise: a corner pointing out is a right turn, one pointing in a left. Corners pointing out outnumber those
 * pointing in by six; nothing limits where either goes, so dents and any number of corners come out of the search, not from a
 * list of shapes. Positions are kept as whole steps along two of the lattice's bond directions (30 and 150 degrees), so a walk
 * is closed and self-avoiding exactly.
 *
 * An odd ring cannot close on the lattice: it is found one larger, with a free atom between two atoms that may bend, that atom
 * taken out, and the ring closed again by bending at four atoms only (`oddOutlines`), placed where they leave the fewest of
 * its bonds off the grid, each as near 108 to 135 degrees as an odd ring allows (Brecher 2008, GR-3.3.2: best at 120 degrees,
 * still fine to 135) - or at five, every angle within, where four close it only pressed to the narrowest they may.
 *
 * Nor can an odd ring turn out and in by turns all the way round: somewhere two corners side by side point the same way. Where they
 * point in the ring is dented; one asked for with the pair pointing out (`OutlineTerms.pairOut`) is closed with no such dent.
 */
import { cross, sub, type Point } from "./geometry";
import * as ownMath from "../ownMath";

/** What a walk costs: each atom's turn (`convex`: a corner pointing out), and each two neighbours' turns together (atom `i` and `i + 1`). */
export type OutlineCosts = {
  atom: (i: number, convex: boolean) => number;
  pair: (i: number, convexHere: boolean, convexNext: boolean) => number;
  /**
   * What atom `i` costs standing at `at`, from atom 0 (the walk's start): a bridge's end, as far from the other end - atom 0 - as the
   * bridge reaches (`acrossOutlines`). None where not given; only the lattice's walks look at it (`latticeOutlines`).
   */
  place?: (i: number, at: Point) => number;
};

/** An outline: the ring's atoms in order, clockwise, bond 1; which of them are corners pointing out; and its cost. */
export type Outline = { pts: Point[]; convex: boolean[]; cost: number };

/** How an outline is reread once found (`rerank`): its open area, its height for its width, the ring's symmetry kept. */
export type OutlineTerms = {
  /** Weight of the open area (area over a circle's of the same perimeter), taken off. */
  area: number;
  /** Weight of (h/w - target)^2, and the target. */
  aspect: number;
  target: number;
  /** Taken off for keeping all of the ring's symmetry, in part for part of it. */
  symmetry: number;
  /** The ring's atoms' classes, in ring order (atoms alike in the molecule alike here). */
  classes: readonly number[];
  /** Each ring atom's groups out of the ring, by their size in heavy atoms (0: none), for how near two groups pointing out come. */
  groups?: readonly number[];
  /** Two groups counted in `crowding` only where one of them has this many heavy atoms or more. */
  crowdLeast?: number;
  /** Weight of that (`crowding`). */
  crowd?: number;
  /**
   * A tie-break already in the outlines' costs (a peptide's C=O pointing in): the atoms that carry one, and what each costs pointing
   * in. The shape's own symmetry outranks it (`rerank`).
   */
  tieBreak?: { at: readonly boolean[]; weight: number };
  /** The ring atoms whose group cannot turn off their bisector, a C=O: an outline where one points into a pocket is set aside (`pocketed`). */
  stiff?: readonly boolean[];
  /**
   * An odd ring's atoms whose bonds should stay on the lattice where it is closed (`oddOutlines`): where a peptide's main chain leaves
   * the ring as a tail, laid level from there.
   */
  level?: readonly number[];
  /**
   * An odd ring is closed with no two corners side by side pointing in, or not at all: what is offered is chosen in a plain order, one
   * thing before the next, not by weights (`oddOutlines`).
   */
  pairOut?: boolean;
  /** An odd ring's outline closed at every gap in turn (`oddOutlines`), not at three: where the fewest corners are to point in, the gap decides it. */
  everyGap?: boolean;
};

/**
 * How near the groups pointing out of an outline come to each other: each laid along its atom's outward bisector, its first atom a
 * bond out and, for a group of three atoms or more, its second two; every two of them nearer than 1.9 bonds cost the square of how
 * much nearer, by their sizes (up to 4) multiplied - and only where one of the two has `least` heavy atoms or more (two isopropyls
 * side by side are let be; a long chain beside one is not: ciclosporin's MeBmt by a Val). A group at a corner pointing in is not
 * counted here (its atom's own cost). On the lattice, two corners pointing out side by side keep their groups 2 apart: nothing.
 */
export function crowding(pts: readonly Point[], groups: readonly number[], least = 0): number {
  const n = pts.length;
  const tips: { i: number; p: Point; w: number; g: number }[] = [];
  for (let i = 0; i < n; i++) {
    const g = groups[i] ?? 0;
    if (!g) continue;
    const b = pts[i];
    const out = outward(pts, i);
    // (a corner pointing out only: the walk is clockwise, so the turn there is to the right)
    if (!out || cross(sub(b, pts[(i - 1 + n) % n]), sub(pts[(i + 1) % n], b)) > 0) continue;
    const w = Math.min(g, 4);
    tips.push({ i, p: { x: b.x + out.x, y: b.y + out.y }, w, g });
    if (g >= 3) tips.push({ i, p: { x: b.x + 2 * out.x, y: b.y + 2 * out.y }, w, g });
  }
  let cost = 0;
  for (let s = 0; s < tips.length; s++)
    for (let t = s + 1; t < tips.length; t++) {
      if (tips[s].i === tips[t].i || Math.max(tips[s].g, tips[t].g) < least) continue;
      const d = ownMath.hypot(tips[s].p.x - tips[t].p.x, tips[s].p.y - tips[t].p.y);
      if (d < 1.9) cost += tips[s].w * tips[t].w * ownMath.sq(1.9 - d);
    }
  return cost;
}

/** The unit way out of ring atom `i` along the bisector of the angle its two ring bonds make, away from both; null where they lie straight. */
function outward(pts: readonly Point[], i: number): Point | null {
  const n = pts.length;
  const b = pts[i];
  const u = sub(pts[(i - 1 + n) % n], b);
  const v = sub(pts[(i + 1) % n], b);
  const lu = ownMath.hypot(u.x, u.y);
  const lv = ownMath.hypot(v.x, v.y);
  const dx = -(u.x / lu + v.x / lv);
  const dy = -(u.y / lu + v.y / lv);
  const l = ownMath.hypot(dx, dy);
  return l < 1e-9 ? null : { x: dx / l, y: dy / l };
}

/** The lattice's six steps, as whole steps along its 30- and 150-degree bond directions, in turn counterclockwise. */
const STEP: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
];
const H = Math.sqrt(3) / 2;
const mod6 = (d: number) => ((d % 6) + 6) % 6;
const toPoint = (p: number, q: number): Point => ({ x: H * (p - q), y: 0.5 * (p + q) });
/** How many steps apart two lattice points are at least. */
const triDist = (p: number, q: number) => (p * q >= 0 ? Math.max(Math.abs(p), Math.abs(q)) : Math.abs(p) + Math.abs(q));

/** How far the walk's direction may wander from where it starts, in steps of 60 degrees: a dent turns back, a spiral is never wanted. */
const D_MIN = -13;
const D_MAX = 7;

/** How many partial walks are looked at, at most, before giving up on more outlines. */
const POPS = 120000;

/** A partial walk: atom `i` reached at (p, q) along direction D by turn t (t0 the first atom's turn), cost g so far, g + cost to close f. */
type Node = {
  i: number;
  p: number;
  q: number;
  D: number;
  t: number;
  t0: number;
  g: number;
  f: number;
  up: Node | null;
  /** How many times the walk so far touches itself: two atoms not bonded a bond apart. */
  k: number;
};

/** A binary heap of partial walks by f, least first. */
class Heap {
  private a: Node[] = [];
  get size() {
    return this.a.length;
  }
  push(x: Node) {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (a[j].f <= a[i].f) break;
      [a[i], a[j]] = [a[j], a[i]];
      i = j;
    }
  }
  pop(): Node | undefined {
    const a = this.a;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * The `count` cheapest closed walks of `n` atoms on the lattice that keep apart, cheapest first: each atom's and pair's cost, less
 * `area` for each unit of open area (shoelace, so it is summed bond by bond). The cost to close from any point is found first by
 * dynamic programming with atoms allowed to meet (exact otherwise); the walks are then grown cheapest first with that as the cost
 * still to come, so the first that close are the cheapest that keep apart. No two atoms not bonded stand a bond apart - but at
 * `touches` places at most, where given (`openedAtFour` opens such a place).
 */
export function latticeOutlines(n: number, costs: OutlineCosts, area: number, count: number, touches = 0): Outline[] {
  const areaW = area / ((n * n) / (4 * Math.PI));
  const bondCost = (p1: number, q1: number, p2: number, q2: number) => (areaW * (p1 * q2 - q1 * p2) * H) / 2;
  // (an atom's place, where it costs: the last bond closes onto atom 0, which stands where it starts)
  const place = costs.place;
  const placeCost = (i: number, p: number, q: number) => (place && i < n ? place(i, toPoint(p, q)) : 0);
  // (what each atom's turn, and each two neighbours', cost: asked once, though every way round reads them)
  const ways = [false, true];
  const atomCosts = Array.from({ length: n }, (_, i) => ways.map((c) => costs.atom(i, c)));
  const pairCosts = Array.from({ length: n }, (_, i) => ways.map((c) => ways.map((d) => costs.pair(i, c, d))));
  const atom = (i: number, c: boolean) => atomCosts[i][Number(c)];
  const pair = (i: number, c: boolean, d: boolean) => pairCosts[i][Number(c)][Number(d)];
  const memo = new Map<number, number>();
  const go = (t0: number, i: number, p: number, q: number, D: number, tPrev: number): number => {
    const key = (((((t0 > 0 ? 1 : 0) * 128 + i) * 128 + p + 64) * 128 + q + 64) * 32 + D + 16) * 2 + (tPrev > 0 ? 1 : 0);
    const had = memo.get(key);
    if (had !== undefined) return had;
    let best = Infinity;
    for (const t of [-1, 1]) {
      const D2 = D + t;
      const [dp, dq] = STEP[mod6(D2)];
      const p2 = p + dp;
      const q2 = q + dq;
      const c = atom(i, t < 0) + pair(i - 1, tPrev < 0, t < 0) + bondCost(p, q, p2, q2) + placeCost(i + 1, p2, q2);
      if (i === n - 1) {
        if (p2 !== 0 || q2 !== 0 || D2 !== -6 - t0) continue;
        best = Math.min(best, c + atom(0, t0 < 0) + pair(n - 1, t < 0, t0 < 0));
      } else {
        if (!reachable(n, i, p2, q2, D2, t0)) continue;
        best = Math.min(best, c + go(t0, i + 1, p2, q2, D2, t));
      }
    }
    memo.set(key, best);
    return best;
  };
  const heap = new Heap();
  const root: Node = { i: 0, p: 0, q: 0, D: 0, t: 0, t0: 0, g: 0, f: 0, up: null, k: 0 };
  for (const t0 of [-1, 1]) {
    const h = go(t0, 1, 1, 0, 0, t0);
    const g = placeCost(1, 1, 0);
    if (h < Infinity) heap.push({ i: 1, p: 1, q: 0, D: 0, t: t0, t0, g, f: g + h, up: root, k: 0 });
  }
  const out: Outline[] = [];
  let pops = 0;
  while (out.length < count && heap.size && pops++ < POPS) {
    const u = heap.pop()!;
    if (u.i === n) {
      out.push(outlineOf(u, n));
      continue;
    }
    for (const t of [-1, 1]) {
      const D2 = u.D + t;
      const [dp, dq] = STEP[mod6(D2)];
      const p2 = u.p + dp;
      const q2 = u.q + dq;
      const c = atom(u.i, t < 0) + pair(u.i - 1, u.t < 0, t < 0) + bondCost(u.p, u.q, p2, q2) + placeCost(u.i + 1, p2, q2);
      if (u.i === n - 1) {
        if (p2 !== 0 || q2 !== 0 || D2 !== -6 - u.t0) continue;
        const g = u.g + c + atom(0, u.t0 < 0) + pair(n - 1, t < 0, u.t0 < 0);
        heap.push({ i: n, p: 0, q: 0, D: D2, t, t0: u.t0, g, f: g, up: u, k: u.k });
        continue;
      }
      if (!reachable(n, u.i, p2, q2, D2, u.t0)) continue;
      const k = touching(u, p2, q2, u.i + 1 === n - 1);
      if (k < 0 || u.k + k > touches) continue;
      const h = go(u.t0, u.i + 1, p2, q2, D2, t);
      if (h === Infinity) continue;
      const g = u.g + c;
      heap.push({ i: u.i + 1, p: p2, q: q2, D: D2, t, t0: u.t0, g, f: g + h, up: u, k: u.k + k });
    }
  }
  return out;
}

/** Whether, from atom `i + 1` at (p, q) with the bond into it along D, the walk can still close in the bonds left. */
function reachable(n: number, i: number, p: number, q: number, D: number, t0: number): boolean {
  if (D < D_MIN || D > D_MAX) return false;
  const left = n - 1 - i;
  if (triDist(p, q) > left) return false;
  const need = -6 - t0 - D;
  return Math.abs(need) <= left && ((need - left) & 1) === 0;
}

/**
 * How many atoms placed a new atom at (p, q), bonded to `u`'s atom, stands a bond from but its own (and atom 0, where it is the
 * last): -1 where it meets one.
 */
function touching(u: Node, p: number, q: number, last: boolean): number {
  let k = 0;
  for (let v: Node | null = u; v; v = v.up) {
    const dp = v.p - p;
    const dq = v.q - q;
    if (!dp && !dq) return -1;
    if (v === u || (last && v.i === 0)) continue;
    if (Math.abs(dp) <= 1 && Math.abs(dq) <= 1 && dp !== -dq) k++;
  }
  return k;
}

function outlineOf(done: Node, n: number): Outline {
  const pts: Point[] = new Array(n);
  const convex: boolean[] = new Array(n);
  convex[0] = done.t0 < 0;
  let v = done.up;
  let child = done;
  while (v) {
    pts[v.i] = toPoint(v.p, v.q);
    if (v.i > 0) convex[v.i] = child.t < 0;
    child = v;
    v = v.up;
  }
  return { pts, convex, cost: done.g };
}

/** The walk a sequence of turns makes from the origin along 30 degrees (true: a corner pointing out), as lattice steps; null where it meets itself, touches itself or does not close. */
function latticeWalk(convex: readonly boolean[]): { p: number; q: number }[] | null {
  const n = convex.length;
  const at: { p: number; q: number }[] = [];
  const seen = new Set<number>();
  let p = 0;
  let q = 0;
  let D = 0;
  for (let i = 0; i < n; i++) {
    const key = (p + 128) * 512 + q + 128;
    if (seen.has(key)) return null;
    seen.add(key);
    at.push({ p, q });
    const [dp, dq] = STEP[mod6(D)];
    p += dp;
    q += dq;
    D += convex[(i + 1) % n] ? -1 : 1;
  }
  if (p !== 0 || q !== 0) return null;
  // (no two atoms not bonded a bond apart)
  const index = new Map<number, number>();
  at.forEach((a, i) => index.set((a.p + 128) * 512 + a.q + 128, i));
  for (let i = 0; i < n; i++) {
    for (const [dp, dq] of STEP) {
      const j = index.get((at[i].p + dp + 128) * 512 + at[i].q + dq + 128);
      if (j == null) continue;
      if (j !== (i + 1) % n && j !== (i - 1 + n) % n) return null;
    }
  }
  return at;
}

/**
 * The outlines of a ring that a turn of `n / k` atoms takes onto themselves: each walk whose turns repeat every `n / k` atoms, k of 2,
 * 3 or 6 (a turn of 360 / k degrees each unit, on the lattice). Each unit's turns are looked through whole (up to 18 atoms a unit);
 * the cheapest `count` that close apart. The search for the cheapest (`latticeOutlines`) can miss these when cheaper walks that are
 * not symmetric come first.
 */
export function symmetricOutlines(n: number, k: number, costs: OutlineCosts, area: number, count: number): Outline[] {
  if (n % k || 6 % k) return [];
  const m = n / k;
  if (m > 18) return [];
  const convexCount = (m + 6 / k) / 2;
  if (!Number.isInteger(convexCount)) return [];
  const areaW = area / ((n * n) / (4 * Math.PI));
  const found: Outline[] = [];
  const unit = new Array<boolean>(m).fill(false);
  const rec = (from: number, left: number) => {
    if (!left) {
      const convex = Array.from({ length: n }, (_, i) => unit[i % m]);
      let cost = 0;
      for (let i = 0; i < n; i++) cost += costs.atom(i, convex[i]) + costs.pair(i, convex[i], convex[(i + 1) % n]);
      if (!(cost < Infinity)) return;
      const at = latticeWalk(convex);
      if (!at) return;
      let a = 0;
      for (let i = 0; i < n; i++) {
        const u = at[i];
        const v = at[(i + 1) % n];
        a += ((u.p * v.q - u.q * v.p) * H) / 2;
      }
      found.push({ pts: at.map((u) => toPoint(u.p, u.q)), convex, cost: cost + areaW * a });
      return;
    }
    for (let i = from; i <= m - left; i++) {
      unit[i] = true;
      rec(i + 1, left - 1);
      unit[i] = false;
    }
  };
  rec(0, convexCount);
  return found.sort((p, q) => p.cost - q.cost).slice(0, count);
}

/**
 * The outline a ring's turns make on the lattice (`convex`, true a corner pointing out), its atoms in order, clockwise, bond 1, centred
 * and not turned; null where the walk does not close or meets itself.
 */
export function turnsOutline(convex: readonly boolean[]): Point[] | null {
  const at = latticeWalk(convex);
  return at ? centred(at.map((u) => toPoint(u.p, u.q))) : null;
}

/**
 * A ring of `k` alike units whose turns no lattice walk repeats - 12-crown-4's four, 15-crown-5's five: each unit's turns as on the
 * lattice (`unit`, true a corner pointing out), every atom's turn eased by the same small angle so that each unit turns 360 / k degrees
 * and the ring closes on itself, the same at each unit. Every angle then lies that ease off 120 degrees, the corners pointing out one
 * way and those pointing in the other. Its atoms in order, clockwise, bond 1, centred; null where an angle would leave the range a ring
 * closed off the lattice keeps to, 108 to 135 degrees (`HINGE_LEAST`, `HINGE_MOST`).
 */
export function evenedOutline(n: number, k: number, unit: readonly boolean[]): Point[] | null {
  const m = n / k;
  if (!Number.isInteger(m) || unit.length !== m || k < 3) return null;
  const lattice = unit.reduce((s, c) => s + (c ? -60 : 60), 0);
  const ease = (-360 / k - lattice) / m;
  if (120 - Math.abs(ease) < HINGE_LEAST || 120 + Math.abs(ease) > HINGE_MOST) return null;
  const pts: Point[] = [];
  let [x, y, t] = [0, 0, 30];
  for (let i = 0; i < n; i++) {
    pts.push({ x, y });
    x += ownMath.cos((t * Math.PI) / 180);
    y += ownMath.sin((t * Math.PI) / 180);
    t += (unit[(i + 1) % m] ? -60 : 60) + ease;
  }
  return centred(pts);
}

/** Points moved so the middle of their extent is at the origin. */
function centred(ps: readonly Point[]): Point[] {
  const xs = ps.map((p) => p.x);
  const ys = ps.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return ps.map((p) => ({ x: p.x - cx, y: p.y - cy }));
}

/**
 * How many of an outline's C=O's (`at`) point into a pocket: the O, a bond out along its carbon's bisector, less than `within` bonds from
 * a ring atom not its own. Five atoms round three sides of a hexagon leave its sixth corner empty inside the ring, and both ends point
 * at it (oxytocin's Cys C=O, at the Ile N): drawn so, the O lies a bond from that atom, and it cannot be turned aside without
 * slanting the C=O.
 */
export function pocketed(pts: readonly Point[], at: readonly boolean[], within = 1.2): number {
  let hits = 0;
  for (let i = 0; i < pts.length; i++) {
    if (!at[i]) continue;
    const out = outward(pts, i);
    if (!out) continue;
    const tip = { x: pts[i].x + out.x, y: pts[i].y + out.y };
    if (pts.some((p, j) => j !== i && ownMath.hypot(p.x - tip.x, p.y - tip.y) < within)) hits++;
  }
  return hits;
}

/** Outlines with how they read (`rerank`): cost, height for width against the aim, less the symmetry kept, plus crowding. */
function scored(outlines: readonly Outline[], terms: OutlineTerms): { o: Outline; score: number }[] {
  const ops = symmetryOps(terms.classes);
  return outlines
    .map((o) => {
      const hw = heightForWidth(o.pts);
      const kept = ops.filter((op) => o.convex.every((c, i) => c === o.convex[op(i)])).length;
      const sym = ops.length ? (terms.symmetry * kept) / ops.length : 0;
      const crowd = terms.groups && terms.crowd ? terms.crowd * crowding(o.pts, terms.groups, terms.crowdLeast) : 0;
      return { o, score: o.cost + terms.aspect * ownMath.sq(hw - terms.target) - sym + crowd };
    })
    .sort((p, q) => p.score - q.score);
}

/** How many turns of the ring (the whole turn included) bring an outline's corners onto corners. */
function cornerOrder(o: Outline): number {
  let k = 1;
  for (let s = 1; s < o.convex.length; s++) if (o.convex.every((c, i) => c === o.convex[(i + s) % o.convex.length])) k++;
  return k;
}

/** An odd ring's outline as told from another: its corners' turns, and the way it is closed, to a tenth of a bond. */
const closedAs = (o: Outline) => o.convex.map((c) => (c ? "+" : "-")).join("") + o.pts.map((p) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`).join(";");

/**
 * Outlines reread for how they lie - open, as high for their width as wanted, as symmetric as the ring, groups pointing out not
 * crowding each other (`scored`) - and the best `count`, all different, each centred and turned the way it lies widest.
 *
 * - On a ring of even size, an outline with a C=O pointing into a pocket (`pocketed`) is set aside where another has fewer, of those
 *   that keep every held wish as well as the best does (a ring fused on a side, a double bond's cis or trans: each 1000 broken) - so
 *   no C=O is bought with a proline laid across a zigzag, where its ring has no side to stand on (actinomycin D).
 * - A tie-break (`tieBreak`) chooses only among the outlines whose shape repeats round the ring as often as the best one's without
 *   it: enniatin B's six residues drawn alike, every C=O in, before three of them out.
 */
export function rerank(outlines: Outline[], terms: OutlineTerms, count: number): Outline[] {
  const n = terms.classes.length;
  let pool = scored(outlines, terms);
  const stiff = terms.stiff;
  if (stiff && n % 2 === 0 && pool.length) {
    const held = (p: (typeof pool)[number]) => Math.floor(p.o.cost / 1000);
    const pockets = (p: (typeof pool)[number]) => pocketed(p.o.pts, stiff);
    const fewest = Math.min(...pool.map(held));
    const least = Math.min(...pool.filter((p) => held(p) === fewest).map(pockets));
    if (pool.some((p) => held(p) === fewest && pockets(p) > least)) pool = pool.filter((p) => held(p) === fewest && pockets(p) === least);
  }
  const tie = terms.tieBreak;
  if (tie && tie.weight && pool.length) {
    const plain = (p: (typeof pool)[number]) => p.score - tie.weight * p.o.convex.filter((c, i) => tie.at[i] && !c).length;
    const need = cornerOrder(pool.reduce((b, p) => (plain(p) < plain(b) - 1e-9 ? p : b)).o);
    pool = pool.filter((p) => cornerOrder(p.o) >= need);
  }
  const seen = new Set<string>();
  const out: Outline[] = [];
  for (const { o, score } of pool) {
    // (two outlines alike in their turns are one - but an odd ring's are each closed their own way)
    const key = n % 2 ? closedAs(o) : o.convex.map((c) => (c ? "+" : "-")).join("");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ pts: centredWidest(o.pts), convex: o.convex, cost: score });
    if (out.length === count) break;
  }
  return out;
}

/** The maps of a ring's places onto themselves that keep each atom's class: turns, and mirrors. */
export function symmetryOps(classes: readonly number[]): ((i: number) => number)[] {
  const n = classes.length;
  const ops: ((i: number) => number)[] = [];
  for (let s = 1; s < n; s++) {
    if (classes.every((c, i) => c === classes[(i + s) % n])) ops.push((i) => (i + s) % n);
  }
  for (let r = 0; r < n; r++) {
    if (classes.every((c, i) => c === classes[(((r - i) % n) + n) % n])) ops.push((i) => (((r - i) % n) + n) % n);
  }
  return ops;
}

/** The order of the smallest turn a ring's classes repeat under, of those that divide its size: k units alike, 1 for none. */
export function rotationOrder(classes: readonly number[]): number {
  const n = classes.length;
  for (let s = 1; s < n; s++) {
    if (n % s) continue;
    if (classes.every((c, i) => c === classes[(i + s) % n])) return n / s;
  }
  return 1;
}

/** An outline's height for its width, the way it lies widest of the lattice's three. */
export function heightForWidth(ps: readonly Point[]): number {
  let best = Infinity;
  for (const turn of [0, 60, 120]) {
    const t = (turn * Math.PI) / 180;
    const xs = ps.map((p) => p.x * ownMath.cos(t) - p.y * ownMath.sin(t));
    const ys = ps.map((p) => p.x * ownMath.sin(t) + p.y * ownMath.cos(t));
    best = Math.min(best, (Math.max(...ys) - Math.min(...ys)) / Math.max(1e-9, Math.max(...xs) - Math.min(...xs)));
  }
  return best;
}

function centredWidest(ps: readonly Point[]): Point[] {
  let best: Point[] = [...ps];
  let bestRatio = Infinity;
  for (const turn of [0, 60, 120]) {
    const t = (turn * Math.PI) / 180;
    const q = ps.map((p) => ({ x: p.x * ownMath.cos(t) - p.y * ownMath.sin(t), y: p.x * ownMath.sin(t) + p.y * ownMath.cos(t) }));
    const xs = q.map((p) => p.x);
    const ys = q.map((p) => p.y);
    const ratio = (Math.max(...ys) - Math.min(...ys)) / Math.max(1e-9, Math.max(...xs) - Math.min(...xs));
    if (ratio < bestRatio - 1e-9) {
      bestRatio = ratio;
      best = q;
    }
  }
  const xs = best.map((p) => p.x);
  const ys = best.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return best.map((p) => ({ x: p.x - cx, y: p.y - cy }));
}

/** The angle at each atom of a ring, in degrees, 0 to 180 (the smaller angle between its two ring bonds). */
export const bondAngles = (ps: readonly Point[]): number[] =>
  anglesAt(
    ps,
    ps.map((_, i) => i),
  );

/** The angle at some atoms of a ring (`bondAngles`). */
function anglesAt(ps: readonly Point[], at: readonly number[]): number[] {
  const n = ps.length;
  return at.map((i) => {
    const u = sub(ps[(i - 1 + n) % n], ps[i]);
    const v = sub(ps[(i + 1) % n], ps[i]);
    return (Math.abs(ownMath.atan2(cross(u, v), u.x * v.x + u.y * v.y)) * 180) / Math.PI;
  });
}

/**
 * The angles a ring closed off the lattice bends its hinges within, where it can (Brecher 2008, GR-3.3.2: best at 120 degrees,
 * still fine to 135).
 */
export const HINGE_LEAST = 108;
export const HINGE_MOST = 135;

/** A rigid run of a ring between two of its bends, `from0` to `to0`: how its atoms move where those two are set at `from` and `to`. */
function runBetween(from0: Point, to0: Point): (from: Point, to: Point) => (p: Point) => Point {
  let lay: number | null = null;
  return (from, to) => {
    lay ??= ownMath.atan2(to0.y - from0.y, to0.x - from0.x);
    const t = ownMath.atan2(to.y - from.y, to.x - from.x) - lay;
    const [c, s] = [ownMath.cos(t), ownMath.sin(t)];
    return (p) => ({ x: from.x + c * (p.x - from0.x) - s * (p.y - from0.y), y: from.y + s * (p.x - from0.x) + c * (p.y - from0.y) });
  };
}

/**
 * What the bends of a closure cost: each its angle off 120 degrees in tens, squared, and `outside` a degree past 108 to 135; and
 * `turnedOver` in all where one that is held to a way of turning (`want`) turns the other.
 */
function bendsCost(bends: Iterable<{ prev: Point; at: Point; next: Point; want?: number }>, outside: number, turnedOver: number): number {
  let c = 0;
  let over = 0;
  for (const { prev, at, next, want } of bends) {
    const u = sub(prev, at);
    const v = sub(next, at);
    const angle = (Math.abs(ownMath.atan2(cross(u, v), u.x * v.x + u.y * v.y)) * 180) / Math.PI;
    c += ownMath.sq((angle - 120) / 10);
    if (angle < HINGE_LEAST) c += outside * (HINGE_LEAST - angle);
    if (angle > HINGE_MOST) c += outside * (angle - HINGE_MOST);
    if (want !== undefined && Math.sign(cross(sub(at, prev), sub(next, at))) !== want) over = turnedOver;
  }
  return c + over;
}

/** How far what `bendsRoughly` tells may lie from what `bendsCost` works out. */
const ROUGHLY = 1e-3;
/**
 * What stands for a way round that only the full working out can tell: its runs just reach or just do not, or a hinge held to a way of
 * turning is straight to within `STRAIGHT`.
 */
const UNTOLD = -1;
const STRAIGHT = 1e-9;

/** The angle between two bonds, in degrees, by their cross and dot products: atan by a polynomial good to 2e-8, so by arithmetic alone. */
function angleRoughly(cross: number, dot: number): number {
  const y = Math.abs(cross);
  const x = Math.abs(dot);
  const r = y > x ? x / y : y / x;
  const q = r * r;
  const t =
    r * (1 + q * (-0.3333314528 + q * (0.1999355085 + q * (-0.1420889944 + q * (0.1065626393 + q * (-0.07528964 + q * (0.0429096138 + q * (-0.0161657367 + q * 0.0028662257))))))));
  const acute = y > x ? Math.PI / 2 - t : t;
  return ((dot < 0 ? Math.PI - acute : acute) * 180) / Math.PI;
}

/**
 * What the bends of a closure cost (`bendsCost`) to within `ROUGHLY` for each hinge's place `at` (x, y, hinge after hinge), or
 * Infinity once it is past `most` by more, or `UNTOLD`: of the hundreds of ways round that `closeAtFour` and `closeAtFive` weigh,
 * only those this leaves in the running are worked out in full. A run between two hinges carries its first and its last bond as they
 * lay along and across it in `pts`.
 */
function bendsRoughly(pts: readonly Point[], hinges: readonly number[]): (at: Float64Array, outside: number, turnedOver: number, most: number) => number {
  const n = pts.length;
  const m = hinges.length;
  const bond = (i: number, j: number) => sub(pts[(j + n) % n], pts[i]);
  const along = (k: number, v: Point) => {
    const d = sub(pts[hinges[k + 1]], pts[hinges[k]]);
    const l2 = d.x * d.x + d.y * d.y;
    return [(v.x * d.x + v.y * d.y) / l2, cross(d, v) / l2];
  };
  // (by hinge: its bond back in the run to it, its bond on in the run from it, and the way it is held to turn; the first hinge's bond
  // back and the last one's bond on stand as they are)
  const back = Float64Array.from(hinges.flatMap((h, k) => (k > 1 ? along(k - 1, bond(h, h - 1)) : [-1, 0])));
  const on = Float64Array.from(hinges.flatMap((h, k) => (k > 0 && k < m - 1 ? along(k, bond(h, h + 1)) : [1, 0])));
  const want = Float64Array.from(hinges, (h, k) => (k > 1 ? Math.sign(-cross(bond(h, h - 1), bond(h, h + 1))) : 0));
  const before = bond(hinges[0], hinges[0] - 1);
  const after = bond(hinges[m - 1], hinges[m - 1] + 1);
  return (at, outside, turnedOver, most) => {
    let c = 0;
    let over = 0;
    // (the bond back from each hinge, and the run out of it)
    let ux = before.x;
    let uy = before.y;
    for (let k = 0; k < m; k++) {
      let vx = after.x;
      let vy = after.y;
      let dx = 0;
      let dy = 0;
      if (k < m - 1) {
        dx = at[2 * k + 2] - at[2 * k];
        dy = at[2 * k + 3] - at[2 * k + 1];
        vx = on[2 * k] * dx - on[2 * k + 1] * dy;
        vy = on[2 * k] * dy + on[2 * k + 1] * dx;
      }
      const turn = ux * vy - uy * vx;
      const angle = angleRoughly(turn, ux * vx + uy * vy);
      c += ((angle - 120) / 10) * ((angle - 120) / 10);
      if (angle < HINGE_LEAST) c += outside * (HINGE_LEAST - angle);
      if (angle > HINGE_MOST) c += outside * (angle - HINGE_MOST);
      if (turn * want[k] > 0) over = turnedOver;
      if (c + over > most + ROUGHLY) return Infinity;
      if (want[k] && Math.abs(turn) < STRAIGHT) return UNTOLD;
      if (k < m - 1) {
        ux = back[2 * k + 2] * dx - back[2 * k + 3] * dy;
        uy = back[2 * k + 2] * dy + back[2 * k + 3] * dx;
      }
    }
    return c + over;
  };
}

/**
 * What a closure's bends and its bonds off the lattice cost at the least (`OutlineTerms`, `judged`), told roughly from where its
 * hinges are (`at`): the runs between them each turned as one, those turned alike - to within 30 degrees' grid - on it together.
 */
function leastOf(pts: readonly Point[], hinges: readonly number[], at: Float64Array, rough: ReturnType<typeof bendsRoughly>): number {
  const n = pts.length;
  const last = hinges.length - 1;
  // (the run that stays, from the last hinge round to the first; the new bond after it by a bond of that run; and the others)
  const by = sub(pts[hinges[0]], pts[(hinges[0] - 1 + n) % n]);
  const runs = [{ bonds: (hinges[0] - hinges[last] + n) % n, turned: 0 }];
  for (let k = 0; k < last; k++) {
    const was = k ? sub(pts[hinges[k + 1]], pts[hinges[k]]) : by;
    const is = { x: at[2 * k + 2] - at[2 * k], y: at[2 * k + 3] - at[2 * k + 1] };
    const turn = cross(was, is);
    runs.push({ bonds: (hinges[k + 1] - hinges[k] + n) % n, turned: Math.sign(turn) * angleRoughly(turn, was.x * is.x + was.y * is.y) });
  }
  const alike = (u: number, v: number) => Math.abs(((((u - v) % 30) + 45) % 30) - 15) < ON_GRID + ROUGHLY;
  const onGrid = Math.max(...runs.map((u) => runs.reduce((s, v) => s + (alike(u.turned, v.turned) ? v.bonds : 0), 0)));
  return BENT * (rough(at, OUTSIDE / BENT, 0, Infinity) - ROUGHLY) + OFF_GRID * (n - onGrid);
}

/** A direction as its cosine and sine, for what is told roughly: turned by another by arithmetic alone. */
type Way = readonly [number, number];
const wayOf = (degrees: number): Way => [ownMath.cos((degrees * Math.PI) / 180), ownMath.sin((degrees * Math.PI) / 180)];
const turnedBy = ([c, s]: Way, [d, t]: Way): Way => [c * d - s * t, s * d + c * t];

/** Every 3 degrees round, the ways `closeAtFour` turns its new bond first; and 3 degrees either way of one of them, a quarter at a time. */
const ROUND = Array.from({ length: 120 }, (_, k) => wayOf(3 * k));
const QUARTERS = Array.from({ length: 25 }, (_, k) => wayOf((k - 12) / 4));

/** Every 10 degrees up to 50 either way, the turns `closeAtFive` tries first; and a step of 5 degrees, halved to a third of one, back, none and on. */
const TENS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];
const BY_TENS = TENS.map((k) => wayOf(10 * k));
const STEPS = [5, 2.5, 1.25, 0.625, 0.3125].map((step) => ({ step, by: [wayOf(-step), wayOf(0), wayOf(step)] }));

/**
 * The cheapest of the ways round a closure is tried in, `first` until one closes at all: each told roughly (`bendsRoughly`), and worked
 * out (`cost`) only where that leaves it open which of two is the cheaper. `than`: how much a way may cost to be told at all.
 */
function cheapestWay<T>(first: T, cost: (way: T) => number) {
  let best = { way: first, rough: Infinity };
  let worked: number | null = null;
  return {
    way: () => best.way,
    than: () => (best.rough === UNTOLD ? Infinity : best.rough + ROUGHLY),
    /** Whether `way` is cheaper than the best before it, which it then replaces. */
    takes(way: T, rough: number): boolean {
      if (rough === Infinity) return false;
      const open = rough === UNTOLD || best.rough === UNTOLD || Math.abs(rough - best.rough) <= 2 * ROUGHLY;
      let own: number | null = null;
      if (open) {
        own = cost(way);
        if (!(own < (worked ??= best.rough === Infinity ? Infinity : cost(best.way)))) return false;
      } else if (rough > best.rough) return false;
      best = { way, rough };
      worked = own;
      return true;
    },
    /** What the best costs, worked out. */
    cost: () => (worked ??= best.rough === Infinity ? Infinity : cost(best.way)),
  };
}

/** Whether two atoms not bonded of a closed ring lie nearer than 0.75 of a bond. */
function meets(ps: readonly Point[]): boolean {
  const n = ps.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const dx = ps[i].x - ps[j].x;
      const dy = ps[i].y - ps[j].y;
      // (by its square first: a root taken for the near ones alone)
      if (dx * dx + dy * dy < 0.57 && ownMath.hypot(dx, dy) < 0.75) return true;
    }
  }
  return false;
}

/**
 * A ring closed again where an atom was taken out of a lattice ring one larger, bending only at four atoms: `a` and `b` (the two the
 * atom stood between, a bond and a half apart in `pts`) and `h3`, `h4` further round, in that order. The ring is four rigid pieces -
 * the new bond a-b, and the lattice runs b..h3, h3..h4, h4..a - joined at those four: a four-bar linkage, one way free, so it is
 * closed exactly. The run h4..a stays where it is; b is turned round a, and h3 found from b and h4; of all the ways round, the one
 * that keeps the four angles nearest 120 degrees and within 108 to 135, none of h3 and h4 turned the other way. Null where none
 * closes, or where it brings two atoms not bonded nearer than 0.75; and, told before it is built, where its bends and its bonds off
 * the lattice cost more than `most` (`leastOf`).
 */
export function closeAtFour(pts: readonly Point[], a: number, b: number, h3: number, h4: number, most = Infinity): Point[] | null {
  const n = pts.length;
  const fwd = (i: number, j: number) => {
    const out = [i];
    for (let k = i; k !== j; ) {
      k = (k + 1) % n;
      out.push(k);
    }
    return out;
  };
  const A = pts[a];
  const H4 = pts[h4];
  const L1 = ownMath.hypot(pts[h3].x - pts[b].x, pts[h3].y - pts[b].y);
  const L2 = ownMath.hypot(pts[h4].x - pts[h3].x, pts[h4].y - pts[h3].y);
  const side0 = Math.sign(cross(sub(H4, pts[b]), sub(pts[h3], pts[b])));
  const turn0 = (i: number) => Math.sign(cross(sub(pts[i], pts[(i - 1 + n) % n]), sub(pts[(i + 1) % n], pts[i])));
  // (the way h3 and h4 turned in the lattice ring; a's and b's are new, the bond a-b new)
  const want = [h3, h4].map(turn0);
  const [run1, run2] = [runBetween(pts[b], pts[h3]), runBetween(pts[h3], H4)];
  const place = (phi: number) => {
    const B = { x: A.x + ownMath.cos(phi), y: A.y + ownMath.sin(phi) };
    const d = ownMath.hypot(H4.x - B.x, H4.y - B.y);
    if (d > L1 + L2 - 1e-9 || d < Math.abs(L1 - L2) + 1e-9) return null;
    const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
    const off = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    const ux = (H4.x - B.x) / d;
    const uy = (H4.y - B.y) / d;
    return { B, H3: { x: B.x + ux * along - uy * off * side0, y: B.y + uy * along + ux * off * side0 } };
  };
  const bends = function* (B: Point, H3: Point) {
    yield { prev: pts[(a - 1 + n) % n], at: A, next: B };
    const m1 = run1(B, H3);
    yield { prev: A, at: B, next: m1(pts[(b + 1) % n]) };
    const m2 = run2(H3, H4);
    yield { prev: m1(pts[(h3 - 1 + n) % n]), at: H3, next: m2(pts[(h3 + 1) % n]), want: want[0] };
    yield { prev: m2(pts[(h4 - 1 + n) % n]), at: H4, next: pts[(h4 + 1) % n], want: want[1] };
  };
  // (each way told roughly first, and worked out only where it may be the best)
  // (all of them where h3 stands on the line from b to h4 - `side0` none, the run b..h3 not kept its length)
  const rough = side0 ? bendsRoughly(pts, [a, b, h3, h4]) : null;
  const at = new Float64Array([A.x, A.y, 0, 0, 0, 0, H4.x, H4.y]);
  const roughly = ([cos, sin]: Way, most: number): number => {
    const bx = A.x + cos;
    const by = A.y + sin;
    const dx = H4.x - bx;
    const dy = H4.y - by;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > L1 + L2 + 1e-9 || d < Math.abs(L1 - L2) - 1e-9) return Infinity;
    if (d > L1 + L2 - 1e-9 || d < Math.abs(L1 - L2) + 1e-9) return UNTOLD;
    const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
    const off = Math.sqrt(Math.max(0, L1 * L1 - along * along)) * side0;
    at[2] = bx;
    at[3] = by;
    at[4] = bx + (dx * along - dy * off) / d;
    at[5] = by + (dy * along + dx * off) / d;
    return rough ? rough(at, 10, 1000, most) : 0;
  };
  const cost = ({ phi }: { phi: number }): number => {
    const p = place(phi);
    return p ? bendsCost(bends(p.B, p.H3), 10, 1000) : Infinity;
  };
  // (every 3 degrees round, then the best to a quarter of a degree)
  const best = cheapestWay({ phi: 0, way: ROUND[0] }, cost);
  for (let k = 0; k < 120; k++) best.takes({ phi: (k * Math.PI) / 60, way: ROUND[k] }, roughly(ROUND[k], best.than()));
  for (let k = -12; k <= 12; k++) {
    const { phi, way } = best.way();
    const turned = turnedBy(way, QUARTERS[k + 12]);
    best.takes({ phi: phi + (k * Math.PI) / 720, way: turned }, roughly(turned, best.than()));
  }
  if (rough && most < Infinity && roughly(best.way().way, Infinity) !== UNTOLD && leastOf(pts, [a, b, h3, h4], at, rough) > most) return null;
  if (best.cost() >= 1000) return null;
  const { B, H3 } = place(best.way().phi)!;
  const [m1, m2] = [run1(B, H3), run2(H3, H4)];
  const out = pts.map((p) => ({ ...p }));
  for (const i of fwd(b, h3)) out[i] = m1(pts[i]);
  for (const i of fwd(h3, h4)) out[i] = m2(pts[i]);
  out[b] = B;
  out[h3] = H3;
  return meets(out) ? null : out;
}

/**
 * A ring closed as `closeAtFour` closes it, bending at five atoms: `a`, `b`, and `h3`, `h4`, `h5` further round, in that order. The
 * ring is five rigid pieces joined at those five - two ways free: the way b is turned round a, and the way the run b..h3 is turned
 * round b; h4 then found from h3 and h5. The run h5..a stays where it is. Of all the ways round, the one that keeps the five angles
 * nearest 120 degrees and within 108 to 135, none of h3, h4 and h5 turned the other way. Null where none closes, or where it brings
 * two atoms not bonded nearer than 0.75, or costs more than `most`, as `closeAtFour`.
 */
export function closeAtFive(pts: readonly Point[], a: number, b: number, h3: number, h4: number, h5: number, most = Infinity): Point[] | null {
  const n = pts.length;
  const fwd = (i: number, j: number) => {
    const out = [i];
    for (let k = i; k !== j; ) {
      k = (k + 1) % n;
      out.push(k);
    }
    return out;
  };
  const A = pts[a];
  const H5 = pts[h5];
  const L1 = ownMath.hypot(pts[h3].x - pts[b].x, pts[h3].y - pts[b].y);
  const L2 = ownMath.hypot(pts[h4].x - pts[h3].x, pts[h4].y - pts[h3].y);
  const L3 = ownMath.hypot(pts[h5].x - pts[h4].x, pts[h5].y - pts[h4].y);
  const side0 = Math.sign(cross(sub(H5, pts[h3]), sub(pts[h4], pts[h3])));
  const turn0 = (i: number) => Math.sign(cross(sub(pts[i], pts[(i - 1 + n) % n]), sub(pts[(i + 1) % n], pts[i])));
  const want = [h3, h4, h5].map(turn0);
  const [run1, run2, run3] = [runBetween(pts[b], pts[h3]), runBetween(pts[h3], pts[h4]), runBetween(pts[h4], H5)];
  const place = (phi: number, psi: number) => {
    const B = { x: A.x + ownMath.cos(phi), y: A.y + ownMath.sin(phi) };
    const H3 = { x: B.x + L1 * ownMath.cos(psi), y: B.y + L1 * ownMath.sin(psi) };
    const d = ownMath.hypot(H5.x - H3.x, H5.y - H3.y);
    if (d > L2 + L3 - 1e-9 || d < Math.abs(L2 - L3) + 1e-9) return null;
    const along = (L2 * L2 - L3 * L3 + d * d) / (2 * d);
    const off = Math.sqrt(Math.max(0, L2 * L2 - along * along));
    const ux = (H5.x - H3.x) / d;
    const uy = (H5.y - H3.y) / d;
    return { B, H3, H4: { x: H3.x + ux * along - uy * off * side0, y: H3.y + uy * along + ux * off * side0 } };
  };
  const bends = function* (B: Point, H3: Point, H4: Point) {
    yield { prev: pts[(a - 1 + n) % n], at: A, next: B };
    const m1 = run1(B, H3);
    yield { prev: A, at: B, next: m1(pts[(b + 1) % n]) };
    const m2 = run2(H3, H4);
    yield { prev: m1(pts[(h3 - 1 + n) % n]), at: H3, next: m2(pts[(h3 + 1) % n]), want: want[0] };
    const m3 = run3(H4, H5);
    yield { prev: m2(pts[(h4 - 1 + n) % n]), at: H4, next: m3(pts[(h4 + 1) % n]), want: want[1] };
    yield { prev: m3(pts[(h5 - 1 + n) % n]), at: H5, next: pts[(h5 + 1) % n], want: want[2] };
  };
  // (each way told roughly first, and worked out only where it may be the best)
  const rough = side0 ? bendsRoughly(pts, [a, b, h3, h4, h5]) : null;
  const at = new Float64Array([A.x, A.y, 0, 0, 0, 0, 0, 0, H5.x, H5.y]);
  const roughly = (b1: Way, h1: Way, most: number): number => {
    const bx = A.x + b1[0];
    const by = A.y + b1[1];
    const hx = bx + L1 * h1[0];
    const hy = by + L1 * h1[1];
    const dx = H5.x - hx;
    const dy = H5.y - hy;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > L2 + L3 + 1e-9 || d < Math.abs(L2 - L3) - 1e-9) return Infinity;
    if (d > L2 + L3 - 1e-9 || d < Math.abs(L2 - L3) + 1e-9) return UNTOLD;
    const along = (L2 * L2 - L3 * L3 + d * d) / (2 * d);
    const off = Math.sqrt(Math.max(0, L2 * L2 - along * along)) * side0;
    at[2] = bx;
    at[3] = by;
    at[4] = hx;
    at[5] = hy;
    at[6] = hx + (dx * along - dy * off) / d;
    at[7] = hy + (dy * along + dx * off) / d;
    return rough ? rough(at, 100, 10000, most) : 0;
  };
  const cost = ({ phi, psi }: { phi: number; psi: number }): number => {
    const p = place(phi, psi);
    return p ? bendsCost(bends(p.B, p.H3, p.H4), 100, 10000) : Infinity;
  };
  // (every 10 degrees up to 50 either way of where b and the run b..h3 point now; then from the best, a step at a time any way that
  // costs less, the step halved from 5 degrees to a third of one)
  const rad = Math.PI / 180;
  const [phi0, psi0] = [ownMath.atan2(pts[b].y - A.y, pts[b].x - A.x), ownMath.atan2(pts[h3].y - pts[b].y, pts[h3].x - pts[b].x)];
  const gap = ownMath.hypot(pts[b].x - A.x, pts[b].y - A.y);
  const phis = BY_TENS.map((by) => turnedBy([(pts[b].x - A.x) / gap, (pts[b].y - A.y) / gap], by));
  const psis = BY_TENS.map((by) => turnedBy([(pts[h3].x - pts[b].x) / L1, (pts[h3].y - pts[b].y) / L1], by));
  const best = cheapestWay({ phi: phi0, psi: psi0, b1: phis[5], h1: psis[5] }, cost);
  for (const i of TENS) {
    for (const j of TENS) {
      const [b1, h1] = [phis[i + 5], psis[j + 5]];
      best.takes({ phi: phi0 + 10 * i * rad, psi: psi0 + 10 * j * rad, b1, h1 }, roughly(b1, h1, best.than()));
    }
  }
  if (best.cost() === Infinity) return null;
  for (const { step, by } of STEPS) {
    for (let moved = true; moved; ) {
      moved = false;
      const { phi, psi, b1, h1 } = best.way();
      for (const [i, j] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const next = { phi: phi + i * step * rad, psi: psi + j * step * rad, b1: turnedBy(b1, by[i + 1]), h1: turnedBy(h1, by[j + 1]) };
        if (best.takes(next, roughly(next.b1, next.h1, best.than()))) moved = true;
      }
    }
  }
  if (rough && most < Infinity && roughly(best.way().b1, best.way().h1, Infinity) !== UNTOLD && leastOf(pts, [a, b, h3, h4, h5], at, rough) > most) return null;
  if (best.cost() >= 10000) return null;
  const { B, H3, H4 } = place(best.way().phi, best.way().psi)!;
  const [m1, m2, m3] = [run1(B, H3), run2(H3, H4), run3(H4, H5)];
  const out = pts.map((p) => ({ ...p }));
  for (const i of fwd(b, h3)) out[i] = m1(pts[i]);
  for (const i of fwd(h3, h4)) out[i] = m2(pts[i]);
  for (const i of fwd(h4, h5)) out[i] = m3(pts[i]);
  out[b] = B;
  out[h3] = H3;
  out[h4] = H4;
  return meets(out) ? null : out;
}

/**
 * A closed outline that touches itself at one place - two atoms not bonded a bond apart - opened there to `least` apart: two
 * opposite runs of the ring turned alike about their ends on a third run, which stays, the fourth carried along without turning (a
 * parallelogram's four joints, the only atoms whose angles change). Each joint is an atom `hinge` allows; the runs turned hold no
 * atom `keep` names, so what the other two hold - the rings they run through - stays as it lay. The turn is the least that opens the
 * place to `least`, to `OPEN_TURN_MOST` at most, with no other two atoms not bonded left nearer; of the fours that do it, the one
 * whose angles bend least from 120 degrees. Null where the outline does not touch itself just once, or nothing opens it.
 */
export function openedAtFour(pts: readonly Point[], hinge: (i: number) => boolean, keep: (i: number) => boolean, least: number): Point[] | null {
  const n = pts.length;
  const apart = (i: number, j: number) => Math.min((j - i + n) % n, (i - j + n) % n);
  const touch: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 3; j < n; j++) if (apart(i, j) >= 3 && ownMath.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < 1 + 1e-6) touch.push([i, j]);
  if (touch.length !== 1) return null;
  const [ti, tj] = touch[0];
  const joints = Array.from({ length: n }, (_, i) => i).filter(hinge);
  // (the atoms strictly between a and b, going round)
  const between = (a: number, b: number) => {
    const out: number[] = [];
    for (let k = (a + 1) % n; k !== b; k = (k + 1) % n) out.push(k);
    return out;
  };
  const turned = (p: Point, about: Point, by: number): Point => {
    const [c, s] = [ownMath.cos(by), ownMath.sin(by)];
    return { x: about.x + (p.x - about.x) * c - (p.y - about.y) * s, y: about.y + (p.x - about.x) * s + (p.y - about.y) * c };
  };
  const nearest = (o: readonly Point[]) => {
    let m = Infinity;
    for (let i = 0; i < n; i++) for (let j = i + 3; j < n; j++) if (apart(i, j) >= 3) m = Math.min(m, ownMath.hypot(o[i].x - o[j].x, o[i].y - o[j].y));
    return m;
  };
  let best: { pts: Point[]; cost: number } | null = null;
  for (let a = 0; a < joints.length; a++)
    for (let b = a + 1; b < joints.length; b++)
      for (let c = b + 1; c < joints.length; c++)
        for (let e = c + 1; e < joints.length; e++) {
          const four = [joints[a], joints[b], joints[c], joints[e]];
          for (let r = 0; r < 4; r++) {
            // (h4 to h1 stays; h1 to h2 and h3 to h4 turn alike, about h1 and h4; h2 to h3 is carried along - only where h1 to h2 and
            // h4 to h3 are the same as drawn, a parallelogram)
            const [h1, h2, h3, h4] = [four[r], four[(r + 1) % 4], four[(r + 2) % 4], four[(r + 3) % 4]];
            if (ownMath.hypot(pts[h2].x - pts[h1].x - (pts[h3].x - pts[h4].x), pts[h2].y - pts[h1].y - (pts[h3].y - pts[h4].y)) > 1e-6) continue;
            const side1 = between(h1, h2);
            const side2 = between(h3, h4);
            if ([...side1, ...side2].some(keep)) continue;
            const carried = [h2, ...between(h2, h3), h3];
            for (const sign of [-1, 1]) {
              let found: Point[] | null = null;
              for (let step = 1; step * OPEN_TURN_STEP <= OPEN_TURN_MOST + 1e-9; step++) {
                const by = (sign * step * OPEN_TURN_STEP * Math.PI) / 180;
                const to = turned(pts[h2], pts[h1], by);
                const o = pts.map((p) => ({ ...p }));
                for (const k of carried) o[k] = { x: pts[k].x + to.x - pts[h2].x, y: pts[k].y + to.y - pts[h2].y };
                for (const k of side1) o[k] = turned(pts[k], pts[h1], by);
                for (const k of side2) o[k] = turned(pts[k], pts[h4], by);
                if (ownMath.hypot(o[ti].x - o[tj].x, o[ti].y - o[tj].y) >= least - 1e-9) {
                  found = o;
                  break;
                }
              }
              if (!found || nearest(found) < least - 1e-6) continue;
              const angles = bondAngles(found);
              let cost = 0;
              for (const k of four) cost += 0.3 * ownMath.sq((angles[k] - 120) / 10) + OUTSIDE * Math.max(0, HINGE_LEAST - angles[k], angles[k] - HINGE_MOST);
              if (!best || cost < best.cost - 1e-9) best = { pts: found, cost };
            }
          }
        }
  return best?.pts ?? null;
}

/** The most an outline that touches itself is turned at its four joints to open it (`openedAtFour`), and the step it is tried in, in degrees. */
const OPEN_TURN_MOST = 30;
const OPEN_TURN_STEP = 0.25;

/** How many pairs of gaps an even ring is opened at (`outlinesOpenedTwice`), the cheapest first. */
const PAIRS_TRIED = 6;

/**
 * Outlines of an even ring whose held turns no lattice ring of its size keeps (a macrocycle holding the rings it runs through to their
 * shape: ringClasses `heldOutlines`): a lattice ring of n + 2 with a free atom put in at each of two gaps apart, those two taken out,
 * and each gap closed as an odd ring's one gap is (`closeAtFour`) - bending at its two atoms and at two more anywhere round, the runs
 * between those bends kept as they lay. An atom `hingeCost` gives Infinity never bends: an atom whose turn is held
 * keeps its angle. The cheapest few pairs of gaps, each on the few cheapest lattice rings; each gap closed at the bends that keep
 * their angles nearest 120 degrees, within 108 to 135 where they can; the rings reread as `rerank` does.
 */
export function outlinesOpenedTwice(n: number, costs: OutlineCosts, hingeCost: (i: number) => number, terms: OutlineTerms, count: number): Outline[] {
  const m = n + 2;
  const gapCost = (i: number) => hingeCost(i) + hingeCost((i + 1) % n);
  // (a gap across a bond whose two turns are free)
  const free = (i: number) => [false, true].every((h) => [false, true].every((x) => costs.pair(i, h, x) < 1000));
  const gaps = Array.from({ length: n }, (_, i) => i)
    .filter((i) => gapCost(i) < Infinity && free(i))
    .sort((p, q) => gapCost(p) - gapCost(q) || p - q);
  const apart = (p: number, q: number) => Math.min((p - q + n) % n, (q - p + n) % n);
  const pairs: [number, number][] = [];
  for (let i = 0; i < gaps.length; i++) for (let j = i + 1; j < gaps.length; j++) if (apart(gaps[i], gaps[j]) >= 4) pairs.push([Math.min(gaps[i], gaps[j]), Math.max(gaps[i], gaps[j])]);
  pairs.sort((p, q) => gapCost(p[0]) + gapCost(p[1]) - gapCost(q[0]) - gapCost(q[1]) || p[0] - q[0] || p[1] - q[1]);
  // (a gap closed at the two further bends, anywhere round, that keep the angles best: what each bend costs as a hinge, how far it
  // bends from 120 degrees and how far outside 108 to 135)
  const bendCost = (pts: readonly Point[], bent: Iterable<number>) => {
    const angles = bondAngles(pts);
    let c = 0;
    for (const h of bent) c += hingeCost(h) + 0.3 * ownMath.sq((angles[h] - 120) / 10) + OUTSIDE * Math.max(0, HINGE_LEAST - angles[h], angles[h] - HINGE_MOST);
    return c;
  };
  const closeGap = (pts: Point[], a: number, before: ReadonlySet<number>): { pts: Point[]; bent: Set<number>; cost: number } | null => {
    const b = (a + 1) % n;
    const may: number[] = [];
    for (let j = (b + 1) % n; j !== a; j = (j + 1) % n) if (hingeCost(j) < Infinity) may.push(j);
    let best: { pts: Point[]; bent: Set<number>; cost: number } | null = null;
    for (let i = 0; i < may.length; i++) {
      for (let j = i + 1; j < may.length; j++) {
        const closed = closeAtFour(pts, a, b, may[i], may[j]);
        if (!closed) continue;
        const bent = new Set([...before, a, b, may[i], may[j]]);
        const cost = bendCost(closed, bent);
        if (!best || cost < best.cost - 1e-9) best = { pts: closed, bent, cost };
      }
    }
    return best;
  };
  const closures: Outline[] = [];
  for (const [g1, g2] of pairs.slice(0, PAIRS_TRIED)) {
    // the ring two larger: atoms 0..g1, a free one, g1+1..g2, a free one, g2+1..n-1
    const orig = (j: number) => (j <= g1 ? j : j === g1 + 1 ? -1 : j <= g2 + 1 ? j - 1 : j === g2 + 2 ? -1 : j - 2);
    const big: OutlineCosts = {
      atom: (j, c) => (orig(j) < 0 ? 0 : costs.atom(orig(j), c)),
      pair: (j, p, q) => {
        const x = orig(j);
        const y = orig((j + 1) % m);
        return x < 0 || y < 0 ? 0 : costs.pair(x, p, q);
      },
    };
    const classes = [...terms.classes.slice(0, g1 + 1), -1, ...terms.classes.slice(g1 + 1, g2 + 1), -1, ...terms.classes.slice(g2 + 1)];
    const lattice = scored(latticeOutlines(m, big, terms.area, 12), { ...terms, classes })
      .slice(0, 4)
      .map(({ o }) => o);
    for (const o of lattice) {
      const pts = o.pts.filter((_, j) => orig(j) >= 0);
      const first = closeGap(pts, g1, new Set());
      const second = first && closeGap(first.pts, g2, first.bent);
      if (!first || !second) continue;
      const { pts: squared, onGrid } = squaredToGrid(second.pts, terms.level ?? []);
      const turned = cornersPointingOut(squared);
      const pointed = turned.reduce((c, x, i) => c + costs.atom(i, x) + costs.pair(i, x, turned[(i + 1) % n]), 0);
      closures.push({ pts: squared, convex: turned, cost: pointed + second.cost + OFF_GRID * onGrid.filter((x) => !x).length });
    }
  }
  return rerank(closures, terms, count);
}

/** Each atom of a closed ring's outline, whether it is a corner pointing out of the ring. */
function cornersPointingOut(pts: readonly Point[]): boolean[] {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += cross(pts[i], pts[(i + 1) % n]);
  return pts.map((q, i) => Math.sign(cross(sub(q, pts[(i - 1 + n) % n]), sub(pts[(i + 1) % n], q))) === Math.sign(area));
}

/** How many pairs of corners side by side both point into a ring, by each atom's turn (pointing out or not): the ring's dents. */
export function pairsIn(convex: readonly boolean[]): number {
  return convex.filter((c, i) => !c && !convex[(i + 1) % convex.length]).length;
}

/** Whether one list of numbers comes before another: the first of them that differ is the smaller. */
function comesBefore(p: readonly number[], q: readonly number[]): boolean {
  const k = p.findIndex((x, i) => x !== q[i]);
  return k >= 0 && p[k] < q[k];
}

/** What a closure costs for each ring bond it leaves off the lattice, for each degree a bend lies outside 108 to 135, and for how far each lies from 120, in tens of degrees, squared. */
const OFF_GRID = 1.5;
const OUTSIDE = 1;
const BENT = 0.3;
/** By how much more than the best closure found one must cost at least to be passed over unseen: more than a sum's rounding. */
const SURELY = 1e-6;
/** How far past 108 to 135 a bend may go where some closure keeps all four bends so near (an odd ring cannot keep all four within). */
const BEYOND = 8;
/** How near, in degrees, a bond lies to the grid to count as on it. */
const ON_GRID = 1.5;
/**
 * A closure whose narrowest bend lies within a degree of the narrowest one may (108 - `BEYOND`) is one four bends close only pressed
 * to their limit; a ring offered one is eased by a fifth bend, where five keep every angle within 108 to 135.
 */
const PRESSED = HINGE_LEAST - BEYOND + 1;
/** How near 108 to 135, in degrees, five bends count as within it (their closure is found to about a third of a degree). */
const WITHIN = 0.5;
/** How many lattice rings are closed at five bends where four close none without a dent but past `BEYOND` (`OutlineTerms.pairOut`). */
const EASED_MOST = 4;
/** How near, in bonds, the O of a C=O pointing in may come to an atom of the ring closed without a dent: nearer, the two are written into each other. */
const O_NEAR = 0.95;
/** Closures that must bend at least this many degrees outside 108 to 135 in all are not tried. */
const OUTSIDE_TRIED = 8;

/**
 * How many degrees, in all, the bends must lie outside 108 to 135 when their turns (+ a corner pointing out) sum to `sum`: the two
 * bends next to the gap may turn either way, the others (`held`: pointing out or not) keep their way. Each bend within the window
 * turns 45 to 72 degrees, so of the sums four bends of an odd ring need (odd multiples of 60) they reach only 180, four alike all at
 * 135 - and four at exactly 135 never close with bonds all of one length, so an odd ring bends at least one of four a little outside.
 * Five need an even multiple of 60, which five within the window reach in many ways (four pointing out and one in: 120 or 240).
 */
function outsideAtLeast(sum: number, ...held: boolean[]): number {
  let least = Infinity;
  for (const ab of [
    [true, true],
    [true, false],
    [false, false],
  ]) {
    const out = [...ab, ...held].filter((c) => c).length;
    const inn = 2 + held.length - out;
    const lo = out * 45 - inn * 72;
    const hi = out * 72 - inn * 45;
    least = Math.min(least, Math.max(0, lo - sum, sum - hi));
  }
  return least;
}

/**
 * What a closure's bends cost at least (`judged`), before it is worked out, by what their turns (+ a corner pointing out) sum to: the two
 * next to the gap turning either way, the others as `held` - how far they lie from 120 degrees in all shared alike among them, and
 * outside 108 to 135 no less than they must (`outsideAtLeast`).
 */
function bendsAtLeast(sum: number, held: readonly boolean[]): number {
  const own = held.reduce((s, c) => s + (c ? 60 : -60), 0);
  const off = Math.min(...[120, 0, -120].map((ab) => Math.abs(sum - own - ab)));
  return (BENT * off * off) / (100 * (2 + held.length)) + OUTSIDE * outsideAtLeast(sum, ...held);
}

/**
 * A closed ring turned so that most of its bonds lie on the 30-degree grid: the four rigid runs of a closure are each turned their
 * own way, and the largest set of them whose turns differ by whole steps of 30 degrees is set back on the grid - the bonds round
 * `level`'s atoms (where a tail leaves) back on the lattice's own directions (30 + 60k degrees, so that a zigzag laid on from there
 * runs level), else the most of them. `onGrid[i]`: bond i to i + 1 is on the grid; `onLattice[i]`: on the lattice's directions.
 */
function squaredToGrid(ps: readonly Point[], level: readonly number[]): { pts: Point[]; onGrid: boolean[]; onLattice: boolean[] } {
  const n = ps.length;
  // (how far each bond is turned from the lattice's directions, 30 + 60k: -30 to 30)
  const off = ps.map((p, i) => {
    const d = (ownMath.atan2(ps[(i + 1) % n].y - p.y, ps[(i + 1) % n].x - p.x) * 180) / Math.PI;
    return ((((d - 30) % 60) + 90) % 60) - 30;
  });
  const alike = (u: number, v: number, step: number) => Math.abs(((((u - v) % step) + step + step / 2) % step) - step / 2) < ON_GRID;
  let most = -1;
  let kind = 0;
  for (const u of off) {
    const k = off.filter((v) => alike(u, v, 30)).length;
    if (k > most) [most, kind] = [k, u];
  }
  const inKind = (j: number) => alike(off[j], kind, 30);
  const atLevel = level.flatMap((i) => [i, (i - 1 + n) % n]).filter(inKind);
  const pool = atLevel.length ? atLevel : off.map((_, j) => j).filter(inKind);
  let turnBy = off[pool[0]];
  let mostAlike = -1;
  for (const j of pool) {
    const k = pool.filter((m) => alike(off[m], off[j], 60)).length;
    if (k > mostAlike) [mostAlike, turnBy] = [k, off[j]];
  }
  const [c, s] = [ownMath.cos((-turnBy * Math.PI) / 180), ownMath.sin((-turnBy * Math.PI) / 180)];
  return {
    pts: ps.map((p) => ({ x: c * p.x - s * p.y, y: s * p.x + c * p.y })),
    onGrid: off.map((v) => alike(v, turnBy, 30)),
    onLattice: off.map((v) => alike(v, turnBy, 60)),
  };
}

/**
 * Outlines of an odd ring (`n` atoms): a lattice ring of n + 1 with a free atom put in after the ring's atom `gap`, that atom taken
 * out, and the ring closed bending at four atoms (`closeAtFour`) - `gap`, the next, and any two more further round that `hingeCost`
 * allows (a proline's N and alpha carbon, a bare atom, a C=O's carbon; never a substituted alpha carbon). Of the ways to close each
 * lattice ring, the one taken leaves the fewest of the ring's bonds off the grid once its four rigid runs are set so that the most of
 * them lie on it (`squaredToGrid`), the hinges' cost, how far they bend from 120 degrees and how far outside 108 to 135 added - four
 * bends can never all lie within (`outsideAtLeast`), so where some closure keeps each within `BEYOND` degrees of it, only such are
 * taken. Never across a bond whose two turns are held together (a double bond's cis or trans); a gap across a ring fused on keeps
 * both its atoms pointing out. Each closure tried on the few cheapest lattice rings at each of up to three gaps; the closures reread
 * as `rerank` does. Where some closures keep each atom of `terms.level` off the hinges with both its ring bonds on the lattice's own
 * directions, only those are offered: a tail laid on from such an atom lies on the lattice too; and of those, set widest, the ones
 * whose tail leaves sideways first. Where those offered include one whose four bends close it only pressed (`PRESSED`), each
 * lattice ring offered is closed at five atoms instead (`closeAtFive`) wherever five keep every angle within 108 to 135 and a
 * tail's atom where four kept it, and one still pressed is left out where another offered, not pressed, points the ring's groups
 * out as well. Rings four bends close short of that keep their four, and so does one whose five would turn a group in.
 *
 * Asked for with the pair pointing out (`terms.pairOut`), the ring is read as closed - either atom beside the free one may turn over in
 * closing - and the closures are taken in this order, each only among those alike in all before it: the fewest held turns broken; the
 * least of its groups pointing in, a C=O apart (`terms.stiff`); no two corners side by side pointing in; the tail on the lattice;
 * each bend within `BEYOND` of 108 to 135; the fewest C=O whose O, a bond out, comes nearer than `O_NEAR` to an atom of the ring, as
 * one written into an N-H across it; the fewest C=O pointing in; and then what they cost. A gap decides where the pair can stand, so
 * each is tried. Five bends, to 135 and `BEYOND` too, only where no four close it so within that. None is offered where the best still
 * breaks a held turn or has a dent: a ring too crowded with groups to do without (eleven residues, each with a side chain).
 */
export function oddOutlines(n: number, costs: OutlineCosts, hingeCost: (i: number) => number, terms: OutlineTerms, count: number): Outline[] {
  // (a bond whose turns are free; held pointing out at both ends - a ring fused on it; or held otherwise)
  const held = (i: number) => {
    const m = [false, true].map((h) => [false, true].map((x) => costs.pair(i, h, x) >= 1000));
    if (!m[0][0] && !m[0][1] && !m[1][0] && !m[1][1]) return "free";
    if (m[0][0] && m[0][1] && m[1][0] && !m[1][1]) return "out";
    return "held";
  };
  const gapCost = (i: number) => hingeCost(i) + hingeCost((i + 1) % n);
  const gaps: number[] = [];
  for (let i = 0; i < n; i++) if (gapCost(i) < Infinity && held(i) !== "held") gaps.push(i);
  gaps.sort((p, q) => gapCost(p) - gapCost(q) || p - q);
  // (a few gaps, apart from each other - every one where the pair is to point out: the gap decides where it stands)
  const { pairOut } = terms;
  const every = pairOut || terms.everyGap;
  const chosen: number[] = every ? gaps : [];
  for (const g of every ? [] : gaps) {
    if (chosen.length === 3) break;
    if (chosen.some((c) => Math.min((g - c + n) % n, (c - g + n) % n) < 3)) continue;
    chosen.push(g);
  }
  type Closure = Outline & { level: boolean; within: boolean; narrowest: number; order: number[] };
  const groupIn = (i: number) => (terms.stiff?.[i] ? 0 : costs.atom(i, false));
  // (what each atom's turn, and each two neighbours', cost together)
  const turnsCost = (turned: readonly boolean[]) => turned.reduce((s, c, i) => s + costs.atom(i, c) + costs.pair(i, c, turned[(i + 1) % n]), 0);
  // (the order closures are taken in before their cost: how many held turns one breaks, what its groups pointing in cost, a C=O apart,
  // its pairs of corners side by side pointing in, the tail, the bends, how many of its O come near the ring, and how many of its C=O
  // point in)
  const carbonylsIn = (turned: readonly boolean[]) => turned.map((c, i) => !c && !!terms.stiff?.[i]);
  const orderOf = (turned: readonly boolean[], level: boolean, within: boolean, near: number) => {
    const kept = [Number(!level), Number(!within)];
    if (!pairOut) return kept;
    const broken = turned.filter((c, i) => costs.pair(i, c, turned[(i + 1) % n]) >= 1000).length;
    const groupsIn = turned.reduce((s, c, i) => s + (c ? 0 : groupIn(i)), 0);
    return [broken, groupsIn, pairsIn(turned), ...kept, near, carbonylsIn(turned).filter(Boolean).length];
  };
  const better = (x: Closure, than: Closure | null) => !than || comesBefore([...x.order, x.cost], [...than.order, than.cost]);
  // (each atom's turn in a lattice ring, +60 a corner pointing out: the bends taken turn by what theirs and the free atom's sum to)
  const turn = (c: boolean) => (c ? 60 : -60);
  // (each lattice ring tried: with the free atom taken out, the two atoms it stood between, and their turns and its)
  const tries: { o: Outline; pts: Point[]; convex: boolean[]; a: number; b: number; owed: number }[] = [];
  for (const gap of chosen) {
    // the ring one larger: atoms 0..gap, the free one, gap+1..n-1
    const orig = (j: number) => (j <= gap ? j : j === gap + 1 ? -1 : j - 1);
    const pinned = held(gap) === "out";
    const big: OutlineCosts = {
      atom: (j, c) => {
        const i = orig(j);
        if (i < 0) return 0;
        return costs.atom(i, c) + (pinned && !c && (i === gap || i === (gap + 1) % n) ? 1000 : 0) + (pairOut && !c && groupIn(i) > 0 ? 1000 : 0);
      },
      pair: (j, p, q) => {
        const x = orig(j);
        const y = orig((j + 1) % (n + 1));
        return x < 0 || y < 0 ? 0 : costs.pair(x, p, q) + (pairOut && !p && !q ? 1000 : 0);
      },
      place: costs.place && ((j, at) => (orig(j) < 0 ? 0 : costs.place!(orig(j), at))),
    };
    const lattice = scored(latticeOutlines(n + 1, big, terms.area, 12), { ...terms, classes: [...terms.classes.slice(0, gap + 1), -1, ...terms.classes.slice(gap + 1)] })
      .slice(0, 4)
      .map(({ o }) => o);
    for (const o of lattice) {
      const convex = o.convex.filter((_, j) => orig(j) >= 0);
      const [a, b] = [gap, (gap + 1) % n];
      tries.push({ o, pts: o.pts.filter((_, j) => orig(j) >= 0), convex, a, b, owed: turn(o.convex[gap + 1]) + turn(convex[a]) + turn(convex[b]) });
    }
  }
  // (what a ring costs as closed: each atom's turn, less its area)
  const asClosed = (closed: readonly Point[], turned: readonly boolean[]) => {
    const area = Math.abs(closed.reduce((s, p, i) => s + cross(p, closed[(i + 1) % n]), 0)) / 2 / ((n * n) / (4 * Math.PI));
    return turnsCost(turned) - terms.area * area;
  };
  const judged = ({ o, convex }: (typeof tries)[number], closed: Point[], hinges: number[], best: Closure | null): Closure | null => {
    const angles = anglesAt(closed, hinges);
    let bent = 0;
    let outside = 0;
    for (const angle of angles) {
      bent += ownMath.sq((angle - 120) / 10);
      outside += Math.max(0, HINGE_LEAST - angle, angle - HINGE_MOST);
    }
    // (its bonds are not looked at where its bends alone cost more than the best)
    if (!pairOut && best?.level && best.within && o.cost + hinges.reduce((s, i) => s + hingeCost(i), 0) + BENT * bent + OUTSIDE * outside > best.cost + SURELY) return null;
    const { pts: squared, onGrid, onLattice } = squaredToGrid(closed, terms.level ?? []);
    const offGrid = onGrid.filter((x) => !x).length;
    // (either atom beside the free one may turn over in closing: where the pair is to point out, the ring is read as closed)
    const turned = pairOut ? cornersPointingOut(closed) : convex;
    // (an atom where a tail leaves keeps both its ring bonds on the lattice, so the tail laid on from it lies on the lattice too)
    const level = (terms.level ?? []).every((i) => !hinges.includes(i) && onLattice[i] && onLattice[(i - 1 + n) % n]);
    const within = angles.every((angle) => angle >= HINGE_LEAST - BEYOND && angle <= HINGE_MOST + BEYOND);
    return {
      pts: squared,
      convex: turned,
      cost: (pairOut ? asClosed(closed, turned) : o.cost) + hinges.reduce((s, i) => s + hingeCost(i), 0) + BENT * bent + OFF_GRID * offGrid + OUTSIDE * outside,
      level,
      within,
      order: orderOf(turned, level, within, pairOut ? pocketed(closed, carbonylsIn(turned), O_NEAR) : 0),
      narrowest: Math.min(...angles),
    };
  };
  // (the hinges that may bend, in order from just past b round to just before a)
  const bendable = (t: (typeof tries)[number]) => {
    const out: number[] = [];
    for (let j = (t.b + 1) % n; j !== t.a; j = (j + 1) % n) if (hingeCost(j) < Infinity) out.push(j);
    return out;
  };
  // (the least a lattice ring can come to where the pair is to point out, before it is closed at `more` than the two atoms beside the
  // free one: only those two may turn over, and no ring is wider than a circle)
  const atLeast = ({ convex, a, b }: (typeof tries)[number], more: readonly number[] = []) => {
    const level = !(terms.level ?? []).some((i) => i === a || i === b || more.includes(i));
    const bends = [a, b, ...more].reduce((s, i) => s + hingeCost(i), 0) - terms.area;
    let least: number[] | null = null;
    for (const p of [true, false]) {
      for (const q of [true, false]) {
        const turned = convex.map((c, i) => (i === a ? p : i === b ? q : c));
        const x = [...orderOf(turned, level, true, 0), turnsCost(turned) + bends];
        if (!least || comesBefore(x, least)) least = x;
      }
    }
    return least!;
  };
  // (the ways of bending a lattice ring at so many hinges beside the two atoms next to the free one, none that must bend more than
  // `outside` degrees past 108 to 135: what each costs at least by its hinges - a ring as closed no less than its area takes off -
  // and by its hinges and bends, whatever way it closes)
  type Bending = { h: number[]; hinges: number; least: number };
  const bendings = (t: (typeof tries)[number], count: number, outside: number): Bending[] => {
    const may = bendable(t);
    const all: Bending[] = [];
    const add = (h: number[], from: number) => {
      if (h.length < count) {
        for (let i = from; i < may.length; i++) add([...h, may[i]], i + 1);
        return;
      }
      const sum = t.owed + h.reduce((s, x) => s + turn(t.convex[x]), 0);
      const out = h.map((x) => t.convex[x]);
      if (outsideAtLeast(sum, ...out) > outside) return;
      const hinges = (pairOut ? -terms.area : t.o.cost) + [t.a, t.b, ...h].reduce((s, x) => s + hingeCost(x), 0);
      all.push({ h, hinges, least: hinges + bendsAtLeast(sum, out) });
    };
    add([], 0);
    return all;
  };
  // (of ways of bending in the order ties go by, the best closure: the cheapest at least tried first, and none once they cost at least
  // more than one found that is level and within; `most`, more than which it may not cost at all)
  const cheapestOf = (ways: readonly Bending[], most: number, close: (h: number[], best: Closure | null) => Closure | null): Closure | null => {
    let best: { c: Closure; rank: number } | null = null;
    const inTurn = ways.map((way, rank) => ({ way, rank })).sort((p, q) => p.way.least - q.way.least);
    for (const { way, rank } of inTurn) {
      if (way.least > Math.min(most, best?.c.level && best.c.within ? best.c.cost : Infinity) + SURELY) break;
      const c = close(way.h, best?.c ?? null);
      if (c && (!best || better(c, best.c) || (rank < best.rank && !better(best.c, c)))) best = { c, rank };
    }
    return best?.c ?? null;
  };
  // (what a closure's bends and bonds off the lattice may cost for it to be better than the best)
  const roomBelow = (best: Closure | null, { o, a, b }: (typeof tries)[number], h: readonly number[]) =>
    !pairOut && best?.level && best.within ? best.cost - o.cost - [a, b, ...h].reduce((s, x) => s + hingeCost(x), 0) + SURELY : Infinity;
  const byFour = (t: (typeof tries)[number], most = Infinity): Closure | null => {
    const { pts, a, b } = t;
    const close = (h: number[], best: Closure | null) => {
      const closed = closeAtFour(pts, a, b, h[0], h[1], roomBelow(best, t, h));
      return closed && judged(t, closed, [a, b, ...h], best);
    };
    const ways = bendings(t, 2, OUTSIDE_TRIED);
    if (!pairOut) return cheapestOf(ways, most, close);
    let best: Closure | null = null;
    for (const { h } of ways) {
      if (best && !comesBefore(atLeast(t, h), [...best.order, best.cost])) continue;
      const c = close(h, null);
      if (c && better(c, best)) best = c;
    }
    return best;
  };
  // (five bends, every angle within 108 to 135 - to `fiveMost` where the pair is to point out - a tail's atom kept on the lattice where
  // four kept it; the cheapest hinges tried first, and none once what they alone cost is as much as a closure found that is level and
  // within)
  const fiveMost = pairOut ? HINGE_MOST + BEYOND : HINGE_MOST;
  const byFive = (t: (typeof tries)[number], four: Closure, most: readonly number[] = []): Closure | null => {
    const { pts, a, b } = t;
    const close = (h: number[], best: Closure | null) => {
      const closed = closeAtFive(pts, a, b, h[0], h[1], h[2], roomBelow(best, t, h));
      if (!closed || anglesAt(closed, [a, b, ...h]).some((angle) => angle < HINGE_LEAST - WITHIN || angle > fiveMost + WITHIN)) return null;
      const c = judged(t, closed, [a, b, ...h], best);
      return c && (c.level || !four.level) ? c : null;
    };
    const ways = bendings(t, 3, 5 * (fiveMost - HINGE_MOST)).sort((p, q) => p.hinges - q.hinges);
    if (!pairOut) return cheapestOf(ways, Infinity, close);
    let best: Closure | null = null;
    for (const { h, hinges } of ways) {
      if (best?.level && best.within && hinges >= best.cost) break;
      if (!comesBefore(atLeast(t, h), best ? [...best.order, best.cost] : most)) continue;
      const c = close(h, null);
      if (c && better(c, best)) best = c;
    }
    return best;
  };
  const offered = (out: Closure[]): Outline[] => {
    const first = out.reduce<Closure | null>((b, o) => (b && !comesBefore(o.order, b.order) ? b : o), null);
    const kept = out.filter((o) => !comesBefore(first!.order, o.order));
    // (and of those, set widest, the ones a tail leaves sideways first - its first bond within 30 degrees of level - so that the zigzag
    // laid on from it runs level beside the ring, not up or down from it)
    const ranked = rerank(kept.map(({ pts, convex, cost }) => ({ pts, convex, cost })), terms, kept.length);
    const sideways = (o: Outline) =>
      (terms.level ?? []).every((i) => {
        const [p, q, r] = [o.pts[(i - 1 + n) % n], o.pts[i], o.pts[(i + 1) % n]];
        const away = { x: 2 * q.x - p.x - r.x, y: 2 * q.y - p.y - r.y };
        return Math.abs(away.y) <= ownMath.hypot(away.x, away.y) * ownMath.sin(Math.PI / 6) + 1e-6;
      });
    return [...ranked.filter(sideways), ...ranked.filter((o) => !sideways(o))].slice(0, count);
  };
  if (pairOut) {
    // (a ring is no use that breaks a held turn or has a dent; the likeliest closed first, and none that can neither come as far as the
    // best closed so far nor, where that one bends past the limits, be bent at five instead)
    const useless = (order: readonly number[]) => order[0] > 0 || order[2] > 0;
    const all: { c: Closure; k: number }[] = [];
    let best: Closure | null = null;
    const likeliest = tries.map((t, k) => ({ k, least: atLeast(t) })).sort((p, q) => (comesBefore(p.least, q.least) ? -1 : comesBefore(q.least, p.least) ? 1 : p.k - q.k));
    for (const { k, least } of likeliest) {
      if (best) {
        const settled = best.order.slice(0, best.level && best.within ? 7 : 3);
        if (comesBefore(settled, least.slice(0, settled.length))) continue;
        if (useless(least) && !comesBefore(least.slice(0, 3), best.order.slice(0, 3))) continue;
      }
      const c = byFour(tries[k]);
      if (!c) continue;
      all.push({ c, k });
      if (better(c, best)) best = c;
    }
    if (!best || useless(best.order)) return [];
    all.sort((p, q) => p.k - q.k);
    if (best.within) return offered(all.map(({ c }) => c));
    // (no four bends keep it within: five tried on the rings as good as the best in all that comes before)
    const [, groups] = best.order;
    const alike = all.filter(({ c }) => !useless(c.order) && c.order[1] === groups);
    alike.sort((p, q) => p.c.order[5] - q.c.order[5] || p.c.order[6] - q.c.order[6] || p.c.cost - q.c.cost);
    const fives: Closure[] = [];
    for (const { c, k } of alike.slice(0, EASED_MOST)) {
      if (fives.some((x) => x.level && x.within && comesBefore(x.order, atLeast(tries[k]).slice(0, 7)))) continue;
      const five = byFive(tries[k], c, best.order);
      if (five) fives.push(five);
    }
    return offered([...all.map(({ c }) => c), ...fives]);
  }
  // (the likeliest lattice rings closed first, and none that can come to no more than a place past the last offered: what a closure
  // scores is its cost and more, less at most the symmetry it keeps)
  const four = tries.map((): Closure | null => null);
  const likeliest = tries.map((t, k) => ({ k, least: t.o.cost + hingeCost(t.a) + hingeCost(t.b) })).sort((p, q) => p.least - q.least);
  const scores = new Map<string, number>();
  for (const { k, least } of likeliest) {
    const last = [...scores.values()].sort((p, q) => p - q)[count - 1] ?? Infinity;
    if (least > last + terms.symmetry + SURELY) break;
    const c = (four[k] = byFour(tries[k], last + terms.symmetry));
    if (c?.level && c.within) scores.set(closedAs(c), Math.min(scores.get(closedAs(c)) ?? Infinity, scored([c], terms)[0].score));
  }
  const first = offered(four.filter((c): c is Closure => c !== null));
  if (!first.some((o) => Math.min(...bondAngles(o.pts)) < PRESSED)) return first;
  // (a ring offered a closure that four bends close only pressed to the narrowest they may: each lattice ring offered - no other,
  // so the atoms that point out stay those four bends chose - closed by five bends instead where five keep every angle within 108
  // to 135; and one still pressed left out where another offered, not pressed, points the ring's groups out as well - what its
  // atoms cost pointing the way they do no more - so that easing a bend never turns a group or a C=O's O into the ring)
  const picked = first.map((o) => tries.findIndex((t) => t.convex === o.convex));
  const five = picked.map((k) => byFive(tries[k], four[k]!) ?? four[k]!);
  const pointed = (c: Closure) => c.convex.reduce((s, x, i) => s + costs.atom(i, x), 0);
  const eased = five.filter((c) => c.narrowest >= PRESSED || !five.some((d) => d.narrowest >= PRESSED && pointed(d) <= pointed(c) + 1e-9));
  return offered(eased);
}
