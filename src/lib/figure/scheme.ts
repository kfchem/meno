/**
 * A reaction scheme read from a vector figure (docs/PDF.md, *Stage 5*,
 * *Reaction schemes*): its arrows - each read as the kind Meno draws it as
 * - and its "+" signs, taken out of what the figure is drawn with before
 * its structures are read (./read), and its words: those over or under an
 * arrow its conditions, the rest where they stand. Everything stays in the
 * page's points, y down, as the figure was drawn.
 */
import { chargeMarks, withoutMarks } from "./charges";
import { boxOf, narrowestBox, shapesOf, type Blob, type Box, type FigureDrawn, type FigureLetter, type Point, type Shapes, type Stroke, type Wedge } from "./drawn";
import { bondOf, dativeArrows, ionLetters, joinsAcross, readFigure, SIGN_BETWEEN, SIGN_BY, signedCorner, sizedOutlines, ION_BY, type FigureRead, type ReadAtom } from "./read";
import { shapeLetters, sureEnough, type GlyphShape } from "./glyphs";
import { endingNear } from "./near";
import type { ArrowForm, ArrowWeight } from "../chem/reactionArrow";
import type { WordsMark, WordsStyle } from "../chem/captions";
import { marksOf } from "../chem/captions";
import { writtenAsMeant } from "../text/smartWords";

/** An arrow read: its tail, its point, the corners its line turns at, what it is, and its colour (#rrggbb) where it has one. */
export type SchemeArrow = { tail: Point; point: Point; corners: Point[]; form: ArrowForm; color?: string };

/** Words read: what they say, how some of their letters are set, where they stand, and the arrow they are over or under, by its place among the arrows. */
export type SchemeWords = { text: string; marks: WordsMark[]; box: Box; arrow?: number; align?: "left"; /** Each line's own box, in order. */ lines?: Box[] };

/** A scheme read: its structures (./read), its arrows, its "+" signs, its words, and how long its bonds are drawn - or would be, by its letters, where it has none. */
export type SchemeRead = {
  figure: FigureRead;
  arrows: SchemeArrow[];
  pluses: Point[];
  words: SchemeWords[];
  bond: number;
  /** Too many lines were drawn there for a structure - a chart's or a spectrum's - and nothing was read. */
  tooMany?: true;
};

/**
 * The most lines a figure is read with, its traces left out (./drawn): past
 * it, nothing is read - no structure has so many, a chart or a spectrum
 * drawn a dot or a stick at a time does, and reading them would hold Meno
 * up for minutes.
 */
export const MOST_LINES = 5000;

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const len = (s: { a: Point; b: Point }) => dist(s.a, s.b);
const unit = (p: Point, q: Point): Point => {
  const l = Math.max(1e-9, dist(p, q));
  return { x: (q.x - p.x) / l, y: (q.y - p.y) / l };
};
const dot = (u: Point, v: Point) => u.x * v.x + u.y * v.y;
const cross = (u: Point, v: Point) => u.x * v.y - u.y * v.x;
const sub = (p: Point, q: Point): Point => ({ x: p.x - q.x, y: p.y - q.y });
const along = (p: Point, u: Point, t: number): Point => ({ x: p.x + u.x * t, y: p.y + u.y * t });

/** Whether the line from `a` to `b` crosses the one from `p` to `q`. */
const crosses = (a: Point, b: Point, p: Point, q: Point): boolean =>
  cross(sub(b, a), sub(p, a)) * cross(sub(b, a), sub(q, a)) < 0 && cross(sub(q, p), sub(a, p)) * cross(sub(q, p), sub(b, p)) < 0;

/** A straight line of an arrow: a stroke, or dashes in a row read as one dashed line - its pieces kept. */
type Line = { a: Point; b: Point; w: number; ink?: string; dash: boolean; of: object[] };

/** A head's outline as it may be at a line's end: its points, whether it is drawn open (a chevron), and what it was drawn as. */
/** What may be a head: its outline's points, whether it is open, what it was drawn as - and, a wedge, from its wide end to its narrow one. */
type HeadShape = { pts: Point[]; open: boolean; of: object[]; axis?: { base: Point; tip: Point } };

/** A head found at a line's end: its point, whole or half (and on which side of the line, as the page has it), how long, what it was drawn as, and - filled - its outline; or that it is one stroke back from the end (`barb`). */
type Head = { tip: Point; side: 0 | 1 | -1; open: boolean; length: number; of: object[]; outline?: Point[]; barb?: true };

