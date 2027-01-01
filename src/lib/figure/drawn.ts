/**
 * What a vector figure is drawn with, as PDFium reads it (src-tauri/src/pdf.rs,
 * `figure`): its paths, its letters and its pictures, each where it lies on
 * the page as drawn - in points from the page's top left, y down - and the
 * shapes they make, which `read` reads as a structure.
 */
import { withWaves } from "./waves";

/** A box on a page, in points from its top left: left, top, right, bottom. */
export type Box = [number, number, number, number];

/** A path's step: a move, a line or a curve to a point - a curve's three steps its two control points and its end - or the path closed. */
export type PathStep = ["M" | "L" | "C", number, number] | ["Z"];

/** A path as drawn: filled or stroked, in a colour (#rrggbbaa), how thick its stroke is, its steps, and whether its stroke is dashed. */
export type FigurePath = { fill: string | null; stroke: string | null; width: number; d: PathStep[]; dash?: boolean };

/** A letter as drawn: what it is, its box (its ink), where its baseline starts, its size in points, its typeface, its loose box - from where it starts to where the next letter would, as tall as its typeface - and which way its line reads as the page is shown (radians, y down; naught left to right). */
export type FigureLetter = { c: string; box: Box; at: [number, number] | null; size: number; font?: string; loose?: Box | null; dir?: number | null };

/** A figure as drawn, within a box of its page. */
export type FigureDrawn = {
  paths: FigurePath[];
  letters: FigureLetter[];
  pictures: Box[];
  /** Each picture's own size, in the pixels it is stored with, where the PDF says: by the pictures' places. */
  pixels?: ([number, number] | null)[];
};

export type Point = { x: number; y: number };

/** A straight stroke - a line stroked, or a bar filled - from `a` to `b`, `w` thick; a bar's own outline kept, as a letter's stem may be one; its colour (#rrggbbaa), and whether it is stroked dashed. */
export type Stroke = { a: Point; b: Point; w: number; outline?: Point[]; ink?: string; dash?: true; chain?: number; bar?: true; gaps?: Point[] };

/** A filled wedge: its narrow end, the middle of its wide end, and how wide that is; its outline, and its colour. */
export type Wedge = { tip: Point; base: Point; w: number; outline?: Point[]; ink?: string; chain?: number };

/** A curve stroked, as points along it: a wavy bond, a ring's circle, an arrow's arc; its colour. */
export type Curve = { pts: Point[]; closed: boolean; w: number; ink?: string };

/** A filled shape that is none of the above - a letter drawn as its outline, a dot, an arrow's head: its outlines, each closed, a hole within another where the path has one; its colour. `step`: traced in a picture, a pixel - its outlines go along the pixels' edges. */
export type Blob = { pts: Point[]; parts: Point[][]; box: Box; curved: boolean; ink?: string; chain?: number; step?: number };

/** What a figure's paths make: strokes, wedges, curves and other shapes; `charts`, how many charts' lines were taken out of them (lib/figure/charts). */
export type Shapes = { strokes: Stroke[]; wedges: Wedge[]; curves: Curve[]; blobs: Blob[]; charts?: number };

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

/** Whether a colour is paper: white, or not seen at all. */
function blank(colour: string | null): boolean {
  if (!colour) return true;
  const v = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i.exec(colour);
  if (!v) return false;
  const [r, g, b] = [v[1], v[2], v[3]].map((h) => Number.parseInt(h, 16));
  const alpha = v[4] ? Number.parseInt(v[4], 16) : 255;
  return alpha < 24 || (r > 235 && g > 235 && b > 235);
}

/** A cubic Bézier curve's points, `n` steps along it after its start. */
function bezier(p0: Point, p1: Point, p2: Point, p3: Point, n: number): Point[] {
  const out: Point[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return out;
}

/** A path's parts, each begun by a move: its points, the steps from one to the next straight or not, and whether it was closed. */
type Part = { pts: Point[]; straight: boolean[]; closed: boolean };

function partsOf(d: readonly PathStep[]): Part[] {
  const parts: Part[] = [];
  let cur: Part | null = null;
  for (let i = 0; i < d.length; i++) {
    const s = d[i];
    if (s[0] === "M") {
      cur = { pts: [{ x: s[1], y: s[2] }], straight: [], closed: false };
      parts.push(cur);
    } else if (s[0] === "L" && cur) {
      cur.pts.push({ x: s[1], y: s[2] });
      cur.straight.push(true);
    } else if (s[0] === "C" && cur && i + 2 < d.length && d[i + 1][0] === "C" && d[i + 2][0] === "C") {
      const [c1, c2, e] = [d[i], d[i + 1], d[i + 2]] as ["C", number, number][];
      const from = cur.pts[cur.pts.length - 1];
      for (const p of bezier(from, { x: c1[1], y: c1[2] }, { x: c2[1], y: c2[2] }, { x: e[1], y: e[2] }, 8)) {
        cur.pts.push(p);
        cur.straight.push(false);
      }
      i += 2;
    } else if (s[0] === "Z" && cur) {
      cur.closed = true;
    }
  }
  return parts.filter((p) => p.pts.length > 1);
}

/** A polygon's area, with its sign: positive anticlockwise as the page is drawn (y down: clockwise as seen). */
function area(pts: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    s += p.x * q.y - q.x * p.y;
  }
  return s / 2;
}

