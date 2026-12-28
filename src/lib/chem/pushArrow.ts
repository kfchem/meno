import { bondFraction, type DrawingStyle } from "./style";

/**
 * How an electron-pushing arrow is drawn (docs/EDITOR-2D.md,
 * *Electron-pushing arrows*): a curve from a lone pair, a bond or an atom
 * to an atom, a bond or the gap where a bond forms, its head full (a pair of
 * electrons) or half, a fishhook (one), and a lone pair's two dots at its
 * tail - as outlines and dots, so that the canvas, an SVG and an EMF draw
 * the same arrow.
 *
 * Unbent, Meno lays the curve as a chemist draws it by hand: it leaves a
 * lone pair the way the pair points, or a bond from beside its middle, and
 * comes onto an atom from the side the new bond forms - straight in from
 * behind where the atom loses a bond as it gains one, as in an SN2 - rising
 * off its tail and coming down onto its head, round the structure rather
 * than across its bonds and labels. A short one, from a bond to its own
 * atom or a lone pair to the bond beside it, is a small curl beside the
 * bond. Bent by hand, the curve is a quadratic one whose control point is
 * held in the frame of the line between its ends (`PushBend`), so that it
 * bends the same way however the structure is moved or turned.
 */

type P = { x: number; y: number };

/**
 * An end as the drawing has it: an atom - where it is (the letter of a label
 * standing alone that gives the pair, `label` then where that label is set), how far round it its
 * label (or its bare vertex) keeps clear in a direction, whether a lone pair
 * is drawn there, or else the mark it leaves from (its negative charge's,
 * its radical's: the mark's middle and how far it reaches), which way its
 * bonds leave it, and which way any bond it loses leaves it - a bond, by where its atoms are, the side of it away from
 * the rest of its structure, the middle of its line as drawn (shortened
 * where a label stands at an end) and how far its lines reach either side
 * of its axis (`left` of the way from its first atom to its second) - or two
 * atoms with a gap between them.
 */
export type PushEndAt =
  | { atom: P; label?: P; clear: (toward: P) => number; pair?: boolean; mark?: { c: P; r: number }; bonds?: readonly P[]; losing?: readonly P[] }
  | { bond: readonly [P, P]; outside?: P; middle?: P; reach?: { left: number; right: number } }
  | { gap: readonly [P, P] };

/** What an arrow keeps clear of where it can: the lines of the bonds, the boxes of the labels, the atoms - and other arrows, by points along them. */
export type PushScene = {
  segments: readonly (readonly [P, P])[];
  /** Of `segments`, the bonds drawn as wedges and hashes: wide ink, crossed only where crossing a plain bond would not do. */
  wedges?: readonly (readonly [P, P])[];
  /** Each label's box, and the atom it is on. */
  boxes: readonly { min: P; max: P; at?: P }[];
  atoms: readonly P[];
  arrows?: readonly P[];
};

/** Where the curve's control point is, in the frame of the line between its ends: `along` it from its start, a share of its length, and `out` to its left, likewise. */
export type PushBend = { along: number; out: number };

/** An electron-pushing arrow's measures, in the drawing's units. */
export type PushMeasures = {
  thickness: number;
  headLength: number;
  headWidth: number;
  /** How far the back of the head is drawn in toward its point, a share of its length. */
  headInset: number;
  /** Whether its tail is round, as every end is in a style with round ends. */
  round: boolean;
  bondLength: number;
};

/** The measures `style` gives an electron-pushing arrow, with a bond `bondLength` long in the drawing's units: a bond's line, the style's head. */
export function pushMeasures(style: DrawingStyle, bondLength: number): PushMeasures {
  const at = (l: Parameters<typeof bondFraction>[0]) => bondFraction(l, style) * bondLength;
  return {
    thickness: at(style.lineThickness),
    headLength: at(style.electronArrowHeadLength),
    headWidth: at(style.electronArrowHeadWidth),
    headInset: style.electronArrowHeadInset,
    round: style.ends === "round",
    bondLength,
  };
}

/** The curve of an arrow - a cubic, from `start` by `c1` and `c2` to `end` - and a lone pair's dots at its tail (each a middle and a radius). */
export type PushShape = { start: P; c1: P; c2: P; end: P; dots: { c: P; r: number }[] };

const sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: P, b: P): P => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: P, k: number): P => ({ x: a.x * k, y: a.y * k });
const len = (a: P) => Math.hypot(a.x, a.y);
const unit = (a: P): P => {
  const l = len(a);
  return l > 1e-12 ? mul(a, 1 / l) : { x: 1, y: 0 };
};
const left = (a: P): P => ({ x: -a.y, y: a.x });
const dot = (a: P, b: P) => a.x * b.x + a.y * b.y;
const cross = (a: P, b: P) => a.x * b.y - a.y * b.x;
const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const turn = (a: P, angle: number): P => ({ x: a.x * Math.cos(angle) - a.y * Math.sin(angle), y: a.x * Math.sin(angle) + a.y * Math.cos(angle) });
const dir = (angle: number): P => ({ x: Math.cos(angle), y: Math.sin(angle) });
const DEG = Math.PI / 180;
/** The angle between two directions, 0 to pi. */
const apart = (a: P, b: P) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b)))));

/** Where an end is, before it is drawn clear of anything: an atom - or the mark it leaves from - a bond's middle, a gap's middle. */
export function endBase(e: PushEndAt): P {
  return "atom" in e ? (e.mark?.c ?? e.atom) : "bond" in e ? (e.middle ?? mid(e.bond[0], e.bond[1])) : mid(e.gap[0], e.gap[1]);
}

