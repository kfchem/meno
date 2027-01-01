/**
 * Surfaces worked out off the main thread (./surfaceWay, ./isosurface): a grid sent once, its values read here and kept by its id - the
 * last few - and its surface at a value, or on its way into another, asked for as often as either changes. What is given is as it is
 * drawn: coloured, and its triangles in order.
 */
import { floatsOf } from "../../../../lib/calc/results";
import type { SentGrid, Vec3 } from "./isosurface";
import { gridsOf, kept, Ways, type KeptGrid, type Pair, type Seen } from "./surfaceWay";

/** How many grids are kept, but for those of the question itself. */
const KEPT = 4;
const grids = new Map<number, KeptGrid>();
const ways = new Ways<number>((id) => grids.get(id)!);

/** What is seen, its grids by their ids - each sent with it the first time, `sent` - in the phases' colours `pair`, its triangles in order for looking along `look`. */
export type SurfaceQuestion = { seen: Seen<number>; sent?: { id: number; data: SentGrid }[]; pair: Pair; look: Vec3 };

self.onmessage = (e: MessageEvent<SurfaceQuestion & { id: number }>) => {
  const { id, seen, sent, pair, look } = e.data;
  for (const { id: of, data } of sent ?? []) {
    const { text, ...place } = data;
    grids.set(of, kept({ ...place, values: floatsOf(text) }));
  }
  const needed = gridsOf(seen);
  if (needed.some((g) => !grids.has(g))) {
    self.postMessage({ id, ok: true, lost: true });
    return;
  }
  // (the last asked for are the last let go)
  for (const g of needed) {
    const grid = grids.get(g)!;
    grids.delete(g);
    grids.set(g, grid);
  }
  for (const g of [...grids.keys()].slice(0, Math.max(0, grids.size - KEPT))) if (!needed.includes(g)) grids.delete(g);
  const drawn = ways.drawn(seen, pair, look);
  (self as unknown as Worker).postMessage({ id, ok: true, drawn }, drawn ? [drawn.positions.buffer, drawn.normals.buffer, drawn.colours.buffer, drawn.index.buffer] : []);
};
