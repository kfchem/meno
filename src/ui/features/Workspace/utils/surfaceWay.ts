/**
 * A molecule's surface on its way from one shape into another (./surfaceShape; docs/LOOK.md, *Motion*): each step of it the true surface of
 * something between the two, so that lobes grow, shrink, join, part, come and go by their shape. Worked out in the surfaces' worker
 * (./surfaceWorker). Pure.
 *
 * - One grid, another value: the grid's own surface at the values between, each as many times the last (an orbital falls off by the
 *   distance, so its surface goes outward by as much each time).
 * - Come from nothing, or going: the same, from - or to - a value near the greatest the grid has (`SMALLEST`).
 * - Another grid: the surface of the two mixed, `1 - e` of the one's values and `e` of the other's, each as many times the value its own
 *   surface is at, so that either's surface is where the mixture comes to 1. A lobe of the one alone shrinks to its middle, one of the other alone grows from it,
 *   and where a lobe turns into its negative it goes through nothing.
 *
 * What was on its way itself is gone on from: a way may set off from another.
 */
import { backToFront } from "./backToFront";
import { bothPhases, coloursOf, sampler, type MeshGrid, type Vec3 } from "./isosurface";

/** A grid's surface at `iso` - and, `signed`, at its negative -, coloured by another grid where `colour` says so. */
export type Shape<G> = { grid: G; iso: number; signed: boolean; colour?: Scale<G> };
/** What colours a surface: a grid's values, on the scale from `from` to `to`. */
export type Scale<G> = { grid: G; from: number; to: number };
/** What is seen of a surface: one of a grid, none at all, or `e` of the way (0 to 1) from what was seen to another. */
export type Seen<G> = Shape<G> | null | Way<G>;
export type Way<G> = { was: Seen<G>; is: Shape<G> | null; e: number };

/** Two colours, linear: a positive phase's and a negative's. */
export type Pair = { plus: Vec3; minus: Vec3 };
/** A surface as it is drawn: both phases one mesh, the first `split` of its points the positive's, each point coloured, its triangles in order for `look`; the value it is at, where it is one grid's; and how far it draws in, gone the whole way to nothing as it sets out, on the mean. */
export type Drawn = { positions: Float32Array; normals: Float32Array; colours: Float32Array; index: Uint32Array; split: number; iso?: number; drawsIn: number };

/** The most points a grid on its way has: more, and it is thinned, evenly along its axes - the one at rest never is. */
export const MOST_ON_THE_WAY = 96 ** 3;

/**
 * How far from its grid's greatest value to its own the value is of the smallest surface seen of one that comes or goes, 0 to 1: at the
 * greatest itself there is nothing to be seen, and a surface that grew from there would show itself some frames late.
 */
export const SMALLEST = 0.2;

export const isWay = <G>(s: Seen<G>): s is Way<G> => !!s && "was" in s;

/** How many ways it is on, one setting off in the middle of another. */
export function ways<G>(s: Seen<G>): number {
  return isWay(s) ? 1 + ways(s.was) : 0;
}

/** The grids it takes, those that colour it among them. */
export function gridsOf<G>(s: Seen<G>): G[] {
  if (!s) return [];
  if (isWay(s)) return [...gridsOf(s.was), ...gridsOf(s.is)];
  return s.colour ? [s.grid, s.colour.grid] : [s.grid];
}

/** What colours it, and how much each of those does, 1 together: its phases, where `scale` is none. */
export function coloursIn<G>(s: Seen<G>): { scale: Scale<G> | undefined; share: number }[] {
  if (!s) return [];
  if (!isWay(s)) return [{ scale: s.colour, share: 1 }];
  const was = coloursIn(s.was);
  const is = coloursIn(s.is);
  if (!was.length) return is;
  if (!is.length) return was;
  const out = was.map((c) => ({ ...c, share: c.share * (1 - s.e) }));
  for (const c of is) {
    const known = out.find((o) => o.scale === c.scale || (o.scale && c.scale && o.scale.grid === c.scale.grid && o.scale.from === c.scale.from && o.scale.to === c.scale.to));
    if (known) known.share += c.share * s.e;
    else out.push({ ...c, share: c.share * s.e });
  }
  return out.filter((c) => c.share > 0);
}