/** Points' hull, anticlockwise as the page's y goes down. */
function hull(pts: readonly Point[]): Point[] {
  const ps = [...pts].sort((p, q) => p.x - q.x || p.y - q.y);
  if (ps.length < 3) return ps;
  const turn = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [];
  for (const p of ps) {
    while (lower.length >= 2 && turn(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (const p of [...ps].reverse()) {
    while (upper.length >= 2 && turn(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

function area(pts: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    s += p.x * q.y - q.x * p.y;
  }
  return Math.abs(s / 2);
}

/**
 * Dashes in a row - three or more short strokes on one line, as thick as
 * each other, the gaps between them short - read as one dashed line.
 */
function dashedLines(strokes: readonly Stroke[], bond: number): Line[] {
  const short = strokes.filter((s) => len(s) < 0.6 * bond && len(s) > 0.02 * bond && !s.dash);
  const used = new Set<Stroke>();
  const out: Line[] = [];
  for (const s of short) {
    if (used.has(s)) continue;
    const u = unit(s.a, s.b);
    const on = (t: Stroke) =>
      !used.has(t) &&
      Math.abs(cross(u, unit(t.a, t.b))) < Math.sin((6 * Math.PI) / 180) &&
      Math.abs(cross(u, sub(t.a, s.a))) < Math.max(0.6 * s.w, 0.02 * bond) &&
      Math.abs(t.w - s.w) <= 0.35 * Math.max(t.w, s.w);
    const row = short.filter(on).sort((p, q) => Math.min(dot(sub(p.a, s.a), u), dot(sub(p.b, s.a), u)) - Math.min(dot(sub(q.a, s.a), u), dot(sub(q.b, s.a), u)));
    // (broken where a gap is long: a dash's own length or so, or two of it)
    const piece = row.map(len).sort((a, b) => a - b)[Math.floor(row.length / 2)] ?? len(s);
    const runs: Stroke[][] = [];
    for (const t of row) {
      const last = runs[runs.length - 1]?.[runs[runs.length - 1].length - 1];
      const lo = (x: Stroke) => Math.min(dot(sub(x.a, s.a), u), dot(sub(x.b, s.a), u));
      const hi = (x: Stroke) => Math.max(dot(sub(x.a, s.a), u), dot(sub(x.b, s.a), u));
      if (last && lo(t) - hi(last) < Math.max(2.5 * piece, 0.25 * bond) && lo(t) - hi(last) > -0.2 * piece) runs[runs.length - 1].push(t);
      else runs.push([t]);
    }
    for (const run of runs) {
      if (run.length < 3 || !run.includes(s)) continue;
      const ts = run.flatMap((t) => [dot(sub(t.a, s.a), u), dot(sub(t.b, s.a), u)]);
      const a = along(s.a, u, Math.min(...ts));
      const b = along(s.a, u, Math.max(...ts));
      if (dist(a, b) < 0.8 * bond) continue;
      for (const t of run) used.add(t);
      out.push({ a, b, w: s.w, ...(s.ink ? { ink: s.ink } : {}), dash: true, of: run });
    }
  }
  return out;
}

/** Whether a colour (#rrggbbaa) is a colour of its own: neither black nor a grey close to it. As #rrggbb, where it is. */
function colourOf(ink: string | undefined): string | undefined {
  const v = ink && /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(ink);
  if (!v) return undefined;
  const [r, g, b] = [v[1], v[2], v[3]].map((h) => Number.parseInt(h, 16));
  if (Math.max(r, g, b) < 80) return undefined;
  return `#${v[1]}${v[2]}${v[3]}`.toLowerCase();
}

/**
 * The head at a line's end `e`, the line coming to it along `u` - its
 * shaft's width `w` - among the shapes that could be one: a filled head,
 * whole or half; an open one, drawn as a chevron's two strokes or its
 * outline; or a single barb, a half head's. Its point lies on the line
 * ahead of the end, or at it, and its back by the end.
 */
/**
 * How wide an outline is across its line at `t` along it, each of its corners at `ts[k]` along the line and `cs[k]` off it: between where
 * its sides cross there - none, where none does.
 */
function acrossAt(ts: readonly number[], cs: readonly number[], t: number): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = 0; k < ts.length; k++) {
    const j = (k + 1) % ts.length;
    if ((ts[k] - t) * (ts[j] - t) > 0) continue;
    const c = ts[k] === ts[j] ? [cs[k], cs[j]] : [cs[k] + ((t - ts[k]) / (ts[j] - ts[k])) * (cs[j] - cs[k])];
    lo = Math.min(lo, ...c);
    hi = Math.max(hi, ...c);
  }
  return hi > lo ? hi - lo : 0;
}

/**
 * Whether a filled shape is a bar - a hash's line, thick, a short one near a square, a wedge-shaped hash's a little wider on one side:
 * four corners, each near a right angle (within 30 degrees). It is no head, whichever corner points along the line: a head's point is sharp.
 */
function isBar(pts: readonly Point[]): boolean {
  const round = hull([...pts]);
  const corners = round.filter((p, i) => {
    const [q, r] = [round[(i + round.length - 1) % round.length], round[(i + 1) % round.length]];
    return Math.abs(cross(unit(q, p), unit(p, r))) > Math.sin((10 * Math.PI) / 180) || dot(unit(q, p), unit(p, r)) < 0;
  });
  if (corners.length !== 4 || Math.abs(area([...pts])) < 0.95 * Math.abs(area(round))) return false;
  return corners.every((p, i) => Math.abs(dot(unit(p, corners[(i + 3) % 4]), unit(p, corners[(i + 1) % 4]))) < 0.5);
}

/** How nearly along the line a wedge-shaped head points, from its wide end to its narrow one: within 35 degrees (a half head's leans off it by half its width). */
const HEAD_ALONG = Math.cos((35 * Math.PI) / 180);

function headAt(e: Point, u: Point, w: number, shapes: readonly HeadShape[], barbs: readonly Stroke[], bond: number): Head | null {
  const tol = Math.max(0.06 * bond, 2 * w);
  let best: (Head & { off: number }) | null = null;
  for (const h of shapes) {
    // (a wedge pointing along the line, its narrow end ahead - not a stereo bond going off the same atom, sideways or straight on)
    if (h.axis && dot(unit(h.axis.base, h.axis.tip), u) < HEAD_ALONG) continue;
    const ts = h.pts.map((p) => dot(sub(p, e), u));
    const cs = h.pts.map((p) => cross(u, sub(p, e)));
    const i = ts.indexOf(Math.max(...ts));
    const tip = h.pts[i];
    const length = ts[i] - Math.min(...ts);
    // (a head may be small beside the bonds - a twelfth of a bond long, in some reaction drawings - but not under two of its lines' widths)
    if (length < Math.min(0.08 * bond, 2 * w) || length > 1.1 * bond) continue;
    // (its point ahead of the end, or at it, on the line; its back by the end)
    if (ts[i] < -tol || Math.min(...ts) > 0.35 * length + tol || ts[i] > 1.4 * length + tol) continue;
    if (Math.abs(cs[i]) > Math.max(0.18 * length, 1.5 * w)) continue;
    const reach = Math.max(w, 0.12 * length);
    const left = Math.max(...cs);
    const right = -Math.min(...cs);
    const side: 0 | 1 | -1 = left > reach && right > reach ? 0 : left > reach ? 1 : right > reach ? -1 : 0;
    if (side === 0 && !(left > reach && right > reach)) continue;
    // (as wide as a head is for its length: a wedge is narrower)
    const wide = side === 0 ? (left + right) / length : Math.max(left, right) / length;
    if (wide < (side === 0 ? 0.33 : 0.15)) continue;
    // (narrowing to its point: a quarter of its length back from it, under 0.6 as wide as at its widest - a triangle a quarter, a disk
    //  drawn at a bond's end, as a figure marks an atom, 0.87)
    const widest = Math.max(...ts.map((t) => acrossAt(ts, cs, t)));
    if (acrossAt(ts, cs, ts[i] - 0.25 * length) >= 0.6 * widest) continue;
    const off = Math.abs(cs[i]) + Math.abs(ts[i]) * 0.1;
    if (!best || off < best.off) best = { tip, side, open: h.open, length, of: h.of, off, ...(h.open ? {} : { outline: h.pts }) };
  }
  if (best) {
    const { off: _off, ...head } = best;
    return head;
  }
  // a single barb back from the end, to one side: a half head drawn as a stroke
  for (const s of barbs) {
    const [near, far] = dist(s.a, e) < dist(s.b, e) ? [s.a, s.b] : [s.b, s.a];
    if (dist(near, e) > tol) continue;
    const v = unit(near, far);
    const back = -dot(v, u);
    if (back < Math.cos((50 * Math.PI) / 180) || back > Math.cos((10 * Math.PI) / 180)) continue;
    return { tip: e, side: cross(u, v) > 0 ? 1 : -1, open: true, length: back * len(s), of: [s], barb: true };
  }
  return null;
}

/** How many times as thick as a stroke of its head an arrow's line is, at the most. */
const THIN_BARB = 3;

/** An arrow being read: its lines from its tail, its line's points, its head, a head at its tail where it has one, and whether it is a retrosynthesis's. */
type Found = { lines: Line[]; path: Point[]; head: Head; tailHead: Head | null; retro?: true };

/** Two arrows side by side pointing opposite ways, a short way apart and alongside each other for most of their length: an equilibrium's halves. */
function pairedAsEquilibrium(p: Found, q: Found, bond: number): boolean {
  if (p.path.length !== 2 || q.path.length !== 2 || p.tailHead || q.tailHead) return false;
  const u = unit(p.path[0], p.path[1]);
  const v = unit(q.path[0], q.path[1]);
  if (dot(u, v) > -0.97) return false;
  const gap = Math.abs(cross(u, sub(q.path[0], p.path[0])));
  if (gap < 0.03 * bond || gap > 0.8 * bond) return false;
  const [p0, p1] = [0, dot(sub(p.path[1], p.path[0]), u)];
  const [q0, q1] = [dot(sub(q.path[0], p.path[0]), u), dot(sub(q.path[1], p.path[0]), u)].sort((a, b) => a - b);
  const overlap = Math.min(p1, q1) - Math.max(p0, q0);
  return overlap > 0.5 * Math.min(p1 - p0, q1 - q0);
}

/** The middle of an arrow's line: the point halfway along it. */
function middleOf(path: readonly Point[]): Point {
  const total = path.slice(1).reduce((s, p, i) => s + dist(path[i], p), 0);
  let left = total / 2;
  for (let i = 1; i < path.length; i++) {
    const l = dist(path[i - 1], path[i]);
    if (left <= l) return along(path[i - 1], unit(path[i - 1], path[i]), left);
    left -= l;
  }
  return path[path.length - 1];
}

/**
 * An arrow drawn as one filled outline - its line and its heads in one
 * shape, as some programs draw one: long and thin, wider at an end - a
 * head there, whole or half - its point the outline's farthest there.
 */
function outlineArrow(b: Blob, bond: number): Found | null {
  if (b.parts.length !== 1 || b.pts.length < 5) return null;
  const { u, mid, long, short } = narrowestBox(b.pts);
  if (long < 1.0 * bond || long < 2.5 * short) return null;
  const pts = b.pts;
  const at = (t: number): [number, number] | null => {
    const cs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      const tp = dot(sub(p, mid), u);
      const tq = dot(sub(q, mid), u);
      if ((tp - t) * (tq - t) > 0 || tp === tq) continue;
      const k = (t - tp) / (tq - tp);
      cs.push(cross(u, sub(p, mid)) * (1 - k) + cross(u, sub(q, mid)) * k);
    }
    return cs.length >= 2 ? [Math.min(...cs), Math.max(...cs)] : null;
  };
  const n = 60;
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const t = -long / 2 + (long * (i + 0.5)) / (n + 1);
    return { t, c: at(t) };
  }).filter((r): r is { t: number; c: [number, number] } => !!r.c);
  const middle = rows.filter((r) => Math.abs(r.t) < long / 4);
  if (middle.length < 4) return null;
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const width = median(middle.map((r) => r.c[1] - r.c[0]));
  if (width > 0.25 * bond) return null;
  // (the line's middle along it, fitted: the box round the outline may lean a little off the line - fitted to the line's
  // own rows, as wide as it, a short harpoon's half head reaching into the middle left out)
  const shaft = rows.filter((r) => Math.abs(r.c[1] - r.c[0] - width) <= 0.25 * width);
  const fit = shaft.length >= 4 ? shaft : middle;
  const n0 = fit.length;
  const mt = fit.reduce((a, r) => a + r.t, 0) / n0;
  const mc = fit.reduce((a, r) => a + (r.c[0] + r.c[1]) / 2, 0) / n0;
  const slope = fit.reduce((a, r) => a + (r.t - mt) * ((r.c[0] + r.c[1]) / 2 - mc), 0) / Math.max(1e-9, fit.reduce((a, r) => a + (r.t - mt) ** 2, 0));
  const centreAt = (t: number) => mc + slope * (t - mt);
  const hiAt = (t: number) => centreAt(t) + width / 2;
  const loAt = (t: number) => centreAt(t) - width / 2;
  const reach = Math.max(width, 0.06 * bond);
  // (across it at its corners too, a hair either side of each: an outline is widest at one - a half head at its back, which rows
  // a long arrow's length apart may miss)
  const atCorners = pts
    .flatMap((p) => [dot(sub(p, mid), u) - 1e-3 * long, dot(sub(p, mid), u) + 1e-3 * long])
    .map((t) => ({ t, c: at(t) }))
    .filter((r): r is { t: number; c: [number, number] } => !!r.c);
  // (a head at an end: wider there than the line, on one side or both)
  const headOf = (sign: 1 | -1): { side: 0 | 1 | -1; tip: Point; length: number } | null => {
    const end = [...rows, ...atCorners].filter((r) => sign * r.t > long / 2 - 0.35 * long);
    const up = Math.max(...end.map((r) => r.c[1] - hiAt(r.t)));
    const down = Math.max(...end.map((r) => loAt(r.t) - r.c[0]));
    if (up < reach && down < reach) return null;
    const ts = pts.map((p) => sign * dot(sub(p, mid), u));
    const tip = pts[ts.indexOf(Math.max(...ts))];
    const wide = end.filter((r) => r.c[1] - hiAt(r.t) > 0.5 * reach || loAt(r.t) - r.c[0] > 0.5 * reach).map((r) => sign * r.t);
    // (as the page has it, the side its point's way: 1 its left)
    const left = sign === 1 ? up : down;
    const right = sign === 1 ? down : up;
    return { side: left >= reach && right >= reach ? 0 : left >= reach ? 1 : -1, tip, length: long / 2 - Math.min(...wide) };
  };
  const ahead = headOf(1);
  const behind = headOf(-1);
  if (!ahead && !behind) return null;
  const [front, back, sign] = ahead ? [ahead, behind, 1] : [behind!, null, -1];
  const way = sign === 1 ? u : { x: -u.x, y: -u.y };
  const tail = back ? back.tip : along(along(mid, way, -long / 2), { x: -u.y, y: u.x }, centreAt(-sign * long / 2));
  const line: Line = { a: tail, b: front.tip, w: width, ...(b.ink ? { ink: b.ink } : {}), dash: false, of: [b] };
  const head = (h: { side: 0 | 1 | -1; tip: Point; length: number }): Head => ({ tip: h.tip, side: h.side, open: false, length: h.length, of: [], outline: pts });
  return { lines: [line], path: [tail, front.tip], head: head(front), tailHead: back ? head(back) : null };
}

/** The arrows of a figure, and the shapes and letters they are drawn with. */
export function arrowsOf(shapes: Shapes, letters: readonly FigureLetter[], bond: number, lineWidth: number): { arrows: SchemeArrow[]; used: Set<object>; usedLetters: Set<FigureLetter> } {
  const used = new Set<object>();
  const usedLetters = new Set<FigureLetter>();
  const dashed = dashedLines(shapes.strokes, bond);
  const inDashes = new Set(dashed.flatMap((l) => l.of));
  const lines: Line[] = [
    ...shapes.strokes.filter((s) => !inDashes.has(s) && len(s) > Math.min(0.1 * bond, 2.5 * s.w)).map((s): Line => ({ a: s.a, b: s.b, w: s.w, ...(s.ink ? { ink: s.ink } : {}), dash: !!s.dash, of: [s] })),
    ...dashed,
  ];
  const near = Math.max(0.06 * bond, 2 * lineWidth);
  // (whether a point lies on a shape's outline)
  const onOutline = (p: Point, poly: readonly Point[]) =>
    poly.some((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const l = dist(a, b);
      if (!(l > 0)) return dist(p, a) < near;
      const v = unit(a, b);
      return dist(p, along(a, v, Math.max(0, Math.min(l, dot(sub(p, a), v))))) < near;
    });
  // (a stereo bond's wedge: a line ends at its narrow end - its stereocentre's other bond - other than along it, as an arrow's own line under its
  // head may, or along its own edge, as where a head is stroked as well as filled)
  const atCentre = (x: Wedge) => {
    const ax = unit(x.base, x.tip);
    return shapes.strokes.some((s) =>
      [
        [s.a, s.b],
        [s.b, s.a],
      ].some(([p, q]) => dist(p, x.tip) < near && Math.abs(cross(ax, unit(q, p))) > Math.sin((20 * Math.PI) / 180) && !(x.outline && onOutline(q, x.outline))),
    );
  };
  // what may be a head: filled shapes no longer than a bond - a wedge's outline, a blob of one part - and chevrons of two strokes
  const filled: HeadShape[] = [
    ...shapes.wedges.filter((x: Wedge) => x.outline && dist(x.tip, x.base) < 1.2 * bond && !atCentre(x)).map((x): HeadShape => ({ pts: hull(x.outline!), open: false, of: [x], axis: { base: x.base, tip: x.tip } })),
    ...shapes.blobs
      .filter((b: Blob) => b.parts.length === 1 && Math.max(b.box[2] - b.box[0], b.box[3] - b.box[1]) < 1.2 * bond && Math.max(b.box[2] - b.box[0], b.box[3] - b.box[1]) > 0.06 * bond)
      .filter((b) => b.curved || !isBar(b.pts))
      .map((b): HeadShape => {
        const h = hull(b.pts);
        return { pts: h, open: area(b.pts) < 0.5 * area(h), of: [b] };
      }),
  ];
  const shortLines = lines.filter((l) => !l.dash && len(l) < 0.9 * bond);
  const chevrons: HeadShape[] = [];
  // (each stroke asked only of those with an end by one of its own: within the widest tolerance a pair of them has)
  const shortAt = new Map(shortLines.map((l, i) => [l, i]));
  const shortNear = endingNear(shortLines, (l) => [l.a, l.b], Math.max(0.04 * bond, 1.5 * shortLines.reduce((w, l) => Math.max(w, l.w), 0)));
  for (let i = 0; i < shortLines.length; i++) {
    const p = shortLines[i];
    const others = [...new Set([...shortNear(p.a), ...shortNear(p.b)])].map((q) => shortAt.get(q)!).filter((j) => j > i).sort((j, k) => j - k);
    for (const j of others) {
      const q = shortLines[j];
      const tol = Math.max(0.04 * bond, 1.5 * Math.max(p.w, q.w));
      const pairs: [Point, Point, Point, Point][] = [
        [p.a, p.b, q.a, q.b],
        [p.a, p.b, q.b, q.a],
        [p.b, p.a, q.a, q.b],
        [p.b, p.a, q.b, q.a],
      ];
      const hit = pairs.find(([p0, , q0]) => dist(p0, q0) < tol);
      if (!hit) continue;
      const [tip, pf, , qf] = hit;
      const angle = Math.acos(Math.max(-1, Math.min(1, dot(unit(tip, pf), unit(tip, qf)))));
      if (angle < (20 * Math.PI) / 180 || angle > (120 * Math.PI) / 180) continue;
      // (not two bonds of an atom other bonds end at too: only its own line may, coming to its point from between its strokes)
      const back = unit({ x: (pf.x + qf.x) / 2, y: (pf.y + qf.y) / 2 }, tip);
      const atAtom = lines.some((m) => {
        if (m === p || m === q) return false;
        const [at, far] = dist(m.a, tip) < dist(m.b, tip) ? [m.a, m.b] : [m.b, m.a];
        return dist(at, tip) < tol && dot(unit(far, at), back) < Math.cos((20 * Math.PI) / 180);
      });
      if (atAtom) continue;
      // (nor two bonds each of whose far ends meets another line than one from the one to the other: a head's strokes end in the open, or at
      //  its back - prismane's top corner, over the bond broken behind its front face)
      const goesOnFrom = (far: Point, other: Point) =>
        lines.some((m) => m !== p && m !== q && ((dist(m.a, far) < tol && dist(m.b, other) >= tol) || (dist(m.b, far) < tol && dist(m.a, other) >= tol)));
      if (goesOnFrom(pf, qf) && goesOnFrom(qf, pf)) continue;
      chevrons.push({ pts: [tip, pf, qf], open: true, of: [...p.of, ...q.of] });
    }
  }
  const heads = [...filled, ...chevrons];
  // (each head's box, for those that can be one at a line's end: headAt takes a head only with its point ahead of the end by under 1.4 of
  // its length, itself under 1.1 bonds, and its point off the line by under 0.18 of that or 1.5 of the line's width - so one whose box
  // stands further off is none, and asking it takes long on a page of thousands of lines)
  const boxOf = (pts: readonly Point[]) => pts.reduce((b, p) => [Math.min(b[0], p.x), Math.min(b[1], p.y), Math.max(b[2], p.x), Math.max(b[3], p.y)], [Infinity, Infinity, -Infinity, -Infinity]);
  const headBox = new Map(heads.map((h) => [h, boxOf(h.pts)]));
  const fromBox = (p: Point, b: readonly number[]) => Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[2]), Math.max(b[1] - p.y, 0, p.y - b[3]));
  const headReach = (w: number) => {
    const tol = Math.max(0.06 * bond, 2 * w);
    return Math.hypot(1.54 * bond + tol, Math.max(0.198 * bond, 1.5 * w)) * (1 + 1e-9) + 1e-9;
  };
  const headsNear = (e: Point, w: number, among: readonly HeadShape[]) => {
    const r = headReach(w);
    return among.filter((h) => fromBox(e, headBox.get(h)!) <= r);
  };
  // (a barb ends in the open: a short stroke both of whose ends meet others - or go on across a gap, as a bond broken where another passes
  // in front of it does - is a bond's)
  const goesOn = (p: Point, s: Stroke, t: Stroke) => {
    const out = unit(dist(s.a, p) < dist(s.b, p) ? s.b : s.a, p);
    if (Math.abs(cross(out, unit(t.a, t.b))) > Math.sin((6 * Math.PI) / 180)) return false;
    const q = dist(t.a, p) < dist(t.b, p) ? t.a : t.b;
    const ahead = dot(sub(q, p), out);
    return ahead > 0 && ahead < 0.4 * bond && Math.abs(cross(out, sub(q, p))) < near;
  };
  // (a stroke that meets a point, or goes on from it, has an end by it: ahead of it by under 0.4 of a bond and off its line by under near)
  const strokesNear = endingNear(shapes.strokes, (t) => [t.a, t.b], Math.hypot(0.4 * bond, near));
  const meets = (p: Point, s: Stroke) => strokesNear(p).some((t) => t !== s && (dist(t.a, p) < near || dist(t.b, p) < near || goesOn(p, s, t)));
  const barbs = shortLines.flatMap((l) => l.of.filter((o): o is Stroke => "a" in o && "b" in o)).filter((s) => !(meets(s.a, s) && meets(s.b, s)));
  const taken = (l: Line) => l.of.some((o) => used.has(o));
  // (the lines with an end by a point, each asked of only those)
  const linesNear = endingNear(lines, (m) => [m.a, m.b], near);
  // (an open head that another line beside this one ends within too, the other side of its point, this line's end off its middle: a retrosynthesis's, read below)
  const sharedOpenHead = (l: Line, e: Point, u: Point, head: Head) => {
    const ce = cross(u, sub(e, head.tip));
    if (!head.open || Math.abs(ce) < Math.max(l.w, 0.03 * bond)) return false;
    return lines.some((m) => {
      if (m === l || taken(m) || len(m) < 0.8 * bond || Math.abs(cross(u, unit(m.a, m.b))) > Math.sin((5 * Math.PI) / 180)) return false;
      const me = dist(m.a, head.tip) < dist(m.b, head.tip) ? m.a : m.b;
      const t = dot(sub(head.tip, me), u);
      const cm = cross(u, sub(me, head.tip));
      return t > -near && t < head.length + near && cm * ce < 0 && Math.abs(cm) < 2 * Math.abs(ce) + near;
    });
  };

  // (a line's end away from `p` stops short of a label: a letter within half its size ahead of it)
  const runsIntoLabel = (s: { a: Point; b: Point }, p: Point) => {
    const [near, far] = dist(s.a, p) < dist(s.b, p) ? [s.a, s.b] : [s.b, s.a];
    const u = unit(near, far);
    return letters.some((l) => /[A-Za-z]/.test(l.c) && [0, 0.25, 0.5].some((t) => {
      const q = along(far, u, t * l.size);
      const pad = 0.1 * l.size;
      return q.x > l.box[0] - pad && q.x < l.box[2] + pad && q.y > l.box[1] - pad && q.y < l.box[3] + pad;
    }));
  };

  // arrows drawn as one outline each
  const found: Found[] = [];
  for (const b of shapes.blobs) {
    const f = outlineArrow(b, bond);
    if (!f) continue;
    used.add(b);
    found.push(f);
  }
  // each line's end that has a head: an arrow - back along its lines, corner to corner, to its tail
  const longFirst = [...lines].sort((p, q) => len(q) - len(p));
  for (const l of longFirst) {
    if (taken(l)) continue;
    for (const [from, e] of [
      [l.a, l.b],
      [l.b, l.a],
    ] as const) {
      if (taken(l)) break;
      const u = unit(from, e);
      // (a head's strokes, and a barb, no line far thinner than the arrow's: a bond beside a bar, or two of an atom under a thick line's end)
      const penned = (o: object) => !("w" in o) || THIN_BARB * (o as Stroke).w >= l.w;
      const free = headsNear(e, l.w, heads).filter((h) => !h.of.some((o) => used.has(o) || l.of.includes(o)) && (!h.open || h.of.every(penned)));
      // (a barb only by the end: headAt takes one with an end within its tolerance of it)
      const barbTol = Math.max(0.06 * bond, 2 * l.w) * (1 + 1e-9) + 1e-9;
      const head = headAt(e, u, l.w, free, barbs.filter((b) => !used.has(b) && !l.of.includes(b) && penned(b) && Math.min(dist(b.a, e), dist(b.b, e)) <= barbTol), bond);
      if (!head || sharedOpenHead(l, e, u, head)) continue;
      // (nothing but its head where its line ends there - another line ending by it there too: an atom, its bonds a structure's)
      const own = (m: Line) => head.of.some((o) => m.of.includes(o)) || (!!head.outline && onOutline(m.a, head.outline) && onOutline(m.b, head.outline));
      if (linesNear(e).some((m) => m !== l && !taken(m) && (dist(m.a, e) < near || dist(m.b, e) < near) && !own(m))) continue;
      // (nor a single barb where a wedge begins too: a stereocentre, the barb its next bond)
      if (head.barb && shapes.wedges.some((w) => dist(w.tip, e) < near)) continue;
      // (back along it: through a corner where one line, and only one, goes on from its end)
      const chain: Line[] = [l];
      const path: Point[] = [e, from];
      let joint = false;
      for (;;) {
        const end = path[path.length - 1];
        const on = linesNear(end).filter((m) => !chain.includes(m) && !taken(m) && !head.of.some((o) => m.of.includes(o)) && (dist(m.a, end) < near || dist(m.b, end) < near));
        joint = on.length > 1;
        if (on.length !== 1) break;
        const m = on[0];
        chain.push(m);
        path.push(dist(m.a, end) < near ? m.b : m.a);
      }
      // (a single barb running into a label, and a tail that does too, or stops short of a line passing in front of it, or where two
      //  lines or more meet: a structure's bonds, the barb the next one, cut short at its label - a cage's, drawn at a sharp angle)
      if (head.barb && head.of.some((o) => runsIntoLabel(o as Stroke, e))) {
        const [last, tail, before] = [chain[chain.length - 1], path[path.length - 1], path[path.length - 2]];
        const ahead = along(tail, unit(before, tail), 0.3 * bond);
        const behind = () => shapes.strokes.some((t) => !chain.some((c) => c.of.includes(t)) && crosses(tail, ahead, t.a, t.b));
        if (joint || runsIntoLabel(last, before) || behind()) continue;
      }
      path.reverse();
      // (as long as a bond or so at least, its head and its point with it; its head the lesser part)
      const total = path.slice(1).reduce((s, p, i) => s + dist(path[i], p), 0) + dist(e, head.tip);
      if (total < 0.8 * bond || head.length > 0.6 * total) continue;
      // (a corner where it turns, not where a line merely goes on)
      const pts = path.filter((p, i) => i === 0 || i === path.length - 1 || Math.abs(cross(unit(path[i - 1], p), unit(p, path[i + 1]))) > Math.sin((4 * Math.PI) / 180));
      // its point is the head's; a head at its tail too, where it has one
      const t0 = unit(pts[1], pts[0]);
      const tailHead = headAt(pts[0], t0, l.w, headsNear(pts[0], l.w, heads).filter((h) => !h.of.some((o) => used.has(o) || head.of.includes(o) || chain.some((c) => c.of.includes(o)))), [], bond);
      for (const c of chain) for (const o of c.of) used.add(o);
      for (const o of head.of) used.add(o);
      for (const o of tailHead?.of ?? []) used.add(o);
      const line = [...(tailHead ? [tailHead.tip] : [pts[0]]), ...pts.slice(1, -1), head.tip];
      found.push({ lines: chain, path: line, head, tailHead });
    }
  }

  // a retrosynthesis's arrow: two lines side by side, their ends within an open head's chevron, its point ahead of them on the line between
  for (const h of chevrons.concat(filled.filter((f) => f.open))) {
    if (h.of.some((o) => used.has(o))) continue;
    const free = lines.filter((l) => !taken(l) && len(l) > 0.8 * bond);
    // (only pairs whose ends by the head have their middle near it: the point must lie ahead of that middle by under 1.2 of the lines'
    // gap and half a bond, the gap under 0.6 of a bond, and off their middle line by under 0.3 of the gap and a line's reach - so a
    // middle further from every corner of the head is none, and every pair of a page of thousands of lines asked for each head takes long)
    const hc = { x: h.pts.reduce((t, x) => t + x.x, 0) / h.pts.length, y: h.pts.reduce((t, x) => t + x.y, 0) / h.pts.length };
    const nearEnd = free.map((l) => (dist(l.a, hc) < dist(l.b, hc) ? l.a : l.b));
    const reach = Math.hypot(1.22 * bond, 0.18 * bond + near) * (1 + 1e-9) + 1e-9;
    const hb = boxOf(h.pts);
    const [x0, y0, x1, y1] = [2 * (hb[0] - reach), 2 * (hb[1] - reach), 2 * (hb[2] + reach), 2 * (hb[3] + reach)];
    const byX = free.map((_, i) => i).sort((a, b) => nearEnd[a].x - nearEnd[b].x);
    const xs = byX.map((i) => nearEnd[i].x);
    const firstAtLeast = (v: number) => {
      let [lo, hi] = [0, xs.length];
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (xs[m] < v) lo = m + 1;
        else hi = m;
      }
      return lo;
    };
    const partners = (i: number) => {
      const e = nearEnd[i];
      const out: number[] = [];
      for (let k = firstAtLeast(x0 - e.x); k < xs.length && xs[k] <= x1 - e.x; k++) {
        const j = byX[k];
        const sy = e.y + nearEnd[j].y;
        if (j > i && sy >= y0 && sy <= y1 && fromBox({ x: (e.x + nearEnd[j].x) / 2, y: sy / 2 }, hb) <= reach) out.push(j);
      }
      return out.sort((a, b) => a - b);
    };
    let done = false;
    for (let i = 0; i < free.length && !done; i++) {
      for (const j of partners(i)) {
        if (done) break;
        const p = free[i];
        const q = free[j];
        if (Math.abs(cross(unit(p.a, p.b), unit(q.a, q.b))) > Math.sin((5 * Math.PI) / 180)) continue;
        // (each line's end nearer the chevron)
        const c = { x: h.pts.reduce((t, x) => t + x.x, 0) / h.pts.length, y: h.pts.reduce((t, x) => t + x.y, 0) / h.pts.length };
        const endOf = (l: Line) => (dist(l.a, c) < dist(l.b, c) ? [l.b, l.a] : [l.a, l.b]);
        const [pf, pe] = endOf(p);
        const [qf, qe] = endOf(q);
        const mid = { x: (pe.x + qe.x) / 2, y: (pe.y + qe.y) / 2 };
        const u = unit({ x: (pf.x + qf.x) / 2, y: (pf.y + qf.y) / 2 }, mid);
        const gap = Math.abs(cross(u, sub(pe, qe)));
        if (gap < 0.03 * bond || gap > 0.6 * bond) continue;
        const ts = h.pts.map((x) => dot(sub(x, mid), u));
        const cs = h.pts.map((x) => cross(u, sub(x, mid)));
        const k = ts.indexOf(Math.max(...ts));
        const length = ts[k] - Math.min(...ts);
        if (ts[k] < 0 || ts[k] > 1.2 * gap + 0.5 * bond || Math.abs(cs[k]) > 0.3 * gap + near) continue;
        if (Math.max(...cs) < 0.5 * gap || -Math.min(...cs) < 0.5 * gap || length > 0.8 * bond) continue;
        for (const o of [...p.of, ...q.of, ...h.of]) used.add(o);
        const tail = { x: (pf.x + qf.x) / 2, y: (pf.y + qf.y) / 2 };
        found.push({ lines: [p, q], path: [tail, h.pts[k]], head: { tip: h.pts[k], side: 0, open: true, length, of: h.of }, tailHead: null, retro: true });
        done = true;
      }
    }
  }

  // equilibria: two arrows side by side pointing opposite ways - the one on the upper side, as Meno draws one, the way it goes
  const arrows: SchemeArrow[] = [];
  const paired = new Set<Found>();
  const formOf = (f: Found): ArrowForm => {
    const w = f.lines[0].w;
    const weight: ArrowWeight | null = lineWidth > 0 ? (w < 0.75 * lineWidth ? "thin" : w > 1.6 * lineWidth ? "thick" : null) : null;
    return {
      ...(f.retro ? { kind: "retrosynthetic" as const } : {}),
      ...(f.tailHead ? { heads: 2 as const } : {}),
      ...(f.lines.some((l) => l.dash) ? { dash: true as const } : {}),
      ...(weight ? { weight } : {}),
    };
  };
  for (let i = 0; i < found.length; i++) {
    const p = found[i];
    if (paired.has(p)) continue;
    const q = found.slice(i + 1).find((x) => !paired.has(x) && pairedAsEquilibrium(p, x, bond));
    if (q) {
      paired.add(p);
      paired.add(q);
      // (the upper line goes the reaction's way, as an equilibrium is printed - the right one where they stand upright, as one turned a quarter)
      const ax = unit(p.path[0], p.path[1]);
      const a = Math.abs(ax.x) > 0.1 ? (ax.x > 0 ? ax : { x: -ax.x, y: -ax.y }) : ax.y > 0 ? ax : { x: -ax.x, y: -ax.y };
      const up = { x: a.y, y: -a.x };
      const [fwd, back] = dot(sub(middleOf(p.path), middleOf(q.path)), up) > 0 ? [p, q] : [q, p];
      const u = unit(fwd.path[0], fwd.path[1]);
      const o = fwd.path[0];
      const ts = [...fwd.path, ...back.path].map((x) => dot(sub(x, o), u));
      const across = (cross(u, sub(fwd.path[0], o)) + cross(u, sub(back.path[0], o))) / 2;
      const n = { x: -u.y, y: u.x };
      const at = (t: number) => ({ x: o.x + u.x * t + n.x * across, y: o.y + u.y * t + n.y * across });
      const full = fwd.head.side === 0 && back.head.side === 0;
      const color = colourOf(fwd.lines[0].ink);
      arrows.push({ tail: at(Math.min(...ts)), point: at(Math.max(...ts)), corners: [], form: { ...formOf(fwd), kind: "equilibrium", ...(full ? { full: true } : {}) }, ...(color ? { color } : {}) });
      continue;
    }
    const color = colourOf(p.lines[0].ink);
    arrows.push({ tail: p.path[0], point: p.path[p.path.length - 1], corners: p.path.slice(1, -1), form: formOf(p), ...(color ? { color } : {}) });
  }

  // a reaction that does not go: a cross on the arrow's line, about its middle - two short strokes, or a letter x
  for (const a of arrows) {
    if (a.form.kind) continue;
    const path = [a.tail, ...a.corners, a.point];
    const m = middleOf(path);
    const total = path.slice(1).reduce((s, p, i) => s + dist(path[i], p), 0);
    const by = (p: Point) => dist(p, m) < 0.25 * total;
    // (each stroke short - as Meno draws a cross on an arrow with a wide head, up to most of a bond)
    const crossing = shortLines.filter((l) => !taken(l) && by({ x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 }));
    let marked = false;
    for (let i = 0; i < crossing.length && !marked; i++) {
      for (let j = i + 1; j < crossing.length && !marked; j++) {
        const p = crossing[i];
        const q = crossing[j];
        const pm = { x: (p.a.x + p.b.x) / 2, y: (p.a.y + p.b.y) / 2 };
        const qm = { x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 };
        if (dist(pm, qm) > 0.25 * Math.max(len(p), len(q))) continue;
        const angle = Math.abs(cross(unit(p.a, p.b), unit(q.a, q.b)));
        if (angle < Math.sin((50 * Math.PI) / 180)) continue;
        for (const o of [...p.of, ...q.of]) used.add(o);
        marked = true;
      }
    }
    if (!marked) {
      // (a letter x on the line itself, standing alone - not one in words over the arrow, as in 3 x 10 min)
      const onLine = (l: FigureLetter) => {
        const c = { x: (l.box[0] + l.box[2]) / 2, y: (l.box[1] + l.box[3]) / 2 };
        const off = Math.min(...path.slice(1).map((q, i) => {
          const p = path[i];
          const u = unit(p, q);
          const t = Math.max(0, Math.min(dist(p, q), dot(sub(c, p), u)));
          return dist(c, along(p, u, t));
        }));
        return off < 0.35 * l.size;
      };
      const alone = (l: FigureLetter) => !letters.some((m) => m !== l && Math.abs(baseOf(m) - baseOf(l)) < 0.5 * l.size && Math.min(Math.abs(m.box[0] - l.box[2]), Math.abs(l.box[0] - m.box[2])) < 0.5 * l.size);
      const x = letters.find((l) => !usedLetters.has(l) && /^[x×✕✗X]$/u.test(l.c) && by({ x: (l.box[0] + l.box[2]) / 2, y: (l.box[1] + l.box[3]) / 2 }) && onLine(l) && alone(l));
      if (x) {
        usedLetters.add(x);
        marked = true;
      }
    }
    if (marked) a.form = { ...a.form, kind: "noReaction" };
  }
  // what the arrows were drawn with, all of it - and the strokes along a filled head's edges, where its path is stroked as well as filled
  for (const f of found) for (const l of f.lines) for (const o of l.of) used.add(o);
  const outlines = found.flatMap((f) => [f.head.outline, f.tailHead?.outline]).filter((o): o is Point[] => !!o && o.length > 2);
  for (const s of shapes.strokes) if (!used.has(s) && len(s) < 1.2 * bond && outlines.some((o) => onOutline(s.a, o) && onOutline(s.b, o))) used.add(s);
  return { arrows, used, usedLetters };
}

