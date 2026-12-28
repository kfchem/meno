/**
 * The lines of a chart drawn in a figure (docs/PDF.md, *A chart in a figure*): its two axes, their ticks, and the lines drawn between them, which
 * are no bonds. Told by what a chart is drawn with, never by how long its lines are: two lines, one level and one upright, meeting at an end,
 * and ticks along them or numbers written outside them - or, with neither, both longer than any line between them, their other ends free.
 */
import type { Box, Curve, FigureLetter, Point, Shapes, Stroke } from "./drawn";

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const len = (s: Stroke) => dist(s.a, s.b);
const mid = (s: Stroke): Point => ({ x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 });

/** How far off level or upright an axis may lie, in its length. */
const SQUARE = 0.02;
/** How near one axis's end meets the other, in the shorter one's length. */
const CORNER = 0.03;
/** How many ticks along an axis, or numbers beside it, say that it is one. */
const MARKED = 3;
/** How long a tick is at most, in its axis's length. */
const TICK = 0.12;
/** How far from an axis its numbers stand at most, in its length. */
const BESIDE = 0.25;
/** How many times as long as the longest line between them two axes with neither ticks nor numbers are. */
const LONG = 1.05;
/** How many of a figure's longest level lines, and upright ones, are tried as axes. */
const TRIED = 40;
/** How many times as long as its shortest line a ring's longest may be, for the ring to be one of atoms. */
const EVEN = 1.35;

type Axes = { box: Box; level: Stroke; upright: Stroke; ticks: Stroke[]; sure: boolean };

/** The pairs of axes drawn, the largest first, none within another's box twice. */
export function chartAxes(shapes: Shapes, letters: readonly FigureLetter[]): Axes[] {
  const lines = shapes.strokes.filter((s) => !s.outline && s.chain == null);
  const longest = (ss: Stroke[]) => ss.sort((s, t) => len(t) - len(s)).slice(0, TRIED);
  const levels = longest(lines.filter((s) => len(s) > 0 && Math.abs(s.a.y - s.b.y) <= SQUARE * len(s)));
  const uprights = longest(lines.filter((s) => len(s) > 0 && Math.abs(s.a.x - s.b.x) <= SQUARE * len(s)));
  const numbers = numbersOf(letters);
  const found: Axes[] = [];
  for (const h of levels) {
    for (const v of uprights) {
      const near = CORNER * Math.min(len(h), len(v));
      const corner = [h.a, h.b].flatMap((p) => [v.a, v.b].map((q) => ({ p, q }))).find(({ p, q }) => dist(p, q) <= near);
      if (!corner || Math.min(len(h), len(v)) < 0.2 * Math.max(len(h), len(v))) continue;
      const box: Box = [Math.min(h.a.x, h.b.x, v.a.x), Math.min(v.a.y, v.b.y, h.a.y), Math.max(h.a.x, h.b.x, v.a.x), Math.max(v.a.y, v.b.y, h.a.y)];
      const ticksOf = (axis: Stroke, across: "x" | "y") =>
        lines.filter((s) => {
          const other = across === "x" ? "y" : "x";
          if (s === axis || len(s) > TICK * len(axis) || Math.abs(s.a[across] - s.b[across]) > 0.1 * len(s)) return false;
          const at = mid(axis)[other];
          const [lo, hi] = [Math.min(axis.a[across], axis.b[across]), Math.max(axis.a[across], axis.b[across])];
          return Math.min(s.a[other], s.b[other]) <= at + axis.w && Math.max(s.a[other], s.b[other]) >= at - axis.w && s.a[across] >= lo - near && s.a[across] <= hi + near;
        });
      const [th, tv] = [ticksOf(h, "x"), ticksOf(v, "y")];
      const below = corner.p.y >= mid(v).y;
      const left = corner.q.x <= mid(h).x;
      const under = numbers.filter((n) => n.x >= box[0] - near && n.x <= box[2] + near && (below ? n.y > box[3] && n.y < box[3] + BESIDE * len(h) : n.y < box[1] && n.y > box[1] - BESIDE * len(h)));
      const aside = numbers.filter((n) => n.y >= box[1] - near && n.y <= box[3] + near && (left ? n.x < box[0] && n.x > box[0] - BESIDE * len(v) : n.x > box[2] && n.x < box[2] + BESIDE * len(v)));
      const sure = [th, tv, under, aside].some((m) => m.length >= MARKED);
      if (!sure) {
        const others = lines.filter((s) => s !== h && s !== v);
        const within = others.filter((s) => inside(mid(s), box)).map(len);
        if (within.length < 2 || Math.min(len(h), len(v)) < LONG * Math.max(...within)) continue;
        // (a line meeting one's other end - a frame's or a table's next side, a ring's next bond: no axes for that alone)
        const far = [dist(h.a, corner.p) > dist(h.b, corner.p) ? h.a : h.b, dist(v.a, corner.q) > dist(v.b, corner.q) ? v.a : v.b];
        if (others.some((s) => far.some((p) => dist(p, s.a) <= near || dist(p, s.b) <= near)) || shapes.wedges.some((w) => far.some((p) => dist(p, w.tip) <= near || dist(p, w.base) <= near))) continue;
        if (letters.some((l) => /^\p{Lu}/u.test(l.c) && far.some((p) => toBox(p, l.box) < 0.8 * l.size))) continue;
      }
      found.push({ box, level: h, upright: v, ticks: [...th, ...tv], sure });
    }
  }
  return found.sort((p, q) => Number(q.sure) - Number(p.sure) || size(q.box) - size(p.box)).filter((a, i, all) => !all.slice(0, i).some((b) => b.level === a.level || b.upright === a.upright));
}