/** The value `e` of the way from `a` to `b`, both above nothing: as many times the last at each even step. */
export const between = (a: number, b: number, e: number) => (e <= 0 ? a : e >= 1 ? b : a * Math.pow(b / a, e));

/** A grid as the worker keeps it: its greatest value, and its greatest whatever the sign. */
export type KeptGrid = MeshGrid & { top: number; most: number };
export function kept(grid: MeshGrid): KeptGrid {
  let top = 0;
  let most = 0;
  for (const v of grid.values) {
    if (v > top) top = v;
    if (v > most) most = v;
    else if (-v > most) most = -v;
  }
  return { ...grid, top, most };
}

/** Where a grid's points are. */
type Place = Omit<MeshGrid, "values">;
const samePlace = (a: Place, b: Place) => {
  const near = (u: number, v: number) => Math.abs(u - v) < 1e-9;
  return a.counts.every((n, x) => n === b.counts[x]) && a.origin.every((v, x) => near(v, b.origin[x])) && a.axes.every((ax, k) => ax.every((v, x) => near(v, b.axes[k][x])));
};

/** Every how many of its points a place keeps along each axis to have at most `most`. */
function strideOf([nx, ny, nz]: Vec3, most: number): number {
  let s = 1;
  while (Math.ceil(nx / s) * Math.ceil(ny / s) * Math.ceil(nz / s) > most) s++;
  return s;
}

/** Every `s`-th point of a place, as much left out at one end as at the other: the place, and where its first point was. */
function thinned(p: Place, s: number): { place: Place; first: Vec3 } {
  const first = p.counts.map((n) => ((n - 1) % s) >> 1) as Vec3;
  return {
    first,
    place: {
      counts: p.counts.map((n) => Math.floor((n - 1) / s) + 1) as Vec3,
      origin: [0, 1, 2].map((x) => p.origin[x] + first[0] * p.axes[0][x] + first[1] * p.axes[1][x] + first[2] * p.axes[2][x]) as Vec3,
      axes: p.axes.map((a) => a.map((v) => v * s)) as MeshGrid["axes"],
    },
  };
}

/** A place on the last one's points, as far as all of them reach. */
export function placeOver(places: Place[]): Place {
  const own = places[places.length - 1];
  const [a, b, c] = own.axes;
  const cross = (u: Vec3, v: Vec3): Vec3 => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const det = a[0] * cross(b, c)[0] + a[1] * cross(b, c)[1] + a[2] * cross(b, c)[2] || 1;
  const across = [cross(b, c), cross(c, a), cross(a, b)];
  const lo: Vec3 = [0, 0, 0];
  const hi = own.counts.map((n) => n - 1) as Vec3;
  for (const p of places) {
    for (let corner = 0; corner < 8; corner++) {
      const at = [0, 1, 2].map((x) => p.origin[x] - own.origin[x] + p.axes.reduce((sum, ax, k) => sum + (corner & (1 << k) ? (p.counts[k] - 1) * ax[x] : 0), 0));
      for (let k = 0; k < 3; k++) {
        const steps = (at[0] * across[k][0] + at[1] * across[k][1] + at[2] * across[k][2]) / det;
        // (a hair past a point is on it)
        lo[k] = Math.min(lo[k], Math.floor(steps + 1e-6));
        hi[k] = Math.max(hi[k], Math.ceil(steps - 1e-6));
      }
    }
  }
  return {
    counts: [0, 1, 2].map((k) => hi[k] - lo[k] + 1) as Vec3,
    origin: [0, 1, 2].map((x) => own.origin[x] + lo[0] * a[x] + lo[1] * b[x] + lo[2] * c[x]) as Vec3,
    axes: own.axes,
  };
}

