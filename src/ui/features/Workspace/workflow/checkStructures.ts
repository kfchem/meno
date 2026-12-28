/**
 * *Check structures*, Meno's (docs/WORKFLOWS.md, *Check structures*): each
 * structure drawn kept as drawn - never one changed, but where the
 * chemist says which atom carries an H its file does not place
 * (workflow/carriersAsked) - or set aside, saying why. All of it Meno's own reading of the drawing: its parts, as the page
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
import { adductOf } from "../../../../lib/chem/abbreviations";
import { electronsOf, type PieceElectrons } from "../../../../lib/chem/electrons";
import { countedDrawn, type CountedDrawn } from "../../../../lib/chem/molWriter";
import { alwaysIonic, ionic, metal } from "../../../../lib/chem/perception/elements";
import { allylEndsNotGiven } from "../chem/identityOf";
import { partsAsked } from "../chem/make3d";
import { marksOf } from "../chem/marks";
import type { AskedAnswer, Model } from "../store/types";
import { chosenBy, PAIR, RADICAL } from "./answers";
import type { Open } from "./asked";

/** What *Check structures* looks for, each set aside unless its option keeps it. */
export const CHECKS = ["parts", "valence", "electrons", "radicals"] as const;
export type Check = (typeof CHECKS)[number];

/** The option that says what is done with a structure whose electrons in no bond the drawing does not say are paired: set aside, or asked about (workflow/asked). */
export const UNSAID = "unsaid";

/** The option that says what is done with a structure with an H on an aromatic ring that its file does not place: kept as drawn, or asked about (workflow/carriersAsked). */
export const CARRIER = "carrier";