const size = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
const inside = (p: Point, b: Box, pad = 0) => p.x >= b[0] - pad && p.x <= b[2] + pad && p.y >= b[1] - pad && p.y <= b[3] + pad;

/** The middles of the numbers written: digits set side by side, no letter of a word by them. */
function numbersOf(letters: readonly FigureLetter[]): Point[] {
  const out: Point[] = [];
  let run: FigureLetter[] = [];
  let word = false;
  const close = () => {
    if (run.length && !word) out.push({ x: (run[0].box[0] + run[run.length - 1].box[2]) / 2, y: (run[0].box[1] + run[0].box[3]) / 2 });
    run = [];
    word = false;
  };
  for (const l of letters) {
    const last = run[run.length - 1];
    if (last && (Math.abs(l.box[3] - last.box[3]) > 0.5 * l.size || l.box[0] - last.box[2] > 0.4 * l.size || l.box[0] < last.box[0])) close();
    if (!l.c.trim()) {
      close();
      continue;
    }
    run.push(l);
    if (!/^[\d.,+\u2212-]+$/.test(l.c)) word = true;
  }
  close();
  return out;
}

/**
 * The shapes without the lines of the charts in them, and how many charts those are. Between two axes a run of lines joined end to end is the
 * chart's, unless it is drawn as a structure is: with a line alongside one of its own (a double bond), a wedge or an atom's letters at an end,
 * in a ring of sides alike, or as a chain bent evenly - these stay, and are read.
 */
