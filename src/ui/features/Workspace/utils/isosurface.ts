/**
 * The surface where values on a grid take a value: marching cubes, the
 * tables three.js carries for its own (Paul Bourke's), over a grid whose
 * axes may lean - each corner of each cell where the value is, each edge
 * crossed where it crosses, and each point's normal across the values'
 * slope, so that the surface is shaded smooth. Pure, for a worker
 * (./surfaceWorker) to run off the main thread.
 */
import { edgeTable, triTable } from "three/examples/jsm/objects/MarchingCubes.js";

export type Vec3 = [number, number, number];

/** A grid as the mesher takes it: its values, last axis fastest; its counts, origin and axes, in the units the mesh is wanted in. */
export type MeshGrid = { values: Float32Array; counts: Vec3; origin: Vec3; axes: [Vec3, Vec3, Vec3] };
/** The same as it is sent to the worker: its values as the text a grid carries them in (lib/calc/results `Grid`). */
export type SentGrid = Omit<MeshGrid, "values"> & { text: string };

/** A surface as drawn: three numbers a point, three points a triangle, and each point's normal - and its colour, where another grid colours it. */
export type Mesh = { positions: Float32Array; normals: Float32Array; colours?: Float32Array };

/** A cell's corners, as the tables number them: offsets along the three axes. */
const CORNER: Vec3[] = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];
/** Each edge's two corners. */
const EDGE: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

/** The inverse of a 3 × 3 matrix's transpose, its columns the axes: what turns a slope along the grid's indices into one in space. */
function dual(axes: [Vec3, Vec3, Vec3]): [Vec3, Vec3, Vec3] {
  const [a, b, c] = axes;
  const cross = (u: Vec3, v: Vec3): Vec3 => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const bc = cross(b, c);
  const det = a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2] || 1;
  const ca = cross(c, a);
  const ab = cross(a, b);
  return [bc.map((v) => v / det) as Vec3, ca.map((v) => v / det) as Vec3, ab.map((v) => v / det) as Vec3];
}

/** Points as they are worked out, three numbers each and as many for its normal: kept from one surface to the next, and larger as one needs it. */
let room = { positions: new Float32Array(3 * 4096), normals: new Float32Array(3 * 4096) };
/** Room for `n` numbers more after `used`. */
function grown(used: number, n: number): void {
  if (used + n <= room.positions.length) return;
  const larger = (a: Float32Array) => {
    const out = new Float32Array(Math.max(2 * a.length, used + n));
    out.set(a.subarray(0, used));
    return out;
  };
  room = { positions: larger(room.positions), normals: larger(room.normals) };
}
/** How steeply the values fall where the surface passes, all its points' together, and how many those are. */
let slopes = { sum: 0, points: 0 };
/** A cell's crossed edges: where each is crossed, and its normal there. */
const edgePoint = new Float64Array(12 * 3);
const edgeNormal = new Float64Array(12 * 3);

