import type { Model } from "../store/types";

type Bounds = { min: { x: number; y: number }; max: { x: number; y: number } };

/**
 * `part` drawn no larger than `w` by `h` and never larger than it is, the
 * middle of its drawing at the origin: its atoms moved in and the whole of
 * it - its lines and letters too - shown so much smaller (`Atom.magnified`).
 * `boundsOf` says how far a drawing reaches, its letters counted.
 */
export function fittedModel(part: Model, boundsOf: (m: Model) => Bounds, w: number, h: number): Model {
  const { min, max } = boundsOf(part);
  const k = Math.min(1, w / Math.max(max.x - min.x, 1e-9), h / Math.max(max.y - min.y, 1e-9));
  const [mx, my] = [(min.x + max.x) / 2, (min.y + max.y) / 2];
  return { ...part, atoms: part.atoms.map((a) => ({ ...a, x: (a.x - mx) * k, y: (a.y - my) * k, magnified: (a.magnified ?? 1) * k })) };
}
