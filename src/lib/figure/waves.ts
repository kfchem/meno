/**
 * A curve drawn piece by piece: a wavy bond, a plot's line written as many lines, one after another, each shorter than it is wide.
 */
import type { Curve, Point, Shapes, Stroke } from "./drawn";

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

/** How many pieces make a curve, how long one is at most, in its own width - no bond is as short as it is wide -, and how little each turns from the last, in radians: their median. */
const PIECES = 12;
const SPECK = 1;
const BEND = 0.5;
/** How near a piece begins to where the last ended, in its width. */
const ON = 0.05;

/** How far a line turns from the one before it, in radians. */
const turnOf = (s: Stroke, t: Stroke) => {
  const [ax, ay, bx, by] = [s.b.x - s.a.x, s.b.y - s.a.y, t.b.x - t.a.x, t.b.y - t.a.y];
  return Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
};

/**
 * The shapes with each run of lines drawn one after another - each from the point the last ended at, none longer than it is wide, each
 * turning a little from the last - one curve. Found by the order they are drawn in: its first piece may lie on a ring's corner, and its
 * corners are nearer each other than two lines' ends are told apart by. To be asked before any line is left out as another shape's own
 * or drawn twice, for pieces so short lie on one another and on the fills that round their joints. A closed one is a circle's (./rounds).
 */
export function withWaves(shapes: Shapes): Shapes {
  const gone = new Set<Stroke>();
  const curves: Curve[] = [];
  let run: Stroke[] = [];
  const done = () => {
    const turns = run.slice(1).map((s, i) => turnOf(run[i], s)).sort((a, b) => a - b);
    if (run.length >= PIECES && turns[turns.length >> 1] <= BEND && dist(run[0].a, run[run.length - 1].b) > run[0].w) {
      run.forEach((s) => gone.add(s));
      curves.push({ pts: [run[0].a, ...run.map((s) => s.b)], closed: false, w: run[0].w, ...(run[0].ink ? { ink: run[0].ink } : {}) });
    }
    run = [];
  };
  for (const s of shapes.strokes) {
    const last = run[run.length - 1];
    const l = dist(s.a, s.b);
    const short = !s.outline && !s.dash && s.chain == null && l > 0 && l <= SPECK * s.w;
    if (last && !(short && s.w === last.w && s.ink === last.ink && dist(s.a, last.b) <= ON * s.w)) done();
    if (short) run.push(s);
  }
  done();
  return curves.length ? { ...shapes, strokes: shapes.strokes.filter((s) => !gone.has(s)), curves: [...shapes.curves, ...curves] } : shapes;
}
