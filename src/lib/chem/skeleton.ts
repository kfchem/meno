/**
 * Skeletons: molecules in 3D whose hydrogens are not there (docs/WORKSPACE.md,
 * *Hydrogens and bond orders*). A file of coordinates - an X-ray entry, an
 * XYZ file of heavy atoms - gives a molecule's skeleton, not the molecule:
 * how its atoms are protonated, and so its charge and spin, are not in it.
 * A structure without hydrogens is not treated as a molecule (the
 * maintainer, 2026-10-21): it is not given a charge or a spin, a
 * calculation is not run on it, and it is not drawn as a formula, until
 * its hydrogens are added - or the chemist says it is whole without any.
 *
 * Meno's one rule for whether some atoms are a skeleton. Pure: over atoms
 * and bonds.
 */
import { COORDINATION_BOND } from "./molecule";
import { hydrogenCounts, implicitHydrogens, type Radical } from "./perception/hydrogens";
import { metal } from "./perception/elements";
import { orderFromLength, ordersFromGeometry } from "./ordersFromGeometry";
import { valenceSums } from "./protonation";

/** An atom as this reads it; `valence`, the bonds and hydrogens it has in all, where it was said (a metal's with a hydride on it, by a SMILES). */
export type SkeletonAtom = { el: string; x: number; y: number; z: number; charge?: number; radical?: Radical; valence?: number };
export type SkeletonBond = { a1: number; a2: number; order: number };

/**
 * Why `count` molecules without their hydrogens are not taken further, as
 * every step and writer that needs whole molecules says it - and what to
 * do: their hydrogens added, the chemist choosing how each is protonated -
 * or, of a PDB entry's waters, that they are taken off - or one that has
 * none marked whole without any.
 */
export function skeletonWhy(count = 1): string {
  return count === 1
    ? "This molecule has no hydrogens, or lacks some, so its charge and spin are not known. Add its hydrogens, choosing how it is protonated - a PDB entry's waters can be taken off instead - or, if it has none, mark it complete without hydrogens."
    : `${count.toLocaleString("en")} of these molecules have no hydrogens, or lack some, so their charge and spin are not known. Add their hydrogens, choosing how each is protonated - a PDB entry's waters can be taken off instead - or, where one has none, mark it complete without hydrogens.`;
}

/** Two of a carbon's neighbours further round it than this, in degrees, stand in a line with it. */
const IN_A_LINE = 165;
/**
 * A carbon with three neighbours carries a hydrogen where their angles at
 * it sum to less than this, in degrees, and each of its three bonds is as
 * long as a single bond (`SINGLE_MOST`). Neither alone tells it: measured
 * (2026-10-21) over 1,454 molecules - RDKit's NCI sample (the first 1,500
 * of Data/NCI/first_5K.smi), strained cages (cubane, bicyclo[1.1.1]pentane,
 * norbornane, adamantane, triquinacene) and crowded methines (CHI3, CHCl3,
 * CHBr3, HC(CCl3)3, HC(C6F5)3, triphenyl- and tri-tert-butylmethane,
 * diphenylacetonitrile, diphenylacetic acid) - laid out by ETKDG and MMFF:
 * the 833 such carbons with a hydrogen sum to 347.3° at most (tri-tert-
 * butylmethane), above a tetrahedron's corner, 328.4°, by far; the 4,005
 * without one to 358.9° at least - but C60's carbons to 348° (a pentagon's
 * 108° and two hexagons' 120°: a truncated icosahedron's faces are flat).
 * Their bonds tell C60 apart: none of a carbon with a hydrogen reads above
 * order 1.28 by its length (a CH beside a CF2), none without one has all
 * three below 1.44, and C60's 1.40 Å reads 1.63.
 */
const IN_A_PLANE = 350;
/** A bond as long as a single bond, as `orderFromLength` reads it: below this - between the 1.28 and 1.44 above. */
export const SINGLE_MOST = 1.36;

