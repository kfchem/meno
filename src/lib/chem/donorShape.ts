/**
 * How the donors about an atom stand in 3D - a metal's, or those of a main-group atom of five or six bonds -, and whether they stand alike
 * about two such atoms whose donors are each other's partners (./pairedUnits): cis and trans, fac and mer, another axial pair, another shape.
 *
 * - **A donor's place** is its direction. Donors bonded to each other - an alkene's two carbons, a cyclopentadienyl's five - are one, in the
 *   middle of them.
 * - **The ideal shapes** of two to six donors are those the polyhedral symbols of coordination compounds name (Nomenclature of Inorganic
 *   Chemistry, IUPAC Recommendations 2005, IR-9.3.2): tetrahedron, square and seesaw; trigonal bipyramid and square pyramid; octahedron and
 *   trigonal prism; and of fewer, a line and a bend, a flat triangle, a T and a pyramid. Each with its donors in every order that is another
 *   arrangement.
 * - **What is read** of an atom's donors is the arrangement whose angles at the atom theirs come nearest, by the root of the mean square of
 *   what they differ by, and every other that is about as near (`AS_NEAR`): half-way between two, they are of both. Further than `TOO_FAR`
 *   from all of them they are of none, and so are more than six.
 *
 * Pure.
 */

/** Two atoms' donors stand alike where no angle between two of them differs by more, in degrees, whatever shape they have: half of what a cis angle opened to 115 is short of a trans one closed to 135, and an ideal arrangement's differ from another's by 60 or 90, but for the two of five donors (32) and those of six (54). */
const ALIKE_ANGLES = 30;
/** Further than this from every ideal arrangement, in degrees, the donors are of none: measured, with every donor thrown from its ideal place, those thrown by up to 15 are never read as another arrangement than their own, those by up to 20 in 1 to 33 of 2000, by the shape. */
const TOO_FAR = 20;
/** An arrangement no more than this further off than the nearest, in degrees, is as near. */
const AS_NEAR = 4;
/** The least a triple of donors' directions must span to say which way round they go: three of a tetrahedron's corners span 0.77, of an octahedron's 1, three in one plane with the atom nought. */
const ONE_WAY_ROUND = 0.5;

type Direction = readonly [number, number, number];

const rad = Math.PI / 180;
/** A direction by its angle from the z axis and round it, in degrees. */
const toward = (from: number, round: number): Direction => [Math.sin(from * rad) * Math.cos(round * rad), Math.sin(from * rad) * Math.sin(round * rad), Math.cos(from * rad)];
const TETRAHEDRAL = (Math.acos(-1 / 3) * 180) / Math.PI;
/** From a trigonal prism's axis to its corners, its edges all as long. */
const PRISM = (Math.atan2(1, Math.sqrt(3) / 2) * 180) / Math.PI;

/** The ideal shapes, by the number of donors. A square pyramid's base stands off the atom by 100 degrees from its apex: they lie between 90, an octahedron that lacks one, and about 110. */
const SHAPES: Record<number, Direction[][]> = {
  2: [[toward(0, 0), toward(180, 0)], [toward(0, 0), toward(TETRAHEDRAL, 0)]],
  3: [
    [0, 120, 240].map((round) => toward(90, round)),
    [toward(0, 0), toward(180, 0), toward(90, 0)],
    [toward(0, 0), toward(TETRAHEDRAL, 0), toward(TETRAHEDRAL, 120)],
  ],
  4: [
    [toward(0, 0), ...[0, 120, 240].map((round) => toward(TETRAHEDRAL, round))],
    [0, 90, 180, 270].map((round) => toward(90, round)),
    [toward(0, 0), toward(180, 0), toward(90, 0), toward(90, 120)],
  ],
  5: [
    [toward(0, 0), toward(180, 0), ...[0, 120, 240].map((round) => toward(90, round))],
    [toward(0, 0), ...[0, 90, 180, 270].map((round) => toward(100, round))],
  ],
  6: [
    [toward(0, 0), toward(180, 0), ...[0, 90, 180, 270].map((round) => toward(90, round))],
    [0, 120, 240].flatMap((round) => [toward(PRISM, round), toward(180 - PRISM, round)]),
  ],
};

const angleBetween = (a: Direction, b: Direction) => (Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180) / Math.PI;
/** The angles between some directions, by rows: each with each. */
const anglesOf = (ds: readonly Direction[]) => Float64Array.from(ds.flatMap((a) => ds.map((b) => (a === b ? 0 : angleBetween(a, b)))));

const arrangements = new Map<number, Float64Array[]>();

/** Every arrangement of so many donors: each ideal shape with its donors in every order that gives other angles, as those angles. */
function arrangementsOf(n: number): Float64Array[] {
  const known = arrangements.get(n);
  if (known || !SHAPES[n]) return known ?? [];
  const orders: number[][] = [[]];
  for (let k = 0; k < n; k++) orders.push(...orders.splice(0).flatMap((o) => Array.from({ length: n }, (_, x) => x).flatMap((x) => (o.includes(x) ? [] : [[...o, x]]))));
  const out = new Map<string, Float64Array>();
  for (const shape of SHAPES[n]) {
    const angles = anglesOf(shape);
    for (const order of orders) {
      const its = Float64Array.from(order.flatMap((i) => order.map((j) => angles[i * n + j])));
      const key = Array.from(its, (x) => x.toFixed(1)).join(" ");
      if (!out.has(key)) out.set(key, its);
    }
  }
  const all = [...out.values()];
  arrangements.set(n, all);
  return all;
}

