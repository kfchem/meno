/**
 * Configuration read from atoms' places in space, written once (foundation part 14 D): a centre's sense, a double bond's side, an
 * allene's axis and an odd cumulene's cis or trans, each from where its atoms are, by the geometry of part 4 (./geometry: `signedVolume`,
 * `sideOfLine`, `torsionSense`). Every reader of a configuration from places goes by these, so that two of them cannot read one molecule
 * two ways.
 *
 * **The tolerances** stay what each reader had, each named where it is used (./geometry's table; `FLAT_ALLENE` here): a move, no answer
 * changes. Which atoms and bonds can carry a configuration is each caller's, as today (its candidates passed in).
 */
import { CLEAR_CENTRE, CLEAR_TURN, EXACT, FLAT_VOLUME_3D, LEANS, sideOfLine, signedVolume, torsionSense, volumeSign } from "./geometry";
import { runsOf } from "./runs";
import type { IsomerConfiguration } from "./configuration";
import type { Axial, Cumulated } from "./types";
import * as ownMath from "../../../ownMath";

/** A place in 3D, in ångströms. */
export type Place = readonly [number, number, number];

/** A place as these read it: three numbers, x, y, z. */
type V3 = readonly number[];

/**
 * A centre's sense from places: the sign of the volume its first three neighbours, in the order given, span seen from it (the
 * `Tetrahedral` reading) - 0 where its size is at or under `tolerance` (./geometry's table names each reader's: `EXACT` for the page's
 * mirror and the 3D editor, `HANDED` for settling a molecule's places).
 */
export function senseAt(centre: V3, neighbours: readonly V3[], tolerance = EXACT): 1 | -1 | 0 {
  return volumeSign(neighbours[0], neighbours[1], neighbours[2], centre, tolerance);
}

/**
 * A double bond's side from places: whether `p`, on its end `a`, and `q`, on its end `b`, stand on one side of its line (cis, true) or
 * on opposite sides (trans, false) - none where either lies on it.
 */
export function cisAt(a: V3, b: V3, p: V3, q: V3): boolean | null {
  const side = sideOfLine(a, b, p, q);
  return side > 0 ? true : side < 0 ? false : null;
}

/**
 * Which way a torsion a-b-c-d turns, by the dot product of its two planes' normals, (b-a) x (c-b) and (c-b) x (d-c): positive where `a`
 * and `d` stand on one side (the torsion under 90 degrees either way), negative where on opposite sides, 0 where either plane is none.
 * The same number, worked out in the same order, as Compare bonding's and the reference numbering's readings of a double bond have it.
 */
export function torsionSide(a: V3, b: V3, c: V3, d: V3): number {
  const b1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const b2 = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
  const b3 = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
  const cross = (u: readonly number[], v: readonly number[]) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const [m, n] = [cross(b1, b2), cross(b2, b3)];
  return m[0] * n[0] + m[1] * n[1] + m[2] * n[2];
}

/** `v` from `from`, one long; none where the two are one place. */
function unitFrom(from: V3, v: V3): V3 | null {
  const u = [v[0] - from[0], v[1] - from[1], v[2] - from[2]];
  const d = ownMath.hypotOf(u);
  return d > 0 ? u.map((x) => x / d) : null;
}

/**
 * The volumes a centre's three neighbours span seen from it, or every three of its four, by their directions alone - so that a long bond
 * counts no more than a short one: each in the order given, or, without the first or the third of four, the other way round, so that a
 * tetrahedron's four have one sign. None where one of them stands on the centre.
 */
function volumesAt(centre: V3, neighbours: readonly V3[]): number[] {
  const u = neighbours.map((p) => unitFrom(centre, p));
  if (u.some((x) => !x)) return [];
  const threes = neighbours.length === 3 ? [[0, 1, 2]] : [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]];
  return threes.map(([p, q, r]) => signedVolume(u[p]!, u[q]!, u[r]!));
}

/** The sense that `enough` of a centre's `volumes` show over `CLEAR_CENTRE`, and none of them the other; else 0. */
function senseShown(volumes: readonly number[], enough: number): 1 | -1 | 0 {
  const [one, other] = [1, -1].map((sense) => volumes.filter((v) => v * sense > CLEAR_CENTRE).length);
  return Math.max(one, other) < Math.max(enough, 1) || (one && other) ? 0 : one ? 1 : -1;
}

/**
 * A centre's sense where its places show it clearly, else 0: `senseAt` of its first three neighbours, by their directions, 0 under
 * `CLEAR_CENTRE`. With four neighbours, every three of them must show the same: this refuses a SMILES of the other configuration
 * (ordersFromSmiles), which nothing short of that should. What a molecule in 3D is labelled and drawn with asks less (`plainSenseAt`).
 */
