/**
 * A label written for a bond on its right - PhHC, BocN, MeO - that a layout has put elsewhere: written outward from its bond (CHPh, NBoc,
 * OMe), as it reads there and as the page itself turns it round where its bond is on its right again (IUPAC GR-2.1.6). As it was typed it
 * would be no label on that side, and the group it stands for gone (lib/chem/abbreviationPlace `labelRead`).
 */
import { labelRead, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { reversedLabel } from "../../../../lib/chem/abbreviations";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Atom, Model } from "../store/types";

/** `now`'s atoms, laid out from `was`: each such label of them written outward; the same array where there is none. */
export function labelsOutward(was: Model, now: Model): Atom[] {
  const typed = now.atoms.filter((a) => a.el !== "*" && !a.abbrev && !isElementSymbol(a.el));
  if (!typed.length) return now.atoms;
  const [before, after] = [was, now].map(standingBeside);
  const had = new Set(was.atoms.map((a) => a.id));
  const outward = new Map(
    typed.flatMap((a) => {
      const text = reversedLabel(a.el);
      return !labelRead(a, after(a.id)) && had.has(a.id) && labelRead(a, before(a.id)) && labelRead({ ...a, el: text }, after(a.id)) ? [[a.id, text] as const] : [];
    }),
  );
  return outward.size ? now.atoms.map((a) => (outward.has(a.id) ? { ...a, el: outward.get(a.id)! } : a)) : now.atoms;
}