/** The surface where `sign` times the values come to `iso`, put into `room` after its first `used` numbers; how many are used then. */
function march({ values, counts, origin, axes }: MeshGrid, iso: number, sign: 1 | -1, used: number): number {
  const [nx, ny, nz] = counts;
  const [da, db, dc] = dual(axes);
  const [ax, ay, az] = axes;
  const di = ny * nz;
  let steep = 0;
  let crossed = 0;
  // the slope at a grid point along one index, by its two neighbours (one-sided at the edges): `p` where it is, `d` a step on
  const along = (p: number, d: number, t: number, hi: number) => {
    const up = t < hi ? 1 : 0;
    const down = t > 0 ? 1 : 0;
    return (sign * values[p + up * d] - sign * values[p - down * d]) / (up + down || 1);
  };
  for (let i = 0; i < nx - 1; i++) {
    for (let j = 0; j < ny - 1; j++) {
      // the four rows of points the cells lie between, as the tables number a cell's corners: 0, 1, 2 and 3, and a step along them 4 to 7
      const r0 = (i * ny + j) * nz;
      const r1 = r0 + di;
      const r2 = r1 + nz;
      const r3 = r0 + nz;
      // (a corner inside - at or above the value - as the tables count it: below)
      let near = (sign * values[r0] < iso ? 1 : 0) | (sign * values[r1] < iso ? 2 : 0) | (sign * values[r2] < iso ? 4 : 0) | (sign * values[r3] < iso ? 8 : 0);
      for (let k = 0; k < nz - 1; k++) {
        const far = (sign * values[r0 + k + 1] < iso ? 1 : 0) | (sign * values[r1 + k + 1] < iso ? 2 : 0) | (sign * values[r2 + k + 1] < iso ? 4 : 0) | (sign * values[r3 + k + 1] < iso ? 8 : 0);
        const index = near | (far << 4);
        near = far;
        const edges = edgeTable[index];
        if (!edges) continue;
        for (let e = 0; e < 12; e++) {
          if (!(edges & (1 << e))) continue;
          const p0 = CORNER[EDGE[e][0]];
          const p1 = CORNER[EDGE[e][1]];
          const i0 = i + p0[0];
          const j0 = j + p0[1];
          const k0 = k + p0[2];
          const i1 = i + p1[0];
          const j1 = j + p1[1];
          const k1 = k + p1[2];
          const at0 = (i0 * ny + j0) * nz + k0;
          const at1 = (i1 * ny + j1) * nz + k1;
          const v0 = sign * values[at0];
          const v1 = sign * values[at1];
          const t = v1 === v0 ? 0.5 : (iso - v0) / (v1 - v0);
          const fi = i0 + (p1[0] - p0[0]) * t;
          const fj = j0 + (p1[1] - p0[1]) * t;
          const fk = k0 + (p1[2] - p0[2]) * t;
          for (let x = 0; x < 3; x++) edgePoint[3 * e + x] = origin[x] + fi * ax[x] + fj * ay[x] + fk * az[x];
          const a0 = along(at0, di, i0, nx - 1);
          const b0 = along(at0, nz, j0, ny - 1);
          const c0 = along(at0, 1, k0, nz - 1);
          const ga = a0 + (along(at1, di, i1, nx - 1) - a0) * t;
          const gb = b0 + (along(at1, nz, j1, ny - 1) - b0) * t;
          const gc = c0 + (along(at1, 1, k1, nz - 1) - c0) * t;
          // (outwards: down the slope, away from where the values are higher)
          const nxw = -(ga * da[0] + gb * db[0] + gc * dc[0]);
          const nyw = -(ga * da[1] + gb * db[1] + gc * dc[1]);
          const nzw = -(ga * da[2] + gb * db[2] + gc * dc[2]);
          const len = Math.sqrt(nxw * nxw + nyw * nyw + nzw * nzw) || 1;
          steep += len;
          crossed++;
          edgeNormal[3 * e] = nxw / len;
          edgeNormal[3 * e + 1] = nyw / len;
          edgeNormal[3 * e + 2] = nzw / len;
        }
        // (at most five triangles a cell)
        grown(used, 45);
        const { positions, normals } = room;
        const row = index * 16;
        for (let t = 0; triTable[row + t] !== -1; t++) {
          const e = 3 * triTable[row + t];
          for (let x = 0; x < 3; x++) {
            positions[used] = edgePoint[e + x];
            normals[used++] = edgeNormal[e + x];
          }
        }
      }
    }
  }
  slopes = { sum: slopes.sum + steep, points: slopes.points + crossed };
  return used;
}

/**
 * The surface where `sign` × the grid's values come to `iso`: for a positive
 * `sign`, round where they are above it; for a negative one, round where
 * they are below its negative - an orbital's other phase.
 */
export function isosurface(grid: MeshGrid, iso: number, sign: 1 | -1 = 1): Mesh {
  const n = march(grid, iso, sign, 0);
  return { positions: room.positions.slice(0, n), normals: room.normals.slice(0, n) };
}

/** The surface at `iso`, and - `signed` - at its negative, one mesh, the first `split` of its points the positive's; and how steeply the values fall there, a unit of length, on the mean. */
export function bothPhases(grid: MeshGrid, iso: number, signed: boolean): Mesh & { split: number; slope: number } {
  slopes = { sum: 0, points: 0 };
  const plus = march(grid, iso, 1, 0);
  const n = signed ? march(grid, iso, -1, plus) : plus;
  return { positions: room.positions.slice(0, n), normals: room.normals.slice(0, n), split: plus / 3, slope: slopes.sum / (slopes.points || 1) };
}

