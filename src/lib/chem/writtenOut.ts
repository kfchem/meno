/**
 * A drawing with each label written out as the atoms it stands for, as a file holds it (./molWriter), and what is counted of a drawing so:
 * its elements, its charges, and the atoms with too many bonds. Counting lays nothing out, and does not reach the layout engine.
 */
import { abbreviationStructure } from "./abbreviations";
import { ELEMENTS } from "./elements";
import { elementBeside } from "./labelOnBonds";
import { heldAsItLies, labelRead, standingBeside, unplacedAbbreviation, unplacedBoundLigand, waysOf, type WayOut } from "./labelRead";
import { boundByName } from "./ligands";
import { greatest } from "./lists";
import type { AbbreviationStructure, AtomChem, BondChem } from "./molecule";
import { openInLine } from "./openAtLabel";
import { hydrogenIsotope, takesLentPair } from "./perception/elements";
import { bondingPairs, isQuadruple } from "./perception/graph";
import { takenByLine, type CountedAtom, type CountedBond } from "./perception/hydrogens";
import { overBonded, type OverBond } from "./perception/overBonded";
import { unitsOnto } from "./repeatCount";
import { eitherSymbol, groupSymbols } from "./symbolOnBonds";
import type { DrawingBond } from "../layout/drawingOf";
import { isMetal } from "../layout/perceive";

/** An atom to write: what it is (./molecule), and where, in the editor's world units. */
export type WriterAtom = AtomChem & { id: number; x: number; y: number; /** The depth a drawing in perspective keeps it at. */ z?: number; magnified?: number };
/** A bond to write, between two atoms by id, as the editor holds it. */
export type WriterBond = BondChem & {
  a: number;
  b: number;
  order: 1 | 2 | 3;
  stereo?: "up" | "down" | "wavy" | "either" | "none";
  /** The atom (by id, `a` or `b`) a wedge is narrow at; none given, the end with more bonds. */
  narrow?: number;
  /** How it is drawn beyond what it is: a ring's front edge bold, and wedges to it; a plain single one dashed is half a bond where bonds are counted for a mark (`overBondedDrawn`). */
  display?: DrawingBond["display"];
  dative?: boolean;
};
export type WriterModel = { atoms: WriterAtom[]; bonds: WriterBond[] };

export const ELEMENT_SYMBOLS = new Set(ELEMENTS.map((e) => e.symbol));

/** The atom types "CTfile Formats" reserves: written as they are. */
const RESERVED = new Set(["A", "Q", "X", "M", "R", "*", "LP", "R#", "L"]);

/** An abbreviation Sgroup to write: its atoms by id (the labelled atom's first) and its label. */
export type Sup = { label: string; atoms: number[] };

/** Whether an atom is written as it is drawn, an element's atom - no label, group or list to write out - as most are. */
const writtenAsIs = (a: WriterAtom): boolean => ELEMENT_SYMBOLS.has(a.el) && !a.abbrev && !a.list && !eitherSymbol(a.el);

/** How `prepared` places the atoms a label stands for, from its bonds: a group's or a molecule's, and a ligand's as it is bound to a metal. */
export type Placing = {
  label: (label: WriterAtom, neighbour: WayOut | readonly WayOut[] | null) => AbbreviationStructure | null;
  ligand: (label: WriterAtom, toMetal: WayOut) => AbbreviationStructure | null;
};

/** Each at the label's own place: for what counts them, which lays nothing out. */
const UNPLACED: Placing = { label: unplacedAbbreviation, ligand: unplacedBoundLigand };

/** `UNPLACED`, a compound of several metals whose formula does not say what holds them left as words, as a file has it (./abbreviationPlace `placedAbbreviation`). */
const UNPLACED_AS_WRITTEN: Placing = { ...UNPLACED, label: (label, neighbour) => (labelRead(label, waysOf(neighbour))?.untold ? null : unplacedAbbreviation(label, neighbour)) };

/**
 * The structure as a file holds it: each abbreviation written out - the
 * atoms a file gave it, or the dictionary's, placed - its labelled atom
 * become the atom it is attached by, where it was, and the rest after the
 * drawing's atoms, so that those keep their places; the abbreviation
 * Sgroups that say how they were shown; and every other label that is not
 * an element nor a reserved type, an alias on a star atom. `placing`: how a
 * label's atoms are placed - laid out, or, for what counts them, not (`UNPLACED`).
 * `sideless`: the double bonds into a label the dictionary drew out, the group
 * on one side of them only because it has to lie somewhere (`withSidesOpen`).
 */
