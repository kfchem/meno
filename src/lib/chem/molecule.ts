import type { CtMolecule } from "./ctfile";
import { elementOf } from "./elements";
import { notMetal } from "./perception/elements";
import { valenceOrder, type Radical } from "./perception/hydrogens";

// (hydrogens and valence are the core's - perception/hydrogens, foundation part 12a - under the names their importers use)
export { canTakeBond, implicitHydrogens, mostBonds, valenceOrder, valencesAt, type Radical } from "./perception/hydrogens";

/**
 * What an atom is, chemically - the one place it is said, for every kind of
 * molecule the app handles: a file's as parsed, the editor's, the one the
 * drawing is made of, the one written out. Each adds where the atom is and
 * whatever else it needs; none says what the atom is any other way.
 */

/** An atom list: the atom is one of `symbols`, or with `not`, none of them. */
export type AtomList = { not: boolean; symbols: string[] };

/**
 * The atoms and bonds an abbreviation's label stands for, where a file gave
 * them: each atom where it was, from the labelled atom; `attach`, the ones
 * its bonds out of the group leave from, in order.
 */
export type AbbreviationStructure = {
  /**
   * Its atoms, where they are - and, laid out in perspective (a cage), how
   * near the viewer each is (`z`) and whether a stereocentre's configuration
   * is shown by that drawing, with no wedge (`stereoCentre`), as Clean-up
   * draws them; and whether which of its neighbours are across from each
   * other is not given, wherever they lie (`arrangementOpen`).
   */
  atoms: (Omit<AtomChem, "abbrev"> & { x: number; y: number; z?: number; stereoCentre?: boolean; arrangementOpen?: true })[];
  bonds: (BondChem & {
    a1: number;
    a2: number;
    order: 1 | 2 | 3;
    stereo?: "up" | "down" | "wavy" | "either" | "none";
    /** The atom (`a1` or `a2`) a wedge is narrow at, as a drawn bond's `narrow` says. */
    narrow?: number;
    /**
     * A ring's bond in perspective: a near edge, bold; one toward the viewer,
     * a wedge (narrow at `narrow`). Two metals of a cluster in
     * contact, dashed.
     */
    display?: "bold" | "wedge" | "dashed";
  })[];
  attach: number[];
  /** Its metals whose donors lie across from each other as its name says they do (./reagents `across`), by index: given, not only drawn. */
  arranged?: number[];
  /**
   * For each atom it is attached by: whether that atom lends its pair (a
   * ligand's neutral donor): the bond out to it, a coordination bond.
   */
  lends?: boolean[];
  /**
   * Which way its first bond out went, from the labelled atom, with the
   * atoms where they are: so that it can be turned to where that bond goes
   * now.
   */
  toward?: { x: number; y: number };
  /**
   * Its pi systems bound through all their atoms (a ligand's: Cp*, cod), by
   * index: the star at each one's centre - which may be where it is
   * attached, a bond to it then haptic - and the system's atoms. A bond's
   * `endpoints` here are indices too.
   */
  haptic?: { star: number; atoms: number[] }[];
};

export type AtomChem = {
  /**
   * Its element's symbol - or, for an atom that stands for more, the label:
   * an abbreviation (Me, OTBS), a class (R, Ar, X), any text; R# for an
   * Rgroup (`rgroups`), L for an atom list (`list`).
   */
  el: string;
  /** Its formal charge; none when unset. */
  charge?: number;
  radical?: Radical;
  /** Its mass number, where it is one isotope in particular: 13 for ¹³C. */
  isotope?: number;
  /** An Rgroup's numbers, for an R# atom: drawn R¹ (IUPAC GR-9.1). */
  rgroups?: number[];
  /** The elements an L atom may be, or with `not`, may not. */
  list?: AtomList;
  /**
   * Its valence, where a file sets it to other than its element's usual:
   * the hydrogens it carries are what its bonds leave of it; 0, none.
   */
  valence?: number;
  /** [Query] how many hydrogens it must have at least; kept, not drawn. */
  hCount?: number;
  /** What an abbreviation from a file stands for (an abbreviation Sgroup's atoms). */
  abbrev?: AbbreviationStructure;
  /** [Reaction] its atom-atom mapping number. */
  map?: number;
  /**
   * The atom number shown beside it, as written - "9", "4a", "1'", and a superscript where it has one ("3a" with a superscript "1"):
   * whatever kind of number its structure shows (the page's own: docs/WORKSPACE.md, *Atom numbers*). Shown only; no chemistry, and
   * never written to a file as such.
   */
  numberText?: { base: string; sup?: string };
  /** [Reaction] its configuration inverted or retained in the reaction. */
  invRet?: "invert" | "retain";
  /** [Reaction] the change on it is exactly as shown. */
  exactChange?: boolean;
  /** Its enhanced stereo group, as a stereocentre (V3000's STE collections). */
  stereoGroup?: StereoGroup;
  /** The Sgroups it is in. */
  sgroups?: SgroupMark[];
  /**
   * A carbon written out, with its hydrogens - CH2, H2C on a bond's left -
   * where the chemist typed it so: drawn labelled, not as a bare vertex. The
   * hydrogens are its bonds' to give, as for any atom.
   */
  shown?: true;
};

