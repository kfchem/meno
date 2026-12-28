/**
 * A label written for a bond on its right - PhHC, BocN, MeO - that a layout has put elsewhere: written outward from its bond (CHPh, NBoc,
 * OMe), as it reads there and as the page itself turns it round where its bond is on its right again (IUPAC GR-2.1.6). As it was typed it
 * would be no label on that side, and the group it stands for gone (lib/chem/abbreviationPlace `labelRead`).
 */
import { labelRead, placedStructure, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { linkerOf } from "../../../../lib/chem/labelBetween";
import { readOnBonds } from "../../../../lib/chem/labelOnBonds";
import { bondsFromRight } from "../../../../lib/layout/names";
import { turnedOnBond, turnedWithSign } from "../../../../lib/chem/labelTurned";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Atom, Model } from "../store/types";

/** `now`'s atoms, laid out from `was`: each such label of them written outward; the same array where there is none. */
export function labelsOutward(was: Model, moved: Model): Atom[] {
  const now = { ...moved, atoms: linkersKept(was, moved) };
  const typed = now.atoms.filter((a) => a.el !== "*" && !a.abbrev && !isElementSymbol(a.el));
  if (!typed.length) return now.atoms;
  const [before, after] = [was, now].map(standingBeside);
  const had = new Set(was.atoms.map((a) => a.id));
  const outward = new Map(
    typed.flatMap((a) => {
      if (labelRead(a, after(a.id)) || !had.has(a.id) || !labelRead(a, before(a.id))) return [];
      const text = turnedOnBond(a.el).find((el) => labelRead({ ...a, el }, after(a.id)));
      return text ? [[a.id, text] as const] : [];
    }),
  );
  return outward.size ? now.atoms.map((a) => (outward.has(a.id) ? { ...a, el: outward.get(a.id)! } : a)) : now.atoms;
}

/**
 * A label typed on atom `id` whose bonds are all on its right, as it reads from them: CO2Na where NaO2C was typed, CD3 for D3C - what the page
 * draws there as it was typed, and turned round with the drawing it still reads. As typed, where it reads so already or neither way.
 */
export function typedOutward(model: Model, id: number, label: string): string {
  const ways = standingBeside(model)(id);
  if (!ways.length || !bondsFromRight(ways) || readOnBonds(label, ways)) return label;
  return [...turnedOnBond(label), ...turnedWithSign(label)].find((text) => readOnBonds(text, ways)) ?? label;
}

/**
 * `now`'s atoms, moved from `was`: each label that is a piece of a chain, and not the same from both its ends (lib/chem/labelBetween), kept
 * between the atoms it was between. C(O)O whose two neighbours have changed sides - the drawing turned round or turned over - is written
 * from its other end, OC(O): read left to right, its C is on the atom it was on. Where it no longer says which end is on which bond - both
 * on one side of it, or upright - it holds the group it was (`Atom.abbrev`): an ester laid upright is that ester. The same array where
 * there is none.
 */
export function linkersKept(was: Pick<Model, "atoms" | "bonds">, now: Pick<Model, "atoms" | "bonds">): Atom[] {
  const before = new Map(was.atoms.map((a) => [a.id, a]));
  const asked = now.atoms.filter((a) => {
    const l = linkerOf(a.el);
    return !!l && !l.same && before.get(a.id)?.el === a.el;
  });
  if (!asked.length) return now.atoms;
  const [then, since] = [was, now].map(standingBeside);
  const kept = new Map<number, Atom>();
  for (const a of asked) {
    const [w, n] = [then(a.id), since(a.id)];
    if (w.length !== 2 || n.length !== 2 || w.some((x, k) => x.id !== n[k].id)) continue;
    const swapped = w[1].x - w[0].x >= 0 !== n[1].x - n[0].x >= 0;
    const as = swapped ? { ...a, el: linkerOf(a.el)!.back } : a;
    const s = a.abbrev ? null : labelRead(before.get(a.id)!, w);
    const next = s?.chain && !labelRead(as, n) ? { ...as, abbrev: placedStructure(s, n, NOMINAL_BOND_LENGTH) } : as;
    if (next !== a) kept.set(a.id, next);
  }
  return kept.size ? now.atoms.map((a) => kept.get(a.id) ?? a) : now.atoms;
}