function hull(pts: readonly Point[]): Point[] {
  const ps = [...pts].sort((p, q) => p.x - q.x || p.y - q.y);
  if (ps.length < 3) return ps;
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [];
  for (const p of ps) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (const p of ps.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** The narrowest box round some points, turned as it must be: its axis (a unit vector along its long side), its middle, and its length and width. */
export function narrowestBox(pts: readonly Point[]): { u: Point; mid: Point; long: number; short: number } {
  const h = hull(pts);
  let best = { u: { x: 1, y: 0 }, mid: pts[0], long: 0, short: Infinity };
  const edges = h.length > 1 ? h.length : 1;
  for (let i = 0; i < edges; i++) {
    const p = h[i];
    const q = h[(i + 1) % h.length] ?? p;
    const len = dist(p, q);
    const u = len > 0 ? { x: (q.x - p.x) / len, y: (q.y - p.y) / len } : { x: 1, y: 0 };
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const r of h) {
      const a = r.x * u.x + r.y * u.y;
      const b = -r.x * u.y + r.y * u.x;
      a0 = Math.min(a0, a);
      a1 = Math.max(a1, a);
      b0 = Math.min(b0, b);
      b1 = Math.max(b1, b);
    }
    const [along, across] = [a1 - a0, b1 - b0];
    if (along * across < best.long * best.short || best.short === Infinity) {
      const am = (a0 + a1) / 2;
      const bm = (b0 + b1) / 2;
      const mid = { x: am * u.x - bm * u.y, y: am * u.y + bm * u.x };
      best = along >= across ? { u, mid, long: along, short: across } : { u: { x: -u.y, y: u.x }, mid, long: across, short: along };
    }
  }
  return best;
}

/**
 * A filled shape read: a bar (a line drawn as a thin filled box), a wedge
 * (narrow at one end), or neither. How wide it is at each end is taken
 * where its edges cross a tenth of its length in from that end. `line`, how
 * wide the figure's lines are drawn (`lineOf`).
 */
function filledShape(pts: Point[], curved: boolean, line: number): { stroke: Stroke } | { wedge: Wedge } | null {
  if (pts.length < 3) return null;
  // (a wedge cut back to an H set close, wider than it is long: three corners, two sides from its tip as long as each other and the
  // third, its wide end, longer - its narrowest box lies along that end, not down the wedge)
  const corners = pts.filter((p, i) => !pts.slice(0, i).some((q) => dist(p, q) < 1e-3));
  if (!curved && corners.length === 3) {
    for (let i = 0; i < 3; i++) {
      const [tip, p, q] = [corners[i], corners[(i + 1) % 3], corners[(i + 2) % 3]];
      const [sp, sq, end] = [dist(tip, p), dist(tip, q), dist(p, q)];
      if (Math.abs(sp - sq) < 0.1 * Math.max(sp, sq) && end > 1.05 * Math.max(sp, sq)) {
        return { wedge: { tip, base: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, w: end, outline: pts } };
      }
    }
  }
  const { u, mid, long, short } = narrowestBox(pts);
  // (a wedge cut short at a label may be little longer than wide; a bar is long)
  if (long <= 0 || long < 1.2 * short) return null;
  const a = (p: Point) => (p.x - mid.x) * u.x + (p.y - mid.y) * u.y;
  const b = (p: Point) => -(p.x - mid.x) * u.y + (p.y - mid.y) * u.x;
  const band = (sign: number) => pts.filter((p) => sign * a(p) >= long / 2 - Math.max(0.12 * long, 0.6 * short));
  // (how wide it is a tenth of its length in from either end, where its edges cross there: an end cut
  // slanting - a wedge's wide end cut along the bond it meets - has one corner nearer than the other)
  const widthAt = (t: number) => {
    const bs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      const [ap, aq] = [a(p), a(q)];
      if (ap === aq || (ap - t) * (aq - t) > 0) continue;
      bs.push(b(p) + ((b(q) - b(p)) * (t - ap)) / (aq - ap));
    }
    return bs.length >= 2 ? Math.max(...bs) - Math.min(...bs) : 0;
  };
  // (the wider end measured where it is widest in its half: one cut slanting far along - a tip rounded, its wide end cut
  // along the bond it meets for a sixth of its length - is narrower a tenth in)
  const widest = (sign: number) => Math.max(...[0.1, 0.2, 0.3, 0.4].map((f) => widthAt(sign * f * long)));
  // (the narrower end measured a tenth in, and nearer its end too: a narrow end capped with a short point - its sides cut in to it from
  // a little way back, as some programs draw a wedge's - is narrower there)
  const narrowAt = (sign: number) => Math.min(widthAt(sign * 0.4 * long), ...[0.45, 0.48].map((f) => widthAt(sign * f * long) || Infinity));
  const [n0, n1] = [narrowAt(-1), narrowAt(1)];
  const [m0, m1] = [widest(-1), widest(1)];
  const [w0, w1] = m1 >= m0 ? [n0, m1] : [m0, n1];
  const fill = Math.abs(area(pts)) / (long * short);
  const at = (t: number): Point => ({ x: mid.x + u.x * t, y: mid.y + u.y * t });
  // (narrow at one end: under two fifths of the other - or, in a figure of heavy lines, which a wedge is drawn hardly three times as wide as,
  // no wider than such a line there and twice as wide at the other)
  const narrows = Math.min(w0, w1) < 0.4 * Math.max(w0, w1) || (Math.min(w0, w1) <= 1.05 * line && Math.max(w0, w1) >= 2 * line);
  // (all but convex: a letter of straight lines alone - an F, wide at one end - is not, a wedge of however many corners is)
  if (!curved && (corners.length <= 6 || Math.abs(area(pts)) >= 0.85 * Math.abs(area(hull(corners)))) && Math.max(w0, w1) > 0 && narrows && fill > 0.35 && fill < WEDGE_FILL) {
    // (its tip the middle of its narrow end's points; its base the middle of its wide end's outermost two, of
    // all its points that far along - so the middle of a wide end cut slanting)
    const toWide = w0 < w1 ? 1 : -1;
    const narrow = band(-toWide);
    const wide = pts.filter((p) => toWide * a(p) >= 0);
    const tip = narrow.reduce((p, q) => ({ x: p.x + q.x / narrow.length, y: p.y + q.y / narrow.length }), { x: 0, y: 0 });
    const lo = wide.reduce((p, q) => (b(q) < b(p) ? q : p));
    const hi = wide.reduce((p, q) => (b(q) > b(p) ? q : p));
    return { wedge: { tip, base: { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2 }, w: b(hi) - b(lo), outline: pts } };
  }
  if (fill > 0.75 && long >= 2.5 * short) return { stroke: { a: at(-long / 2), b: at(long / 2), w: short, outline: pts } };
  // (the piece of a bond left between a label and a bond in front of it, its end cut along that one: four corners, as wide as the
  // figure's own lines - in heavy lines it is hardly longer than wide)
  if (!curved && corners.length === 4 && fill > 0.75 && long >= SHORT_BAR * short && Math.abs(short - line) <= 0.05 * line) return { stroke: { a: at(-long / 2), b: at(long / 2), w: short, outline: pts } };
  // (a wedge cut flat at its narrow end, a line's width across - four corners: its narrowest box lies along a
  // side, not down its middle, so it is told by its ends instead)
  const cut = curved ? null : flatTipped(pts);
  return cut ? { wedge: cut } : null;
}

/** How many of a line's widths long a filled piece as wide as the figure's lines is at least, for which way it goes to be told. */
const SHORT_BAR = 1.5;

/**
 * How much of its narrowest box a wedge fills at most: a triangle half; one whose sides run in to near half its wide end before
 * they are cut in to a point, a bond long, most of three quarters - a bar, over three quarters, is a line.
 */
const WEDGE_FILL = 0.75;

