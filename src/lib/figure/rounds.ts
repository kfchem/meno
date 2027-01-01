/**
 * Circles drawn as many short pieces - a circle's outline as a polygon of straight lines, or a dashed circle, a line to each dash - told from a
 * ring of atoms, so that the circle in an aromatic ring, a bead at a bond's end or a chart's marker is one round curve and never forty bonds.
 * A ring of atoms has sides as long as the figure's other bonds; a circle's pieces are far shorter.
 */
import { circleThrough } from "./charges";
import { cornersOf, joinedRuns } from "./charts";
import type { Blob, Curve, FigureLetter, Point, Shapes, Stroke, Wedge } from "./drawn";

/** How few sides a polygon has at the least to be a circle's: eight, as the coarsest drawings have them. */
const LEAST_SIDES = 8;
/** How long a circle's sides are at most, in the figure's bonds; a ring of atoms has them as long as its other bonds, or near. */
const SIDE = 0.6;
/** How many sides make a circle where they are a little shorter than the bonds, `NEARLY` of one at the most, or no structure says how long a bond is. */
const MANY = 24;
const NEARLY = 0.8;
/** How far off a letter's box, in the letter's size, the middle of a gap between two lines is at most, for the letter to stand in the gap. */
const BY_LETTER = 0.2;
type Lettered = Pick<FigureLetter, "c" | "box" | "size">;
/** How far one side's end is from the next's at most, in the shorter of the two: they meet. Or, as a dash's gap is, two of them and a little, the two about as long. */
const MEETS = 0.15;
const GAP = 2.2;
const ALIKE = 1.5;
/** And how much more, in the line's width, where a bond's end lies over a side or two and hides them. */
const COVERED = 2.5;
/** How far a circle's side turns from the one before, in radians: a little at the least, less than an octagon's corner and a half at the most. */
const TURN = [0.03, 1.1] as const;

/** One piece of a round: from `a` to `b`, which way it goes at each, and how far it turns on the way. */
type Piece = { a: Point; b: Point; out: Point; into: Point; turn: number; long: number; of: Stroke | Curve };

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const way = (p: Point, q: Point): Point => {
  const d = dist(p, q) || 1;
  return { x: (q.x - p.x) / d, y: (q.y - p.y) / d };
};
const turned = (u: Point, v: Point) => Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y);
const back = (p: Piece): Piece => ({ ...p, a: p.b, b: p.a, out: { x: -p.into.x, y: -p.into.y }, into: { x: -p.out.x, y: -p.out.y }, turn: -p.turn });

const lineOf = (s: Stroke): Piece => ({ a: s.a, b: s.b, out: way(s.a, s.b), into: way(s.a, s.b), turn: 0, long: dist(s.a, s.b), of: s });
function arcOf(c: Curve): Piece | null {
  const p = c.pts.filter((q, i) => !i || dist(q, c.pts[i - 1]) > 1e-6);
  if (p.length < 2) return null;
  let turn = 0;
  for (let i = 2; i < p.length; i++) turn += turned(way(p[i - 2], p[i - 1]), way(p[i - 1], p[i]));
  return { a: p[0], b: p[p.length - 1], out: way(p[0], p[1]), into: way(p[p.length - 2], p[p.length - 1]), turn, long: dist(p[0], p[p.length - 1]), of: c };
}

/** Points near a circle, each moved out or in to it. */
function onCircle(pts: Point[]): Point[] {
  const c = circleThrough(pts);
  return c ? pts.map((p) => ({ x: c.at.x + ((p.x - c.at.x) * c.r) / (dist(p, c.at) || 1), y: c.at.y + ((p.y - c.at.y) * c.r) / (dist(p, c.at) || 1) })) : pts;
}