export function clearSenseAt(centre: V3, neighbours: readonly V3[]): 1 | -1 | 0 {
  const volumes = volumesAt(centre, neighbours);
  return senseShown(volumes, volumes.length);
}

/**
 * The same, but of a centre's four threes three are enough, where the fourth does not show the other sense. Beside a small ring one three of
 * a plain centre's is nearly flat - on a cyclopropane's carbon, its two groups and one of its ring's bonds - and the groups over and under
 * it say which way round it is all the same. One whose four all lie to one side of it, as a small cage's may, has no sense that a reader
 * and a writer would agree on. And where one of the four may stand over a flat centre (`over`, their numbers among them), the three others
 * must show the sense by themselves: a hydrogen is most often put there by a program, on the side those three leave, and says no more than
 * they do; a metal stands over the plane of a ring or a double bond that it binds, whose carbons are no centres.
 *
 * `fan`: the centre is one that its rings hold with all four bonds to one side (`fanned`). Its neighbours are then read without it: the way
 * round the four corners they make by their directions, which is the four threes' sum. Moving such a centre in among its neighbours turns
 * none of them round another, so it is the sense of the plain centre it would be.
 */
export function plainSenseAt(centre: V3, neighbours: readonly V3[], over: readonly number[] = [], fan = false): 1 | -1 | 0 {
  const volumes = volumesAt(centre, neighbours);
  // (of the four threes the last leaves the first neighbour out, and so on)
  if (volumes.length === 4 && over.some((k) => Math.abs(volumes[3 - k]) <= CLEAR_CENTRE)) return 0;
  if (fan && volumes.length === 4) return senseShown([volumes.reduce((sum, v) => sum + v, 0)], 1);
  return senseShown(volumes, Math.min(volumes.length, 3));
}

/**
 * Whether one of the four bonds of `c` is in two rings of three or more: a bridgehead of bicyclobutane, or of [1.1.1]propellane. The others lie
 * at 60 degrees to that one, so its rings hold all four to one side of it, or nearly. `of` gives an atom's neighbours; none for one that may
 * stand over a flat centre, a metal's rings with a double bond being no such rings.
 */
export function fanned(c: number, of: (x: number) => readonly number[]): boolean {
  const around = of(c);
  return around.length === 4 && around.some((x) => around.filter((y) => y !== x && of(x).includes(y)).length >= 2);
}

/** The sense the places of a centre that does not show it clearly (`clearSenseAt`) lean to: the sign of its volumes' sum, 0 under `LEANS`. */
export function leaningSenseAt(centre: V3, neighbours: readonly V3[]): 1 | -1 | 0 {
  const sum = volumesAt(centre, neighbours).reduce((s, v) => s + v, 0);
  return Math.abs(sum) <= LEANS ? 0 : sum > 0 ? 1 : -1;
}

/**
 * How `p`, bonded to `a`, and `q`, bonded to `b`, stand about the line from `a` to `b`, where the places show it clearly: on one side of
 * it (`cis`), and which way p-a-b-q turns (`sense`, `torsionSense`'s) - each none where the turn is within `CLEAR_TURN` (or `least`:
 * `LEANS`, for the way one that is not clear leans) of one that has none: a quarter turn, neither cis nor trans; none or half a turn,
 * neither hand. Both none where either lies on the line.
 */
export function clearTurnAt(a: V3, b: V3, p: V3, q: V3, least = CLEAR_TURN): { cis: boolean | null; sense: 1 | -1 | 0 } {
  const [axis, u, w] = [unitFrom(a, b), unitFrom(a, p), unitFrom(b, q)];
  const none = { cis: null, sense: 0 } as const;
  if (!axis || !u || !w) return none;
  const off = (v: V3) => {
    const t = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
    return [v[0] - t * axis[0], v[1] - t * axis[1], v[2] - t * axis[2]];
  };
  const [m, n] = [off(u), off(w)];
  const size = ownMath.hypotOf(m) * ownMath.hypotOf(n);
  // (a group nearly on the line is on no side of it)
  if (Math.min(ownMath.hypotOf(m), ownMath.hypotOf(n)) < CLEAR_CENTRE) return none;
  const cos = (m[0] * n[0] + m[1] * n[1] + m[2] * n[2]) / size;
  const sin = signedVolume(axis, m, n) / size;
  return { cis: Math.abs(cos) < least ? null : cos > 0, sense: Math.abs(sin) < least ? 0 : torsionSense(p, a, b, q) };
}

/** A bond as these read it: its atoms and order. */
type PlacedBond = { a: number; b: number; order: number };

/** Each atom's neighbours, in the order of its bonds, and whether an atom and all of them have a place. */
function placedAround(bonds: readonly PlacedBond[], places: Readonly<Record<number, Place>>) {
  const around = new Map<number, number[]>();
  for (const b of bonds) {
    around.set(b.a, [...(around.get(b.a) ?? []), b.b]);
    around.set(b.b, [...(around.get(b.b) ?? []), b.a]);
  }
  return { around, placed: (x: number) => x in places && (around.get(x) ?? []).every((n) => n in places) };
}