/** A wedge drawn as four corners - its narrow end a short edge, its wide end the opposite one, far apart - or none. */
function flatTipped(given: Point[]): Wedge | null {
  const pts = given.filter((p, i) => dist(p, given[(i + 1) % given.length]) > 1e-3);
  if (pts.length !== 4) return null;
  const edge = (i: number) => [pts[i], pts[(i + 1) % 4]] as const;
  const length = (i: number) => dist(...edge(i));
  // (its ends: the two opposite edges shorter together)
  const [e, f] = length(0) + length(2) <= length(1) + length(3) ? [0, 2] : [1, 3];
  const [narrow, wide] = length(e) <= length(f) ? [e, f] : [f, e];
  const mid = (i: number) => {
    const [p, q] = edge(i);
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  };
  const [tip, base] = [mid(narrow), mid(wide)];
  // (each end as wide as it is across the way from one to the other: a wide end cut slanting along a bond is longer than wide)
  const l = dist(tip, base);
  if (!l) return null;
  const across = (i: number) => {
    const [p, q] = edge(i);
    return Math.abs(((q.x - p.x) * (base.y - tip.y) - (q.y - p.y) * (base.x - tip.x)) / l);
  };
  if (across(narrow) >= 0.4 * across(wide) || l < 2.5 * across(wide)) return null;
  return { tip, base, w: across(wide), outline: given };
}

/**
 * How thin a bar is at the most, against the polygon's longest straight run, to be a bond's line drawn as a filled outline: a line's width is a tenth of a
 * bond or less (a letter's stroke, a fifth and more, is not); a bar cut short at a label is as thin as the bond it is the end of.
 */
const BAR_THIN = 0.1;

/**
 * A chain or a ring of bonds drawn as ONE filled outline - the thin polygon a drawing program leaves where it draws a chain's lines joined, its corners
 * mitred or rounded, a ring as its outer and its inner outline - read as the bars it is made of: each bond's two long edges, a line's width apart,
 * running opposite ways and over each other for most of their length, are one bar from end to end (its ends where it meets the next bar's line, a
 * mitred corner's two points brought back to the one corner). Only a polygon of two bars or more is a chain; one whose bars do not meet at corners
 * is a letter's stems, one whose bars do not fill it is a shape of its own - a frame, an arrow, a bracket's drawn tick: none. Its bars as strokes, or none.
 * What a chain of bars is - a drawing's bonds, or a chart's line, a speck, a letter - is told by the drawing's own bond (`outlineChains`, ./read), not here.
 */
export function barsOfOutline(parts: readonly { pts: Point[]; straight: boolean[]; closed: boolean }[]): Stroke[] | null {
  // (each straight run of each part: a curve's steps - a rounded corner, a rounded end - are no run, and runs along one line are one)
  type Run = { a: Point; b: Point; len: number; u: Point };
  const runs: Run[] = [];
  for (const part of parts) {
    const n = part.pts.length;
    const steps = part.closed || dist(part.pts[0], part.pts[n - 1]) < 1e-3 ? n : n - 1;
    let cur: Run | null = null;
    for (let i = 0; i < steps; i++) {
      const [p, q] = [part.pts[i], part.pts[(i + 1) % n]];
      const len = dist(p, q);
      const straight = i < part.straight.length ? part.straight[i] : true;
      if (len < 1e-3 || !straight) {
        if (cur) runs.push(cur);
        cur = null;
        continue;
      }
      const u = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
      if (cur && Math.abs(cur.u.x * u.y - cur.u.y * u.x) < Math.sin((1.5 * Math.PI) / 180) && cur.u.x * u.x + cur.u.y * u.y > 0) {
        cur = { a: cur.a, b: q, len: dist(cur.a, q), u };
      } else {
        if (cur) runs.push(cur);
        cur = { a: p, b: q, len, u };
      }
    }
    if (cur) runs.push(cur);
  }
  const longest = Math.max(0, ...runs.map((r) => r.len));
  const long = runs.filter((r) => r.len >= 0.25 * longest);
  // (the pairs: two runs running opposite ways, a line's width apart, over each other for most of the shorter)
  const across = (r: Run, p: Point) => (p.x - r.a.x) * -r.u.y + (p.y - r.a.y) * r.u.x;
  const along = (r: Run, p: Point) => (p.x - r.a.x) * r.u.x + (p.y - r.a.y) * r.u.y;
  const partner = new Map<Run, { run: Run; gap: number }>();
  for (const r of long) {
    for (const t of long) {
      if (t === r || r.u.x * t.u.x + r.u.y * t.u.y > -0.99) continue;
      const gap = Math.abs(across(r, t.a) + across(r, t.b)) / 2;
      const spread = Math.abs(across(r, t.a) - across(r, t.b));
      if (gap < 1e-3 || gap > BAR_THIN * longest || spread > 0.25 * gap + 0.05) continue;
      const [lo, hi] = [Math.max(0, Math.min(along(r, t.a), along(r, t.b))), Math.min(r.len, Math.max(along(r, t.a), along(r, t.b)))];
      if (hi - lo < 0.7 * Math.min(r.len, t.len)) continue;
      if (!partner.has(r) || gap < partner.get(r)!.gap) partner.set(r, { run: t, gap });
    }
  }
  const bars: { a: Point; b: Point; w: number }[] = [];
  const taken = new Set<Run>();
  for (const [r, { run: t, gap }] of partner) {
    if (taken.has(r) || partner.get(t)?.run !== r) continue;
    taken.add(r).add(t);
    // (the line between them, over the length they share)
    const [lo, hi] = [Math.max(0, Math.min(along(r, t.a), along(r, t.b))), Math.min(r.len, Math.max(along(r, t.a), along(r, t.b)))];
    const side = (across(r, t.a) + across(r, t.b)) / 4;
    const at = (x: number): Point => ({ x: r.a.x + r.u.x * x + -r.u.y * side, y: r.a.y + r.u.y * x + r.u.x * side });
    bars.push({ a: at(lo), b: at(hi), w: gap });
  }
  if (bars.length < 2) return null;
  // (a chain's corners: where two bars' lines cross near their ends, the one point - a mitred corner's two points brought back to it)
  const dir = (b: { a: Point; b: Point }) => ({ x: (b.b.x - b.a.x) / dist(b.a, b.b), y: (b.b.y - b.a.y) / dist(b.a, b.b) });
  let corners = 0;
  for (let i = 0; i < bars.length; i++) {
    for (let j = i + 1; j < bars.length; j++) {
      const [p, q] = [bars[i], bars[j]];
      const [u, v] = [dir(p), dir(q)];
      const den = u.x * v.y - u.y * v.x;
      if (Math.abs(den) < Math.sin((12 * Math.PI) / 180)) continue;
      const t = ((q.a.x - p.a.x) * v.y - (q.a.y - p.a.y) * v.x) / den;
      const hit = { x: p.a.x + u.x * t, y: p.a.y + u.y * t };
      const reach = 2 * Math.max(p.w, q.w) + 0.5;
      const endP = dist(hit, p.a) < dist(hit, p.b) ? "a" : "b";
      const endQ = dist(hit, q.a) < dist(hit, q.b) ? "a" : "b";
      if (dist(hit, p[endP]) > reach || dist(hit, q[endQ]) > reach) continue;
      p[endP] = hit;
      q[endQ] = hit;
      corners++;
    }
  }
  // (a chain: its bars meet at corners, one fewer than they are - or as many, a ring; two stems of a big letter meet at none)
  if (corners < bars.length - 1) return null;
  // (the bars fill the polygon: their areas the polygon's, its corners and ends besides - else it is a shape of its own)
  const polygon = Math.abs(parts.reduce((t, p) => t + area(p.pts), 0));
  const barred = bars.reduce((t, b) => t + dist(b.a, b.b) * b.w, 0);
  if (polygon <= 0 || barred < 0.6 * polygon || barred > 1.25 * polygon) return null;
  return bars.map((b) => ({ a: b.a, b: b.b, w: b.w }));
}

