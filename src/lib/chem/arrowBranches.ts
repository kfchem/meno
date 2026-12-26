import { greatest, least } from "./lists";
import {
  arrowPath,
  branchPaths,
  cornerAt,
  pathLength,
  pointAlong,
  type ArrowBranch,
  type ArrowCorner,
  type ArrowForm,
} from "./reactionArrow";
import { ARROW_STEP, arrowEnds, inReadingOrder, stepSides, steppedAngle, wordsLine, type SchemeArrow } from "./reactionScheme";

/**
 * An arrow with several heads (docs/EDITOR-2D.md, *Arrows*, *Several
 * heads*): its line, and the branches that leave it, each to a head of its
 * own. How one is given a head, or loses one; how each of its heads and its
 * tail is dragged, the others staying where they are; where its words go;
 * and what it says - a reaction to each head, all from its tail.
 */

type P = { x: number; y: number };

/** An arrow, with what of its form its lines lie by. */
export type LaidArrow = SchemeArrow & Pick<ArrowForm, "kind" | "heads" | "corners" | "branches">;

/** Where an arrow lies, its corners and its branches: what a change to its lines gives it - `undefined`, none. */
export type ArrowPlace = SchemeArrow & { corners: readonly ArrowCorner[] | undefined; branches: readonly ArrowBranch[] | undefined };

/** An arrow's lines on the page: its own, from its tail to its point, and each branch's, from where it leaves that to its own point. */
export type ArrowLines = { line: P[]; branches: P[][] };

const dist = (a: P, b: P) => Math.hypot(b.x - a.x, b.y - a.y);
const unit = (a: P, b: P): P => {
  const l = dist(a, b) || 1;
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
};
const on = (p: P, u: P, s: number): P => ({ x: p.x + u.x * s, y: p.y + u.y * s });
const dot = (p: P, q: P) => p.x * q.x + p.y * q.y;
const cross = (p: P, q: P) => p.x * q.y - p.y * q.x;
const less = (p: P, q: P): P => ({ x: p.x - q.x, y: p.y - q.y });
const left = (u: P): P => ({ x: -u.y, y: u.x });

/** How far the point `p` is to the left of the line through `from` running along `u`: none, where it is as good as on it. */
const sideOf = (p: P, from: P, u: P): number => {
  const off = cross(u, less(p, from));
  return Math.abs(off) <= 1e-6 * (1 + dist(p, from)) ? 0 : off;
};

/** Points this near each other are one, as a share of how long the line is. */
const SAME = 1e-9;

export function arrowLines(a: LaidArrow): ArrowLines {
  const { from, to } = arrowEnds(a);
  return { line: arrowPath(from, to, a.corners), branches: branchPaths(from, to, a) };
}

/** How many heads an arrow is drawn with at its points: one, and one for each branch. */
export const headsOf = (a: LaidArrow): number => 1 + arrowLines(a).branches.length;

/** How far along the line through `points` the point of it nearest `p` is, and how far `p` is from it. */
function nearestOn(points: readonly P[], p: P): { s: number; off: number } {
  let best = { s: 0, off: Infinity };
  let gone = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const l = dist(a, b);
    const t = l > 0 ? Math.min(l, Math.max(0, dot(less(p, a), unit(a, b)))) : 0;
    const off = dist(p, on(a, unit(a, b), t));
    if (off < best.off - SAME) best = { s: gone + t, off };
    gone += l;
  }
  return best;
}

/** `points` without the ones that lie on the straight line between their neighbours, or on one of them. */
function tidied(points: readonly P[]): P[] {
  const near = SAME * (1 + pathLength(points));
  const out: P[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [p, c, q] = [out[out.length - 1], points[i], points[i + 1]];
    if (dist(p, c) <= near || dist(c, q) <= near) continue;
    if (Math.abs(cross(unit(p, c), unit(c, q))) <= 1e-9 && dot(unit(p, c), unit(c, q)) > 0) continue;
    out.push(c);
  }
  return [...out, points[points.length - 1]];
}

/**
 * The arrow whose lines are `lines`: each branch leaving the line at its
 * point nearest where it begins, and no corner kept where a line runs
 * straight on - but with `asGiven`, every point of them kept.
 */
export function arrowOfLines(lines: ArrowLines, asGiven = false): ArrowPlace {
  const kept = asGiven ? (points: readonly P[]) => points.slice() : tidied;
  const line = kept(lines.line);
  const from = line[0];
  const to = line[line.length - 1];
  const total = pathLength(line);
  const corners = line.slice(1, -1).map((p) => cornerAt(from, to, p));
  const branches = lines.branches.map((points): ArrowBranch => {
    const b = kept(points);
    const turns = b.slice(1, -1).map((p) => cornerAt(from, to, p));
    return { leaves: total > 0 ? nearestOn(line, b[0]).s / total : 0, ...(turns.length ? { corners: turns } : {}), to: cornerAt(from, to, b[b.length - 1]) };
  });
  return {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2,
    angle: Math.atan2(to.y - from.y, to.x - from.x),
    length: dist(from, to),
    corners: corners.length ? corners : undefined,
    branches: branches.length ? branches : undefined,
  };
}

