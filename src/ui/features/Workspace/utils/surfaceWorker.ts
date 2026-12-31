/**
 * Surfaces worked out off the main thread (./isosurface): a grid sent once,
 * its values read here and kept by its id - the last few - and its surface at a value asked for as
 * often as the value changes.
 */
import { floatsOf } from "../../../../lib/calc/results";
import { coloursOf, isosurface, type MeshGrid, type SentGrid } from "./isosurface";

const KEPT = 4;
const grids = new Map<number, MeshGrid>();
const keep = (id: number, { text, ...place }: SentGrid) => {
  grids.set(id, { ...place, values: floatsOf(text) });
  while (grids.size > KEPT) grids.delete(grids.keys().next().value!);
};

/** A surface at `iso`, of the grid kept as `grid` (sent with it, `data`, the first time) - coloured, where it says so, by the grid kept as `colour.grid`, on the scale from `from` to `to`. */
type Question = {
  id: number;
  grid: number;
  data?: SentGrid;
  iso: number;
  signed: boolean;
  colour?: { grid: number; data?: SentGrid; from: number; to: number };
};

self.onmessage = (e: MessageEvent<Question>) => {
  const q = e.data;
  if (q.data) keep(q.grid, q.data);
  if (q.colour?.data) keep(q.colour.grid, q.colour.data);
  const grid = grids.get(q.grid);
  const by = q.colour ? grids.get(q.colour.grid) : undefined;
  if (!grid || (q.colour && !by)) {
    self.postMessage({ id: q.id, ok: true, lost: true });
    return;
  }
  const plus = isosurface(grid, q.iso, 1);
  if (by && q.colour) plus.colours = coloursOf(plus, by, q.colour.from, q.colour.to);
  // (a surface coloured by another grid is one surface, whatever the sign of its own)
  const minus = q.signed && !by ? isosurface(grid, q.iso, -1) : null;
  const buffers = [plus.positions.buffer, plus.normals.buffer, ...(plus.colours ? [plus.colours.buffer] : []), ...(minus ? [minus.positions.buffer, minus.normals.buffer] : [])];
  (self as unknown as Worker).postMessage({ id: q.id, ok: true, plus, minus }, buffers as Transferable[]);
};