export function prepared(model: WriterModel, placing: Placing): { model: WriterModel; sups: Sup[]; aliases: Map<number, string>; sideless: Set<WriterBond> } {
  const atoms = model.atoms.map((a) => ({ ...a }));
  const bonds = model.bonds.map((b) => ({ ...b }));
  const sups: Sup[] = [];
  const aliases = new Map<number, string>();
  const sideless = new Set<WriterBond>();
  const held = new Set<number>();
  // (the bonds a label lends its pair by, each as it was drawn)
  const lentBy = new Map<WriterBond, WriterBond>();
  let nextId = Math.max(0, greatest(model.atoms.map((a) => a.id))) + 1;
  const byId = new Map(atoms.map((a) => [a.id, a]));
  const beside = standingBeside(model);
  const groups = groupSymbols(model);
  for (const a of model.atoms) {
    // (an element's atom, as most are, written as it is - without going through the bonds for it)
    if (writtenAsIs(a)) continue;
    const touching = bonds.filter((b) => b.a === a.id || b.b === a.id);
    // (a group named as an element is - Ac, Pr, Ts - written out as the group it holds; an element's symbol that stands for a
    // group there - Ar on a bond, an aryl group's; Y in a substituent's place - is a label, as any other: ./symbolOnBonds)
    if ((ELEMENT_SYMBOLS.has(a.el) && !a.abbrev && !groups.has(a.id)) || RESERVED.has(a.el) || a.list) continue;
    // (bonded more than once - an NMe in a chain - laid out away from all its bonds, as a drawn substituent is)
    const toward = beside(a.id);
    const first = toward.length ? toward[0] : null;
    // (a label on a metal that names a ligand bound so - Cp, allyl, CO - written out as bound: lib/chem/boundLigand)
    const bound = !a.abbrev && touching.length === 1 && first && boundByName(a.el, elementBeside(first) ?? "") ? placing.ligand(a, first) : null;
    const structure: AbbreviationStructure | null =
      (a.abbrev && heldAsItLies(a.abbrev, first)) ??
      bound ??
      placing.label(a, toward.length > 1 ? toward : first);
    if (!structure || !structure.atoms.length) {
      aliases.set(a.id, a.el);
      continue;
    }
    const head = structure.attach[0] ?? 0;
    const ids = structure.atoms.map((_, k) => (k === head ? a.id : nextId++));
    if (a.abbrev) for (const id of ids) held.add(id);
    const at = byId.get(a.id)!;
    // (a charge set at a label is in the group read on its bonds, on the atom it is of)
    if (!a.abbrev && first) delete at.charge;
    // (the odd electron of a ligand bound face-on - a typed Cp's - is the one it shares with the metal, as of a ring drawn there: none said of it)
    const shared = !!structure.haptic?.length && !a.abbrev && touching.length === 1 && !!first && isMetal(elementBeside(first) ?? "");
    structure.atoms.forEach((s, k) => {
      const { x, y, ...chem } = s;
      if (shared) delete chem.radical;
      // (in the repeat units its label is in; the atom the label stands on keeps its groups, where the group's has none)
      const atom = { ...chem, ...(k === head && !chem.sgroups ? {} : unitsOnto(chem.sgroups, a.sgroups)), id: ids[k], x: a.x + x, y: a.y + y };
      if (k === head) Object.assign(at, { ...atom, abbrev: undefined, rgroups: undefined });
      else atoms.push(atom);
    });
    for (const b of structure.bonds) {
      bonds.push({ ...b, a: ids[b.a1], b: ids[b.a2], ...(b.narrow != null ? { narrow: ids[b.narrow] } : {}), ...(b.endpoints ? { endpoints: b.endpoints.map((e) => ids[e]) } : {}) });
    }
    // (its one bond: beside another, that one's place says the side)
    if (!a.abbrev && touching.length === 1 && touching[0].order === 2) sideless.add(touching[0]);
    // the bonds out, to the atoms it is attached by, in order - haptic
    // where that is a pi system's star
    touching.forEach((b, k) => {
      const other = byId.get(b.a === a.id ? b.b : b.a);
      const at = structure.attach[k] ?? head;
      const to = ids[at];
      if (b.a === a.id) b.a = to;
      else b.b = to;
      if (b.narrow === a.id) b.narrow = to;
      const pi = structure.haptic?.find((h) => h.star === at);
      if (pi) Object.assign(b, { endpoints: pi.atoms.map((e) => ids[e]), attach: "all", coordination: true });
      // (a donor that lends its pair to an atom that takes one: a coordination bond, from the donor's atom, as a file's coordination
      //  bond is written (molecule `ParsedBond`) whichever way it was drawn; to any other, the bond as drawn)
      else if (structure.lends?.[k] && !b.dative && takesLabelPair(other)) {
        lentBy.set(b, { ...b });
        Object.assign(b, { coordination: true, a: to, b: b.a === to ? b.b : b.a });
      }
    });
    // (a ligand bound through more pi systems than it is drawn with bonds - cod, nbd: two C=C - bonded to a metal by one:
    // bound through each of them all the same, to that metal, a star left with no bond being no atom of anything)
    const metal = touching.length === 1 && first && isMetal(elementBeside(first) ?? "") ? byId.get(first.id) : undefined;
    if (metal) {
      for (const at of structure.attach.slice(1)) {
        const pi = structure.haptic?.find((h) => h.star === at);
        if (!pi) continue;
        bonds.push({ ...touching[0], a: metal.id, b: ids[at], endpoints: pi.atoms.map((e) => ids[e]), attach: "all", coordination: true });
      }
    }
    sups.push({ label: a.el, atoms: [a.id, ...ids.filter((id) => id !== a.id)] });
  }
  // (a BH3 beside a donor's label: its hydrogens as they were said on the bond as drawn)
  for (const [b, was] of lentBy) {
    const at = atoms.find((x) => x.id === b.b);
    if (at) Object.assign(at, takenByLine(at, was));
  }
  // (a held group's double bond its label stands in line with: of neither E nor Z, as the page's own reading has it - as marked, the
  //  bonds of `sideless` are the ones they were)
  return { model: openInLine({ atoms, bonds }, held), sups, aliases, sideless };
}