/** How large a "+" is at most, in bonds, to be a charge's by a corner of a structure and no scheme's. */
const SMALL_SIGN = 0.5;
/** How far off a letter drawn as an outline a "+" is of its word, at most, for the letter's height: less than a space is wide. */
const SIGN_GAP = 0.25;

/**
 * The "+" signs drawn with strokes or filled: two strokes crossing at
 * their middles, square to each other and as long, touching nothing; or a
 * filled cross of twelve corners.
 */
export function plusesOf(shapes: Shapes, bond: number, used: ReadonlySet<object>): { pluses: (Point & { size: number })[]; taken: Set<object> } {
  const taken = new Set<object>();
  const pluses: (Point & { size: number })[] = [];
  const free = shapes.strokes.filter((s) => !used.has(s) && len(s) > 0.15 * bond && len(s) < 1.2 * bond);
  const ends = shapes.strokes.flatMap((s) => [s.a, s.b]).concat(shapes.wedges.flatMap((w) => [w.tip, w.base]));
  for (let i = 0; i < free.length; i++) {
    for (let j = i + 1; j < free.length; j++) {
      const p = free[i];
      const q = free[j];
      if (taken.has(p) || taken.has(q)) continue;
      if (Math.abs(dot(unit(p.a, p.b), unit(q.a, q.b))) > Math.sin((10 * Math.PI) / 180)) continue;
      if (Math.max(len(p), len(q)) > 1.3 * Math.min(len(p), len(q))) continue;
      const pm = { x: (p.a.x + p.b.x) / 2, y: (p.a.y + p.b.y) / 2 };
      const qm = { x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 };
      if (dist(pm, qm) > 0.15 * len(p)) continue;
      // (nothing else ends by it - at its arms' ends, as bonds crossing at their middles have other bonds there; a molecule may stand
      // a little past them, as a reaction drawing may set a "+")
      const own = [p.a, p.b, q.a, q.b];
      const r = 0.65 * Math.max(len(p), len(q));
      if (ends.some((e) => !own.includes(e) && dist(e, pm) < r)) continue;
      taken.add(p);
      taken.add(q);
      pluses.push({ x: (pm.x + qm.x) / 2, y: (pm.y + qm.y) / 2, size: Math.max(len(p), len(q)) });
    }
  }
  for (const b of shapes.blobs) {
    if (used.has(b) || b.parts.length !== 1 || b.curved || b.pts.length < 12) continue;
    const [x0, y0, x1, y1] = b.box;
    const [w, h] = [x1 - x0, y1 - y0];
    if (w < 0.15 * bond || w > 1.2 * bond || h < 0.75 * w || h > 1.33 * w) continue;
    const fill = area(b.pts) / (w * h);
    if (fill < 0.15 || fill > 0.6) continue;
    const c = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const arm = 0.3 * Math.max(w, h);
    if (!b.pts.every((p) => Math.abs(p.x - c.x) <= arm || Math.abs(p.y - c.y) <= arm)) continue;
    taken.add(b);
    pluses.push({ ...c, size: Math.max(w, h) });
  }
  return { pluses, taken };
}

