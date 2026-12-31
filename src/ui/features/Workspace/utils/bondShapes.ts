/**
 * A bond drawn as one kind and then as another - a line, a wedge, a bar, the
 * strokes of a hashed or a dashed bond, a wave, an arrow - gone over by its
 * shape alone: ink is ink in every frame, and nothing of it is see-through.
 *
 * What is solid is cut where the gaps are to be: each stroke is at first the
 * piece of it from the middle of the one gap to the middle of the next, so
 * that together they are the whole of it, and draws in from there to what it
 * is at rest. A wave grows out of the line it swings about, an arrow's head
 * out of the line's end. Back again, the same way. Two kinds with nothing in
 * common - a wave and strokes, a wedge and the same turned round - go by the
 * plain line, which is there half way.
 *
 * All of it is reckoned along the bond, `x` from its one atom and `y` to its
 * left, in the bond's place at the end (./layoutOnWay takes it to the page).
 */
import type { Vec2 } from "../../../../lib/chem/layout2d";

/** One piece of ink: its outline from right to left across its near end, and from left to right across its far one. */
export type Piece = { near: Vec2[]; far: Vec2[] };
/** What lies in a row along the bond: pieces of ink, or the line of a wave. */
export type Strand = { pieces: Piece[] } | { wave: Vec2[] };
/** A bond as it is drawn; `heads` the arrows' heads, each its base's one corner, its point and the other. */
export type Figure = { strands: Strand[]; heads: Vec2[][] };
/** What a mark of a bond on its way is, to be known again where the bond changes once more meanwhile: a piece by how many points its near end has. */
export type As = number | "wave" | "head";
/** One mark on its way, from its points to as many others, over which part of the way it is there. */
export type Move = { kind: "lines" | "polys" | "fills"; from: Vec2[]; to: Vec2[]; when: readonly [number, number]; as: As };
/** From where to where a plain line would run. */
export type Run = readonly [number, number];

const ARC = 4;
const WHOLE_WAY = [0, 1] as const;

/** A quarter of a circle or a half, about `c`, from the angle `a` on by `by`. */
const arc = (c: Vec2, r: number, a: number, by: number, n = ARC): Vec2[] => Array.from({ length: n + 1 }, (_, i) => ({ x: c.x + r * Math.cos(a + (by * i) / n), y: c.y + r * Math.sin(a + (by * i) / n) }));

/** A line `half` a width either side, its ends round where said, as a piece. */
export function lineOf(p: Vec2, q: Vec2, half: number, round: readonly [boolean, boolean]): Piece {
  if (Math.abs(q.x - p.x) >= Math.abs(q.y - p.y)) {
    const [a, b, ra, rb] = p.x <= q.x ? [p, q, ...round] : [q, p, round[1], round[0]];
    const t = Math.atan2(b.y - a.y, b.x - a.x);
    const side = (c: Vec2, k: number) => ({ x: c.x - k * half * Math.sin(t), y: c.y + k * half * Math.cos(t) });
    return {
      near: ra ? arc(a, half, t - Math.PI / 2, -Math.PI, 2 * ARC) : [side(a, -1), side(a, 1)],
      far: rb ? arc(b, half, t + Math.PI / 2, -Math.PI, 2 * ARC) : [side(b, 1), side(b, -1)],
    };
  }
  // (across the bond, a hash)
  const [low, high, rl, rh] = p.y <= q.y ? [p, q, ...round] : [q, p, round[1], round[0]];
  const corner = (c: Vec2, x: number) => ({ x: c.x + x * half, y: c.y });
  return {
    near: [...(rl ? arc(low, half, -Math.PI / 2, -Math.PI / 2) : [corner(low, -1)]), ...(rh ? arc(high, half, Math.PI, -Math.PI / 2) : [corner(high, -1)])],
    far: [...(rh ? arc(high, half, Math.PI / 2, -Math.PI / 2) : [corner(high, 1)]), ...(rl ? arc(low, half, 0, -Math.PI / 2) : [corner(low, 1)])],
  };
}

/** An outline as a piece: what of it is before its middle, along the bond, its near end. */
export function pieceOf(points: readonly Vec2[]): Piece {
  let area = 0;
  points.forEach((p, i) => (area += p.x * points[(i + 1) % points.length].y - points[(i + 1) % points.length].x * p.y));
  const all = area > 0 ? [...points].reverse() : [...points];
  const [a, b] = extent(all, "x");
  const near = (i: number) => all[((i % all.length) + all.length) % all.length].x < (a + b) / 2 - 1e-9;
  const first = Math.max(0, all.findIndex((_, i) => near(i) && !near(i - 1)));
  const turned = [...all.slice(first), ...all.slice(0, first)];
  const end = turned.findIndex((_, i) => !near(first + i));
  const n = Math.max(1, Math.min(turned.length - 1, end < 0 ? turned.length >> 1 : end));
  return { near: turned.slice(0, n), far: turned.slice(n) };
}

