/** Lines asked for by where their ends are, on a page of thousands of them. */
import type { Point } from "./drawn";

/**
 * The items that may have an end within `r` of a point, in their own order: those with an end in the point's square of a grid of side `r`, or
 * in one of the eight around it - so one with an end nearer is always among them, and a page of thousands of lines is not asked of each.
 */
export function endingNear<T>(items: readonly T[], ends: (t: T) => readonly Point[], r: number): (p: Point) => readonly T[] {
  if (!(r > 0) || !Number.isFinite(r)) return () => items;
  // (a little over r: two points under r apart are never two squares apart for a rounding)
  const side = r * (1 + 1e-9);
  const square = (x: number, y: number) => `${Math.floor(x / side)} ${Math.floor(y / side)}`;
  const at = new Map<string, number[]>();
  items.forEach((t, i) => {
    for (const k of new Set(ends(t).map((e) => square(e.x, e.y)))) {
      const here = at.get(k);
      if (here) here.push(i);
      else at.set(k, [i]);
    }
  });
  return (p) => {
    const [x, y] = [Math.floor(p.x / side), Math.floor(p.y / side)];
    const by = new Set<number>();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const i of at.get(`${x + dx} ${y + dy}`) ?? []) by.add(i);
    return [...by].sort((i, j) => i - j).map((i) => items[i]);
  };
}