/**
 * A query bond (CTfile bond types 5 to 8): one that stands for either of
 * two kinds, or any. It is drawn as the first of them, labelled.
 */
export type BondQuery = "single-or-double" | "single-or-aromatic" | "double-or-aromatic" | "any";

/**
 * What a bond is besides its order, where it is not a plain covalent bond:
 * a query, a hydrogen bond (drawn dotted, IUPAC GR-1.8), a coordination
 * bond drawn as a plain line (GR-1.7) rather than as a dative arrow, or a
 * quadruple bond.
 */
export type BondChem = {
  query?: BondQuery;
  hydrogen?: boolean;
  coordination?: boolean;
  /** A quadruple bond, Re-Re in [Re2Cl8]2-: said of a bond of order 3 (perception/graph `isQuadruple`), of no other. */
  quadruple?: true;
  /**
   * [Reaction] its reacting centre status, as CTfile Formats numbers it:
   * -1 not a centre, 1 a centre, 2 no change, 4 made or broken, 8 order
   * changes, 12 both; 5, 9 and 13 the same as 4, 8 and 12.
   */
  reactingCentre?: number;
  /** The enhanced stereo group of a double bond or an axis (V3000's STEB collections). */
  stereoGroup?: StereoGroup;
  /**
   * A bond from one atom to several (V3000's ENDPTS), by atom id: to all of
   * them - a haptic bond to a pi system, its other end a star atom at the
   * system's centre - or to any one of them (a variable attachment).
   */
  endpoints?: number[];
  attach?: "all" | "any";
};

/**
 * An Sgroup an atom is in, as each of its atoms carries it - the same on
 * each - so that it goes where they go: its type (CTfile Formats: SRU,
 * COP, MON, MER, CRO, MOD, GRA, COM, MIX, FOR, ANY, GEN, DAT; MUL and SUP
 * shown expanded) and what the file said of it. Its brackets are worked out
 * from where its atoms are.
 */
export type SgroupMark = {
  /** Unique in the document: from the ids atoms and bonds are given. */
  id: number;
  type: string;
  /** A polymer's subscript (SRU's n), a multiple group's multiplier, an abbreviation's label. */
  label?: string;
  subtype?: string;
  connect?: string;
  bracketStyle?: "bracket" | "paren";
  multiplier?: number;
  /** For a multiple group: this atom is of its paradigmatic repeating unit. */
  paradigm?: boolean;
  componentNumber?: number;
  /** The group it is within, by id. */
  parent?: number;
  /**
   * A data Sgroup's field and data, and what its file says besides, kept to
   * be written back: its units or format, its type (F, N or T), a V3000
   * FIELDINFO that gives neither (as read), how it is
   * displayed (V2000's M  SDD, V3000's FIELDDISP, as the file writes it - not
   * followed in the drawing) and its query's type and operator
   * (lib/chem/ctfile `CtSgroup.field`).
   */
  field?: { name: string; data: string[]; units?: string; type?: string; info?: string; display?: string; queryType?: string; queryOp?: string };
};

/**
 * An enhanced stereo group (V3000 collections): configurations known
 * absolutely; a mixture of the configuration drawn and its mirror image
 * ("and", racemic); or one or the other, not known which ("or", relative).
 * Groups of a kind are told apart by their number.
 */
export type StereoGroup = { kind: "abs" | "and" | "or"; n?: number };

/** What a bond is besides its order, where it is: to hand on with it, as `chemistry` an atom's. */
export function bondChem(b: BondChem): BondChem {
  return {
    ...(b.query ? { query: b.query } : {}),
    ...(b.hydrogen ? { hydrogen: true } : {}),
    ...(b.coordination ? { coordination: true } : {}),
    ...(b.quadruple ? { quadruple: true as const } : {}),
    ...(b.reactingCentre ? { reactingCentre: b.reactingCentre } : {}),
    ...(b.stereoGroup ? { stereoGroup: b.stereoGroup } : {}),
    ...(b.endpoints?.length ? { endpoints: b.endpoints, attach: b.attach ?? "all" } : {}),
  };
}