/** The line through `points` as far as `s` along it; and the rest of it, from there. */
function cutAt(points: readonly P[], s: number): [P[], P[]] {
  const at = pointAlong(points, s).at;
  const near = SAME * (1 + pathLength(points));
  const upTo: P[] = [];
  const after: P[] = [];
  let gone = 0;
  points.forEach((p, i) => {
    if (i > 0) gone += dist(points[i - 1], p);
    if (gone < s - near) upTo.push(p);
    else if (gone > s + near) after.push(p);
  });
  return [[...upTo, at], [at, ...after]];
}

/** How far along an arrow's line each of its branches leaves it. */
function leavesOf({ line, branches }: ArrowLines): number[] {
  return branches.map((b) => nearestOn(line, b[0]).s);
}

/** A head's own part of the arrow's lines, from where the line last parts from the others' to its point: head 0 is the line's own, head k branch k's. */
function ownLine(lines: ArrowLines, head: number): P[] {
  if (head > 0) return lines.branches[head - 1];
  return cutAt(lines.line, Math.max(0, ...leavesOf(lines)))[1];
}

/** The part of an arrow's line all its heads share: its tail to the first branch. */
function shaft(lines: ArrowLines): P[] {
  return cutAt(lines.line, Math.min(pathLength(lines.line), ...leavesOf(lines)))[0];
}

// --- given a head, and one taken away ---------------------------------------

/** Where an arrow's first branch leaves its line, as a share of it from the tail: far enough on for the shaft to be seen, and the most of it left for words over each head's own stretch. */
export const BRANCH_LEAVES = 1 / 3;

/** How far out from the arrow's line a new head goes, in bonds: room for a structure at each head, and words over each. */
export const BRANCH_OUT_BONDS = 4;

/**
 * The arrow with one more head: a branch out square from its line - where the
 * others leave it, else a third of the way along - `out` to its left (to its
 * right, less than none), and on beside the line, as far as its point.
 */
export function headAdded(a: LaidArrow, out: number): ArrowPlace {
  const lines = arrowLines(a);
  const total = pathLength(lines.line);
  const s = lines.branches.length ? Math.min(...leavesOf(lines)) : BRANCH_LEAVES * total;
  // (which way the line comes to where the branch leaves it, where it turns there)
  const { at } = pointAlong(lines.line, s);
  const { u } = pointAlong(lines.line, s * (1 - 1e-6));
  const corner = on(at, left(u), out);
  const point = lines.line[lines.line.length - 1];
  return arrowOfLines({ ...lines, branches: [...lines.branches, [at, corner, on(corner, u, Math.max(dot(less(point, at), u), total / 3))]] });
}

/**
 * How far out a new head goes, for `headAdded`: `BRANCH_OUT_BONDS`, or as
 * many bonds more as it takes for its stretch to be a bond clear of what is
 * drawn (`drawn`) and of the other heads - to the right of the arrow, under
 * one pointing right, unless there is room nearer to its left. A bond and a
 * half past its point there may be a structure: what it is to go to, drawn
 * already - but nothing of `others`, what is of another reaction.
 */
export function headRoom(a: LaidArrow, drawn: readonly P[], others: readonly P[], bond: number): number {
  const lines = arrowLines(a);
  const heads = [lines.line, ...lines.branches].map((b) => b[b.length - 1]);
  const clear = (points: readonly P[], from: P, to: P) => points.every((p) => nearestOn([from, to], p).off >= bond * (1 - 1e-6));
  for (let out = BRANCH_OUT_BONDS; out < 4 * BRANCH_OUT_BONDS; out++)
    for (const side of [-1, 1]) {
      const made = arrowLines(headAdded(a, side * out * bond)).branches;
      const [corner, to] = made[made.length - 1].slice(-2);
      if (clear([...drawn, ...heads], corner, to) && clear([...others, ...heads], to, on(to, unit(corner, to), 1.5 * bond))) return side * out * bond;
    }
  return -BRANCH_OUT_BONDS * bond;
}

/** The arrow with its line and its branches run straight: from its tail to its point, and from where each branch leaves that to its own. */
export function straightened(a: LaidArrow): ArrowPlace {
  const { line, branches } = arrowLines(a);
  const straight = [line[0], line[line.length - 1]];
  const [was, now] = [pathLength(line), pathLength(straight)];
  return arrowOfLines({ line: straight, branches: branches.map((b) => [pointAlong(straight, (nearestOn(line, b[0]).s / was) * now).at, b[b.length - 1]]) });
}

