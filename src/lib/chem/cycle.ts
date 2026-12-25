/**
 * A catalytic cycle (docs/EDITOR-2D.md, *Catalytic cycles*): a circle on
 * the page, and what is placed on it - structures, words - each its middle
 * on the circle's line. The circle breaks round each with a margin, and
 * each stretch between two neighbours is a curved reaction arrow, the way
 * the cycle goes (clockwise, unless it is turned the other way). An arrow
 * comes in to a stretch, or goes out of it, joining it along its way.
 *
 * What is on a cycle is not kept with it: it is what lies on its line, so
 * that it is moved along the circle, or off it, as anything is moved. The
 * arrows are worked out from the cycle and what is on it, and drawn - on
 * the canvas and in every picture - as reaction arrows are
 * (lib/chem/reactionArrow), their corners points along the curve.
 */
import type { Levelled } from "../doc/level";
import { cornerAt, type ArrowForm } from "./reactionArrow";

type P = { x: number; y: number };
/** A box, in the drawing's units: its left, bottom, right and top. */
export type CycleBox = { x0: number; y0: number; x1: number; y1: number };

/** An arrow coming in to the cycle, or going out of it, where it joins the circle: an angle, in radians, anticlockwise from the circle's right (y up). */
export type CycleBranch = { at: number; way: "in" | "out" };
/** Whether two arrows coming in or going out are the one arrow: joining at the same place, the same way. A cycle has one arrow of each way at a place, at most. */
export const sameBranch = (a: CycleBranch, b: CycleBranch) => a.at === b.at && a.way === b.way;

/**
 * A cycle: its middle and radius, in the drawing's units; the way it goes
 * (clockwise, unless `ccw`); the arrows coming in and going out; its colour
 * (#rrggbb; none, the bonds' ink); how far its arrows stop short of what is
 * on it, in bonds (`gap`; none, `MARGIN`), and, set by hand, how far each
 * end does (`ends`, by what it is of and which side: `endKey`).
 */
export type Cycle = Levelled & { id: number; x: number; y: number; r: number; ccw?: true; branches?: CycleBranch[]; color?: string; gap?: number; ends?: Record<string, number> };

/** Which end of an arrow a gap set by hand is kept for: what is on the cycle (a name of its own, kept as it is moved) and the side of it - clockwise (`lo`) or anticlockwise (`hi`). */
export const endKey = (thing: string, side: "lo" | "hi") => `${thing}:${side}`;

/**
 * An arrow as a cycle draws it: where its middle is, which way it points and
 * how long it is, and its form - as a reaction arrow is kept. While the cycle
 * changes, its head may be drawn smaller (`headScale`, a share of its size).
 */
export type CycleArrow = ArrowForm & { x: number; y: number; angle: number; length: number; color?: string; headScale?: number };

/**
 * A cycle caught changing, drawn on the way rather than at a jump: turning
 * round to the way it goes now (`turn`, from 0, just turned, to 1, done),
 * and its arrows coming in and going out, each as far grown as it is (0 to
 * 1: one put there growing, one taken away going).
 */
export type CycleMotion = { turn?: number; branches?: readonly { b: CycleBranch; grown: number }[] };

/**
 * What is on a cycle: which of the boxes given, at what angle round it, and
 * how far round the circle breaks for it (radians) on its clockwise side
 * (`lo`) and its anticlockwise side (`hi`) - and, while it goes off the
 * line and the circle closes after it, `passing`: the stretch to it then
 * has no head, running on through it.
 */
export type CycleMember = { index: number; angle: number; lo: number; hi: number; passing?: true };

/** What is drawn of a thing on a cycle, for the circle to stop short of: its lines, each with half its width, and its letters' boxes. */
export type CycleInk = { lines: readonly { a: P; b: P; half: number }[]; boxes: readonly CycleBox[] };