/**
 * The configurations open stereocentres and double bonds have in places
 * made before (a molecule in 3D made from the same drawing: the page's
 * `like`), to be made so again: a centre's by its neighbours in the order
 * of its bonds and the sign of the volume the first three span seen from it
 * (the `Tetrahedral` reading, an implicit H the fourth); a double bond's by
 * an atom bonded to each end, the first other than the other end, and
 * whether the two are on the same side. Only where the atom, or the bond's
 * two, and every atom bonded to them have a place; none where the places
 * are flat (a volume, or a side, under `FLAT_VOLUME_3D`).
 */
export function configuredFrom(
  bonds: readonly PlacedBond[],
  places: Readonly<Record<number, Place>>,
  openAtoms: readonly number[],
  openBonds: readonly number[],
): IsomerConfiguration {
  const { around, placed } = placedAround(bonds, places);
  const centres = openAtoms.flatMap((c) => {
    const ns = around.get(c) ?? [];
    if (ns.length < 3 || !placed(c)) return [];
    const volume = signedVolume(places[ns[0]], places[ns[1]], places[ns[2]], places[c]);
    return Math.abs(volume) < FLAT_VOLUME_3D ? [] : [{ atom: c, neighbours: ns, sense: (volume > 0 ? 1 : -1) as 1 | -1 }];
  });
  const doubles = openBonds.flatMap((i) => {
    const { a, b } = bonds[i];
    if (!placed(a) || !placed(b)) return [];
    const na = (around.get(a) ?? []).find((n) => n !== b);
    const nb = (around.get(b) ?? []).find((n) => n !== a);
    if (na == null || nb == null) return [];
    const side = sideOfLine(places[a], places[b], places[na], places[nb]);
    return Math.abs(side) < FLAT_VOLUME_3D ? [] : [{ bond: i, ends: [na, nb] as [number, number], cis: side > 0 }];
  });
  return { centres, doubles };
}

/**
 * The same, of a molecule in 3D as it came or as it was made: only the configurations its places show clearly (`plainSenseAt`,
 * `clearTurnAt`) - none at a centre whose groups lie nearly in a plane, nor at a double bond whose two ends are turned nearly a right angle,
 * where the last digit of a file's places would say which. (`configuredFrom`'s own bound stays for places Meno makes again from a drawing.)
 * `over`: which atoms may stand over a flat centre, by number: the plain hydrogens and the metals.
 */
export function clearlyConfiguredFrom(bonds: readonly PlacedBond[], places: Readonly<Record<number, Place>>, openAtoms: readonly number[], openBonds: readonly number[], over: readonly boolean[] = []): IsomerConfiguration {
  const { around, placed } = placedAround(bonds, places);
  const { doubles } = configuredFrom(bonds, places, [], openBonds);
  return {
    // (by the sense its four show together: the first three may be the flat ones, whose own sign is nothing)
    centres: openAtoms.flatMap((c) => {
      const ns = around.get(c) ?? [];
      const sense = ns.length < 3 || !placed(c) ? 0 : plainSenseAt(places[c], ns.map((n) => places[n]), ns.flatMap((n, k) => (over[n] ? [k] : [])), fanned(c, (x) => (over[x] ? [] : (around.get(x) ?? []))));
      return sense ? [{ atom: c, neighbours: ns, sense }] : [];
    }),
    doubles: doubles.filter(({ bond: i, ends: [p, q] }) => clearTurnAt(places[bonds[i].a], places[bonds[i].b], places[p], places[q]).cis != null),
  };
}

/**
 * How near flat an allene in 3D is taken to have no hand: its two ends' groups turned about the run by less than this sine of the angle
 * from one plane - within a sixth of a half turn of none or of half a turn - as an odd run turned within the same of a quarter turn has no
 * cis or trans (`runsFrom3d`). The hand changes where the two ends' planes are one, so there the sign of a torsion is noise; an open-chain
 * allene is square, and an allene bent and twisted by a small ring stays well clear of the bound, while a geometry this near flat lies far
 * up the allene's own barrier to turning into its mirror image: what is found there is a bad geometry, not either hand.
 */
export const FLAT_ALLENE = 0.5;