/** Where an arrow's end beside a bond is, on the side `side` of it: clear of its lines - a double bond's second one too - by a little. */
function besideBond(e: Extract<PushEndAt, { bond: readonly [P, P] }>, side: P, L: number): P {
  const n = unit(left(sub(e.bond[1], e.bond[0])));
  const reach = e.reach ? (dot(side, n) >= 0 ? e.reach.left : e.reach.right) : 0;
  return add(endBase(e), mul(side, reach + BOND_GAP * L));
}

/** Where the control point of a curve from `s` to `e` bent `b` is. */
export function controlOf(s: P, e: P, b: PushBend): P {
  const chord = sub(e, s);
  return add(add(s, mul(chord, b.along)), mul(left(chord), b.out));
}

/** The bend that puts a curve from `s` to `e` through `p` at its middle (t = ½). */
export function bendThrough(s: P, e: P, p: P): PushBend {
  // (B(½) = (s + 2c + e) / 4)
  const c = sub(mul(p, 2), mul(add(s, e), 0.5));
  const chord = sub(e, s);
  const l2 = Math.max(dot(chord, chord), 1e-12);
  const d = sub(c, s);
  return { along: dot(d, chord) / l2, out: dot(d, left(chord)) / l2 };
}

/** A point of the quadratic curve from `s` through `c` to `e`. */
export function curveAt(s: P, c: P, e: P, t: number): P {
  const u = 1 - t;
  return { x: u * u * s.x + 2 * u * t * c.x + t * t * e.x, y: u * u * s.y + 2 * u * t * c.y + t * t * e.y };
}

/** A point of an arrow's curve. */
export function pointAt(shape: Pick<PushShape, "start" | "c1" | "c2" | "end">, t: number): P {
  const { start: a, c1: b, c2: c, end: d } = shape;
  const u = 1 - t;
  const k0 = u * u * u;
  const k1 = 3 * u * u * t;
  const k2 = 3 * u * t * t;
  const k3 = t * t * t;
  return { x: k0 * a.x + k1 * b.x + k2 * c.x + k3 * d.x, y: k0 * a.y + k1 * b.y + k2 * c.y + k3 * d.y };
}

/** How far clear of a bond's lines an arrow's end beside it stands, toward the side it comes from, in bonds. */
const BOND_GAP = 0.08;
/** A lone pair's dots: how big each is, how far apart, in bonds - and how far the tail starts beyond them. */
const PAIR_DOT = 0.045;
const PAIR_GAP = 0.2;
const PAIR_CLEAR = 0.08;
/** How far short of an atom it ends, beyond what its label keeps clear, in bonds. */
const END_CLEAR = 0.06;
/** How far beyond a mark's circle it starts, in bonds. */
const MARK_GAP = 0.06;

/** The control point of the part of the quadratic curve from `s` through `c` to `e` between `a` and `b` (its blossom). */
function controlBetween(s: P, c: P, e: P, a: number, b: number): P {
  const w0 = (1 - a) * (1 - b);
  const w1 = (1 - a) * b + a * (1 - b);
  const w2 = a * b;
  return { x: w0 * s.x + w1 * c.x + w2 * e.x, y: w0 * s.y + w1 * c.y + w2 * e.y };
}

/** How far a tail starts from where it is (`endBase`), toward `u`: beyond a mark's circle, or beyond its atom's label and a lone pair's dots. */
function pairRoom(e: Extract<PushEndAt, { atom: P }>, u: P, L: number): number {
  if (e.mark) return e.mark.r + MARK_GAP * L;
  return e.clear(u) + (e.pair ? 2 * PAIR_DOT * L + (PAIR_GAP * L) / 2 + PAIR_CLEAR * L : 0);
}

/** A lone pair's two dots, set across the way out `u` from its atom, clear of its label. */
function pairDots(e: Extract<PushEndAt, { atom: P }>, u: P, L: number): { c: P; r: number }[] {
  if (!e.pair) return [];
  const r = PAIR_DOT * L;
  const at = add(e.atom, mul(u, e.clear(u) + r + (PAIR_GAP * L) / 2));
  const across = mul(left(u), (PAIR_GAP * L) / 2);
  return [
    { c: add(at, across), r },
    { c: sub(at, across), r },
  ];
}

/**
 * The ways round an atom a lone pair can point, or a new bond come in
 * from: every fifteen degrees, those well clear of its bonds - all round,
 * with none; the middle of the widest gap between them, with no other.
 */
function freeWays(bonds: readonly P[], clearance: number): P[] {
  const ways: P[] = [];
  for (let k = 0; k < 24; k++) {
    const u = dir(k * 15 * DEG);
    if (bonds.every((b) => apart(u, b) >= clearance - 1e-9)) ways.push(u);
  }
  if (ways.length || !bonds.length) return ways;
  const angles = bonds.map((b) => Math.atan2(b.y, b.x)).sort((a, b) => a - b);
  let best = 0;
  let at = 0;
  angles.forEach((a, i) => {
    const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + 2 * Math.PI;
    if (next - a > best) {
      best = next - a;
      at = a + best / 2;
    }
  });
  return [dir(at)];
}

/** One way an arrow could start or end: where, which way it heads there, and how much less it suits than the best. */
type Way = { at: P; heading: P; cost: number; dots?: { c: P; r: number }[]; side?: P };

/**
 * The ways an arrow could leave its tail toward `target`: from a lone pair
 * (or an atom), out the way the pair points; from a bond, from beside its
 * middle, out from it and leaning toward where it goes.
 */
