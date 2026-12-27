import { NOMINAL_BOND_LENGTH } from "./acs";
import { wedgeNarrowAtom } from "./layout2d";
import { abbreviationStructure } from "./abbreviations";
import { heldAsItLies, placedAbbreviation, standingBeside, unplacedAbbreviation } from "./abbreviationPlace";
import { unitsOnto } from "./repeatCount";
import { COORDINATION_BOND, type AbbreviationStructure, type AtomChem, type BondChem, type SgroupMark } from "./molecule";
import { hydrogenCounts, implicitHydrogens, ladderElement, takenByLine, valenceCounts, valencesAt, type CountedAtom, type CountedBond, type Radical } from "./perception/hydrogens";
import { boundAt, faceOnSystems } from "./perception/faceOn";
import { overBonded, type OverBond } from "./perception/overBonded";
import { bondingPairs, isQuadruple } from "./perception/graph";
import { halogens, hydrogenIsotope, metal } from "./perception/elements";
import { valenceOrders } from "./perception/kekule";
import { ELEMENTS } from "./elements";
import { eitherSymbol, groupSymbols } from "./symbolOnBonds";
import { TABLE_MASS } from "./ctfile";
import { besideFaceOn, frontsToWrite, ringInFront, saysBeside, saysFront } from "./frontEdgeSgroup";
import { ringsFaceOn } from "./perception/faceHands";
import { QUADRUPLE_FIELD, readsQuadruple, saysQuadruple } from "./quadrupleSgroup";
import { atTrueSize, structuresOf } from "./magnified2d";
import { greatest } from "./lists";
import type { DrawingBond } from "../layout/drawingOf";
import { groupBrackets } from "./brackets";
import { isMetal } from "../layout/perceive";
import { openDoubleBonds } from "../layout/drawn";
import { takesLentPair } from "./perception/elements";
import { boundLigandStructure } from "./boundLigand";
import { elementBeside } from "./labelOnBonds";
import { boundByName } from "./ligands";
import { openInLine } from "./openAtLabel";
import { atomParities } from "./ctfileParity";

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

/** How long a MOL file's bonds are, in ångström: the usual 1.5. */
export const MOL_BOND_LENGTH = 1.5;

/** MOL's bond type for a hydrogen bond (a coordination bond's is `COORDINATION_BOND`). */
const HYDROGEN_BOND = 10;
/** A query bond's type ("CTfile Formats", the bond block). */
const QUERY_TYPE = { "single-or-double": 5, "single-or-aromatic": 6, "double-or-aromatic": 7, any: 8 } as const;

type Row = {
  first: number;
  second: number;
  type: number;
  stereo: "up" | "down" | "wavy" | "either" | "none";
  /** V3000's DISP: a coordination bond drawn as a plain line (COORD), or as an arrow (DATIVE). */
  coord?: boolean;
  arrow?: boolean;
  /** Its reacting centre status. */
  centre?: number;
  /** A bond to several atoms at once (V3000 ENDPTS), 1-based, and to all of them or any. */
  endpoints?: number[];
  attach?: "all" | "any";
};

/** A bond's CTfile type. */
function bondType(b: WriterBond): number {
  if (b.hydrogen) return HYDROGEN_BOND;
  if (b.query) return QUERY_TYPE[b.query];
  if ((b.dative || b.coordination) && b.order === 1) return COORDINATION_BOND;
  return b.order;
}

/**
 * The bonds as a MOL file lists them: 1-based atoms, the first of a wedge its
 * narrow end - the stereocentre, as the drawing has it - the first of a
 * wavy bond the atom it starts at, where the drawing says so (`narrow`), of
 * a dative one where the drawing starts it, and the first of a
 * coordination bond between a metal and an atom of no metal that atom, the
 * one that lends the pair (molecule `ParsedBond`), whichever way it was
 * drawn - a multi-centre one (ENDPTS) as it is made.
 */
function rows(model: WriterModel, index: Map<number, number>): Row[] {
  const deg = new Map<number, number>();
  for (const b of model.bonds) {
    const i = index.get(b.a);
    const j = index.get(b.b);
    if (i == null || j == null) continue;
    deg.set(i, (deg.get(i) ?? 0) + 1);
    deg.set(j, (deg.get(j) ?? 0) + 1);
  }
  const out: Row[] = [];
  for (const b of model.bonds) {
    const i = index.get(b.a);
    const j = index.get(b.b);
    if (i == null || j == null) continue;
    const stereo = b.stereo ?? "none";
    let first = i;
    if (stereo === "up" || stereo === "down") {
      first = wedgeNarrowAtom(
        { a1: i, a2: j, narrow: b.narrow == null ? undefined : index.get(b.narrow) },
        deg,
      );
    } else if (stereo === "wavy") {
      // (where the drawing says it starts, an allyl's end; else at the atom with more bonds)
      first = (b.narrow == null ? undefined : [i, j].find((k) => k === index.get(b.narrow!))) ?? ((deg.get(i) ?? 0) >= (deg.get(j) ?? 0) ? i : j);
    } else if (b.coordination && !b.dative && !b.endpoints?.length && metal.has(model.atoms[i].el) !== metal.has(model.atoms[j].el)) {
      first = metal.has(model.atoms[i].el) ? j : i;
    }
    const second = first === i ? j : i;
    // ("either" is a double bond's alone: cis or trans not known)
    const either = stereo === "either" && b.order === 2 && !b.query;
    out.push({
      first: first + 1,
      second: second + 1,
      type: bondType(b),
      stereo: stereo === "either" && !either ? "none" : stereo,
      ...(b.coordination && !b.dative ? { coord: true } : {}),
      ...(b.dative && b.order === 1 ? { arrow: true } : {}),
      ...(b.reactingCentre ? { centre: b.reactingCentre } : {}),
      ...(b.endpoints?.length
        ? {
            endpoints: b.endpoints.flatMap((id) => (index.has(id) ? [index.get(id)! + 1] : [])),
            attach: b.attach ?? "all",
          }
        : {}),
    });
  }
  return out;
}

const f10 = (v: number) => (Math.abs(v) < 5e-5 ? 0 : v).toFixed(4).padStart(10);
const i3 = (n: number) => String(n).padStart(3);
/** Whether a coordinate fits V2000's xxxxx.xxxx: ten columns, four of them decimals. */
const fitsF10 = (v: number) => f10(v).length <= 10;
/** A number as a V3000 entry has it: four decimals, as V2000's coordinates. */
const v30Number = (v: number) => (Math.abs(v) < 5e-5 ? 0 : v).toFixed(4);
/**
 * A string as a V3000 entry has it: in double quotes where it holds a
 * blank, a quote, a double quote, "=", "(" or ")", a double quote in it
 * doubled ("CTfile Formats", the general syntax of entries) - and where it
 * ends in "-", which at the end of a line continues it on the next: Nu-,
 * OTf-, +/- written bare at an entry's end read back as "NuEND" and the like.
 */
