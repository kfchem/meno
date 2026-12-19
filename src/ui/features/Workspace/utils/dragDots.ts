/** A drag's dot's radius, as a share of a bond's length: small beside the line it ends. */
export const DRAG_DOT_RADIUS_RATIO = 0.09;

export type DotPoint = { x: number; y: number };

/**
 * Where the rings go while an atom or a bond is dragged: one at each end of
 * the thin lines the drag draws (the atoms they run from, and where the
 * pointer holds the dragged part), none twice where two lines share an end.
 */
export function dragDotPoints(ends: readonly DotPoint[]): DotPoint[] {
  const out: DotPoint[] = [];
  for (const p of ends) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-6)) continue;
    out.push({ x: p.x, y: p.y });
  }
  return out;
}
