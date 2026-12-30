/**
 * How a symmetric molecule is first turned, so that no atom of it hides another (docs/WORKFLOWS.md, docs/FILE-IO.md;
 * ./align3d `principalTurn`, which asks it for a molecule whose spread is alike two or three ways). One rule: its axis
 * of symmetry is tipped `TIP` towards the viewer, and it is turned about that axis to where the two atoms seen nearest
 * each other are farthest apart. Of places alone, about their centre; no element, no bond.
 */

export type Vec = readonly number[];
/** How a molecule is seen: what lies across the page to the right, and what up it. */
export type Seen = [right: number[], up: number[]];

/**
 * How far a molecule's axis is tipped towards the viewer, in degrees: enough that an atom straight behind another comes
 * out from behind it, little enough that what stands is seen standing. Measured between 12 and 15.5 over ideal cages and
 * tops: at 14 the nearest two atoms are farthest apart in the worst of them, and the best view is best by a clear way.
 */
export const TIP = 14;
/** Seen nearer each other than this, in angstroms, one atom hides another: about the radius of a ball in balls and sticks. */
export const HIDDEN = 0.3;
/** Of more atoms than this no turn shows every one apart, and none is looked for. */
export const LOOKED_FOR = 120;
/** How far from an atom's place another may come by a turn to be taken for it, in angstroms: a calculated geometry's symmetry is never exact. */
const SAME_PLACE = 0.2;
/** Two views whose nearest atoms are as far apart to this, in angstroms, part them alike, and the lowest-numbered atom chooses: more than a geometry's noise makes of equal ones. */
const AS_GOOD = 0.02;
/** Two choices along which an atom lies as far to this, in angstroms, are alike by it, and the next atom chooses: more than a geometry's noise moves it, less than two views differ by. */
const AS_FAR = 0.02;
/** The most-fold axis looked for. */
const FOLDS = 8;

export const dot = (p: Vec, q: Vec) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
export const norm = (p: Vec) => Math.sqrt(dot(p, p));
export const unit = (p: Vec) => {
  const l = norm(p) || 1;
  return p.map((v) => v / l);
};
export const without = (p: Vec, along: Vec) => {
  const k = dot(p, along);
  return p.map((v, i) => v - k * along[i]);
};
export const cross = (p: Vec, q: Vec) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const apart = (p: Vec, q: Vec) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

/**
 * One alike all three ways (adamantane, cubane, methane, SF6, C60): stood up on its axis of highest order - methane on
 * three of its H, a cube on a face - its broader end below, seen from a little above. None where it has no axis of order
 * three or more, alike by chance: the best of its many views is not sure to be the same one twice, with a geometry's noise.
 */
export function standing(d: readonly Vec[], off: number): Seen | undefined {
  if (d.length > LOOKED_FOR) return undefined;
  const axes = highestAxes(d, off);
  if (!axes.length) return undefined;
  const leans = axes.map((u) => lean(d, u));
  const most = Math.max(...leans);
  return turnedClear(d, lowestFirst(d, axes.filter((_, k) => leans[k] >= most - 0.02), (u) => u), TIP, off).seen;
}

/** Which end of the axis `u` is the broader: above 0 the lower one, few atoms far out above and many near in below; about 0 where the two are alike. */
const lean = (d: readonly Vec[], u: Vec) => d.reduce((s, p) => s + dot(p, u) ** 3, 0) / d.reduce((s, p) => s + norm(p) ** 3, 0);

/**
 * One alike across a plane, seen along its axis (`now`): left so where no atom hides another (benzene, S8); else tipped
 * from it (cyclopropane, a hoop of phenylenes); else, where that is not enough, stood up on the axis, as a chair of
 * cyclohexane is drawn. None where neither shows every atom apart, or where it is no symmetric top.
 */
export function facing(d: readonly Vec[], now: Seen, off: number): Seen | undefined {
  const axis = cross(...now);
  if (isApart(d, now) || !isTop(d, axis)) return undefined;
  const tipped = turnedClear(d, axis, 90 - TIP, off);
  if (tipped.gap >= HIDDEN) return tipped.seen;
  const stood = turnedClear(d, lean(d, axis) < -0.02 ? axis.map((v) => -v) : axis, TIP, off);
  return stood.gap >= HIDDEN ? stood.seen : undefined;
}

