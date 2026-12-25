/**
 * *Check structures*, Meno's (docs/WORKFLOWS.md, *Check structures*): each
 * structure drawn kept as drawn - never one changed - or set aside, saying
 * why. All of it Meno's own reading of the drawing: its parts, as the page
 * tells its structures apart; too many bonds, the one rule the page marks
 * atoms by (chem/marks `marksOf`); and the electrons of each part, how many
 * and which of them unpaired (lib/chem/electrons). What a drawing does not
 * say - whether a carbene's two electrons are a pair, how a transition
 * metal's own are paired, what an R stands for - is said to be so, never
 * guessed.
 */
import { faceOnAsAlkyne, faceOnOpen } from "../../../../lib/chem/perception/faceOn";
import { valenceOrders } from "../../../../lib/chem/perception/kekule";
import type { Option } from "../../../../lib/options";
import { electronsOf } from "../../../../lib/chem/electrons";
import { countedDrawn } from "../../../../lib/chem/molWriter";
import { partsAsked } from "../chem/make3d";
import { marksOf } from "../chem/marks";
import type { Model } from "../store/types";

/** What *Check structures* looks for, each set aside unless its option keeps it. */
export const CHECKS = ["parts", "valence", "electrons", "radicals"] as const;
export type Check = (typeof CHECKS)[number];