/**
 * Whether a carbon, its bond orders unknown, would carry hydrogens, by
 * where its neighbours stand (`near`): with none, or one - whatever it is
 * bound to: hydrogen cyanide's heavy atoms are a cyanide ion's, and a
 * cyano radical's, so carbon monoxide and an isocyanide's end are taken
 * for skeletons too, to be marked whole by the chemist; two, not in a
 * line; three, short of flat and each bond single (`IN_A_PLANE`). With
 * four, two in a line (carbon dioxide, a nitrile, a metal's carbonyl or
 * cyanide, an alkyne's middle) or three flat or with a bond shorter than
 * single (C60, a ring carbon with no hydrogen of its own) it has room for
 * none.
 */
export function wantsHydrogens(atoms: readonly SkeletonAtom[], i: number, near: readonly number[]): boolean {
  const c = atoms[i];
  const way = (j: number) => [atoms[j].x - c.x, atoms[j].y - c.y, atoms[j].z - c.z];
  const angle = (j: number, k: number) => {
    const [u, v] = [way(j), way(k)];
    const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    return (Math.acos(Math.max(-1, Math.min(1, dot / (Math.hypot(...u) * Math.hypot(...v))))) * 180) / Math.PI;
  };
  if (near.length <= 1) return true;
  if (near.length === 2) return angle(near[0], near[1]) < IN_A_LINE;
  if (near.length === 3) {
    if (angle(near[0], near[1]) + angle(near[0], near[2]) + angle(near[1], near[2]) >= IN_A_PLANE) return false;
    return near.every((j) => (orderFromLength(c.el, atoms[j].el, Math.hypot(...way(j))) ?? 1) < SINGLE_MOST);
  }
  return false;
}

/**
 * Each atom's hydrogens by the core's one count (perception/hydrogens `hydrogenCounts`): an aromatic bond by its Kekule order - a pyrrole's
 * N-H counted, a thiophene's S and a phosphinine's P none - a pair one atom lends another, neither a metal, as the core counts it (an
 * N-oxide's O has no hydrogen), a file's other bond types nothing, a P's or an S's valence chosen by its bonds
 * to non-metals (part 12's fix of the skeleton's sum, the chemistry check's ruling: before, an aromatic bond counted one and a half, which
 * left a pyrrole's N no room).
 */
export function skeletonHydrogens(atoms: readonly SkeletonAtom[], bonds: readonly SkeletonBond[]): number[] {
  return hydrogenCounts(
    atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}) })),
    bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order, ...(b.order === COORDINATION_BOND && !metal.has(atoms[b.a1].el) && !metal.has(atoms[b.a2].el) ? { dative: true } : {}) })),
  );
}

/**
 * Each atom's bonds to metals, their orders summed (`order`): its share of its bonds that does not lift a P's or an S's valence
 * (perception/hydrogens `implicitHydrogens`) - PF3 on nickel, an Fe4S4 core's S, found in review.
 */
function metalSums(atoms: readonly SkeletonAtom[], bonds: readonly SkeletonBond[], order: (b: SkeletonBond) => number): Float64Array {
  const sum = new Float64Array(atoms.length);
  for (const b of bonds) {
    if (metal.has(atoms[b.a2]?.el ?? "")) sum[b.a1] += order(b);
    if (metal.has(atoms[b.a1]?.el ?? "")) sum[b.a2] += order(b);
  }
  return sum;
}

/** Whether atoms with their bonds' orders summed (`sum`, of which `toMetals` to metals) take hydrogens their valence leaves room for. */
const roomFor = (atoms: readonly SkeletonAtom[], among: readonly number[], sum: ArrayLike<number>, toMetals: ArrayLike<number>, charges?: readonly number[]) =>
  among.some((i) => implicitHydrogens(atoms[i].el, Math.round(sum[i]), charges ? charges[i] : (atoms[i].charge ?? 0), atoms[i].radical, Math.round(toMetals[i])) > 0);