function startWays(from: PushEndAt, target: P, L: number): Way[] {
  const base = endBase(from);
  const toward = unit(sub(target, base));
  if ("atom" in from && from.mark) {
    // from a mark: out of its circle, away from its atom's label
    const { c, r } = from.mark;
    const outward = unit(sub(c, from.atom));
    return freeWays([], 0)
      .filter((u) => apart(u, outward) <= 100 * DEG)
      .map((u) => ({
        at: add(c, mul(u, r + MARK_GAP * L)),
        heading: u,
        cost: 0.3 * Math.max(0, apart(u, outward) - 45 * DEG) + 2 * Math.max(0, 35 * DEG - apart(u, toward)) + 0.4 * Math.max(0, apart(u, toward) - 75 * DEG),
      }));
  }
  if ("atom" in from) {
    const ways = freeWays(from.bonds ?? [], 60 * DEG);
    const nearest = Math.min(...ways.map((u) => from.clear(u)));
    return ways.map((u) => ({
      at: add(from.atom, mul(u, pairRoom(from, u, L))),
      heading: u,
      // (a pair pointing a little toward where it goes, rather than away -
      // but not straight at it: an arrow is a curve, never a line - and
      // beside the element's symbol, not out past the H's written after it)
      cost: 0.4 * Math.max(0, apart(u, toward) - 75 * DEG) + 2 * Math.max(0, 35 * DEG - apart(u, toward)) + (3 * (from.clear(u) - nearest)) / L,
      dots: pairDots(from, u, L),
    }));
  }
  const [a, b] = "bond" in from ? from.bond : from.gap;
  const n = unit(left(sub(b, a)));
  const outside = "bond" in from ? from.outside : undefined;
  return [n, mul(n, -1)].flatMap((side) =>
    [-45, -25, 0, 25, 45].map((lean) => {
      const heading = turn(side, lean * DEG);
      return {
        at: "bond" in from ? besideBond(from, side, L) : base,
        heading,
        side,
        cost: (outside && dot(side, outside) < 0 ? 0.8 : 0) + 0.3 * Math.max(0, apart(heading, toward) - 60 * DEG) + 2 * Math.max(0, 35 * DEG - apart(heading, toward)),
      };
    }),
  );
}

/**
 * The ways an arrow could come onto its head from `source`: onto an atom,
 * from where its new bond will be - straight from behind a bond it loses
 * meanwhile, as in an SN2 - short of its label; onto a bond, from beside its
 * middle; onto a gap, at its middle, from either side.
 */
function endWays(to: PushEndAt, from: PushEndAt, L: number): Way[] {
  const base = endBase(to);
  const source = endBase(from);
  const back = unit(sub(source, base));
  if ("atom" in to) {
    // from a bond of its own: in beside the bond, a curl from its middle
    const own = "bond" in from && from.bond.some((p) => len(sub(p, to.atom)) < 1e-9);
    if (own) {
      const u0 = unit(sub(source, to.atom));
      return [-55, -35, 35, 55].map((a) => {
        const u = turn(u0, a * DEG);
        return { at: add(to.atom, mul(u, to.clear(u) + END_CLEAR * L)), heading: mul(u, -1), cost: Math.abs(a) > 40 ? 0.15 : 0 };
      });
    }
    const losing = to.losing ?? [];
    // (from behind, or as near behind as it comes without a corner where it turns in)
    const ways = losing.length ? freeWays(to.bonds ?? [], 40 * DEG).filter((u) => losing.every((l) => apart(u, l) >= 105 * DEG)) : freeWays(to.bonds ?? [], 40 * DEG);
    return ways.map((u) => ({
      at: add(to.atom, mul(u, to.clear(u) + END_CLEAR * L)),
      heading: mul(u, -1),
      // (straight from behind, where a bond is lost; else from the side it
      // comes from - aslant to the line between its ends as much as it
      // leaves aslant to it, an arc and not an S)
      cost: losing.length ? 1.2 * Math.max(...losing.map((l) => Math.max(0, Math.PI - apart(u, l) - 20 * DEG))) : 0.6 * Math.max(0, apart(u, back) - 50 * DEG),
    }));
  }
  const [a, b] = "bond" in to ? to.bond : to.gap;
  const n = unit(left(sub(b, a)));
  const outside = "bond" in to ? to.outside : undefined;
  return [n, mul(n, -1)].flatMap((side) =>
    [-35, 0, 35].map((lean) => ({
      at: "bond" in to ? besideBond(to, side, L) : base,
      heading: turn(mul(side, -1), lean * DEG),
      cost: (outside && dot(side, outside) < 0 ? 0.8 : 0) + 0.15 * Math.abs(lean) * DEG,
    })),
  );
}

/** Points along a cubic, `n` steps. */
function along(c: Pick<PushShape, "start" | "c1" | "c2" | "end">, n: number): P[] {
  return Array.from({ length: n + 1 }, (_, i) => pointAt(c, i / n));
}