/**
 * The arrow without one of its heads, all else where it is: head 0, the one
 * at its own point - its line then goes on along the branch that leaves it
 * last - or branch k's. With no branch left, an arrow with one head.
 */
export function headRemoved(a: LaidArrow, head: number): ArrowPlace {
  const lines = arrowLines(a);
  if (head > 0) return arrowOfLines({ line: lines.line, branches: lines.branches.filter((_, i) => i !== head - 1) });
  if (!lines.branches.length) return arrowOfLines(lines);
  const at = leavesOf(lines);
  const last = at.indexOf(Math.max(...at));
  return arrowOfLines({ line: armLine(lines, last + 1), branches: lines.branches.filter((_, i) => i !== last) });
}

/** The whole of the line from the tail to a head. */
function armLine(lines: ArrowLines, head: number): P[] {
  if (head === 0) return lines.line;
  const b = lines.branches[head - 1];
  return [...cutAt(lines.line, nearestOn(lines.line, b[0]).s)[0], ...b.slice(1)];
}

// --- dragged ----------------------------------------------------------------

/** How an end is taken to the pointer: how near a place it snaps to it goes there, the shortest a stretch is drawn, and whether it goes freely, a pause having let go of the snaps. */
export type EndTaken = { near: number; shortest: number; free?: boolean };

/** The end of a straight stretch from `from` for the pointer at `p`: its direction in steps of 15 degrees, or free - as an arrow's end is. */
function turnedTo(from: P, p: P, { shortest, free }: EndTaken): P {
  const angle = Math.atan2(p.y - from.y, p.x - from.x);
  const way = free ? angle : steppedAngle(angle, ARROW_STEP);
  return on(from, { x: Math.cos(way), y: Math.sin(way) }, Math.max(shortest, dist(from, p)));
}

/** The nearest of `places` within `near` of `v`, or `v`. */
const snapped = (v: number, places: readonly number[], near: number): number =>
  places.reduce((best, q) => (Math.abs(q - v) <= near && (best === v || Math.abs(q - v) < Math.abs(best - v)) ? q : best), v);

/**
 * The arrow with one of its heads - 0, the one at its own point; k, branch
 * k's - taken to the pointer at `p`, its other heads and its shaft staying
 * where they are. After a corner, the two stretches to the head keep the
 * ways they run, the corner going where they meet, so that a level stretch
 * stays level: the head as far on as another, or as far out to the other
 * side, where near it; straight out, where it is all but there; and the
 * line's own head on along the line, where near that. A branch that runs
 * straight turns about where it leaves, in steps of 15 degrees.
 */
export function headTaken(a: LaidArrow, head: number, p: P, how: EndTaken): ArrowPlace {
  const { near, shortest, free } = how;
  const lines = arrowLines(a);
  const own = ownLine(lines, head);
  const tips = [lines.line[lines.line.length - 1], ...lines.branches.map((b) => b[b.length - 1])].filter((_, i) => i !== head);
  const n = own.length;
  let next: P[];
  const bends = n > 2 && Math.abs(cross(unit(own[n - 3], own[n - 2]), unit(own[n - 2], own[n - 1]))) > 0.2;
  if (!bends && (head > 0 || n > 2)) next = [...own.slice(0, n - 1), turnedTo(own[n - 2], p, how)];
  else {
    const base = bends ? own[n - 3] : own[n - 2];
    const on2 = unit(own[n - 2], own[n - 1]);
    const out = bends ? unit(base, own[n - 2]) : left(on2);
    const det = cross(out, on2);
    const parts = (q: P) => ({ out: cross(less(q, base), on2) / det, on: cross(out, less(q, base)) / det });
    const at = parts(p);
    const others = tips.map(parts);
    let s = free ? at.out : snapped(at.out, others.map((o) => -o.out), near);
    let r = free ? at.on : snapped(at.on, [0, ...others.map((o) => o.on)], near);
    // (the line's own head back on its line, as good as straight: no corner; a branch, always clear of what it leaves)
    const straight = free ? shortest / 6 : near;
    const leaves = own.slice(0, bends ? n - 2 : n - 1);
    if (Math.abs(s) <= straight && (head === 0 || leaves.length > 1)) next = [...leaves, on(base, on2, Math.max(shortest, r))];
    else {
      if (Math.abs(s) < shortest) s = s < 0 ? -shortest : shortest;
      if (r !== 0 && Math.abs(r) < shortest) r = free ? r : r < 0 ? -shortest : shortest;
      const corner = on(base, out, s);
      next = r === 0 ? [...leaves, corner] : [...leaves, corner, on(corner, on2, r)];
    }
  }
  if (head > 0) return arrowOfLines({ line: lines.line, branches: lines.branches.map((b, i) => (i === head - 1 ? next : b)) });
  const upTo = cutAt(lines.line, Math.max(0, ...leavesOf(lines)))[0];
  return arrowOfLines({ line: [...upTo, ...next.slice(1)], branches: lines.branches });
}

