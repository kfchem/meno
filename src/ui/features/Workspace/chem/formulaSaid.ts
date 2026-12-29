/** What is said of a formula drawn from a molecule in 3D (chem/make3d `formulaOf`): what its places did not tell. */
import type { Model, Molecule3D } from "../store/types";
import type { NetCharge } from "../../../../lib/chem/drawingFrom3d";
import { atomCalled } from "./bondedOut";
import { NAMED, listed } from "./blocks3d";

/** A drawing of a molecule in 3D (`formulaOf`): which of its atoms each of the molecule's is - none for a hydrogen it does not draw - whether its bonds' orders are still unknown, what of the molecule it does not say, in a sentence each, and which of the molecule's atoms its places do not tell the orders at for certain (`doubtful`). */
export type Formula = { model: Model; link: (number | null)[]; ordersUnknown: boolean; unsaid: string[]; doubtful: number[]; added?: string };

/** What is said of a drawing's atoms whose bonds' orders the molecule's places do not tell for certain (`Formula` `doubtful`), which are selected on it; null, where there are none. */
export function doubtfulWords(m: Pick<Molecule3D, "atoms" | "biopolymer">, doubtful: readonly number[]): string | null {
  if (!doubtful.length) return null;
  const names = doubtful.map((i) => atomCalled(m, i));
  const named = names.length > NAMED ? "" : `: ${listed(names)}`;
  return `Bond orders not certain at ${names.length === 1 ? "one atom" : `${names.length} atoms`}${named}. ${names.length === 1 ? "It is" : "They are"} selected in the formula.`;
}

/** What is said of a molecule read with a charge its file does not give it: right as it may be, no file of coordinates tells an acetate from the radical of the same atoms. */
export function chargeWords({ read, given, radical }: NetCharge): string {
  const signed = (q: number) => (q > 0 ? `+${q}` : `${q}`);
  return `Read with charge ${signed(read)}: the file gives ${given ? signed(given) : "none"}.${radical ? ` With ${given ? "that" : "none"}, this is a radical.` : ""}`;
}

/**
 * What is said once a molecule in 3D has been drawn, of its drawing: that its bonds are drawn single where their orders could not be had,
 * which bonds' orders its places do not tell for certain, the hydrogens it was given, and what the drawing does not say of the molecule. Null
 * where there is nothing.
 */
export function formulaSaid(m: Molecule3D, { ordersUnknown, unsaid, doubtful, added }: Pick<Formula, "ordersUnknown" | "unsaid" | "doubtful" | "added">): string | null {
  const doubt = doubtfulWords(m, doubtful);
  return [...(ordersUnknown ? ["Bond orders unknown: the formula is drawn with every bond single."] : []), ...(doubt ? [doubt] : []), ...(added ? [added] : []), ...unsaid].join(" ") || null;
}

/** Whether what is said of a drawing of a molecule in 3D (`formulaSaid`) only tells what was done - the hydrogens given - with nothing in it to look at. */
export const onlyAdded = ({ ordersUnknown, unsaid, doubtful, added }: Pick<Formula, "ordersUnknown" | "unsaid" | "doubtful" | "added">): boolean => !!added && !ordersUnknown && !unsaid.length && !doubtful.length;
