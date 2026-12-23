/**
 * Whether an atom's label is words, none of it chemistry Meno reads: letters that read as nothing, or a compound's name or formula - MeOH,
 * THF, NH3 - on an atom that has bonds it is no part of (lib/chem/labelOnBonds): what is said where one is written, and where a bond
 * drawn, changed or deleted makes one, so that no atom is lost in silence.
 */
import { labelRead, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { abbreviationOf, readsAsNothing } from "../../../../lib/chem/abbreviations";
import { bondsWanted, chargeWanted } from "../../../../lib/chem/labelOnBonds";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Model } from "../store/types";
import { labelTextOf } from "../utils/labelTyping";

/**
 * Why a label is words (`keptAsWords`): letters that read as `"nothing"`; a `"compound"` on a bond; `"+"` or `"-"`, a compound's that is a
 * group with that charge - NMe3, BF3; `"charged"`, one that is nothing there with the charge set at it; or an atom with what it carries
 * that has fewer bonds than it takes - CHOH or CO at an end, NMe2 with a + -, a group once the rest are drawn.
 */
export type Words = "nothing" | "compound" | "charged" | "+" | "-" | { takes: number; has: number };

const COUNTS = ["none", "one", "two", "three", "four"];

/**
 * What is said of such a label: "NMe3 takes this bond only as NMe3+: ...". `has`, where it is said that its atom has fewer bonds, how
 * ("this atom has one"); `on`, the bond a compound's is on.
 */
export function wordsSaid(label: string, as: Exclude<Words, "nothing">, { has = "this atom has", on = "this" }: { has?: string; on?: "this" | "a" } = {}): string {
  if (typeof as === "object") return `${label} takes ${COUNTS[as.takes]} bonds, and ${has} ${COUNTS[as.has]}: it is kept as words until the other${as.takes - as.has > 1 ? "s are" : " is"} drawn.`;
  if (as === "+" || as === "-") return `${label} takes ${on} bond only as ${label}${as}: it is kept as words until its ${as} is set.`;
  if (as === "charged") return `${label} does not fit its bonds: it is kept as words.`;
  return `${label} is a compound, not a group, so with ${on} bond on it, it is kept as words.`;
}

/** What the label of atom `id` is where it is words; null where it is an element, a group or a sign for one. */
export function keptAsWords(model: Pick<Model, "atoms" | "bonds">, id: number): Words | null {
  const a = model.atoms.find((x) => x.id === id);
  if (!a || a.abbrev || isElementSymbol(a.el) || a.el === "R#" || a.el === "*") return null;
  const ways = standingBeside(model)(id);
  if (ways.length && labelRead(a, ways)) return null;
  const short = ways.length ? bondsWanted(a, ways) : null;
  if (short) return short;
  const charge = chargeWanted(a, ways);
  if (charge) return charge > 0 ? "+" : "-";
  if (readsAsNothing(a.el)) return "nothing";
  return ways.length && abbreviationOf(a.el) ? (a.charge ? "charged" : "compound") : null;
}

/**
 * The first label a change of its bonds, or of its charge, has made words, and what it is there: a compound's that a bond is drawn to, or an atom's with what
 * it carries that has lost one of the two it takes - CHOH with its neighbour deleted. Null where none has become so.
 */
export function madeWords(before: Pick<Model, "atoms" | "bonds">, after: Pick<Model, "atoms" | "bonds">): { label: string; as: Exclude<Words, "nothing"> } | null {
  for (const x of after.atoms) {
    if (x.abbrev || isElementSymbol(x.el)) continue;
    const as = keptAsWords(after, x.id);
    if (as && as !== "nothing" && before.atoms.some((y) => y.id === x.id && y.el === x.el) && !keptAsWords(before, x.id)) return { label: labelTextOf(x), as };
  }
  return null;
}
