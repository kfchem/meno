/**
 * The light along a line - an arrow's, a shape's, a repeat unit's
 * brackets', an orbital's edge: half its width off the line on every side,
 * so that its ends are half circles and its corners round outside, as every
 * light's are (./selectionShade `lightCorner`: a light along a line is as
 * low as the line is thin). One shape, its triangles edge to edge and none
 * over another: a light let through is as strong at a corner and an end as
 * between them. Where a line crosses itself, or runs back within its own
 * light, its two stretches' lights lie one over the other.
 *
 * Only a light: the line itself has its own flat ends and mitred corners
 * (lib/chem/shapes `strokeTriangles`), on the page and in what leaves it.
 */
type Pt = { x: number; y: number };

/** How finely a round is drawn: a quarter circle in this many pieces, as a light's corner is (./roundLight). */
const PIECES = 12;
/** A turn as good as none; and the most one may be for the light's edges to meet inside it. */
const STRAIGHT = 1e-6;
const MOST_TURN = Math.PI - 0.002;

const off = (p: Pt, a: number, h: number): Pt => ({ x: p.x + h * Math.cos(a), y: p.y + h * Math.sin(a) });
/** How far `q` is beyond `p`, the way `a` goes. */
const beyond = (p: Pt, a: number, q: Pt): number => (q.x - p.x) * Math.cos(a) + (q.y - p.y) * Math.sin(a);
const apart = (p: Pt, q: Pt): number => Math.hypot(p.x - q.x, p.y - q.y);
/** Points round `p`, `h` off it, from angle `a` on by `by`. */
function roundOff(p: Pt, a: number, by: number, h: number): Pt[] {
  const n = Math.max(1, Math.ceil((Math.abs(by) / (Math.PI / 2)) * PIECES - 1e-6));
  return Array.from({ length: n + 1 }, (_, i) => off(p, a + (by * i) / n, h));
}

/**
 * Where a line turns: the light round its outer side, in order along the
 * line, and the one point its two edges meet in on the inner side - none
 * where they meet nowhere on the line. From its point `from` to its point
 * `to`, the same but where points lie too near for a light's edge between them.
 */
type Bend = { from: number; to: number; /** How far it turns, to the left positive. */ turn: number; outer: Pt[]; inner: Pt | null };