function segmentsCross(a: P, b: P, c: P, d: P): boolean {
  // (which side of p→q r is on: the sign of their cross product, worked out in place - called for every stretch of every curve tried)
  const o = (p: P, q: P, r: P) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/** How far round an arrow turns at most, in degrees, before it is a loop - one that comes back round what it leaves, an F- beside its silicon - and what each radian more counts: half a bond crossed. */
const LOOPED = 165;
const LOOPS = 3;

/**
 * How badly a curve sits: each bond it crosses, each stretch of it inside a
 * label or close by an atom it neither leaves nor reaches, and how far it
 * wanders and turns more than it must. Each of these only adds, so once it
 * is past `limit` - worse than a curve already found - it says so there,
 * not worked out to the end.
 */
function fault(pts: readonly P[], scene: PushScene, ends: readonly P[], L: number, limit = Infinity): number {
  let f = 0;
  for (let i = 1; i < pts.length; i++) {
    for (const [u, v] of scene.segments) if (segmentsCross(pts[i - 1], pts[i], u, v)) f += 6;
    // (a wedge or a hash more: where it must cross a bond, a plain one)
    for (const [u, v] of scene.wedges ?? []) if (segmentsCross(pts[i - 1], pts[i], u, v)) f += 3;
  }
  if (f > limit) return f;
  // (a label's ink and a little room round it)
  const pad = 0.12 * L;
  for (const p of pts) {
    for (const b of scene.boxes) {
      // (the labels of the atoms it leaves and reaches it keeps clear of as it ends: only away from its ends do they count)
      if (b.at && ends.some((e) => len(sub(e, b.at!)) < 1e-6) && Math.min(len(sub(p, pts[0])), len(sub(p, pts[pts.length - 1]))) < 0.3 * L) continue;
      if (p.x > b.min.x - pad && p.x < b.max.x + pad && p.y > b.min.y - pad && p.y < b.max.y + pad) f += 1;
      if (p.x > b.min.x && p.x < b.max.x && p.y > b.min.y && p.y < b.max.y) f += 3;
    }
    for (const a of scene.atoms) {
      if (ends.some((e) => len(sub(e, a)) < 1e-6)) continue;
      const d = len(sub(p, a));
      if (d < 0.32 * L) f += 0.5 * (1 - d / (0.32 * L));
    }
    // (on the far side from another arrow where it can: a leaving group's curl away from the attack)
    for (const a of scene.arrows ?? []) {
      const d = len(sub(p, a));
      if (d < 0.7 * L) f += 0.15 * (1 - d / (0.7 * L));
    }
    if (f > limit) return f;
  }
  let length = 0;
  let turning = 0;
  // (and bends one way, never both: an arc, not an S)
  let leftward = 0;
  let rightward = 0;
  // (and turns smoothly, never at a corner: its tightest bend no tighter
  // than a round curl's)
  let tightest = Infinity;
  for (let i = 1; i < pts.length; i++) {
    length += len(sub(pts[i], pts[i - 1]));
    if (i < 2) continue;
    const a = sub(pts[i - 1], pts[i - 2]);
    const b = sub(pts[i], pts[i - 1]);
    const t = apart(a, b);
    turning += t;
    if (t > 1e-6) tightest = Math.min(tightest, (len(a) + len(b)) / 2 / t);
    if (cross(a, b) > 0) leftward += t;
    else rightward += t;
  }
  const chord = Math.max(len(sub(pts[pts.length - 1], pts[0])), 1e-9);
  // (and stands off the line between its ends no farther than a bond's length or so: a long one takes the short arc that reaches, not a wide loop round the structure)
  const way = unit(sub(pts[pts.length - 1], pts[0]));
  let rise = 0;
  for (const p of pts) rise = Math.max(rise, Math.abs(cross(sub(p, pts[0]), way)));
  return f + 0.6 * Math.max(0, length / chord - 1.25) + 1.5 * Math.max(0, rise / L - 0.8) + 0.25 * Math.max(0, turning - 100 * DEG) + LOOPS * Math.max(0, turning - LOOPED * DEG) + 1.5 * Math.max(0, Math.min(leftward, rightward) - 8 * DEG) + 6 * Math.max(0, 1 - tightest / (0.2 * L));
}

/**
 * A round curl from `a` to `b` - an arc of a circle standing `rise` off the
 * line between them on the side `side` - as a cubic.
 */
function arcCurve(a: P, b: P, side: P, rise: number): Pick<PushShape, "start" | "c1" | "c2" | "end"> {
  const chord = sub(b, a);
  const c = len(chord);
  const n0 = unit(left(chord));
  const n = dot(n0, side) >= 0 ? n0 : mul(n0, -1);
  // (the circle through both ends and the top of the arc)
  const r = (c * c) / 4 / rise / 2 + rise / 2;
  const centre = sub(add(mid(a, b), mul(n, rise)), mul(n, r));
  const theta = 2 * Math.atan2(c / 2, r - rise);
  const k = (4 / 3) * Math.tan(theta / 4) * r;
  // (round the circle the way that passes the top of the arc)
  const ccw = cross(sub(a, centre), sub(add(mid(a, b), mul(n, rise)), centre)) > 0 ? 1 : -1;
  const tangent = (p: P) => mul(left(unit(sub(p, centre))), ccw);
  return { start: a, c1: add(a, mul(tangent(a), k)), c2: sub(b, mul(tangent(b), k)), end: b };
}

/**
 * The curve Meno lays from `from` to `to` (see the top of this file): of
 * the ways it could leave its tail and come onto its head, and how high it
 * could stand, the one that sits best - rising off its tail more than it
 * comes down onto its head.
 */
function laidCurve(from: PushEndAt, to: PushEndAt, scene: PushScene, L: number): PushShape | null {
  const s0 = endBase(from);
  const e0 = endBase(to);
  const starts = startWays(from, e0, L);
  const ends = endWays(to, from, L);
  // (what it leaves and reaches, whose labels and atoms it may come near: a mark's atom too, the mark being in its label)
  const atomsAt = [
    s0,
    e0,
    ...("atom" in from ? [...(from.mark ? [from.atom] : []), ...(from.label ? [from.label] : [])] : "bond" in from ? from.bond : from.gap),
    ...("atom" in to ? [] : "bond" in to ? to.bond : to.gap),
  ];
  // (each curve it could take, and what it costs besides how it sits - scored after, against what lies near them)
  const tried: { shape: PushShape; pts: P[]; cost: number }[] = [];
  for (const s of starts)
    for (const e of ends) {
      const d = len(sub(e.at, s.at));
      if (d < 1e-9) continue;
      // a short one: a round curl, standing out on the side it leaves toward
      if (d < 1.2 * L) {
        const chord = sub(e.at, s.at);
        // (on the side its tail stands: off a bond, the side of it it leaves from, however it leans)
        const lean = s.side ?? s.heading;
        const across = sub(lean, mul(unit(chord), dot(lean, unit(chord))));
        if (len(across) < 1e-6) continue;
        for (const [k, extra] of [
          [0.5, 0],
          [0.38, 0.05],
          [0.65, 0.1],
        ]) {
          const rise = Math.min(Math.max(k * d, 0.2 * L), 0.42 * L);
          const shape = { ...arcCurve(s.at, e.at, across, rise), dots: s.dots ?? [] };
          tried.push({ shape, pts: along(shape, 40), cost: s.cost + e.cost + extra });
        }
        continue;
      }
      // (how far it rises off its tail and how it comes down onto its head: a few heights, rising more than coming down)
      for (const [k1, k2, extra] of [
        [0.5, 0.3, 0],
        [0.8, 0.3, 0.1],
        [0.5, 0.5, 0.1],
        [0.8, 0.5, 0.15],
        [1.1, 0.45, 0.25],
        // (and low, to slip between labels)
        [0.25, 0.25, 0.1],
        [0.3, 0.45, 0.15],
      ]) {
        const h1 = Math.min(Math.max(k1 * d, 0.4 * L), 2.2 * L);
        const h2 = Math.min(Math.max(k2 * d, 0.32 * L), 1.4 * L);
        const shape = { start: s.at, c1: add(s.at, mul(s.heading, h1)), c2: sub(e.at, mul(e.heading, h2)), end: e.at, dots: s.dots ?? [] };
        tried.push({ shape, pts: along(shape, 40), cost: s.cost + e.cost + extra });
      }
    }
  // (what lies near any of them, once: nothing farther can count against one - `near`)
  const nearAll = near(scene, boundsOf(tried.flatMap((t) => t.pts)), L);
  let best: { shape: PushShape; cost: number } | null = null;
  for (const t of tried) {
    const cost: number = t.cost + fault(t.pts, near(nearAll, boundsOf(t.pts), L), atomsAt, L, best ? best.cost - t.cost : Infinity);
    if (!best || cost < best.cost - 1e-9) best = { shape: t.shape, cost };
  }
  return best?.shape ?? null;
}

/** The least box round points. */
function boundsOf(pts: readonly P[]): { min: P; max: P } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { min: { x: x0, y: y0 }, max: { x: x1, y: y1 } };
}