const v30String = (t: string) => (/[\s'"=()]/.test(t) || t.endsWith("-") ? `"${t.replace(/"/g, '""')}"` : t);
/** A V3000 molfile's fourth line: a counts line of no atoms, and the version. */
const V3000_COUNTS = "  0  0  0     0  0  0  0  0  0999 V3000";

/** MOL's radical codes. */
const RADICAL_CODE = { singlet: 1, doublet: 2, triplet: 3 } as const;

const ELEMENT_SYMBOLS = new Set(ELEMENTS.map((e) => e.symbol));

/** The atom types "CTfile Formats" reserves: written as they are. */
const RESERVED = new Set(["A", "Q", "X", "M", "R", "*", "LP", "R#", "L"]);

/** An abbreviation Sgroup to write: its atoms by id (the labelled atom's first) and its label. */
type Sup = { label: string; atoms: number[] };

/** Whether an atom is written as it is drawn, an element's atom - no label, group or list to write out - as most are. */
const writtenAsIs = (a: WriterAtom): boolean => ELEMENT_SYMBOLS.has(a.el) && !a.abbrev && !a.list && !eitherSymbol(a.el);

/**
 * The structure as a file holds it: each abbreviation written out - the
 * atoms a file gave it, or the dictionary's, placed - its labelled atom
 * become the atom it is attached by, where it was, and the rest after the
 * drawing's atoms, so that those keep their places; the abbreviation
 * Sgroups that say how they were shown; and every other label that is not
 * an element nor a reserved type, an alias on a star atom. `placed` false: its
 * atoms and bonds alone, for what counts them - no abbreviation laid out.
 * `sideless`: the double bonds into a label the dictionary drew out, the group
 * on one side of them only because it has to lie somewhere (`withSidesOpen`).
 */
function prepared(model: WriterModel, placed = true): { model: WriterModel; sups: Sup[]; aliases: Map<number, string>; sideless: Set<WriterBond> } {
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
    const bound = !a.abbrev && touching.length === 1 && first && boundByName(a.el, elementBeside(first) ?? "") ? boundLigandStructure(a, first) : null;
    const structure: AbbreviationStructure | null =
      (a.abbrev && heldAsItLies(a.abbrev, first)) ??
      bound ??
      (placed ? placedAbbreviation(a, toward.length > 1 ? toward : first, NOMINAL_BOND_LENGTH) : unplacedAbbreviation(a, toward.length > 1 ? toward : first));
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
 * `model` with those of the double bonds `sideless` that could have a cis and a trans (../layout/drawn `openDoubleBonds`) marked as of
 * neither: C=N to a label, NBoc, says no side, and a file has only the places of the group's atoms to say one by ("CTfile Formats", the
 * bond block: a double bond's stereo 0 takes cis or trans from the coordinates, 3 is either). A group held under its label as it was drawn
 * lies as drawn, and is not among them.
 */
function withSidesOpen(model: WriterModel, sideless: ReadonlySet<WriterBond>): WriterModel {
  if (!sideless.size) return model;
  // (asked of each such bond's own structure alone, one at a time: what else is on the page has no say in it, and asked of a whole page of
  //  structures it took seconds)
  const structures = structuresOf(model.atoms, model.bonds);
  const structureOf = new Map(structures.flatMap((places, s) => places.map((i) => [model.atoms[i].id, s] as const)));
  const asked = new Set([...sideless].flatMap((b) => structureOf.get(b.a) ?? []));
  const bondsOf = new Map([...asked].map((s) => [s, [] as WriterBond[]]));
  for (const b of model.bonds) if (structureOf.has(b.b)) bondsOf.get(structureOf.get(b.a) ?? -1)?.push(b);
  const either = new Set([...bondsOf].flatMap(([s, bonds]) => openAmong(structures[s].map((i) => model.atoms[i]), bonds, sideless)));
  return either.size ? { ...model, bonds: model.bonds.map((b) => (either.has(b) ? { ...b, stereo: "either" as const } : b)) } : model;
}

/** Of one structure, its `atoms` and the `listed` bonds between them, the double bonds among `sideless` that could have a cis and a trans. */
function openAmong(atoms: readonly WriterAtom[], listed: readonly WriterBond[], sideless: ReadonlySet<WriterBond>): WriterBond[] {
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const bonds = listed.map((b) => ({ ...b, a: index.get(b.a)!, b: index.get(b.b)!, ...boundAt(b, index) }));
  const hs = hydrogenCounts(
    atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}) })),
    bonds,
  );
  const open = openDoubleBonds({
    atoms: atoms.map((a, i) => ({ el: a.el, hs: hs[i], ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: bonds.map(({ a, b, order }) => ({ a, b, order })),
  });
  const straight = new Set(open.straight);
  return listed.filter((b, i) => sideless.has(b) && (open.either.includes(i) || (straight.has(bonds[i].a) && straight.has(bonds[i].b))));
}

/**
 * The structure as a file holds it (`prepared`), a double bond whose side only a label's group drawn out would say marked as of neither
 * (`withSidesOpen`), each atom a reader would give other hydrogens than the core does with the valence that leaves it the core's
 * (`withStatedValences`): what both writers write. `centres`: whether the file holds a bond to a ligand's centre - V3000's does; V2000's does
 * not, and has a line to each of the ligand's atoms for it (`withLinesForCentres`).
 */
function written(model: WriterModel, centres: boolean): { model: WriterModel; sups: Sup[]; aliases: Map<number, string> } {
  const { model: out, sups, aliases, sideless } = prepared(model);
  const lined = centres ? { model: out, sups } : withLinesForCentres(out, sups);
  return { model: withStatedValences(withSidesOpen(lined.model, sideless), aliases), sups: lined.sups, aliases };
}

/**
 * A structure with each bond from an atom to the centre of a ring, a chain or an alkene (ENDPTS, ATTACH=ALL) as a plain line to each of its
 * atoms, and no star at the centre: how a file with no such bond says what is bound. Read again, ferrocene is the ferrocene drawn so
 * (perception/faceOn). Each atom keeps its hydrogens: where the lines would give it others - an ethylene's carbon on a magnesium - it states the
 * valence that leaves it its own, and a valence it states already counts its lines. A bond to any one of several atoms (ATTACH=ANY) stays.
 */
function withLinesForCentres(model: WriterModel, sups: Sup[]): { model: WriterModel; sups: Sup[] } {
  const el = new Map(model.atoms.map((a) => [a.id, a.el]));
  const ends = new Map<number, number>();
  for (const b of model.bonds) for (const i of [b.a, b.b]) ends.set(i, (ends.get(i) ?? 0) + 1);
  const starOf = (b: WriterModel["bonds"][number]) => (b.endpoints?.length && b.attach !== "any" ? [b.b, b.a].find((i) => el.get(i) === "*" && ends.get(i) === 1) : undefined);
  const stars = new Set(model.bonds.flatMap((b) => starOf(b) ?? []));
  if (!stars.size) return { model, sups };
  // (each atom's lines more than the bonds it had: what a valence it states counts besides)
  const more = new Map<number, number>();
  const add = (i: number, n: number) => more.set(i, (more.get(i) ?? 0) + n);
  const bonds = model.bonds.flatMap((b): WriterModel["bonds"] => {
    const star = starOf(b);
    if (star == null) return [b];
    const from = b.a === star ? b.b : b.a;
    const to = b.endpoints!.filter((i) => el.has(i));
    add(from, to.length - 1);
    for (const i of to) add(i, 1);
    return to.map((i) => ({ a: from, b: i, order: 1 }));
  });
  const atoms = model.atoms.filter((a) => !stars.has(a.id)).map((a) => (a.valence != null && more.get(a.id) ? { ...a, valence: a.valence + more.get(a.id)! } : a));
  const before = countedDrawn(model);
  const lined = { ...model, atoms, bonds };
  const after = countedDrawn(lined);
  const [was, now] = [before, after].map(({ atoms: of, bonds: by, at }) => {
    const { hs, drawn } = valenceCounts(of, by);
    return new Map(at.map((id, i) => [id, { hs: hs[i], drawn: Math.round(drawn[i]) }]));
  });
  return {
    model: { ...lined, atoms: atoms.map((a) => (more.has(a.id) && a.valence == null && a.hCount == null && was.get(a.id)?.hs !== now.get(a.id)?.hs ? { ...a, valence: now.get(a.id)!.drawn + was.get(a.id)!.hs } : a)) },
    sups: sups.map((s) => (s.atoms.some((i) => stars.has(i)) ? { ...s, atoms: s.atoms.filter((i) => !stars.has(i)) } : s)),
  };
}

/**
 * The element each atom drawn is written as, by id: its own, or - a label
 * written out (MeCN, OMe, a Pr held as propyl) - that of the group's atom
 * the label carries its bonds by, which a file and the checks put in the
 * label's place (MeCN's N, OMe's O, propyl's C). An atom written as no
 * element - an alias, an R, a pi system's star - is not in it.
 */
export function writtenElements(model: WriterModel): Map<number, string> {
  const { model: out, aliases } = prepared(model, false);
  const drawn = new Set(model.atoms.map((a) => a.id));
  return new Map(out.atoms.filter((a) => drawn.has(a.id) && !aliases.has(a.id) && ELEMENT_SYMBOLS.has(a.el)).map((a) => [a.id, a.el]));
}

/** The hydrogens stated on each atom of a structure (`hs`), its `bonds` by its atoms' places: a count set, or what a valence set leaves past its bonds - a [BH3]'s three - and nothing where neither is. */
function hydrogensStated(atoms: readonly WriterAtom[], bonds: readonly CountedBond[]): (a: WriterAtom, i: number) => { hs?: number } {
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
  const { model: out, sups } = model.atoms.every(writtenAsIs) ? { model, sups: [] } : prepared(model);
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
  const { model: out, sups, aliases } = model.atoms.every(writtenAsIs) ? { model, sups: [], aliases: new Map<number, string>() } : prepared(model, false);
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


/** An Sgroup to write: its type, its atoms by id, and what the file says of it. */
type Group = {
  type: string;
  atoms: number[];
  label?: string;
  subtype?: string;
  connect?: string;
  paren?: boolean;
  multiplier?: number;
  patoms?: number[];
  expanded?: boolean;
  componentNumber?: number;
  /** Its parent, by its place in the list. */
  parent?: number;
  field?: SgroupMark["field"];
};

/** The structure by its atoms' places, for what reads it so. */
function placed(model: WriterModel): { atoms: WriterAtom[]; bonds: (Omit<WriterBond, "endpoints"> & { endpoints?: readonly number[] })[] } {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const bonds = model.bonds.flatMap((b) => {
    const [p, q] = [index.get(b.a), index.get(b.b)];
    if (p == null || q == null) return [];
    const { narrow, endpoints: _ends, ...rest } = b;
    return [{ ...rest, a: p, b: q, ...(narrow == null ? {} : { narrow: index.get(narrow) }), ...boundAt(b, index) }];
  });
  return { atoms: model.atoms, bonds };
}

/** The marks, by id, that say "front" of atoms of one ring bound to a metal face-on, or of the rings fused to it: the bonds say themselves what is in front. */
function frontsMisread(model: WriterModel): number[] {
  const said = new Map<number, number[]>();
  model.atoms.forEach((a, i) => {
    for (const m of a.sgroups ?? []) if (saysFront(m) || saysBeside(m)) said.set(m.id, [...(said.get(m.id) ?? []), i]);
  });
  if (!said.size) return [];
  const { atoms, bonds } = placed(model);
  const rings = ringsFaceOn(atoms, bonds);
  const beside = besideFaceOn(atoms.length, bonds, rings);
  return [...said].flatMap(([id, front]) => (ringInFront(rings, front) || beside.some((n) => front.every((a) => n.atoms.has(a))) ? [id] : []));
}

/** The marks, by id, that say "quadruple" of two metals a triple bond joins: written, a file would be read as holding a quadruple bond there. A bond that is one says so itself. */
function wordsMisread(model: WriterModel): Set<number> {
  const said = new Map<number, WriterAtom[]>();
  for (const a of model.atoms) for (const m of a.sgroups ?? []) if (saysQuadruple(m)) said.set(m.id, [...(said.get(m.id) ?? []), a]);
  const joined = (p: number, q: number) => model.bonds.some((b) => b.order === 3 && ((b.a === p && b.b === q) || (b.a === q && b.b === p)));
  return new Set([...said].flatMap(([id, [p, q, more]]) => (p && q && !more && readsQuadruple(p.el, q.el) && joined(p.id, q.id) ? [id] : [])));
}

/**
 * Every Sgroup to write: the abbreviations written out, then the groups
 * the atoms carry (SgroupMark), each once, in the order they first come,
 * then the data that says of a triple bond that it is a quadruple one
 * (./quadrupleSgroup), and the atoms in front of a ring bound to a metal
 * face-on (./frontEdgeSgroup) - and no such data the atoms carry from a
 * file, where the bonds between them would be read by it as what they are
 * not.
 */
function groupsOf(model: WriterModel, sups: Sup[]): Group[] {
  const out: Group[] = sups.map((g) => ({ type: "SUP", atoms: g.atoms, label: g.label }));
  const misread = new Set([...wordsMisread(model), ...frontsMisread(model)]);
  const at = new Map<number, number>();
  const parents: (number | undefined)[] = [];
  for (const a of model.atoms) {
    for (const m of a.sgroups ?? []) {
      if (misread.has(m.id)) continue;
      let k = at.get(m.id);
      if (k == null) {
        k = out.length;
        at.set(m.id, k);
        out.push({
          type: m.type,
          atoms: [],
          ...(m.label ? { label: m.label } : {}),
          ...(m.subtype ? { subtype: m.subtype } : {}),
          ...(m.connect ? { connect: m.connect } : {}),
          ...(m.bracketStyle === "paren" ? { paren: true } : {}),
          ...(m.multiplier ? { multiplier: m.multiplier } : {}),
          ...(m.type === "MUL" ? { patoms: [] } : {}),
          ...(m.type === "SUP" ? { expanded: true } : {}),
          ...(m.componentNumber ? { componentNumber: m.componentNumber } : {}),
          ...(m.field ? { field: m.field } : {}),
        });
        parents[k] = m.parent;
      }
      out[k].atoms.push(a.id);
      if (m.paradigm) out[k].patoms!.push(a.id);
    }
  }
  parents.forEach((p, k) => {
    if (p != null && at.has(p)) out[k].parent = at.get(p);
  });
  for (const b of model.bonds) if (isQuadruple(b)) out.push({ type: "DAT", atoms: [b.a, b.b], field: QUADRUPLE_FIELD });
  if (model.bonds.some((b) => b.display || b.stereo === "up") || model.atoms.some((a) => a.z)) {
    const { atoms, bonds } = placed(model);
    for (const front of frontsToWrite(atoms, bonds)) out.push({ type: "DAT", atoms: front.atoms.map((i) => atoms[i].id), field: front.field });
  }
  return out;
}

/** How many symbols a V2000 M  ALS line holds, how wide an M  SDT line's field name and units are, and how much data an SCD/SED run holds ("CTfile Formats", the properties block). */
const ALS_MOST = 16;
const SDT_NAME = 30;
const SDT_UNITS = 20;
const SED_MOST = 200;

/** The types whose brackets are drawn, and so written. */
const BRACKETED = new Set(["SRU", "COP", "MON", "MER", "CRO", "MOD", "GRA", "COM", "MIX", "FOR", "ANY", "GEN"]);

/**
 * A group's brackets as the file has them, in its units: one across each
 * bond out of it, at its middle, or for a group with no bond out, one
 * either side of it - as Meno draws them.
 */
function bracketsOf(model: WriterModel, g: Group, scale: number): { x1: number; y1: number; x2: number; y2: number }[] {
  const inside = new Set(g.atoms);
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const out = model.bonds.flatMap((b) => {
    if (inside.has(b.a) === inside.has(b.b) || b.endpoints?.length) return [];
    const p = byId.get(inside.has(b.a) ? b.a : b.b);
    const q = byId.get(inside.has(b.a) ? b.b : b.a);
    return p && q ? [{ inside: p, outside: q }] : [];
  });
  const at = g.atoms.flatMap((id) => byId.get(id) ?? []);
  return groupBrackets(out, at, NOMINAL_BOND_LENGTH, NOMINAL_BOND_LENGTH * 0.5, !!g.paren).map(({ c, n, half }) => ({
    x1: (c.x - n.x * half) * scale,
    y1: (c.y - n.y * half) * scale,
    x2: (c.x + n.x * half) * scale,
    y2: (c.y + n.y * half) * scale,
  }));
}

/** An atom's type as written: its element, a reserved type, a star for a label, L for a list. */
function symbolOf(a: WriterAtom, aliases: Map<number, string>): string {
  if (a.list) return "L";
  if (aliases.has(a.id)) return "*";
  return a.el;
}

/**
 * A V2000 block's property lines for its charges, radicals and isotopes,
 * eight atoms a line, as the format has them. (The atom block's own charge
 * field is left at 0: a CHG line supersedes it anyway, and holds any
 * charge, where the field stops at 3.)
 */
function propertyLines(model: WriterModel, sups: Sup[] = [], aliases = new Map<number, string>()): string[] {
  const lines: string[] = [];
  const add = (tag: string, entries: [number, number][]) => {
    for (let k = 0; k < entries.length; k += 8) {
      const part = entries.slice(k, k + 8);
      lines.push(`M  ${tag}${i3(part.length)}${part.map(([i, v]) => ` ${i3(i)} ${i3(v)}`).join("")}`);
    }
  };
  const each = <T>(pick: (a: WriterAtom) => T | undefined, code: (v: T) => number) =>
    model.atoms.flatMap((a, i): [number, number][] => {
      const v = pick(a);
      return v ? [[i + 1, code(v)]] : [];
    });
  add("CHG", each((a) => a.charge, (v) => v));
  add("RAD", each((a) => a.radical, (v) => RADICAL_CODE[v]));
  add("ISO", each((a) => a.isotope, (v) => v));
  // an Rgroup's numbers; an atom list's symbols, four wide
  add(
    "RGP",
    model.atoms.flatMap((a, i): [number, number][] => (a.rgroups ?? []).map((r) => [i + 1, r])),
  );
  model.atoms.forEach((a, i) => {
    if (!a.list) return;
    // (sixteen at most, the line's: past them, V3000 - `needsV3000`)
    const symbols = a.list.symbols.slice(0, ALS_MOST);
    lines.push(`M  ALS ${i3(i + 1)}${i3(symbols.length)} ${a.list.not ? "T" : "F"} ${symbols.map((s) => s.padEnd(4)).join("")}`);
  });
  // a label that is no element nor any abbreviation: an alias, its text on the next line
  model.atoms.forEach((a, i) => {
    const text = aliases.get(a.id);
    if (text) lines.push(`A  ${i3(i + 1)}`, text);
  });
  const groups = groupsOf(model, sups);
  if (groups.length) {
    const index = new Map(model.atoms.map((a, i) => [a.id, i + 1]));
    const rowOf = new Map(model.bonds.map((b, i) => [b, i + 1]));
    const scale = MOL_BOND_LENGTH / NOMINAL_BOND_LENGTH;
    const each = (tag: string, entries: string[], per: number) => {
      for (let k = 0; k < entries.length; k += per) {
        const part = entries.slice(k, k + per);
        lines.push(`M  ${tag}${i3(part.length)}${part.join("")}`);
      }
    };
    each("STY", groups.map((g, k) => ` ${i3(k + 1)} ${g.type}`), 8);
    each("SST", groups.flatMap((g, k) => (g.subtype ? [` ${i3(k + 1)} ${g.subtype.padEnd(3)}`] : [])), 8);
    each("SCN", groups.flatMap((g, k) => (g.connect ? [` ${i3(k + 1)} ${g.connect.padEnd(3)}`] : [])), 8);
    each("SBT", groups.flatMap((g, k) => (g.paren ? [` ${i3(k + 1)} ${i3(1)}`] : [])), 8);
    each("SPL", groups.flatMap((g, k) => (g.parent != null ? [` ${i3(k + 1)} ${i3(g.parent + 1)}`] : [])), 8);
    each("SNC", groups.flatMap((g, k) => (g.componentNumber ? [` ${i3(k + 1)} ${i3(g.componentNumber)}`] : [])), 8);
    const expanded = groups.flatMap((g, k) => (g.expanded ? [` ${i3(k + 1)}`] : []));
    for (let k = 0; k < expanded.length; k += 15) {
      const part = expanded.slice(k, k + 15);
      lines.push(`M  SDS EXP${i3(part.length)}${part.join("")}`);
    }
    groups.forEach((g, k) => {
      const n = k + 1;
      const inside = new Set(g.atoms);
      const list = (tag: string, values: number[]) => {
        for (let j = 0; j < values.length; j += 15) {
          const part = values.slice(j, j + 15);
          lines.push(`M  ${tag} ${i3(n)}${i3(part.length)}${part.map((v) => ` ${i3(v)}`).join("")}`);
        }
      };
      list("SAL", g.atoms.map((id) => index.get(id)!).filter((v) => v != null));
      if (g.type !== "DAT") {
        list("SBL", model.bonds.filter((b) => inside.has(b.a) !== inside.has(b.b)).map((b) => rowOf.get(b)!));
      }
      if (g.patoms?.length) list("SPA", g.patoms.map((id) => index.get(id)!));
      const text = g.type === "MUL" && g.multiplier ? String(g.multiplier) : g.label;
      if (text) lines.push(`M  SMT ${i3(n)} ${text}`);
      if (BRACKETED.has(g.type)) {
        for (const br of bracketsOf(model, g, scale)) {
          lines.push(`M  SDI ${i3(n)}${i3(4)}${f10(br.x1)}${f10(br.y1)}${f10(br.x2)}${f10(br.y2)}`);
        }
      }
      if (g.type === "DAT" && g.field) {
        // its name, type, units and query, in their columns - a name of 30
        // characters at most, units of 20: longer, V3000 (`needsV3000`) -
        // and its display as the file had it
        const f = g.field;
        const query = f.queryType || f.queryOp ? `${(f.queryType ?? "").padEnd(2).slice(0, 2)}${f.queryOp ?? ""}` : "";
        lines.push(`M  SDT ${i3(n)} ${f.name.padEnd(SDT_NAME).slice(0, SDT_NAME)}${(f.type ?? "T").slice(0, 1)}${(f.units ?? "").padEnd(SDT_UNITS).slice(0, SDT_UNITS)}${query}`);
        if (f.display) lines.push(`M  SDD ${i3(n)} ${f.display}`);
        for (const d of g.field.data) {
          // 69 characters a line: SCD for all but the last, SED for that
          for (let j = 0; j + 69 < d.length; j += 69) lines.push(`M  SCD ${i3(n)} ${d.slice(j, j + 69)}`);
          lines.push(`M  SED ${i3(n)} ${d.slice(Math.floor(Math.max(0, d.length - 1) / 69) * 69)}`);
        }
      }
    });
  }
  return lines;
}

/**
 * An atom's mass difference and charge as a V2000 atom block's dd and ccc
 * fields hold them, where they are in those fields' old range - mass
 * difference -3 to 4 from the table's (`TABLE_MASS`), charge -3 to 3, or a
 * doublet radical - and 0 otherwise: written there as well as in M  ISO,
 * M  CHG and M  RAD, as "CTfile Formats" (Chemistry 2026, p. 66) asks of
 * every writer, so that a reader of the atom block alone sees them too.
 */
export function oldRangeFields(a: { el: string; charge?: number; radical?: Radical; isotope?: number }): { dd: number; ccc: number } {
  const table = TABLE_MASS[a.el];
  const d = a.isotope && table ? a.isotope - table : 0;
  const c = a.charge ?? 0;
  // (one field for both: a charged radical's is said by the properties' lines alone)
  const ccc = c && a.radical ? 0 : c >= -3 && c <= 3 && c !== 0 ? 4 - c : !c && a.radical === "doublet" ? 4 : 0;
  return { dd: d >= -3 && d <= 4 ? d : 0, ccc };
}

/** V2000's atom block fields after the symbol: dd ccc sss hhh bbb vvv HHH rrr iii mmm nnn eee - sss the atom's stereo parity (`parity`). */
function atomFields(a: WriterAtom, parity = 0): string {
  // a query hydrogen count is one more than the count; a valence of none, 15
  const hhh = a.hCount != null ? a.hCount + 1 : 0;
  const vvv = a.valence == null ? 0 : a.valence === 0 ? 15 : a.valence;
  // the reaction's: mapping, inversion (1) or retention (2), exact change
  const nnn = a.invRet === "invert" ? 1 : a.invRet === "retain" ? 2 : 0;
  const { dd, ccc } = oldRangeFields(a);
  return [dd, ccc, parity, hhh, 0, vvv, 0, 0, 0, a.map ?? 0, nnn, a.exactChange ? 1 : 0]
    .map((v, i) => (i === 0 ? String(v).padStart(2) : i3(v)))
    .join("");
}

/**
 * The enhanced stereo groups the structure's centres and stereo bonds are
 * in, as V3000 collections name them: MDLV30/STEABS, STERACn, STERELn, and
 * the bond collections STEBABS, STEBRACn, STEBRELn.
 */
function stereoCollections(model: WriterModel, index: Map<number, number>): string[] {
  const name = (g: { kind: "abs" | "and" | "or"; n?: number }, bond: boolean) =>
    `MDLV30/STE${bond ? "B" : ""}${g.kind === "abs" ? "ABS" : g.kind === "and" ? `RAC${g.n ?? 1}` : `REL${g.n ?? 1}`}`;
  const atoms = new Map<string, number[]>();
  model.atoms.forEach((a, i) => {
    if (a.stereoGroup) atoms.set(name(a.stereoGroup, false), [...(atoms.get(name(a.stereoGroup, false)) ?? []), i + 1]);
  });
  const bonds = new Map<string, number[]>();
  let row = 0;
  for (const b of model.bonds) {
    if (!index.has(b.a) || !index.has(b.b)) continue;
    row++;
    if (b.stereoGroup) bonds.set(name(b.stereoGroup, true), [...(bonds.get(name(b.stereoGroup, true)) ?? []), row]);
  }
  return [
    ...[...atoms].map(([n, list]) => `M  V30 ${n} ATOMS=(${list.length} ${list.join(" ")})`),
    ...[...bonds].map(([n, list]) => `M  V30 ${n} BONDS=(${list.length} ${list.join(" ")})`),
  ];
}

/**
 * The chiral flag: set where every stereocentre with a group is in an
 * absolute one - all V2000 can say of enhanced stereo ("CTfile Formats":
 * with no collections, the flag applies to every centre).
 */
function chiralFlag(model: WriterModel): boolean {
  const groups = [...model.atoms.map((a) => a.stereoGroup), ...model.bonds.map((b) => b.stereoGroup)].filter(Boolean);
  return groups.length > 0 && groups.every((g) => g!.kind === "abs");
}

/** The second header line: the program, no date, and that it is 2D. */
const PROGRAM_LINE = "  Meno    " + " ".repeat(10) + "2D";

function writeV2000(given: WriterModel, title: string): string {
  const { model, sups, aliases } = written(given, false);
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const scale = MOL_BOND_LENGTH / NOMINAL_BOND_LENGTH;
  const bonds = rows(model, index);
  // (a double bond's 3: cis or trans, either)
  const code = { up: 1, down: 6, wavy: 4, either: 3, none: 0 } as const;
  const lines = [
    title,
    PROGRAM_LINE,
    "",
    `${i3(model.atoms.length)}${i3(bonds.length)}  0  0${i3(chiralFlag(model) ? 1 : 0)}  0  0  0  0  0999 V2000`,
  ];
  // (each stereocentre's parity, as the text defines it: ./ctfileParity)
  const parity = atomParities(model);
  for (const a of model.atoms) {
    lines.push(`${f10(a.x * scale)}${f10(a.y * scale)}${f10(0)} ${symbolOf(a, aliases).padEnd(3)}` + atomFields(a, parity.get(a.id)));
  }
  for (const b of bonds) {
    lines.push(
      `${i3(b.first)}${i3(b.second)}${i3(b.type)}${i3(code[b.stereo])}  0  0${i3(b.centre ?? 0)}`,
    );
  }
  lines.push(...propertyLines(model, sups, aliases), "M  END");
  return lines.join("\n") + "\n";
}

/**
 * A V3000 line in lines of no more than 80 characters: each but the last
 * ending "-", the next taking up after "M  V30 " ("CTfile Formats", the
 * general syntax of entries).
 */
function fitV3000(line: string): string[] {
  if (line.length <= 80 || !line.startsWith("M  V30 ")) return [line];
  const out: string[] = [];
  let rest = line.slice(7);
  while (7 + rest.length > 80) {
    out.push("M  V30 " + rest.slice(0, 72) + "-");
    rest = rest.slice(72);
  }
  out.push("M  V30 " + rest);
  return out;
}

function writeV3000(given: WriterModel, title: string): string {
  const lines = [title, PROGRAM_LINE, "", V3000_COUNTS, ...ctabV3000(given), "M  END"];
  return lines.join("\n") + "\n";
}

/** The structure as a V3000 CTAB block, BEGIN CTAB to END CTAB: a MOL file's, or one molecule's in an RXN file. */
function ctabV3000(given: WriterModel): string[] {
  const { model, sups: found, aliases } = written(given, true);
  // (V3000 has no alias: a label is an abbreviation Sgroup of its one star atom)
  const sups = [...found, ...[...aliases].map(([id, label]) => ({ label, atoms: [id] }))];
  const groups = groupsOf(model, sups);
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const scale = MOL_BOND_LENGTH / NOMINAL_BOND_LENGTH;
  const bonds = rows(model, index);
  const cfg = { up: 1, down: 3, wavy: 2, either: 2, none: 0 } as const;
  const lines = [
    "M  V30 BEGIN CTAB",
    `M  V30 COUNTS ${model.atoms.length} ${bonds.length} ${groups.length} 0 ${chiralFlag(model) ? 1 : 0}`,
    "M  V30 BEGIN ATOM",
  ];
  // (each stereocentre's parity, CFG, as the text defines it: ./ctfileParity)
  const parity = atomParities(model);
  model.atoms.forEach((a, i) => {
    const p = parity.get(a.id);
    const props =
      (a.charge ? ` CHG=${a.charge}` : "") +
      (a.radical ? ` RAD=${RADICAL_CODE[a.radical]}` : "") +
      (a.isotope ? ` MASS=${a.isotope}` : "") +
      (a.valence != null ? ` VAL=${a.valence === 0 ? -1 : a.valence}` : "") +
      (a.hCount != null ? ` HCOUNT=${a.hCount === 0 ? -1 : a.hCount}` : "") +
      (a.rgroups?.length ? ` RGROUPS=(${a.rgroups.length} ${a.rgroups.join(" ")})` : "") +
      (a.invRet ? ` INVRET=${a.invRet === "invert" ? 1 : 2}` : "") +
      (a.exactChange ? " EXACHG=1" : "") +
      (p ? ` CFG=${p}` : "");
    // an atom list's type is the list
    const type = a.list
      ? `${a.list.not ? '"NOT ' : ""}[${a.list.symbols.join(",")}]${a.list.not ? '"' : ""}`
      : symbolOf(a, aliases);
    lines.push(`M  V30 ${i + 1} ${type} ${v30Number(a.x * scale)} ${v30Number(a.y * scale)} 0 ${a.map ?? 0}${props}`);
  });
  lines.push("M  V30 END ATOM");
  if (bonds.length > 0) {
    lines.push("M  V30 BEGIN BOND");
    bonds.forEach((b, i) => {
      const c = cfg[b.stereo];
      lines.push(
        `M  V30 ${i + 1} ${b.type} ${b.first} ${b.second}` +
          (c ? ` CFG=${c}` : "") +
          (b.coord ? " DISP=COORD" : b.arrow ? " DISP=DATIVE" : "") +
          (b.centre ? ` RXCTR=${b.centre}` : "") +
          (b.endpoints?.length ? ` ENDPTS=(${b.endpoints.length} ${b.endpoints.join(" ")}) ATTACH=${b.attach === "any" ? "ANY" : "ALL"}` : ""),
      );
    });
    lines.push("M  V30 END BOND");
  }
  if (groups.length) {
    const rowOf = new Map(model.bonds.map((b, i) => [b, i + 1]));
    const listOf = (values: number[]) => `(${values.length} ${values.join(" ")})`;
    lines.push("M  V30 BEGIN SGROUP");
    groups.forEach((g, k) => {
      const inside = new Set(g.atoms);
      const ats = g.atoms.map((id) => index.get(id)! + 1);
      const crossing =
        g.type === "DAT" ? [] : model.bonds.filter((b) => inside.has(b.a) !== inside.has(b.b)).map((b) => rowOf.get(b)!);
      const brackets = BRACKETED.has(g.type) ? bracketsOf(model, g, scale) : [];
      lines.push(
        `M  V30 ${k + 1} ${g.type} 0 ATOMS=${listOf(ats)}` +
          (crossing.length ? ` XBONDS=${listOf(crossing)}` : "") +
          (g.patoms?.length ? ` PATOMS=${listOf(g.patoms.map((id) => index.get(id)! + 1))}` : "") +
          (g.subtype ? ` SUBTYPE=${g.subtype}` : "") +
          (g.multiplier ? ` MULT=${g.multiplier}` : "") +
          (g.connect ? ` CONNECT=${g.connect}` : "") +
          (g.parent != null ? ` PARENT=${g.parent + 1}` : "") +
          (g.componentNumber ? ` COMPNO=${g.componentNumber}` : "") +
          (g.label && g.type !== "MUL" ? ` LABEL=${v30String(g.label)}` : "") +
          brackets.map((b) => ` BRKXYZ=(9 ${v30Number(b.x1)} ${v30Number(b.y1)} 0 ${v30Number(b.x2)} ${v30Number(b.y2)} 0 0 0 0)`).join("") +
          (g.paren ? " BRKTYP=PAREN" : "") +
          (g.expanded ? " ESTATE=E" : "") +
          (g.field
            ? ` FIELDNAME=${v30String(g.field.name)}` +
              // (its type and units as V3000's FIELDINFO, <type><units/format> - or, where
              // a file gave one that reads as neither, that, as it was; its display and query as V2000's)
              (fieldInfoOf(g.field) ? ` FIELDINFO=${v30String(fieldInfoOf(g.field)!)}` : "") +
              (g.field.display ? ` FIELDDISP=${v30String(g.field.display)}` : "") +
              (g.field.queryType ? ` QUERYTYPE=${v30String(g.field.queryType)}` : "") +
              (g.field.queryOp ? ` QUERYOP=${v30String(g.field.queryOp)}` : "") +
              g.field.data.map((d) => ` FIELDDATA=${v30String(d)}`).join("")
            : ""),
      );
    });
    lines.push("M  V30 END SGROUP");
  }
  const collections = stereoCollections(model, index);
  if (collections.length) lines.push("M  V30 BEGIN COLLECTION", ...collections, "M  V30 END COLLECTION");
  lines.push("M  V30 END CTAB");
  return lines.flatMap(fitV3000);
}

/**
 * The structure as a MOL file. V2000 wherever it can say everything - which
 * it cannot for a dative, coordination or hydrogen bond, or past 999 atoms
 * or bonds - and V3000 where it cannot, unless one is asked for.
 *
 * Coordinates are scaled so the editor's nominal bond comes out at 1.5 Å;
 * hydrogens are left implicit, as the drawing has them.
 */
export function writeMolfile(
  model: WriterModel,
  options: { title?: string; version?: "V2000" | "V3000" | "auto" } = {},
): string {
  // (a structure shown magnified, at its true size: lib/chem/magnified2d)
  model = atTrueSize(model);
  const title = titleLine(options.title);
  const version = options.version ?? "auto";
  return version === "V3000" || (version === "auto" && needsV3000(model))
    ? writeV3000(model, title)
    : writeV2000(model, title);
}

/**
 * An atom as `statedValences` reads it: as the core counts it, whether it is an element's atom, whether its valence or hydrogen count
 * is set (`set`), and whether it is a skeleton's, its hydrogens not there (`bare`), which states its valence whatever its element.
 */
type StatedAtom = CountedAtom & { element: boolean; set?: boolean; bare?: boolean };
/**
 * A bond as `statedValences` reads it: as the core counts it (perception/hydrogens `CountedBond`), the CTfile type the file writes it
 * with (`type`; in 3D, an aromatic one's the order a Kekule structure gives it), and the atom the file writes first (`first`).
 */
type StatedBond = CountedBond & { type: number; first: number };

/**
 * What a reader of a file sums toward an atom's stated valence for a bond of CTfile type `type` there: a single, double or triple bond
 * its type; a coordination bond (9) one at a metal it is written to - its second atom, the first the one that lends the pair - as a
 * file's valence counts it at a metal (a cisplatin's Pt VAL=4, two bonds to Cl and two from its NH3: molecule `setValenceOrder`), and
 * nothing at the atom it is written from, nor at a non-metal, where Meno's own reading of a file counts the pair nothing either (a P on
 * a metal); a hydrogen or a query bond nothing.
 */
function readerOrder(type: number, el: string, first: boolean): number {
  if (type >= 1 && type <= 3) return type;
  return type === COORDINATION_BOND && !first && metal.has(el) ? 1 : 0;
}

/**
 * The valence a file states for each atom (V3000's VAL, V2000's vvv) whose hydrogens a program reading it would count otherwise than
 * the core does (perception/hydrogens `hydrogenCounts`), and null for every other atom, which a reader counts as the core does:
 * - (a) an element the core counts no hydrogens on (`valencesAt` none): Sn, Pb, Al, Ga, In, Tl, Bi and the metals, which a reader fills
 *   to a valence of its own - Me3Sn read as Me3SnH, Me2Al as Me2AlH, an ether's Mg as MgH2;
 * - (b) a carbon that lends its pair, by a dative or coordination bond to a metal or by an arrow from it, which the core counts two
 *   at it (`valenceOrder`) and a reader none or one (`readerOrder`): an NHC's, a Fischer carbene's, CO's, an isocyanide's - read as
 *   CH2 otherwise;
 * - (c) a halogen of more than one bond, which the core takes no further than its bonds (I with two or four), and a reader on to a
 *   higher valence with an H;
 * - (d) a P, an S or an Se bonded to a metal, whose step the core chooses by its bonds to non-metals alone - a phosphine on Pd read as
 *   P(V) with an H otherwise;
 * - (e) an atom of a ring, a chain or an alkene bound to a metal face-on (perception/faceOn), where a reader's own count gives another
 *   number: a carbon of ferrocene's drawn with a line from the iron to each, whose line a reader counts as a bond - no hydrogen on the four
 *   with a double bond otherwise, C10H2Fe - and a cyclopentadienyl's fifth carbon under one multi-centre bond, read as CH2 otherwise;
 * - (f) an atom whose pair a plain line holds (perception/plainPair), where a reader that counts the line one bond of it gives another
 *   number: a carbene carbon on a silver, read as CH otherwise; Me3P-BH3's P and Me2S-BH3's S, read with an H; H3N-BF3's N, read as NH2.
 * Each states its bonds' orders as a reader sums them (`readerOrder`) and the hydrogens the core gives it, so that the hydrogens a
 * reader leaves are the core's. An atom whose valence or hydrogen count is set already keeps it; an H, and an atom that is no
 * element's (a label, a star, a list), states none. Not stated: an O that an N, S or P lends its pair to by an arrow - the core counts
 * the arrow two at it, a reader one - which a reader would read, its valence stated, as a radical: the file leaves it as drawn.
 *
 * An atom of a quadruple bond states its valence too, whatever its element: a file has a triple bond there (./quadrupleSgroup), and a
 * reader would fill the fourth place with an H - C2's carbons read as ethyne's.
 */
function statedValences(atoms: readonly StatedAtom[], bonds: readonly StatedBond[]): (number | null)[] {
  const { hs, pairs } = valenceCounts(atoms, bonds);
  const lends = new Set(pairs.flatMap((p) => (p.told ? [p.donor] : [])));
  const onQuadruple = atoms.map(() => false);
  const written = atoms.map(() => 0);
  const lent = atoms.map(() => false);
  const onMetal = atoms.map(() => false);
  const faceOn = new Set(faceOnSystems(atoms, bonds).flatMap((s) => s.atoms));
  for (const b of bonds) {
    for (const [end, other] of [
      [b.a, b.b],
      [b.b, b.a],
    ]) {
      written[end] += readerOrder(b.type, atoms[end].el, end === b.first);
      if (isQuadruple(b)) onQuadruple[end] = true;
      // (an arrow lends from its first atom, a: perception/hydrogens `valenceOrder`)
      if ((b.dative || b.coordination) && (metal.has(atoms[other].el) || (b.dative && end === b.a))) lent[end] = true;
      if (metal.has(atoms[other].el)) onMetal[end] = true;
    }
  }
  return atoms.map((a, i) => {
    if (a.bare) return written[i];
    if (!a.element || a.set || a.el === "H") return null;
    if (onQuadruple[i]) return written[i] + hs[i];
    const differs =
      valencesAt(a.el).length === 0 || (a.el === "C" && lent[i]) || (halogens.has(a.el) && written[i] > 1) || (ladderElement(a.el) && onMetal[i]) ||
      ((faceOn.has(i) || lends.has(i)) && implicitHydrogens(a.el, written[i], a.charge ?? 0, a.radical, 0) !== hs[i]);
    return differs ? written[i] + hs[i] : null;
  });
}

/** `model` with the valence `statedValences` gives each of its atoms written as its own (`valence`; 0 for none), `aliases` no element's. */
function withStatedValences(model: WriterModel, aliases: Map<number, string>): WriterModel {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  // (each bond as the file lists it, `rows`: one for each bond both of whose atoms are written, in the same order)
  const listed = rows(model, index);
  const bonds = model.bonds.flatMap((b) => {
    const [a, c] = [index.get(b.a), index.get(b.b)];
    if (a == null || c == null) return [];
    const row = listed.shift()!;
    return [
      {
        a,
        b: c,
        order: b.order,
        ...(isQuadruple(b) ? { quadruple: true } : {}),
        ...(b.dative ? { dative: true } : {}),
        ...(b.coordination ? { coordination: true } : {}),
        ...(b.hydrogen ? { hydrogen: true } : {}),
        ...boundAt(b, index),
        type: row.type,
        first: row.first - 1,
      },
    ];
  });
  const given = hydrogensStated(model.atoms, bonds);
  const stated = statedValences(
    model.atoms.map((a, i) => ({
      el: a.el,
      x: a.x,
      y: a.y,
      ...(a.charge ? { charge: a.charge } : {}),
      ...(a.radical ? { radical: a.radical } : {}),
      ...given(a, i),
      element: ELEMENT_SYMBOLS.has(a.el) && !a.list && !aliases.has(a.id),
      set: a.valence != null || a.hCount != null,
    })),
    bonds,
  );
  // (one set already, a quadruple bond of its atom counted as four: as the file has the bond, as three)
  for (const b of bonds)
    if (b.quadruple)
      for (const end of [b.a, b.b]) {
        const set = model.atoms[end].valence;
        if (set != null) stated[end] = (stated[end] ?? set) - 1;
      }
  return stated.some((v) => v != null) ? { ...model, atoms: model.atoms.map((a, i) => (stated[i] == null ? a : { ...a, valence: stated[i]! })) } : model;
}

/** A title as a header's line: one line, of no more than 80 characters - cut between characters, never in one (an emoji's two halves). */
function titleLine(title: string | undefined): string {
  return Array.from((title ?? "").replace(/[\r\n]+/g, " ")).slice(0, 80).join("");
}

/**
 * Whether V2000 cannot say all there is to say of the structure, its
 * labels written out: what is wider than V2000's fixed fields - past 999
 * atoms, bonds or Sgroups, or mapping numbers (three columns each), or a
 * coordinate past xxxxx.xxxx ("CTfile Formats", automatic V3000 output:
 * long fields), an atom list past the sixteen symbols an M  ALS line
 * holds, a data Sgroup's field name past its 30 columns, its units past
 * their 20 or data past the 200 characters V2000's hold; a coordination or
 * a hydrogen bond, and whether the one is drawn as a plain line (V2000's
 * bond types stop at 8); racemic and relative stereo groups, a stereo
 * bond's group and a haptic bond's endpoints.
 */
export function needsV3000(given: WriterModel): boolean {
  // (as written: a label's atoms - a complex's coordination bonds - among them)
  const { model, sups } = prepared(given);
  const scale = MOL_BOND_LENGTH / NOMINAL_BOND_LENGTH;
  const groups = groupsOf(model, sups);
  return (
    model.atoms.length > 999 ||
    model.bonds.length > 999 ||
    model.atoms.some((a) => (a.map ?? 0) > 999 || !fitsF10(a.x * scale) || !fitsF10(a.y * scale)) ||
    groups.length > 999 ||
    model.atoms.some((a) => (a.list?.symbols.length ?? 0) > ALS_MOST) ||
    // (a data Sgroup's long field name, units or data: V3000 holds its type as well, in FIELDINFO)
    groups.some(
      (g) => g.field && (g.field.name.length > SDT_NAME || (g.field.units ?? "").length > SDT_UNITS || g.field.data.some((d) => d.length > SED_MOST)),
    ) ||
    model.bonds.some((b) => ((b.dative || b.coordination) && b.order === 1) || b.hydrogen || b.stereoGroup || b.endpoints?.length) ||
    // (V2000 has only the chiral flag: no racemic nor relative groups)
    model.atoms.some((a) => a.stereoGroup && a.stereoGroup.kind !== "abs")
  );
}

/** A reaction to write: its molecules by role, each in the drawing's coordinates. */
export type WriterReaction = {
  reactants: WriterModel[];
  products: WriterModel[];
  reagents: WriterModel[];
};

/**
 * An RXN file's third line: the user's initials (six characters), the
 * program (nine), the date (twelve) and a registry number (seven) - here
 * the program alone ("CTfile Formats", the Rxnfile header block).
 */
const RXN_PROGRAM_LINE = " ".repeat(6) + "Meno";

/**
 * The reaction as an RXN file ("CTfile Formats", the V2000 and V3000
 * Rxnfile chapters): V2000 - $MOL blocks, each a MOL file - wherever every
 * molecule can be written V2000, and V3000 - one CTAB block for each, in
 * REACTANT, PRODUCT and REAGENT blocks - where one cannot, unless one is
 * asked for. Reactants, then products, then reagents, as the format has
 * them; the reagents' count is left out when there are none, which a
 * reader takes as none.
 */
export function writeRxnfile(
  reaction: WriterReaction,
  options: { title?: string; version?: "V2000" | "V3000" | "auto" } = {},
): string {
  const title = titleLine(options.title);
  const { reactants, products, reagents } = reaction;
  const all = [...reactants, ...products, ...reagents];
  const version = options.version ?? "auto";
  const v3000 =
    version === "V3000" ||
    (version === "auto" && (all.some(needsV3000) || Math.max(reactants.length, products.length, reagents.length) > 999));
  if (!v3000) {
    const lines = [
      "$RXN",
      title,
      RXN_PROGRAM_LINE,
      "",
      `${i3(reactants.length)}${i3(products.length)}${reagents.length ? i3(reagents.length) : ""}`,
    ];
    const blocks = all.map((m) => "$MOL\n" + writeV2000(m, ""));
    return lines.join("\n") + "\n" + blocks.join("");
  }
  const block = (name: string, mols: WriterModel[]) => [
    `M  V30 BEGIN ${name}`,
    ...mols.flatMap(ctabV3000),
    `M  V30 END ${name}`,
  ];
  const lines = [
    "$RXN V3000",
    title,
    RXN_PROGRAM_LINE,
    "",
    `M  V30 COUNTS ${reactants.length} ${products.length}${reagents.length ? ` ${reagents.length}` : ""}`,
    ...block("REACTANT", reactants),
    ...block("PRODUCT", products),
    ...(reagents.length ? block("REAGENT", reagents) : []),
    "M  END",
  ];
  return lines.join("\n") + "\n";
}

/** An atom or a bond of a molecule in 3D, as a file gives it: in ångströms, its bonds by atom index. */
/**
 * An atom in 3D as a molfile writes it. `noImplicitH`: an atom of a
 * skeleton (lib/chem/skeleton) - its hydrogens not there - written with its
 * valence set to the bonds it has, so that no reader adds any. `map`: its
 * atom-map number, written in the atom-atom mapping field; none, 0 there.
 */
export type Atom3D = { el: string; x: number; y: number; z: number; charge?: number; radical?: Radical; isotope?: number; noImplicitH?: boolean; map?: number };
/** A bond of a molecule in 3D, by its atoms' numbers from 0 - and, for a bond to several atoms at once (V3000 ENDPTS), those atoms, bound to all of them; a quadruple bond of order 3, and said so (./perception/graph `isQuadruple`). */
export type Bond3D = { a1: number; a2: number; order: number; endpoints?: number[]; quadruple?: true };

/**
 * A molecule in 3D with each ring or chain bound to a metal through all its
 * atoms (`centres`: the metal and the ring's atoms, by number from 0) written
 * as a file holds one ("CTfile Formats", a multi-centre bond): a star atom
 * (*) at its atoms' centre, after the molecule's own atoms, and a
 * coordination bond from the metal to it, its endpoints the ring's atoms,
 * bound to all of them. Atoms and bonds as given where there are none.
 */
export function withRingStars(atoms: readonly Atom3D[], bonds: readonly Bond3D[], centres: readonly { metal: number; atoms: readonly number[] }[]): { atoms: Atom3D[]; bonds: Bond3D[] } {
  const out = { atoms: [...atoms], bonds: [...bonds] };
  for (const c of centres) {
    if (!c.atoms.length || !atoms[c.metal] || c.atoms.some((i) => !atoms[i])) continue;
    const mean = (k: "x" | "y" | "z") => c.atoms.reduce((s, i) => s + atoms[i][k], 0) / c.atoms.length;
    out.atoms.push({ el: "*", x: mean("x"), y: mean("y"), z: mean("z") });
    out.bonds.push({ a1: c.metal, a2: out.atoms.length - 1, order: COORDINATION_BOND, endpoints: [...c.atoms] });
  }
  return out;
}

/** The second header line of a molfile in 3D: the program, no date, and that it is 3D. */
const PROGRAM_LINE_3D = "  Meno    " + " ".repeat(10) + "3D";

/**
 * Whether V2000 cannot hold a molecule in 3D: past 999 atoms or bonds - the
 * counts line's fields and the bond block's atom numbers are three columns
 * - a mapping number past 999 (mmm, three columns too), a coordinate past
 * xxxxx.xxxx or a symbol past aaa ("CTfile Formats", automatic V3000
 * output: long fields); or a bond of a type V2000 has not, its types
 * stopping at 8: a coordination (9) or a hydrogen (10) bond; or a bond to
 * several atoms at once (ENDPTS), which V2000 has not.
 */
export function needsV3000In3d(atoms: readonly Atom3D[], bonds: readonly Bond3D[]): boolean {
  return (
    atoms.length > 999 ||
    bonds.length > 999 ||
    bonds.some((b) => b.order > 8 || b.endpoints?.length) ||
    atoms.some((a) => (a.map ?? 0) > 999 || a.el.length > 3 || !fitsF10(a.x) || !fitsF10(a.y) || !fitsF10(a.z))
  );
}

/** An atom's atom-map number as a molfile's mapping field holds it: a whole number from 1, or 0 for none. */
const mapField = (a: Atom3D): number => (a.map != null && Number.isInteger(a.map) && a.map > 0 ? a.map : 0);

/**
 * A molecule in 3D as a molfile: its atoms where they are, in ångströms,
 * in the order given - the molecule's own, which a map never changes -
 * each atom's atom-map number in the atom-atom mapping field (V2000's mmm,
 * V3000's aamap; 0 where it has none), its bonds by type as given, its
 * charges, radicals and isotopes, and a
 * header that says it is 3D ("CTfile Formats"). V2000 - charges, radicals
 * and isotopes as M  CHG, M  RAD and M  ISO lines - wherever V2000 holds
 * it, and V3000 - CHG, RAD and MASS on the atoms - where it cannot
 * (`needsV3000In3d`), unless one is asked for. A radical is written as the
 * format codes it: 1 singlet, 2 doublet, 3 triplet. An atom that takes no
 * hydrogens beyond its bonds (`noImplicitH`) has its valence written - the
 * atom block's vvv, 1 to 14 or 15 for none; V3000's VAL, -1 for none
 * ("CTfile Formats") - as the sum of its bonds' orders; and so has each
 * atom a reader would give hydrogens the core does not (`statedValences`:
 * a tin, a metal, a carbene's carbon, an iodine of two bonds, a P on a
 * metal), every H here an atom. A quadruple bond is written as a drawing's
 * is: a triple bond, with the word on its two atoms (./quadrupleSgroup).
 */
export function writeMolfile3d(
  atoms: Atom3D[],
  bonds: Bond3D[],
  options: { title?: string; version?: "V2000" | "V3000" | "auto" } = {},
): string {
  const version = options.version ?? "auto";
  const head = [titleLine(options.title), PROGRAM_LINE_3D, ""];
  // (the valence stated, as the 2D writer states it (`statedValences`), each H here an atom: an atom of a skeleton (`noImplicitH`) and
  // any atom a reader would count otherwise than the core, its bonds' orders summed as a reader sums them (`readerOrder`) - an
  // aromatic bond by the order a Kekule structure gives it, as the core counts it (perception/kekule `valenceOrders`): a pyrrole's N
  // with its H, three; without it, two, which its file says, never three as one and a half each would)
  const orders = valenceOrders(atoms, bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })));
  const stated = statedValences(
    atoms.map((a) => ({
      el: a.el,
      ...(a.charge ? { charge: a.charge } : {}),
      ...(a.radical ? { radical: a.radical } : {}),
      hs: 0,
      element: ELEMENT_SYMBOLS.has(a.el),
      ...(a.noImplicitH ? { bare: true } : {}),
    })),
    bonds.map((b, k) => ({
      a: b.a1,
      b: b.a2,
      order: b.order,
      ...(b.order === COORDINATION_BOND ? { coordination: true } : {}),
      ...(b.order === HYDROGEN_BOND ? { hydrogen: true } : {}),
      ...(isQuadruple(b) ? { quadruple: true } : {}),
      type: b.order === 4 ? orders[k] : b.order,
      first: b.a1,
    })),
  );
  const valenceWritten = (i: number) => stated[i] != null;
  const valenceOf = (i: number) => stated[i] ?? 0;
  const quadruple = bonds.filter(isQuadruple);
  if (version === "V3000" || (version === "auto" && needsV3000In3d(atoms, bonds))) {
    const lines = [
      ...head,
      V3000_COUNTS,
      "M  V30 BEGIN CTAB",
      `M  V30 COUNTS ${atoms.length} ${bonds.length} ${quadruple.length} 0 0`,
      "M  V30 BEGIN ATOM",
    ];
    atoms.forEach((a, i) =>
      lines.push(
        `M  V30 ${i + 1} ${v30String(a.el)} ${v30Number(a.x)} ${v30Number(a.y)} ${v30Number(a.z)} ${mapField(a)}` +
          (a.charge ? ` CHG=${a.charge}` : "") +
          (a.radical ? ` RAD=${RADICAL_CODE[a.radical]}` : "") +
          (a.isotope ? ` MASS=${a.isotope}` : "") +
          (valenceWritten(i) ? ` VAL=${valenceOf(i) || -1}` : ""),
      ),
    );
    lines.push("M  V30 END ATOM");
    if (bonds.length > 0) {
      lines.push("M  V30 BEGIN BOND");
      bonds.forEach((b, i) =>
        lines.push(
          `M  V30 ${i + 1} ${b.order} ${b.a1 + 1} ${b.a2 + 1}` +
            (b.endpoints?.length ? ` ENDPTS=(${b.endpoints.length} ${b.endpoints.map((e) => e + 1).join(" ")}) ATTACH=ALL` : ""),
        ),
      );
      lines.push("M  V30 END BOND");
    }
    if (quadruple.length) {
      lines.push("M  V30 BEGIN SGROUP");
      quadruple.forEach((b, k) => lines.push(`M  V30 ${k + 1} DAT 0 ATOMS=(2 ${b.a1 + 1} ${b.a2 + 1}) FIELDNAME=${v30String(QUADRUPLE_FIELD.name)} FIELDDATA=${v30String(QUADRUPLE_FIELD.data[0])}`));
      lines.push("M  V30 END SGROUP");
    }
    lines.push("M  V30 END CTAB", "M  END");
    return lines.flatMap(fitV3000).join("\n") + "\n";
  }
  const lines = [...head, `${i3(atoms.length)}${i3(bonds.length)}  0  0  0  0  0  0  0  0999 V2000`];
  // (aaaddcccssshhhbbbvvvHHHrrriiimmmnnneee: the mass difference dd and charge ccc in the old range, the valence, vvv, the sixth field
  //  after the symbol, and the atom-atom mapping number, mmm, the tenth)
  atoms.forEach((a, i) => {
    const { dd, ccc } = oldRangeFields(a);
    // (past 14 the field cannot say it: left unmarked)
    const v = valenceWritten(i) ? valenceOf(i) : -1;
    const vvv = v === 0 ? " 15" : v >= 1 && v <= 14 ? i3(v) : "  0";
    lines.push(`${f10(a.x)}${f10(a.y)}${f10(a.z)} ${a.el.padEnd(3)}${String(dd).padStart(2)}${i3(ccc)}  0  0  0${vvv}  0  0  0${i3(mapField(a))}  0  0`);
  });
  for (const b of bonds) lines.push(`${i3(b.a1 + 1)}${i3(b.a2 + 1)}${i3(b.order)}  0  0  0  0`);
  // (eight to a line)
  const props = (tag: string, pairs: [number, number][]) => {
    for (let i = 0; i < pairs.length; i += 8) {
      const some = pairs.slice(i, i + 8);
      lines.push(`M  ${tag}${i3(some.length)}` + some.map(([k, v]) => ` ${i3(k)} ${i3(v)}`).join(""));
    }
  };
  props("CHG", atoms.flatMap((a, i) => (a.charge ? [[i + 1, a.charge] as [number, number]] : [])));
  props("RAD", atoms.flatMap((a, i) => (a.radical ? [[i + 1, RADICAL_CODE[a.radical]] as [number, number]] : [])));
  props("ISO", atoms.flatMap((a, i) => (a.isotope ? [[i + 1, a.isotope] as [number, number]] : [])));
  quadruple.forEach((b, k) => {
    const n = i3(k + 1);
    lines.push(
      `M  STY${i3(1)} ${n} DAT`,
      `M  SAL ${n}${i3(2)} ${i3(b.a1 + 1)} ${i3(b.a2 + 1)}`,
      `M  SDT ${n} ${QUADRUPLE_FIELD.name.padEnd(SDT_NAME)}T${" ".repeat(SDT_UNITS)}`,
      `M  SED ${n} ${QUADRUPLE_FIELD.data[0]}`,
    );
  });
  lines.push("M  END");
  return lines.join("\n") + "\n";
}

/** The structure as a one-record SD file. */
export function writeSdf(
  model: WriterModel,
  options: { title?: string; version?: "V2000" | "V3000" | "auto" } = {},
): string {
  return writeMolfile(model, options) + "$$$$\n";
}

/**
 * A data field's V3000 FIELDINFO: a file's own, where it gave one that read
 * as no type and units (`info`); else its type and units as
 * <type><units/format>, the type as V2000's two places hold it (CTfile
 * Formats, chapter 2, the V3000 Sgroup fields) - none for plain text with no
 * units.
 */
export function fieldInfoOf(field: { type?: string; units?: string; info?: string }): string | null {
  if (field.info) return field.info;
  const type = field.type ?? "T";
  if (type === "T" && !field.units) return null;
  return field.units ? `${type} ${field.units}` : type;
}