/** The light along `points` - closed, or not - `width` wide, as triangles: x and y of each point, and three indices for each triangle. */
export function lineLight(points: readonly Pt[], closed: boolean, width: number): { positions: number[]; indices: number[] } {
  const h = width / 2;
  const positions: number[] = [];
  const indices: number[] = [];
  const made = { positions, indices };
  const fan = (middle: Pt, edge: readonly Pt[]) => {
    const base = positions.length / 2;
    for (const p of [middle, ...edge]) positions.push(p.x, p.y);
    for (let i = 1; i < edge.length; i++) indices.push(base, base + i, base + i + 1);
  };

  let line = points.filter((p, i) => i === 0 || apart(p, points[i - 1]) > 1e-9);
  if (closed && line.length > 1 && apart(line[0], line[line.length - 1]) <= 1e-9) line = line.slice(0, -1);
  if (!line.length || h <= 0) return made;
  if (line.length === 1) {
    fan(line[0], roundOff(line[0], 0, 2 * Math.PI, h));
    return made;
  }
  const loop = closed && line.length > 2;
  const at = (i: number): Pt => line[(i + line.length) % line.length];
  /** The way the line goes from its point `i` to the next. */
  const way = (i: number): number => Math.atan2(at(i + 1).y - at(i).y, at(i + 1).x - at(i).x);
  const turnAt = (i: number): number => {
    const a = way(i) - way(i - 1);
    return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  };
  line = line.filter((_, i) => (!loop && (i === 0 || i === line.length - 1)) || Math.abs(turnAt(i)) > STRAIGHT);

  /** Where the light's two edges meet, inside a turn of `turn` between the line's points `from` and `to`. */
  const meet = (from: number, to: number, turn: number): Pt | null => {
    if (Math.abs(turn) > MOST_TURN) return null;
    const [a, b, side] = [way(from - 1), way(to), (Math.sign(turn) * Math.PI) / 2];
    const [u, v] = [off(at(from), a + side, h), off(at(to), b + side, h)];
    return off(u, a, ((v.x - u.x) * Math.sin(b) - (v.y - u.y) * Math.cos(b)) / Math.sin(b - a));
  };
  const bendAt = (i: number): Bend => {
    const turn = turnAt(i);
    return { from: i, to: i, turn, outer: roundOff(at(i), way(i - 1) - (Math.sign(turn) * Math.PI) / 2, turn, h), inner: meet(i, i, turn) };
  };
  let bends = line.map((_, i) => i).filter((i) => loop || (i > 0 && i < line.length - 1)).map(bendAt);

  // turns the same way, with no edge of the light left between them on the inner side: as one
  const open = new Set<Bend>();
  for (let k = 0; k < (loop ? bends.length : bends.length - 1); ) {
    const next = (k + 1) % bends.length;
    const [a, b] = [bends[k], bends[next]];
    if (a === b || !a.inner || !b.inner || a.turn * b.turn < 0 || open.has(a) || beyond(a.inner, way(a.to), b.inner) > 0) {
      k++;
      continue;
    }
    const turn = a.turn + b.turn;
    const inner = meet(a.from, b.to, turn);
    if (!inner) {
      if (loop) {
        // (nothing is left open inside: lit over its whole area)
        const edge = bends.flatMap((x) => x.outer);
        fan({ x: line.reduce((s, p) => s + p.x, 0) / line.length, y: line.reduce((s, p) => s + p.y, 0) / line.length }, [...edge, edge[0]]);
        return made;
      }
      open.add(a).add(b);
      k++;
      continue;
    }
    const one: Bend = { from: a.from, to: b.to, turn, outer: [...a.outer, ...b.outer], inner };
    bends = next === 0 ? [...bends.slice(1, -1), one] : [...bends.slice(0, k), one, ...bends.slice(k + 2)];
    k = 0;
  }
  // one whose edges meet beyond the line's next point, or its last: its two stretches each as wide as the light to their ends
  const whole = (b: Bend): boolean =>
    !!b.inner && !open.has(b) && -beyond(at(b.from), way(b.from - 1), b.inner) <= apart(at(b.from - 1), at(b.from)) && beyond(at(b.to), way(b.to), b.inner) <= apart(at(b.to), at(b.to + 1));
  bends = bends.flatMap((b) => (whole(b) ? [b] : Array.from({ length: ((b.to - b.from + line.length) % line.length) + 1 }, (_, i) => ({ ...bendAt((b.from + i) % line.length), inner: null }))));

  // each turn and end, and between one and the next the light straight on
  type Across = readonly [left: Pt, right: Pt];
  const across = (i: number, a: number): Across => [off(at(i), a + Math.PI / 2, h), off(at(i), a - Math.PI / 2, h)];
  const straight = ([a, b]: Across, [c, d]: Across) => {
    const base = positions.length / 2;
    for (const p of [a, b, c, d]) positions.push(p.x, p.y);
    indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  };
  const sides = bends.map((b): { into: Across; on: Across } => {
    fan(b.inner ?? at(b.from), b.outer);
    if (!b.inner) return { into: across(b.from, way(b.from - 1)), on: across(b.to, way(b.to)) };
    const [first, last] = [b.outer[0], b.outer[b.outer.length - 1]];
    return b.turn > 0 ? { into: [b.inner, first], on: [b.inner, last] } : { into: [first, b.inner], on: [last, b.inner] };
  });
  if (loop) sides.forEach((s, i) => straight(s.on, sides[(i + 1) % sides.length].into));
  else {
    const last = line.length - 1;
    const [a, b] = [way(0), way(last - 1)];
    fan(line[0], roundOff(line[0], a + Math.PI / 2, Math.PI, h));
    fan(line[last], roundOff(line[last], b - Math.PI / 2, Math.PI, h));
    [...sides.map((s) => s.into), across(last, b)].forEach((into, i) => straight(i ? sides[i - 1].on : across(0, a), into));
  }
  return made;
}
