/**
 * A wedge drawn broken where another bond passes in front of it: its narrow piece a wedge, its wide piece past the gap a filled shape read
 * as whatever its four sides are most like - one wedge.
 */
import type { Point, Shapes, Wedge } from "./drawn";

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

/** A filled shape, whatever it was read as, and its corners. */
type Piece = { of: object; pts: Point[]; ink?: string };

/** How long the gap is at most, and the whole wedge at least and at most, in bonds: a plain bond's gap (./read `joinedAcross`), and a bond, cut short at a label or not. */
const GAP = 0.45;
const WHOLE = [0.5, 1.4] as const;
/** How far the wide piece's middle lies off the wedge's own line, at each of its ends, in its width there. */
const OFF = 0.25;

/**
 * A narrow piece read as no wedge - four corners, one end half as wide again as the other or more, the narrow one where a line
 * ends -, as the wedge it begins; else null.
 */
function narrowPiece(b: Piece, ends: readonly Point[], bond: number): Wedge | null {
  const c = b.pts.filter((p, i) => !b.pts.slice(0, i).some((q) => dist(p, q) < 1e-3));
  if (c.length !== 4) return null;
  const [p, q, r, s] = dist(c[0], c[1]) + dist(c[2], c[3]) < dist(c[1], c[2]) + dist(c[3], c[0]) ? c : [c[1], c[2], c[3], c[0]];
  const [narrow, wide] = dist(p, q) < dist(r, s) ? [[p, q], [r, s]] : [[r, s], [p, q]];
  const mid = ([a, z]: Point[]): Point => ({ x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 });
  const [tip, base, w] = [mid(narrow), mid(wide), dist(wide[0], wide[1])];
  if (w < 1.5 * dist(narrow[0], narrow[1]) || dist(tip, base) < w || !ends.some((e) => dist(e, tip) < 0.05 * bond)) return null;
  return { tip, base, w, outline: b.pts, ...(b.ink ? { ink: b.ink } : {}) };
}

/** How wide a shape is across a line from `o` along `u`, and how far its middle lies off it, over the points of it from `from` to `to` along it. */
function across(pts: readonly Point[], o: Point, u: Point, from: number, to: number): { w: number; off: number } | null {
  const offs = pts.flatMap((p) => {
    const on = (p.x - o.x) * u.x + (p.y - o.y) * u.y;
    return on >= from && on <= to ? [(p.y - o.y) * u.x - (p.x - o.x) * u.y] : [];
  });
  if (offs.length < 2) return null;
  const [least, most] = [Math.min(...offs), Math.max(...offs)];
  return { w: most - least, off: Math.abs(most + least) / 2 };
}

/**
 * The shapes with each wedge so broken made whole: a filled shape going on from its wide end the same way, no narrower where it goes on and
 * wider at its far end, and another bond - a line or a wedge half a bond long or more - crossing the gap between the two. With no bond
 * there the two are left apart, as they are drawn.
 */
export function withWedgesWhole(shapes: Shapes, bond: number): Shapes {
  // (the wide piece: a shape of no kind, a bar where its ends are near as wide, a wedge of its own where they are not)
  const pieces: Piece[] = [
    ...shapes.blobs.flatMap((b) => (b.parts.length === 1 ? [{ of: b, pts: b.pts, ink: b.ink }] : [])),
    ...[...shapes.strokes, ...shapes.wedges].flatMap((s) => (s.outline ? [{ of: s, pts: s.outline, ink: s.ink }] : [])),
  ];
  const lines = [...shapes.strokes.map((s) => [s.a, s.b] as const), ...shapes.wedges.map((w) => [w.tip, w.base] as const)].filter(([p, q]) => dist(p, q) >= 0.5 * bond);
  const gone = new Set<object>();
  const ends = shapes.strokes.filter((s) => !s.outline).flatMap((s) => [s.a, s.b]);
  const whole = (w: Wedge, own: object): Wedge => {
    const l = dist(w.tip, w.base);
    if (!l || l > WHOLE[1] * bond) return w;
    const u = { x: (w.base.x - w.tip.x) / l, y: (w.base.y - w.tip.y) / l };
    if (gone.has(own)) return w;
    for (const b of pieces) {
      if (b.of === own || gone.has(b.of) || (b.ink ?? "") !== (w.ink ?? "")) continue;
      const on = b.pts.map((p) => (p.x - w.tip.x) * u.x + (p.y - w.tip.y) * u.y);
      const [near, far] = [Math.min(...on), Math.max(...on)];
      if (near <= l || near - l > GAP * bond || far < WHOLE[0] * bond || far > WHOLE[1] * bond || far - near < 0.1 * bond) continue;
      const half = (near + far) / 2;
      const [start, end] = [across(b.pts, w.tip, u, near, half), across(b.pts, w.tip, u, half, far)];
      if (!start || !end || start.w < w.w || end.w <= start.w || start.off > OFF * start.w || end.off > OFF * end.w) continue;
      // (no wider than the wedge would be there, widening as it does)
      if (end.w > (1.25 * w.w * far) / l) continue;
      const middle = { x: w.tip.x + (u.x * (l + near)) / 2, y: w.tip.y + (u.y * (l + near)) / 2 };
      const side = (p: Point) => (p.x - middle.x) * u.y - (p.y - middle.y) * u.x;
      const crossed = lines.some(([p, q]) => {
        const [i, j] = [(p.x - w.tip.x) * u.x + (p.y - w.tip.y) * u.y, (q.x - w.tip.x) * u.x + (q.y - w.tip.y) * u.y];
        const [r, s] = [side(p), side(q)];
        if (r * s >= 0) return false;
        const at = i + ((j - i) * r) / (r - s);
        return at > l - 0.05 * bond && at < near + 0.05 * bond;
      });
      if (!crossed) continue;
      gone.add(b.of);
      // (its corners those of its two ends: those at the gap are the drawing's, not the wedge's)
      const along = (p: Point) => (p.x - w.tip.x) * u.x + (p.y - w.tip.y) * u.y;
      const outline = [...(w.outline ?? []).filter((p) => along(p) < l / 2), ...b.pts.filter((p) => along(p) > half)];
      return { ...w, base: { x: w.tip.x + u.x * far, y: w.tip.y + u.y * far }, w: end.w, outline };
    }
    return w;
  };
  const wedges = shapes.wedges.map((w) => whole(w, w));
  const begun = pieces.flatMap((b) => {
    const w = gone.has(b.of) || shapes.wedges.some((x) => x === b.of) ? null : narrowPiece(b, ends, bond);
    const made = w && whole(w, b.of);
    if (!made || made === w) return [];
    gone.add(b.of);
    return [made];
  });
  if (!gone.size) return shapes;
  return { ...shapes, strokes: shapes.strokes.filter((s) => !gone.has(s)), wedges: [...wedges.filter((_, i) => !gone.has(shapes.wedges[i])), ...begun], blobs: shapes.blobs.filter((b) => !gone.has(b)) };
}