/** The arrow with its tail taken to the pointer at `p`: its first stretch turned about where it first parts or turns, in steps of 15 degrees, every head staying where it is. */
export function tailTaken(a: LaidArrow, p: P, how: EndTaken): ArrowPlace {
  const lines = arrowLines(a);
  const at = Math.min(...leavesOf(lines), lines.line.length > 2 ? dist(lines.line[0], lines.line[1]) : Infinity);
  const rest = cutAt(lines.line, at)[1];
  return arrowOfLines({ line: [turnedTo(rest[0], p, how), ...rest], branches: lines.branches });
}

/** The arrow with branch k leaving its line at the point nearest the pointer at `p` - no nearer either end of the line than `shortest`; where another leaves it, near that - its point where it is, and its first stretch the way it ran. */
export function leaveTaken(a: LaidArrow, k: number, p: P, { near, shortest }: EndTaken): ArrowPlace {
  const lines = arrowLines(a);
  const total = pathLength(lines.line);
  const s = snapped(nearestOn(lines.line, p).s, leavesOf(lines).filter((_, i) => i !== k - 1), near);
  const at = pointAlong(lines.line, Math.max(Math.min(shortest, total / 2), Math.min(total - Math.min(shortest, total / 2), s))).at;
  return arrowOfLines({ line: lines.line, branches: lines.branches.map((b, i) => (i === k - 1 ? leavingFrom(b, at) : b)) });
}

/** The branch `b` leaving the arrow's line at `at` instead: its first stretch the way it ran, where it has a corner to take that up, and its point where it is. */
function leavingFrom(b: readonly P[], at: P): P[] {
  if (b.length < 3) return [at, ...b.slice(1)];
  const [u, v] = [unit(b[0], b[1]), unit(b[1], b[2])];
  const det = cross(u, v);
  return Math.abs(det) > 0.2 ? [at, on(at, u, cross(less(b[2], at), v) / det), ...b.slice(2)] : [at, ...b.slice(1)];
}

/** The arrow with its line (`head` 0) or branch k's run through `points`, a corner of it moved, made or taken away: every head where it is, and each branch leaving the line where that now goes by, its first stretch as it ran. */
export function lineTaken(a: LaidArrow, head: number, points: readonly P[]): ArrowPlace {
  const lines = arrowLines(a);
  if (head > 0) return arrowOfLines({ line: lines.line, branches: lines.branches.map((b, i) => (i === head - 1 ? points.slice() : b)) });
  const total = pathLength(points);
  return arrowOfLines({
    line: points.slice(),
    branches: lines.branches.map((b) => leavingFrom(b, pointAlong(points, Math.min(total, nearestOn(points, b[0]).s)).at)),
  });
}

/** An arrow's corners and branches with each point `k` times as far across the arrow - a drawing made that much larger, its length grown apart; or (-1) turned over. */
export function acrossBy({ corners, branches }: Pick<ArrowForm, "corners" | "branches">, k: number): { corners?: ArrowCorner[]; branches?: ArrowBranch[] } {
  const put = (c: ArrowCorner): ArrowCorner => ({ along: c.along, across: c.across * k });
  return {
    ...(corners ? { corners: corners.map(put) } : {}),
    ...(branches ? { branches: branches.map((b) => ({ leaves: b.leaves, ...(b.corners ? { corners: b.corners.map(put) } : {}), to: put(b.to) })) } : {}),
  };
}

/** The points an arrow reaches on the page: its tail, the corners it turns at, its point - and each of its branches', where it has them. */
export function arrowReach(a: LaidArrow): P[] {
  const { line, branches } = arrowLines(a);
  return [...line, ...branches.flatMap((b) => b.slice(1))];
}

/** Which of an arrow's heads the point `p` of the page is by: the one on whose own part of its lines it is nearest - none on the shaft they share, or where it has one head. */
export function headBy(a: LaidArrow, p: P): number | null {
  const lines = arrowLines(a);
  if (!lines.branches.length) return null;
  const offs = [shaft(lines), ...Array.from({ length: lines.branches.length + 1 }, (_, k) => ownLine(lines, k))].map((q) => nearestOn(q, p).off);
  const best = offs.indexOf(Math.min(...offs));
  return best === 0 ? null : best - 1;
}

// --- its words ---------------------------------------------------------------

/** The longest stretch of the line through `points`: its middle, which way it runs, how long it is. */
function longest(points: readonly P[]): SchemeArrow {
  let best = 1;
  for (let i = 2; i < points.length; i++) if (dist(points[i - 1], points[i]) > dist(points[best - 1], points[best]) + SAME) best = i;
  const [p, q] = [points[best - 1], points[best]];
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, angle: Math.atan2(q.y - p.y, q.x - p.x), length: dist(p, q) };
}

