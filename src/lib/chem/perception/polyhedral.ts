/**
 * How the donors about a centre of five or six stand, whole: which donor is at which corner of the shape, so that the two mirror images
 * of an octahedron - Lambda and Delta [Co(en)3]3+ - and the axial and equatorial places of a trigonal bipyramid are told apart. The one
 * form of it, for identity, a SMILES's marks and places in 3D alike.
 *
 * The shapes are named by their polyhedral symbols (Nomenclature of Inorganic Chemistry, IUPAC Recommendations 2005, IR-9.3.2): OC-6 an
 * octahedron, TBPY-5 a trigonal bipyramid, SPY-5 a square pyramid. The donors stand in the order of its corners (`CORNERS`); two such
 * orders are one arrangement exactly where a rotation of the shape takes the one to the other, and the mirror image is the order a
 * reflection gives. So n donors all different stand in n!/rotations ways: 30 in an octahedron, 20 in a trigonal bipyramid, 30 in a square
 * pyramid - of the first two as many as the SMILES specification has marks for.
 *
 * A square of four has no hand: which donors lie across from each other says it whole, and stays what is held of it (lib/layout/perceive
 * `Arranged`), as it is of an octahedron whose hand nobody has stated.
 *
 * Pure.
 */

/** A shape by its polyhedral symbol. */
export type Shape = "OC-6" | "TBPY-5" | "SPY-5";

/**
 * A centre's donors, by atom, in the order of the shape's corners. OC-6: the first two an axis, the other four round it, anticlockwise
 * seen from the first. TBPY-5: the first two the axis, the other three round it, anticlockwise seen from the first. SPY-5: the first the
 * apex, the other four the base, anticlockwise seen from the apex.
 */
export type Polyhedral = { metal: number; shape: Shape; sites: readonly number[] };

/** A shape's corners: two rotations that make all the others; a reflection; and which corners lie across from each other - each an order of the corners, by the corner each place then takes. */
const CORNERS: Record<Shape, { turns: readonly (readonly number[])[]; mirror: readonly number[]; across: readonly (readonly [number, number])[] }> = {
  "OC-6": { turns: [[0, 1, 3, 4, 5, 2], [3, 5, 2, 1, 4, 0]], mirror: [0, 1, 2, 5, 4, 3], across: [[0, 1], [2, 4], [3, 5]] },
  "TBPY-5": { turns: [[0, 1, 3, 4, 2], [1, 0, 2, 4, 3]], mirror: [0, 1, 2, 4, 3], across: [[0, 1]] },
  "SPY-5": { turns: [[0, 2, 3, 4, 1]], mirror: [0, 1, 4, 3, 2], across: [[1, 3], [2, 4]] },
};

/** Whether what a file holds names one of the shapes. */
export const isShape = (v: unknown): v is Shape => typeof v === "string" && Object.keys(CORNERS).includes(v);

/** How many donors a shape has. */
export const donorsOf = (shape: Shape): number => CORNERS[shape].mirror.length;

const rotations = new Map<Shape, readonly (readonly number[])[]>();
/** Every rotation of a shape onto itself, as an order of its corners: 24 of an octahedron, 6 of a trigonal bipyramid, 4 of a square pyramid. */
export function rotationsOf(shape: Shape): readonly (readonly number[])[] {
  const known = rotations.get(shape);
  if (known) return known;
  const all = [CORNERS[shape].mirror.map((_, i) => i)];
  const seen = new Set([all[0].join()]);
  for (let k = 0; k < all.length; k++)
    for (const t of CORNERS[shape].turns) {
      const next = t.map((i) => all[k][i]);
      if (seen.has(next.join())) continue;
      seen.add(next.join());
      all.push(next);
    }
  rotations.set(shape, all);
  return all;
}

/**
 * `at`, a number for each corner of `shape`, as the least of the orders its rotations give: the same for two arrangements a rotation takes
 * onto each other, and for no others - as a centre's parity is for four groups. Donors' ranks give the arrangement as far as they part.
 */
export function leastTurned(shape: Shape, at: readonly number[]): number[] {
  let best: readonly number[] | null = null;
  for (const turn of rotationsOf(shape)) {
    let k = 0;
    if (best) while (k < turn.length && at[turn[k]] === at[best[k]]) k++;
    if (!best || (k < turn.length && at[turn[k]] < at[best[k]])) best = turn;
  }
  return best!.map((i) => at[i]);
}

/** The mirror image of an arrangement. */
export const mirrored = (p: Polyhedral): Polyhedral => ({ ...p, sites: CORNERS[p.shape].mirror.map((i) => p.sites[i]) });

/** The donors across from each other in it, each pair lower first: an octahedron's three, a trigonal bipyramid's axis, a square pyramid's base. */
export const acrossIn = (p: Polyhedral): [number, number][] => CORNERS[p.shape].across.map(([i, j]) => [Math.min(p.sites[i], p.sites[j]), Math.max(p.sites[i], p.sites[j])]);

/** An octahedron whose three `pairs` of donors lie across from each other, in one of its two hands: the other is its mirror image (`mirrored`). */
export const octahedronOf = (metal: number, [[a, b], [p, q], [r, s]]: readonly (readonly [number, number])[]): Polyhedral => ({ metal, shape: "OC-6", sites: [a, b, p, r, q, s] });

const orders = new Map<Shape, readonly (readonly number[])[]>();
/** Every arrangement of the donors of `p` in its shape, each once: 30, 20 or 30, by what the shape is. */
export function arrangementsIn(p: Polyhedral): Polyhedral[] {
  let all = orders.get(p.shape);
  if (!all) {
    let grown: number[][] = [[]];
    const n = donorsOf(p.shape);
    for (let k = 0; k < n; k++) grown = grown.flatMap((o) => Array.from({ length: n }, (_, x) => x).flatMap((x) => (o.includes(x) ? [] : [[...o, x]])));
    all = grown.filter((o) => leastTurned(p.shape, o).every((x, i) => x === o[i]));
    orders.set(p.shape, all);
  }
  return all.map((o) => ({ ...p, sites: o.map((i) => p.sites[i]) }));
}

/** The arrangement with its atoms numbered by `at`; null where one of them is no atom any more. */
export function renumbered(p: Polyhedral, at: (atom: number) => number | undefined): Polyhedral | null {
  const metal = at(p.metal);
  const sites = p.sites.map(at);
  return metal == null || sites.some((s) => s == null) ? null : { metal, shape: p.shape, sites: sites as number[] };
}

/** What the arrangement `now` is to `was`, its atoms by the same numbers: the same, its mirror image, or another - of other donors, or in another shape, too. */
export function comparedTo(was: Omit<Polyhedral, "metal">, now: Omit<Polyhedral, "metal">): "same" | "mirror image" | "another" {
  const as = (x: Omit<Polyhedral, "metal">) => `${x.shape}:${leastTurned(x.shape, x.sites).join()}`;
  return as(now) === as(was) ? "same" : as(mirrored({ metal: -1, ...now })) === as(was) ? "mirror image" : "another";
}
