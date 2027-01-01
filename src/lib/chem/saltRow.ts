/**
 * How the structures of one text are set side by side, where nobody has placed them: a salt's ions in the order its name and its formula give
 * them - the cations, then the anions (IUPAC Nomenclature of Inorganic Chemistry 2005, IR-4.4.3.4: NaN3, CaCl2) - and nearer one another than
 * two compounds are.
 *
 * Pure: charges and sizes in, the order and the gaps out. What is a salt is ./salts' to say; how wide a piece is, the layout's.
 */
import { saltsByNearest, type IonPair } from "./salts";

/** How far from the ink of one structure the next one's begins, in bond lengths. */
export const BETWEEN_STRUCTURES = 1.5;
/** And from one ion of a salt to the next. */
export const BETWEEN_IONS = 0.75;

/** A piece of a text, in the text's order: its charge, how many atoms it has, and whether it is set as one of no salt whatever its charge (`apart`: a complex, a metal ion that goes into another piece's ring). */
export type RowPiece = { charge: number; size: number; apart?: boolean };

/** A piece as it is set in the row: which one, and how far from the one before it, in bond lengths (the first: none). */
export type SetInRow = { piece: number; gap: number };

/**
 * `pieces` in the row they are set in, left to right: the largest first, those alike in size as they come, each salt as one where its largest
 * ion would stand, its cations first and then its anions, each sign as it comes. One salt: ions whose charges cancel, those nearest each other in the text
 * first; ions that do not cancel are each a structure alone.
 */
export function setInRow(pieces: readonly RowPiece[]): SetInRow[] {
  const all = pieces.map((_, i) => i);
  const charged = all.filter((i) => pieces[i].charge !== 0 && !pieces[i].apart);
  const charge = (of: readonly number[]) => of.reduce((sum, i) => sum + (pieces[i].apart ? 0 : pieces[i].charge), 0);
  const near: IonPair<number>[] = charged
    .flatMap((s, k) => charged.slice(k + 1).flatMap((t) => (pieces[s].charge * pieces[t].charge < 0 ? [{ s, t, off: t - s }] : [])))
    .sort((p, q) => p.off - q.off);
  const size = (of: readonly number[]) => Math.max(...of.map((i) => pieces[i].size));
  // (where its first largest ion stands, so that a row with no salt in it is the row by size it always was)
  const first = (of: readonly number[]) => Math.min(...of.filter((i) => pieces[i].size === size(of)));
  return saltsByNearest(all, charge, near)
    .sort((p, q) => size(q) - size(p) || first(p) - first(q))
    .flatMap((of) => {
      const inOrder = [...of].sort((p, q) => Number(pieces[p].charge < 0) - Number(pieces[q].charge < 0) || p - q);
      return inOrder.map((piece, k) => ({ piece, gap: k ? BETWEEN_IONS : BETWEEN_STRUCTURES }));
    })
    .map((one, k) => (k ? one : { ...one, gap: 0 }));
}