/** How near the line a thing's middle lies to be on it, in bonds. */
export const ON_LINE = 0.6;
/** How far the circle stays clear of what is on it - of its ink, where that is known; of its box, else - in bonds, unless the cycle says otherwise. */
export const MARGIN = 0.5;
/** The most an arrow's end may be kept from what it points at, in bonds. */
export const GAP_MOST = 3;
/** How far an arrow coming in or going out runs along the circle, and out from it, in bonds. */
export const BRANCH_ALONG = 1.6;
export const BRANCH_OUT = 1.1;
/** The step a curve is drawn in, in radians: a few degrees. */
const STEP = (4 * Math.PI) / 180;

const middle = (b: CycleBox): P => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
/** The way round a cycle goes: -1 clockwise (y up), 1 anticlockwise. */
const wayOf = (c: Pick<Cycle, "ccw">) => (c.ccw ? 1 : -1);
const pointOn = (c: Pick<Cycle, "x" | "y">, r: number, a: number): P => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
/** An angle brought into [0, 2pi): how far round from where it is counted. */
const round = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

/** Whether a box's middle lies on a cycle's line - within `ON_LINE` bonds of it. */
export function onCycle(c: Pick<Cycle, "x" | "y" | "r">, b: CycleBox, bond: number): boolean {
  const m = middle(b);
  return Math.abs(Math.hypot(m.x - c.x, m.y - c.y) - c.r) <= ON_LINE * bond;
}

/** Where a box is put on a cycle's line: its middle moved straight out from the cycle's middle, or in, to the line. */
export function ontoCycle(c: Pick<Cycle, "x" | "y" | "r">, b: CycleBox): P {
  const m = middle(b);
  const d = Math.hypot(m.x - c.x, m.y - c.y) || 1;
  return { x: c.x + ((m.x - c.x) / d) * c.r - m.x, y: c.y + ((m.y - c.y) / d) * c.r - m.y };
}

/** How far a point is from what is drawn: from each line's edge, each box's - none inside. */
export function inkDistance(p: P, ink: CycleInk): number {
  let d = Infinity;
  for (const l of ink.lines) {
    const vx = l.b.x - l.a.x;
    const vy = l.b.y - l.a.y;
    const len2 = vx * vx + vy * vy;
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((p.x - l.a.x) * vx + (p.y - l.a.y) * vy) / len2)) : 0;
    d = Math.min(d, Math.hypot(p.x - l.a.x - vx * t, p.y - l.a.y - vy * t) - l.half);
  }
  for (const b of ink.boxes) d = Math.min(d, Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.y0 - p.y, 0, p.y - b.y1)));
  return Math.max(0, d);
}

/**
 * What lies on a cycle's line, of `boxes`: each with its angle round the
 * circle and how far round either side of it the circle breaks for it. With
 * its ink (`inks`, by the same index), each side is cut on its own where the
 * circle first comes within `MARGIN` bonds of what is drawn - a line, a
 * letter - so that each stretch ends just short of what it points at; where
 * the circle comes no nearer than that, where it comes nearest. With none, the
 * circle is cut where it leaves the box, `MARGIN` bonds out. The margin is
 * the cycle's `gap`, or, for an end set by hand, that end's (`gaps`, by the
 * same index, in bonds).
 */
export function cycleMembers(c: Pick<Cycle, "x" | "y" | "r" | "gap">, boxes: readonly CycleBox[], bond: number, inks?: readonly (CycleInk | undefined)[], gaps?: readonly ({ lo?: number; hi?: number } | undefined)[]): CycleMember[] {
  const out: CycleMember[] = [];
  // (round from its middle a little at a time)
  const fine = Math.min(STEP / 4, 0.25 / Math.max(c.r / bond, 1));
  boxes.forEach((b, index) => {
    if (!onCycle(c, b, bond)) return;
    const m = middle(b);
    const angle = Math.atan2(m.y - c.y, m.x - c.x);
    const ink = inks?.[index];
    const side = (s: 1 | -1) => {
      const g = (gaps?.[index]?.[s > 0 ? "hi" : "lo"] ?? c.gap ?? MARGIN) * bond;
      const inside = (a: number) => {
        const p = pointOn(c, c.r, a);
        return p.x >= b.x0 - g && p.x <= b.x1 + g && p.y >= b.y0 - g && p.y <= b.y1 + g;
      };
      // (as far as the circle runs in its box, the margin round it)
      let reach = 0;
      while (reach < Math.PI && inside(angle + s * reach)) reach += fine;
      if (!ink || (!ink.lines.length && !ink.boxes.length)) return reach;
      // (on that side: the last point the circle is still within the margin of what is drawn - or, where it comes no nearer, as near as it comes)
      const near: number[] = [];
      for (let a = 0; a <= reach; a += fine) near.push(inkDistance(pointOn(c, c.r, angle + s * a), ink));
      const within = Math.max(g, Math.min(...near));
      let last = 0;
      near.forEach((d, i) => {
        if (d <= within + 1e-9) last = i;
      });
      return Math.min(reach, (last + 1) * fine);
    };
    out.push({ index, angle, lo: side(-1), hi: side(1) });
  });
  return out;
}