/**
 * Whether some atoms of a molecule (`among`; all, unset) are a skeleton:
 * none of them is a hydrogen, and some of them would carry hydrogens. With
 * their bonds' orders known, an atom whose valence leaves room for some
 * does. With them unknown (`ordersUnknown`: a file of coordinates), a
 * carbon whose neighbours leave room (`wantsHydrogens`) does; and where no
 * carbon says so but another atom could carry some - an oxygen with one
 * bond, a nitrogen with two - the orders are estimated from where the atoms
 * stand (./ordersFromGeometry) and an atom they leave room on does - a
 * carboxylate's oxygen, an amine's nitrogen. Where they cannot be
 * estimated, it cannot be told that none is missing: a skeleton. Carbon
 * dioxide, sulfur hexafluoride, carbon tetrachloride, C60, N2 and a
 * metal's carbonyls are whole without any. Some whole ones are taken for
 * skeletons - the safe way, for the chemist to mark whole: carbon monoxide
 * and an isocyanide's end, ozone, SO2, SO3, NO2 and N2O.
 */
export function lacksHydrogens(
  atoms: readonly SkeletonAtom[],
  bonds: readonly SkeletonBond[],
  ordersUnknown: boolean,
  among: readonly number[] = atoms.map((_, i) => i),
): boolean {
  if (!among.length || among.some((i) => atoms[i].el === "H")) return false;
  if (!ordersUnknown) {
    const hs = skeletonHydrogens(atoms, bonds);
    if (among.some((i) => hs[i] > 0)) return true;
    // (a metal's element says nothing of its hydrides: what it was said to have in all does, ./ordersFromSmiles)
    const said = among.filter((i) => atoms[i].valence != null && metal.has(atoms[i].el));
    if (!said.length) return false;
    const sums = valenceSums(atoms, bonds);
    return said.some((i) => atoms[i].valence! > Math.round(sums[i]));
  }
  const near: number[][] = atoms.map(() => []);
  for (const b of bonds) {
    near[b.a1]?.push(b.a2);
    near[b.a2]?.push(b.a1);
  }
  if (among.some((i) => atoms[i].el === "C" && wantsHydrogens(atoms, i, near[i]))) return true;
  // (no carbon says so, and no other atom could carry one whatever its orders - each bond single, its valence met: C60, CCl4, SF6)
  const toMetalsSingle = metalSums(atoms, bonds, () => 1);
  if (!among.some((i) => atoms[i].el !== "C" && implicitHydrogens(atoms[i].el, near[i].length, atoms[i].charge ?? 0, atoms[i].radical, toMetalsSingle[i]) > 0)) return false;
  // (else its orders as its shape gives them, and what they leave room for - on these atoms, and the bonds among them)
  const inside = new Map(among.map((i, k) => [i, k]));
  const part = among.map((i) => atoms[i]);
  const within = bonds.flatMap((b) => (inside.has(b.a1) && inside.has(b.a2) ? [{ a1: inside.get(b.a1)!, a2: inside.get(b.a2)! }] : []));
  const estimate = ordersFromGeometry(part, within);
  if (!estimate.decided) return true;
  // (each atom's bonds summed: those among these atoms as estimated, those to others - a metal's - single)
  const sum = new Float64Array(part.length);
  within.forEach((b, k) => {
    sum[b.a1] += estimate.orders[k];
    sum[b.a2] += estimate.orders[k];
  });
  for (const b of bonds) {
    if (inside.has(b.a1) !== inside.has(b.a2)) sum[inside.get(b.a1) ?? inside.get(b.a2)!] += 1;
  }
  // (its carbons told by their shape above - a metal's carbonyl's is no C=O the estimate knows: its other atoms by what is left them)
  return roomFor(
    part,
    part.flatMap((a, k) => (a.el === "C" ? [] : [k])),
    sum,
    among.map((i) => toMetalsSingle[i]),
    part.map((a, k) => a.charge || estimate.charges[k]),
  );
}
