/**
 * The way round of a row of fused rings, and of two ring systems on one bond (rule 5; docs/LAYOUT-2D.md, *Reading order*).
 *
 * A row: a ring system of three rings or more, each of eight atoms or fewer, fused and not bridged, with no metal in it - a
 * phenanthrene's, a terpenoid's, a steroid's. It is laid more or less level, its extra rings toward the right and the top (GR-3.4.2):
 * the line through its ring centres, their long axis, rises to the right or lies level, never falls. A system whose centres have no
 * long axis - three rings round one atom, coronene's seven - has nothing to lie so, and is no row.
 *
 * Two ring systems on one bond, the only two of their piece (the core's `ringPairsOf`): the principal one (GR-3.4.1) lies at the lower
 * left of the other (GR-3.4.3) - its middle to the left of the other's, and not above it - nicotine's pyridine at the lower left of its
 * pyrrolidine. Only where the principal one is a lone ring, and neither ring is drawn as a sugar's: a system of fused rings is laid by
 * its own rules first, what hangs from it after, and a sugar's ring by its own.
 *
 * A lone six-ring that is its piece's parent, with groups on two of its atoms opposite each other (the core's `ringAxesOf`): it stands on
 * that axis, upright, the end the core puts on top above the other, and the ring atom whose group is the principal one to the right of
 * the axis - menthol with its methyl on top, its isopropyl below and its OH to the right; shikimic acid with its carboxyl on top. Not a
 * ring drawn as a sugar's: that lies by its own rules.
 *
 * Rows and pairs are read on the drawing by the measure, weighing nothing (`LayoutMetrics.rowRise`, `systemsOrder`); all three are asked
 * by the layout of each way of drawing a piece: of ways alike in what the higher rules judge, the one that breaches these least is taken
 * (`rowsLaid`).
 */
import type { Grown } from "./assemble";
import type { Point } from "./geometry";
import { isMetal, type Molecule } from "./perceive";
import { MACROCYCLE } from "./ringSystem";
import { sharesThreeAtoms } from "../chem/perception/rings";
import type { RingPair } from "../chem/perception/ringPairs";
import type { RingAxis } from "../chem/perception/ringAxis";
import * as ownMath from "../ownMath";

/** How far a row's axis may fall off level, in degrees, and the row still lie level: half the lattice's turn of 30. */
export const ROW_LEVEL = 15;

/** How far off level, in degrees, a row's axis stands rather than falls: within half the lattice's turn of upright. */
export const ROW_STANDS = 75;

/** How round a row's centres may be - the lesser spread of them over the greater - and still have a long axis: a ring wider than long has none. */
export const ROW_LONG = 0.5;

/** How far, in bond lengths, the principal ring's middle must be to the left of the other's: a quarter of a bond, as a class statement reads left. */
const LEFT_BY = 0.25;

/** How far, in bond lengths, its middle may be above the other's and still be not above it. */
const ABOVE_BY = 0.25;

/** The middle of a ring, its atoms where `at` puts them. */
export function middleOf(ring: readonly number[], at: (a: number) => Point): Point {
  let x = 0;
  let y = 0;
  for (const a of ring) {
    const p = at(a);
    x += p.x;
    y += p.y;
  }
  return { x: x / ring.length, y: y / ring.length };
}

/**
 * The long axis of points, in degrees from level, -90 to 90, the page's y up; null where they are near round (`ROW_LONG`): the
 * direction their spread is greatest, as `axisTilt` reads a drawing's.
 */
export function longAxis(points: readonly Point[]): number | null {
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.x - mx) * (p.x - mx);
    syy += (p.y - my) * (p.y - my);
    sxy += (p.x - mx) * (p.y - my);
  }
  const half = (sxx + syy) / 2;
  const apart = (sxx - syy) / 2;
  const off = Math.sqrt(apart * apart + sxy * sxy);
  if (half + off <= 0 || (half - off) / (half + off) > ROW_LONG) return null;
  return (0.5 * ownMath.atan2(2 * sxy, sxx - syy) * 180) / Math.PI;
}

