/**
 * A grid's surface, asked of the surfaces' worker (./surfaceWorker) - at a
 * value, or on its way from what is seen to another (./surfaceWay): the grid
 * placed as its molecule is - about its centre, in the page's units - and
 * sent once, its values as the text they come in, which the worker reads
 * (lib/calc/results `floatsOf`), off the page's thread, and keeps while the
 * value changes.
 */
import { floatsOf, type Grid } from "../../../../lib/calc/results";
import { coloursOf, isosurface, type Mesh, type MeshGrid, type SentGrid, type Vec3 } from "./isosurface";
import { gridsOf, isWay, type Drawn, type Pair, type Seen, type Shape } from "./surfaceWay";
import type { SurfaceQuestion } from "./surfaceWorker";
import { WORLD_PER_ANGSTROM } from "./molecule3d";
import { keptWorker } from "../../../../lib/work/keptWorker";

type Made = { drawn: Drawn | null; lost?: boolean };
/** The longest one surface may take the worker, in ms. */
const MOST_MS = 60_000;
/** A grid where its molecule is: the grid, its molecule's centre (ångströms, in the frame it belongs to), and its id with the worker. */
export type PlacedGrid = { id: number; grid: Grid; centre: Vec3 };
let next = 1;
/** Each grid's, by the grid and where its molecule's centre is. */
const places = new WeakMap<Grid, Map<string, PlacedGrid>>();
/** Those the worker has. */
const sent = new Set<number>();
const worker = keptWorker<SurfaceQuestion, Made>(() => new Worker(new URL("./surfaceWorker.ts", import.meta.url), { type: "module" }), {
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

/** A grid placed about `centre`: the same one each time it is asked for. */
export function placedGrid(grid: Grid, centre: Vec3): PlacedGrid {
  const where = centre.map((v) => v.toFixed(4)).join(",");
  let byCentre = places.get(grid);
  if (!byCentre) places.set(grid, (byCentre = new Map()));
  let one = byCentre.get(where);
  if (!one) byCentre.set(where, (one = { id: next++, grid, centre }));
  return one;
}

/** What is seen, its grids by their ids. */
function asSent(s: Seen<PlacedGrid>): Seen<number> {
  const shape = (one: Shape<PlacedGrid> | null): Shape<number> | null =>
    one && { grid: one.grid.id, iso: one.iso, signed: one.signed, ...(one.colour ? { colour: { ...one.colour, grid: one.colour.grid.id } } : {}) };
  return isWay(s) ? { was: asSent(s.was), is: shape(s.is), e: s.e } : shape(s);
}

/**
 * What is seen of a surface - one of a grid, or on its way into another -
 * as it is drawn, its phases in the colours `pair`, its triangles in order
 * for looking along `look`; null where there is nothing of it. Worked out
 * while somebody waits for it (`signal`).
 */
export async function surfaceSeen(seen: Seen<PlacedGrid>, pair: Pair, look: Vec3, signal?: AbortSignal): Promise<Drawn | null> {
  const question = { seen: asSent(seen), pair, look };
  const grids = [...new Set(gridsOf(seen))];
  const ask = async (missing: PlacedGrid[]) => {
    const answer = await worker.ask({ ...question, ...(missing.length ? { sent: missing.map((g) => ({ id: g.id, data: placed(g.grid, g.centre) })) } : {}) }, { signal });
    for (const g of missing) sent.add(g.id);
    return answer;
  };
  const answer = await ask(grids.filter((g) => !sent.has(g.id)));
  // (let go of there meanwhile: sent again)
  return (answer.lost ? await ask(grids) : answer).drawn;
}

/** A grid's surface at `iso`, as a picture made off the page draws it: its two phases apart, each point's colour given where another grid colours it. */
export async function surfaceOf(grid: Grid, centre: Vec3, iso: number, colour?: { grid: Grid; from: number; to: number }): Promise<{ plus: Mesh; minus: Mesh | null }> {
  const signed = !!grid.signed && !colour;
  const by = colour && { ...colour, grid: placedGrid(colour.grid, centre) };
  const all = (await surfaceSeen({ grid: placedGrid(grid, centre), iso, signed, ...(by ? { colour: by } : {}) }, WHITE, [0, 0, -1]))!;
  const at = 3 * all.split;
  return {
    plus: { positions: all.positions.subarray(0, at), normals: all.normals.subarray(0, at), ...(by ? { colours: all.colours } : {}) },
    minus: signed ? { positions: all.positions.subarray(at), normals: all.normals.subarray(at) } : null,
  };
}
const WHITE: Pair = { plus: [1, 1, 1], minus: [1, 1, 1] };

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