/**
 * The element each atom drawn is written as, by id: its own, or - a label
 * written out (MeCN, OMe, a Pr held as propyl) - that of the group's atom
 * the label carries its bonds by, which a file and the checks put in the
 * label's place (MeCN's N, OMe's O, propyl's C). An atom written as no
 * element - an alias, an R, a pi system's star - is not in it.
 */
export function writtenElements(model: WriterModel): Map<number, string> {
  const { model: out, aliases } = prepared(model, UNPLACED);
  const drawn = new Set(model.atoms.map((a) => a.id));
  return new Map(out.atoms.filter((a) => drawn.has(a.id) && !aliases.has(a.id) && ELEMENT_SYMBOLS.has(a.el)).map((a) => [a.id, a.el]));
}

/** The hydrogens stated on each atom of a structure (`hs`), its `bonds` by its atoms' places: a count set, or what a valence set leaves past its bonds - a [BH3]'s three - and nothing where neither is. */
export function hydrogensStated(atoms: readonly WriterAtom[], bonds: readonly CountedBond[]): (a: WriterAtom, i: number) => { hs?: number } {
  const orders = atoms.map(() => 0);
  for (const b of bonds) if (!b.hydrogen) [orders[b.a], orders[b.b]] = [orders[b.a] + bondingPairs(b), orders[b.b] + bondingPairs(b)];
  return (a, i) => {
    const hs = a.hCount ?? (a.valence != null ? Math.max(0, a.valence - orders[i]) : undefined);
    return hs != null ? { hs } : {};
  };
}

/**
 * The charge at each atom drawn that has one, by id, as a file of the drawing has it: a label's, that of the atoms it stands for
 * together (NMe3+, BF4-, SO3-; a nitro group's, none).
 */
export function chargesWritten(model: WriterModel): Map<number, number> {
  const { model: out, sups } = model.atoms.every(writtenAsIs) ? { model, sups: [] } : prepared(model, UNPLACED_AS_WRITTEN);
  const drawn = new Map<number, number>();
  for (const s of sups) for (const id of s.atoms) drawn.set(id, s.atoms[0]);
  const charges = new Map<number, number>();
  for (const a of out.atoms) {
    const id = drawn.get(a.id) ?? a.id;
    if (a.charge) charges.set(id, (charges.get(id) ?? 0) + a.charge);
  }
  for (const [id, c] of charges) if (!c) charges.delete(id);
  return charges;
}


/**
 * A drawing as the core counts it: its atoms written out as a file has them - each label as the atoms it stands for - with the hydrogens
 * stated of each (`hCount`, or what a valence set leaves past its bonds; none where neither says), and its bonds by index. `at`: the atom
 * drawn each one is in, by id, a label's for each of its atoms. `unnamed`: those that are no element's - a label Meno does not know, an R,
 * a list - each by its index and what it is drawn as; and `stars`, by index, those that stand for a pi system's centre, no atom at all.
 */
export type CountedDrawn = {
  atoms: CountedAtom[];
  /** `dashed`: a plain single bond drawn dashed, one half made or half broken. */
  bonds: (CountedBond & { endpoints?: number[]; attach?: "any"; dashed?: true })[];
  at: number[];
  unnamed: Map<number, string>;
  stars: Set<number>;
};

/** What an atom that is no element's is drawn as, in one line: an Rgroup by its numbers (R1), a list in its brackets ([C,N]), any other its label. */
function drawnAs(a: Pick<WriterAtom, "el" | "rgroups" | "list">): string {
  if (a.list) return `${a.list.not ? "NOT " : ""}[${a.list.symbols.join(",")}]`;
  return a.el === "R#" || a.rgroups?.length ? `R${a.rgroups?.join(",") ?? ""}` : a.el;
}