/** Shapes without what is `used`. */
function without(shapes: Shapes, used: ReadonlySet<object>): Shapes {
  return {
    strokes: shapes.strokes.filter((s) => !used.has(s)),
    wedges: shapes.wedges.filter((w) => !used.has(w)),
    curves: shapes.curves.filter((c) => !used.has(c)),
    blobs: shapes.blobs.filter((b) => !used.has(b)),
  };
}

/** A line of words as set: its letters left to right, how tall its letters are, where its baseline is. */
type Row = { letters: FigureLetter[]; size: number; base: number; box: Box };

const baseOf = (l: FigureLetter) => l.at?.[1] ?? l.box[3];

const boxMiddle = (b: Box): Point => ({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 });

/** Whether two stretches cross each other. */
function stretchesCross(p: Point, q: Point, a: Point, b: Point): boolean {
  const pq = sub(q, p);
  const ab = sub(b, a);
  return cross(pq, sub(a, p)) * cross(pq, sub(b, p)) < 0 && cross(ab, sub(p, a)) * cross(ab, sub(q, a)) < 0;
}

/** Whether an arrow's line passes between two points: words on either side of it are not one line, nor one block. */
function arrowBetween(arrows: readonly SchemeArrow[], p: Point, q: Point): boolean {
  return arrows.some((a) => {
    const path = [a.tail, ...a.corners, a.point];
    return path.slice(1).some((b, i) => stretchesCross(p, q, path[i], b));
  });
}