/** A grid's value at a point in space, by its eight nearest points (trilinear); NaN outside it. Made once for a grid, asked for each point. */
export function sampler({ values, counts, origin, axes }: MeshGrid): (x: number, y: number, z: number) => number {
  const [nx, ny, nz] = counts;
  const [ox, oy, oz] = origin;
  const [da, db, dc] = dual(axes);
  const di = ny * nz;
  return (x, y, z) => {
    const px = x - ox;
    const py = y - oy;
    const pz = z - oz;
    // (how far along each axis, in its steps: the axes' reciprocal basis)
    const u = px * da[0] + py * da[1] + pz * da[2];
    const v = px * db[0] + py * db[1] + pz * db[2];
    const w = px * dc[0] + py * dc[1] + pz * dc[2];
    if (!(u >= 0 && v >= 0 && w >= 0 && u <= nx - 1 && v <= ny - 1 && w <= nz - 1)) return NaN;
    const i = Math.min(Math.floor(u), nx - 2);
    const j = Math.min(Math.floor(v), ny - 2);
    const k = Math.min(Math.floor(w), nz - 2);
    const fu = u - i;
    const fv = v - j;
    const fw = w - k;
    const p = (i * ny + j) * nz + k;
    const q = p + di;
    const near = (values[p] * (1 - fu) + values[q] * fu) * (1 - fv) + (values[p + nz] * (1 - fu) + values[q + nz] * fu) * fv;
    const far = (values[p + 1] * (1 - fu) + values[q + 1] * fu) * (1 - fv) + (values[p + nz + 1] * (1 - fu) + values[q + nz + 1] * fu) * fv;
    return near * (1 - fw) + far * fw;
  };
}

/** The same for one point; none outside the grid. */
export function sampleAt(grid: MeshGrid, x: number, y: number, z: number): number | null {
  const v = sampler(grid)(x, y, z);
  return Number.isNaN(v) ? null : v;
}

/**
 * The colour scale a surface coloured by another grid is drawn in: blue,
 * through green, to red - as the values run from `from` to `to` - each
 * colour sRGB.
 */
export const SCALE_STOPS: readonly [number, number, number][] = [
  [0, 0, 1],
  [0, 1, 0],
  [1, 0, 0],
];

/** Where a value falls on the scale, as an sRGB colour: held at its ends beyond them; grey where there is none. */
export function scaleColour(value: number | null, from: number, to: number): [number, number, number] {
  if (value == null || !Number.isFinite(value)) return [0.6, 0.6, 0.6];
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  const s = t * (SCALE_STOPS.length - 1);
  const a = Math.min(Math.floor(s), SCALE_STOPS.length - 2);
  const f = s - a;
  const c0 = SCALE_STOPS[a];
  const c1 = SCALE_STOPS[a + 1];
  return [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f];
}

/** Each of a mesh's points coloured by a grid's value there, on the scale from `from` to `to`: three numbers a point, linear, as a mesh is drawn. */
export function coloursOf({ positions }: Pick<Mesh, "positions">, by: MeshGrid, from: number, to: number): Float32Array {
  const at = sampler(by);
  const out = new Float32Array(positions.length);
  // (the scale's ends, met often, as they are)
  const linear = (c: number) => (c === 0 || c === 1 ? c : c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const none = scaleColour(null, from, to).map(linear);
  const last = SCALE_STOPS.length - 1;
  for (let p = 0; p < positions.length; p += 3) {
    const value = at(positions[p], positions[p + 1], positions[p + 2]);
    if (!Number.isFinite(value)) {
      for (let x = 0; x < 3; x++) out[p + x] = none[x];
      continue;
    }
    const s = Math.min(1, Math.max(0, (value - from) / (to - from))) * last;
    const a = Math.min(Math.floor(s), last - 1);
    const c0 = SCALE_STOPS[a];
    const c1 = SCALE_STOPS[a + 1];
    for (let x = 0; x < 3; x++) out[p + x] = linear(c0[x] + (c1[x] - c0[x]) * (s - a));
  }
  return out;
}