/** How many fields are kept: what a way mixes, for its next step. */
const FIELDS = 4;

/** Surfaces on their way, worked out from the grids `gridOf` knows. */
export class Ways<G> {
  private fields = new Map<string, Float32Array>();
  private mixed = new Float32Array(0);
  private scratch = { keys: new Float32Array(0), counts: new Uint32Array(0) };
  constructor(
    private gridOf: (g: G) => KeptGrid,
    private most = MOST_ON_THE_WAY,
  ) {}

  /** The value of the smallest surface seen of one that comes or goes. */
  private smallest(s: Shape<G>): number {
    const { top, most } = this.gridOf(s.grid);
    return between(Math.max(s.signed ? most : top, s.iso), s.iso, SMALLEST);
  }

  /** One surface of one grid where it can be: its value between the two. */
  private one(s: Seen<G>): Seen<G> {
    if (!isWay(s)) return s;
    const was = this.one(s.was);
    if (s.e <= 0) return was;
    if (s.e >= 1) return s.is;
    if (isWay(was)) return { ...s, was };
    const some = s.is ?? was;
    if (!some) return null;
    if (was && s.is && (was.grid !== s.is.grid || was.signed !== s.is.signed)) return { ...s, was };
    const iso = (one: Shape<G> | null) => one?.iso ?? this.smallest(some);
    return { ...some, iso: between(iso(was), iso(s.is), s.e) };
  }

  /** `make`, kept under `key`. */
  private keep(key: string, make: () => Float32Array): Float32Array {
    const known = this.fields.get(key);
    const field = known ?? make();
    this.fields.delete(key);
    this.fields.set(key, field);
    while (this.fields.size > FIELDS) this.fields.delete(this.fields.keys().next().value!);
    return field;
  }

