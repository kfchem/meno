/**
 * A grid's surface at a value, asked of the surfaces' worker
 * (./surfaceWorker): the grid placed as its molecule is - about its centre,
 * in the page's units - and sent once, its values as the text they come in,
 * which the worker reads (lib/calc/results `floatsOf`), off the page's
 * thread, and keeps while the value changes.
 */
import { floatsOf, type Grid } from "../../../../lib/calc/results";
import { coloursOf, isosurface, type Mesh, type MeshGrid, type SentGrid, type Vec3 } from "./isosurface";
import { WORLD_PER_ANGSTROM } from "./molecule3d";
import { keptWorker } from "../../../../lib/work/keptWorker";

type Made = { plus: Mesh; minus: Mesh | null; lost?: boolean };
/** The longest one surface may take the worker, in ms. */
const MOST_MS = 60_000;
let next = 1;
/** Each grid's id with the worker, and whether the worker has it; by the grid and where its molecule's centre is. */
const ids = new WeakMap<Grid, Map<string, number>>();
const sent = new Set<number>();
const worker = keptWorker<Record<string, unknown>, Made>(() => new Worker(new URL("./surfaceWorker.ts", import.meta.url), { type: "module" }), {
  most: MOST_MS,
  // (its grids gone with it: sent again)
  ended: () => sent.clear(),
});

/** A grid in the page's units, about `centre` (ångströms) - its molecule's, in the frame it belongs to -, its values as they came. */
function placed(grid: Grid, centre: Vec3): SentGrid {
  const k = WORLD_PER_ANGSTROM;
  return {
    text: grid.values,
    counts: grid.counts,
    origin: [(grid.origin[0] - centre[0]) * k, (grid.origin[1] - centre[1]) * k, (grid.origin[2] - centre[2]) * k],
    axes: grid.axes.map((a) => [a[0] * k, a[1] * k, a[2] * k]) as MeshGrid["axes"],
  };
}

/** The same as the mesher takes it, its values read here. */
function readHere(grid: Grid, centre: Vec3): MeshGrid {
  const { text, ...place } = placed(grid, centre);
  return { ...place, values: floatsOf(text) };
}

/** A grid's id with the worker, placed about `centre`. */
function idOf(grid: Grid, centre: Vec3): number {
  const where = centre.map((v) => v.toFixed(4)).join(",");
  let byCentre = ids.get(grid);
  if (!byCentre) ids.set(grid, (byCentre = new Map()));
  let id = byCentre.get(where);
  if (id == null) byCentre.set(where, (id = next++));
  return id;
}

/**
 * A grid's surface at `iso` - and, a two-signed grid's, at its negative -
 * placed about `centre`; or, where `colour` says so, one surface coloured
 * by another grid's values where it passes, on the scale from `from` to
 * `to` (lib/calc/results `SurfaceColour`). Worked out while somebody waits
 * for it (`signal`).
 */
export async function surfaceOf(grid: Grid, centre: Vec3, iso: number, colour?: { grid: Grid; from: number; to: number }, signal?: AbortSignal): Promise<{ plus: Mesh; minus: Mesh | null }> {
  const id = idOf(grid, centre);
  const by = colour ? idOf(colour.grid, centre) : undefined;
  const signed = !!grid.signed;
  const scale = colour && by != null ? { from: colour.from, to: colour.to } : undefined;
  if (sent.has(id) && (by == null || sent.has(by))) {
    const answer = await worker.ask({ grid: id, iso, signed, ...(scale ? { colour: { grid: by, ...scale } } : {}) }, { signal });
    if (!answer.lost) return answer;
  }
  const data = placed(grid, centre);
  const byData = colour && by != null ? placed(colour.grid, centre) : undefined;
  const answer = await worker.ask(
    { grid: id, data, iso, signed, ...(scale && byData ? { colour: { grid: by, data: byData, ...scale } } : {}) },
    { signal },
  );
  sent.add(id);
  if (by != null) sent.add(by);
  return answer;
}

// (worked out here, kept by the grid and where and at what it was)
const now = new WeakMap<Grid, Map<string, { plus: Mesh; minus: Mesh | null }>>();

/**
 * The same, worked out at once, here, and kept: for a picture, which is
 * made at once - and asked for twice, for the room it takes and to draw it.
 */
export function surfaceNow(grid: Grid, centre: Vec3, iso: number, colour?: { grid: Grid; from: number; to: number }): { plus: Mesh; minus: Mesh | null } {
  const key = `${centre.map((v) => v.toFixed(4)).join(",")} ${iso}${colour ? ` ${colour.from} ${colour.to}` : ""}`;
  let byKey = now.get(grid);
  if (!byKey) now.set(grid, (byKey = new Map()));
  const known = byKey.get(key);
  if (known && (!colour || known.plus.colours)) return known;
  const data = readHere(grid, centre);
  const plus = isosurface(data, iso, 1);
  // (coloured by another grid: one surface, whatever the sign of its own, as the canvas draws it)
  if (colour) plus.colours = coloursOf(plus, readHere(colour.grid, centre), colour.from, colour.to);
  const made = { plus, minus: grid.signed && !colour ? isosurface(data, iso, -1) : null };
  byKey.set(key, made);
  return made;
}
