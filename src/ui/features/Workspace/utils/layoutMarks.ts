/**
 * The marks a layout leaves on an atom it could not draw right (docs/LAYOUT-2D.md, *When the layout cannot draw it right*): an atom put
 * down lying on another atom or on a bond, and a centre whose wedges Clean-up took off as saying no configuration - each kept as a part
 * read from a figure keeps its mark (Atom `unsure`), shown while the atom is as it was left (utils/readMarks), said by the structure's
 * note (utils/layoutNotes). Pure.
 */
import type { Atom, Bond } from "../store/types";
import { atomAs } from "./atomAs";

/** How the mark of an atom put down on another is kept (Atom `unsure.as`): this, then what the atom was (`atomAs`). */
export const ON_ANOTHER = "on another|";
/** How the mark of a centre whose wedges Clean-up took off is kept: this, then what the atom was (`atomAs`). */
export const UNWEDGED = "unwedged|";

/** What the ring at an atom put down on another says. */
export const ON_ANOTHER_SAID = "This atom lies on another atom or on a bond: the layout could not keep them apart. Move it clear, or draw it another way.";

/** What the ring at a centre whose wedges Clean-up took off says, `why` the reader's words (lib/layout/drawn `unreadWhy`). */
export function unwedgedSaid(why: string): string {
  return `Its wedges were taken off: they did not say its configuration (${why}).`;
}

/** The mark an atom put down on another is given, its bonds `bonds`. */
export function onAnotherMark(a: Pick<Atom, "id" | "el" | "charge">, bonds: readonly Bond[]): NonNullable<Atom["unsure"]> {
  return { said: [ON_ANOTHER_SAID], as: ON_ANOTHER + atomAs(a, bonds) };
}

/** The mark a centre whose wedges Clean-up took off is given, `why` with it, its bonds `bonds`. */
export function unwedgedMark(a: Pick<Atom, "id" | "el" | "charge">, bonds: readonly Bond[], why: string): NonNullable<Atom["unsure"]> {
  return { said: [unwedgedSaid(why)], as: UNWEDGED + atomAs(a, bonds) };
}