/**
 * A stretch of a cycle's circle from one thing on it to the next: which, by their `index`; the angle it leaves the first at, and how
 * far round it runs, the way the cycle goes; and whether an arrow is drawn along it - none where the two stand so near each other that
 * nothing is left of it.
 */
export type CycleStretch = { from: number; to: number; start: number; sweep: number; drawn: boolean; passing?: true };

/** The stretches of a cycle's circle between what is on it (`members`), in the order it goes round: each to the next, one alone on it to itself. */
export function cycleStretches(c: Pick<Cycle, "ccw">, members: readonly CycleMember[]): CycleStretch[] {
  if (!members.length) return [];
  const way = wayOf(c);
  const ranked = members.map((m) => ({ m, s: round((m.angle - members[0].angle) * way) })).sort((p, q) => p.s - q.s);
  return ranked.map(({ m }, k) => {
    const next = ranked[(k + 1) % ranked.length].m;
    // (from the side of it the cycle leaves by, to the side of the next it comes in by)
    const leaving = way > 0 ? m.hi : m.lo;
    const coming = way > 0 ? next.lo : next.hi;
    const gap = ranked.length === 1 ? 2 * Math.PI : round((next.angle - m.angle) * way);
    const sweep = gap - leaving - coming;
    return { from: m.index, to: next.index, start: m.angle + way * leaving, sweep, drawn: sweep > STEP / 2, ...(next.passing ? { passing: true as const } : {}) };
  });
}

/** Points along the circle from angle `a` round to `b` the way `way` goes (b reached after a, going so), every few degrees, both ends among them. */
function arcPoints(c: Pick<Cycle, "x" | "y" | "r">, a: number, sweep: number): P[] {
  const n = Math.max(2, Math.ceil(Math.abs(sweep) / STEP) + 1);
  return Array.from({ length: n }, (_, i) => pointOn(c, c.r, a + (sweep * i) / (n - 1)));
}

/** An arrow along points, from the first to the last, as a reaction arrow is kept: its ends, and the rest as its corners. */
function arrowThrough(points: readonly P[], form: ArrowForm, color?: string, headScale?: number): CycleArrow | null {
  const from = points[0];
  const to = points[points.length - 1];
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (!(length > 1e-6)) return null;
  return {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2,
    angle: Math.atan2(to.y - from.y, to.x - from.x),
    length,
    ...form,
    ...(points.length > 2 ? { corners: points.slice(1, -1).map((p) => cornerAt(from, to, p)) } : {}),
    ...(color ? { color } : {}),
    ...(headScale !== undefined && headScale < 1 && form.heads !== 0 ? { headScale: Math.max(headScale, 0) } : {}),
  };
}

/** Points along a line through `points`, cut at a share `s` of the way along it: the part before, and the part after, both with the point cut at. */
function cutAt(points: readonly P[], s: number): [P[], P[]] {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let left = Math.min(Math.max(s, 0), 1) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] > 0 ? Math.min(left / lengths[i], 1) : 0;
      const at = { x: points[i].x + (points[i + 1].x - points[i].x) * t, y: points[i].y + (points[i + 1].y - points[i].y) * t };
      return [[...points.slice(0, i + 1), at], [at, ...points.slice(i + 1)]];
    }
    left -= lengths[i];
  }
  return [[...points], [points[points.length - 1]]];
}