/**
 * Of a scene, what could count against a curve within `box` (`fault`): a
 * bond whose line reaches into it, a label whose box (and its room) does,
 * an atom or a point of another arrow near enough to it - the farthest
 * anything counts from is 0.7 of a bond. The rest cannot, so a curve is
 * scored the same against this as against the whole drawing, at a cost
 * that grows with what is near it, not with the drawing (found on a
 * Surface, 2026-10-25: arrows drawn, moved or zoomed over a large drawing
 * stuttered).
 */
function near(scene: PushScene, box: { min: P; max: P }, L: number): PushScene {
  const r = 0.7 * L;
  const x0 = box.min.x - r;
  const y0 = box.min.y - r;
  const x1 = box.max.x + r;
  const y1 = box.max.y + r;
  const inside = (p: P) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  const within = ([u, v]: readonly [P, P]) => Math.max(u.x, v.x) >= x0 && Math.min(u.x, v.x) <= x1 && Math.max(u.y, v.y) >= y0 && Math.min(u.y, v.y) <= y1;
  return {
    segments: scene.segments.filter(within),
    boxes: scene.boxes.filter((b) => b.max.x >= x0 && b.min.x <= x1 && b.max.y >= y0 && b.min.y <= y1),
    atoms: scene.atoms.filter(inside),
    ...(scene.wedges ? { wedges: scene.wedges.filter(within) } : {}),
    ...(scene.arrows ? { arrows: scene.arrows.filter(inside) } : {}),
  };
}

/**
 * The curve an arrow takes from `from` to `to`: bent `bend` by hand - cut
 * where it leaves its tail's room and comes into its head's, along itself -
 * or else laid as Meno lays it, clear of what `scene` holds. Null where its
 * ends are one place.
 */
export function pushShape(from: PushEndAt, to: PushEndAt, bend: PushBend | undefined, scene: PushScene, m: PushMeasures): PushShape | null {
  const s0 = endBase(from);
  const e0 = endBase(to);
  if (len(sub(e0, s0)) < 1e-9) return null;
  const L = m.bondLength;
  if (!bend) return laidCurve(from, to, scene, L);
  const c = controlOf(s0, e0, bend);
  // (on a bond, off its line toward where the control point is)
  const offBond = (end: Extract<PushEndAt, { bond: readonly [P, P] }>) => {
    const n = unit(left(sub(end.bond[1], end.bond[0])));
    return besideBond(end, dot(sub(c, endBase(end)), n) >= 0 ? n : mul(n, -1), L);
  };
  const s = "bond" in from ? offBond(from) : s0;
  const e = "bond" in to ? offBond(to) : e0;
  // where it leaves its start's room and comes into its end's, along the curve
  const startRoom = (u: P) => ("atom" in from ? pairRoom(from, u, L) : 0);
  const endRoom = (u: P) => ("atom" in to ? to.clear(u) + END_CLEAR * L : 0);
  const STEPS = 240;
  let a = 0;
  let z = 1;
  if ("atom" in from)
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      const d = sub(curveAt(s, c, e, t), s0);
      if (len(d) >= startRoom(unit(d))) {
        a = t;
        break;
      }
    }
  if ("atom" in to)
    for (let i = STEPS; i >= 0; i--) {
      const t = i / STEPS;
      const d = sub(curveAt(s, c, e, t), e0);
      if (len(d) >= endRoom(unit(d))) {
        z = t;
        break;
      }
    }
  // (no room left between them: the whole curve, as it is)
  if (z - a < 0.05) {
    a = 0;
    z = 1;
  }
  const start = curveAt(s, c, e, a);
  const end = curveAt(s, c, e, z);
  const q = controlBetween(s, c, e, a, z);
  const dots = "atom" in from ? pairDots(from, unit(sub(start, s0)), L) : [];
  // (the quadratic as a cubic)
  return { start, c1: add(start, mul(sub(q, start), 2 / 3)), c2: add(end, mul(sub(q, end), 2 / 3)), end, dots };
}

