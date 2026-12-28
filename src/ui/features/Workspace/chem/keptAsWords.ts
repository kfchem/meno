/**
 * Whether an atom's label is words, none of it chemistry Meno reads: letters that read as nothing, or a compound's name or formula - MeOH,
 * THF, NH3 - on an atom that has bonds it is no part of (lib/chem/labelOnBonds): what is said where one is written, and where a bond
 * drawn, changed or deleted makes one, so that no atom is lost in silence.
 */
import { labelOnBonds, labelRead, standingBeside, type WayOut } from "../../../../lib/chem/abbreviationPlace";
import { abbreviationOf, readsAsNothing } from "../../../../lib/chem/abbreviations";
import { chargeWritten } from "../../../../lib/chem/chargeWritten";
import { bondsWanted, bondsWantedAlone, chargeWanted, endsUntold, readOnBonds, shortOfBonds, withHydrogens, type OnBonds } from "../../../../lib/chem/labelOnBonds";
import { sameStructure } from "../../../../lib/chem/ligands";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Model } from "../store/types";
import { labelTextOf } from "../utils/labelTyping";

/**
 * Why a label is words (`keptAsWords`): letters that read as `"nothing"`; a `"compound"` on a bond; `"+"` or `"-"`, a compound's that is a
 * group with that charge - NMe3, BF3; `"charged"`, one that is nothing there with the charge set at it; or an atom with what it carries
 * that has fewer bonds than it takes - CHOH, CO or OCH2O at an end, NMe2 with a +, a group's ion on no bond, NMe3+ -, a group once the rest are drawn; or
 * `"ends"`, a piece of a chain that does not say which of its ends is on which of its two bonds - C(O)O with both on one side.
 */
export type Words = "nothing" | "compound" | "charged" | "ends" | "+" | "-" | { takes: number; has: number };

/** A group that has fewer bonds than it takes, and is read all the same (`shortLabel`): NMe or CHPh at the end of a chain. `full`, how it is written with the H it lacks: NHMe, CH2Ph. */
export type Short = { takes: number; has: number; short: true; full?: string };

const COUNTS = ["none", "one", "two", "three", "four"];

/**
 * What is said of such a label: "NMe3 takes this bond only as NMe3+: ...". `has`, where it is said that its atom has fewer bonds, how
 * ("this atom has one"); `on`, the bond a compound's is on.
 */
export function wordsSaid(label: string, as: Exclude<Words, "nothing"> | Short, { has = "this atom has", on = "this" }: { has?: string; on?: "this" | "a" } = {}): string {
  if (typeof as === "object" && "short" in as) return `${label} takes ${COUNTS[as.takes]} bonds, and ${has} ${COUNTS[as.has]}: draw the other${as.takes - as.has > 1 ? "s" : ""}${as.full ? `, or write ${as.full}` : ""}.`;
  if (typeof as === "object" && as.takes === 1) return `${label} takes one bond, and ${has} none: it is kept as words until that is drawn.`;
  if (typeof as === "object") return `${label} takes ${COUNTS[as.takes]} bonds, and ${has} ${COUNTS[as.has]}: it is kept as words until the other${as.takes - as.has > 1 ? "s are" : " is"} drawn.`;
  if (as === "+" || as === "-") return `${label} takes ${on} bond only as ${label}${as}: it is kept as words until its ${as} is set.`;
  if (as === "ends") return `${label} does not say which of its ends is on which bond: it is kept as words until one bond is on its left and one on its right.`;
  if (as === "charged") return `${label} does not fit its bonds: it is kept as words.`;
  return `${label} is a compound, not a group, so with ${on} bond on it, it is kept as words.`;
}

/** What a notice of such a label is headed. */
export const wordsHead = (as: Words | Short): string => (typeof as === "object" && "short" in as ? "One bond too few" : "Kept as words");

/** How many bonds the label of atom `id` takes and has where it is a group with fewer than it takes (lib/chem/labelOnBonds `shortOfBonds`), and no electron of it is unpaired; null for any other. */
export function shortLabel(model: Pick<Model, "atoms" | "bonds">, id: number, beside = standingBeside(model)): Short | null {
  const a = model.atoms.find((x) => x.id === id);
  if (!a || a.abbrev || a.radical || isElementSymbol(a.el) || a.el === "R#" || a.el === "*") return null;
  const ways = beside(id);
  const read = labelOnBonds(a, ways);
  const short = shortOfBonds(a, read, ways);
  return short && { ...short, short: true, full: writtenFull(a, read!, short.takes - short.has, ways) };
}

/**
 * The label of `a`, read on its bonds as `read`, with the H it lacks where it has `by` fewer of them than it takes: NHMe of NMe, NHiPr of
 * NiPr. What a chemist writes who means it so, and only where that reads there as the same group with those H: PHOMe is no POMe, its O a
 * P=O.
 */