/** Its options: each finding set aside, or kept. */
export const CHECK_OPTIONS: readonly Option[] = [
  { id: "parts", label: "More than one part (a salt, a mixture)", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep" }], default: "aside" },
  { id: "valence", label: "An atom with more bonds than it can have", brief: "Too many bonds", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep as drawn" }], default: "aside" },
  { id: "electrons", label: "A part with no electrons (H+)", brief: "No electrons", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep" }], default: "aside" },
  { id: "radicals", label: "Radicals", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep" }], default: "aside" },
];

/**
 * What is said of one structure: kept as drawn - with, where it could not
 * be told whether it is a radical, the atoms that leave it open, by their
 * elements or labels: `untold`, or `odd` where its electrons are an odd
 * number all the same, and those whose hydrogens the drawing leaves open
 * (`hydrogens`: a ring's N on a metal), and whether a C=C on a metal in it
 * was read as an alkyne's complex and may have been meant for an alkene
 * (`alkyne`) - or set aside with why and its kind.
 */
export type Checked = { as: "drawn"; untold?: string[]; odd?: string[]; hydrogens?: string[]; alkyne?: true } | { aside: string; kind: string };

/** Atoms said as a chemist reads them: their elements, each once, in the order met - "C, O". */
export function described(atoms: readonly { el: string }[]): string {
  return [...new Set(atoms.map((a) => a.el))].join(", ");
}

/** A part as a formula: its elements in the order met, each with how many, and its charge - "H+", "He2+". */
export function partFormula(atoms: readonly { el: string; charge: number }[]): string {
  const counts = new Map<string, number>();
  for (const a of atoms) counts.set(a.el, (counts.get(a.el) ?? 0) + 1);
  const charge = atoms.reduce((q, a) => q + a.charge, 0);
  const sign = charge ? `${Math.abs(charge) > 1 ? Math.abs(charge) : ""}${charge > 0 ? "+" : "-"}` : "";
  return [...counts].map(([el, n]) => (n > 1 ? `${el}${n}` : el)).join("") + sign;
}

/** An atom as the step reads it: its element - or, of one that is no element's, what it is drawn as - and its charge. */
export type ReadAtom = { el: string; charge: number };
/**
 * A connected piece of a structure as the step judges it (lib/chem/electrons
 * `PieceElectrons`), its atoms themselves in place of their indices.
 */
export type ReadPiece = { atoms: ReadAtom[]; electrons: number | null; unpaired: ReadAtom[]; either: ReadAtom[]; beyond: ReadAtom[]; multiplicity: number | null };

/** What Meno reads of a structure drawn, for `checked`: how many parts it has, its atoms with too many bonds, and its pieces' electrons; its atoms on a metal whose hydrogens the drawing leaves open (`open`), and whether a C=C on one is read as an alkyne's complex (`alkyne`; lib/chem/perception/faceOn); where it has no part, what is drawn in place of one (`alone`). */
export type ReadStructure = { parts: number; over: { el: string }[]; pieces: ReadPiece[]; open?: { el: string }[]; alkyne?: true; alone?: { el: string }[] };

/** A structure drawn as the step reads it. A label that is no structure alone - an R, one Meno does not know - is none of its parts. */
export function readOf(drawn: Model): ReadStructure {
  const parts = partsAsked(drawn, drawn.atoms.map((a) => a.id));
  const pieces = parts.flatMap((part) => {
    const { atoms, bonds, unnamed, stars } = countedDrawn(part);
    const said = (i: number): ReadAtom => ({ el: unnamed.get(i) ?? atoms[i].el, charge: atoms[i].charge ?? 0 });
    return electronsOf(atoms, bonds, { unnamed: new Set(unnamed.keys()), stars }).map((p) => ({
      atoms: p.atoms.map(said),
      electrons: p.electrons,
      unpaired: p.unpaired.map(said),
      either: p.either.map(said),
      beyond: p.beyond.map(said),
      multiplicity: p.multiplicity,
    }));
  });
  if (!parts.length) return { parts: 0, over: [], pieces, alone: [...countedDrawn(drawn).unnamed.values()].map((el) => ({ el })) };
  // (of the drawing itself: a part as it is asked about has a ligand's lines made one bond, which says that it is an alkene)
  const { atoms, bonds } = countedDrawn(drawn);
  const open = faceOnOpen(atoms, bonds, valenceOrders(atoms, bonds)).map((i) => ({ el: atoms[i].el }));
  return { parts: parts.length, over: overOf(drawn), pieces, ...(open.length ? { open } : {}), ...(faceOnAsAlkyne(atoms, bonds).length ? { alkyne: true as const } : {}) };
}

/**
 * One structure checked: the first finding not kept, in this order - more
 * than one part (a salt, a mixture); an atom with more bonds than it can
 * have (those Meno's rule marks in the structure drawn, by their elements);
 * a part with no electrons (H+); a radical - an atom with an electron
 * unpaired, or a part of an odd number of electrons; an atom with electrons
 * in no bond that the drawing does not say are paired - else kept as drawn,
 * the atoms that leave open whether it is a radical named with it. One with
 * a transition metal and an odd number of electrons - Cu(II), Fe(III) - is
 * kept too: an unpaired electron of the metal's own makes no radical
 * (lib/chem/electrons), but that there is one is known, and is said.
 * One with no part to check, a label alone, is set aside, saying so.
 * Of one kept, the atoms whose hydrogens the drawing leaves open are named,
 * and a C=C on a metal read as an alkyne's complex is told of.
 */
export function checked(read: ReadStructure, keep: ReadonlySet<Check>): Checked {
  const found = judged(read, keep);
  if (!("as" in found)) return found;
  return { ...found, ...(read.open?.length ? { hydrogens: [...new Set(read.open.map((a) => a.el))] } : {}), ...(read.alkyne ? { alkyne: true as const } : {}) };
}

/** `checked`, but for the hydrogens left open. */
function judged(read: ReadStructure, keep: ReadonlySet<Check>): Checked {
  const { parts, over, pieces, alone } = read;
  if (!parts) return { aside: alone?.length ? `no structure to check: ${described(alone)} alone` : "no structure to check", kind: "unreadable" };
  if (!keep.has("parts") && parts > 1) return { aside: `${parts} parts (a salt, or a mixture)`, kind: "parts" };
  if (!keep.has("valence") && over.length) return { aside: `an atom with more bonds than it can have (${described(over)})`, kind: "valence" };
  if (!keep.has("electrons")) {
    const bare = pieces.find((p) => p.electrons != null && p.electrons <= 0);
    if (bare) return { aside: `a part with no electrons (${partFormula(bare.atoms)})`, kind: "no electrons" };
  }
  if (keep.has("radicals")) return { as: "drawn" };
  const unpaired = pieces.flatMap((p) => p.unpaired);
  if (unpaired.length) return { aside: `a radical: unpaired electrons on ${described(unpaired)}`, kind: "radical" };
  if (pieces.some((p) => p.multiplicity != null && p.multiplicity > 1)) return { aside: "a radical: an odd number of electrons, so at least one unpaired", kind: "radical" };
  const either = pieces.flatMap((p) => p.either);
  if (either.length) return { aside: `electrons in no bond on ${described(either)}: paired or not, the drawing does not say`, kind: "radical or not" };
  const beyond = [...new Set(pieces.flatMap((p) => p.beyond.map((a) => a.el)))];
  if (!beyond.length) return { as: "drawn" };
  // (all its pieces' together: a label's two halves, Rh2(OAc)4's, written out with no bond between them, are one structure's)
  const electrons = pieces.reduce<number | null>((n, p) => (n == null || p.electrons == null ? null : n + p.electrons), 0);
  return electrons != null && electrons % 2 !== 0 ? { as: "drawn", odd: beyond } : { as: "drawn", untold: beyond };
}

/**
 * Structures drawn read and checked one after another (`readOf`, `checked`),
 * in turns that let the page go on between two of them where one is up
 * (`due`; ./meno `inTurns`): how many are done, at each.
 */
export function* checkedInTurns(drawn: readonly Model[], keep: ReadonlySet<Check>, due: () => boolean): Generator<number, Checked[]> {
  const answers: Checked[] = [];
  for (const m of drawn) {
    if (answers.length && due()) yield answers.length;
    answers.push(checked(readOf(m), keep));
  }
  return answers;
}

/**
 * What the step's line adds of those it kept whose electrons the drawing
 * does not tell, each with the atoms that leave them open: how many could
 * not be told to be radicals or not - "2 not checked for radicals (Fe, R)" -
 * and how many have an odd number of them, so at least one unpaired - "1
 * kept with an odd number of electrons (Cu)" - and how many hold a ligand
 * whose hydrogens it does not tell: "1 with hydrogens the drawing leaves
 * open (N)" - and how many have a C=C on a metal read as an alkyne's
 * complex, and how the alkene is drawn.
 */
export function untoldSaid(answers: readonly Checked[]): string | null {
  const line = (of: "untold" | "odd" | "hydrogens", words: string) => {
    const found = answers.flatMap((a) => ("as" in a && a[of] ? [a[of]] : []));
    if (!found.length) return [];
    const named = [...new Set(found.flat())];
    const shown = named.length > UNTOLD_NAMED ? [...named.slice(0, UNTOLD_NAMED), "others"] : named;
    return [`${found.length} ${words} (${shown.join(", ")})`];
  };
  const alkynes = answers.filter((a) => "as" in a && a.alkyne).length;
  const asAlkyne = alkynes ? [`${alkynes} with a C=C on a metal read as an alkyne complex (an alkene: one line to the middle of the C=C, or dashed lines)`] : [];
  return [...line("untold", "not checked for radicals"), ...line("odd", "kept with an odd number of electrons"), ...line("hydrogens", "with hydrogens the drawing leaves open"), ...asAlkyne].join(" \u00b7 ") || null;
}

/** How many of the atoms that leave it open the step's line names. */
const UNTOLD_NAMED = 3;

/** The atoms of a structure drawn with more bonds than they can have, by Meno's rule, each by its element - a label's by the atom that carries its bonds. */
export function overOf(drawn: Model): { el: string }[] {
  const byId = new Map(drawn.atoms.map((a) => [a.id, a]));
  return [...marksOf(drawn).valence].map(([id, p]) => ({ el: p.as ?? byId.get(id)?.el ?? "" }));
}
