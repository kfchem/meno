import type { GroupStructure } from "../../../../lib/chem/ligands";
import { takesLabelPair } from "../../../../lib/chem/writtenOut";
import type { Atom, Bond } from "../store/types";

/**
 * Whether a label's bond `b`, its `k`-th, is a coordination bond once its group `s` is drawn out: to a pi system's star, a haptic bond, to
 * all its atoms; and of a donor that lends its pair to an atom that takes one (`other`), drawn as it was. Any other is the bond as drawn.
 */
export function coordinatesDrawnOut(s: Pick<GroupStructure, "attach" | "haptic" | "lends">, k: number, b: Pick<Bond, "dative">, other: Pick<Atom, "el" | "abbrev"> | undefined): boolean {
  const at = s.attach[k] ?? s.attach[0] ?? 0;
  return !!s.haptic?.some((h) => h.star === at) || (!!s.lends?.[k] && !b.dative && takesLabelPair(other));
}