  /** A grid's values at each point of a place, `of` each: 0 outside it. */
  private onPlace(g: G, place: Place, of: (v: number) => number): Float32Array {
    const grid = this.gridOf(g);
    const [nx, ny, nz] = place.counts;
    const out = new Float32Array(nx * ny * nz);
    const { origin: o, axes: ax } = place;
    let n = 0;
    // (its own points, every so many of them: no reading between)
    const s = Math.round(ax[0].reduce((m, v, x) => (Math.abs(v) > Math.abs(ax[0][m]) ? x : m), 0));
    const every = Math.round(ax[0][s] / grid.axes[0][s]) || 1;
    const t = every > 0 ? thinned(grid, every) : null;
    if (t && samePlace(t.place, place)) {
      const [, gy, gz] = grid.counts;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) out[n++] = of(grid.values[((t.first[0] + i * every) * gy + t.first[1] + j * every) * gz + t.first[2] + k * every]);
      return out;
    }
    const at = sampler(grid);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++)
        for (let k = 0; k < nz; k++) out[n++] = of(at(o[0] + i * ax[0][0] + j * ax[1][0] + k * ax[2][0], o[1] + i * ax[0][1] + j * ax[1][1] + k * ax[2][1], o[2] + i * ax[0][2] + j * ax[1][2] + k * ax[2][2]) || 0);
    return out;
  }

  /** What is seen, at each point of a place: a grid's value as many times the one its surface is at, or two of those mixed; none, nothing anywhere. */
  private levels(s: Seen<G>, place: Place, on: string, signed: boolean): Float32Array | null {
    if (!s) return null;
    if (!isWay(s)) {
      // (one phase alone: nothing of the other where the two are mixed)
      const alone = signed && !s.signed;
      return this.keep(`${String(s.grid)} ${s.iso} ${alone} ${on}`, () => this.onPlace(s.grid, place, (v) => (alone && v < 0 ? 0 : v / s.iso)));
    }
    return this.keep(`${JSON.stringify([s.was, s.is, s.e])} ${on}`, () => this.mix(s, place, on, signed, new Float32Array(place.counts[0] * place.counts[1] * place.counts[2])));
  }

  private mix(s: Way<G>, place: Place, on: string, signed: boolean, out: Float32Array): Float32Array {
    const was = this.levels(s.was, place, on, signed);
    const is = this.levels(s.is, place, on, signed);
    const a = 1 - s.e;
    const b = s.e;
    for (let i = 0; i < out.length; i++) out[i] = (was ? a * was[i] : 0) + (is ? b * is[i] : 0);
    return out;
  }

  /** What is seen, as it is drawn: one of a grid as it is, one on its way on at most so many points. Null where there is nothing. */
  drawn(s: Seen<G>, pair: Pair, look: Vec3): Drawn | null {
    const one = this.one(s);
    if (!one) return null;
    let grid: MeshGrid;
    let iso = 1;
    let signed: boolean;
    if (isWay(one)) {
      const shapes = shapesOf(one);
      const grids = shapes.map((l) => this.gridOf(l.grid));
      const all = grids.every((g) => samePlace(g, grids[0])) ? grids[0] : placeOver(grids);
      const place = thinned(all, strideOf(all.counts, this.most)).place;
      signed = shapes.some((l) => l.signed);
      const n = place.counts[0] * place.counts[1] * place.counts[2];
      if (this.mixed.length !== n) this.mixed = new Float32Array(n);
      grid = { ...place, values: this.mix(one, place, `${place.counts.join()} ${place.origin.join()} ${signed}`, signed, this.mixed) };
    } else {
      const whole = this.gridOf(one.grid);
      const { place } = thinned(whole, isWay(s) ? strideOf(whole.counts, this.most) : 1);
      grid = place.counts.every((c, x) => c === whole.counts[x]) ? whole : { ...place, values: this.keep(`${String(one.grid)} as it is`, () => this.onPlace(one.grid, place, (v) => v)) };
      ({ iso, signed } = one);
    }
    const { slope, ...mesh } = bothPhases(grid, iso, signed);
    // (one value goes by as many times itself each step, a mixture by its share: this much of it at the first)
    const drawsIn = slope ? (isWay(one) ? 1 : iso * Math.log(this.smallest(one) / iso)) / slope : 0;
    const index = new Uint32Array(mesh.positions.length / 3);
    const tris = index.length / 3;
    if (this.scratch.keys.length < tris) this.scratch = { keys: new Float32Array(2 * tris), counts: new Uint32Array(2 * tris + 1) };
    backToFront(mesh.positions, look, index, this.scratch);
    return { ...mesh, colours: this.coloured(mesh, s, pair), index, drawsIn, ...(isWay(one) ? {} : { iso: one.iso }) };
  }

  private coloured(mesh: { positions: Float32Array; normals: Float32Array; split: number }, s: Seen<G>, pair: Pair): Float32Array {
    const by = coloursIn(s);
    const only = by.length === 1 ? by[0].scale : undefined;
    if (only) return coloursOf(mesh, this.gridOf(only.grid), only.from, only.to);
    const out = new Float32Array(mesh.positions.length);
    for (const { scale, share } of by) {
      const own = scale && coloursOf(mesh, this.gridOf(scale.grid), scale.from, scale.to);
      for (let i = 0; i < out.length; i += 3) for (let x = 0; x < 3; x++) out[i + x] += share * (own ? own[i + x] : (i < 3 * mesh.split ? pair.plus : pair.minus)[x]);
    }
    return out;
  }
}

/** The grids' surfaces a way is between. */
function shapesOf<G>(s: Seen<G>): Shape<G>[] {
  if (!s) return [];
  return isWay(s) ? [...shapesOf(s.was), ...shapesOf(s.is)] : [s];
}