/** Whether a row falls to the right: its long axis more than `ROW_LEVEL` below level, and not standing. */
export function rowFalls(centres: readonly Point[]): boolean {
  const t = longAxis(centres);
  return t != null && t < -ROW_LEVEL && t > -ROW_STANDS;
}

/** Whether a principal ring's middle lies at the lower left of the other's: to its left, and not above it - `L` the drawing's bond length. */
export function lowerLeft(principal: Point, other: Point, L = 1): boolean {
  return principal.x < other.x - LEFT_BY * L && principal.y <= other.y + ABOVE_BY * L;
}

/**
 * Of ring systems, each given as its rings (each ring's atoms in order round), the rows: three rings or more, each of eight atoms
 * or fewer, no two sharing three atoms (a bridge), and none with a metal in it.
 */
export function rowsAmong(systems: readonly (readonly (readonly number[])[])[], metal: (a: number) => boolean): (readonly number[])[][] {
  return systems
    .filter(
      (rings) =>
        rings.length >= 3 &&
        rings.every((r) => r.length <= 8 && !r.some(metal)) &&
        rings.every((r, i) => rings.every((q, j) => j <= i || !sharesThreeAtoms(r, q))),
    )
    .map((rings) => [...rings]);
}

/** A ring system's pair (`RingRows.pairs`): the principal ring and the other, by their atoms. */
export type JudgedPair = { readonly principal: readonly number[]; readonly other: readonly number[] };

/** A drawing's rows, its pairs of ring systems on one bond that are judged, by their rings' atoms, and its lone rings' axes: what the way round reads. */
export type RingRows = {
  readonly rows: readonly (readonly (readonly number[])[])[];
  readonly pairs: readonly JudgedPair[];
  readonly axes: readonly RingAxis[];
};

/**
 * The rows and the judged pairs (`RingRows`) of ring systems, each given as its rings, from the core's pairs on one bond (`ringPairsOf`,
 * by the systems' indices here): a pair only where its principal one is a lone ring and neither ring is drawn as a sugar's, nor has a
 * metal in it. Neither in a piece with a macrocycle (`onMacrocycle`, by an atom of it): such a piece lies as the macrocycle's own
 * drawing sets it. And the core's lone rings' axes (`ringAxesOf`), but for a ring drawn as a sugar's.
 */
export function ringRowsOf(
  systems: readonly (readonly (readonly number[])[])[],
  pairs: readonly RingPair[],
  sugar: (ring: readonly number[]) => boolean,
  metal: (a: number) => boolean,
  onMacrocycle: (a: number) => boolean,
  axes: readonly RingAxis[] = [],
): RingRows {
  const judged = pairs.filter(
    (p) =>
      systems[p.principal].length === 1 &&
      !onMacrocycle(systems[p.principal][0][0]) &&
      [p.principal, p.other].every((k) => systems[k].every((r) => !sugar(r) && !r.some(metal))),
  );
  return {
    rows: rowsAmong(systems, metal).filter((rings) => !onMacrocycle(rings[0][0])),
    pairs: judged.map((p) => ({ principal: systems[p.principal][0], other: systems[p.other][0] })),
    axes: axes.filter((x) => !sugar(x.ring)),
  };
}

/** A piece's rows and its pair (`RingRows`), as the layout reads them of the molecule: its rings, and the core's pairs. */
export function ringRowsIn(mol: Molecule, piece: readonly number[]): RingRows {
  const here = new Set(piece);
  const large = piece.some((v) => mol.ringsOf[v].some((r) => mol.rings[r].length >= MACROCYCLE));
  const all = ringRowsOf(
    mol.systems.map((s) => s.rings.map((r) => mol.rings[r])),
    mol.ringPairs,
    (ring) => mol.sugarRings.some((s) => s.atoms.length === ring.length && s.atoms.every((a) => ring.includes(a))),
    (a) => isMetal(mol.el[a]),
    (a) => large && here.has(a),
    mol.ringAxes,
  );
  return {
    rows: all.rows.filter((rings) => here.has(rings[0][0])),
    pairs: all.pairs.filter((p) => here.has(p.principal[0])),
    axes: all.axes.filter((x) => here.has(x.ring[0])),
  };
}