export function withoutCharts(shapes: Shapes, letters: readonly FigureLetter[]): { shapes: Shapes; charts: number } {
  const axes = chartAxes(shapes, letters);
  const gone = new Set<object>();
  let charts = 0;
  for (const chart of axes) {
    const own = new Set<Stroke>([chart.level, chart.upright, ...chart.ticks]);
    const width = chart.box[2] - chart.box[0];
    const pad = 0.01 * width;
    const lines = shapes.strokes.filter((s) => !own.has(s) && !gone.has(s) && !s.outline && s.chain == null && inside(s.a, chart.box, pad) && inside(s.b, chart.box, pad));
    const runs = joinedRuns(lines);
    const single = runs.filter((r) => r.length === 1).map((r) => r[0]);
    const capitals = letters.filter((l) => /^\p{Lu}/u.test(l.c) && inside({ x: (l.box[0] + l.box[2]) / 2, y: (l.box[1] + l.box[3]) / 2 }, chart.box));
    const tips = shapes.wedges.flatMap((w) => [w.tip, w.base]);
    const structure = (run: Stroke[]) => {
      if (run.length === 1) return false;
      const lengths = run.map(len);
      const [least, most] = [Math.min(...lengths), Math.max(...lengths)];
      const usual = [...lengths].sort((a, b) => a - b)[lengths.length >> 1];
      const ends = run.flatMap((s) => [s.a, s.b]);
      const corners = cornersOf(run);
      if (capitals.some((l) => corners.some((c) => c.lines === 1 && toBox(c.p, l.box) < 0.4 * usual))) return true;
      if (tips.some((t) => ends.some((p) => dist(p, t) < 0.15 * usual))) return true;
      if (single.some((s) => run.some((t) => alongside(s, t)))) return true;
      const onAxis = ends.some((p) => Math.abs(p.y - mid(chart.level).y) < pad || Math.abs(p.x - mid(chart.upright).x) < pad);
      if (onAxis) return false;
      if (run.length >= corners.length) return most < EVEN * least;
      // (a structure set in a chart takes a part of it; a plot goes from side to side)
      const xs = corners.map((c) => c.p.x);
      return Math.max(...xs) - Math.min(...xs) < width / 2 && most < 1.08 * least && corners.every((c) => c.turn == null || (c.turn > 1.95 && c.turn < 2.25));
    };
    const kept = runs.filter(structure);
    // (rings alike, three or more: the marks a chart's points are drawn as)
    const alike = kept.filter((r) => r.length <= 6 && kept.filter((q) => q.length === r.length && Math.abs(len(q[0]) - len(r[0])) < 0.05 * len(r[0]) && len(r[0]) < 0.08 * width).length >= MARKED && cornersOf(r).length === r.length);
    const stays = new Set(kept.filter((r) => !alike.includes(r)).flat());
    // (a line by itself stays where it lies alongside one that stays, or where the axes are told by their length alone)
    const out = runs.filter((r) => !stays.has(r[0]) && (r.length > 1 || (chart.sure && ![...stays].some((t) => alongside(r[0], t)))));
    if (!out.length) continue;
    charts++;
    for (const s of [...out.flat(), ...own]) gone.add(s);
    if (chart.sure)
      for (const c of shapes.curves) if (!c.closed && c.pts.every((p) => inside(p, chart.box, pad)) && dist(c.pts[0], c.pts[c.pts.length - 1]) > 0.2 * width) gone.add(c);
  }
  return charts ? { shapes: { ...shapes, strokes: shapes.strokes.filter((s) => !gone.has(s)), curves: shapes.curves.filter((c) => !gone.has(c)) }, charts } : { shapes, charts };
}

/** How many short lines end to end, and how little each turns from the last - its median, in radians -, make a curve drawn in pieces. */
const PIECES = 12;
const BEND = 0.5;

/** The shapes with each curve drawn as a run of many short lines, each turning a little from the last - a plot's, a wave's - made one curve: its pieces are no bonds. */
export function withCurves(shapes: Shapes): Shapes {
  const lines = shapes.strokes.filter((s) => !s.outline && s.chain == null);
  if (lines.length < PIECES) return shapes;
  const heads = [...shapes.wedges.flatMap((w) => [w.tip, w.base]), ...shapes.blobs.map((b): Point => ({ x: (b.box[0] + b.box[2]) / 2, y: (b.box[1] + b.box[3]) / 2 }))];
  const gone = new Set<Stroke>();
  const made: Curve[] = [];
  for (const run of joinedRuns(lines)) {
    if (run.length < PIECES) continue;
    const corners = cornersOf(run);
    const free = corners.filter((c) => c.lines === 1);
    if (corners.length !== run.length + 1 || free.length !== 2 || corners.some((c) => c.lines > 2)) continue;
    const turns = corners.flatMap((c) => (c.turn == null ? [] : [Math.PI - c.turn])).sort((a, b) => a - b);
    if (turns[turns.length >> 1] > BEND) continue;
    if (free.some((c) => heads.some((h) => dist(h, c.p) < 6 * run[0].w))) continue;
    const left = new Set(run);
    const pts: Point[] = [free[0].p];
    while (left.size) {
      const at = pts[pts.length - 1];
      const next = [...left].find((s) => Math.min(dist(s.a, at), dist(s.b, at)) <= ONE_POINT * s.w);
      if (!next) break;
      left.delete(next);
      pts.push(dist(next.a, at) < dist(next.b, at) ? next.b : next.a);
    }
    if (left.size) continue;
    for (const s of run) gone.add(s);
    made.push({ pts, closed: false, w: run[0].w, ...(run[0].ink ? { ink: run[0].ink } : {}) });
  }
  return made.length ? { ...shapes, strokes: shapes.strokes.filter((s) => !gone.has(s)), curves: [...shapes.curves, ...made] } : shapes;
}