/**
 * Each run of cumulated double bonds whose ends have two other neighbours
 * each, read from the places: an allene's axis (an even number of double
 * bonds) by the sign of the torsion from a group at one end to one at the
 * other, an odd cumulene's cis or trans by whether those two stand on one
 * side of the run; none where they are in line, or square (flat or
 * twisted half way, as no such run is). Each with the first double bond of
 * its run, to be shown on. An allene left with no hand for being flat is
 * listed apart (`flat`), with the bond it would be shown on: it is an axis
 * whose places give it no sense, as a centre whose groups lie flat; and an
 * odd cumulene left with no cis or trans for being square (`turned`). A run
 * goes on through an atom bonded by its two double bonds alone that they
 * leave with no lone pair, as the drawing's and the SMILES's runs do
 * (./runs, `linearMiddle`): an N with no charge
 * between two double bonds, or an S, is no allene's middle, whatever its
 * places. A biaryl's axis is not read: every biaryl is twisted in 3D,
 * whether or not its turn is held.
 */
export function runsFrom3d(
  around: readonly number[][],
  bonds: readonly { a1: number; a2: number; order: number }[],
  places: Readonly<Record<number, Place>>,
  atoms: readonly { el: string; charge?: number; hs?: number }[],
): {
  axes: Axial[];
  cumulated: Cumulated[];
  shownOn: { axes: number[]; cumulated: number[] };
  flat: { atoms: [number, number]; refs: [number, number]; shownOn: number }[];
  turned: { atoms: [number, number]; refs: [number, number]; shownOn: number }[];
} {
  const orderOf = new Map(bonds.map((b, i) => [b.a1 < b.a2 ? `${b.a1},${b.a2}` : `${b.a2},${b.a1}`, i]));
  const bondOf = (a: number, b: number) => orderOf.get(a < b ? `${a},${b}` : `${b},${a}`);
  const order = (a: number, b: number) => bonds[bondOf(a, b) ?? -1]?.order ?? 0;
  // (its runs of cumulated double bonds: ./runs - through an atom its two double bonds alone leave with no lone pair, the reader's rule)
  const runs = runsOf({ atoms, bonds: bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) }, "linear");
  const { middle } = runs;
  const out = {
    axes: [] as Axial[],
    cumulated: [] as Cumulated[],
    shownOn: { axes: [] as number[], cumulated: [] as number[] },
    flat: [] as { atoms: [number, number]; refs: [number, number]; shownOn: number }[],
    turned: [] as { atoms: [number, number]; refs: [number, number]; shownOn: number }[],
  };
  around.forEach((_, i) => {
    if (middle(i)) return;
    for (const m of around[i]) {
      if (order(i, m) !== 2 || !middle(m)) continue;
      const run = runs.from(i, m);
      const j = run[run.length - 1];
      if (j < i) continue;
      const near = around[i].filter((n) => n !== run[1]);
      const far = around[j].filter((n) => n !== run[run.length - 2]);
      // (one of an end's two may be a hydrogen counted on it, no atom of its own)
      if (!near.length || !far.length || near.length + (atoms[i].hs ?? 0) !== 2 || far.length + (atoms[j].hs ?? 0) !== 2) continue;
      const [p, q] = [Math.min(...near), Math.min(...far)];
      if ([p, i, j, q].some((x) => !places[x])) continue;
      const [P, I, J, Q] = [places[p], places[i], places[j], places[q]];
      const first = bondOf(i, m)!;
      // (each end's group off the run's line)
      const axis = [J[0] - I[0], J[1] - I[1], J[2] - I[2]];
      const off = (X: Place, from: Place) => {
        const v = [X[0] - from[0], X[1] - from[1], X[2] - from[2]];
        const t = (v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2]) / (ownMath.sq(axis[0]) + ownMath.sq(axis[1]) + ownMath.sq(axis[2]) || 1);
        return [v[0] - t * axis[0], v[1] - t * axis[1], v[2] - t * axis[2]];
      };
      const [u, w] = [off(P, I), off(Q, J)];
      const dot = u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
      if (run.length % 2 === 1) {
        // (an allene's ends' planes one plane - its groups' turn about the run near none or half a turn: no hand, as an odd run
        //  twisted near a quarter turn has no cis or trans)
        const cross = ownMath.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
        const flat = cross < FLAT_ALLENE * ownMath.hypotOf(u) * ownMath.hypotOf(w);
        const sense = flat ? 0 : torsionSense(P, I, J, Q);
        if (sense) {
          out.axes.push({ atoms: [i, j], refs: [p, q], sense });
          out.shownOn.axes.push(first);
        } else if (flat) out.flat.push({ atoms: [i, j], refs: [p, q], shownOn: first });
        continue;
      }
      // (the two groups on the same side of the run: cis)
      if (Math.abs(dot) < 0.5 * ownMath.hypotOf(u) * ownMath.hypotOf(w)) {
        out.turned.push({ atoms: [i, j], refs: [p, q], shownOn: first });
        continue;
      }
      out.cumulated.push({ atoms: [i, j], refs: [p, q], cis: dot > 0 });
      out.shownOn.cumulated.push(first);
    }
  });
  return out;
}