/** A quadratic curve's points, from `s` by `q` to `e`. */
function curvePoints(s: P, q: P, e: P, n = 16): P[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return { x: u * u * s.x + 2 * u * t * q.x + t * t * e.x, y: u * u * s.y + 2 * u * t * q.y + t * t * e.y };
  });
}

/**
 * Where an arrow coming in to a cycle, or going out of it, runs: from
 * outside the circle, curving in to join it at the angle it says, along
 * the cycle's way - or from there, along its way, curving out - its far
 * end, and the way on out of the arrow there (`toward`, of length 1): on
 * out of its head, or back out of its tail - the way its words go.
 */
export function branchPath(c: Pick<Cycle, "x" | "y" | "r" | "ccw">, b: CycleBranch, bond: number): { points: P[]; end: P; toward: P } {
  const way = wayOf(c);
  const j = pointOn(c, c.r, b.at);
  const t = { x: -Math.sin(b.at) * way, y: Math.cos(b.at) * way };
  const n = { x: Math.cos(b.at), y: Math.sin(b.at) };
  const L = BRANCH_ALONG * bond;
  const D = BRANCH_OUT * bond;
  const unit = (from: P, to: P): P => {
    const l = Math.hypot(to.x - from.x, to.y - from.y);
    return { x: (to.x - from.x) / l, y: (to.y - from.y) / l };
  };
  if (b.way === "in") {
    const s = { x: j.x - t.x * L + n.x * D, y: j.y - t.y * L + n.y * D };
    const q = { x: j.x - t.x * L * 0.55, y: j.y - t.y * L * 0.55 };
    return { points: curvePoints(s, q, j), end: s, toward: unit(q, s) };
  }
  const e = { x: j.x + t.x * L + n.x * D, y: j.y + t.y * L + n.y * D };
  const q = { x: j.x + t.x * L * 0.55, y: j.y + t.y * L * 0.55 };
  return { points: curvePoints(j, q, e), end: e, toward: unit(q, e) };
}

/** How far the words at the far end of an arrow coming in or going out stand clear of its head or tail, and of its line, in bonds. */
export const WORDS_GAP = 0.3;

/** Words set on from a point: the point, the way on from it (of length 1), and how far clear of it they stand - in the drawing's units. */
export type WordsBeyond = { x: number; y: number; dx: number; dy: number; gap: number };

/**
 * Where a box as large as `half` (half its width and height) stands set
 * on from a point, its middle: the nearest place along the way on from it
 * where it comes no nearer than the gap to the point or to any of `clear`.
 */
function boxBeyond(o: WordsBeyond, half: { w: number; h: number }, clear: readonly P[]): P {
  const { w, h } = half;
  const g = o.gap;
  // (the stretch of the way on, from the point, over which a box set there comes nearer p than the gap - its box grown by the gap all round, its corners round: two boxes and four circles, which make one stretch together)
  const holding = (p: P): [number, number] | null => {
    const rx = p.x - o.x;
    const ry = p.y - o.y;
    const pieces: [number, number][] = [];
    const inBox = (a: number, b: number) => {
      const span = (rel: number, d: number, r: number): [number, number] =>
        Math.abs(d) < 1e-12 ? (Math.abs(rel) < r ? [-Infinity, Infinity] : [Infinity, -Infinity]) : [Math.min((rel - r) / d, (rel + r) / d), Math.max((rel - r) / d, (rel + r) / d)];
      const [ax, bx] = span(rx, o.dx, a);
      const [ay, by] = span(ry, o.dy, b);
      if (Math.max(ax, ay) < Math.min(bx, by)) pieces.push([Math.max(ax, ay), Math.min(bx, by)]);
    };
    inBox(w + g, h);
    inBox(w, h + g);
    for (const kx of [-1, 1])
      for (const ky of [-1, 1]) {
        // (|p - (point + s way + corner)| < g, the way of length 1)
        const cx = rx - kx * w;
        const cy = ry - ky * h;
        const along = cx * o.dx + cy * o.dy;
        const rest = g * g - (cx * cx + cy * cy - along * along);
        if (rest > 0) pieces.push([along - Math.sqrt(rest), along + Math.sqrt(rest)]);
      }
    return pieces.length ? [Math.min(...pieces.map((x) => x[0])), Math.max(...pieces.map((x) => x[1]))] : null;
  };
  const held = [o, ...clear].map(holding).filter((x): x is [number, number] => x != null);
  let s = 0;
  // (on past each stretch it lies in, until it lies in none)
  for (let moved = true; moved; ) {
    moved = false;
    for (const [lo, hi] of held) {
      if (s > lo - 1e-12 && s < hi) {
        s = hi;
        moved = true;
      }
    }
  }
  return { x: o.x + o.dx * s, y: o.y + o.dy * s };
}