/** How the donors about an atom stand: `site`, by a donor's number, which of the directions is its; the directions and the angles between them; and the arrangements they are of, as the angles of each - none where they are of none. */
export type Standing = { site: ReadonlyMap<number, number>; ways: Direction[]; angles: Float64Array; like: Float64Array[] };

/** What stands about an atom at `centre`: its donors, by any numbers, each its place; `together`, whether two of them are bonded to each other and count as one. Null where a donor has no direction, or there are fewer than two. */
export function standingOf(centre: readonly number[], donors: readonly { at: readonly number[]; id: number }[], together: (a: number, b: number) => boolean): Standing | null {
  const groups: number[][] = [];
  donors.forEach((d, k) => {
    const joined = groups.filter((g) => g.some((j) => together(donors[j].id, d.id)));
    const rest = groups.filter((g) => !joined.includes(g));
    groups.splice(0, groups.length, ...rest, [...joined.flat(), k]);
  });
  groups.sort((a, b) => Math.min(...a) - Math.min(...b));
  const ways = groups.map((g): Direction => {
    const v = [0, 1, 2].map((x) => g.reduce((s, k) => s + donors[k].at[x], 0) / g.length - centre[x]);
    const l = Math.hypot(...v);
    return [v[0] / l, v[1] / l, v[2] / l];
  });
  const n = ways.length;
  if (n < 2 || ways.some((w) => !w.every(Number.isFinite))) return null;
  const angles = anglesOf(ways);
  const off = arrangementsOf(n).map((like) => {
    let sum = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) sum += (like[i * n + j] - angles[i * n + j]) ** 2;
    return { like, off: Math.sqrt((2 * sum) / (n * (n - 1))) };
  });
  const least = Math.min(...off.map((x) => x.off));
  const like = least > TOO_FAR ? [] : off.filter((x) => x.off <= least + AS_NEAR).map((x) => x.like);
  return { site: new Map(groups.flatMap((g, k) => g.map((j) => [donors[j].id, k] as const))), ways, angles, like };
}

/** Two donors of an ideal arrangement stand across from each other: an octahedron's at 180 degrees, a square pyramid's at 160. */
const ACROSS = 150;

/** What two atoms' donors, `pairs` of them each other's partners, are to each other: alike; alike but the other way round, as the two hands of a chelate's three rings are; otherwise arranged; or not to be told, one of them being of no arrangement. */
export type StandingAlike = "alike" | "other hand" | "otherwise" | "not told";

/** How the donors of one atom stand beside those of another, by the ones that are partners. */
export function standAlike(a: Standing, b: Standing, pairs: readonly (readonly [number, number])[]): StandingAlike {
  const partner = new Map<number, number>();
  for (const [i, j] of pairs) {
    const [s, t] = [a.site.get(i), b.site.get(j)];
    if (s === undefined || t === undefined) continue;
    // (donors that are one in the one and not in the other)
    if (partner.has(s) ? partner.get(s) !== t : [...partner.values()].includes(t)) return "not told";
    partner.set(s, t);
  }
  const both = [...partner];
  const [n, m] = [a.ways.length, b.ways.length];
  const every = (holds: (i: number, j: number) => boolean) => both.every(([s, t], k) => both.slice(0, k).every(([u, v]) => holds(s * n + u, t * m + v)));
  if (!every((i, j) => Math.abs(a.angles[i] - b.angles[j]) <= ALIKE_ANGLES)) {
    if (!a.like.length || !b.like.length) return "not told";
    // (all of the donors of both: the same arrangement; else which of those paired are across from each other)
    const whole = both.length === n && both.length === m;
    const one = (p: Float64Array, q: Float64Array) => every((i, j) => (whole ? Math.abs(p[i] - q[j]) < 1 : p[i] >= ACROSS === q[j] >= ACROSS));
    if (!a.like.some((p) => b.like.some((q) => one(p, q)))) return "otherwise";
  }
  // (which way round: by every three of them that say it in both)
  const span = (w: readonly Direction[], i: number, j: number, k: number) =>
    w[i][0] * (w[j][1] * w[k][2] - w[j][2] * w[k][1]) - w[i][1] * (w[j][0] * w[k][2] - w[j][2] * w[k][0]) + w[i][2] * (w[j][0] * w[k][1] - w[j][1] * w[k][0]);
  let same = 0;
  for (let x = 0; x < both.length; x++)
    for (let y = 0; y < x; y++)
      for (let z = 0; z < y; z++) {
        const [u, v] = [span(a.ways, both[x][0], both[y][0], both[z][0]), span(b.ways, both[x][1], both[y][1], both[z][1])];
        if (Math.abs(u) >= ONE_WAY_ROUND && Math.abs(v) >= ONE_WAY_ROUND) same += u * v;
      }
  return same < 0 ? "other hand" : "alike";
}
