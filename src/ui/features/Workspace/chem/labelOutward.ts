/**
 * A label written for a bond on its right - PhHC, BocN, MeO - that a layout has put elsewhere: written outward from its bond (CHPh, NBoc,
 * OMe), as it reads there and as the page itself turns it round where its bond is on its right again (IUPAC GR-2.1.6). As it was typed it
 * would be no label on that side, and the group it stands for gone (lib/chem/abbreviationPlace `labelRead`).
 */
import { labelRead, waysOut } from "../../../../lib/chem/abbreviationPlace";
import { reversedLabel } from "../../../../lib/chem/abbreviations";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Atom, Model } from "../store/types";

/** `now`'s atoms, laid out from `was`: each such label of them written outward; the same array where there is none. */
export function labelsOutward(was: Model, now: Model): Atom[] {
  const typed = now.atoms.filter((a) => a.el !== "*" && !a.abbrev && !isElementSymbol(a.el));
  if (!typed.length) return now.atoms;
  const [before, after] = [was, now].map((m) => new Map(m.atoms.map((a) => [a.id, a])));
  const read = (el: string, a: Atom | undefined, m: Model, at: ReadonlyMap<number, Atom>) => !!a && !!labelRead(el, waysOut(a, m.bonds, (id) => at.get(id)));
  const outward = new Map(
    typed.flatMap((a) => {
      const text = reversedLabel(a.el);
      return !read(a.el, a, now, after) && read(a.el, before.get(a.id), was, before) && read(text, a, now, after) ? [[a.id, text] as const] : [];
    }),
  );
  return outward.size ? now.atoms.map((a) => (outward.has(a.id) ? { ...a, el: outward.get(a.id)! } : a)) : now.atoms;
}