/** How wide a figure's lines are drawn: as wide as the middle one of them, its bonds being most of them; 0 where none is drawn as a line. */
function lineOf(paths: readonly FigurePath[]): number {
  const widths = paths.filter((p) => blank(p.fill) && !blank(p.stroke) && p.width > 0).map((p) => p.width).sort((a, b) => a - b);
  return widths.length ? widths[Math.floor(widths.length / 2)] : 0;
}

/** The shapes a figure's paths make: what is drawn in paper's colour left out. */
export function shapesOf(drawn: FigureDrawn): Shapes {
  const line = lineOf(drawn.paths);
  const out: Shapes = { strokes: [], wedges: [], curves: [], blobs: [] };
  // (each filled shape read as a line or as a shape of no kind, and its corners)
  const cornersOf = new Map<object, Point[]>();
  // (what a chain's polygon makes besides its bars - the shapes it was read as before - carries the chain's number, so that the reader can have
  // either the bars or those, as the chain proves to be bonds or not: `outlineChains`)
  let chains = 0;
  let open: { id: number; s: number; b: number; w: number } | null = null;
  const close = () => {
    if (!open) return;
    for (const s of out.strokes.slice(open.s)) if (!s.bar) s.chain = open.id;
    for (const b of out.blobs.slice(open.b)) b.chain = open.id;
    for (const w of out.wedges.slice(open.w)) w.chain = open.id;
    open = null;
  };
  for (const path of drawn.paths) {
    close();
    const parts = partsOf(path.d);
    const filled = !blank(path.fill);
    const stroked = !blank(path.stroke) && path.width >= 0;
    if (filled) {
      const ink = path.fill!;
      // (a chain or a ring of bonds drawn as one filled outline: the bars it is made of, each a line)
      const bars = barsOfOutline(parts);
      if (bars) {
        const id = ++chains;
        for (const b of bars) out.strokes.push({ ...b, ink, chain: id, bar: true });
        open = { id, s: out.strokes.length, b: out.blobs.length, w: out.wedges.length };
      }
      // (a letter drawn as its outline - several parts in one path, curved, a hole in some - is a blob whole)
      const curved = parts.some((p) => p.straight.some((s) => !s));
      if (parts.length > 1 && curved) {
        const pts = parts.flatMap((p) => p.pts);
        out.blobs.push({ pts, parts: parts.map((p) => p.pts), box: boxOf(pts), curved, ink });
        continue;
      }
      for (const p of parts) {
        const pc = p.straight.some((s) => !s);
        const read = filledShape(p.pts, pc, line);
        if (read && "wedge" in read) {
          out.wedges.push({ ...read.wedge, ink });
          continue;
        }
        const made = read && "stroke" in read ? { ...read.stroke, ink } : { pts: p.pts, parts: [p.pts], box: boxOf(p.pts), curved: pc, ink };
        if ("a" in made) out.strokes.push(made);
        else out.blobs.push(made);
        if (!pc) cornersOf.set(made, p.pts);
      }
      if (!stroked) continue;
    }
    if (!stroked) continue;
    // (a path of a thousand lines and more, short ones - a spectrum's or a chart's trace, drawn a step at a time - is no structure's)
    if (traceOf(parts)) continue;
    const w = Math.max(path.width, 0.1);
    const ink = path.stroke!;
    const dash = path.dash ? { dash: true as const } : {};
    for (const p of parts) {
      // (a line of a hundred corners and more, open - a spectrum's or a chart's trace - is no structure's: no bonds of it; a
      // ring's circle drawn as many short lines is closed)
      if (p.pts.length > TRACE && !p.closed) continue;
      if (p.straight.every(Boolean)) {
        const pts = p.closed && dist(p.pts[0], p.pts[p.pts.length - 1]) > 1e-3 ? [...p.pts, p.pts[0]] : p.pts;
        for (let i = 1; i < pts.length; i++) if (dist(pts[i - 1], pts[i]) > 1e-3) out.strokes.push({ a: pts[i - 1], b: pts[i], w, ink, ...dash });
      } else {
        out.curves.push({ pts: p.pts, closed: p.closed, w, ink });
      }
    }
  }
  close();
  // (a curve drawn piece by piece - a wavy bond - one curve, before its pieces are taken for a longer line's, or for the edges of the fills
  // that round its joints)
  Object.assign(out, withWaves(out));
  // (a line drawn again over a longer one - a joint drawn as short pieces along the bonds that meet there, as some drawings
  // have one - is that line's, not a line of its own)
  out.strokes = withoutDrawnOver(withoutGrounds({ ...out, strokes: withoutHighlights(out) }, cornersOf));
  // (a wedge drawn in two colours - black from its stereocentre to its middle, its wide half on in its atom's colour, as a
  // drawing in element colours has one - is one wedge: a filled four-cornered shape of another colour, its narrow end at the wedge's wide one,
  // widening on the same way)
  out.wedges = out.wedges.map((w) => {
    const l = dist(w.tip, w.base);
    if (!l) return w;
    const u = { x: (w.base.x - w.tip.x) / l, y: (w.base.y - w.tip.y) / l };
    // (read as a shape of no kind, or as a line where it is long and its ends near as wide)
    for (const b of [...out.blobs, ...out.strokes]) {
      const pts = cornersOf.get(b);
      if (!pts || (b.ink ?? "") === (w.ink ?? "")) continue;
      const corners = pts.filter((p, i) => !pts.slice(0, i).some((q) => dist(p, q) < 1e-3));
      if (corners.length !== 4) continue;
      const near = corners.filter((p) => dist(p, w.base) <= 0.75 * w.w + 0.5);
      const far = corners.filter((p) => !near.includes(p));
      if (near.length !== 2 || far.length !== 2) continue;
      const end = { x: (far[0].x + far[1].x) / 2, y: (far[0].y + far[1].y) / 2 };
      const on = (end.x - w.base.x) * u.x + (end.y - w.base.y) * u.y;
      const off = Math.abs((end.x - w.base.x) * u.y - (end.y - w.base.y) * u.x);
      if (on <= 0 || off > 0.2 * on || dist(far[0], far[1]) <= dist(near[0], near[1])) continue;
      out.blobs = out.blobs.filter((x) => x !== b);
      out.strokes = out.strokes.filter((x) => x !== b);
      return { ...w, base: end, w: dist(far[0], far[1]), outline: [...(w.outline ?? []), ...corners] };
    }
    return w;
  });
  // (a wedge cut back so far its three sides are near as long - a filled triangle, no way of its own - is narrow at the one corner a
  // line ends at: its stereocentre)
  out.blobs = out.blobs.filter((b) => {
    const corners = b.pts.filter((p, i) => !b.pts.slice(0, i).some((q) => dist(p, q) < 1e-3));
    if (b.curved || b.parts.length !== 1 || corners.length !== 3) return true;
    const sides = [0, 1, 2].map((i) => dist(corners[(i + 1) % 3], corners[(i + 2) % 3]));
    if (Math.max(...sides) > 1.15 * Math.min(...sides)) return true;
    const near = Math.min(...sides) / 4;
    // (not its own edges, stroked round it)
    const edge = (st: Stroke) => [st.a, st.b].every((e) => corners.some((c) => dist(c, e) < near));
    const lineEnds = out.strokes.filter((st) => !edge(st)).flatMap((st) => [st.a, st.b]);
    const at = corners.filter((c) => lineEnds.some((e) => dist(c, e) < near));
    if (at.length !== 1) return true;
    const [p, q] = corners.filter((c) => c !== at[0]);
    out.wedges.push({ tip: at[0], base: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, w: dist(p, q), outline: b.pts, ...(b.ink ? { ink: b.ink } : {}) });
    return false;
  });
  // (a wedge's edges stroked round it - filled, then outlined, as some drawings have one - its own, no lines: each end at a corner of it)
  // (an edge runs from one corner to another: a short line with both ends by one corner - a hash's line beside a wedge's corner carried
  // out to the hash's own line, as a wide end drawn into the bonds it meets has one - is no edge of it, and is kept)
  const corner = (p: Point, w: Wedge, d: number) => {
    const q = (w.outline ?? []).reduce<Point | null>((m, c) => (!m || dist(p, c) < dist(p, m) ? c : m), null);
    return q && dist(p, q) <= d ? q : null;
  };
  const edgeOf = (s: Stroke, w: Wedge, d: number) => {
    const [i, j] = [corner(s.a, w, d), corner(s.b, w, d)];
    // (two corners, not one written twice: within a thousandth, as `filledShape` tells its corners)
    return !!i && !!j && dist(i, j) > 1e-3;
  };
  out.strokes = out.strokes.filter((s) => !out.wedges.some((w) => edgeOf(s, w, Math.max(0.5, 2 * s.w))));
  // (and a line drawn down a wedge, within it - its middle line, under the fill or over it, as some programs draw one - its own: else
  // read as a bond beside it, to an atom of its own at the wide end)
  const inWedge = (p: Point, w: Wedge, d: number) => {
    const l = dist(w.tip, w.base);
    const u = { x: (w.base.x - w.tip.x) / l, y: (w.base.y - w.tip.y) / l };
    const on = (p.x - w.tip.x) * u.x + (p.y - w.tip.y) * u.y;
    const off = Math.abs((p.x - w.tip.x) * u.y - (p.y - w.tip.y) * u.x);
    // (reaching a little past its tip too: the middle of a narrow end's points, short of where a line drawn down it ends at a point)
    return on >= -Math.max(d, 0.1 * l) && on <= l + d && off <= (w.w / 2) * Math.max(0, Math.min(1, on / l)) + d;
  };
  out.strokes = out.strokes.filter(
    (s) => !out.wedges.some((w) => dist(w.tip, w.base) > 0 && dist(s.a, s.b) > 0.5 * dist(w.tip, w.base) && inWedge(s.a, w, Math.max(0.5, 2 * s.w)) && inWedge(s.b, w, Math.max(0.5, 2 * s.w))),
  );
  // (a line drawn in two colours - a bond to an atom drawn in that atom's colour from its middle on, as a drawing in element
  // colours has one - is one line: two lines of different colours, end to end along one way, nothing else ending where they meet)
  // (once: a line so joined is a bond whole - an sp carbon's single bond going straight on into its triple bond's middle line is
  // another)
  const twoTone = new Set<Stroke>();
  for (let merged = true; merged; ) {
    merged = false;
    // (the lines' ends on a grid, so that each is looked for only among the lines ending near it)
    const reach = Math.max(2 * out.strokes.reduce((m, q) => Math.max(m, q.w), 0), 1e-3);
    // (a figure of one colour has none)
    const inks = new Set(out.strokes.map((q) => q.ink ?? ""));
    if (inks.size < 2) break;
    const ends = new Map<string, number[]>();
    const cellOf = (p: Point) => [Math.floor(p.x / reach), Math.floor(p.y / reach)];
    const keyOf = (ink: string, cx: number, cy: number) => `${ink}|${cx},${cy}`;
    out.strokes.forEach((q, k) => {
      for (const e of [q.a, q.b]) {
        const [cx, cy] = cellOf(e);
        const key = keyOf(q.ink ?? "", cx, cy);
        (ends.get(key) ?? ends.set(key, []).get(key)!).push(k);
      }
    });
    // (the lines ending near a point, of the colours given)
    const near = (p: Point, of: readonly string[]) => {
      const [cx, cy] = cellOf(p);
      const out: number[] = [];
      for (const ink of of) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) out.push(...(ends.get(keyOf(ink, cx + dx, cy + dy)) ?? []));
      return [...new Set(out)];
    };
    const all = [...inks];
    for (let i = 0; i < out.strokes.length && !merged; i++) {
      const own = out.strokes[i].ink ?? "";
      for (const j of near(out.strokes[i].b, all.filter((ink) => ink !== own))) {
        if (merged) break;
        const [s, t] = [out.strokes[i], out.strokes[j]];
        if (i === j || (s.ink ?? "") === (t.ink ?? "") || s.dash || t.dash || s.outline || t.outline || twoTone.has(s) || twoTone.has(t)) continue;
        // (as wide as each other, or near it: a bond's line on a wide highlight or a band, within its width of the end, is no other half of it)
        const w = Math.max(s.w, t.w);
        if (w > AGAIN_TIMES * Math.min(s.w, t.w) || dist(s.b, t.a) > w) continue;
        const ls = dist(s.a, s.b), lt = dist(t.a, t.b);
        if (!ls || !lt) continue;
        const cos = ((s.b.x - s.a.x) * (t.b.x - t.a.x) + (s.b.y - s.a.y) * (t.b.y - t.a.y)) / (ls * lt);
        if (cos < Math.cos((3 * Math.PI) / 180)) continue;
        // (a line side by side with it - a double bond's other, its colours changing at the same place - is no other ending there)
        const alongside = (o: Stroke) => {
          const lo = dist(o.a, o.b);
          return lo > 0 && Math.abs(((o.b.x - o.a.x) * (s.b.y - s.a.y) - (o.b.y - o.a.y) * (s.b.x - s.a.x)) / (lo * ls)) < Math.sin((3 * Math.PI) / 180);
        };
        const others = near(s.b, all).filter((k) => {
          const o = out.strokes[k];
          return k !== i && k !== j && (dist(o.a, s.b) <= 2 * w || dist(o.b, s.b) <= 2 * w) && !alongside(o);
        });
        if (others.length) continue;
        out.strokes[i] = { a: s.a, b: t.b, w: Math.max(s.w, t.w), ...(s.ink ? { ink: s.ink } : {}) };
        twoTone.add(out.strokes[i]);
        out.strokes.splice(j, 1);
        merged = true;
      }
    }
  }
  return withoutCurvedArrows(out);
}