/**
 * The straight lines a branched arrow's words are over and under: the shaft
 * its heads share (`head` null), its longest stretch; and for each head, the
 * stretch it is at the end of. None for an arrow with one head
 * (lib/chem/reactionScheme `wordsLine`).
 */
export function headLines(a: LaidArrow): { head: number | null; line: SchemeArrow }[] {
  const lines = arrowLines(a);
  if (!lines.branches.length) return [];
  return [
    { head: null, line: longest(shaft(lines)) },
    ...Array.from({ length: lines.branches.length + 1 }, (_, head) => ({ head, line: longest(ownLine(lines, head).slice(-2)) })),
  ];
}

/** The straight lines an arrow's words are over and under, each as the arrow lying there: its own (`wordsLine`), or a branched arrow's (`headLines`). */
export function wordsLines<A extends LaidArrow>(a: A): A[] {
  const lines = headLines(a);
  if (!lines.length) return [wordsLine(a)];
  const { corners: _corners, branches: _branches, ...rest } = a;
  return lines.map(({ line }) => ({ ...rest, ...line }) as unknown as A);
}

/** How far the point `p` is from an arrow's straight line. */
const offLine = (line: SchemeArrow, p: P): number => {
  const { from, to } = arrowEnds(line);
  return nearestOn([from, to], p).off;
};

/** Which of a branched arrow's words' lines the point `p` is by: the nearest, by its head - null, the shaft's, and for an arrow with one head. */
export function wordsHead(a: LaidArrow, p: P): number | null {
  const lines = headLines(a);
  return lines.length ? lines.reduce((best, l) => (offLine(l.line, p) < offLine(best.line, p) - SAME ? l : best)).head : null;
}

/** Words by an arrow: where their middle is, and how far they reach either way of it. */
type By = { x: number; y: number; halfW: number; halfH: number };

/**
 * A branched arrow drawn out for its words (lib/chem/captions `wordsNeed`),
 * along its shaft, so that it reaches `past` beyond them at either end: its
 * tail further back; its heads further on, all of them alike, so that those
 * level stay level; and where its branches leave it moved on or back, so
 * that no line that turns there runs through words on the side it turns to.
 * `counts` says which words draw out the line they are by: those on the
 * middle of a head's own stretch, or of the whole line, as over an arrow
 * with one head. Words by a stretch square to the shaft draw out nothing.
 * The arrow itself, where they all have room.
 */
export function drawnOutFor<A extends LaidArrow>(a: A, words: readonly By[], past: number, counts: (w: By, line: SchemeArrow) => boolean): A {
  const lines = arrowLines(a);
  const o = lines.line[0];
  const u = unit(o, lines.line[1]);
  const along = (p: P) => dot(less(p, o), u);
  const leaves = lines.branches.map((b) => along(b[0]));
  const [first, last] = [Math.min(...leaves), Math.max(...leaves)];
  const far = Math.max(...[lines.line, ...lines.branches].map((l) => along(l[l.length - 1])));
  const own = headLines(a);
  const whole = lines.line.length === 2 ? longest(lines.line) : null;
  // (the ways the lines go on from where the shaft ends, and from where a head's own stretch begins: words on such a side are kept clear of there)
  const after = [ownLine(lines, 0)[1], ...lines.branches.map((b) => b[1])];
  const turnsTo = (head: number | null, side: number): boolean => {
    if (head == null) return after.some((p) => Math.sign(sideOf(p, o, u)) === side);
    const mine = ownLine(lines, head);
    const start = mine[mine.length - 2];
    const v = unit(start, mine[mine.length - 1]);
    const others = mine.length > 2 ? [mine[mine.length - 3]] : after.filter((_, k) => k !== head);
    return others.some((p) => Math.sign(sideOf(p, start, v)) === side);
  };
  let tail = 0;
  let point = far;
  let onTo = first;
  let backTo = last;
  for (const w of words) {
    const head = wordsHead(a, w);
    const { line } = own.find((l) => l.head === head)!;
    if (!counts(w, line) && !(head === 0 && whole && counts(w, whole))) continue;
    const v = { x: Math.cos(line.angle), y: Math.sin(line.angle) };
    if (Math.abs(dot(v, u)) < 0.5) continue;
    const half = Math.abs(u.x) * w.halfW + Math.abs(u.y) * w.halfH + past;
    const side = Math.sign(cross(v, less(w, line)));
    const clear = turnsTo(head, side);
    if (head == null && clear) onTo = Math.max(onTo, along(w) + half);
    else point = Math.max(point, along(w) + half);
    if (head != null && clear) backTo = Math.min(backTo, along(w) - half);
    else tail = Math.min(tail, along(w) - half);
  }
  // (halfway, where the words before it and past it would meet)
  const [forth, back] = [onTo - first, backTo - last];
  const moved = forth > 0 && back < 0 ? (forth + back) / 2 : forth + back;
  tail = Math.min(tail, moved);
  point = Math.max(point, far + moved);
  if (moved === 0 && tail === 0 && point === far) return a;
  const to = (p: P): P => {
    const s = along(p);
    if (s <= SAME) return on(p, u, tail);
    if (s <= last + SAME) return on(p, u, moved);
    return on(p, u, moved + ((s - last) * (point - moved - last)) / (far - last) - (s - last));
  };
  return laid(a, arrowOfLines({ line: lines.line.map(to), branches: lines.branches.map((b) => b.map(to)) }));
}