function writtenFull(a: Model["atoms"][number], read: OnBonds, by: number, ways: readonly WayOut[]): string | undefined {
  const { el } = read.s.atoms[read.s.attach[0] ?? 0];
  const h = (n: number) => `H${n > 1 ? n : ""}`;
  // (at the atom, first in the label or last, as at a bond on its right; the H written there counted with them, or a name's own first letter: NHex)
  const texts = [
    a.el.replace(new RegExp(`^${el}H(\\d*)`), (_, n: string) => el + h(by + Number(n || 1))),
    a.el.replace(new RegExp(`^${el}`), el + h(by)),
    a.el.replace(new RegExp(`H(\\d*)${el}$`), (_, n: string) => h(by + Number(n || 1)) + el),
    a.el.replace(new RegExp(`${el}$`), h(by) + el),
  ];
  const wanted = withHydrogens(read, by);
  // (never an H put before the O of an oxide with a group after it: PHOPh, written for POPh, is read by its letters as P-O-Ph)
  const oxide = read.s.bonds.some((b) => b.order === 2 && [b.a1, b.a2].includes(read.s.attach[0] ?? 0) && [b.a1, b.a2].some((i) => read.s.atoms[i].el === "O"));
  const overOxide = new RegExp(`^${el}H\\d*O(?=[A-Z(])`);
  const full = texts.find((text) => {
    if (oxide && overOxide.test(text)) return false;
    const as = { ...a, el: text };
    const on = text === a.el ? null : labelOnBonds(as, ways);
    return on && !shortOfBonds(as, on, ways) && sameStructure(withHydrogens(on, 0), wanted);
  });
  return full && labelTextOf({ ...a, el: full });
}

/** Whether a label is a group's ion on the one bond it takes, and nothing where it has none: NMe3+, CO2-, SO3-. */
const ionOfOneBond = (label: string): boolean => !!chargeWritten(label) && !!readOnBonds(label, [{ order: 1 }]);

/** What the label of atom `id` is where it is words; null where it is an element, a group or a sign for one. `beside`: the page's own `standingBeside`, made once where many labels are asked. */
export function keptAsWords(model: Pick<Model, "atoms" | "bonds">, id: number, beside = standingBeside(model)): Words | null {
  const a = model.atoms.find((x) => x.id === id);
  if (!a || a.abbrev || isElementSymbol(a.el) || a.el === "R#" || a.el === "*") return null;
  const ways = beside(id);
  if (ways.length && labelRead(a, ways)) return null;
  const alone = ways.length ? null : bondsWantedAlone(a.el);
  const short = alone != null ? { takes: alone, has: 0 } : ways.length ? bondsWanted(a, ways) : null;
  if (short) return short;
  if (endsUntold(a, ways)) return "ends";
  const charge = chargeWanted(a, ways);
  if (charge) return charge > 0 ? "+" : "-";
  // (what stands alone for a small molecule - CO2, N2 - is that: lib/chem/labelOnBonds `moleculeAlone`)
  if (!ways.length && ionOfOneBond(a.el) && !labelRead(a, ways)) return { takes: 1, has: 0 };
  if (readsAsNothing(a.el)) return ways.length || !labelRead(a, ways) ? "nothing" : null;
  return ways.length && abbreviationOf(a.el) ? (a.charge ? "charged" : "compound") : null;
}

/**
 * The first label a change of its bonds, of what they go to, or of its charge, has made words, and what it is there: a compound's that a
 * bond is drawn to, or whose metal is a carbon now, or an atom's with what it carries that has lost one of the two it takes - CHOH with
 * its neighbour deleted, and NMe, which is read and lacks a bond. Null where none has become so. A label is read by its own atom, its
 * bonds and what they go to: only those are asked that have another of these now, so that a page of 500 labels is typed on as an empty one.
 */
export function madeWords(before: Pick<Model, "atoms" | "bonds">, after: Pick<Model, "atoms" | "bonds">): { atom: number; label: string; as: Exclude<Words, "nothing"> | Short } | null {
  const was = new Map(before.atoms.map((a) => [a.id, a]));
  const changed = new Set(after.atoms.flatMap((a) => (was.get(a.id) === a ? [] : [a.id])));
  const asked = new Set(changed);
  const bondsWere = new Map(before.bonds.map((b) => [b.id, b]));
  const ends = (b: Model["bonds"][number]) => asked.add(b.a).add(b.b);
  for (const b of after.bonds) {
    if (bondsWere.get(b.id) !== b || changed.has(b.a) || changed.has(b.b)) ends(b);
    bondsWere.delete(b.id);
  }
  for (const b of bondsWere.values()) ends(b);
  const [now, then] = [standingBeside(after), standingBeside(before)];
  for (const x of after.atoms) {
    if (!asked.has(x.id) || x.abbrev || isElementSymbol(x.el) || was.get(x.id)?.el !== x.el) continue;
    const as = keptAsWords(after, x.id, now) ?? shortLabel(after, x.id, now);
    if (as && as !== "nothing" && !keptAsWords(before, x.id, then) && !shortLabel(before, x.id, then)) return { atom: x.id, label: labelTextOf(x), as };
  }
  return null;
}

/** The first of these atoms, put down with the bonds they were copied with, whose label has fewer than it takes: CHOH or NMe cut from one of its two. */
export function cutShort(model: Pick<Model, "atoms" | "bonds">, ids: Iterable<number>): { atom: number; label: string; as: Exclude<Words, "nothing"> | Short } | null {
  const beside = standingBeside(model);
  for (const id of ids) {
    const as = keptAsWords(model, id, beside) ?? shortLabel(model, id, beside);
    if (as && typeof as === "object") return { atom: id, label: labelTextOf(model.atoms.find((a) => a.id === id)!), as };
  }
  return null;
}