/** Letters set in lines - each with its smaller letters set high or low - and lines broken where a gap is wide, or an arrow's line passes between. */
function rowsOf(letters: readonly FigureLetter[], arrows: readonly SchemeArrow[] = []): Row[] {
  const sizes = letters.map((l) => l.size).sort((a, b) => a - b);
  const usual = sizes[Math.floor(sizes.length / 2)] ?? 10;
  const main = letters.filter((l) => l.size >= 0.85 * usual || !letters.some((m) => m !== l && m.size > l.size * 1.15 && Math.abs(baseOf(m) - baseOf(l)) < m.size));
  const rows: Row[] = [];
  for (const l of [...main].sort((p, q) => p.box[0] - q.box[0])) {
    const r = rows.find(
      (r) =>
        Math.abs(r.base - baseOf(l)) < 0.3 * Math.max(r.size, l.size) &&
        l.box[0] - r.box[2] < 1.2 * Math.max(r.size, l.size) &&
        l.box[0] - r.box[2] > -0.5 * r.size &&
        !arrowBetween(arrows, boxMiddle(r.letters[r.letters.length - 1].box), boxMiddle(l.box)),
    );
    if (r) {
      r.letters.push(l);
      r.size = Math.max(r.size, l.size);
      r.box = [Math.min(r.box[0], l.box[0]), Math.min(r.box[1], l.box[1]), Math.max(r.box[2], l.box[2]), Math.max(r.box[3], l.box[3])];
    } else rows.push({ letters: [l], size: l.size, base: baseOf(l), box: [...l.box] });
  }
  // (the smaller letters - subscripts, superscripts - each with the line beside it: by the middle of its capitals, a raised one of a
  // line being nearer the foot of the line over it than its own)
  const middleOfRow = (r: Row) => r.base - 0.36 * r.size;
  for (const l of letters) {
    if (main.includes(l)) continue;
    const mid = (l.box[1] + l.box[3]) / 2;
    const r = rows
      .filter((r) => mid > r.box[1] - 0.6 * r.size && mid < r.box[3] + 0.5 * r.size && l.box[0] < r.box[2] + 0.6 * r.size && l.box[2] > r.box[0] - 0.6 * r.size)
      .sort((p, q) => Math.abs(middleOfRow(p) - mid) - Math.abs(middleOfRow(q) - mid))[0];
    if (r) {
      r.letters.push(l);
      r.box = [Math.min(r.box[0], l.box[0]), Math.min(r.box[1], l.box[1]), Math.max(r.box[2], l.box[2]), Math.max(r.box[3], l.box[3])];
    } else rows.push({ letters: [l], size: l.size, base: baseOf(l), box: [...l.box] });
  }
  for (const r of rows) r.letters.sort((p, q) => p.box[0] - q.box[0]);
  return rows;
}