/** `a` lying as `place` says. */
export function laid<A extends LaidArrow>(a: A, place: ArrowPlace): A {
  const { corners: _corners, branches: _branches, ...rest } = a;
  const { corners, branches, ...at } = place;
  return { ...rest, ...at, ...(corners ? { corners } : {}), ...(branches ? { branches } : {}) } as unknown as A;
}

// --- what it says -------------------------------------------------------------

type ReadAtom = { id: number; x: number; y: number; sgroups?: readonly { id: number }[] };
type ReadBond = { a: number; b: number; endpoints?: readonly number[] };

/** The atoms of each structure of a drawing: joined by its bonds, a haptic bond's to the atoms it reaches, an Sgroup's to one another. */
function structuresOf<A extends ReadAtom>(model: { atoms: readonly A[]; bonds: readonly ReadBond[] }): A[][] {
  const next = new Map<number, number[]>(model.atoms.map((a) => [a.id, []]));
  const join = (a: number, b: number) => {
    next.get(a)?.push(b);
    next.get(b)?.push(a);
  };
  for (const b of model.bonds) {
    join(b.a, b.b);
    for (const e of b.endpoints ?? []) join(b.a, e);
  }
  const first = new Map<number, number>();
  for (const a of model.atoms)
    for (const g of a.sgroups ?? []) {
      const at = first.get(g.id);
      if (at == null) first.set(g.id, a.id);
      else join(at, a.id);
    }
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const seen = new Set<number>();
  const out: A[][] = [];
  for (const a of model.atoms) {
    if (seen.has(a.id)) continue;
    const ids = [a.id];
    seen.add(a.id);
    for (let i = 0; i < ids.length; i++)
      for (const id of next.get(ids[i])!)
        if (byId.has(id) && !seen.has(id)) {
          seen.add(id);
          ids.push(id);
        }
    out.push(ids.map((id) => byId.get(id)!));
  }
  return out;
}

/** Which heads something is of, and whether by a part of the lines they share: it is then given as it lies by that. */
type ByHeads = { heads: ReadonlySet<number>; along: boolean };

/** One of an arrow's reactions as it is read: to which of its heads, the arrow to it, and the drawing, the "+" signs and the page's arrows it is read beside. */
export type HeadReaction<M, A, Q extends P = P> = { head: number; arrow: A; model: M; pluses: readonly Q[]; arrows: readonly A[] };

/**
 * An arrow as everything that reads a drawn reaction reads it: an arrow to
 * each of its heads, all from its tail - a branch point in a scheme is one
 * compound taken as many ways, each a reaction of its own. (The products of
 * one reaction stand at one head, a "+" between them.) An arrow with one
 * head is itself, in the drawing as it is.
 *
 * A structure, or a "+", is of the head whose own part of the lines it
 * stands nearest, and left out of the drawing for the others; one nearest
 * what heads share - the shaft, the tail - is of each of those, and one as
 * near two heads' own parts is of both, where it lies. The page's
 * `arrows` are read beside each of them, this one in its place. Each head's
 * arrow is given straight, as the stretch the head ends, as long as the
 * whole way from the tail; and what the heads share is given as it lies by
 * the shaft, moved with it to that arrow's tail - so that what stands before
 * the tail is before it, and what stands past the head past it, whichever
 * way the branch turns between. The ids are the drawing's; the places are
 * only for reading what is of which side. None has an atom map: a map is of
 * an arrow with one head.
 */