/** A curve as its four points: a cubic from `start` by `c1` and `c2` to `end`. */
type Cubic = Pick<PushShape, "start" | "c1" | "c2" | "end">;

/** Which way a cubic goes at `t`: its tangent - or, where that is nothing (a control point on its end), the way between points of it either side. */
function wayAt(c: Cubic, t: number): P {
  const u = 1 - t;
  const d = {
    x: 3 * u * u * (c.c1.x - c.start.x) + 6 * u * t * (c.c2.x - c.c1.x) + 3 * t * t * (c.end.x - c.c2.x),
    y: 3 * u * u * (c.c1.y - c.start.y) + 6 * u * t * (c.c2.y - c.c1.y) + 3 * t * t * (c.end.y - c.c2.y),
  };
  const scale = len(sub(c.c1, c.start)) + len(sub(c.c2, c.c1)) + len(sub(c.end, c.c2));
  if (len(d) > 1e-9 * scale) return unit(d);
  return unit(sub(pointAt(c, Math.min(1, t + 1e-3)), pointAt(c, Math.max(0, t - 1e-3))));
}

/** The way a curve comes onto its end: from its last control point - or, that on its end, from the one before it that is not. */
function endWay(c: Cubic): P {
  const scale = len(sub(c.c1, c.start)) + len(sub(c.c2, c.c1)) + len(sub(c.end, c.c2));
  for (const from of [c.c2, c.c1, c.start]) if (len(sub(c.end, from)) > 1e-9 * scale) return unit(sub(c.end, from));
  return { x: 1, y: 0 };
}

/** The first part of a cubic, from its start to `t` along it, as a cubic of its own (de Casteljau's split). */
function firstPart(c: Cubic, t: number): Cubic {
  const lerp = (a: P, b: P) => add(a, mul(sub(b, a), t));
  const p01 = lerp(c.start, c.c1);
  const p12 = lerp(c.c1, c.c2);
  const p012 = lerp(p01, p12);
  return { start: c.start, c1: p01, c2: p012, end: lerp(p012, lerp(p12, lerp(c.c2, c.end))) };
}

/** How sharply a cubic bends at `t`, one over the radius - to the left of the way it goes when more than nothing. */
function bendAt(c: Cubic, t: number): number {
  const u = 1 - t;
  const d1 = add(add(mul(sub(c.c1, c.start), 3 * u * u), mul(sub(c.c2, c.c1), 6 * u * t)), mul(sub(c.end, c.c2), 3 * t * t));
  const d2 = add(mul(add(sub(c.c2, mul(c.c1, 2)), c.start), 6 * u), mul(add(sub(c.end, mul(c.c2, 2)), c.c1), 6 * t));
  const speed = len(d1);
  return speed > 1e-12 ? cross(d1, d2) / (speed * speed * speed) : 0;
}

/**
 * How a head is drawn: an electron-pushing arrow's - filled, `full`, or a
 * fishhook's one barb, `half` - or `open`: two short strokes in a V, as wide
 * as the line, that the line runs into (an arrow between atoms',
 * lib/chem/relationArrow).
 */
export type HeadDraw = "full" | "half" | "open";

/**
 * An arrow as every drawing of it has it - the canvas's outlines and a
 * picture's curve alike - its head and its line, meeting in one place.
 *
 * The head has its point where the curve ends. The middle of its back
 * (drawn in toward the point as the style has it) stands on the curve, and
 * the head points from there to its point - along the curve's last
 * stretch, so that it sits on the curve as a chemist draws it. It is barbed
 * as the style draws it: full, or (`half`) the one side of it on the outside
 * of the curve, as a fishhook is drawn - its point then on the line's inner
 * edge, half the line's width off where the curve ends, so that this edge
 * runs on straight to it. Open, its two strokes leave its point
 * either side of its axis, as long and as far apart as a full head's barbs,
 * and the middle it is drawn from is where their inner edges meet.
 *
 * The line is the curve up to the head's back, its last control point
 * turned onto the head's axis - set as far out along it as keeps the line
 * bending, where it meets the head, as sharply as the curve bends there. So
 * it ends on the middle of the head's back going the way the head points,
 * with no gap and no corner, and bends the one way the curve bends right up
 * to it; its start, and the way it leaves its start, are the curve's. Into an
 * open head it runs to where the strokes' inner edges meet: its end, square or
 * round, lies wholly within the strokes, so that no paper shows between them.
 *
 * The head is no longer than `share` of the curve, nor than `most` where that is given.
 */