const toBox = (p: Point, b: Box) => Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[2]), Math.max(b[1] - p.y, 0, p.y - b[3]));

/** Whether a line lies beside another within its stretch, as a double bond's second line does. */
function alongside(s: Stroke, t: Stroke): boolean {
  const [ls, lt] = [len(s), len(t)];
  if (!ls || !lt || ls > 1.05 * lt || ls < 0.4 * lt) return false;
  const u = { x: (t.b.x - t.a.x) / lt, y: (t.b.y - t.a.y) / lt };
  if (Math.abs(u.x * (s.b.y - s.a.y) - u.y * (s.b.x - s.a.x)) > 0.14 * ls) return false;
  const m = mid(s);
  const on = (m.x - t.a.x) * u.x + (m.y - t.a.y) * u.y;
  const off = Math.abs((m.x - t.a.x) * u.y - (m.y - t.a.y) * u.x);
  return off > 0.05 * lt && off < 0.35 * lt && on > 0.3 * lt && on < 0.7 * lt;
}

/** How near two lines' ends meet, in their width: the ends of a path's lines are one point. */
const ONE_POINT = 0.75;

/** The lines in runs joined end to end. */
export function joinedRuns(lines: readonly Stroke[]): Stroke[][] {
  const group = lines.map((_, i) => i);
  const root = (i: number): number => {
    let r = i;
    while (group[r] !== r) r = group[r];
    while (group[i] !== r) [group[i], i] = [r, group[i]];
    return r;
  };
  const cell = Math.max(1e-3, ...lines.map((s) => ONE_POINT * s.w));
  const grid = new Map<string, { p: Point; i: number }[]>();
  lines.forEach((s, i) => {
    for (const p of [s.a, s.b]) {
      const [x, y] = [Math.floor(p.x / cell), Math.floor(p.y / cell)];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const q of grid.get(`${x + dx},${y + dy}`) ?? []) if (dist(p, q.p) <= ONE_POINT * Math.max(s.w, lines[q.i].w)) group[root(i)] = root(q.i);
      (grid.get(`${x},${y}`) ?? grid.set(`${x},${y}`, []).get(`${x},${y}`)!).push({ p, i });
    }
  });
  const runs = new Map<number, Stroke[]>();
  lines.forEach((s, i) => (runs.get(root(i)) ?? runs.set(root(i), []).get(root(i))!).push(s));
  return [...runs.values()];
}

/** The points a run's lines meet or end at, how many of them, and the angle between the two where they are two. */
export function cornersOf(run: readonly Stroke[]): { p: Point; lines: number; turn?: number }[] {
  const points: { p: Point; to: Point[] }[] = [];
  // (no nearer than a line's two ends are)
  const one = Math.min(ONE_POINT * Math.min(...run.map((s) => s.w)), 0.2 * Math.min(...run.map(len)));
  for (const s of run)
    for (const [p, q] of [[s.a, s.b], [s.b, s.a]]) {
      const at = points.reduce<(typeof points)[number] | null>((m, c) => (dist(c.p, p) <= Math.max(one, 1e-6) && (!m || dist(c.p, p) < dist(m.p, p)) ? c : m), null);
      if (at) at.to.push(q);
      else points.push({ p, to: [q] });
    }
  return points.map(({ p, to }) => {
    if (to.length !== 2) return { p, lines: to.length };
    const [u, v] = to.map((q) => ({ x: (q.x - p.x) / dist(p, q), y: (q.y - p.y) / dist(p, q) }));
    return { p, lines: 2, turn: Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y))) };
  });
}