/** How far off its circle a corner may lie, in the circle's radius, where its lines join end to end all the way round. */
const SHAKEN = 0.15;
/** The circles drawn as lines joined end to end, their corners a little off the circle - rounded to few digits, or drawn by hand -, so that not each turns the same way. */
function shakenRounds(lines: readonly Piece[]): Piece[][] {
  if (lines.length < LEAST_SIDES) return [];
  const pieces = new Map(lines.map((p) => [p.of as Stroke, p]));
  // (the lines much longer than most of a run - the bond that ends on the circle, its structure - are none of the circle's)
  const short = joinedRuns([...pieces.keys()]).flatMap((run) => {
    const least = run.map((s) => dist(s.a, s.b)).sort((a, b) => a - b)[run.length >> 2];
    const rest = run.filter((s) => dist(s.a, s.b) <= 3 * least);
    return rest.length < run.length ? joinedRuns(rest) : [run];
  });
  return short.flatMap((run) => {
    if (run.length < LEAST_SIDES) return [];
    const corners = cornersOf(run);
    const free = corners.filter((q) => q.lines === 1);
    if (corners.some((q) => q.lines > 2) || corners.length !== run.length + free.length / 2) return [];
    // (closed, or open by a side or two where a bond's end hides them)
    const side = middle(run.map((s) => dist(s.a, s.b)));
    if (free.length && dist(free[0].p, free[1].p) > GAP * side + COVERED * run[0].w) return [];
    const c = circleThrough(corners.map((q) => q.p));
    if (!c || corners.some((q) => Math.abs(dist(q.p, c.at) - c.r) > SHAKEN * c.r)) return [];
    // (each of its lines on to the next, once round)
    const left = new Set(run);
    const first = run.find((s) => free.some((q) => Math.min(dist(q.p, s.a), dist(q.p, s.b)) < 1e-9)) ?? run[0];
    const begin = pieces.get(first)!;
    const round = [free.some((q) => dist(q.p, begin.b) < 1e-9) ? back(begin) : begin];
    left.delete(first);
    while (left.size) {
      const at = round[round.length - 1].b;
      const next = [...left].reduce((m, s) => (Math.min(dist(s.a, at), dist(s.b, at)) < Math.min(dist(m.a, at), dist(m.b, at)) ? s : m));
      left.delete(next);
      const p = pieces.get(next)!;
      round.push(dist(p.a, at) <= dist(p.b, at) ? p : back(p));
    }
    return [round];
  });
}

/**
 * The closed rounds the pieces make, each turning one way all the way round: end meeting end, or - pieces about as long - with gaps as a dashed
 * line has them, or as a side or two left out where a bond ends on the circle leave one.
 */
