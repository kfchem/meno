/**
 * What no force field holds: that a molecule brought to its lowest energy is still the stereoisomer it was. A field has no term that tells
 * a centre from its mirror image, and none across the two double bonds of an allene, whose ends it lets turn into one plane. So the
 * configurations are read before and after by Meno's own reading of a molecule in 3D (../cip/in3d `configuredIn3d`), and each that is
 * not as it was asked is named.
 */
import { configuredIn3d, type In3d } from "../cip/in3d";
import type { IsomerConfiguration } from "../perception/stereo/configuration";
import { parity } from "../perception/stereo/geometry";

export type Unit = "centre" | "double bond" | "allene" | "cumulene";
/** One that is not as asked: its atom, or the two ends of its double bonds, and what its places show: the `other` way, or `neither` clearly. */
export type Changed = { unit: Unit; atoms: readonly number[]; now: "other" | "neither" };

/** The configurations the places of `m` show clearly: what is asked where nothing else is said. */
export function shownBy(m: In3d): IsomerConfiguration {
  const { input } = configuredIn3d(m);
  return {
    centres: input.atoms.flatMap(({ tetra }, atom) => (tetra ? [{ atom, neighbours: [...tetra.neighbours], sense: tetra.volume }] : [])),
    doubles: input.bonds.flatMap(({ stereo }, bond) => (stereo ? [{ bond, ends: [stereo.refs[0], stereo.refs[1]] as [number, number], cis: stereo.cis }] : [])),
    axes: (input.axes ?? []).map((x) => ({ atoms: [...x.atoms], refs: [...x.refs], sense: x.sense })),
    cumulated: (input.cumulated ?? []).map((x) => ({ atoms: [...x.atoms], refs: [...x.refs], cis: x.cis })),
  };
}

/** Each configuration asked of `m` that its places do not show, whichever of an end's two groups, and in whichever order, it was asked by. */
export function changedFrom(asked: IsomerConfiguration, m: In3d): Changed[] {
  const now = new Map(waysOf(shownBy(m), m).map((w) => [w.key, w.way]));
  return waysOf(asked, m).flatMap(({ key, unit, atoms, way }) => (now.get(key) === way ? [] : [{ unit, atoms, now: now.has(key) ? ("other" as const) : ("neither" as const) }]));
}

/** Each configuration as one of two ways, told by the lowest atoms it could be told by. */
function waysOf({ centres, doubles, axes = [], cumulated = [] }: IsomerConfiguration, m: In3d): { key: string; unit: Unit; atoms: readonly number[]; way: boolean }[] {
  /** Whether `ref`, on `end`, is not the lowest there: told by the lowest, the way is the other. */
  const swapped = (end: number, other: number, ref: number) => m.bonds.some(({ a1, a2 }) => (a1 === end && a2 !== other && a2 < ref) || (a2 === end && a1 !== other && a1 < ref));
  // (`beside`: the atom of the run next to each end, the other end itself for one double bond)
  const across = (unit: Unit, [a, b]: readonly [number, number], beside: readonly [number, number], refs: readonly [number, number], way: boolean) => {
    // (the two groups may come in either order: each belongs to the end it is on)
    const on = (end: number, x: number) => m.bonds.some((k) => (k.a1 === end && k.a2 === x) || (k.a2 === end && k.a1 === x));
    const [p, q] = refs[0] !== b && on(a, refs[0]) && on(b, refs[1]) ? refs : [refs[1], refs[0]];
    return { key: `${unit} ${Math.min(a, b)} ${Math.max(a, b)}`, unit, atoms: [a, b], way: way !== (swapped(a, beside[0], p) !== swapped(b, beside[1], q)) };
  };
  /** The atom next to `end` on its double bond into the run. */
  const into = (end: number) => m.bonds.flatMap(({ a1, a2, order }) => (order !== 2 ? [] : a1 === end ? [a2] : a2 === end ? [a1] : []))[0];
  return [
    ...centres.map(({ atom, neighbours, sense }) => ({ key: `centre ${atom}`, unit: "centre" as const, atoms: [atom], way: sense * parity(neighbours.map((x) => (x < 0 ? Infinity : x))) > 0 })),
    ...doubles.map(({ bond, ends, cis }) => across("double bond", [m.bonds[bond].a1, m.bonds[bond].a2], [m.bonds[bond].a2, m.bonds[bond].a1], ends, cis)),
    ...axes.map(({ atoms, refs, sense }) => across("allene", atoms, [into(atoms[0]), into(atoms[1])], refs, sense > 0)),
    ...cumulated.map(({ atoms, refs, cis }) => across("cumulene", atoms, [into(atoms[0]), into(atoms[1])], refs, cis)),
  ];
}