/** How far a point lies from a box about `m`, `half` across. */
const fromBox = (p: P, m: P, half: { w: number; h: number }) => Math.hypot(Math.max(Math.abs(p.x - m.x) - half.w, 0), Math.max(Math.abs(p.y - m.y) - half.h, 0));

/**
 * Where words as large as `half` (half their width and height) stand set
 * on from a point - an arrow's head, or its tail - their middle, as a
 * chemist sets them by hand, one rule whatever way the arrow runs: a
 * square as tall as the words is set on along the way, the gap clear of
 * the point and of `clear` (the arrow's line), so that the way decides
 * which side of the words faces the point; set beside it - the way more
 * across than up or down - longer words run on away from it, their near
 * side where the square's is (to the right of it, left-aligned; to the
 * left, right-aligned); set over or under it, they lie across the way.
 * Their nearest side or corner is the gap from the point, however wide
 * they are; where running on would bring them nearer the line than the
 * gap, they are set on along the way whole.
 */
export function wordsBeyond(o: WordsBeyond, half: { w: number; h: number }, clear: readonly P[] = []): P {
  const core = { w: Math.min(half.w, half.h), h: half.h };
  const m = boxBeyond(o, core, clear);
  const beside = Math.abs(m.x - o.x) - core.w >= Math.abs(m.y - o.y) - core.h;
  const at = beside ? { x: m.x + Math.sign(m.x - o.x) * (half.w - core.w), y: m.y } : m;
  const g = o.gap - 1e-9;
  return [o, ...clear].every((p) => fromBox(p, at, half) >= g) ? at : boxBeyond(o, half, clear);
}

/** Where the words at the far end of a cycle's arrow coming in or going out stand, their middle, as large as `half`: on out of its head or tail, the gap clear of it and of its line (`wordsBeyond`). */
export function branchWordsAt(c: Pick<Cycle, "x" | "y" | "r" | "ccw">, b: CycleBranch, bond: number, half: { w: number; h: number }): P {
  const p = branchPath(c, b, bond);
  return wordsBeyond(branchBeyond(p, bond), half, p.points);
}

/** The far end of a cycle's arrow coming in or going out, as words are set on from it. */
export function branchBeyond(p: { end: P; toward: P }, bond: number): WordsBeyond {
  return { x: p.end.x, y: p.end.y, dx: p.toward.x, dy: p.toward.y, gap: WORDS_GAP * bond };
}

/**
 * The arrows a cycle is drawn with, what is on it given by `boxes`: each
 * stretch of the circle between two neighbours on it, the way it goes, a
 * reaction arrow; the circle whole, with nothing on it, as two halves with
 * no heads; and each arrow coming in (no head: it joins the stretch, which
 * goes on) or going out (its head at its far end). What is on it may be
 * given as it is being drawn (`members`) - one coming on, or going off -
 * and the cycle caught changing (`motion`): turning round, each stretch's
 * head travels along it from the end it was at to the other, turning about
 * half way, where it is smallest; an arrow coming in or going out turns
 * from the one side to the other; one growing comes in from its far end, or
 * goes out from the circle.
 */