function closedRounds(pieces: readonly Piece[]): Piece[][] {
  const ends = pieces.flatMap((p, k) => [{ k, at: p.a, to: p }, { k, at: p.b, to: back(p) }]).sort((p, q) => p.at.x - q.at.x);
  const from = (x: number) => {
    let [lo, hi] = [0, ends.length];
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (ends[m].at.x < x) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  const done = new Set<number>();
  const next = (cur: Piece, sign: number, taken: ReadonlySet<number>, first: number) => {
    const reach = GAP * cur.long + COVERED * cur.of.w;
    let best: { k: number; to: Piece; gap: number; by: number } | null = null;
    for (let i = from(cur.b.x - reach); i < ends.length && ends[i].at.x <= cur.b.x + reach; i++) {
      const { k, at, to } = ends[i];
      if (done.has(k) || (taken.has(k) && k !== first)) continue;
      const gap = dist(cur.b, at);
      const [less, more] = cur.long < to.long ? [cur.long, to.long] : [to.long, cur.long];
      if (gap > MEETS * less && (gap > GAP * less + COVERED * cur.of.w || more > ALIKE * less)) continue;
      const by = sign * turned(cur.into, to.out);
      if (by < TURN[0] || by > TURN[1]) continue;
      // (the gap goes on round too, or straight on)
      const over = sign * turned(cur.into, way(cur.b, at));
      if (gap > MEETS * cur.long && (over < -TURN[0] || over > by + TURN[0])) continue;
      if (!best || gap < best.gap - 1e-6 || (Math.abs(gap - best.gap) <= 1e-6 && Math.abs(to.long - cur.long) < Math.abs(best.to.long - cur.long))) best = { k, to, gap, by };
    }
    return best;
  };
  const out: Piece[][] = [];
  pieces.forEach((start, first) => {
    for (const sign of [1, -1]) {
      if (done.has(first)) return;
      const round = [start];
      const taken = new Set([first]);
      let cur = start;
      let total = sign * start.turn;
      if (total < 0) continue;
      for (;;) {
        const n = next(cur, sign, taken, first);
        if (!n || (n.k !== first && sign * n.to.turn < 0)) break;
        total += n.by;
        if (n.k === first) {
          // (once round, back to where it began and the same way on)
          if (dist(n.to.a, start.a) < 1e-6 && Math.abs(total - 2 * Math.PI) < 0.1) {
            out.push(round);
            for (const k of taken) done.add(k);
          }
          break;
        }
        total += sign * n.to.turn;
        if (total > 2 * Math.PI + 0.1) break;
        round.push(n.to);
        taken.add(n.k);
        cur = n.to;
      }
    }
  });
  return out;
}

const middle = (xs: readonly number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? 0;

/** How many lines of the usual length, each meeting another at an angle, make a structure whose bonds say how long a bond is: a ring's worth, or a chain's. */
const JOINED = 3;

/** How many times as thick as a round's own lines another line is at most, to say how long the figure's bonds are. */
const THICKER = 3;

/**
 * The shapes with each circle drawn in pieces made one closed curve. `bondOf` says how long the figure's bonds are drawn, given shapes: asked of
 * those left when every such round is out, for a circle's many sides would be counted as bonds. `pieces`: the filled pieces that round off the
 * figure's joints. A round alone with one at most of its corners is drawn bond by bond, a ring of atoms however many it has; a circle's go with it.
 * `letters`: a round of lines cut back to labels, a letter in most of its gaps, is a ring of atoms too (a crown ether, a cyclic peptide).
 */
export function withRounds(shapes: Shapes, bondOf: (s: Shapes) => number, pieces: ReadonlySet<Wedge> = new Set(), letters: readonly Lettered[] = []): Shapes {
  const lines = shapes.strokes.filter((s) => !s.outline).map(lineOf);
  const arcs = shapes.curves.filter((c) => !c.closed).map(arcOf).filter((p): p is Piece => !!p && p.long > 0);
  const loops = shakenRounds(lines);
  const inLoops = new Set(loops.flat().map((p) => p.of));
  const found = [...loops, ...closedRounds([...lines, ...arcs].filter((p) => !inLoops.has(p.of))).filter((r) => r.length >= LEAST_SIDES || r.some((p) => p.turn))];
  if (!found.length) return shapes;
  const at = (p: Piece) => [...pieces].filter((w) => Math.min(dist(w.tip, p.a), dist(w.base, p.a)) <= p.of.w);
  const without = (rounds: readonly Piece[][]): Shapes => {
    const gone = new Set<object>(rounds.flatMap((r) => r.flatMap((p) => [p.of, ...at(p)])));
    return { ...shapes, strokes: shapes.strokes.filter((s) => !gone.has(s)), curves: shapes.curves.filter((c) => !gone.has(c)), wedges: shapes.wedges.filter((w) => !gone.has(w)) };
  };
  // (nor the lines far thicker than any such round's own: a frame's sides or a chart's bars beside a ring of atoms are no bonds)
  const others = without(found);
  const thick = THICKER * Math.max(...found.flat().map((p) => p.of.w));
  const rest = { ...others, strokes: others.strokes.filter((s) => s.w <= thick) };
  const length = bondOf(rest);
  const usual = rest.strokes.filter((s) => Math.abs(dist(s.a, s.b) - length) < length / 4);
  const joined = usual.filter((s) => usual.some((t) => t !== s && [t.a, t.b].some((q) => Math.min(dist(q, s.a), dist(q, s.b)) < MEETS * length) && Math.abs(Math.sin(turned(way(s.a, s.b), way(t.a, t.b)))) > 0.3));
  // (no structure beside it to say how long a bond is: a ring of atoms, for all that is drawn, unless of too many sides)
  const bond = joined.length >= JOINED ? length : 0;
  const even = (r: Piece[]) => {
    const c = circleThrough(r.map((p) => p.a));
    return !!c && r.every((p) => Math.abs(dist(p.a, c.at) - c.r) < (loops.includes(r) ? SHAKEN : 0.03) * c.r);
  };
  const jointed = (r: readonly Piece[]) => r.filter((p) => at(p).length > 0).length > r.length / 2;
  const whole = (r: readonly Piece[]) => r.every((p, i) => dist(p.b, r[(i + 1) % r.length].a) <= MEETS * p.long);
  // (a dashed circle run by a label has a letter in a gap or two of its many)
  const labelled = (r: readonly Piece[]) => {
    if (r.some((p) => p.turn)) return false;
    const gaps = r.flatMap((p, i) => (dist(p.b, r[(i + 1) % r.length].a) > MEETS * p.long ? [{ x: (p.b.x + r[(i + 1) % r.length].a.x) / 2, y: (p.b.y + r[(i + 1) % r.length].a.y) / 2 }] : []));
    const held = gaps.filter((m) => letters.some((l) => /[A-Za-z]/.test(l.c) && Math.hypot(Math.max(l.box[0] - m.x, 0, m.x - l.box[2]), Math.max(l.box[1] - m.y, 0, m.y - l.box[3])) < BY_LETTER * l.size));
    return held.length * 2 > gaps.length;
  };
  const rounds = found.filter((r) => !labelled(r) && (middle(r.map((p) => p.long)) < SIDE * bond || (r.length >= MANY && (bond ? middle(r.map((p) => p.long)) < NEARLY * bond : !jointed(r))) || r.every((p) => p.turn) ? even(r) || (whole(r) && r.length < MANY) : false));
  if (!rounds.length) return shapes;
  const made = rounds.map((r): Curve => ({
    pts: loops.includes(r) ? onCircle(r.map((p) => p.a)) : r.flatMap((p) => ("pts" in p.of ? (dist(p.of.pts[0], p.a) < 1e-9 ? p.of.pts : [...p.of.pts].reverse()) : [p.a])),
    closed: true,
    w: r[0].of.w,
    ...(r[0].of.ink ? { ink: r[0].of.ink } : {}),
  }));
  const left = without(rounds);
  return { ...left, curves: [...left.curves, ...made] };
}

/** The circles drawn filled between an outer and an inner edge, each as the curve it is: the two edges one shape's, or two shapes' about one middle. */
export function bandsOf(blobs: readonly Blob[]): { curve: Curve; of: Blob[] }[] {
  const out = blobs.flatMap((b) => {
    const curve = bandOf(b);
    return curve ? [{ curve, of: [b] }] : [];
  });
  const single = blobs.filter((b) => b.parts.length === 1 && b.pts.length >= LEAST_SIDES);
  const middleOf = (b: Blob): Point => ({ x: (b.box[0] + b.box[2]) / 2, y: (b.box[1] + b.box[3]) / 2 });
  single.forEach((b, i) => {
    for (const c of single.slice(i + 1)) {
      if (dist(middleOf(b), middleOf(c)) > 0.05 * (b.box[2] - b.box[0])) continue;
      const curve = bandOf({ ...b, parts: [b.pts, c.pts] });
      if (curve) out.push({ curve, of: [b, c] });
    }
  });
  return out;
}

/** How much smaller a band's inner edge is than its outer at least: a disc drawn twice over, a line's round joint say, is no band. */
const THIN = 0.01;

/** A circle drawn as one filled outline, its outer and its inner edge in one path, as the curve it is; null for any other shape. */
function bandOf(b: Blob): Curve | null {
  if (b.parts.length !== 2) return null;
  const [p, q] = b.parts.map((pts) => ({ pts, c: circleThrough(pts) }));
  if (!p.c || !q.c || p.pts.length < LEAST_SIDES || q.pts.length < LEAST_SIDES) return null;
  const [outer, inner] = p.c.r > q.c.r ? [p, q] : [q, p];
  const round = ({ pts, c }: typeof p) => pts.every((x) => Math.abs(dist(x, c!.at) - c!.r) < 0.1 * c!.r);
  if (!round(outer) || !round(inner) || dist(outer.c!.at, inner.c!.at) > 0.1 * outer.c!.r || inner.c!.r < 0.6 * outer.c!.r || inner.c!.r > (1 - THIN) * outer.c!.r) return null;
  const r = (outer.c!.r + inner.c!.r) / 2;
  const at = outer.c!.at;
  return { pts: outer.pts.map((x) => ({ x: at.x + ((x.x - at.x) * r) / (dist(x, at) || 1), y: at.y + ((x.y - at.y) * r) / (dist(x, at) || 1) })), closed: true, w: outer.c!.r - inner.c!.r, ...(b.ink ? { ink: b.ink } : {}) };
}
