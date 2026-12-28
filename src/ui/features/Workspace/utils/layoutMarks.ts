/**
 * The marks a layout leaves on an atom it could not draw right (docs/LAYOUT-2D.md, *When the layout cannot draw it right*): an atom put
 * down lying on another atom or on a bond, and a centre whose wedges Clean-up took off as saying no configuration - each kept as a part
 * read from a figure keeps its mark (Atom `unsure`), shown while the atom is as it was left (utils/readMarks), said by the structure's
 * note (utils/layoutNotes). And one it could not draw as asked: an H drawn at a stereocentre where *Hydrogens* *None* asked for none,
 * since nothing else states the centre (docs/LAYOUT-2D.md, *Fewer H's, or none*) - said by the structure's note alone, no ring on it.
 * Pure.
 */
import { IN_LINE_MARK } from "../../../../lib/chem/openAtLabel";
import type { Atom, Bond } from "../store/types";
import { atomAs } from "./atomAs";

/** How the mark of an atom put down on another is kept (Atom `unsure.as`): this, then what the atom was (`atomAs`). */
export const ON_ANOTHER = "on another|";
/** How the mark of a centre whose wedges Clean-up took off is kept: this, then what the atom was (`atomAs`). */
export const UNWEDGED = "unwedged|";

/** How the mark of an H drawn though none was asked is kept: this, then what the H was (`atomAs`). */
export const H_KEPT = "H kept|";

/** What the ring at an atom put down on another says. */
export const ON_ANOTHER_SAID = "This atom lies on another atom or on a bond: the layout could not keep them apart. Move it clear, or draw it another way.";

/** What the ring at a centre whose wedges Clean-up took off says, `why` the reader's words (lib/layout/drawn `unreadWhy`); and how it begins. */
export const UNWEDGED_SAID = "Its wedges were taken off:";
export function unwedgedSaid(why: string): string {
  return `${UNWEDGED_SAID} they did not say its configuration (${why}).`;
}

/** The mark an atom put down on another is given, its bonds `bonds`. */
export function onAnotherMark(a: Pick<Atom, "id" | "el" | "charge">, bonds: readonly Bond[]): NonNullable<Atom["unsure"]> {
  return { said: [ON_ANOTHER_SAID], as: ON_ANOTHER + atomAs(a, bonds) };
}

/** The mark a centre whose wedges Clean-up took off is given, `why` with it, its bonds `bonds`. */
export function unwedgedMark(a: Pick<Atom, "id" | "el" | "charge">, bonds: readonly Bond[], why: string): NonNullable<Atom["unsure"]> {
  return { said: [unwedgedSaid(why)], as: UNWEDGED + atomAs(a, bonds) };
}

/** What an H drawn though none was asked says, as its structure's note says it (utils/layoutNotes). */
export const H_KEPT_SAID = "This H is drawn though none was asked: nothing else states its centre.";

/** The mark an H drawn though none was asked is given (*Hydrogens* *None*), its bonds `bonds`. */
export function hKeptMark(a: Pick<Atom, "id" | "el" | "charge">, bonds: readonly Bond[]): NonNullable<Atom["unsure"]> {
  return { said: [H_KEPT_SAID], as: H_KEPT + atomAs(a, bonds) };
}

/** Whether `a` carries the mark of an H drawn though none was asked, still standing: the H as it was left, its bonds `bonds`. */
export function hKeptStands(a: Pick<Atom, "id" | "el" | "charge" | "unsure">, bonds: readonly Bond[]): boolean {
  return !!a.unsure && a.unsure.as.startsWith(H_KEPT) && a.unsure.as === H_KEPT + atomAs(a, bonds);
}

/** What the page says of a double bond it shows no side of, or hardly one. */
export const EITHER_SAID = "This double bond can be read as cis or trans as drawn.";

/** The mark of a double bond a move left in line at a label's group (lib/chem/openAtLabel `leftInLine`), the mark it `had` kept within. */
export const inLineMark = (had: NonNullable<Bond["unsure"]> | undefined): NonNullable<Bond["unsure"]> => ({ said: had?.said ?? [EITHER_SAID], as: IN_LINE_MARK + (had?.as ?? "") });

/** A bond's mark but for that of a move that left it in line: what it had before, or none. */
export const besideInLine = (mark: Bond["unsure"]): Bond["unsure"] =>
  !mark?.as.startsWith(IN_LINE_MARK) ? mark : mark.as === IN_LINE_MARK ? undefined : { said: mark.said, as: mark.as.slice(IN_LINE_MARK.length) };