/**
 * The shapes without their curved arrows - an electron-pushing arrow, its curve stroked or drawn as a thin filled outline, its head a dart at an end
 * of it: no bond, nor a letter, of either. A dart is a filled shape of four corners, the fourth cut in from its wide end toward its tip (a wedge has
 * none cut in), the curve's end at that corner. A straight arrow's head, at a line's end, is the scheme reader's (./scheme).
 */
export function withoutCurvedArrows(shapes: Shapes): Shapes {
  const curves = [...shapes.curves.filter((c) => !c.closed).map((c) => ({ of: c as object, pts: c.pts, w: c.w })), ...shapes.blobs.filter(thinCurve).map((b) => ({ of: b as object, pts: b.pts, w: 0 }))];
  if (!curves.length) return shapes;
  const gone = new Set<object>();
  for (const w of shapes.wedges) {
    const notch = w.outline && dartNotch(w.outline);
    if (!notch) continue;
    // (the curve's end at the notch: within its line's width, and half a line's more, of the curve's points)
    const reach = Math.max(0.5, 0.15 * dist(w.tip, w.base));
    const curve = curves.find((c) => c.pts.some((p) => dist(p, notch) <= reach + c.w));
    if (!curve) continue;
    gone.add(w).add(curve.of);
  }
  if (!gone.size) return shapes;
  return { strokes: shapes.strokes, wedges: shapes.wedges.filter((w) => !gone.has(w)), curves: shapes.curves.filter((c) => !gone.has(c)), blobs: shapes.blobs.filter((b) => !gone.has(b)) };
}