/** `model` as the core counts it (`CountedDrawn`). */
export function countedDrawn(model: WriterModel): CountedDrawn {
  // (a drawing of elements' atoms alone, as most are, as it is: nothing to write out)
  const { model: out, sups, aliases } = model.atoms.every(writtenAsIs) ? { model, sups: [], aliases: new Map<number, string>() } : prepared(model, UNPLACED);
  const drawn = new Map<number, number>();
  for (const s of sups) for (const id of s.atoms) drawn.set(id, s.atoms[0]);
  const index = new Map(out.atoms.map((a, i) => [a.id, i]));
  const stars = new Set<number>();
  const bonds = out.bonds.flatMap((b) => {
    const [a, c] = [index.get(b.a), index.get(b.b)];
    if (a == null || c == null) return [];
    const endpoints = b.endpoints?.flatMap((id) => index.get(id) ?? []);
    if (endpoints?.length) for (const end of [a, c]) if (out.atoms[end].el === "*") stars.add(end);
    return [
      {
        a,
        b: c,
        order: b.order,
        // (of order 3, and said to be one: four pairs at each end)
        ...(isQuadruple(b) ? { quadruple: true } : {}),
        ...(b.dative ? { dative: true } : {}),
        ...(b.coordination ? { coordination: true } : {}),
        ...(b.hydrogen ? { hydrogen: true } : {}),
        ...(b.display === "dashed" && b.order === 1 ? { dashed: true as const } : {}),
        ...(endpoints?.length ? { endpoints, ...(b.attach === "any" ? { attach: "any" as const } : {}) } : {}),
        ...(b.stereo === "up" || b.stereo === "down" ? { wedgeAt: index.get(b.narrow ?? b.a) } : {}),
      },
    ];
  });
  // (a label's star with no bond - cod's two, typed alone - is where a metal would be bound: no atom of the molecule)
  const inBond = new Set(bonds.flatMap((b) => [b.a, b.b]));
  for (const id of sups.flatMap((s) => s.atoms)) {
    const i = index.get(id)!;
    if (out.atoms[i].el === "*" && !inBond.has(i)) stars.add(i);
  }
  const stated = hydrogensStated(out.atoms, bonds);
  const atoms = out.atoms.map((a, i) => ({ el: a.el, x: a.x, y: a.y, ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}), ...stated(a, i) }));
  const unnamed = new Map<number, string>();
  out.atoms.forEach((a, i) => {
    if (!stars.has(i) && !hydrogenIsotope.has(a.el) && (aliases.has(a.id) || a.list || !ELEMENT_SYMBOLS.has(a.el))) unnamed.set(i, drawnAs(a));
  });
  return { atoms, bonds, at: out.atoms.map((a) => drawn.get(a.id) ?? a.id), unnamed, stars };
}

/**
 * The atoms drawn that, written out as a file has them (`countedDrawn`),
 * have an atom with too many bonds, by the core's one rule
 * (./perception/overBonded): by id, a label's for any atom of it, each
 * with the valence and the most it takes of its first such atom. An atom's
 * hydrogens stated count with its bonds. One that has too many only with its
 * dashed bonds counted - the carbon of a substitution's transition state, the
 * hydrogen handed over in another's - is said to be (`partial`): a file has
 * those bonds as bonds, and the page draws them as the half bonds of a
 * transition state.
 */
export function overBondedDrawn(model: WriterModel): Map<number, OverBond> {
  const { atoms, bonds, at } = countedDrawn(model);
  const over = new Map<number, OverBond>();
  const whole = bonds.some((b) => b.dashed) ? overBonded(atoms, bonds.filter((b) => !b.dashed)) : null;
  for (const [i, o] of overBonded(atoms, bonds)) {
    const said = whole && !whole.has(i) ? { ...o, partial: true as const } : o;
    // (a label's atoms: one over by its whole bonds before one over by dashed ones)
    if (!over.has(at[i]) || (over.get(at[i])!.partial && !said.partial)) over.set(at[i], said);
  }
  return over;
}

/**
 * Whether the atom at the other end of a ligand label's bond takes the pair the label lends (./perception/elements `takesLentPair`): an
 * element's atom by its element, a label by the atom it is attached by (PdCl2's Pd, Et's C). One that says no element - M, a star, any
 * other text - is taken to, as a metal's place is.
 */
export function takesLabelPair(atom: { el: string; abbrev?: AbbreviationStructure } | undefined): boolean {
  if (!atom) return true;
  if (ELEMENT_SYMBOLS.has(atom.el) && !atom.abbrev) return takesLentPair(atom.el);
  const s = atom.abbrev ?? abbreviationStructure(atom.el);
  const head = s?.atoms[s.attach[0] ?? -1]?.el;
  return head == null || takesLentPair(head);
}