/** The least and the most of `points` along the bond, or across it. */
function extent(points: readonly Vec2[], by: "x" | "y"): [number, number] {
  let [least, most] = [Infinity, -Infinity];
  for (const p of points) [least, most] = [Math.min(least, p[by]), Math.max(most, p[by])];
  return [least, most];
}
const pointsIn = (s: Strand): Vec2[] => ("wave" in s ? s.wave : s.pieces.flatMap((p) => [...p.near, ...p.far]));
const middle = ([a, b]: readonly [number, number]) => (a + b) / 2;
const span = ([a, b]: readonly [number, number]) => b - a;
const spanOf = (p: Piece) => extent([...p.near, ...p.far], "x");

/** From where to where a figure is drawn along its bond. */
export const extentOf = (f: Figure): Run => extent([...f.strands.flatMap(pointsIn), ...f.heads.flat()], "x");

/** Pieces that lie one after the other, as strands: those as far to one side of the bond as one another, within `half` a line. */
export function strandsOf(pieces: readonly Piece[], half: number): Strand[] {
  const at = pieces.map((p) => ({ p, y: middle(extent([...p.near, ...p.far], "y")), x: middle(spanOf(p)) })).sort((a, b) => a.y - b.y);
  const out: { y: number; its: typeof at }[] = [];
  for (const q of at) {
    const last = out[out.length - 1];
    if (last && q.y - last.y < 2 * half) last.its.push(q);
    else out.push({ y: q.y, its: [q] });
  }
  return out.map((s) => ({ pieces: s.its.sort((a, b) => a.x - b.x).map((q) => q.p) }));
}

/** `a` and `b`, two lines of points, each with the other's points put in as far along: as many of both, and neither's shape another. */
function matched(a: readonly Vec2[], b: readonly Vec2[], by: "length" | "x"): [Vec2[], Vec2[]] {
  const shares = (l: readonly Vec2[]) => {
    const out = [0];
    for (let i = 1; i < l.length; i++) out.push(out[i - 1] + (by === "x" ? Math.max(0, l[i].x - l[i - 1].x) : Math.hypot(l[i].x - l[i - 1].x, l[i].y - l[i - 1].y)));
    const all = out[out.length - 1];
    return out.map((v, i) => (all > 1e-12 ? v / all : i / Math.max(1, l.length - 1)));
  };
  const [p, q] = [shares(a), shares(b)];
  const all: number[] = [];
  for (const t of [...p, ...q].sort((x, y) => x - y)) if (!all.length || t - all[all.length - 1] > 1e-7) all.push(t);
  const along = (l: readonly Vec2[], s: readonly number[]) => {
    let i = 1;
    return all.map((t): Vec2 => {
      while (i < l.length - 1 && s[i] < t - 1e-7) i++;
      if (l.length < 2) return l[0];
      const u = s[i] > s[i - 1] ? Math.max(0, Math.min(1, (t - s[i - 1]) / (s[i] - s[i - 1]))) : 1;
      return { x: l[i - 1].x + (l[i].x - l[i - 1].x) * u, y: l[i - 1].y + (l[i].y - l[i - 1].y) * u };
    });
  };
  return [along(a, p), along(b, q)];
}