function pushParts(shape: Cubic, draw: HeadDraw, m: PushMeasures, share = 0.42, most = Infinity): { line: Cubic; head: P[] } {
  const t = Math.max(0, m.thickness / 2);
  const n = 64;
  const pts = along(shape, n);
  let total = 0;
  for (let i = 1; i <= n; i++) total += len(sub(pts[i], pts[i - 1]));
  // (the head no longer than a little under half the arrow)
  const h = Math.max(0, Math.min(m.headLength, total * share, most));
  // (a fishhook's barb stands out from its line, however wide that is)
  const w = Math.max(m.headWidth / 2, draw === "half" ? 1.5 * t : t);
  // (open: its strokes as wide as the line, at the angle a full head's barbs leave its point - where they meet inside, the
  // middle of its back; a head too small for strokes that wide drawn full)
  const sin = Math.sin(Math.atan2(w, Math.max(h, 1e-12)));
  const open = draw === "open" && h > 0 && (2 * t) / sin < 0.6 * h;
  const inset = Math.max(0, Math.min(0.6, m.headInset));
  const e = shape.end;
  // (a fishhook's line: from the head's back, as far in as its end, round or square, lies wholly beneath the barb)
  const under = Math.max(0, Math.min(h * Math.max(inset, 1 / 8), (h * w - t * Math.hypot(h, w + t)) / Math.max(w + t, 1e-12)));
  // (how far the middle of the head's back - a fishhook's line's end - is from its point)
  const reach = open ? (2 * t) / sin : draw === "half" ? h - under : h * (draw === "open" ? 1 : 1 - inset);
  // where along the curve the head's back is: the last place as far as that from the point - found among the steps,
  // then halved down to; or, the curve nowhere so far from it, the place farthest from it
  let k = n;
  while (k > 0 && len(sub(pts[k], e)) < reach) k--;
  let at = k / n;
  if (k < n && len(sub(pts[k], e)) >= reach) {
    let lo = k / n;
    let hi = (k + 1) / n;
    for (let i = 0; i < 40; i++) {
      const between = (lo + hi) / 2;
      if (len(sub(pointAt(shape, between), e)) >= reach) lo = between;
      else hi = between;
    }
    at = lo;
  } else if (k < n) {
    let far = 0;
    for (let i = 1; i <= n; i++) if (len(sub(pts[i], e)) > len(sub(pts[far], e))) far = i;
    at = far / n;
  }
  const part = firstPart(shape, at);
  const scale = len(sub(shape.c1, shape.start)) + len(sub(shape.c2, shape.c1)) + len(sub(e, shape.c2));
  const heading = len(sub(e, part.end)) > 1e-9 * scale ? unit(sub(e, part.end)) : endWay(shape);
  const base = sub(e, mul(heading, h));
  const across = left(heading);
  // (the middle of its back, drawn in toward its point: on the curve, where the curve is that far from the point)
  const notch = sub(e, mul(heading, reach));
  // (the line's last control point on the head's axis, as far back as bends the line at its end as the curve bends
  // there - and, the curve straight there or bending the other way, as far as the curve's own)
  const own = len(sub(part.end, part.c2));
  const bend = bendAt(shape, at);
  const lean = cross(sub(notch, part.c1), heading);
  const leg = bend * lean > 0 ? Math.max(own / 2, Math.min(own * 2, Math.sqrt(((2 / 3) * lean) / bend))) : own;
  const line = { start: shape.start, c1: part.c1, c2: sub(notch, mul(heading, leg)), end: notch };
  if (open) {
    // (each stroke's outer edge from the point to a barb's end; its inner edge as far in as the line is wide, square to it)
    const cos = Math.cos(Math.atan2(w, h));
    const inLeft = sub(add(base, mul(across, w)), mul(add(mul(heading, sin), mul(across, cos)), 2 * t));
    const inRight = sub(sub(base, mul(across, w)), mul(sub(mul(heading, sin), mul(across, cos)), 2 * t));
    return { line, head: [e, add(base, mul(across, w)), inLeft, notch, inRight, sub(base, mul(across, w))] };
  }
  if (draw !== "half") return { line, head: [e, add(base, mul(across, w)), notch, sub(base, mul(across, w))] };
  // (the outside of the curve: away from the way it turns from its own way at the head's back into the head's - or,
  // coming in straight, the side its middle stands, seen from the middle of its ends)
  const turning = cross(sub(part.end, part.c2), heading);
  const turns = Math.abs(turning) > 1e-9 * own;
  const outside = (turns ? turning < 0 : dot(sub(pointAt(shape, 0.5), mid(shape.start, e)), across) >= 0) ? across : mul(across, -1);
  // (its back drawn in as a full head's, as far as the line's outer edge, and from there beneath the line to where that ends on
  // its inner edge)
  const inner = mul(outside, -t);
  const behind = add(add(base, mul(heading, (inset * h * (w - t)) / Math.max(w + t, 1e-12))), mul(outside, t));
  return { line, head: [add(e, inner), add(base, mul(outside, w)), behind, add(notch, inner)] };
}

/** A cubic run the other way: from its end to its start. */
function reversed(c: Cubic): Cubic {
  return { start: c.end, c1: c.c2, c2: c.c1, end: c.start };
}

/** How long a cubic is, along itself. */
function lengthOf(c: Cubic, n = 64): number {
  const pts = along(c, n);
  let total = 0;
  for (let i = 1; i <= n; i++) total += len(sub(pts[i], pts[i - 1]));
  return total;
}

/** The part of a cubic between `a` and `b` along it (0 <= a < b <= 1), as a cubic of its own. */
function partBetween(c: Cubic, a: number, b: number): Cubic {
  const first = firstPart(c, b);
  return b > 1e-12 ? reversed(firstPart(reversed(first), 1 - a / b)) : first;
}

/**
 * A line's outline, `t` either side of it, square to it all along - round
 * about its ends where `round`.
 */
function lineOutline(line: Cubic, t: number, round: { start: boolean; end: boolean }): P[] {
  const n = 64;
  const sides = Array.from({ length: n + 1 }, (_, i) => {
    const p = pointAt(line, i / n);
    const nn = left(wayAt(line, i / n));
    return { l: add(p, mul(nn, t)), r: sub(p, mul(nn, t)) };
  });
  // (round about an end: from the side `from` of it, round the way `way` out of it, to the other side)
  const cap = (at: P, from: P, way: P): P[] => {
    const a0 = Math.atan2(from.y, from.x);
    const turn = cross(from, way) >= 0 ? 1 : -1;
    return Array.from({ length: 11 }, (_, i) => add(at, { x: t * Math.cos(a0 + turn * ((i + 1) / 12) * Math.PI), y: t * Math.sin(a0 + turn * ((i + 1) / 12) * Math.PI) }));
  };
  const first = wayAt(line, 0);
  const last = wayAt(line, 1);
  return [
    ...sides.map((q) => q.l),
    ...(round.end ? cap(line.end, left(last), last) : []),
    ...sides.map((q) => q.r).reverse(),
    ...(round.start ? cap(line.start, mul(left(first), -1), mul(first, -1)) : []),
  ];
}