/** Its options: each finding set aside, or kept. */
export const CHECK_OPTIONS: readonly Option[] = [
  { id: "parts", label: "More than one part (a salt, an adduct, a mixture)", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep" }], default: "aside" },
  { id: "valence", label: "An atom with more bonds than it can have", brief: "Too many bonds", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep as drawn" }], default: "aside" },
  { id: "electrons", label: "A part with no electrons (H+)", brief: "H+", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep" }], default: "aside" },
  { id: "radicals", label: "Radicals", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep" }], default: "aside" },
  { id: UNSAID, label: "Electrons in no bond, paired or not", brief: "Paired or not", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "ask", label: "Ask" }], default: "aside", quiet: true, when: { id: "radicals", in: ["aside"] } },
  { id: CARRIER, label: "An aromatic N-H the file does not place", brief: "N-H not placed", type: "choice", choices: [{ value: "keep", label: "Keep as drawn" }, { value: "ask", label: "Ask" }], default: "keep", quiet: true },
];

/**
 * What is said of one structure: kept as drawn - with, where it could not
 * be told whether it is a radical, the atoms that leave it open, by their
 * elements or labels: `untold`, or `odd` where its electrons are an odd
 * number all the same, and those whose hydrogens the drawing leaves open
 * (`hydrogens`: a ring's N on a metal), and whether a C=C on a metal in it
 * was read as an alkyne's complex and may have been meant for an alkene
 * (`alkyne`), and whether a group on the end of an allyl on a metal is
 * drawn neither syn nor anti (`ends`) - or set aside with why and its kind; one whose electrons the
 * drawing does not say are paired, with the atoms drawn that hold them, by
 * id, and what it is once they are said to be (`open`).
 */
export type Checked = Kept | { aside: string; kind: string; open?: { atoms: number[]; paired: Checked } };
type Kept = { as: "drawn"; untold?: string[]; odd?: string[]; hydrogens?: string[]; alkyne?: true; ends?: true };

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
 * `PieceElectrons`), its atoms themselves in place of their indices - those
 * that may hold a pair or not with the atom drawn each is in, by id.
 */
export type ReadPiece = { atoms: ReadAtom[]; electrons: number | null; unpaired: ReadAtom[]; either: (ReadAtom & { id?: number })[]; beyond: ReadAtom[]; multiplicity: number | null; oxygen?: true };

/** What Meno reads of a structure drawn, for `checked`: how many parts it has, its atoms with too many bonds, and its pieces' electrons; its atoms on a metal whose hydrogens the drawing leaves open (`open`), and whether a C=C on one is read as an alkyne's complex (`alkyne`; lib/chem/perception/faceOn); where it has no part, what is drawn in place of one (`alone`). */
export type ReadStructure = { parts: number; over: { el: string }[]; pieces: ReadPiece[]; open?: { el: string }[]; alkyne?: true; ends?: true; alone?: { el: string }[] };

/** A structure drawn as the step reads it. A label that is no structure alone - an R, one Meno does not know - is none of its parts. */
export function readOf(drawn: Model): ReadStructure {
  const parts = partsAsked(drawn, drawn.atoms.map((a) => a.id)).map(partOf);
  const pieces = parts.flatMap((p) => p.pieces);
  if (!parts.length) return { parts: 0, over: [], pieces, alone: [...countedDrawn(drawn).unnamed.values()].map((el) => ({ el })) };
  // (of the drawing itself: a part as it is asked about has a ligand's lines made one bond, which says that it is an alkene)
  const { atoms, bonds } = countedDrawn(drawn);
  const open = faceOnOpen(atoms, bonds, valenceOrders(atoms, bonds)).map((i) => ({ el: atoms[i].el }));
  return {
    parts: parts.reduce((n, p) => n + p.count, 0),
    over: overOf(drawn),
    pieces,
    ...(open.length ? { open } : {}),
    ...(faceOnAsAlkyne(atoms, bonds).length ? { alkyne: true as const } : {}),
    ...(allylEndsNotGiven(drawn).length ? { ends: true as const } : {}),
  };
}

/**
 * One structure drawn, as the page tells its structures apart: its pieces, its labels written out, and how many parts it is. What a label
 * alone writes with a dot between is read apart and added up (CuCl·ZnCl2 is two parts); and of each, every ion and every molecule is
 * one - K2CO3's two K+ and its CO3(2-) - and a formula of several metals as `compoundOf` says. Structures the chemist made one (`joined`)
 * are one.
 */
function partOf(part: Model): { pieces: ReadPiece[]; count: number } {
  const out = countedDrawn(part);
  const { atoms, bonds, unnamed, stars } = out;
  const said = (i: number): ReadAtom => ({ el: unnamed.get(i) ?? atoms[i].el, charge: atoms[i].charge ?? 0 });
  const counted = (together: readonly number[] = []) => electronsOf(atoms, bonds, { unnamed: new Set(unnamed.keys()), stars, together });
  const read = (p: PieceElectrons): ReadPiece => ({
    atoms: p.atoms.map(said),
    electrons: p.electrons,
    unpaired: p.unpaired.map(said),
    either: p.either.map((i) => ({ ...said(i), id: out.at[i] })),
    beyond: p.beyond.map(said),
    multiplicity: p.multiplicity,
    ...(p.oxygen ? { oxygen: p.oxygen } : {}),
  });
  const found = counted();
  const pieces = found.map(read);
  if (pieces.length < 2 || part.atoms.some((a) => a.joined != null)) return { pieces, count: 1 };
  const { abbrev, ...a } = part.atoms[0];
  const adduct = part.atoms.length === 1 ? adductOf(a.el) : null;
  if (adduct) {
    // (what is set on the label - a charge, dots, hydrogens - is on its first molecule alone, where the label written out has it)
    const each = adduct
      .flatMap(({ label, count }) => Array<string>(count).fill(label))
      .map((el, n) => partOf({ ...part, atoms: [n ? { id: a.id, x: a.x, y: a.y, r: a.r, el } : { ...a, el }] }));
    // (the atoms a file gave the label are its own: only which molecules they are is the text's to say)
    return { pieces: abbrev ? pieces : each.flatMap((p) => p.pieces), count: each.reduce((n, p) => n + p.count, 0) };
  }
  const metals = found.filter((p) => p.atoms.some((i) => metal.has(atoms[i].el)));
  // (an ion of several metals is written out with its charge on one of them: that half goes with the ones without. A metal ion alone is not one)
  const held = metals.some((p) => !p.charge) ? metals.filter((p) => !p.charge || p.atoms.length > 1) : [];
  if (held.length < 2) return { pieces, count: pieces.length };
  const of = held.flatMap((p) => p.atoms);
  const { cations, compound } = compoundOf(out, of);
  const beside = pieces.length - held.length + cations;
  // (one compound's electrons counted together: the formula does not say how they are shared out)
  return compound ? { pieces: counted(of).map(read), count: beside + 1 } : { pieces, count: beside + held.length };
}

/**
 * What a formula of several metals is that is written out as pieces each round one of them (their `atoms`), and not all of them charged:
 * one compound or one ion, whose ligands hold its metals together though the formula does not say which (Rh2(OAc)4, Al2Me6, Li4Me4, the
 * anion Al2Cl7). What tells a salt from it is a metal that is a cation, each a part of its own (`cations`): Na, K, Rb and Cs always, and Li
 * bonded to no carbon, a pi ligand counted as carbon, as a condensed formula binds them (lib/chem/condensed); and any metal of group 1 or 2
 * beside one of a later group, which holds the ligands: K2PtCl4 and Li2CuCl4 are three parts, BaPtCl4 two. With no metal but cations there
 * is no `compound`: each piece's own is a part (Na2Cl2 is four).
 */
function compoundOf({ atoms, bonds, stars }: CountedDrawn, of: readonly number[]): { cations: number; compound: boolean } {
  const metals = of.filter((i) => metal.has(atoms[i].el));
  const group = (i: number) => ionic.get(atoms[i].el) ?? 3;
  const latest = Math.max(...metals.map(group));
  const carbon = (i: number) => atoms[i].el === "C" || stars.has(i);
  const onCarbon = (i: number) => bonds.some((b) => (b.a === i && carbon(b.b)) || (b.b === i && carbon(b.a)));
  const cations = metals.filter((i) => alwaysIonic.has(atoms[i].el) || group(i) < latest || (atoms[i].el === "Li" && !onCarbon(i))).length;
  return { cations, compound: cations < metals.length };
}

/**
 * One structure checked: the first finding not kept, in this order - more
 * than one part (a salt, an adduct, a mixture); an atom with more bonds than
 * it can have (those Meno's rule marks in the structure drawn, by their
 * elements);
 * a part with no electrons (H+); a radical - an atom with an electron
 * unpaired, a part of an odd number of electrons, or O2; an atom with electrons
 * in no bond that the drawing does not say are paired - else kept as drawn,
 * the atoms that leave open whether it is a radical named with it. One with
 * a transition metal and an odd number of electrons - Cu(II), Fe(III) - is
 * kept too: an unpaired electron of the metal's own makes no radical
 * (lib/chem/electrons), but that there is one is known, and is said.
 * One with no part to check, a label alone, is set aside, saying so.
 * Of one kept, the atoms whose hydrogens the drawing leaves open are named,
 * and a C=C on a metal read as an alkyne's complex is told of, and an allyl
 * on a metal with a group on its end neither syn nor anti.
 */
export function checked(read: ReadStructure, keep: ReadonlySet<Check>): Checked {
  const found = judged(read, keep);
  if ("open" in found && found.open) return { ...found, open: { ...found.open, paired: withLeftOpen(found.open.paired, read) } };
  return withLeftOpen(found, read);
}

/** One kept, with the atoms whose hydrogens the drawing leaves open, and whether a C=C on a metal in it was read as an alkyne's complex, and whether an allyl's end is given no side. */
function withLeftOpen(found: Checked, read: ReadStructure): Checked {
  if (!("as" in found)) return found;
  return { ...found, ...(read.open?.length ? { hydrogens: [...new Set(read.open.map((a) => a.el))] } : {}), ...(read.alkyne ? { alkyne: true as const } : {}), ...(read.ends ? { ends: true as const } : {}) };
}

const ODD = "a radical: an odd number of electrons, so at least one unpaired";

/** `checked`, but for the hydrogens left open. */
function judged(read: ReadStructure, keep: ReadonlySet<Check>): Checked {
  const { parts, over, pieces, alone } = read;
  if (!parts) return { aside: alone?.length ? `no structure to check: ${described(alone)} alone` : "no structure to check", kind: "unreadable" };
  if (!keep.has("parts") && parts > 1) return { aside: `${parts} parts (a salt, an adduct, or a mixture)`, kind: "parts" };
  if (!keep.has("valence") && over.length) return { aside: `an atom with more bonds than it can have (${described(over)})`, kind: "valence" };
  if (!keep.has("electrons")) {
    const bare = pieces.find((p) => p.electrons != null && p.electrons <= 0);
    if (bare) return { aside: `a part with no electrons (${partFormula(bare.atoms)})`, kind: "no electrons" };
  }
  if (keep.has("radicals")) return { as: "drawn" };
  const unpaired = pieces.flatMap((p) => p.unpaired);
  if (unpaired.length) return { aside: `a radical: unpaired electrons on ${described(unpaired)}`, kind: "radical" };
  if (pieces.some((p) => p.oxygen)) return { aside: "a radical: O2 has two unpaired electrons, which O=O does not say", kind: "radical" };
  if (pieces.some((p) => p.multiplicity != null && p.multiplicity > 1)) return { aside: ODD, kind: "radical" };
  const either = pieces.flatMap((p) => p.either);
  if (either.length) {
    const atoms = [...new Set(either.flatMap((a) => a.id ?? []))];
    return { aside: `electrons in no bond on ${described(either)}: paired or not, the drawing does not say`, kind: "radical or not", ...(atoms.length ? { open: { atoms, paired: judgedPaired(pieces) } } : {}) };
  }
  return judgedPaired(pieces);
}

/** Pieces with no radical found in them, the electrons in no bond of each paired: kept, with what a metal or a label leaves open - but one of an odd number of electrons that no atom is left to answer for. */
function judgedPaired(pieces: readonly ReadPiece[]): Checked {
  if (pieces.some((p) => p.either.length && !p.beyond.length && p.electrons != null && p.electrons % 2 !== 0)) return { aside: ODD, kind: "radical" };
  const beyond = [...new Set(pieces.flatMap((p) => p.beyond.map((a) => a.el)))];
  if (!beyond.length) return { as: "drawn" };
  // (all its pieces' together, as one structure's)
  const electrons = pieces.reduce<number | null>((n, p) => (n == null || p.electrons == null ? null : n + p.electrons), 0);
  return electrons != null && electrons % 2 !== 0 ? { as: "drawn", odd: beyond } : { as: "drawn", untold: beyond };
}

/** What *Check structures* asks of one whose electrons in no bond may be paired or not: its atoms by their places in the structure drawn. None of any other. */
export function electronsOpen(a: Checked, drawn: Model): Open | null {
  if (!("open" in a) || !a.open) return null;
  const at = new Set(a.open.atoms);
  return { kind: "electrons", said: a.aside, atoms: drawn.atoms.flatMap((x, i) => (at.has(x.id) ? [i] : [])), bonds: [], choices: [], every: 0 };
}

/** One asked about, as it was answered: its electrons paired - kept, or set aside for what else is known of it -, a radical, or set aside as it was. */
export function electronsAnswered(a: Checked, given: Pick<AskedAnswer, "choice" | "by">): Checked {
  if (!("open" in a) || !a.open) return a;
  const { open, ...aside } = a;
  if (given.choice === PAIR) return open.paired;
  if (given.choice === RADICAL) return { aside: `a radical: ${aside.aside.split(":")[0]}, ${chosenBy(given)}`, kind: "radical" };
  return aside;
}

/**
 * Structures drawn read and checked one after another (`readOf`, `checked`),
 * in turns that let the page go on between two of them where one is up
 * (`due`; ../utils/inTurns): how many are done, at each.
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
 * complex, and how the alkene is drawn, and how many have a group on the
 * end of an allyl on a metal that is drawn neither syn nor anti.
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
  const ends = answers.filter((a) => "as" in a && a.ends).length;
  const noSide = ends ? [`${ends} with an allyl's syn or anti not given`] : [];
  return [...line("untold", "not checked for radicals"), ...line("odd", "kept with an odd number of electrons"), ...line("hydrogens", "with hydrogens the drawing leaves open"), ...asAlkyne, ...noSide].join(" \u00b7 ") || null;
}

/** How many of the atoms that leave it open the step's line names. */
const UNTOLD_NAMED = 3;

/** The atoms of a structure drawn with more bonds than they can have, by Meno's rule, each by its element - a label's by the atom that carries its bonds. */
export function overOf(drawn: Model): { el: string }[] {
  const byId = new Map(drawn.atoms.map((a) => [a.id, a]));
  return [...marksOf(drawn, { written: true }).valence].map(([id, p]) => ({ el: p.as ?? byId.get(id)?.el ?? "" }));
}