/** One alike about its longest extent, which lies across the page (`now`: ethane, ferrocene): left so where no atom hides another; else that axis tipped, its right end the nearer. None as in `facing`. */
export function lying(d: readonly Vec[], now: Seen, off: number): Seen | undefined {
  if (isApart(d, now) || !isTop(d, now[0])) return undefined;
  const { seen, gap } = turnedClear(d, now[0], TIP, off);
  // (as stood up, turned a quarter on the page: its top to the right)
  return gap >= HIDDEN ? [seen[1], seen[0].map((v) => -v)] : undefined;
}

/** Whether every atom is seen apart from every other; not asked of too many. */
function isApart(d: readonly Vec[], [right, up]: Seen): boolean {
  if (d.length > LOOKED_FOR) return true;
  const at = d.map((p) => [dot(p, right), dot(p, up)]);
  return at.every((p, i) => at.every((q, j) => j >= i || Math.hypot(p[0] - q[0], p[1] - q[1]) >= HIDDEN));
}

/**
 * The view with the axis `u` upright on the page, tipped by `tip` degrees towards the viewer, turned about it to where
 * the two atoms seen nearest each other are farthest apart; and how far that is. Two atoms one along the axis from the
 * other are not asked of: no turn about it parts them more. Of views as good, the one with the lowest-numbered atom
 * nearest the viewer.
 */
function turnedClear(d: readonly Vec[], u: Vec, tip: number, off: number): { seen: Seen; gap: number } {
  const e = unit(d.map((p) => without(p, u)).find((q) => norm(q) > off) ?? without(Math.abs(u[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], u));
  const f = cross(u, e);
  const sin = Math.sin((tip * Math.PI) / 180);
  const cos = Math.cos((tip * Math.PI) / 180);
  // (every pair as it lies about the axis: across it both ways, and along it)
  const pairs: number[] = [];
  let along = Infinity;
  for (let i = 0; i < d.length; i++) {
    for (let j = 0; j < i; j++) {
      const p = [d[i][0] - d[j][0], d[i][1] - d[j][1], d[i][2] - d[j][2]];
      const x = dot(p, e), y = dot(p, f), z = cos * dot(p, u);
      if (Math.hypot(x, y) > off) pairs.push(x, y, z);
      else along = Math.min(along, Math.abs(z));
    }
  }
  const all = Float64Array.from(pairs);
  /** How far apart the nearest two are seen at `turn` degrees; or, once nearer than `enough`, only that. */
  const gapAt = (turn: number, enough = 0) => {
    const c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180);
    const least = enough * enough;
    let near = Infinity;
    for (let k = 0; k < all.length; k += 3) {
      const across = c * all[k] - s * all[k + 1];
      const up = all[k + 2] + sin * (s * all[k] + c * all[k + 1]);
      const g = across * across + up * up;
      if (g < near && (near = g) < least) break;
    }
    return Math.sqrt(near);
  };
  // (degree by degree all the way round; then each crest that may be the highest, to its top)
  const round: number[] = [];
  let best = 0;
  for (let k = 0; k < 360; k++) best = Math.max(best, (round[k] = gapAt(k, best - 0.05)));
  const crests = round.flatMap((g, k) => (g >= best - 0.05 && g >= round[(k + 359) % 360] && g >= round[(k + 1) % 360] ? [crestNear(gapAt, k)] : []));
  const top = Math.max(...crests.map((c) => c.gap));
  const views = crests.filter((c) => c.gap >= top - AS_GOOD).map((c): Seen => {
    const co = Math.cos((c.turn * Math.PI) / 180), si = Math.sin((c.turn * Math.PI) / 180);
    return [e.map((v, i) => co * v - si * f[i]), u.map((v, i) => cos * v + sin * (si * e[i] + co * f[i]))];
  });
  return { seen: lowestFirst(d, views, (v) => cross(...v)), gap: Math.min(top, along) };
}