const BOLD = /bold|black|heavy|semibold|demi/i;
const ITALIC = /italic|oblique/i;

/** A line of words as text, and each letter's style: a space where a gap is, bold and italics from the typeface, letters set high or low where they are not a formula's count or a charge. */
function rowText(r: Row): { text: string; styles: (WordsStyle | undefined)[] } {
  let text = "";
  const styles: (WordsStyle | undefined)[] = [];
  let prev: FigureLetter | null = null;
  for (const l of r.letters) {
    if (l.c.trim() === "") {
      if (text && !text.endsWith(" ")) {
        text += " ";
        styles.push(undefined);
      }
      prev = l;
      continue;
    }
    // (a space where the letters stand apart: by how they are set, where the figure says - a 1's ink stands well inside its room - else by their ink)
    const gap = prev?.loose && l.loose ? l.loose[0] - prev.loose[2] : prev ? l.box[0] - prev.box[2] : 0;
    const apart = prev?.loose && l.loose ? 0.15 * r.size : 0.2 * r.size;
    if (prev && prev.c.trim() && gap > apart && !text.endsWith(" ")) {
      text += " ";
      styles.push(undefined);
    }
    let c = l.c;
    const small = l.size < 0.85 * r.size;
    const high = small && baseOf(l) < r.base - 0.2 * r.size;
    const low = small && !high && baseOf(l) > r.base + 0.1 * r.size;
    const font = l.font ?? "";
    const style: WordsStyle = { ...(BOLD.test(font) ? { bold: true } : {}), ...(ITALIC.test(font) ? { italic: true } : {}) };
    const before = text[text.length - 1] ?? "";
    // (a degree written as a raised o, or as the ordinal sign: a degree)
    if ((high && (c === "o" || c === "º")) || c === "º") c = "°";
    else if (high && !/[+\-−]/.test(c)) style.script = "sup";
    else if (low && !(/\d/.test(c) && /[\p{L})\]\d]/u.test(before))) style.script = "sub";
    text += c;
    styles.push(style.bold || style.italic || style.script ? style : undefined);
    prev = l;
  }
  return { text: text.trimEnd(), styles: styles.slice(0, text.trimEnd().length) };
}

/** Lines stacked into blocks: one under another, close, overlapping across - no arrow's line between them. */
function blocksOf(rows: readonly Row[], arrows: readonly SchemeArrow[] = []): Row[][] {
  const sorted = [...rows].sort((p, q) => p.box[1] - q.box[1]);
  const blocks: Row[][] = [];
  for (const r of sorted) {
    const b = blocks.find((b) => {
      const last = b[b.length - 1];
      const gap = r.box[1] - last.box[3];
      const over = Math.min(r.box[2], last.box[2]) - Math.max(r.box[0], last.box[0]);
      return (
        gap < 0.6 * Math.max(r.size, last.size) &&
        gap > -0.3 * r.size &&
        over > -0.5 * r.size &&
        Math.abs(r.size - last.size) < 0.3 * r.size &&
        !arrowBetween(arrows, boxMiddle(last.box), boxMiddle(r.box))
      );
    });
    if (b) b.push(r);
    else blocks.push([r]);
  }
  return blocks;
}

/** The straight stretch an arrow's words go by: its longest. */
function wordsStretch(a: SchemeArrow): { a: Point; b: Point } {
  const path = [a.tail, ...a.corners, a.point];
  let best = { a: path[0], b: path[1] };
  for (let i = 1; i < path.length; i++) if (dist(path[i - 1], path[i]) > len(best)) best = { a: path[i - 1], b: path[i] };
  return best;
}

/** The arrow a box - words set at `size`, or a structure - stands over or under, by its place among them: alongside its longest stretch, on one side of it, near; none where it is by none. */
function arrowBy(box: Box, size: number, arrows: readonly SchemeArrow[]): number | undefined {
  const centre = boxMiddle(box);
  let arrow: number | undefined;
  let nearest = Infinity;
  arrows.forEach((a, k) => {
    const s = wordsStretch(a);
    const u = unit(s.a, s.b);
    const l = len(s);
    const t = dot(sub(centre, s.a), u);
    if (t < -0.1 * l || t > 1.1 * l) return;
    const corners: Point[] = [
      { x: box[0], y: box[1] },
      { x: box[2], y: box[1] },
      { x: box[0], y: box[3] },
      { x: box[2], y: box[3] },
    ];
    // (some of it alongside the stretch: not all of it before its tail or past its point, as a compound's number by it may be)
    const ts = corners.map((p) => dot(sub(p, s.a), u));
    if (Math.max(...ts) <= 0 || Math.min(...ts) >= l) return;
    const cs = corners.map((p) => cross(u, sub(p, s.a)));
    if (Math.min(...cs) < 0 && Math.max(...cs) > 0) return;
    const off = Math.min(...cs.map(Math.abs));
    if (off > 2.5 * size) return;
    if (off < nearest) {
      nearest = off;
      arrow = k;
    }
  });
  return arrow;
}

const boxAll = (boxes: readonly Box[]): Box => boxes.reduce((p, b) => [Math.min(p[0], b[0]), Math.min(p[1], b[1]), Math.max(p[2], b[2]), Math.max(p[3], b[3])]);
/** The sign of the charge an atom read bears, written in its label or drawn by it: naught where it has none. */
const signOf = (a: ReadAtom): number => {
  const m = /([+-])\d*(?:\)\d*)?$/.exec(a.label ?? "");
  return Math.sign((m ? (m[1] === "+" ? 1 : -1) : 0) + (a.marked ?? 0));
};

/**
 * A figure read without the ions that are an arrow's conditions: a word over
 * or under an arrow is one, charged (the H+ of "MeOH, H+", a KF's K+) as any
 * other (HCl, H2O), so its letters are given back to the words. Told by the
 * whole block it is written in, as an arrow's words are (`arrowBy`). One by a
 * structure drawn over that arrow and charged the other way is that
 * structure's counter-ion, and stays.
 */
