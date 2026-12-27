/**
 * A group or a ring grown at one place of a drawing (docs/EDITOR-2D.md, *A group typed in the field*): what Quick Add's field does
 * with a group typed in it, aimed at an atom or a bond, as one call that touches nothing - the drawing, the atom or bond, the text -
 * giving the edit to make, or why it cannot be made. The field reads what is typed by it as it is typed (`groupRead`), and checks and
 * draws by it (`grownBy`, `putGrown`: utils/quickAddSmiles `groupTyped`, `putDownGroup`); a conversation's `change grow` is the same
 * call (`grow`, conversation/grow), so the two cannot come apart.
 */
import { groupFormula, resolve, ringReading, RING_LEAST, RING_MOST, spiroReading, type Reading } from "../chem/resolve";
import { wordNoFormula } from "../../../../lib/chem/compoundNames";
import { formulaNotReadSaid } from "../../../../lib/chem/formulaNotRead";
import { smilesGroup } from "../../../../lib/chem/abbreviations";
import { structureFormula, type GroupStructure } from "../../../../lib/chem/ligands";
import { joinRefused, ringOnAtom, ringOnBond, ringThroughAtom, type RingJoined } from "./ringBySize";
import { ringGraph } from "./ringsByHand";
import type { EditorState, Model } from "../store/types";

type Pt = { x: number; y: number };

/**
 * Where a group grows: an atom - joined to it by a bond of its own; or a bond - only a ring, fused on it. `pointer`, on a bond: the
 * side the ring goes where the bond's two sides are alike (./ringBySize `ringOnBond`); with none, the upper side.
 */
export type GrowOn = { atom: number } | { bond: number; pointer?: Pt };

/** What a text typed is read as going on: an atom, a bond, or a point on the page (./fieldAim). */
export type GrowsOn = "atom" | "bond" | "point";

/** The edit a group grown makes: a group joined to an atom (store `joinGroup`), or a ring's new atoms and bonds (store `addSolid`). */
export type GrowEdit = { atom: number; group: GroupStructure } | { ring: RingJoined };

/** A group read as one grows: any reading but an element's symbol, which is read as its one atom's group. */
export type GroupReading = Exclude<Reading, { as: "element" }>;

/**
 * A group grown: what was typed read as a group (`reading`) and the edit it makes; or why it cannot be (`why`, in the field's own
 * words), with what it was read as, where it was read as anything.
 */
export type Grown = { ok: true; reading: GroupReading; edit: GrowEdit } | { ok: false; why: string; reading?: GroupReading };

/** Why a group put on a bond is refused, where it is not a ring. */
export const ONLY_RINGS_FUSE = "only a ring is fused on a bond";

/** Why a ring an atom is itself in is refused on a bond. */
export const SPIRO_ON_AN_ATOM = "a spiro ring goes on an atom";

/** Why a ring is refused where it would lie on an atom drawn wherever it went. */
export const NO_PLACE = "there is no free place for it here";

/** The name of the step to undo a ring typed makes (any other group's: ../document `GROUP_STEP`). */
export const RING_STEP = "draw ring";

/**
 * The group a text typed is, as it is put `on` an atom, a bond or a point: a ring's size, the cycloalkyl on an atom, the cycloalkane
 * fused on a bond or on its own (chem/resolve `ringReading`); "spiro 5", the ring the atom is itself in (`spiroReading`), said to be
 * spiro only where that atom is in a ring already (`inRing`: `inRingAlready`); else, on an atom, a group read as an R group is (chem/resolve, `"group"`) - an element's symbol the atom it names, joined by one bond (C, methyl; Cl) - and on a bond or at a point, the same but
 * an element's symbol, only where the text reads as no molecule (`others`): at a point, drawn whole, an H where its bond out was (Ph,
 * benzene; TES, triethylsilane), by its label and formula - a group's name is not the molecule's -, or the compound its short name means
 * alone, by its own name (`ALONE`: TMS, tetramethylsilane). None there for a group bonded by an
 * atom that has the charge written in it - NMe3+, N2+, NMe3+ Cl- -: with no bond that atom would have an electron unpaired that nobody
 * wrote, and with an H it is another ion; such a text is words there (./wordsTyped). Why a SMILES with a "*" cannot be read, wherever it is
 * typed (`problem`); none for any other text, nor for one that reads as a molecule all the same.
 */