/** The top of the crest within a degree of `k`, by thirds. */
function crestNear(gapAt: (turn: number) => number, k: number): { turn: number; gap: number } {
  let a = k - 1, b = k + 1;
  for (let i = 0; i < 9; i++) {
    const l = a + (b - a) / 3, r = b - (b - a) / 3;
    if (gapAt(l) < gapAt(r)) a = l;
    else b = r;
  }
  const turn = (a + b) / 2;
  return { turn, gap: gapAt(turn) };
}

/** Of choices as good, the one whose direction the lowest-numbered atom lies farthest along; where that is alike, the next. */
function lowestFirst<C>(d: readonly Vec[], choices: readonly C[], direction: (c: C) => Vec): C {
  let left = choices;
  for (let i = 0; i < d.length && left.length > 1; i++) {
    const far = left.map((c) => dot(d[i], direction(c)));
    const most = Math.max(...far);
    left = left.filter((_, k) => far[k] >= most - AS_FAR);
  }
  return left[0];
}

/** Whether turning about the axis `u` by a part of a round, a third or less - or that and reflecting across it, as allene's ends - lays the atoms on one another: a symmetric top, not one alike by chance. */
function isTop(d: readonly Vec[], u: Vec): boolean {
  for (let k = 3; k <= FOLDS; k++) if (laidOver(d, u, k, 1) || laidOver(d, u, k, -1)) return true;
  return false;
}

/** The axis `u` set right by the atoms, where a `k`-th of a round about it (then, for `way` -1, a reflection across it) lays every atom on one's place. */
function laidOver(d: readonly Vec[], u: Vec, k: number, way: 1 | -1): number[] | undefined {
  const c = Math.cos((2 * Math.PI) / k), s = Math.sin((2 * Math.PI) / k);
  const sum = [0, 0, 0];
  for (const p of d) {
    const h = dot(p, u), n = cross(u, p);
    const to = p.map((v, i) => c * (v - h * u[i]) + s * n[i] + way * h * u[i]);
    const on = d.find((q) => apart(q, to) < SAME_PLACE);
    if (!on) return undefined;
    cross(p, on).forEach((v, i) => (sum[i] += v));
  }
  return norm(sum) > 1e-6 ? unit(sum) : [...u];
}

/**
 * The axes of symmetry of the highest order, three or more, each both ways round; none where there is none. An axis the
 * first atom is off carries it round a ring of its like, so three of them in a row give the axis; one it is on is the
 * line through it. (Of a molecule alike all three ways by its symmetry no atom is on every axis of a kind.)
 */
function highestAxes(d: readonly Vec[], off: number): number[][] {
  const first = d.find((p) => norm(p) > off);
  if (!first) return [];
  let order = 3;
  let axes: number[][] = [];
  const take = (u: Vec, k: number) => {
    if (k < order || (k === order && axes.some((a) => Math.abs(dot(a, u)) > 0.99))) return;
    const by = laidOver(d, u, k, 1);
    if (!by) return;
    if (k > order) axes = [];
    order = k;
    axes.push(by, by.map((v) => -v));
  };
  for (let k = FOLDS; k >= 3; k--) take(unit(first), k);
  const like = d.filter((p) => p !== first && Math.abs(norm(p) - norm(first)) < SAME_PLACE);
  for (const b of like) {
    for (const c of like) {
      if (c === b || Math.abs(apart(first, b) - apart(b, c)) > SAME_PLACE) continue;
      const n = cross(b.map((v, i) => v - first[i]), c.map((v, i) => v - b[i]));
      if (norm(n) < 1e-3) continue;
      const u = unit(n);
      const p = without(first, u), q = without(b, u);
      const part = Math.acos(Math.max(-1, Math.min(1, dot(p, q) / (norm(p) * norm(q) || 1))));
      const k = Math.round((2 * Math.PI) / part);
      if (k >= 3 && k <= FOLDS) take(u, k);
    }
  }
  return axes;
}