/** A curve drawn as a filled outline: curved, one part, filling under half its box - a dot, a round blob, fills more (its dart tells it from a letter). */
function thinCurve(b: Blob): boolean {
  const [w, h] = [b.box[2] - b.box[0], b.box[3] - b.box[1]];
  return b.curved && b.parts.length === 1 && w * h > 0 && Math.abs(area(b.pts)) < 0.5 * w * h;
}

/** A dart's cut-in corner: of a filled shape's four corners, the one inside the triangle of the other three, at the middle of its wide end; or none. */
function dartNotch(outline: readonly Point[]): Point | null {
  const corners = outline.filter((p, i) => !outline.slice(0, i).some((q) => dist(p, q) < 1e-3));
  if (corners.length !== 4) return null;
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  for (let i = 0; i < 4; i++) {
    const [n, a, tip, b] = [corners[i], corners[(i + 1) % 4], corners[(i + 2) % 4], corners[(i + 3) % 4]];
    const s = [side(a, tip, n), side(tip, b, n), side(b, a, n)];
    if (!(s.every((v) => v > 0) || s.every((v) => v < 0))) continue;
    // (cut in a little - a fifth of the way to the tip at the least - and not past the middle: a dart's, not a sliver's)
    const base = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const depth = dist(base, n) / dist(base, tip);
    if (depth >= 0.1 && depth <= 0.6) return n;
  }
  return null;
}

export function boxOf(pts: readonly Point[]): Box {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return [x0, y0, x1, y1];
}

/** A box turned about a point by a quarter or more: the box round its turned corners. */
function turnedBox(b: Box, turn: (p: Point) => Point): Box {
  return boxOf([turn({ x: b[0], y: b[1] }), turn({ x: b[2], y: b[1] }), turn({ x: b[0], y: b[3] }), turn({ x: b[2], y: b[3] })]);
}

/**
 * A figure whose words read other than left to right as the page shows it
 * - a scheme printed sideways, a page turned a quarter - turned so that
 * they do: by the quarter most of its letters read, turned back (or by
 * `given`, a quarter found otherwise); and how a point of the turned figure
 * is taken back to the page. A figure whose words read left to right, or
 * that has none, is as it was.
 */
export function uprightOf(drawn: FigureDrawn, given?: number): { drawn: FigureDrawn; back: (p: Point) => Point; quarters: number } {
  const votes = [0, 0, 0, 0];
  for (const l of drawn.letters) if (l.dir != null && Number.isFinite(l.dir)) votes[(((Math.round(l.dir / (Math.PI / 2)) % 4) + 4) % 4)]++;
  if (given) votes[given % 4] = Infinity;
  const quarters = votes.indexOf(Math.max(...votes));
  if (!quarters || !votes[quarters]) return { drawn, back: (p) => p, quarters: 0 };
  const a = -(quarters * Math.PI) / 2;
  const [c, s] = [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
  const turn = (p: Point): Point => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c });
  const back = (p: Point): Point => ({ x: p.x * c + p.y * s, y: -p.x * s + p.y * c });
  const step = (st: PathStep): PathStep => {
    if (st[0] === "Z") return st;
    const q = turn({ x: st[1], y: st[2] });
    return [st[0], q.x, q.y];
  };
  return {
    drawn: {
      paths: drawn.paths.map((p) => ({ ...p, d: p.d.map(step) })),
      letters: drawn.letters.map((l) => {
        const at = l.at ? turn({ x: l.at[0], y: l.at[1] }) : null;
        return { ...l, box: turnedBox(l.box, turn), at: at ? [at.x, at.y] : null, ...(l.loose ? { loose: turnedBox(l.loose, turn) } : {}), ...(l.dir != null ? { dir: l.dir + a } : {}) };
      }),
      pictures: drawn.pictures.map((b) => turnedBox(b, turn)),
    },
    back,
    quarters,
  };
}

/** How many times as wide as a bond's own line one is at the least to be a highlight behind it, and no bond's line of its own: as wide as `read` says a bar is (`BAR_TIMES`). */
const HIGHLIGHT = 3.8;
/** ... how far beside a highlight's middle the ink of the bond it marks may lie, in its width, and how far off its way that may run (the angle's sine). */
const HIGHLIGHT_ASIDE = 0.25;
const HIGHLIGHT_LEVEL = 0.1;