export function groupRead(text: string, on: GrowsOn, others: boolean, inRing: () => boolean): GroupReading | { problem: string } | null {
  const ring = ringReading(text, on === "atom" ? "group" : "molecule");
  if (ring) return ring;
  const spiro = on === "point" ? null : spiroReading(text, on === "bond" || inRing());
  if (spiro) return spiro;
  const { readings, problem } = resolve(text, "group");
  const [r] = readings;
  // (a formula's star is Cp*'s - [Cp*RhCl2]2 -, no place to join: a molecule the text reads as is that)
  if (!r) return !others && text.normalize("NFKC").includes("*") ? { problem: problem! } : null;
  // (an element's symbol is a group only on an atom - C, methyl; alone it is a SMILES, read as before)
  if (on !== "atom" && (others || r.as === "element")) return null;
  // (nor is a word a group on its own, letter by letter - no, bath, some: lib/chem/compoundNames)
  if (on !== "atom" && r.as === "label" && wordNoFormula(text, r.label)) return null;
  const g = r.as === "element" ? elementGroup(r) : r;
  if (on !== "point" || g.as === "ring" || g.as === "peptide") return g;
  const compound = g.as === "label" ? ALONE[g.label] : undefined;
  const whole = compound ? { ...smilesGroup(compound.smiles), attach: [] } : wholeAtPoint(g.group, g.as === "smiles");
  if (!whole) return null;
  if (compound) return { typed: g.typed, as: g.as, label: g.label, group: whole, formula: structureFormula(whole), name: compound.name };
  return { typed: g.typed, as: g.as, label: g.label, group: whole, formula: structureFormula(whole) };
}

/**
 * What a group's short name means alone where that is another compound than the group with an H: TMS, the reference of an NMR spectrum,
 * is tetramethylsilane. (TES, TBS and TIPS alone are the silanes: triethylsilane, tert-butyldimethylsilane, triisopropylsilane.)
 */
const ALONE: Readonly<Record<string, { smiles: string; name: string }>> = { TMS: { smiles: "C[Si](C)(C)C", name: "tetramethylsilane" } };

/**
 * A group drawn whole: an H where its bond out was, on an atom whose H are counted for it as on any other. Null where that atom has a
 * charge and no room for one as it is written - NMe3+ - but of a SMILES (`smiles`), whose "*" says there is something.
 */
function wholeAtPoint(group: GroupStructure, smiles: boolean): GroupStructure | null {
  const at = new Set(group.attach.filter((_, k) => !group.lends?.[k]));
  if (!smiles && group.atoms.some((a, i) => at.has(i) && a.charge && a.hs != null)) return null;
  return { ...group, atoms: group.atoms.map((a, i) => (at.has(i) && a.hs != null ? { ...a, hs: a.hs + 1 } : a)), attach: [] };
}

/** What else a text typed on an atom may be there, after its first reading (`groupRead`): Cys bonded by its C=O, and SCy (chem/resolve). */
export const groupsBeside = (text: string, on: GrowsOn): Reading[] => (on === "atom" ? resolve(text, "group").readings.slice(1) : []);

/** Whether what a group is put on is an atom in a ring already (./ringsByHand `ringGraph`): a ring with that atom in it is then spiro. */
export function inRingAlready(drawing: Model, on: GrowOn | { at: Pt }): boolean {
  return "atom" in on && ringGraph(drawing.atoms, drawing.bonds).ringsHolding(on.atom).length > 0;
}

/** What else a ring's size typed on an atom may mean, offered after the ring joined by a bond (`groupRead`): the ring of that size the atom is itself in, named by whether the atom is in a ring already (`inRing`). None for any other reading. */
export function spiroBeside(r: GroupReading, on: GrowsOn, inRing: () => boolean): GroupReading | null {
  return on === "atom" && r.as === "ring" && !r.spiro ? spiroReading(r.typed, inRing()) : null;
}

/** An element's symbol read as a group: that element's one atom, joined by its one bond - labelled as typed (OH), its formula a group's (C, CH3). */
function elementGroup(r: Extract<Reading, { as: "element" }>): Exclude<Reading, { as: "element" | "ring" }> {
  const group: GroupStructure = { atoms: [{ el: r.el, ...(r.charge ? { charge: r.charge } : {}), ...(r.isotope ? { isotope: r.isotope } : {}) }], bonds: [], attach: [0] };
  return { typed: r.typed, as: "label", label: r.typed.normalize("NFKC").trim(), group, formula: groupFormula(group) };
}

/**
 * The group read `r` grown `on` an atom or a bond of `drawing`: the edit, or why not. A ring on an atom, joined by a new bond where
 * there is room (./ringBySize `ringOnAtom`), or with the atom in it (`ringThroughAtom`: two new bonds of the atom's, refused where it
 * has room for one or none, and on a bond); on a bond, fused on it (`ringOnBond`); refused where it would lie on an atom drawn
 * wherever it went (`NO_PLACE`), for it is joined to nothing but what it is put on; any other group on an atom, joined to it by a
 * new single bond (store `joinGroup`), and on a bond refused (`ONLY_RINGS_FUSE`). Refused too where an atom drawn already that a new
 * bond goes to has no room for it (`joinRefused`: a carbon of four bonds, an O of two, a label for a group already bonded). None
 * where the atom - or the bond a ring goes on - is not drawn: nothing there to refuse, and nothing drawn.
 */