/** `p` cut across at each of `at`: its cells, one after the other, that together are the whole of it. */
export function cellsOf(p: Piece, at: readonly number[]): Piece[] {
  if (!at.length) return [p];
  const all = [...p.near, ...p.far];
  /** What of `points` lies past `x`, or before it. */
  const kept = (points: readonly Vec2[], x: number, past: boolean): Vec2[] =>
    points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length];
      const [ia, ib] = [past ? a.x >= x : a.x <= x, past ? b.x >= x : b.x <= x];
      const u = (x - a.x) / (b.x - a.x);
      return [...(ia ? [a] : []), ...(ia !== ib ? [{ x, y: a.y + (b.y - a.y) * u }] : [])];
    });
  const edge = (points: readonly Vec2[], x: number): [Vec2, Vec2] => {
    const [low, high] = extent(points.filter((q) => Math.abs(q.x - x) < 1e-9), "y");
    return Number.isFinite(low) ? [{ x, y: low }, { x, y: high }] : [{ x, y: 0 }, { x, y: 0 }];
  };
  const [least, most] = extent(all, "x");
  const cuts = at.map((x) => Math.max(least, Math.min(most, x)));
  return Array.from({ length: cuts.length + 1 }, (_, k) => {
    const [a, b] = [k ? cuts[k - 1] : null, k < cuts.length ? cuts[k] : null];
    const cell = kept(a == null ? all : kept(all, a, true), b ?? Infinity, false);
    const near = a == null ? null : edge(cell, a);
    const far = b == null ? null : edge(cell, b);
    // (a corner of the outline between two cuts is on the way from the one to the other: the far end's)
    const rest = cell.filter((q) => (a == null || Math.abs(q.x - a) > 1e-9) && (b == null || Math.abs(q.x - b) > 1e-9));
    if (!near) return { near: rest.length ? rest : [edge(cell, least)[0]], far: [far![1], far![0]] };
    if (!far) {
      const first = rest.length ? rest : [near[1], near[0]];
      return { near, far: first };
    }
    const mid = middle([near[0].y + near[1].y, far[0].y + far[1].y]) / 2;
    return { near, far: [...rest.filter((q) => q.y >= mid), far[1], far[0], ...rest.filter((q) => q.y < mid)] };
  });
}

/** How much broader a strand is at its far end than at its near one, either side. */
function broader(s: Strand): number {
  if ("wave" in s) return 0;
  const one = s.pieces.length === 1;
  const half = (points: readonly Vec2[]) => span(extent(points, "y")) / 2;
  const ends = one ? [s.pieces[0].near, s.pieces[0].far] : [s.pieces[0], s.pieces[s.pieces.length - 1]].map((p) => [...p.near, ...p.far]);
  return half(ends[1]) - half(ends[0]);
}

/** Whether a strand is a plain line: as thin all along, and whole but where a bond crosses before it. */
const isLine = (s: Strand, half: number) => !("wave" in s) && s.pieces.length < 3 && s.pieces.every((p) => span(extent([...p.near, ...p.far], "y")) < 2.5 * half);

/** Which of the fewer pieces each of the more is cut from - where the two are to be gone over between as they are. */
function cutFrom(fewer: readonly Piece[], more: readonly Piece[]): number[] | null {
  if (fewer.length === more.length) return more.map((_, k) => k);
  if (fewer.length === 1) return more.map(() => 0);
  const of = fewer.map(spanOf);
  const within = more.map((p) => of.findIndex(([a, b]) => middle(spanOf(p)) >= a && middle(spanOf(p)) <= b));
  if (within.every((k) => k >= 0)) return within;
  // (a row of strokes of one kind, a few more of them for a bond grown longer: one parts in two)
  const across = (p: Piece) => span(extent([...p.near, ...p.far], "y")) > span(spanOf(p));
  if (more.length <= 1.5 * fewer.length && across(fewer[0]) === across(more[0])) return more.map((_, k) => Math.floor(((k + 0.5) * fewer.length) / more.length));
  return null;
}

/** Whether `a` goes over to `b` as it is, not by the plain line. */
function straight(a: Strand, b: Strand, half: number): boolean {
  if ("wave" in a || "wave" in b) return ("wave" in a || isLine(a, half)) && ("wave" in b || isLine(b, half));
  const [ta, tb] = [broader(a), broader(b)];
  if (ta * tb < 0 && Math.min(Math.abs(ta), Math.abs(tb)) > half / 2) return false;
  return (a.pieces.length <= b.pieces.length ? cutFrom(a.pieces, b.pieces) : cutFrom(b.pieces, a.pieces)) != null;
}