export function cycleArrows(c: Cycle, boxes: readonly CycleBox[], bond: number, members: readonly CycleMember[] = cycleMembers(c, boxes, bond), motion: CycleMotion = {}): CycleArrow[] {
  const turn = motion.turn ?? 1;
  const way = wayOf(c);
  const out: CycleArrow[] = [];
  const push = (a: CycleArrow | null) => a && out.push(a);
  if (!members.length) {
    for (const start of [0, Math.PI]) push(arrowThrough(arcPoints(c, start, Math.PI * way), { heads: 0 }, c.color));
  } else {
    // (in the order the cycle goes round, each to the next)
    cycleStretches(c, members).forEach(({ start, sweep, drawn, passing }) => {
      if (!drawn) return;
      const points = arcPoints(c, start, sweep * way);
      if (passing || turn >= 1) return push(arrowThrough(points, passing ? { heads: 0 } : {}, c.color));
      // (turning round: its head part of the way along, pointing the way it went until half way, then the way it goes)
      const [before, after] = cutAt(points, turn);
      if (turn >= 0.5) {
        push(arrowThrough(before, {}, c.color, 2 * turn - 1));
        push(arrowThrough(after, { heads: 0 }, c.color));
      } else {
        push(arrowThrough(before, { heads: 0 }, c.color));
        push(arrowThrough([...after].reverse(), {}, c.color, 1 - 2 * turn));
      }
    });
  }
  const was = { ...c, ccw: c.ccw ? undefined : (true as const) };
  for (const { b, grown } of motion.branches ?? (c.branches ?? []).map((b) => ({ b, grown: 1 }))) {
    let points = branchPath(c, b, bond).points;
    // (turning round: from the side it joined on to the other, point by point)
    if (turn < 1) {
      const from = branchPath(was, b, bond).points;
      points = points.map((p, i) => ({ x: from[i].x + (p.x - from[i].x) * turn, y: from[i].y + (p.y - from[i].y) * turn }));
    }
    if (grown <= 0) continue;
    // (growing: coming in from its far end, or going out from the circle)
    if (grown < 1) points = cutAt(points, grown)[0];
    push(arrowThrough(points, b.way === "in" ? { heads: 0 } : {}, c.color, grown < 1 && b.way === "out" ? grown : undefined));
  }
  return out;
}

/**
 * The angle round a cycle a point lies at - where an arrow coming in or
 * going out is put, from where its menu was asked for - and whether it
 * lies on the line, within `reach` of it.
 */
export function angleOn(c: Pick<Cycle, "x" | "y" | "r">, p: P, reach: number): number | null {
  const d = Math.hypot(p.x - c.x, p.y - c.y);
  return Math.abs(d - c.r) <= reach ? Math.atan2(p.y - c.y, p.x - c.x) : null;
}

/** The radius a cycle starts with, in bonds: room for three or four structures round it. */
export const CYCLE_RADIUS = 4.5;

/** A cycle carried round `about` by `angle` (radians, anticlockwise): its middle, and where its arrows coming in and going out join it, turned as far. */
export function cycleTurned(c: Cycle, about: P, angle: number): Pick<Cycle, "x" | "y" | "branches"> {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const dx = c.x - about.x;
  const dy = c.y - about.y;
  return { x: about.x + dx * cos - dy * sin, y: about.y + dx * sin + dy * cos, branches: c.branches?.map((b) => ({ ...b, at: round(b.at + angle) })) };
}

/**
 * A cycle turned over about `about` - left for right (`vertical`, its axis
 * upright) or top for bottom - as a mirror shows it: its middle mirrored,
 * the way it goes the other, and where its arrows join it mirrored.
 */
export function cycleMirrored(c: Cycle, about: P, axis: "vertical" | "horizontal"): Pick<Cycle, "x" | "y" | "ccw" | "branches" | "ends"> {
  const across = axis === "vertical";
  return {
    x: across ? 2 * about.x - c.x : c.x,
    y: across ? c.y : 2 * about.y - c.y,
    ...(c.ccw ? {} : { ccw: true as const }),
    branches: c.branches?.map((b) => ({ ...b, at: round(across ? Math.PI - b.at : -b.at) })),
    // (an end set by hand on a thing's clockwise side is, mirrored, on its anticlockwise side)
    ends: c.ends && Object.fromEntries(Object.entries(c.ends).map(([k, v]) => [k.replace(/:(lo|hi)$/, (_, s: string) => (s === "lo" ? ":hi" : ":lo")), v])),
  };
}