export function grownBy(drawing: Model, on: GrowOn, r: Reading): Grown | null {
  const g = r.as === "element" ? elementGroup(r) : r;
  const refused = (why: string): Grown => ({ ok: false, why, reading: g });
  if ("bond" in on && g.as !== "ring") return refused(ONLY_RINGS_FUSE);
  if (g.as === "ring" && g.spiro) return "bond" in on ? refused(SPIRO_ON_AN_ATOM) : spiroGrown(drawing, on.atom, g);
  if ("bond" in on ? !drawing.bonds.some((b) => b.id === on.bond) : !drawing.atoms.some((a) => a.id === on.atom)) return null;
  // (one new bond out of the atom, to an atom of its own: what anything joined to it takes)
  const noRoom = "atom" in on ? joinRefused(drawing, { atoms: [{ x: 0, y: 0 }], bonds: [{ a: { id: on.atom }, b: { new: 0 } }] }) : null;
  if (noRoom) return refused(noRoom);
  if (g.as !== "ring") return "atom" in on ? { ok: true, reading: g, edit: { atom: on.atom, group: g.group } } : null;
  const ring = "bond" in on ? ringOnBond(drawing, on.bond, g.size, on.pointer) : ringOnAtom(drawing, on.atom, g.size);
  if (!ring) return refused(NO_PLACE);
  const why = joinRefused(drawing, ring);
  return why ? refused(why) : { ok: true, reading: g, edit: { ring } };
}

/** The ring `g` with the atom `atom` in it (./ringBySize `ringThroughAtom`): the edit, or why not - the atom has no room for two more bonds, whatever the page has; else the page has none for the ring. */
function spiroGrown(drawing: Model, atom: number, g: GroupReading & { as: "ring" }): Grown | null {
  if (!drawing.atoms.some((a) => a.id === atom)) return null;
  const id = { id: atom };
  const why = joinRefused(drawing, { atoms: [{ x: 0, y: 0 }, { x: 0, y: 0 }], bonds: [{ a: id, b: { new: 0 } }, { a: id, b: { new: 1 } }] });
  if (why) return { ok: false, why, reading: g };
  const ring = ringThroughAtom(drawing, atom, g.size);
  return ring ? { ok: true, reading: g, edit: { ring } } : { ok: false, why: NO_PLACE, reading: g };
}

/**
 * The group `text` grown `on` an atom or a bond of `drawing`, read as Quick Add's field reads it aimed there (`groupRead`), with no
 * molecule read beside it: the edit (`grownBy`), or why it cannot be made - why the text is no group, or no ring's size; on a bond,
 * any group but a ring (`ONLY_RINGS_FUSE`); an atom with no room; an atom or bond not drawn.
 */
export function grow(drawing: Model, on: GrowOn, text: string): Grown {
  const read = groupRead(text, "atom" in on ? "atom" : "bond", false, () => inRingAlready(drawing, on));
  if (read && "problem" in read) return { ok: false, why: formulaNotReadSaid(text)?.said ?? read.problem };
  if (!read) return { ok: false, why: noGroupSaid(text) };
  // (one of two, and nobody here to choose: asked for)
  const { asks } = resolve(text, "group");
  if (asks && "atom" in on) return { ok: false, why: asks };
  return grownBy(drawing, on, read) ?? { ok: false, why: "atom" in on ? NO_ATOM : NO_BOND, reading: read };
}

/** Why there is nothing to grow on, where the atom or the bond named is not drawn. */
export const NO_ATOM = "There is no such atom";
export const NO_BOND = "There is no such bond";

/** Why a text read as no group to grow is none: a whole number out of a ring's sizes; an element's symbol on a bond, no ring; else the reader's own words. */
function noGroupSaid(text: string): string {
  const typed = text.normalize("NFKC").trim();
  const size = /^(?:spiro\s*)?(\d+)$/i.exec(typed)?.[1];
  if (size) return `A ring's size is a whole number from ${RING_LEAST} to ${RING_MOST}, not ${size}`;
  const { readings, problem } = resolve(text, "group");
  return readings.length ? ONLY_RINGS_FUSE : (problem ?? `"${typed}" is not a group, an element or a SMILES with "*"`);
}

/** The edit made through the page's own calls, as one step to undo: a group by `joinGroup` (../document `GROUP_STEP`), a ring by `addSolid` (`RING_STEP`), its new atoms carbons. */
export function putGrown(calls: Pick<EditorState, "joinGroup" | "addSolid">, edit: GrowEdit): void {
  if ("ring" in edit) calls.addSolid(edit.ring.atoms.map((p) => ({ x: p.x, y: p.y, r: 0.9, el: "C" })), edit.ring.bonds, RING_STEP);
  else calls.joinGroup(edit.atom, edit.group);
}