/** ... in how many pieces one highlight is drawn at the most, and how far apart, in its width, the ends of two of them may lie. */
const PIECES = 8;
const PIECES_APART = 0.1;
/** Whether two lines are as wide as each other, as the pieces of one are; whether they run the same way; and whether an end of one lies by an end of the other. */
const sameWidth = (s: Stroke, t: Stroke) => Math.abs(t.w - s.w) <= 0.1 * s.w;
const level = (s: Stroke, t: Stroke) => Math.abs((t.b.x - t.a.x) * (s.b.y - s.a.y) - (t.b.y - t.a.y) * (s.b.x - s.a.x)) <= HIGHLIGHT_LEVEL * dist(s.a, s.b) * dist(t.a, t.b);
const meet = (s: Stroke, t: Stroke, near: number) => [s.a, s.b].some((p) => [t.a, t.b].some((q) => dist(p, q) <= near));

/**
 * Lines without the highlights: a wide line with a bond's own ink, of another colour, along its middle - a line or a wedge over half its length, a
 * hashed bond's lines across it over a third - is no bond. Read as one it would hide the bond under it, and the first lines of a hashed bond at its
 * end. A highlight in pieces end to end, whatever the colour of each, is one, measured whole. A wide line with no such ink on it stays: it may be the
 * bond's only line. So does one that lies along a bond by chance: a frame's side, a bar's part, an arrow's shaft, meeting at its end another line as
 * wide, of its colour, that marks no bond.
 */
function withoutHighlights({ strokes, wedges, blobs }: Shapes): Stroke[] {
  const thin = strokes.reduce((m, s) => Math.min(m, s.w), Infinity);
  const wide = strokes.filter((s) => s.w >= HIGHLIGHT * thin);
  const marks = (s: Stroke, inks = [s.ink ?? ""]) => {
    const l = dist(s.a, s.b);
    const u = { x: (s.b.x - s.a.x) / l, y: (s.b.y - s.a.y) / l };
    const along = (p: Point) => (p.x - s.a.x) * u.x + (p.y - s.a.y) * u.y;
    const aside = (p: Point) => Math.abs((p.y - s.a.y) * u.x - (p.x - s.a.x) * u.y);
    const middle = (p: Point) => aside(p) <= HIGHLIGHT_ASIDE * s.w && along(p) >= -s.w / 2 && along(p) <= l + s.w / 2;
    // (points along its middle, over at least a share of its length)
    const over = (ps: Point[], share: number) => {
      const at = ps.map((p) => Math.min(l, Math.max(0, along(p))));
      return ps.every(middle) && Math.max(...at) - Math.min(...at) >= share * l;
    };
    // (ink that is seen on it, of another colour: a bold bond's own middle line is of its colour)
    const seen = (t: { ink?: string }) => !inks.includes(t.ink ?? "");
    const bond = (p: Point, q: Point) => Math.abs((q.x - p.x) * u.y - (q.y - p.y) * u.x) <= HIGHLIGHT_LEVEL * dist(p, q) && over([p, q], 0.5);
    const own = strokes.filter((t) => t.w * HIGHLIGHT <= s.w && seen(t));
    if (own.some((t) => bond(t.a, t.b)) || wedges.some((w) => seen(w) && bond(w.tip, w.base))) return true;
    // (a hashed bond's lines, its shortest drawn as filled pieces: shapes of no kind)
    const across = own.filter((t) => dist(t.a, t.b) < s.w && Math.abs(along(t.b) - along(t.a)) <= 0.3 * dist(t.a, t.b)).map((t) => ({ x: (t.a.x + t.b.x) / 2, y: (t.a.y + t.b.y) / 2 }));
    const pieces = blobs.filter(seen).map((b) => ({ x: (b.box[0] + b.box[2]) / 2, y: (b.box[1] + b.box[3]) / 2 }));
    const hash = [...across, ...pieces].filter(middle);
    return across.length > 1 && hash.length > 2 && over(hash, 0.3);
  };
  // (one in pieces end to end, a colour each - a bond's two halves in its atoms' colours - is one: the piece at a label has little of the bond on it)
  const whole = (s: Stroke): Stroke[] => {
    const line = [s];
    for (let k = 0; k < line.length && line.length <= PIECES; k++) line.push(...wide.filter((t) => !line.includes(t) && sameWidth(s, t) && level(s, t) && meet(line[k], t, PIECES_APART * s.w)));
    return line;
  };
  const marked = (s: Stroke) => {
    if (marks(s)) return true;
    const line = whole(s);
    if (line.length < 2 || line.length > PIECES) return false;
    const at = line.flatMap((t) => [t.a, t.b]);
    const [a, b] = at.flatMap((p) => at.map((q) => [p, q])).reduce((m, x) => (dist(x[0], x[1]) > dist(m[0], m[1]) ? x : m));
    return marks({ ...s, a, b }, line.map((t) => t.ink ?? ""));
  };
  const found = new Set(wide.filter(marked));
  const next = (s: Stroke, t: Stroke) => (t.ink ?? "") === (s.ink ?? "") && sameWidth(s, t) && meet(s, t, s.w / 2);
  // (one that goes may be the next one's reason to go)
  for (let more = found.size > 0; more; ) {
    more = false;
    for (const s of found) if (strokes.some((t) => !found.has(t) && next(s, t))) more = found.delete(s);
  }
  return strokes.filter((s) => !found.has(s));
}

/** Whether a point lies in a polygon: a line from it to the right crosses the edge an odd number of times. */
const inside = (p: Point, corners: readonly Point[]) =>
  corners.reduce((odd, a, i) => {
    const b = corners[(i + 1) % corners.length];
    return a.y > p.y !== b.y > p.y && p.x < a.x + ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) ? !odd : odd;
  }, false);

/** How many lines, wedges and pieces lie on a coloured ground at the least: fewer may lie on a bold bond by chance. */
const ON_GROUND = 3;

/**
 * Lines without the grounds: a filled area - `areas`, the corners of each - is read as one wide line where it is long and straight, and one with a
 * structure on it is no bond: of another colour, `ON_GROUND` pieces of the drawing or more wholly on it, and none that crosses its edge.
 */