/** How many of a piece's rows fall to the right (`rowFalls`), its atoms where `at` puts them. */
export function rowsFalling(rows: RingRows["rows"], at: (a: number) => Point): number {
  return rows.filter((rings) => rowFalls(rings.map((r) => middleOf(r, at)))).length;
}

/** How many of the pairs are out of order: the principal ring not at the lower left of the other (`lowerLeft`). */
export function pairsOutOfOrder(pairs: RingRows["pairs"], at: (a: number) => Point, L = 1): number {
  return pairs.filter((p) => !lowerLeft(middleOf(p.principal, at), middleOf(p.other, at), L)).length;
}

/** Whether a lone ring's axis stands upright: within `ROW_LEVEL` of it, half the lattice's turn - its ends where `at` puts them. */
export function standsUpright(axis: RingAxis, at: (a: number) => Point): boolean {
  const [p, q] = axis.ends.map(at);
  const t = Math.abs((ownMath.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI);
  return Math.abs(t - 90) <= ROW_LEVEL;
}

/**
 * How far a lone ring stands from as it is ruled, its atoms where `at` puts them and `L` the drawing's bond length: 4 where its axis does
 * not stand upright (`standsUpright`); 2 where the end on top is not above the other by a quarter of a bond, where one is to be; 1 where
 * the ring atom whose group is the principal one is not to the right of the axis's middle by a quarter of a bond, where there is one -
 * each outweighing all after it.
 */
export function axisBreaches(axis: RingAxis, at: (a: number) => Point, L = 1): number {
  const [p, q] = axis.ends.map(at);
  const top = axis.top == null || p.y > q.y + ABOVE_BY * L ? 0 : 2;
  const right = axis.right == null || at(axis.right).x > (p.x + q.x) / 2 + LEFT_BY * L ? 0 : 1;
  return (standsUpright(axis, at) ? 0 : 4) + top + right;
}

/** How many breaches of the way round a drawing of a piece has: its rows falling, its pair out of order, and how far its lone ring stands from as ruled. */
export function wayRoundBreaches(rows: RingRows, pos: Grown): number {
  const at = (a: number) => pos.get(a)!;
  return rowsFalling(rows.rows, at) + pairsOutOfOrder(rows.pairs, at) + rows.axes.reduce((s, x) => s + axisBreaches(x, at), 0);
}

/** Whether a piece has anything the way round judges: a row, a pair, a lone ring's axis. */
const judged = (rows: RingRows) => rows.rows.length > 0 || rows.pairs.length > 0 || rows.axes.length > 0;

/** Of drawings of a piece, those with the fewest breaches of the way round, in the order given: all of them, where they are alike. */
export function rowsLaid<T extends { pos: Grown }>(rows: RingRows, drawings: T[]): T[] {
  if (!judged(rows)) return drawings;
  const breaches = drawings.map((c) => wayRoundBreaches(rows, c.pos));
  const least = Math.min(...breaches);
  return breaches.every((b) => b === least) ? drawings : drawings.filter((_, i) => breaches[i] === least);
}

/**
 * The first `n` of drawings in order, and the first of the rest with the fewest breaches of the way round where none of those has as
 * few: what is carried on to be set right, so that a drawing that lies the right way round is still there to be chosen at the end.
 */
export function firstAndLaid<T extends { pos: Grown }>(rows: RingRows, drawings: T[], n: number): T[] {
  const first = drawings.slice(0, n);
  if (!judged(rows) || first.length === drawings.length) return first;
  const breaches = drawings.map((c) => wayRoundBreaches(rows, c.pos));
  const least = Math.min(...breaches);
  if (breaches.slice(0, n).some((b) => b === least)) return first;
  return [...first, drawings[breaches.indexOf(least)]];
}