/**
 * How much of a valence a file sets on an atom of `el` (CTfile VAL) a bond
 * takes: as `valenceOrder` - but a dative or a coordination bond at a metal
 * counts its order, as the file's own valence counts it: cisplatin's Pt is
 * written VAL=4, two bonds to Cl and two to its NH3, and has no H. (Counted
 * as nothing there, the valence it set was left two short, and Pt was given
 * two H nobody wrote.) At any other atom it counts nothing, a carbon
 * among them, as Meno itself writes it and as the file's valence leaves it
 * out there: a carbene's CH(OMe) on a metal is VAL=2, its bond to the O and
 * its H; a ferrocene's CH, its line to the iron dashed, VAL=4, three to its
 * ring and its H.
 */
export function setValenceOrder(b: Omit<BondChem, "quadruple"> & { order: number; dative?: boolean; quadruple?: boolean }, el?: string): number {
  if (b.dative || b.coordination) return el && elementOf(el) && !notMetal.has(el) ? b.order || 1 : 0;
  return valenceOrder(b, el);
}

/**
 * An atom as a file gives it: where it is, in the file's own units; and
 * `alias` where its `el` is the text a file shows for it (a V2000 "A"
 * line), not an element's symbol - its letters' case as written.
 */
export type ParsedAtom = AtomChem & { x: number; y: number; z: number; alias?: true };
/**
 * A bond as a file gives it, between atoms by index: its CTfile bond type
 * (1 to 10) as `order`, and its stereo as V2000 codes - a single bond's 1
 * up, 4 either, 6 down; a double bond's 3, cis or trans not known. A
 * coordination bond is type 9 (`COORDINATION_BOND`), `a1` the atom that
 * lends its pair - as a molecule in 3D holds one made from a drawing's
 * dative arrow or coordination bond, too: one way for both.
 */
export type ParsedBond = { a1: number; a2: number; order: number; stereoCode?: number; /** With order 3: a quadruple bond, as `BondChem` holds it. */ quadruple?: true; /** A bond of a ring's front edge, as the drawing shows it (./frontEdgeSgroup): bold, or a wedge narrow at the atom `narrow`. */ display?: "bold" | "wedge"; narrow?: number };

/** The CTfile's bond type for a coordination (dative) bond ("CTfile Formats", the bond block). */
export const COORDINATION_BOND = 9;
/**
 * A molecule as a file gives it. A CTfile's carries all the file said
 * besides (lib/chem/ctfile), its atoms and bonds in the same order.
 */
export type Molecule = {
  atoms: ParsedAtom[];
  bonds: ParsedBond[];
  ct?: CtMolecule;
};

/** A charge as a formula writes it: +, 2+, − (a minus sign, not a hyphen), 3−. */
export function chargeText(charge: number): string {
  if (!charge) return "";
  const sign = charge > 0 ? "+" : "−";
  const n = Math.abs(charge);
  return n === 1 ? sign : `${n}${sign}`;
}

/** An atom's charge, radical and isotope, where it has them: to hand on with its element. */
export function chemistry(a: AtomChem): Omit<AtomChem, "el"> {
  return {
    ...(a.charge ? { charge: a.charge } : {}),
    ...(a.radical ? { radical: a.radical } : {}),
    ...(a.isotope ? { isotope: a.isotope } : {}),
    ...(a.rgroups?.length ? { rgroups: a.rgroups } : {}),
    ...(a.list ? { list: a.list } : {}),
    ...(a.valence != null ? { valence: a.valence } : {}),
    ...(a.hCount != null ? { hCount: a.hCount } : {}),
    ...(a.abbrev ? { abbrev: a.abbrev } : {}),
    ...(a.map ? { map: a.map } : {}),
    ...(a.invRet ? { invRet: a.invRet } : {}),
    ...(a.exactChange ? { exactChange: true } : {}),
    ...(a.stereoGroup ? { stereoGroup: a.stereoGroup } : {}),
    ...(a.sgroups?.length ? { sgroups: a.sgroups } : {}),
    ...(a.shown ? { shown: true } : {}),
  };
}

/**
 * What is set at a label's atom itself - its charge, an unpaired electron, its mass number -: its group's first atom's, where that has none
 * of its own. `read`, a label read on its bonds: its charge is in the group read, on the atom it is of (./labelOnBonds).
 */
export function setAtLabel(a: AtomChem, read = false): Pick<AtomChem, "charge" | "radical" | "isotope"> {
  return { ...(a.charge && !read ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}), ...(a.isotope ? { isotope: a.isotope } : {}) };
}