function conditionsOf(figure: FigureRead, arrows: readonly SchemeArrow[], bond: number): FigureRead {
  const bonded = new Set(figure.bonds.flatMap((b) => [b.a, b.b]));
  const ions = arrows.length ? figure.atoms.flatMap((a, i) => (!bonded.has(i) && ionLetters(a).length ? [i] : [])) : [];
  if (!ions.length) return figure;
  const at = new Map<FigureLetter, number>();
  for (const block of blocksOf(rowsOf([...figure.left.letters, ...ions.flatMap((i) => ionLetters(figure.atoms[i]))], arrows), arrows)) {
    const arrow = arrowBy(boxAll(block.map((r) => r.box)), block[0].size, arrows);
    if (arrow != null) for (const l of block.flatMap((r) => r.letters)) at.set(l, arrow);
  }
  const boxOfAtom = (a: ReadAtom): Box => a.box ?? [a.x, a.y, a.x, a.y];
  // (the structure an atom is of: every atom its bonds reach)
  const structureOf = (i: number): ReadAtom[] => {
    const own = new Set([i]);
    for (const j of own) for (const b of figure.bonds) if (b.a === j || b.b === j) own.add(b.a === j ? b.b : b.a);
    return [...own].map((j) => figure.atoms[j]);
  };
  const saltOver = (ion: ReadAtom, arrow: number, size: number): boolean => {
    const box = boxOfAtom(ion);
    const gap = (b: Box) => Math.hypot(Math.max(b[0] - box[2], box[0] - b[2], 0), Math.max(b[1] - box[3], box[1] - b[3], 0));
    return [...bonded].some((i) => {
      if (signOf(figure.atoms[i]) !== -signOf(ion) || gap(boxOfAtom(figure.atoms[i])) > ION_BY * bond) return false;
      return arrowBy(boxAll(structureOf(i).map(boxOfAtom)), size, arrows) === arrow;
    });
  };
  const out = new Set(
    ions.filter((i) => {
      const letters = ionLetters(figure.atoms[i]);
      const arrow = at.get(letters[0]);
      return arrow != null && !saltOver(figure.atoms[i], arrow, Math.max(...letters.map((l) => l.size)));
    }),
  );
  if (!out.size) return figure;
  // (a charge drawn in a ring by it, no letter of its own: written after it, as its sign)
  const written = [...out].flatMap((i): FigureLetter[] => {
    const a = figure.atoms[i];
    const letters = ionLetters(a);
    const last = letters.reduce((p, l) => (l.box[2] > p.box[2] ? l : p));
    const [, y0, x1] = last.box;
    return a.marked ? [...letters, { ...last, loose: undefined, c: a.marked > 0 ? "+" : "-", size: 0.7 * last.size, box: [x1, y0 - 0.2 * last.size, x1 + 0.4 * last.size, y0 + 0.2 * last.size] }] : [...letters];
  });
  const to = new Map<number, number>();
  figure.atoms.forEach((_, i) => !out.has(i) && to.set(i, to.size));
  return {
    ...figure,
    atoms: figure.atoms.filter((_, i) => !out.has(i)),
    bonds: figure.bonds.map((b) => ({ ...b, a: to.get(b.a)!, b: to.get(b.b)! })),
    left: { ...figure.left, letters: [...figure.left.letters, ...written] },
  };
}

/**
 * The words of a scheme: its letters left over, set in lines and blocks -
 * none across an arrow's line; a "+" alone, as large as the figure's
 * letters (`usual`, theirs all told: a charge is set smaller), a sign; a
 * block over or under an arrow - alongside its longest stretch, not
 * across it, near - that arrow's; each written as Meno writes words typed
 * (lib/text/smartWords `writtenAsMeant`).
 */
export function wordsOf(letters: readonly FigureLetter[], arrows: readonly SchemeArrow[], usual?: number): { words: SchemeWords[]; pluses: Point[] } {
  const rows = rowsOf(letters, arrows);
  const words: SchemeWords[] = [];
  const pluses: Point[] = [];
  const sizes = letters.map((l) => l.size).sort((a, b) => a - b);
  usual ??= sizes[Math.floor(sizes.length / 2)] ?? 10;
  for (const block of blocksOf(rows, arrows)) {
    const lines = block.map(rowText);
    const text = lines.map((l) => l.text).join("\n");
    if (!text.trim()) continue;
    const box = block.map((r) => r.box).reduce((p, b) => [Math.min(p[0], b[0]), Math.min(p[1], b[1]), Math.max(p[2], b[2]), Math.max(p[3], b[3])]);
    const centre = { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 };
    if (text === "+" && block[0].size >= 0.8 * usual) {
      pluses.push(centre);
      continue;
    }
    const styles = lines.flatMap((l, i) => [...l.styles, ...(i < lines.length - 1 ? [undefined] : [])]);
    const written = writtenAsMeant(text, styles);
    const arrow = arrowBy(box, block[0].size, arrows);
    // (lines set flush left, not about a middle: left)
    const lefts = block.map((r) => r.box[0]);
    const middles = block.map((r) => (r.box[0] + r.box[2]) / 2);
    const left = block.length > 1 && Math.max(...lefts) - Math.min(...lefts) < 0.2 * block[0].size && Math.max(...middles) - Math.min(...middles) > 0.5 * block[0].size;
    words.push({
      text: written.text,
      marks: marksOf(written.styles),
      box,
      ...(arrow != null ? { arrow } : {}),
      ...(left && arrow == null ? { align: "left" as const } : {}),
      ...(block.length > 1 ? { lines: block.map((r) => r.box) } : {}),
    });
  }
  return { words, pluses };
}

/** What a molecule written as words beside a "+" is marked with. */
export const WRITTEN_AS_WORDS = 'Written as words beside a "+": read as a molecule.';

/**
 * A figure read as a scheme: its arrows and "+" signs taken out of what it
 * is drawn with, its structures read from the rest (./read), and the
 * letters no structure took read as words - its conditions, its compounds'
 * numbers, and anything else written there. A word that a "+" joins to the
 * rest on a side of the scheme - over or under no arrow - and that reads as
 * a whole molecule (`whole`: H2O, HCl, I-) is that molecule, marked as
 * written as words; words over or under an arrow stay words.
 */
