/**
 * The solid a cage drawn in perspective shows, from the drawing alone: its own atoms where they are drawn, their depth among them, with the
 * drawing's distortion undone.
 *
 * A cage is drawn the way textbooks do - turned, squeezed, its far side set off - so its bonds are of several lengths and its angles not a
 * carbon's. As far as that is one linear change of the whole solid, it is undone without knowing the solid: there is one measure of length
 * (a positive quadratic form, six numbers) in which every bond of the cage is one long and every two bonds at an atom are as far open as
 * their ring and their atom have them, and it is found by least squares over the cage's bonds and those pairs. In that measure the drawn
 * atoms ARE the solid: which ring is a chair and which a boat, and where each atom's free corners are, is what the drawing has, never what
 * a search for the structure's likeliest form would have. Nothing but the cage's own atoms and bonds goes in - not the groups on it, nor
 * an element, a charge, a wedge or a configuration - so a group just added changes nothing of how it is read.
 *
 * No other program's way of doing this is followed; the known answers are in drawnSolid.test.ts.
 */
type Vec3 = [number, number, number];

/** How far apart two atoms bonded to one atom are, their bonds one long: at 109.5 degrees, and at a double bond's end, 120. */
const TETRAHEDRAL_ENDS = Math.sqrt(8 / 3);
const TRIGONAL_ENDS = Math.sqrt(3);
/** The same across a four-membered ring (its two diagonals, a little puckered) and in a five-membered one (its angles near 103 degrees). */
const FOUR_RING_ENDS = 1.4;
const FIVE_RING_ENDS = 1.56;

/** A cage's drawn atoms as the solid they show, and the linear map that takes a way in that solid to where the drawing puts it. */
export type DrawnSolid = {
  solid: Map<number, Vec3>;
  map: (v: Vec3) => Vec3;
};

/**
 * The solid shown by the drawn places `at` (depth the third) of the atoms of one cage, `bonds` its bonds; `flat` whether an atom is at a
 * double bond. Null where the places have no such measure: all of them on a plane, or a drawing pulled out of any solid's shape.
 */
export function drawnSolid(at: ReadonlyMap<number, Vec3>, bonds: readonly (readonly [number, number])[], flat: (atom: number) => boolean): DrawnSolid | null {
  const near = new Map<number, number[]>([...at.keys()].map((a) => [a, []]));
  for (const [a, b] of bonds) {
    near.get(a)!.push(b);
    near.get(b)!.push(a);
  }
  const way = (a: number, b: number): Vec3 => [0, 1, 2].map((k) => at.get(b)![k] - at.get(a)![k]) as Vec3;
  const bonded = (a: number, b: number) => near.get(a)!.includes(b);
  // (the size of the drawing taken out first: its bonds one long in the mean square)
  const size = Math.sqrt(bonds.reduce((s, [a, b]) => s + way(a, b).reduce((t, x) => t + x * x, 0), 0) / bonds.length);
  if (!(size > 0)) return null;
  const spans: { v: Vec3; long: number }[] = [];
  const span = (a: number, b: number, long: number) => spans.push({ v: way(a, b).map((x) => x / size) as Vec3, long });
  for (const [a, b] of bonds) span(a, b, 1);
  for (const [a, ns] of near) {
    ns.forEach((p, i) => {
      for (const q of ns.slice(i + 1)) {
        if (bonded(p, q)) continue;
        const four = near.get(p)!.some((x) => x !== a && bonded(x, q));
        const five = near.get(p)!.some((x) => x !== a && near.get(x)!.some((y) => y !== a && y !== p && bonded(y, q)));
        span(p, q, four ? FOUR_RING_ENDS : five ? FIVE_RING_ENDS : flat(a) ? TRIGONAL_ENDS : TETRAHEDRAL_ENDS);
      }
    });
  }
  // the form's six numbers: xx, yy, zz, xy, xz, yz
  const row = ([x, y, z]: Vec3) => [x * x, y * y, z * z, 2 * x * y, 2 * x * z, 2 * y * z];
  const m = Array.from({ length: 6 }, () => Array<number>(7).fill(0));
  for (const { v, long } of spans) {
    const r = row(v);
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) m[i][j] += r[i] * r[j];
      m[i][6] += r[i] * long * long;
    }
  }
  const g = solved(m);
  if (!g) return null;
  // its triangular root, which takes a drawn way to the solid's; none where the form is not a measure of length
  const [xx, yy, zz, xy, xz, yz] = g;
  const a = Math.sqrt(xx);
  const [b, c] = [xy / a, xz / a];
  const d = Math.sqrt(yy - b * b);
  const e = (yz - b * c) / d;
  const f = Math.sqrt(zz - c * c - e * e);
  if (![a, d, f].every((x) => x > LEAST)) return null;
  const undo = ([x, y, z]: Vec3): Vec3 => [(a * x + b * y + c * z) / size, (d * y + e * z) / size, (f * z) / size];
  const map = ([x, y, z]: Vec3): Vec3 => {
    const w = z / f;
    const v = (y - e * w) / d;
    return [((x - b * v - c * w) / a) * size, v * size, w * size];
  };
  return { solid: new Map([...at].map(([i, p]) => [i, undo(p)])), map };
}

/** The least a direction of the drawing may be stretched to be one of a solid's: less, and the drawing has no such depth. */
const LEAST = 1e-3;

/** The answer of six equations, each with its right side last; null where they do not have one. */
function solved(rows: number[][]): number[] | null {
  const n = rows.length;
  const m = rows.map((r) => [...r]);
  const most = Math.max(...m.flatMap((r) => r.map(Math.abs)));
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    if (Math.abs(m[i][i]) <= 1e-9 * most) return null;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const k = m[r][i] / m[i][i];
      for (let c = i; c <= n; c++) m[r][c] -= k * m[i][c];
    }
  }
  return m.map((r, i) => r[n] / r[i]);
}
