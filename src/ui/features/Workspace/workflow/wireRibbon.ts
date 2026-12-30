/**
 * A wire's ribbon, but where it passes behind a name (docs/WORKFLOWS.md, *A wire goes round*): what lies in the piece of the page a
 * name has (inputNames `inputBacks`) is left out of the wire itself. Nothing is painted over it there, so a drawing, a set or words
 * under the name are seen whole.
 */
import { lineCrosses, PX, stretchWithin } from "./look";

type Pt = { x: number; y: number };
type Room = { x0: number; x1: number; y0: number; y1: number };

/** A ribbon's points, each of the wire's twice, one to either side of it by its unit normal; how far along the wire each is; and its triangles. */
export type Ribbon = { positions: number[]; normals: number[]; along: number[]; index: number[] };

/** The letters themselves in the room a name has: short of the page kept clear beside them, over them and under them (exitNames `NAME_CLEAR`). */
const lettersOf = (f: Room): Room => ({ x0: f.x0 + 2 * PX, x1: f.x1 - 2 * PX, y0: f.y0 + 2 * PX, y1: f.y1 - 2 * PX });

/** The rooms of `rooms` that the wire through `pts` passes behind: those whose letters it runs through. One that only grazes the room about them is drawn whole. */
export function behindNames(pts: readonly Pt[], rooms: readonly Room[]): Room[] {
  if (!rooms.length || !pts.length) return [];
  const [x0, x1, y0, y1] = pts.reduce((b, p) => [Math.min(b[0], p.x), Math.max(b[1], p.x), Math.min(b[2], p.y), Math.max(b[3], p.y)], [Infinity, -Infinity, Infinity, -Infinity]);
  // (most names are nowhere near it)
  return rooms.filter((f) => f.x1 > x0 && f.x0 < x1 && f.y1 > y0 && f.y0 < y1 && lineCrosses(pts, lettersOf(f)));
}

/** The stretches of the line from `a` to `b` (0 to 1) that lie in none of `rooms`. */
function clearOf(a: Pt, b: Pt, rooms: readonly Room[]): [number, number][] {
  let clear: [number, number][] = [[0, 1]];
  for (const f of rooms) {
    const hid = stretchWithin(a, b, f);
    if (!hid) continue;
    clear = clear.flatMap(([from, to]): [number, number][] => [[from, Math.min(to, hid[0])], [Math.max(from, hid[1]), to]]).filter(([from, to]) => to - from > 1e-9);
  }
  return clear;
}

/** The ribbon of a wire through `pts`, `behind` left out of it: cut there across its line, as wide and as far along as it is uncut. */
export function wireRibbon(pts: readonly Pt[], behind: readonly Room[] = []): Ribbon {
  const r: Ribbon = { positions: [], normals: [], along: [], index: [] };
  const put = (x: number, y: number, nx: number, ny: number, run: number) => {
    r.positions.push(x, y, 0, x, y, 0);
    r.normals.push(nx, ny, -nx, -ny);
    return r.along.push(run, run) / 2 - 1;
  };
  let run = 0;
  pts.forEach((pt, i) => {
    if (i > 0) run += Math.hypot(pt.x - pts[i - 1].x, pt.y - pts[i - 1].y);
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    put(pt.x, pt.y, -(b.y - a.y) / len, (b.x - a.x) / len, run);
  });
  // (the pair of points `t` of the way from the wire's point `i` to the next)
  const pairAt = (i: number, t: number) => {
    if (t <= 0) return i;
    if (t >= 1) return i + 1;
    const between = (of: number[], each: number, k: number) => of[each * i + k] + (of[each * (i + 1) + k] - of[each * i + k]) * t;
    return put(between(r.positions, 6, 0), between(r.positions, 6, 1), between(r.normals, 4, 0), between(r.normals, 4, 1), between(r.along, 2, 0));
  };
  for (let i = 0; i + 1 < pts.length; i++)
    for (const [from, to] of clearOf(pts[i], pts[i + 1], behind)) {
      const [a, b] = [2 * pairAt(i, from), 2 * pairAt(i, to)];
      r.index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  return r;
}