export function readScheme(
  drawn: FigureDrawn,
  reads: (label: string) => boolean = () => true,
  known: readonly GlyphShape[] = [],
  whole: (label: string) => boolean = () => false,
): SchemeRead {
  // (its chains of bars - one filled outline's - told as bonds or not by the drawing's own bond, before anything is read of them)
  const raw = shapesOf(drawn);
  if (raw.strokes.length > MOST_LINES) return { figure: { atoms: [], bonds: [], bond: 14.4, left: { letters: [] } }, arrows: [], pluses: [], words: [], bond: 14.4, tooMany: true };
  const shapes = sizedOutlines(raw, drawn.letters);
  // (how long its bonds are drawn: as most of its lines are - unless, its letters telling, those are arrows, there being no structure)
  const sizes = drawn.letters.map((l) => l.size).sort((a, b) => a - b);
  const byLetters = sizes.length ? 1.44 * sizes[Math.floor(sizes.length / 2)] : 0;
  const byLines = bondOf(shapes, drawn.letters);
  // (three lines that long or more, each meeting another long line at an end - a structure's bonds at their joints; an arrow's line
  // meets only its head's short strokes - tell it, however small the letters by them)
  const long = shapes.strokes.filter((s) => len(s) > 0.5 * byLines);
  const meetsLong = (s: Stroke) => long.some((t) => t !== s && [t.a, t.b].some((q) => dist(q, s.a) < 0.12 * len(s) || dist(q, s.b) < 0.12 * len(s)));
  const joints = long.filter((s) => Math.abs(len(s) - byLines) <= byLines / 4 && meetsLong(s)).length;
  // (but never more than six times as long as its letters are set: lines that long meeting - a page's rules, a graph's frame - are no bonds)
  const bond = byLines && (!(byLetters && byLines > 2 * byLetters) || (joints >= 3 && byLines <= 6 * byLetters)) ? byLines : byLetters || byLines || 14.4;
  // (the line most bonds are drawn with, for an arrow's weight)
  const widths = shapes.strokes.filter((s) => len(s) > 0.5 * bond && len(s) < 1.3 * bond).map((s) => s.w).sort((a, b) => a - b);
  const lineWidth = widths[Math.floor(widths.length / 2)] ?? 0;
  // (charges drawn in rings, kept from the arrows and the signs: the structure's - lib/figure/charges)
  const marked = withoutMarks(shapes, chargeMarks(shapes, bond));
  // (letters drawn as outlines and read surely from their shapes - an S, a C, an N of one part - no arrow's head, however like one)
  const lettered = (known.length ? shapeLetters(marked, bond, known) : []).filter((l) => /^[A-Za-z0-9]$/.test(l.c) && sureEnough(l));
  const asLetters = new Set(lettered.flatMap((l) => l.from));
  const free = asLetters.size ? without(marked, asLetters) : marked;
  // (a dative bond's arrow - short, an atom at each end: a letter, or another line's end - is the structure's bond, no scheme's arrow:
  //  left for the structure's reading, lib/figure/read `dativeArrows`)
  const toBox = (p: Point, b: readonly number[]) => Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[2]), Math.max(b[1] - p.y, 0, p.y - b[3]));
  const atAtom = (p: Point, own: Stroke) => drawn.letters.some((l) => toBox(p, l.box) < 0.5 * bond) || free.strokes.some((s) => s !== own && Math.min(dist(s.a, p), dist(s.b, p)) < 0.1 * bond);
  const dative = new Set<object>(dativeArrows(free, bond).filter((d) => atAtom(d.from, d.stroke) && atAtom(d.to, d.stroke)).flatMap((d) => [d.stroke, d.head, ...(d.dot ? [d.dot] : [])]));
  const { arrows, used, usedLetters } = arrowsOf(dative.size ? without(free, dative) : free, drawn.letters, bond, lineWidth);
  // (a cross as close after such a letter as the next one of its word would stand, or raised over a small count: the sign of its label's charge)
  const signsOfLabels = free.blobs.filter((b) => lettered.some((l) => {
    const h = l.box[3] - l.box[1];
    return b.box[0] > l.box[0] && b.box[0] - l.box[2] < SIGN_GAP * h && b.box[1] < l.box[3] && l.box[1] - b.box[3] < h / 2;
  }));
  const signs = plusesOf(free, bond, new Set([...used, ...signsOfLabels]));
  for (const o of signs.taken) used.add(o);
  const rest = without(shapes, used);
  // (an arrow's conditions are words, an ion among them too: H+ as HCl)
  const figure = conditionsOf(readFigure({ ...drawn, letters: drawn.letters.filter((l) => !usedLetters.has(l)) }, reads, known, rest), arrows, bond);
  // (a "+" of lines small and close by a structure's corner is a carbocation's charge, no scheme's: that atom's, and said - unless something
  // else stands across it, another molecule or a word, which it may join: the scheme's then, and said too)
  signs.pluses = signs.pluses.filter((p) => {
    const i = p.size < SMALL_SIGN * bond ? signedCorner(p, figure.atoms, figure.bond || bond) : -1;
    if (i < 0) return true;
    const a = figure.atoms[i];
    const joins = joinsAcross(p, i, figure.atoms, figure.bonds, figure.left.letters.map((l) => l.box), bond);
    figure.atoms[i] = { ...a, ...(joins ? {} : { marked: (a.marked ?? 0) + 1 }), unsure: [...(a.unsure ?? []), joins ? SIGN_BETWEEN : SIGN_BY] };
    return joins;
  });
  const { words: all, pluses } = wordsOf(figure.left.letters, arrows, sizes[Math.floor(sizes.length / 2)]);
  // (a "+" on its line, within a bond of it - or two and a half of its letters' height, where that is further - joins it to the rest)
  const signed = [...signs.pluses, ...pluses];
  const atBond = figure.bond || bond;
  const joined = (w: SchemeWords) =>
    signed.some((p) => {
      const h = w.box[3] - w.box[1];
      return p.y > w.box[1] - 0.3 * h && p.y < w.box[3] + 0.3 * h && Math.max(w.box[0] - p.x, p.x - w.box[2]) < Math.max(atBond, 2.5 * h);
    });
  const label = (w: SchemeWords) => w.text.replace(/\s+/g, "").replace(/[\u2212\u2013]/g, "-");
  const molecules = all.filter((w) => w.arrow == null && !w.text.includes("\n") && joined(w) && whole(label(w)));
  const written = molecules.map((w) => ({ x: (w.box[0] + w.box[2]) / 2, y: (w.box[1] + w.box[3]) / 2, label: label(w), box: w.box, unsure: [WRITTEN_AS_WORDS] }));
  // (a table's words - in a cell that holds no part of a structure nor of an arrow, a data table's, not a panel round part of the scheme -
  // are the table's: none an arrow's, nor any outside its cells, its caption or a footnote)
  const inside = (p: Point, b: readonly number[]) => p.x > b[0] && p.x < b[2] && p.y > b[1] && p.y < b[3];
  const dataCells = (figure.table ?? []).filter((b) => !figure.atoms.some((a) => inside(a, b)) && !arrows.some((a) => [a.tail, a.point, ...a.corners].some((p) => inside(p, b))));
  const inTable = (w: SchemeWords) => w.arrow == null && dataCells.some((b) => inside({ x: (w.box[0] + w.box[2]) / 2, y: (w.box[1] + w.box[3]) / 2 }, b));
  // (marks drawn over a picture - a 3D model's distances and their numbers, drawn over its rendering: `marksOver` - and a measurement
  // wholly within one, a number with a decimal point or a unit, are the picture's, no structure: left out, and counted to be said.
  // Where nothing of the figure lies outside its pictures, the picture is a background: nothing is taken)
  const over = marksOver(
    figure,
    drawn.pictures,
    shapes.strokes.filter((s) => s.dash),
  );
  const within = (w: SchemeWords) =>
    !over.background && MEASUREMENT.test(w.text) && drawn.pictures.some((b) => w.box[0] >= b[0] && w.box[1] >= b[1] && w.box[2] <= b[2] && w.box[3] <= b[3]);
  const words = all.filter((w) => !molecules.includes(w) && !inTable(w) && !within(w));
  const marks = over.marks + all.filter(within).length;
  const { table: _table, ...read } = over.read;
  return { figure: { ...read, atoms: [...read.atoms, ...written], left: { letters: [], ...(read.left.lines ? { lines: read.left.lines } : {}), ...(read.left.triples ? { triples: read.left.triples } : {}), ...(marks ? { marks } : {}), ...(shapes.charts ? { charts: shapes.charts } : {}) } }, arrows, pluses: signed, words, bond: atBond };
}

/** A measurement written over a picture - a distance, an angle, an energy: a number with a decimal point, or with a unit. A compound's number (3, 12a, 4') is none. */
export const MEASUREMENT = /\d[.,]\d|\d\s*(Å|°|pm\b|nm\b|kcal|kJ)/;

/** What is said of a short labelled piece lying wholly within a picture: read, but perhaps no structure. */
export const OVER_PICTURE = "Drawn over a picture: it may be a label of the picture.";

/**
 * A figure read without what is drawn over its pictures (the chemistry check's ruling): of each piece - atoms joined by bonds, or an atom
 * alone - whose atoms all lie within one picture's box, a mark is left out: a line drawn dashed or dotted (`dashed`, its two ends a
 * bond's), whatever is at its ends - a distance, a contact; a bare line of one or two bonds - no label, no ring - a distance's line, an
 * angle's two; an atom alone. A labelled piece of one or two bonds is read but said (`OVER_PICTURE`): it may be the picture's label. A
 * ring, or three bonds or more, is a structure, read as before; a structure reaching out of the picture is kept whole. Where nothing of the
 * figure lies outside its pictures, the picture is a background - a graphical abstract's - and nothing is taken (`background`).
 */
export function marksOver(read: FigureRead, pictures: readonly Box[], dashed: readonly { a: Point; b: Point }[] = []): { read: FigureRead; marks: number; background: boolean } {
  if (!pictures.length || !read.atoms.length) return { read, marks: 0, background: false };
  const up = read.atoms.map((_, i) => i);
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])));
  for (const b of read.bonds) up[root(b.a)] = root(b.b);
  const pieces = new Map<number, number[]>();
  read.atoms.forEach((_, i) => pieces.set(root(i), [...(pieces.get(root(i)) ?? []), i]));
  const inBox = (p: Point, b: Box) => p.x >= b[0] && p.x <= b[2] && p.y >= b[1] && p.y <= b[3];
  const overPicture = (ids: readonly number[]) => pictures.some((b) => ids.every((i) => inBox(read.atoms[i], b)));
  if ([...pieces.values()].every(overPicture)) return { read, marks: 0, background: true };
  // (a bond drawn as one dashed line: its two ends that line's, within a fifth of a bond)
  const near = 0.2 * (read.bond || 14.4);
  const close = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y) <= near;
  const isDashed = (b: { a: number; b: number }) => {
    const [p, q] = [read.atoms[b.a], read.atoms[b.b]];
    return dashed.some((s) => (close(s.a, p) && close(s.b, q)) || (close(s.a, q) && close(s.b, p)));
  };
  const out = new Set<number>();
  const said = new Set<number>();
  let marks = 0;
  for (const ids of pieces.values()) {
    if (!overPicture(ids)) continue;
    const own = new Set(ids);
    const bonds = read.bonds.filter((b) => own.has(b.a));
    const labelled = ids.some((i) => read.atoms[i].label);
    // (a ring: as many bonds as atoms or more)
    const ring = bonds.length >= ids.length;
    const mark = !bonds.length || bonds.every(isDashed) || (!labelled && !ring && bonds.length <= 2);
    if (mark) {
      ids.forEach((i) => out.add(i));
      marks++;
    } else if (labelled && !ring && bonds.length <= 2) ids.forEach((i) => said.add(i));
  }
  if (!marks && !said.size) return { read, marks: 0, background: false };
  const to = new Map<number, number>();
  const atoms = read.atoms.flatMap((a, i) => {
    if (out.has(i)) return [];
    to.set(i, to.size);
    return [said.has(i) ? { ...a, unsure: [...(a.unsure ?? []), OVER_PICTURE] } : a];
  });
  const bonds = read.bonds.filter((b) => !out.has(b.a)).map((b) => ({ ...b, a: to.get(b.a)!, b: to.get(b.b)! }));
  return { read: { ...read, atoms, bonds }, marks, background: false };
}

/** The box round all a scheme has: its atoms, its arrows' points, its "+" signs and its words; none, where it has nothing. */
export function schemeBox(s: SchemeRead): Box | null {
  const pts: Point[] = [...s.figure.atoms, ...s.arrows.flatMap((a) => [a.tail, ...a.corners, a.point]), ...s.pluses, ...s.words.flatMap((w) => [{ x: w.box[0], y: w.box[1] }, { x: w.box[2], y: w.box[3] }])];
  return pts.length ? boxOf(pts) : null;
}