/**
 * An arrow between atoms as every drawing of it has it (lib/chem/relationArrow): its line, and a head at each end
 * `heads` gives one - each as `pushParts` meets a head to its line, no head longer than a little under half the arrow,
 * nor, with two, than three tenths of it - open or filled.
 */
export function linkParts(shape: Cubic, heads: readonly [boolean, boolean], draw: "open" | "full", m: PushMeasures): { line: Cubic; heads: P[][] } {
  const most = lengthOf(shape) * (heads[0] && heads[1] ? 0.3 : 0.42);
  let line: Cubic = shape;
  const out: P[][] = [];
  if (heads[1]) {
    const r = pushParts(line, draw, m, 1, most);
    line = r.line;
    out.push(r.head);
  }
  if (heads[0]) {
    const r = pushParts(reversed(line), draw, m, 1, most);
    line = reversed(r.line);
    out.push(r.head);
  }
  return { line, heads: out };
}

/**
 * A line in dashes, as a reaction arrow's are drawn (4.5 times its width, 3 apart), each its own piece of the curve -
 * spread a little, so that a dash lies at each of its ends, and meets the head there.
 */
export function dashesAlong(line: Cubic, width: number): Cubic[] {
  const n = 128;
  const pts = along(line, n);
  const at = [0];
  for (let i = 1; i <= n; i++) at.push(at[i - 1] + len(sub(pts[i], pts[i - 1])));
  const total = at[n];
  const dash = 4.5 * width;
  const gap = 3 * width;
  const count = Math.max(1, Math.round((total + gap) / (dash + gap)));
  if (count < 2 || !(total > 0)) return [line];
  const k = (total + gap) / (count * (dash + gap));
  // (where along the curve a length along it is)
  const tOf = (s: number) => {
    let i = 1;
    while (i < n && at[i] < s) i++;
    const span = at[i] - at[i - 1];
    return (i - 1 + (span > 0 ? (s - at[i - 1]) / span : 0)) / n;
  };
  return Array.from({ length: count }, (_, i) => partBetween(line, tOf(i * (dash + gap) * k), Math.min(1, tOf((i * (dash + gap) + dash) * k))));
}

/** An arrow between atoms as outlines to fill - its line, or its dashes, round at their ends in a style with round ends, and its heads. The canvas draws these. */
export function linkOutlines(shape: Cubic, heads: readonly [boolean, boolean], draw: "open" | "full", dash: boolean, m: PushMeasures): P[][] {
  const t = Math.max(0, m.thickness / 2);
  const { line, heads: drawn } = linkParts(shape, heads, draw, m);
  const pieces = dash ? dashesAlong(line, 2 * t) : [line];
  return [...pieces.map((p) => lineOutline(p, t, { start: m.round, end: m.round })), ...drawn];
}

/** An arrow between atoms as a picture writes it: its line, or each of its dashes, as the curve it is (to be stroked as wide as its line, round at its ends in a style with round ends), and its heads to fill. */
export function linkStrokes(shape: Cubic, heads: readonly [boolean, boolean], draw: "open" | "full", dash: boolean, m: PushMeasures): { curves: P[][]; heads: P[][] } {
  const { line, heads: drawn } = linkParts(shape, heads, draw, m);
  const pieces = dash ? dashesAlong(line, m.thickness) : [line];
  return { curves: pieces.map((c) => [c.start, c.c1, c.c2, c.end]), heads: drawn };
}

/**
 * The arrow as outlines to fill: its line (`pushParts`), as wide as a
 * bond's - round at its tail in a style with round ends, square where it
 * meets the head's back - and its head. The canvas draws these.
 */
export function pushOutlines(shape: PushShape, half: boolean, m: PushMeasures): P[][] {
  const t = Math.max(0, m.thickness / 2);
  const { line, head } = pushParts(shape, half ? "half" : "full", m);
  const n = 64;
  // (each side its way along the curve, square to it: at the head, square to the head's axis)
  const sides = Array.from({ length: n + 1 }, (_, i) => {
    const p = pointAt(line, i / n);
    const nn = left(wayAt(line, i / n));
    return { l: add(p, mul(nn, t)), r: sub(p, mul(nn, t)) };
  });
  const outline: P[] = [...sides.map((q) => q.l), ...sides.map((q) => q.r).reverse()];
  if (m.round) {
    // (round about the tail, from its right side to its left)
    const back = mul(wayAt(line, 0), -1);
    const a0 = Math.atan2(-back.x, back.y);
    for (let i = 1; i < 12; i++) {
      const a = a0 + Math.PI - (i / 12) * Math.PI;
      outline.push(add(shape.start, { x: t * Math.cos(a), y: t * Math.sin(a) }));
    }
  }
  return [outline, head];
}

/**
 * The arrow as a picture writes it: its line (`pushParts`) as the curve it
 * is - the start, then three points for the one cubic - to be stroked as
 * wide as a bond's line, round at its tail in a style with round ends, so
 * that it stays smooth however far the picture is enlarged; and its head to
 * fill, as the canvas's outlines have them.
 */
export function pushStroke(shape: PushShape, half: boolean, m: PushMeasures): { curve: P[]; head: P[] } {
  const { line, head } = pushParts(shape, half ? "half" : "full", m);
  return { curve: [line.start, line.c1, line.c2, line.end], head };
}