export function reactionsOf<M extends { atoms: readonly ReadAtom[]; bonds: readonly ReadBond[] }, A extends LaidArrow, Q extends P = P>(
  model: M,
  a: A,
  pluses: readonly Q[] = [],
  arrows: readonly A[] = [],
): HeadReaction<M, A, Q>[] {
  const lines = arrowLines(a);
  if (!lines.branches.length) return [{ head: 0, arrow: a, model, pluses, arrows }];
  const heads = Array.from({ length: lines.branches.length + 1 }, (_, k) => k);
  // (the line cut where branches leave it: each part of it the way to its own head, and to each branch that leaves further on)
  const leaves = leavesOf(lines);
  const cuts = [...new Set([0, ...leaves, pathLength(lines.line)])].sort((p, q) => p - q);
  const parts = [
    ...cuts.slice(1).map((end, i) => ({ points: cutAt(cutAt(lines.line, end)[0], cuts[i])[1], heads: heads.filter((k) => k === 0 || leaves[k - 1] >= end - SAME) })),
    ...lines.branches.map((points, i) => ({ points, heads: [i + 1] })),
  ];
  const headsBy = (points: readonly P[]): ByHeads => {
    const offs = parts.map((q) => Math.min(...points.map((p) => nearestOn(q.points, p).off)));
    const nearest = Math.min(...offs);
    const by = parts.filter((_, i) => offs[i] <= nearest + SAME);
    // (as near two heads' own parts, and no part they share: of each of them, where it lies - what stands level between two heads)
    return { heads: new Set(by.flatMap((q) => q.heads)), along: by.some((q) => q.heads.length > 1) };
  };
  const of = new Map<number, ByHeads>();
  for (const atoms of structuresOf(model)) {
    const mine = headsBy(atoms);
    for (const p of atoms) of.set(p.id, mine);
  }
  const plusOf = pluses.map((p) => headsBy([p]));
  const arrowOf = arrows.map((b) => headsBy(arrowReach(b)));
  const tail = lines.line[0];
  const u = unit(tail, lines.line[1]);
  const { corners: _corners, branches: _branches, atomMap: _map, ...one } = a as A & { atomMap?: unknown };
  return heads.map((k) => {
    const way = armLine(lines, k);
    const point = way[way.length - 1];
    const v = unit(way[way.length - 2], point);
    const length = pathLength(way);
    const from = on(point, v, -length);
    const shared = (p: P): P => on(on(from, v, dot(less(p, tail), u)), left(v), cross(u, less(p, tail)));
    const placed = <T extends P>(p: T, mine: ByHeads): T => (mine.along ? { ...p, ...shared(p) } : p);
    const held = (id: number) => of.get(id)?.heads.has(k) ?? false;
    const middle = on(from, v, length / 2);
    const arrow = { ...one, x: middle.x, y: middle.y, angle: Math.atan2(v.y, v.x), length } as unknown as A;
    // (another by what they share is turned as that is)
    const beside = (b: A, mine: ByHeads): A => (mine.along ? { ...b, ...shared(b), angle: b.angle + Math.atan2(cross(u, v), dot(u, v)) } : b);
    return {
      head: k,
      arrow,
      model: { ...model, atoms: model.atoms.filter((p) => held(p.id)).map((p) => placed(p, of.get(p.id)!)), bonds: model.bonds.filter((b) => held(b.a) && held(b.b)) },
      pluses: pluses.flatMap((p, i) => (plusOf[i].heads.has(k) ? [placed(p, plusOf[i])] : [])),
      arrows: arrows.map((b, i) => (b === a ? arrow : beside(b, arrowOf[i]))),
    };
  });
}

/** An arrow as another beside it is read: itself - or, of one with several heads, as many straight arrows, from its tail to each of them, each with an id of its own (no whole number, but the first's). */
export function headArrows<A extends LaidArrow & { id: number }>(a: A): A[] {
  const { line, branches } = arrowLines(a);
  if (!branches.length) return [a];
  return [line, ...branches].map((l, k) => ({ ...laid(a, arrowOfLines({ line: [line[0], l[l.length - 1]], branches: [] })), id: a.id + k / (branches.length + 1) }));
}

/** An arrow's heads in reading order, by where each is: rows top to bottom, each left to right (lib/chem/reactionScheme `inReadingOrder`). */
export function headsInOrder(a: LaidArrow, rowGap: number): number[] {
  const { line, branches } = arrowLines(a);
  return inReadingOrder([line, ...branches].map((l, head) => ({ head, at: l[l.length - 1] })), (h) => h.at, rowGap).map((h) => h.head);
}

