/**
 * The marks over a drawing (ChemMarks2D: a valence problem's box, what the drawing shows only by luck, R, S, E and Z) of a structure
 * on its way into view (utils/appear): they are set at the page's own size, not the structure's, so they are held back while it
 * grows - and come in, fading in as any mark does, once it is at its size - rather than stand at their whole size round a structure
 * drawn a share of its own. (One leaving has none: they go, fading out, as its atoms leave the drawing, ahead of its bonds.)
 */

/** The atoms a mark is of, by its key: an atom's (`valence-`, `unsure-`, `centre-`), or a bond's two (`unsure-bond-`, `bond-`), as `ends` gives them. */
export function markAtoms(key: string, ends: (bond: number) => readonly number[] | undefined): readonly number[] {
  const bond = key.startsWith("bond-") || key.startsWith("unsure-bond-");
  const id = Number(bond ? key.slice(key.indexOf("bond-") + 5) : key.slice(key.indexOf("-") + 1));
  return bond ? (ends(id) ?? []) : [id];
}

/** Whether a mark of `atoms` is drawn: not while any of them is drawn smaller than its size - its structure on its way into view (DrawnLayout's `growing`). */
export function markDrawn(atoms: readonly number[], growing?: ReadonlyMap<number, number>): boolean {
  return !growing?.size || !atoms.some((id) => (growing.get(id) ?? 1) < 1);
}

/** Of `marks`, those drawn (`markDrawn`): all of them, as they are, while nothing grows. */
export function marksDrawn<M extends { key: string }>(marks: readonly M[], growing: ReadonlyMap<number, number> | undefined, ends: (bond: number) => readonly number[] | undefined): readonly M[] {
  return growing?.size ? marks.filter((m) => markDrawn(markAtoms(m.key, ends), growing)) : marks;
}
