/**
 * Which atom of a drawing each atom of the molecule in 3D it was drawn from is.
 *
 * What draws a molecule in 3D as a formula (`drawing_of`) answers with its heavy atoms in their order, and among them, in theirs, the
 * hydrogens a drawing keeps as atoms: H2's, a proton's or a hydride's, deuterium, one on a metal or between two atoms, and the one on
 * the nitrogen of an imine, which says its double bond's configuration. So an atom is not found by counting: a heavy atom is matched
 * with a heavy atom, element for element, and a hydrogen with a hydrogen by what it is bonded to.
 */

/** A hydrogen by its isotope's letter, as a molecule in 3D names it (D, T - in a drawing an H of its mass); null, another element. */
function hydrogenOf(a: { el: string; isotope?: number }): "H" | "D" | "T" | null {
  if (a.el === "D" || a.el === "T") return a.el;
  if (a.el !== "H") return null;
  return a.isotope === 2 ? "D" : a.isotope === 3 ? "T" : "H";
}

/** The hydrogens among some atoms, in their order, by what each is and is bonded to: a heavy atom by the number `at` gives it, a hydrogen by its letter. */
function hydrogensBy(atoms: readonly { el: string; isotope?: number }[], bonds: readonly (readonly [number, number])[], at: (i: number) => number | null): Map<string, number[]> {
  const near: string[][] = atoms.map(() => []);
  for (const [p, q] of bonds) {
    near[p].push(hydrogenOf(atoms[q]) ?? `${at(q)}`);
    near[q].push(hydrogenOf(atoms[p]) ?? `${at(p)}`);
  }
  const found = new Map<string, number[]>();
  atoms.forEach((a, i) => {
    const h = hydrogenOf(a);
    if (!h) return;
    const said = `${h}:${near[i].sort().join(",")}`;
    found.set(said, [...(found.get(said) ?? []), i]);
  });
  return found;
}

/**
 * For each atom of a molecule in 3D (`molecule`, its bonds by its atoms' places), the place in `drawn` of the atom it is: null for a
 * hydrogen the drawing leaves out. No atom is tied to one it may not be: where the two do not have the same heavy atoms in the same
 * order none is, and where the drawing has some of several hydrogens alike, those are not.
 */
export function tiedAtoms(
  molecule: { atoms: readonly { el: string }[]; bonds: readonly { a1: number; a2: number }[] },
  drawn: { atoms: readonly { id: number; el: string; isotope?: number }[]; bonds: readonly { a: number; b: number }[] },
): (number | null)[] {
  const at: (number | null)[] = molecule.atoms.map(() => null);
  const heavy = (atoms: readonly { el: string }[]) => atoms.flatMap((a, i) => (hydrogenOf(a) ? [] : [i]));
  const [own, came] = [heavy(molecule.atoms), heavy(drawn.atoms)];
  if (own.length !== came.length || own.some((i, k) => molecule.atoms[i].el !== drawn.atoms[came[k]].el)) return at;
  own.forEach((i, k) => (at[i] = came[k]));
  const place = new Map(drawn.atoms.map((a, k) => [a.id, k]));
  const all = hydrogensBy(molecule.atoms, molecule.bonds.map((b) => [b.a1, b.a2]), (i) => at[i]);
  const kept = hydrogensBy(drawn.atoms, drawn.bonds.map((b) => [place.get(b.a)!, place.get(b.b)!]), (k) => k);
  for (const [said, ks] of kept) {
    const is = all.get(said);
    if (is?.length === ks.length) is.forEach((i, n) => (at[i] = ks[n]));
  }
  return at;
}