/** The compounds on an arrow's sides (lib/chem/reactionScheme `stepSides`): at its tail, and past each of its heads, those in reading order. */
export function headSides(
  model: { atoms: readonly ReadAtom[]; bonds: readonly ReadBond[] },
  a: LaidArrow,
  pluses: readonly P[],
  bondLength: number,
): { reactants: number[][]; heads: { head: number; products: number[][] }[] } {
  const reactions = reactionsOf(model, a, pluses);
  if (reactions.length === 1) {
    const { reactants, products } = stepSides(model, a, pluses, bondLength);
    return { reactants, heads: [{ head: 0, products }] };
  }
  const at = new Map(model.atoms.map((p) => [p.id, p]));
  // (in reading order where they are drawn, not where they were moved to be read)
  const inOrder = (side: number[][]) =>
    inReadingOrder(
      side,
      (ids) => {
        const [xs, ys] = [ids.map((id) => at.get(id)!.x), ids.map((id) => at.get(id)!.y)];
        return { x: (least(xs) + greatest(xs)) / 2, y: (least(ys) + greatest(ys)) / 2 };
      },
      bondLength / 2,
    );
  const sides = new Map(reactions.map((r) => [r.head, stepSides(r.model, r.arrow, r.pluses, bondLength)]));
  // (what stands at the tail is before every head; read from any of them, it is once)
  const reactants = new Map([...sides.values()].flatMap((s) => s.reactants).map((ids) => [[...ids].sort((p, q) => p - q).join(), ids]));
  return {
    reactants: inOrder([...reactants.values()]),
    heads: headsInOrder(a, bondLength / 2).map((head) => ({ head, products: inOrder(sides.get(head)!.products) })),
  };
}

// --- drawn as it changes --------------------------------------------------------

/** `points` with a corner for each of `like`'s: its own, where it has as many; else the points of it nearest those - lying on it, so that it is drawn as it was. */
function cornersFor(points: readonly P[], like: readonly P[]): P[] {
  if (points.length >= like.length) return points.slice();
  const at = like.slice(1, -1).map((q) => nearestOn(points, q).s);
  const own = points.slice(1, -1).map((q) => nearestOn(points, q).s);
  // (each of its own corners kept, in place of the nearest of those)
  for (const s of own) at[at.reduce((best, q, i) => (Math.abs(q - s) < Math.abs(at[best] - s) ? i : best), 0)] = s;
  return [points[0], ...at.sort((p, q) => p - q).map((s) => pointAlong(points, s).at), points[points.length - 1]];
}

/** The two arrows with as many corners on each line of the one as of the other, each drawn as it was, where they have as many heads: to go over from one to the other point by point. */
export function matched(was: ArrowLines, to: ArrowLines): [ArrowLines, ArrowLines] | null {
  if (was.branches.length !== to.branches.length) return null;
  const both = (a: readonly P[], b: readonly P[]): [P[], P[]] => [cornersFor(a, b), cornersFor(b, a)];
  const line = both(was.line, to.line);
  const branches = was.branches.map((b, i) => both(b, to.branches[i]));
  return [
    { line: line[0], branches: branches.map((b) => b[0]) },
    { line: line[1], branches: branches.map((b) => b[1]) },
  ];
}

/** The same arrow, its lines so taken that `head` is its last branch's. */
function headLast(a: LaidArrow, head: number): ArrowLines {
  const lines = arrowLines(a);
  if (head > 0) return { line: lines.line, branches: [...lines.branches.filter((_, i) => i !== head - 1), lines.branches[head - 1]] };
  const at = leavesOf(lines);
  const last = at.indexOf(Math.max(...at));
  return { line: armLine(lines, last + 1), branches: [...lines.branches.filter((_, i) => i !== last), ownLine(lines, 0)] };
}

/** `lines` with the last branch drawn in to where it leaves the line. */
const lastDrawnIn = ({ line, branches }: ArrowLines): ArrowLines => ({ line, branches: branches.map((b, i) => (i === branches.length - 1 ? b.map(() => b[0]) : b)) });

/** Whether two arrows lie alike. */
function alike(a: LaidArrow, b: LaidArrow): boolean {
  const both = matched(arrowLines(a), arrowLines(b));
  const near = 1e-6 * (1 + a.length);
  return !!both && [0, ...both[0].branches.map((_, i) => i + 1)].every((k) => {
    const [p, q] = both.map((l) => (k === 0 ? l.line : l.branches[k - 1]));
    return p.length === q.length && p.every((x, i) => dist(x, q[i]) < near);
  });
}

/**
 * Between an arrow and the same with one head more or one head less, as made
 * (`was`, `now`): which head that is, and of which of the two - none where
 * they differ in anything else.
 */
export function headBetween(was: LaidArrow, now: LaidArrow): { head: number; more: boolean } | null {
  const [n, m] = [headsOf(was), headsOf(now)];
  if (Math.abs(n - m) !== 1) return null;
  const [larger, smaller] = m > n ? [now, was] : [was, now];
  for (let head = Math.max(n, m) - 1; head >= 0; head--) if (alike(laid(larger, headRemoved(larger, head)), smaller)) return { head, more: m > n };
  return null;
}

/** How a head comes or goes, the arrow drawn with it (`a`): from its branch drawn in to where it leaves to it whole - the two to go over between. */
export function headGrown(a: LaidArrow, head: number): { without: ArrowPlace; whole: ArrowPlace } {
  const whole = headLast(a, head);
  return { without: arrowOfLines(lastDrawnIn(whole), true), whole: arrowOfLines(whole, true) };
}