function withoutGrounds({ strokes, wedges, blobs }: Shapes, areas: ReadonlyMap<object, readonly Point[]>): Stroke[] {
  const thin = strokes.reduce((m, s) => Math.min(m, s.w), Infinity);
  const pieces = [...strokes.map((s) => ({ of: s, ink: s.ink, pts: [s.a, s.b] })), ...wedges.map((w) => ({ of: w, ink: w.ink, pts: [w.tip, w.base] })), ...blobs.map((b) => ({ of: b, ink: b.ink, pts: b.pts }))];
  return strokes.filter((s) => {
    const area = areas.get(s);
    if (!area || s.w < HIGHLIGHT * thin) return true;
    const own = pieces.filter((t) => t.of !== s && (t.ink ?? "") !== (s.ink ?? ""));
    const on = own.map((t) => t.pts.filter((p) => inside(p, area)).length / t.pts.length);
    return on.some((share) => share > 0 && share < 1) || on.filter((share) => share === 1).length < ON_GROUND;
  });
}

/** Whether line `s` lies on a longer line `t`, along it and within it, as one drawn again over it. */
/** The most corners an open line drawn as one part has and may still be a structure's bonds: past it, a trace. */
const TRACE = 100;
/**
 * A path of more lines than `TRACE_LINES`, the most of them shorter than
 * `TRACE_STEP` points, is a trace - or of more than `TRACE_SOME`, the most
 * of them shorter than `TRACE_FINE` points: finer than a hash's lines.
 */
const TRACE_LINES = 1000;
const TRACE_STEP = 1.5;
const TRACE_SOME = 150;
const TRACE_FINE = 0.6;
/** ... or more than `TRACE_SOME` lines, this share of them running one way (within ten degrees). */
const TRACE_ONE_WAY = 0.8;

/** Whether a stroked path's parts are a plot's trace: a great many lines, short ones - however they are split into parts (a step each, or the whole trace one). */
function traceOf(parts: readonly { pts: Point[] }[]): boolean {
  let n = 0;
  for (const p of parts) n += Math.max(p.pts.length - 1, 0);
  if (n <= TRACE_SOME) return false;
  const ls: number[] = [];
  for (const p of parts) for (let i = 1; i < p.pts.length; i++) ls.push(dist(p.pts[i - 1], p.pts[i]));
  ls.sort((a, b) => a - b);
  const usual = ls[Math.floor(ls.length / 2)];
  if (usual < (n > TRACE_LINES ? TRACE_STEP : TRACE_FINE)) return true;
  // (or drawn as sticks side by side - a spectrum's lines up from its baseline - the most of them one way: no structure's bonds run so)
  const ways = new Array<number>(36).fill(0);
  for (const p of parts)
    for (let i = 1; i < p.pts.length; i++) {
      const a = Math.atan2(p.pts[i].y - p.pts[i - 1].y, p.pts[i].x - p.pts[i - 1].x);
      ways[Math.floor((((a % Math.PI) + Math.PI) % Math.PI) / (Math.PI / 36)) % 36]++;
    }
  const most = ways.reduce((m, k, i) => Math.max(m, k + ways[(i + 1) % 36]), 0);
  return most >= TRACE_ONE_WAY * n;
}

/**
 * Lines, those drawn over a longer one left out (`drawnOver`): each looked
 * for among the lines whose boxes take in its middle, on a grid - so that a
 * figure of many thousands of lines is read in time.
 */
function withoutDrawnOver(strokes: readonly Stroke[]): Stroke[] {
  if (strokes.length < 64) return strokes.filter((s) => !strokes.some((t) => t !== s && drawnOver(s, t)));
  const lengths = strokes.map((s) => dist(s.a, s.b)).sort((a, b) => a - b);
  // (cells twice the usual line long - but no more than 256 of them across all the lines - so that none is laid in a great many)
  const xs = strokes.flatMap((s) => [s.a.x, s.b.x]);
  const ys = strokes.flatMap((s) => [s.a.y, s.b.y]);
  const extent = Math.max(xs.reduce((m, v) => Math.max(m, v), -Infinity) - xs.reduce((m, v) => Math.min(m, v), Infinity), ys.reduce((m, v) => Math.max(m, v), -Infinity) - ys.reduce((m, v) => Math.min(m, v), Infinity));
  const cell = Math.max(lengths[Math.floor(lengths.length / 2)] * 2, extent / 256, 1e-3);
  const grid = new Map<string, Stroke[]>();
  for (const t of strokes) {
    const w = t.w;
    const [x0, x1] = [Math.min(t.a.x, t.b.x) - w, Math.max(t.a.x, t.b.x) + w].map((v) => Math.floor(v / cell));
    const [y0, y1] = [Math.min(t.a.y, t.b.y) - w, Math.max(t.a.y, t.b.y) + w].map((v) => Math.floor(v / cell));
    // (a line across a great many cells - a rule across the page - kept once in a list of its own)
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 64) {
      (grid.get("long") ?? grid.set("long", []).get("long")!).push(t);
      continue;
    }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) (grid.get(`${x},${y}`) ?? grid.set(`${x},${y}`, []).get(`${x},${y}`)!).push(t);
  }
  // (each cell's lines longest first: one is drawn over a line half as long again or more, so the look ends at those shorter)
  const len = new Map(strokes.map((t) => [t, dist(t.a, t.b)]));
  for (const list of grid.values()) list.sort((p, q) => len.get(q)! - len.get(p)!);
  const over = (s: Stroke, list: readonly Stroke[]) => {
    const least = 1.5 * len.get(s)!;
    for (const t of list) {
      if (len.get(t)! <= least) return false;
      if (t !== s && drawnOver(s, t)) return true;
    }
    return false;
  };
  const long = grid.get("long") ?? [];
  return strokes.filter((s) => {
    const key = `${Math.floor((s.a.x + s.b.x) / 2 / cell)},${Math.floor((s.a.y + s.b.y) / 2 / cell)}`;
    return !over(s, grid.get(key) ?? []) && !over(s, long);
  });
}

/** How many times as wide as a line the one it is drawn again over may be: a bar far wider than the bonds under it hides them, it is not them. */
const AGAIN_TIMES = 2;
function drawnOver(s: Stroke, t: Stroke): boolean {
  const lt = dist(t.a, t.b);
  if (lt <= 1.5 * dist(s.a, s.b) || t.w > AGAIN_TIMES * s.w) return false;
  const u = { x: (t.b.x - t.a.x) / lt, y: (t.b.y - t.a.y) / lt };
  const ls = dist(s.a, s.b) || 1;
  const w = Math.max(s.w, t.w);
  // (its way, where it is long enough to have one: a piece a few widths long, its ends written to a hundredth, may seem turned)
  if (ls > 4 * w && Math.abs(u.x * (s.b.y - s.a.y) / ls - u.y * (s.b.x - s.a.x) / ls) > Math.sin((3 * Math.PI) / 180)) return false;
  const on = (p: Point) => {
    const along = (p.x - t.a.x) * u.x + (p.y - t.a.y) * u.y;
    return along >= -w && along <= lt + w && Math.abs((p.y - t.a.y) * u.x - (p.x - t.a.x) * u.y) <= w;
  };
  return on(s.a) && on(s.b);
}
