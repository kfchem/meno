/**
 * What the Universal Force Field's own paper has no word for, found in a molecule before its atoms are typed (./types): the rings and
 * chains bound to a metal through all their atoms, however drawn, and the pairs a donor of the main groups lends to boron and its like.
 */
import { elementOf } from "../../elements";
import { metal as anyMetal, takesPairGroup13 } from "../../perception/elements";
import type { FieldMolecule } from "../field";

/** A ring or chain on a metal: its centre's atom (`*`), -1 where it is drawn by a bond to each atom; its atoms; and how many of the metal's places it fills. */
export type Bound = { metal: number; star: number; atoms: readonly number[]; places: number };

/** The places at a metal a ring or chain of `n` atoms fills: a pair of electrons each, as a double bond brings one. */
const placesOf = (n: number) => Math.max(1, Math.min(4, Math.floor((n + 1) / 2)));

/** Every ring or chain bound through all its atoms: from a star with its endpoints, and from atoms bonded to each other and each to the metal. */
export function boundIn({ atoms, bonds }: FieldMolecule): Bound[] {
  const found: Bound[] = [];
  const near: number[][] = atoms.map(() => []);
  for (const b of bonds) {
    if (b.endpoints?.length) {
      const [star, metal] = atoms[b.b].el === "*" ? [b.b, b.a] : [b.a, b.b];
      found.push({ metal, star, atoms: [...b.endpoints], places: placesOf(b.endpoints.length) });
      continue;
    }
    near[b.a].push(b.b);
    near[b.b].push(b.a);
  }
  atoms.forEach(({ el }, metal) => {
    if (!anyMetal.has(el)) return;
    const left = new Set(near[metal].filter((i) => atoms[i].el !== "H" && !anyMetal.has(atoms[i].el)));
    for (const first of left) {
      const run = [first];
      left.delete(first);
      for (const i of run)
        for (const j of near[i])
          if (left.delete(j)) run.push(j);
      if (run.length > 1) found.push({ metal, star: -1, atoms: run, places: placesOf(run.length) });
    }
  });
  return found;
}

/** The atomic numbers the periods end at. */
export const PERIOD_ENDS = [2, 10, 18, 36, 54, 86, 118];
/** The column, 13 to 18, of an element of the p block; 0 for any other. */
export function columnOf(el: string): number {
  const z = elementOf(el)?.number ?? 0;
  const end = PERIOD_ENDS.find((e) => z <= e) ?? 0;
  return z > 2 && z > end - 6 ? 18 - (end - z) : 0;
}

/** The bonds of N, P, O, S and their like that is a pair lent to an atom of boron's column: the donor has a bond more than its valence. */
export function lentBonds({ atoms, bonds }: FieldMolecule): ReadonlySet<number> {
  const count = atoms.map(() => 0);
  for (const b of bonds) for (const i of [b.a, b.b]) count[i] += b.order;
  // (with no charge and no pair lent, an atom of nitrogen's or oxygen's column has as many bonds as it is places from the noble gases)
  const valence = (i: number) => (columnOf(atoms[i].el) === 15 || columnOf(atoms[i].el) === 16 ? 18 - columnOf(atoms[i].el) : Infinity);
  const from = (i: number, to: number) => count[i] > valence(i) && takesPairGroup13.has(atoms[to].el);
  return new Set(bonds.flatMap((b, k) => (!b.endpoints && b.order === 1 && (from(b.a, b.b) || from(b.b, b.a)) ? [k] : [])));
}