/** The way of one strand to another. */
function strandMoves(a: Strand, b: Strand, when: Move["when"]): Move[] {
  if ("wave" in a || "wave" in b) {
    const line = (s: Strand): Vec2[] => {
      if ("wave" in s) return s.wave;
      const y = middle(extent(pointsIn(s), "y"));
      const [from, to] = extent(pointsIn(s), "x");
      const by = Math.min(span(extent(pointsIn(s), "y")) / 2, (to - from) / 4);
      const round = "pieces" in s ? [s.pieces[0].near.length > 2, s.pieces[s.pieces.length - 1].far.length > 2] : [false, false];
      return [{ x: from + (round[0] ? by : 0), y }, { x: to - (round[1] ? by : 0), y }];
    };
    const [p, q] = matched(line(a), line(b), "x");
    return [
      ...p.slice(1).map((_, i): Move => ({ kind: "lines", from: [p[i], p[i + 1]], to: [q[i], q[i + 1]], when, as: "wave" })),
      ...p.map((_, i): Move => ({ kind: "fills", from: [p[i]], to: [q[i]], when, as: "wave" })),
    ];
  }
  const back = a.pieces.length > b.pieces.length;
  const [fewer, more] = back ? [b.pieces, a.pieces] : [a.pieces, b.pieces];
  const from = cutFrom(fewer, more) ?? more.map(() => 0);
  const out: Move[] = [];
  const put = (p: Piece, q: Piece) => {
    const [near, far] = [matched(p.near, q.near, "length"), matched(p.far, q.far, "length")];
    const [x, y] = [[...near[0], ...far[0]], [...near[1], ...far[1]]];
    out.push({ kind: "polys", from: back ? y : x, to: back ? x : y, when, as: near[0].length });
  };
  fewer.forEach((p, i) => {
    const its = more.filter((_, k) => from[k] === i);
    if (its.length) cellsOf(p, its.slice(1).map((q, k) => (spanOf(its[k])[1] + spanOf(q)[0]) / 2)).forEach((cell, k) => put(cell, its[k]));
    else put(p, [...more].sort((x, y) => Math.abs(middle(spanOf(x)) - middle(spanOf(p))) - Math.abs(middle(spanOf(y)) - middle(spanOf(p))))[0]);
  });
  return out;
}

/** Which of `b` each of `a` goes to, by how far each lies to its side: as many, in their order, so that they go beside one another; else the nearest first, and each left over with the nearest. */
export function sideBySide(a: readonly number[], b: readonly number[]): [number, number][] {
  const order = (l: readonly number[]) => l.map((_, i) => i).sort((i, j) => l[i] - l[j] || i - j);
  if (a.length === b.length) {
    const [p, q] = [order(a), order(b)];
    return p.map((i, k) => [i, q[k]]);
  }
  const all = a.flatMap((y, i) => b.map((z, j) => ({ i, j, far: Math.abs(y - z) }))).sort((x, y) => x.far - y.far);
  const [ia, ib] = [new Set<number>(), new Set<number>()];
  const out: [number, number][] = [];
  for (const over of [false, true])
    for (const { i, j } of all) {
      if (over ? ia.has(i) && ib.has(j) : ia.has(i) || ib.has(j)) continue;
      ia.add(i);
      ib.add(j);
      out.push([i, j]);
    }
  return out;
}

/** The way of a bond drawn as `a` to it drawn as `b`: a plain line there would run `run`, `half` a width either side. */
export function shapeWay(a: Figure, b: Figure, run: Run, half: number): Move[] {
  const sideOf = (s: Strand) => middle(extent(pointsIn(s), "y"));
  const pairs = (p: readonly Strand[], q: readonly Strand[]) => sideBySide(p.map(sideOf), q.map(sideOf)).map(([i, j]) => [p[i], q[j]] as const);
  const lines = (f: Figure) => f.strands.every((s) => isLine(s, half));
  const its = pairs(a.strands, b.strands);
  // (an arrow's head, its base drawn in to the line's own width: the line's end)
  const folded = (h: readonly Vec2[]) => {
    const most = Math.max(...h.map((q) => Math.abs(q.y - h[1].y)), 1e-9);
    return h.map((q) => ({ x: q.x, y: h[1].y + ((q.y - h[1].y) * half) / most }));
  };
  const heads = (f: Figure, comes: boolean, when: Move["when"]): Move[] => f.heads.map((h) => ({ kind: "polys", from: comes ? folded(h) : h, to: comes ? h : folded(h), when, as: "head" }));
  const direct = its.every(([p, q]) => straight(p, q, half)) && (!a.heads.length || lines(b)) && (!b.heads.length || lines(a));
  if (direct) {
    const same = a.heads.length === 1 && b.heads.length === 1 && Math.abs(a.heads[0][1].x - b.heads[0][1].x) < span(run) / 2;
    const turned: Move[] = same ? [{ kind: "polys", from: a.heads[0], to: b.heads[0], when: WHOLE_WAY, as: "head" }] : [...heads(a, false, WHOLE_WAY), ...heads(b, true, WHOLE_WAY)];
    return [...its.flatMap(([p, q]) => strandMoves(p, q, WHOLE_WAY)), ...turned];
  }
  const line: Strand = { pieces: [lineOf({ x: run[0], y: 0 }, { x: run[1], y: 0 }, half, [false, false])] };
  const [first, then] = [[0, 0.5], [0.5, 1]] as const;
  return [
    ...a.strands.flatMap((s) => strandMoves(s, line, first)),
    ...heads(a, false, first),
    ...b.strands.flatMap((s) => strandMoves(line, s, then)),
    ...heads(b, true, then),
  ];
}
