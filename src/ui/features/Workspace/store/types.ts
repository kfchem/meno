import type { ChosenThings } from "../utils/pageOrder";
import type { Lowest } from "../utils/lowest";
import type { Levelled } from "../../../../lib/doc/level";
import type { Appeared, Brought, Left } from "../utils/appear";
import type { DeleteQuestion } from "../workflow/deleteAsked";
import type { Conversation } from "../conversation/types";
import type { SelectionHeld } from "./oneSelection";
import type { Asked, Picked } from "../conversation/ask";
import type { Asker } from "../workflow/configurations";
import type { ConversationPatch } from "../conversation/ops";
import type { Numbered } from "../utils/compoundNumbers";
import type { NumberLeft } from "../utils/mentions";
import type { NameKind } from "../../../../lib/chem/names/write";
import type { NamedHere } from "../utils/nameFollows";
import type { NumberInWords } from "../utils/numbersLit";
import type { CompoundRow } from "../utils/compoundSet";
import type { Talking } from "./slices/conversationsSlice";
import type { Failure, FailureKind } from "../workflow/failures";
import type { Converged } from "../workflow/converged";
import type { RunGoing } from "../workflow/runOrder";
import type { LeftOut } from "../utils/readNotes";
import type { ShowBox } from "../utils/viewShow";
import type { WholeStacks } from "../utils/stacks";
import type { Steps } from "../utils/inTurns";
import type { EntryAim } from "../utils/entryTyped";
import type { ChemMarks } from "../chem/marks";
import type { AtomNumberKind, AtomNumbersShown, NumberText } from "../utils/atomNumbers";
import type { StructureMap } from "../chem/structureMaps";
import type { MapsLeft } from "../utils/mapsCopied";
import type { Relation } from "../../../../lib/chem/relation";
import type { Ref } from "../../../../lib/chem/reference";
import type { OrbitalForm } from "../../../../lib/chem/orbitals";
import type { OrbitalDraft, OrbitalPatch, OrbitalPut } from "../utils/orbitals";
import type { LinkPatch, PushPatch } from "../utils/relations";
import type { ArrowHeld, CyclePatch, ImportedScheme, LaidAnew, MarkOf, MarkPlaces, StructureEdit, WorkspaceDocument } from "../document";
import type { SetHolds, SetKind, StepKind } from "../workflow/kinds";
import type { OptionValues } from "../../../../lib/options";
import type { Bound } from "../../../../lib/boundOptions";
import type { ArrowCorner, ArrowForm, ArrowKind, ArrowLonger, ArrowLook, ArrowWeight } from "../../../../lib/chem/reactionArrow";
import type { WordsMark } from "../../../../lib/chem/captions";
import type { WordsGrid } from "../../../../lib/chem/tableWords";
import type { ShapeGeometry, ShapeKind } from "../../../../lib/chem/shapes";
import type { Cycle, CycleBranch, WordsBeyond } from "../../../../lib/chem/cycle";
export type { Cycle } from "../../../../lib/chem/cycle";
import type { InkPen, InkStroke } from "../../../../lib/chem/ink";
import type { EditorAtom } from "../../../../utils/importers";
import type { FieldAim } from "../utils/fieldAim";
import type { Tied } from "../utils/tiedSaying";
import type { WordsEditor } from "../utils/wordsEditor";
import type { GroupStructure } from "../../../../lib/chem/ligands";
import type { Stroke, StrokeNode } from "../utils/stroke";
import type { StyleChoice } from "../../../../lib/chem/style";
import type { Workspace3D } from "../../../../lib/chem/workspaceStyle3d";
import type { Role3D } from "../../../../lib/chem/style3d";
import type { Biopolymer, ChainsChange, ChainsDrawn } from "../../../../lib/chem/biopolymer";
import type { RigidMove } from "../../../../lib/chem/rigidFit";
import type { Basis, Superposition } from "../../../../lib/chem/superpose";
import type { BondChem, ParsedAtom, ParsedBond } from "../../../../lib/chem/molecule";
import type { Workspace } from "../utils/workspace";
import type { CalcInfo, Unmarked } from "../../../../lib/calc/output";
import type { NumberValue, Table } from "../../../../lib/table";
import type { ChartValue } from "../../../../lib/chart";
import type { DiagramValue } from "../../../../lib/energyDiagram";
import type { EntryStatus, Property, ReadAnew } from "../../../../lib/entry";
import type { PictureMedia } from "../../../../lib/picture/image";
import type { PdfLink } from "../../../../lib/pdf/reader";
import type { Matte } from "../../../../lib/picture/matte";
import type { JobState, KeptRole } from "../../../../lib/jobs";
import type { PagePlace } from "../../../../lib/pdf/layout";
import type { KeptBond, KeptCentre } from "../configuration/kept";
import type { Carried } from "../projections/extend";
import type { LabelSide } from "../../../../lib/layout/names";
import type { LabelWeight } from "../../../../lib/chem/layout2d";

/** An atom as the editor holds it: its chemistry (lib/chem/molecule), where it is, and more. */
export type Atom = EditorAtom & {
  /**
   * The kind of atom number it shows beside it (docs/WORKSPACE.md, *Atom numbers*): its place in its structure (*Atom order*), its map
   * number (*Atom map*), its locant (*Locants*) - the same kind as the rest of its group, utils/drawnNumbers; unset, none. What it shows
   * is written from it as `numberText` by the settling after each edit.
   */
  numberShown?: AtomNumberKind;
  /** The configuration it states as a centre, kept (configuration/kept): read after every change, said where an edit changed it. */
  config?: KeptCentre;
  /**
   * Which way its label reads where its one bond is upright and either way reads - leftward (HO, HOH2C) or rightward (OH, CH2OH): put so
   * by a Haworth ring's labels where the other way would run into the drawing (projections/haworthLabels; lib/chem/layout2d `Atom.reads`).
   * And an element's label a bond would run through, its H set as its bonds give it: its H put on the row on that side, where no bond of
   * it leaves that way - NH for an NH stacked on a bond, HO for an OH whose H was on another's wedge -, or over or under it - put so by Clean-up's layout.
   * Clean-up takes it away. Meno's own: the side the chemist sets is `labelSide`, over it.
   */
  reads?: LabelSide;
  /**
   * The side its label runs to, where the chemist set it from the atom's menu (*Label side*): left (HO, MeO), right (OH, OMe), or
   * its H, or the group of an atom written with what it carries (NMOM), on a line above or below its symbol (lib/chem/layout2d
   * `Atom.labelSide`). Kept through moves, Clean-up and a Haworth
   * ring's labels; unset, Meno decides.
   */
  labelSide?: LabelSide;
  /** The level of the page its structure lies on, one for all of its atoms (utils/pageOrder). */
  level?: number;
  /**
   * How near the viewer the atom is, where its structure is drawn in
   * perspective - a cage, as Clean-up draws one: a bond passing behind
   * another is drawn broken there. World units.
   */
  z?: number;
  /**
   * A stereocentre whose configuration the perspective drawing itself shows,
   * with no wedge: it is read from where its bonds point (lib/layout/drawn).
   * False where a group was put at it by hand at a place that shows none
   * (projections/shownByPlace): it is open, with the page's mark, till a
   * wedge says it or its group is put at a place that does - cleaned up,
   * drawn flat and back too.
   */
  stereoCentre?: boolean;
  /**
   * Where its charge - with a radical's dots - was put by hand: its middle,
   * from the atom, in ems of the drawing's labels. Unset, where the drawing
   * puts it (lib/chem/layout2d).
   */
  chargeAt?: MarkAt;
  /** Where its R or S was put by hand, likewise (chem/marks). */
  stereoAt?: MarkAt;
  /** Its R or S shown, where it is a stereocentre: asked for on it, its structure or a selection holding it (docs/EDITOR-2D.md, *R and S*). */
  stereoShown?: true;
  /** Its structure's formula, weight and masses shown on a chip under it (docs/WORKSPACE.md, *Properties under a structure*; utils/propertiesShown): said by one of its atoms. */
  propertiesShown?: true;
  /** What was typed for its label, where it was read as something else (obz, read as OBz): had back from its menu. */
  typed?: string;
  /** The colour its label - its charge too - is drawn in, where it is given one (#rrggbb). */
  color?: string;
  /** The colour it is highlighted in, behind the drawing, where it is (#rrggbb; drawn as a light tint). */
  highlight?: string;
  /** Its label - its charge with it - set bold, for emphasis, or regular (docs/EDITOR-2D.md, *Label weight*): a look, no chemistry. Unset, as the style sets labels. */
  weight?: LabelWeight;
  /** Where it was drawn in the figure it was read from - a PDF's, or a picture (docs/PDF.md, *Stage 5*): lit there while it is under the pointer, and it while that place is. */
  seen?: FigureSpot;
  /** What was unsure of it as it was read from a figure: marked until it is changed. */
  unsure?: Unsure;
  /** What of its file it is drawn near to, not as: said by its structure's mark till it is changed. */
  nearly?: NearlyRead[];
  /** The stack of drawings it is in, with the record it is of (utils/stacks). */
  stack?: AtomStack;
  /**
   * The structure of several parts it is in, by number (docs/EDITOR-2D.md,
   * *One structure of several parts*): the atoms that share it are one
   * structure, bonded or not - a salt, a complex, the side of a map.
   */
  joined?: number;
  /**
   * How large its structure is shown (docs/WORKSPACE.md, *Magnified
   * display*): every atom of a structure says the same; held where it is
   * shown, so many times as far apart about its centre, and read at its
   * true size by whatever is chemistry (lib/chem/magnified2d). Unset, 1.
   */
  magnified?: number;
  /**
   * What it holds of a flat drawing that *Draw as chair* turned a ring of its structure into a chair, kept so that *Draw flat* on that
   * ring gives the drawing back while the structure is the same (projections/flatAgain): one for each drawing remembered.
   */
  flatKept?: FlatKept[];
};
/**
 * Of a flat drawing remembered as *Draw as chair* turned a ring of it into a chair (projections/flatAgain), what one atom holds. Every
 * place is on the page as it was then; where the chair lies now says where they go, should it have been moved or turned whole since.
 */
export type FlatKept = {
  /** Which drawing it is of: one number for each drawing remembered, none other in its structure the same. */
  of: number;
  /** Where it was in the flat drawing - with its depth, whether it was a centre in space, and which way its label read there - given back. None: only looked at. */
  was?: { x: number; y: number; z?: number; stereoCentre?: boolean; reads?: LabelSide };
  /** Where it lay as the chair was drawn: where it must lie still, as the chair lies, for the drawing to be given back - it is not the chair's to move. */
  still?: { x: number; y: number };
  /** One of the ring's atoms: its place round the ring, 0 to 5. */
  ring?: number;
  /**
   * On the ring's atom at place 0: the structure as it was - its identity and its labels, as one key - how many atoms and bonds hold the
   * drawing, and where the chair lay: its middle, its bond length and how far it was turned.
   */
  chair?: { structure: string; atoms: number; bonds: number; x: number; y: number; scale: number; turn: number };
};
/** Of a flat drawing remembered (`FlatKept`), what one bond holds: its wedge, hash or wave there, and the end it was narrow at (`a` or `b`). */
export type FlatKeptBond = { of: number; stereo?: Bond["stereo"]; narrow?: "a" | "b" };
/**
 * Of a stack of drawings - a file's records drawn flat, standing in one
 * place, one shown at a time (utils/stacks) - which stack an atom is in, by
 * its id, which record it is of, by its place in the file, the record's
 * title, and whether the stack is laid out as a grid. As a copy or a file
 * carries it, and only so, whether its record is the one its stack shows.
 */
export type AtomStack = { id: number; record: number; title?: string; spread?: true; shown?: true };
/**
 * A stack of drawings going over from one record to the next (EditorState
 * `recordSwaps`) - or, stacked again, from all of them to one: the records
 * going out of sight then, as they stood (`gone`).
 */
export type RecordSwap = { from: number[]; to: number[]; start: number; gone?: Model };
/**
 * A place on a PDF's page - the PDF, by its SHA-256, the page, and the
 * point, in points from its top left - or in a picture: the picture, by its
 * SHA-256, no page, and the point in its pixels from its top left; and how
 * long the bonds of the figure there are drawn, in the same, which says how
 * near is near.
 */
export type FigureSpot = {
  sha256: string;
  page?: number;
  x: number;
  y: number;
  bond: number;
  /** Said to have been checked against the figure, by the chemist (docs/PDF.md, *Read from a figure*): its structure's note gone. */
  checked?: true;
};
/** What Meno said was unsure of a part as it read it from a figure, and what the part was then (utils/figures `partAs`): marked while it is still that. */
export type Unsure = {
  said: string[];
  as: string;
  /** Of an atom put an H its file does not place: the others of its ring system that could carry it, by id (workflow/carriersAsked). */
  or?: number[];
};
/** Where a mark was put by hand: its middle, from what it is of - an atom, a bond's middle - in ems of the drawing's labels. */
export type MarkAt = { x: number; y: number };
export type Bond = BondChem & {
  /** The configuration it states as a double bond or an axis, kept (configuration/kept). */
  config?: KeptBond;
  id: number;
  a: number;
  b: number;
  order: 1 | 2 | 3;
  /** A single bond's wedge, hash or wave; a double bond's "either": cis or trans not known. */
  stereo?: "up" | "down" | "wavy" | "either" | "none";
  doubleMode?: "auto" | "center" | "left" | "right";
  /**
   * The atom (by id, `a` or `b`) a wedge is narrow at: a stereo wedge's
   * centre, a perspective wedge's far end. Kept by atom, so a bond added or
   * taken away beside it does not move it; every wedge in a document has
   * one (document `wedgesHeld`). None given, the end with more bonds (`a`
   * on a tie).
   */
  narrow?: number;
  /**
   * How a single bond with no stereo is drawn; plain when unset. "wedge" is
   * a ring's bond in perspective toward the viewer, narrow at `narrow`; on
   * a double bond it, or "bold", is the line the second one is drawn
   * beside.
   */
  display?: "plain" | "bold" | "hashed" | "dashed" | "wedge";
  /** A dative bond, drawn as an arrow from `a`, the donor, to `b`. */
  dative?: boolean;
  /**
   * The bonds (by id) it passes behind where they cross on the page - said by the chemist, or laid by Clean-up (`behindLaid`): drawn with a gap
   * there (chem/crossings). A look; kept on the bond behind, never both ways, and only where the two bonds' atoms do not all carry a depth, which
   * says it then.
   */
  behind?: number[];
  /** Those of `behind` that Clean-up laid, from the configuration: each Clean-up lays them again; the others are the chemist's, which it keeps. */
  behindLaid?: number[];
  /** The bonds (by id) it crosses with no gap, said by the chemist (*No gap*): Clean-up lays none there. Kept on either of the two. */
  noGap?: number[];
  /**
   * Its line stops close to the label at its end (lib/chem/layout2d `Bond.close`): a labelled group's bond inside a Haworth ring's
   * picture, so that its stem shows as the figures draw it - put so as the label is typed (projections/haworthLabels). Clean-up takes it
   * away.
   */
  close?: true;
  /** Where its E or Z - an axis's Ra or Sa - was put by hand, from the bond's middle (`MarkAt`). */
  stereoAt?: MarkAt;
  /** Its E or Z shown, where it has one, as an atom's R or S (`Atom.stereoShown`). */
  stereoShown?: true;
  /** The colour it is drawn in, where it is given one (#rrggbb). */
  color?: string;
  /** The colour it is highlighted in, behind the drawing, where it is (#rrggbb). */
  highlight?: string;
  /** What was unsure of it as it was read from a figure: marked until it is changed. */
  unsure?: Unsure;
  /** What of its file it is drawn near to, not as: said by its structure's mark till it is changed. */
  nearly?: NearlyRead[];
  /** What it holds of a flat drawing remembered as *Draw as chair* turned a ring of its structure into a chair (`Atom.flatKept`). */
  flatKept?: FlatKeptBond[];
};

import type { FlowParts } from "../workflow/parts";
import type { GuideMarks } from "../presenting/guides";
import type { NearlyAt } from "../utils/nearlyRead";
import type { NearlyRead } from "../../../../lib/doc/nearly";

/**
 * A change of configuration an edit made (configuration/watch): its words, and the structure it was said of, tied to it as it was right
 * after the edit (utils/tiedSaying) - said by that structure's mark at its top right while it is just so (utils/configurationNotes).
 */
export type ConfigurationNote = { id: number; text: string; tie: Tied };

export type Sel = { atoms: Set<number>; bonds: Set<number> };
/**
 * A workflow's parts selected, as the drawing's are (docs/WORKFLOWS.md, *Copying*): sets and steps, by id - the wires among them with them -
 * and wires selected for themselves (`wires`; none where it is not there), which a Delete takes and nothing moves.
 */
export type SelFlow = { sets: Set<number>; steps: Set<number>; wires?: Set<number> };

export type Model = { atoms: Atom[]; bonds: Bond[] };
/** Rings filled with a colour (#rrggbb), behind the drawing, by each ring's key: its atoms' ids, ascending, joined by "-" (utils/rings). */
export type RingFills = Record<string, string>;
/** The aromatic rings drawn with a circle in place of their double bonds, by ring key, as a fill is (`RingFills`): those with one only. */
export type RingCircles = Record<string, true>;
/**
 * An arrow (docs/EDITOR-2D.md, *Arrows*): a reaction's, or any - where its
 * middle is, which way it points from its tail to its point and how far
 * apart they are; its kind, heads, dashes, weight and the corners its line
 * turns at (lib/chem/reactionArrow `ArrowForm`); its colour (#rrggbb; none
 * of its own, the bonds' ink).
 */
export type Arrow = ArrowForm & Levelled & {
  id: number;
  x: number;
  y: number;
  angle: number; // radians
  length: number; // world units
  /** What it sets for itself over the drawing style: its line and its head. */
  look?: ArrowLook;
  color?: string;
  /** Its reaction's atom map, where one was made (chem/atomMap). */
  atomMap?: ArrowAtomMap;
  /** What of its file it is drawn near to, not as: said by its mark till it is changed. */
  nearly?: NearlyRead[];
};
/**
 * A drawn reaction's atom map, kept on its arrow (docs/ATOM-MAPPING.md, *On
 * a drawn scheme*): each side in 3D as one structure, as it was mapped, and
 * the drawn atom each of its atoms is (none for a hydrogen made for it);
 * every complete map, best first - for each product atom, its reactant
 * atom - none where the atoms do not all map; the one shown and used; and
 * whether its numbers and reacting centres are shown on the drawing. What
 * the drawing was when it was made (chem/make3d `signatureOf`) tells a map
 * of a drawing changed since.
 */
export type ArrowAtomMap = {
  drawnAs: string;
  reactant: { atoms: { el: string; x: number; y: number; z: number; charge?: number; isotope?: number }[]; bonds: { a1: number; a2: number; order: number; quadruple?: true }[]; drawnFrom: (number | null)[] };
  product: { atoms: { el: string; x: number; y: number; z: number; charge?: number; isotope?: number }[]; bonds: { a1: number; a2: number; order: number; quadruple?: true }[]; drawnFrom: (number | null)[] };
  maps: number[][];
  complete: boolean;
  chosen: number;
  shown: boolean;
  /**
   * Before's atoms' numbers, by its atom (chem/atomMap `beforeNumbers`), where
   * they were renumbered (*Renumber atoms*); else its heavy atoms in its
   * order, then its hydrogens.
   */
  numbers?: number[];
  /** The drawn atoms of the structures left out of the reaction when it was made, as the drawing did not say whose they were (chem/atomMap `reactionOf`): one of them taken in since, the map is of a drawing changed. */
  left?: number[];
  /** The drawn atoms of the structures taken in that the step before may have made too: one of them that step's since, the map is of a drawing changed. */
  doubted?: number[];
  /** Before's heavy atoms, by index, whose numbers are Meno's own order where no rule of IUPAC's decided them (`iupacNumbering`'s own). Kept with `numbers`. */
  own?: number[];
  /**
   * The conformers paired (*Pair conformers*, chem/structureMaps): Before's
   * frames and After's, each with each - frame 0 a molecule's own - to be
   * written a pair of records each.
   */
  pairs?: { before: number[]; after: number[] };
};
/** A change to an arrow's form and colour: each said is set - its kind, its heads (1 or 2), an equilibrium's full heads and which of its lines is the longer, dashes, weight, corners (none: straight) and colour - null, "even" or "regular" taking what it set away. */
export type ArrowFormPatch = {
  kind?: ArrowKind | null;
  heads?: 1 | 2;
  full?: boolean;
  longer?: ArrowLonger | "even";
  dash?: boolean;
  weight?: ArrowWeight | "regular";
  corners?: ArrowCorner[] | null;
  color?: string | null;
};
/** A "+" between two structures of a reaction scheme: where its middle is. */
export type Plus = Levelled & { id: number; x: number; y: number };
/**
 * A relation on the page - an electron-pushing arrow, its ends references to the drawing (lib/chem/relation, docs/REFERENCES.md):
 * where it leaves, an atom - from its lone pair, where one is drawn there - or a bond; where it goes, an atom, a bond or the gap
 * between two atoms where a bond forms.
 */
export type { Relation } from "../../../../lib/chem/relation";
/** A press on words on the page that opens them to be written: where on the page, where on the screen and when - and whether a drag goes on from it. */
export type CaptionPress = { at: { x: number; y: number }; client: { x: number; y: number }; t: number; drag: boolean };

/**
 * Words on the page - a reaction's reagents and conditions, or anything
 * else - where their middle is (lib/chem/captions); over or under an arrow,
 * `arrow`, going where it goes.
 */
/** Words on the page: where their middle is, what they say, the arrow they are over, - made as wide as something - how wide they are, broken into lines at it, how their lines lie in it, centred unless said (lib/chem/captions), and - taken out of a PDF - where they came from. */
export type Caption = Levelled & {
  id: number;
  x: number;
  y: number;
  text: string;
  arrow?: number;
  /**
   * The structure it belongs to (docs/EDITOR-2D.md, *Text*): a drawing's,
   * by one of its atoms, or a molecule in 3D - moved, turned, copied and
   * deleted with it. Never over an arrow as well.
   */
  of?: CaptionOf;
  /**
   * Belonging to a drawing's structure, they are its compound's number, as
   * *Number compounds* writes it (docs/EDITOR-2D.md, *Numbering a scheme's
   * compounds*): written again by it, never kept in step. Free, they are
   * words only.
   */
  number?: true;
  /**
   * Belonging to a drawing's structure, they are its name, and follow it (docs/EDITOR-2D.md, *Text*): `of`, the key of the structure
   * `text` is the name of (utils/nameFollows `keyOf`) - empty where that has none; `wide`, its width is one a hand gave it;
   * `kind`, which of its names it is, where it is not the one given first (lib/chem/names/write `writeNames`): the structure edited, it goes on being
   * that one where there is one. Typed over or free, they are words only.
   */
  name?: { of: string; wide?: true; kind?: NameKind };
  /** What the PDF its structure was put down from numbers the compound by, however it is numbered here (docs/EDITOR-2D.md, *Numbers in words read as compounds'*): by it, words from that PDF name it. */
  paper?: PaperNumber;
  /**
   * The cycle's arrow coming in or going out they are the words of
   * (docs/EDITOR-2D.md, *Catalytic cycles*): by the cycle, where the arrow
   * joins it and which way it goes, in or out - carried round, turned and copied with it, however long
   * they are made. Never over an arrow, nor a structure's, as well.
   */
  branch?: CaptionBranch;
  width?: number;
  align?: "left" | "right" | "justify";
  from?: WordsFrom;
  /** Its own size, in points; unset, the drawing's labels' (lib/chem/captions `wordsFontPx`). */
  size?: number;
  /** Its own typeface, by name; unset, the drawing's labels' (lib/chem/captions `wordsLabelSet`). */
  font?: string;
  /** Its own line spacing, as a multiple of single spacing; unset, single (lib/chem/captions `wordsLineEms`). */
  lines?: number;
  /** Letters of it set otherwise than the rest - bold, in italics, in a colour, raised or lowered - apart and in order (lib/chem/captions `WordsMark`). */
  marks?: WordsMark[];
  /** What makes them a table: tabs between their cells, line ends between their rows (lib/chem/tableWords). Never over an arrow. */
  grid?: WordsGrid;
  /** How they stand since their arrow was taken from them, or they from it (docs/EDITOR-2D.md, *An arrow and the words over it are two things*): as they were laid by it. */
  stands?: WordsStand;
  /** What of their file they are drawn near to, not as: said by their mark till they are changed. */
  nearly?: NearlyRead[];
};
/**
 * How words lie that an arrow no longer lays: where their lines begin
 * besides the typed ones, how many of them are the first part, where they
 * are in two (over an arrow and under it), and where the middle of each part
 * is from the words' own place.
 */
export type WordsStand = { breaks: number[]; over?: number; parts: { x: number; y: number }[] };
/**
 * A change to words on the page: written anew, moved, put over an arrow or
 * taken from one (`arrow` null), made as wide as something or as their
 * words (`width` null), laid otherwise, given a size, a typeface or a line
 * spacing of their own or the labels' (`size`, `font`, `lines` null),
 * their letters marked otherwise (`marks`, none for plain).
 */
/** The arrow of a cycle words are the words of: the cycle, by its id, and the arrow, by where it joins it and which way it goes (lib/chem/cycle `sameBranch`). */
export type CaptionBranch = { cycle: number } & CycleBranch;
/** A compound's number in a PDF: the PDF, by its SHA-256, and the number as it prints it. */
export type PaperNumber = { sha256: string; label: string };
/** The structure words belong to: a drawing's, by one of its atoms; or a molecule in 3D. */
export type CaptionOf = { atom: number } | { molecule: number };
export type CaptionPatch = {
  /** Belonging to a structure, or (null) to none: free. */
  of?: CaptionOf | null;
  /** The words of a cycle's arrow, or (null) of none: free. */
  branch?: CaptionBranch | null;
  text?: string;
  /** Whether they are their structure's compound's number - as they were, unless said. */
  number?: boolean;
  x?: number;
  y?: number;
  arrow?: number | null;
  width?: number | null;
  align?: "left" | "center" | "right" | "justify";
  size?: number | null;
  font?: string | null;
  lines?: number | null;
  marks?: WordsMark[];
  /** A table's grid as it is to be: of words that are one. */
  grid?: WordsGrid;
};
/** Where words taken out of a PDF came from (docs/PDF.md, *Taking things out*): the PDF, by its SHA-256, and the places they ran between. */
export type WordsFrom = { sha256: string; from: WordPlace; to: WordPlace };
/**
 * A PDF on the page (docs/PDF.md): the file it is, by its SHA-256 - held in
 * Meno's cache and kept in the workspace's file - its name, each page's
 * width and height in points, where the middle of its top page lies, which
 * page is on top, and whether its pages are spread out (lib/pdf/layout).
 */
export type PdfItem = Levelled & {
  id: number;
  name: string;
  sha256: string;
  pages: [number, number][];
  x: number;
  y: number;
  page: number;
  spread?: boolean;
  /**
   * Its pages put in places of their own while spread, each where its
   * middle lies from where the PDF lies, the last put there on top (lib/pdf/
   * layout `PagePlace`). Kept while they are gathered: spread again, they
   * go back there.
   */
  placed?: PagePlace[];
  /** Made small, an icon about a benzene ring's size, its top page on it (lib/pdf/layout `ICON_HEIGHT`). */
  icon?: boolean;
  /** Writing by hand on its pages, each piece on the page it was begun on and going wherever that goes (docs/PRESENTING.md, *Handwriting*). */
  inks?: PdfInk[];
  /**
   * Read in the column, its name among the texts' (docs/PDF.md, *In the
   * column*): where the column's top was, in pages from the first's top -
   * 2.5, half way down the third, the gap under it counted - and how large
   * its pages were, 1 as wide as the column. Kept, not a step to undo.
   */
  reading?: PdfReading;
  /** The page's units in one of its points, as it was laid: the workspace's (lib/pdf/layout `pointFor`), scaled with the page as its style changes (restyle); unset, ACS 1996's (`POINT`). */
  point?: number;
};

/**
 * A picture on the page (docs/PDF.md, *A picture*): an image - a PNG or a
 * JPEG - by its SHA-256, held for the session (lib/picture/held) and kept in
 * the workspace's file; its name; its size in pixels; where its middle lies;
 * how wide and tall it is drawn, in the page's units; and how far it is
 * turned, anticlockwise, in radians.
 */
export type PictureItem = Levelled & {
  id: number;
  name: string;
  sha256: string;
  media: PictureMedia;
  px: [number, number];
  x: number;
  y: number;
  w: number;
  h: number;
  turn?: number;
  /** Where it was cut out of a PDF, if it was (docs/PDF.md, *Taking things out*). */
  from?: PictureFrom;
  /** A Render step's: the entry it is of, as its run knew it (workflow/sameEntry), so that the slides' steps on it are on the picture of the same entry when it is rendered again. */
  entry?: EntryMark;
  /** A film on a transparent background (docs/RENDER.md): where its alpha lies in each frame of its video (lib/picture/matte). */
  matte?: Matte;
  /** A film on a transparent background: its film with transparency, by its SHA-256 - a QuickTime file, its alpha kept - held and kept beside it. */
  forSlides?: string;
};

/**
 * What tells one entry of a step from another (workflow/sameEntry), each a short key: where its atoms are; what it was made from, and
 * is; what it is, by its name and which stereoisomer - and, while the page is open, which frame of which of its molecules (`from`).
 */
export type EntryMark = { at: string; from?: string; made?: string; is?: string };

/** Where a picture was cut out of a PDF: the PDF, by its SHA-256, the page, and the box, in points from the page's top left. */
export type PictureFrom = { sha256: string; page: number; box: [number, number, number, number] };

/**
 * A slide (docs/PRESENTING.md): a frame on the page round what a talk shows
 * at one point of it - where its middle is, and how wide and tall it is, in
 * the page's units. What lies in it is the page's own; the slide says only
 * what is shown. The slides' order is the talk's. `around`: while it is
 * shown, the page about it is seen too, not veiled.
 *
 * `steps`: what fades in or out on it, or goes over into something else, in
 * order, as the talk is clicked on (docs/PRESENTING.md, *Steps*); `change`:
 * how the talk comes to it. None of either, what lies in it is all there.
 *
 * `notes`: what whoever gives the talk wants to read while it is shown (docs/PRESENTING.md, *Notes*): theirs alone, never on the
 * page or on the slide.
 *
 * With a `paper`, it is a print frame (docs/PRESENTING.md, *Print frames*):
 * a frame as large as that paper at its true size - 1 pt on the page is 1 pt
 * on paper - its width and height always the paper's in the page's units;
 * never in the talk, numbered or shown in it.
 */
export type Slide = { id: number; x: number; y: number; w: number; h: number; around?: true; paper?: Paper; steps?: readonly SlideStep[]; change?: SlideChange; notes?: string };

/** What a slide's step can name besides a structure (presenting/slideSteps): any of these, by its kind and its id. A `relation` is an arrow between atoms, or an electron-pushing arrow. */
export type ThingKind = "molecule" | "picture" | "pdf" | "text" | "arrow" | "plus" | "caption" | "shape" | "ink" | "cycle" | "relation";
/** A thing a slide's step shows, takes away or turns into another, named as references name things (lib/chem/reference): a structure by one of its atoms, any other by its kind and id. */
export type Thing = { structure: number } | { thing: ThingKind; id: number };
/** The same as a file or a copy has it: a structure by its atom, any other by its place in its list, from 0 - only atoms keep their ids as a file is opened or a copy pasted. */
export type ThingAt = { structure: number } | { thing: ThingKind; at: number };
/** What a step does: its things fade in, or out, or the one it names goes over into another. */
export type StepMotion = "in" | "out" | "morph";
/** What a step waits for: a click, or the step before it - beside it, or after it; or, of a slide's first, nothing but the slide coming into view. */
export type StepStart = "click" | "with" | "after" | "come";
/**
 * One thing that happens on a slide while it is shown (docs/PRESENTING.md, *Steps*): what fades in or out together, or - a morph,
 * of one thing alone, or of several structures that become one together - goes over into another (`into`); what it waits for; and how long it takes, in seconds.
 */
export type StepOf<T> = { motion: StepMotion; things: readonly T[]; into?: T; start: StepStart; seconds: number };
/** A slide's step, by an id of its own among all the slides' steps: the page's own, not saved. */
export type SlideStep = StepOf<Thing> & { id: number };
/**
 * How a talk comes to a slide from the one before it, where that is not the view's move as ever: a fade, and how long it takes, in
 * seconds; and the things of an earlier slide that go over into things of this one as it does - several structures into one, each a pair of its own.
 */
export type ChangeOf<T> = { fade?: number; pairs?: readonly PairOf<T>[] };
/** Two things, the one of which goes over into the other. */
export type PairOf<T> = { from: T; into: T };
export type SlideChange = ChangeOf<Thing>;
/** A slide as a file or a copy has it: its steps' things by their places. */
export type SlideCarried = SlideNaming<ThingAt>;
/** A slide whose steps name their things as `T` does. */
export type SlideNaming<T> = Omit<Slide, "steps" | "change"> & { steps?: readonly StepOf<T>[]; change?: ChangeOf<T> };

/** The papers a print frame can be: ISO A4, or US Letter. */
export type PaperSize = "a4" | "letter";
/** A sheet of paper: its size, and whether it lies on its side (landscape) or stands (portrait). */
export type Sheet = { size: PaperSize; landscape?: true };
/** A journal's column, `width` millimetres wide and as high as what is in it (presenting/columnFrame). */
export type Column = { width: number };
/** What a print frame is as large as: a sheet of paper, or a journal's column. */
export type Paper = Sheet | Column;
/** A print frame that is a column. */
export type ColumnFrame = Slide & { paper: Column };

/**
 * A shape on the page (docs/PRESENTING.md, *Shapes*): a rectangle - its
 * corners square or rounded - an ellipse or a line, where and how
 * lib/chem/shapes says - and its line's colour (none of its own, the
 * drawing's ink; "none", no line) and its fill (none of its own, none).
 * A shape is a shape: no words in it, but for the word at the upper right
 * of brackets (`word`: a double dagger, a charge; none said, the charge of
 * what is inside where it has one, and "" for nothing written). Brackets
 * round atoms (`around`, by id) lie round them wherever they go, until
 * moved or sized by hand (utils/bracketsRound). Each lies over those before it.
 */
export type Shape = ShapeGeometry & Levelled & { id: number; stroke?: string; fill?: string; word?: string; around?: number[]; /** What of its file it is drawn near to, not as: said by its mark till it is changed. */ nearly?: NearlyRead[] };
/**
 * A change to a shape: where it lies, its corners' radius (0, square), its
 * line's width in points (null, as the drawing's bonds), dashed or not, its
 * line's colour and its fill (null, none of its own); brackets round or
 * square, and the word at their upper right (null, as they say by themselves).
 */
export type ShapePatch = Partial<Pick<ShapeGeometry, "x0" | "y0" | "x1" | "y1" | "radius">> & {
  width?: number | null;
  dash?: boolean;
  stroke?: string | null;
  fill?: string | null;
  round?: boolean;
  word?: string | null;
};
/**
 * A shape being drawn from Quick Add: its kind, where it was begun, where the pointer is, and whether Shift keeps it even. A
 * pair of brackets coming along under the pointer, its two lines as they would stand (`pair`), and what they are at (`key`).
 */
export type ShapeDraft = {
  kind: ShapeKind;
  from: { x: number; y: number };
  to: { x: number; y: number };
  even: boolean;
  pair?: { lines: { x: number; y: number }[][]; key: string };
};

/**
 * A piece of writing by hand on the page (docs/PRESENTING.md,
 * *Handwriting*): strokes written one after another in one pen, near each
 * other - selected, moved, coloured and deleted together. `width`, which of
 * the pen's three widths (lib/chem/ink `INK_WIDTHS_PT`: a pen's first as wide
 * as the drawing's bonds, following its style); `color`, its own -
 * none, a pen's is the drawing's ink and a marker's the first of the colour
 * set in use (lib/chem/ink `markerColour`).
 */
export type Ink = Levelled & { id: number; pen: InkPen; width: 0 | 1 | 2; color?: string; strokes: InkStroke[]; /** What of its file it is drawn near to, not as: said by its mark till it is changed. */ nearly?: NearlyRead[] };
/** A piece of writing by hand on a PDF's page: as one on the page (`Ink`, but numbered by its place among its PDF's), on page `page`, its strokes' points in that page's points from its top left. */
export type PdfInk = Omit<Ink, "id" | "nearly"> & { page: number };
/** What a stroke is written in: the pen, its width, its colour. */
export type InkLook = Pick<Ink, "pen" | "width" | "color">;
/** Writing with a mouse or a trackpad, its card open: what writes - a pen, a marker or the eraser - in what colour and width. */
export type InkMode = { tool: InkPen | "eraser"; color: string | null; width: 0 | 1 | 2 };

/**
 * A talk being given from the slides: the slide shown, by its place in the talk's order (presenting/printFrames `talkOf`: print
 * frames not among them); and how many clicks of its steps are done on each slide, by its id, that is not as it comes (presenting/talk).
 */
export type Presenting = { at: number; done?: Readonly<Record<number, number>> };

/** A box drawn on a PDF's page, to be taken out as a picture: the PDF, the page, and the box, in points from its top left. */
export type PdfBox = { id: number; page: number; box: [number, number, number, number] };

/** A page of a PDF spread, selected by a click on it (docs/PDF.md, *Pages placed one by one*): the PDF, and the page. */
export type PdfPageSel = { id: number; page: number };

/**
 * A box carried out of a PDF as a picture (components/PictureFlight): the
 * box, on its PDF's page; where it lay at first - its top left, in the
 * window's pixels, and how many pixels a unit of the page was there -
 * where it was pressed, and when. `now` is changed in place as the pointer
 * goes, and read each frame: where it is, whether over the canvas, the
 * picture as it is shown, once drawn, and how it ends - on the page, how
 * far from where it is let go it goes (`by`, in units of the page), where
 * a conversation's frame has it go elsewhere. `landing`: the
 * picture on the page it has become, not drawn until this has settled.
 */
export type PictureFlight = {
  box: PdfBox;
  /** The page's units in a point of the PDF it is cut out of (lib/pdf/layout `pointOf`). */
  point: number;
  from: { left: number; top: number; k: number };
  grab: { x: number; y: number };
  start: number;
  now: { x: number; y: number; over: boolean; shown: ImageBitmap | null; end: { to: "page" | "back"; start: number; by?: { x: number; y: number } } | null };
  landing?: number | null;
};

/** A picture held, as it is put on the page: its name, what it is known by, what it is, its size in pixels and its resolution, where it gives one - and where it was cut out of a PDF, if it was. */
export type PictureToAdd = { name: string; sha256: string; media: PictureMedia; width: number; height: number; dpi?: number; from?: PictureFrom };

/** Where a PDF is read in the column, and how large: `PdfItem.reading`. */
export type PdfReading = { at: number; zoom: number };
/** Which of the 3D style's two looks a molecule is drawn in (lib/chem/style3d). */
export type Look3D = Role3D;

/** What a 3D structure's search going on has brought so far (docs/WORKSPACE.md, *As its search goes on*): its conformers, shown over what the document holds of it until the search ends. */
export type Grown3D = Pick<Molecule3D, "atoms" | "frames" | "energies" | "made" | "symmetryNumbers">;

/**
 * A 3D structure whose search goes on: what it has brought so far; the key
 * its making was recorded with - for what the search brings to join that
 * step where nothing came between; and its atoms and frames as the
 * document holds them as it began (`base`): an edit that changes either -
 * an atom moved, a conformer taken away - ends the search, the edit kept:
 * what it brings is never written over one.
 */
export type Growing3D = { grown: Grown3D; key: string; base: Pick<Molecule3D, "atoms" | "frames"> };
/**
 * A measurement on a molecule in 3D, between its atoms by index, in the
 * order they were chosen: two, a distance; three, the angle at the middle
 * one; four, the torsion angle about the middle two. It is measured afresh
 * in whatever frame is shown.
 */
export type Measure3D = { id: number; atoms: number[] };
/**
 * What a structure of a superposition holds of it (docs/WORKSPACE.md,
 * *Superposition*; utils/superposition3d). The structures stay molecules of
 * their own, and stand and turn as one: where the first of them stands and
 * how it is turned says where every other does. The RMSD is not kept, being
 * worked out from the pairs as the structures now are.
 */
export type Superposed3D = {
  /** The superposition, by an id the structures of one share. */
  id: number;
  /** Which of its structures this is, counted from 1: the least, the first. */
  n: number;
  /** The colour its carbons - without any, its heaviest element (utils/memberLook) - and its ribbon are drawn in. */
  colour: string;
  /** Told apart by strength, not by colour: each in its elements' colours, the first at full strength and the others paler. The same of all of them. */
  pale?: true;
  /** What it was laid by; unset, of the one the others were laid on. */
  fit?: SuperposedFit;
  /** Without a fit, its move from its own coordinates into those the structures share; unset, none. With one, worked out from its pairs in the frames shown. */
  move?: RigidMove;
};
/** How a structure is laid on another of its superposition (lib/chem/superpose `Superposition`). */
export type SuperposedFit = {
  /** The one it is laid on, by its number (`n`). */
  onto: number;
  basis: Basis;
  /** The atoms the RMSD is over: each of this one, and its partner in the other. */
  pairs: [number, number][];
  /** Atoms that correspond, but that it is not over. */
  rest?: [number, number][];
  /** There were more ways to pair the atoms than were tried. */
  searched?: false;
  /** The frames, this one's and the other's, in which the one is the other's mirror image. */
  mirror?: [number, number];
  chains?: Omit<NonNullable<Superposition["chains"]>, "all">;
};
/**
 * A molecule in 3D, standing on the page: its atoms where its file put
 * them, in ångströms, and its bonds by atom index. How it is turned, and
 * which frame is shown, are the view's (`turns3d`, `frames3d`), not the
 * document's: they change nothing about it.
 */
export type Molecule3D = Levelled & {
  id: number;
  atoms: ParsedAtom[];
  bonds: ParsedBond[];
  /**
   * Where on the page its centre stands, in world units; and `z`, how high
   * above the page - unset, as high as it reaches, so that no turn takes it
   * behind the page. Molecules turned together as one body have their
   * heights set, each where the turn put it.
   */
  at: { x: number; y: number; z?: number };
  /** The rest of a file's frames (a trajectory, conformers): x, y, z of every atom, frame by frame. */
  frames?: number[][];
  /**
   * Why a program step could not do it, frame by frame (null, a frame it
   * did): what a step's Failed exit holds (workflow/failures) - kept with
   * it, its chip saying it in plain words.
   */
  failed?: (Failure | null)[];
  /**
   * Where a run ended converged, frame by frame (workflow/converged; null,
   * a frame none did): an optimisation, a saddle point's, a path's highest
   * point refined - each of its frame's geometry, by its key.
   */
  converged?: (Converged | null)[];
  /**
   * A conformer set's: the imaginary frequencies each conformer's
   * calculation judged it has (lib/calc/output `CalcInfo.imaginary`), frame
   * by frame - null, none. A single geometry's are its calculation's own.
   */
  imaginary?: (number[] | null)[];
  /**
   * Its file's marks of which frames failed, or are no minimum (`failed`,
   * `imaginary`), did not read: kept as such - its frames' state not known,
   * so that no step weighs one as a minimum (utils/copyPaste
   * `readCarried3D`, workflow/meno `notAllMinima`).
   */
  marksUnread?: true;
  /** Each frame's energy, where its file gives one, in hartrees: the first frame's first - NaN, a frame given none (saved as null). */
  energies?: number[];
  /**
   * The lowest of its compound's conformers before a step split them, where it is a part of them or that lowest is not one of its
   * frames: what its frames' energies are told from (docs/WORKFLOWS.md, *One lowest*; utils/lowest), so that a conformer reads one
   * energy above in every set it goes on in. None, its own lowest.
   */
  zero?: Lowest;
  /**
   * Each frame's name, the first frame's first - "", a frame with none: what
   * an XYZ file's comment lines say of them (lib/chem/xyzWriter
   * `xyzFrameName`), or the records joined as conformers (utils/asConformers).
   * Shown beside the frame's number on its chip.
   */
  frameNames?: string[];
  /** Its file's frames do not all have the same elements in the same order (lib/io/structures): not offered as conformers. */
  atomsDiffer?: true;
  /** Switched to the 3D style's secondary look; unset, drawn in its primary. */
  look?: Look3D;
  /**
   * How large it is shown (docs/WORKSPACE.md, *Magnified display*): 1.5,
   * half as large again as it is; unset, at its true size. Applied after
   * `solidOf`, about its own place - its ångströms stay true.
   */
  magnified?: number;
  /** The chip under it hidden from its menu (docs/WORKSPACE.md, *Hidden chips*): neither drawn nor given room where things are put; unset, shown as ever. */
  chipHidden?: true;
  /** Its atoms' names and residues and its secondary structure, where it is a PDB entry's chains: drawn as ribbons (lib/chem/biopolymer). */
  biopolymer?: Biopolymer;
  /** The same of a PDB file that holds no chain (lib/io/structures `FileMolecule3D`): what a PDB file written of it is written by, and nothing else. */
  fileResidues?: Biopolymer;
  /**
   * What the chemist has chosen to see of its chains - their ribbon, their
   * atoms - in each of the 3D style's two looks (docs/WORKSPACE.md,
   * *Ribbons*); unset, as the look has them. The two are kept apart, so that
   * going from one look to the other and back changes neither.
   */
  chainsDrawn?: Partial<Record<Look3D, ChainsDrawn>>;
  /**
   * Its bonds' orders, where its file gives none - coordinates alone: an
   * XYZ file, a calculation's output, a PDB entry (its ligands; its chains'
   * own are not known): "unknown" until they are found from its shape by
   * the RDKit plugin or by Meno ("perceived"), given from a SMILES ("assigned") or
   * from the wwPDB's Chemical Component Dictionary ("dictionary"), or
   * estimated from its atoms' distances ("estimated"). Unset, its file gave
   * them (utils/completeness).
   */
  bondOrders?: "unknown" | "perceived" | "assigned" | "dictionary" | "estimated";
  /** Whole without hydrogens, as the chemist has said of a molecule Meno took for a skeleton (lib/chem/skeleton): it has none to add. */
  wholeWithoutH?: true;
  /**
   * The hydrogens its file left out, added - each part's (all of it; for a
   * PDB entry, a ligand's, or its chains'), by its atoms then: as the chemist chose how it
   * is protonated ("chosen"), or as the CCD defines them ("dictionary").
   * Said over it, as they were not in its file (utils/completeness).
   */
  hydrogensAdded?: { by: "chosen" | "dictionary"; atoms: number[] }[];
  /** Where a PDB entry's ligands' bond orders, and their charges, came from, by residue: a SMILES, the CCD, an estimate from distances. */
  ligandOrders?: Record<number, "assigned" | "dictionary" | "estimated">;
  /** The atoms of a PDB entry's ligands whose bonds' orders are still unknown, where others' were found. */
  unknownOrders?: number[];
  /** A PDB entry's chains' bond orders, given residue by residue - every residue of its chains': from the Chemical Component Dictionary, or with their hydrogens as the chemist chose them (chem/chainProtonation). */
  chainOrders?: "dictionary" | "chosen";
  /** How many of its file's frames were left out as it was read - cut short, or with an atom whose place does not read: said over it (utils/completeness `leftOutMark`). */
  framesLeftOut?: number;
  /** How many of its atoms stood in one place with another as it was read - a damaged file, or none of a molecule's: said over it (utils/completeness `TOGETHER_MARK`). */
  together?: number;
  /**
   * Made by editing a result's shape (utils/edit3d): what it was made from -
   * "conformer 7", "frame 12", an output's name - as its chip says it.
   */
  edited?: { from: string };
  measures?: Measure3D[];
  /**
   * The pairs of its atoms, by index, the lower first, the chemist has marked as joined by a forming bond, or a breaking one: each
   * drawn as a dashed stick, in every frame alike (docs/WORKSPACE.md, *A forming bond*). A mark of the picture alone: its bonds,
   * their orders, its formula and what a step is given of it are as they are without.
   */
  forming?: [number, number][];
  /** The file it came from. */
  name?: string;
  /** Its record's title, where its file gives one: an SD file's record's first line (a stack's chip says it). */
  title?: string;
  /**
   * One of a stack: the molecules one file brought - an SD file's records -
   * standing in one place, one shown at a time (utils/stacks), by the
   * stack's id; laid out as a grid instead (`spread`), each where it stands.
   */
  stack?: { id: number; spread?: true };
  /** Laid on others, or having others laid on it: one of the structures of a superposition (`Superposed3D`). */
  superposed?: Superposed3D;
  /**
   * The drawing it was made from: the drawing's atom each of its atoms is,
   * by id; null, a hydrogen made for it or an atom written out of an
   * abbreviation.
   */
  drawnFrom?: (number | null)[];
  /** What its drawing was when it was made from it (chem/make3d `signatureOf`). */
  drawnAs?: string;
  /**
   * Its bonds from a metal to the centre of a ring, a chain or a double
   * bond of its atoms (eta: Cp, benzene, allyl, an alkene), by atom index:
   * each drawn as one stick from the metal to its atoms' centre, as its
   * drawing has one line (utils/molecule3d `withCentres`). Its atoms keep
   * their own bonds; the star at the centre is no atom of it.
   */
  centres?: { metal: number; atoms: number[] }[];
  /** Its frames are conformers - not a path through time - so each is as likely as its energy says (`populations`). */
  conformerSet?: boolean;
  /**
   * It is only some of a search's conformers, or one of them (docs/WORKFLOWS.md,
   * *A part of a search*): those chosen from its set's table, those an
   * Energy window or Choose one split from the others, the copies
   * Duplicates took out - and what any step makes of them. No share is
   * shown of them, for shares of these alone would not be the compound's
   * populations; a *Populations* step on them works shares out, and says
   * of what.
   */
  partOf?: true;
  /**
   * Its conformers a structure of several parts', each part searched alone
   * (docs/WORKSPACE.md, *A structure of several parts*): each frame one
   * part's conformer, the others at their lowest - its frames weighed as one
   * compound's conformers would be shares of nothing. No share is shown of
   * it, and Populations and Ensemble refuse it, saying why.
   */
  partsAlone?: true;
  /**
   * Copies of one conformer are among its frames (workflow/copies): no share
   * is shown of it, and Populations and Ensemble refuse it, saying why, until
   * *Remove duplicates* has been over it. "ask": its geometries are new, and
   * whether copies are among them is still to be measured - no share until it
   * is, and nothing said.
   */
  mayHoldCopies?: true | "ask";
  /**
   * How it was made, where something made it - its conformers' method and
   * force field - as rows to show, in the words of what made it; and what
   * its energies are (`energies`), where it gave them: the force field's
   * name, as it said it.
   */
  made?: { method?: string; how: { label: string; text: string }[]; energies?: string };
  /**
   * The entries it was made from, by id: its lineage, as each of its
   * frames' entries gives it (workflow/entries `SetEntry.madeOf`) - where
   * a *Conformers* step made it of a structure drawn whose record says
   * what that was made from (`DrawnRecord.from`), the same: the one
   * structure, in 3D. Not the molecule a step's entry is a frame of.
   */
  madeOf?: string[];
  /** What the text it was read from says of it - its charge and multiplicity, its energies - where it was read from coordinates in a text (lib/io/coordinates), as rows to show. */
  said?: { label: string; text: string }[];
  /**
   * Its bonds are where its atoms stand close enough, as its file gives no
   * bonds - an XYZ file's, a calculation's: frame by frame, so that a bond
   * forms and breaks as its frames go (utils/molecule3d `frameBondsOf`).
   */
  bondsFrom?: "distance";
  /**
   * How many of its file's atoms it leaves out, their element not read - a
   * PDB entry's unknown atom (X, UNX), say: said over it (utils/molecule3d
   * `notesOf`).
   */
  atomsLeftOut?: number;
  /**
   * Its stereocentres' and double bonds' CIP labels, by atom and bond index;
   * which of them its drawing left open - one stereoisomer of several made
   * from it - so that it is told apart from the others; and which are shown
   * (`shown`), as asked for on it or on them - where none has been, those
   * its drawing left open (`stereoShownOf`).
   */
  stereo?: {
    atoms: Record<number, string>;
    bonds: Record<number, string>;
    chosen?: { atoms: number[]; bonds: number[] };
    shown?: { atoms: number[]; bonds: number[] };
    /** Of each unit with no descriptor though it is one, why (lib/chem/cip/in3d `In3dWhy`): its groups nearly in a plane, an N that exchanges its H, the structure too large. */
    said?: { atoms: Record<number, string>; bonds: Record<number, string> };
  };
  /** The numbers shown on its atoms (utils/atomNumbers): of what kind, and on which of them - all, given none; unset, none. */
  atomNumbers?: AtomNumbersShown;
  /**
   * Each of its frames after the first, as an atom map numbers it - an
   * arrow's, or one between structures (chem/structureMaps): its atoms' map numbers in that frame - a
   * conformer may put two alike atoms each in the other's place - or null
   * where its numbering could not be resolved, and it shows none.
   */
  mapFrames?: (number[] | null)[];
  /**
   * Its atoms' locants (4a, 1'), by index: those of its drawing's atoms, while it is its drawing's (utils/drawnNumbers), whatever kind
   * of number it shows - drawn on its balls where it shows *Locants*, said on the card of an atom pointed at beside its other numbers
   * (utils/atomNumbers `atomCardHead`) - in every frame alike. Written by the settling after each edit and as the workspace opens;
   * none for an atom of no parent, nor on a molecule tied to no drawing.
   */
  locants?: [number, NumberText][];
  /** What the calculation it was read from says of it, besides its geometries and energies (lib/calc). */
  calc?: CalcInfo;
  /**
   * Each frame's number among its compound's conformers, as its conformer
   * set was first made (docs/WORKFLOWS.md): kept by a step that sets some
   * aside, so that a 7 stays a 7. Unset, they are numbered in order.
   */
  numbers?: number[];
  /** Each frame's share of its compound, as a *Populations* step worked it out; unset, by Boltzmann at room temperature where it is a conformer set. */
  shares?: number[];
  /** How many forms each frame stands for: 2 where its mirror image is counted in - or how many of it its conformer search found alike (its rotamers), where it said (`countsFrom`): a Boltzmann weight counts each. */
  degeneracies?: number[];
  /** Its degeneracies are its conformer search's own count, which stands as it is: each one's symmetry is in it (workflow/forms). */
  countsFrom?: "search";
  /** In how many ways each frame's geometry lies on itself, turned alone - its rotational symmetry number - which its share counts by (workflow/forms). None, where they are still to be measured. */
  symmetryNumbers?: number[];
  /**
   * Each frame's properties by name, as lib/entry has them - each with its
   * unit and what worked it out (a model's NLL, a descriptor) - where a
   * step or a plugin gave them (docs/WORKFLOWS.md, *Filter*): what a step
   * that works on entries reads and keeps as they were.
   */
  properties?: Record<string, Property>[];
  /**
   * Each frame's mirror image counted in, where Duplicates counted one in
   * (workflow/meno): the atoms the mirror image swaps - atom i of this
   * conformer plays the part of atom `mirrors[f][i]` in its mirror image -
   * so that an average by atom can be made over both; null, none counted in.
   */
  mirrors?: (number[] | null)[];
  /**
   * Its frames are the path to its last geometry - an optimisation's, made
   * by a step (docs/WORKFLOWS.md, *Results*) - so that a set takes it as
   * that one entry, not as many compounds.
   */
  path?: true;
  /**
   * Of an opened optimisation's or relaxed scan's geometries - its own
   * first, then its frames, from 0 - those the run found converged, which a
   * set takes as its entries: an optimisation's last, a scan's each point.
   * The rest are steps on the way, shown, never entries; empty, where none
   * converged. None where every geometry is one (docs/WORKFLOWS.md,
   * *Compound sets and conformer sets*).
   */
  entryFrames?: number[];
  /** An opened optimisation or scan whose last point never converged - stopped, or cut short: that point no entry, and said so over it (completeness `notConvergedMark`). */
  notConverged?: true;
  /**
   * Why none of its geometries is an entry, where it is not that none
   * converged (lib/calc/output `Unmarked`): the run did not end as it
   * should, they are the points of a scan or a reaction path, the file does
   * not say which converged, or which did could not be read. Said over it
   * (completeness `entriesMark`).
   */
  noEntryWhy?: Unmarked;
};
/**
 * A text the workspace holds - a file opened as text, an output shown -
 * read and edited in the column beside the canvas (docs/WORKSPACE.md,
 * *Texts*): its name, and where it was opened from, where Open said.
 */
/** A place between a PDF's letters: on which page, before which letter (lib/pdf/text). */
export type WordPlace = { page: number; at: number };
/** Words selected in a PDF (docs/PDF.md, *Text*): from where the selection was begun to where it has been drawn to - either way round. */
/** A structure of a PDF's figure (utils/pageStructures): which PDF, which page, which figure there by its box, and its key among the page's structures. */
export type PdfStructurePick = { id: number; page: number; figure: [number, number, number, number]; key: string };
/**
 * A compound's number in a PDF's text under the pointer (docs/PDF.md, *A
 * compound's number*): which PDF, what the number says, and where its word
 * lies in the window - its card shown by it, once the pointer has rested
 * there (`since`).
 */
export type PdfLens = { id: number; sha256: string; label: string; word: { left: number; top: number; right: number; bottom: number }; since: number };
/**
 * A structure carried out of a PDF (docs/PDF.md, *Structures picked from a
 * PDF*): Meno's drawing of it (SVG, its size in the drawing's units), where
 * it lay in the window when it was pressed, where it was pressed, when it
 * set off, where the pointer is and whether over the canvas, and how it
 * ends - put down on the page, as a picture is (`by`), or gone back.
 */
export type StructureFlight = {
  svg: string;
  w: number;
  h: number;
  from: { left: number; top: number; width: number; height: number };
  grab: { x: number; y: number };
  start: number;
  now: { x: number; y: number; over: boolean; end: { to: "page" | "back"; start: number; by?: { x: number; y: number } } | null };
};
export type PdfSelection = { id: number; anchor: WordPlace; focus: WordPlace };

/** A place a search found: in which PDF, on which page, from which letter to before which. */
export type PdfFound = { id: number; page: number; from: number; to: number };
/** A search of PDFs (docs/PDF.md, *Search*): what is asked, in the PDF shown or in all, what it found, and which of them is gone to. */
export type PdfFind = { q: string; all: boolean; found: PdfFound[]; now: number; busy: boolean };

/** A PDF's page on its way into the column, or back to the page: which page, and when it set off. */
export type PdfFlight = { id: number; page: number; to: "column" | "page"; start: number };
/**
 * Words being carried out of a PDF (components/WordsFlight): set as they
 * will be on the page - as wide as their lines were, and lying as they did -
 * and where each word was on the PDF's page, in the window's pixels (left,
 * top, right, bottom; none, on a page not in view); where the box they are
 * set in lay at first - its top left, and how many pixels a unit of the page
 * was there - where they were pressed, and when. `now` is changed in place
 * as the pointer goes, and read each frame: where it is, whether over the
 * canvas, where under it they are held - set once they are, in units of the
 * page from their middle - and how they end, as a picture does (`by`). `landing`: the words on the
 * page they have become, not drawn until these have settled where they are.
 */
export type WordsFlight = {
  text: string;
  width?: number;
  align?: "left" | "right" | "justify";
  boxes: ([number, number, number, number] | null)[];
  from: { left: number; top: number; k: number };
  grab: { x: number; y: number };
  start: number;
  now: { x: number; y: number; over: boolean; held: { x: number; y: number } | null; end: { to: "page" | "back"; start: number; by?: { x: number; y: number } } | null };
  landing?: number | null;
};

/**
 * A text the workspace holds: its name, its words and the file it came
 * from - and, where it lies on the page as a sheet of its own (docs/PDF.md,
 * *A text*), its sheet's top left; and whether it is read in the column,
 * as a tab there (unless `reading` is false), and whether its sheet is
 * made an icon, as a PDF is; and whether it is Markdown (`markdown`), as
 * the file it came from was - read formatted - its name aside: none, plain
 * text. A calculation's output shown from a molecule,
 * or a step's log, has no sheet: that molecule, or its step, is its body
 * (`of`) - what it rises out of into the column, and goes back into.
 */
export type WorkspaceText = Levelled & { id: number; name: string; text: string; path?: string; markdown?: true; /** Its file's lines end "\r\n" (lib/text/editing `endsAsWindows`): exported so. */ crlf?: true; at?: { x: number; y: number }; point?: number; reading?: false; icon?: true; of?: TextOf };
/**
 * A text its workspace's file was to hold whose words could not be read -
 * damaged there, or not there (docs/FILE-IO.md, *The workspace file*): kept
 * as the file named it, by its name and its SHA-256, with where it lay and
 * what it was the text of, and shown in the column as what it is - never
 * as a text, having no words: nothing to edit, copy, find or read. It stays
 * until it is taken away, or a text of the same words comes.
 */
export type LostText = Omit<WorkspaceText, "text" | "path"> & { sha256: string };
/** What a text without a sheet is the text of, its body on the page: a step, whose log it is; or a molecule, shown from whose menu it is that molecule's output. */
/** What a text is the text of: a step - its log; where the step ran several jobs, all of them (`jobs`) and the one shown (`job`, its place among them) - or a molecule. */
export type TextOf = { step: number; jobs?: string[]; job?: number } | { molecule: number };
/**
 * A set on the page (docs/WORKFLOWS.md): its frame, in world units, x0 to
 * x1 and y0 (its foot) to y1 (its top) - what lies inside it its entries.
 * Made by a step: the step and which of its exits, and - once it has run -
 * the kind of set it holds (a Render step's, pictures).
 * Made by the chemist, a set is a compound set - named where it was given
 * a name (`name`: where its structures came from, or the chemist's own),
 * *Input* where not.
 */
/** A set's sides sized out by hand, each by how far inside the frame's own side it lies (`WorkflowSet.sized`). */
export type SetSized = { x0?: number; x1?: number; y0?: number; y1?: number };

export type WorkflowSet = {
  id: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /**
   * The step and exit that made it: every exit has a set of its own, made
   * with the step and empty until it runs - and what it holds, once it has
   * run. Not run yet, it says nothing it does not know (flow `givesOf`).
   */
  made?: { step: number; exit: string; holds?: SetHolds };
  name?: string;
  /** Of PDFs' compounds: the conversation the person handed the questions of its rows to check to (workflow/rowsAsked), and what that one proposes for them; as a step's (`WorkflowStep.handed`, `proposed`). */
  handed?: number;
  proposed?: Record<string, ProposedAnswer>;
  /**
   * Its sides sized out by hand (docs/WORKFLOWS.md, *A set holds its
   * members*): each held where it was put, as how far inside the frame's own
   * side it lies - 0 where the frame lies there, more where a member needs
   * more room than that - so that it goes wherever the frame is moved. A side
   * not here is its members' room's (workflow/fitFrames `heldSides`).
   */
  sized?: SetSized;
  /**
   * What it holds, in order (docs/WORKFLOWS-FOUNDATION.md, *Members are
   * explicit*): each a structure drawn (by its atoms' ids), a molecule in
   * 3D or a picture (by id). Dropping something into the frame adds it at
   * its place, dragging it out takes it out, a frame resized lets go of
   * what then lies outside it and takes in nothing it is sized over
   * (workflow/model `membersSettled`); a step's result set holds what the step made, in its
   * order. None yet: what lies inside it, as a set was before.
   */
  members?: Member[];
  /**
   * A set copied, as it is put down: the records of the structures drawn it
   * held, each by its atoms' ids as pasted - taken up by those structures as
   * its members are found from what lies inside it (workflow/model
   * `membersSettled`), then gone.
   */
  carried?: { structure: number[]; record: DrawnRecord }[];
  /**
   * A result set of structures drawn: the atoms, by id, its step put on the
   * page as it last ran - all it takes away when the step runs again. A
   * structure the chemist joined to one of them by a bond keeps its own
   * atoms. A copy of the set with its step says which of its own they are
   * (workflow/parts `carriedRenumbered`).
   */
  put?: number[];
  /**
   * A step's result set of molecules in 3D: how each was turned as the set
   * was laid out, by the molecule's id - none, one laid out as its
   * coordinates have it, as every one of a set saved before sets kept this.
   * Its frame is fitted to them so turned (workflow/fitFrames
   * `memberBoxes`), however they are turned by hand since. A chemist's set:
   * how each was turned as the set was put round it, or it was brought in
   * (workflow/fitFrames `turnsKept`).
   */
  turned?: Record<number, Turn3D>;
  /**
   * Of those turned otherwise than what came in said when their step ran - by
   * hand -, how that said each is turned, by the molecule's id. While what
   * came in says the same as the step runs again, the turn by hand is kept;
   * once it says another, its source turned since, the molecule follows it
   * (workflow/run `followed`). None, one turned as `turned` has it.
   */
  turnSaid?: Record<number, Turn3D>;
  /** A result set of a series made from one template: the core its structures share, by their atoms' places (`SeriesCore`). */
  core?: SeriesCore;
  /**
   * A result set of more entries than are laid out on the page
   * (docs/WORKFLOWS-FOUNDATION.md, *What a set shows*: more than
   * `LARGE_SET`): what the step gave, held in the set itself, in the step's
   * order - each a molecule in 3D as it would be on the page, but on none.
   * Its frame shows them summed up; the steps after it take them from here.
   */
  collection?: Omit<Molecule3D, "id" | "at">[];
  /**
   * A result set of more structures drawn than are laid out on the page
   * (`LARGE_SET`, as `collection` is for molecules in 3D): what the step
   * drew, held in the set itself, in the step's order - each drawn on its
   * own, its atoms numbered within it, with what its step said of it - but
   * on no page. The steps after it take them from here.
   */
  drawnCollection?: DrawnModel[];
  /**
   * A step's result set whose exit is wired on, opened by the chemist to
   * be seen on the page (docs/WORKFLOWS.md, *Held results*): laid out as
   * one not wired on is, until they close it. Not opened, such a set is
   * held - what it holds kept in the set itself, off the page, its frame
   * drawn nowhere (workflow/onPage `heldSets`).
   */
  opened?: true;
  /**
   * A held set's molecules in 3D: the ids they had on the page, by their
   * place in its collection (workflow/held) - given back as it is laid out
   * again, so that what names them (a text shown from one, a chart's
   * point) finds them again. This session's only: never in a file.
   */
  heldIds?: number[];
  /**
   * A large result set that shows its molecules one at a time
   * (workflow/heldView): which of its collection its view showed when
   * the workspace was saved. Only a file carries it - while the workspace is
   * open the view's is `EditorState.heldShown`, which is not an undo step.
   */
  shown?: number;
  /** A result set opened from a file, or an earlier run's shown again: how many of its molecules or structures did not read, and were left out - said with its count until the step runs again. */
  unread?: number;
  /** A table it holds (lib/table, docs/WORKFLOWS.md *Tables*): read from a file and put on the page, or a step's; no members then. */
  table?: Table;
  /** A number it holds, with its unit and what worked it out: a step's. */
  number?: NumberValue;
  /** A chart it holds (docs/WORKFLOWS.md *Charts*): a Chart step's, one column of a table against another (lib/chart) - or an Energy diagram's (lib/energyDiagram). */
  chart?: ChartValue | DiagramValue;
  /** A result set kept out of the workspace's file (*Don't keep in the file*): its members are not saved. */
  keep?: false;
  /** A set of PDFs' compounds (docs/PDF.md, *A PDF's compounds as a set*): which, and what of them it has held (`CompoundsKept`). */
  compounds?: CompoundsKept;
  /** A result set opened from a file that did not keep it: how many it held, and their collection's hash. */
  notKept?: { count: number; hash: string };
};
/**
 * What a set of PDFs' compounds keeps beside its members: the PDFs it is
 * filled from, by SHA-256 - none for a set of rows chosen from another's
 * table, which is filled from none - and every place a row was put in it
 * from (`put`: utils/compoundSetPage `placeKey`). A row put before that no
 * member of it is was taken out by the chemist, and is not put again.
 */
export type CompoundsKept = { pdfs: string[]; put: string[] };
/**
 * What a structure drawn that a step gave keeps of its own, as an entry
 * (lib/entry `Entry`) keeps it - the drawing itself its structure and its
 * geometry, in 2D: the entries it was made from (`from`, by id, where they
 * have one), its properties by name, and whether it is done or was set
 * aside, and why. All of it optional: a structure the chemist drew has none.
 * `of` is the structure it was given for, as a key of its identity, not
 * of how it is drawn (workflow/entries `drawnHash`): edited since, the
 * structure is another, and its properties and status are taken away,
 * `stale` saying why.
 *
 * `id` is the structure's lasting id, which what is made of it names it by
 * (its conformers in 3D: workflow/entries `SetEntry.madeOf`): given as it
 * is first put in a set - a structure the chemist drew as much as one a step
 * gave - and kept however it moves, is saved and opened; edited into
 * another structure, it is another's (workflow/entries `memberRecord`,
 * `placedRecord`).
 *
 * `sources` are the places a PDF draws the structure (utils/compoundSet,
 * docs/PDF.md *A PDF's compounds as a set*): values, kept through every
 * edit of it, united where two structures are joined into one.
 */
export type DrawnRecord = { id?: string; from?: string[]; properties?: Record<string, Property>; status?: EntryStatus; of?: string; stale?: string; sources?: CompoundSource[] };
/**
 * A place a PDF draws a structure: the region of the page round its drawing
 * (`at`) and round the caption that gave it its number (`caption`), each as
 * a reference's text (lib/chem/reference: `pdf:<SHA-256>/<page>/l,t,r,b`);
 * the number as the PDF prints it (`label`); where the number is one of a
 * family whose generic drawing this is, the region of the text that names
 * this member (`named`); and why Meno is unsure of the tie between the
 * number and the drawing, where it is (`unsure`: the number sets another
 * structure too) - till the chemist has said which it is (workflow/rowsAsked):
 * the tie as it is (`checked`), or the number another structure's, and no
 * longer this one's (`was`).
 */
export type CompoundSource = { at: string; caption?: string; label?: string; named?: string; unsure?: string; checked?: true; was?: string };
/** A structure drawn as a step gave it: the drawing, and its record where it has one. */
export type DrawnModel = Model & { record?: DrawnRecord };
/** One of a set's members: a structure drawn, by its atoms' ids, with its record, where a step gave it one; a molecule in 3D, or a picture, by id. */
export type Member = { structure: number[]; record?: DrawnRecord } | { molecule: number } | { picture: number };
/**
 * The core a series of structures drawn shares (Enumerate's: docs/WORKFLOWS-FOUNDATION.md,
 * *R groups*, "the set carries its core"): its template's atoms but its R atoms,
 * the bonds between them, and where each R group is attached - each by its
 * place in a product's atoms, the same in every product - so that what
 * comes after can line them up exactly. By substituents, the template's
 * atoms but the drawn H's chosen, and each position (P1, P2) by the atom
 * its group is bonded to.
 */
export type SeriesCore = { atoms: number[]; bonds: [number, number][]; attach: Record<string, number[]> };
/**
 * What a step did when it last ran: when, whether it did, what it says, and
 * what came into it (`inputKey`: so that it shows when that has changed) -
 * and, where it ran jobs, whether it was stopped, how long it took (ms), and
 * its jobs, by id, whose logs and files are kept until finished jobs are cleared;
 * and the kind and options it ran with.
 */
/**
 * What a step did when it ran: when, whether it did, what it said, what came
 * in (`inputKey`), whether it was stopped and how long it took, its jobs, and
 * its kind and options then, its jobs' keys and what they gave - and
 * whether the chemist keeps it (`keep`: docs/WORKFLOWS.md, *Earlier runs*),
 * never dropped while kept;
 * and what a workspace's file kept of its jobs (`kept`).
 */
export type StepRan = {
  at: number;
  ok: boolean;
  said: string;
  input: string;
  /** What the structures drawn that came in are, and the map numbers of the molecules in 3D, beside `input`: a structure drawn another way since is no change, another map number is one (workflow/flow `ranOnStill`). None in a page saved before, nor where neither came in. */
  on?: RanOn;
  stopped?: true;
  /** It brought nothing in - stopped, or none of its jobs gave anything -: its step's sets were left as they were, holding still what a run before it gave (workflow/run `standing`). */
  nothing?: true;
  took?: number;
  jobs?: string[];
  /** Its jobs' keys, one for each of `jobs` (lib/jobKeys): what a later run finds a job to take up again by. */
  keys?: string[];
  /** What each of `jobs` gave as it was read, as one digest (lib/jobs `jobDigest`) - none where it was not read: a job taken up again must give the same. */
  gave?: (string | null)[];
  /** How each of `jobs` ended, as its record said as the run ended - where there were several: what its log's chooser says of each, the workspace reopened (TextColumn). */
  states?: JobState[];
  /** Stopped on output Meno cannot account for: the jobs it could not, by id, and the run as it stood - for *Adopt* to take up again. */
  unaccounted?: string[];
  held?: StepRunning;
  /** The jobs whose output the chemist adopted, by id, with when (ms since 1970): taken as the step's result though Meno could not account for it. */
  adopted?: Record<string, number>;
  kind?: StepKind;
  options?: OptionValues;
  /** The plugin that did it, and how it was set, in the words its card said: for a card where that plugin is not (workflow/doerKept). None where Meno did it, nor in a file of before they were kept. */
  doer?: DoerKept;
  /** What a workspace's file kept of each of its jobs, as it was opened (workflow/keptJobs): written afresh each save from the jobs' folders where they are on this computer. */
  kept?: KeptJob[];
  /** A run the chemist keeps (docs/WORKFLOWS.md, *Earlier runs*): never dropped while kept. */
  keep?: true;
  /** Out of its *Failed* exit stand entries the chemist's answers set aside, no failures: all there are, or some of them (workflow/doers `setName`). */
  aside?: "all" | "some";
  /** The questions it left waiting for the person (workflow/asked): rows it neither kept nor set aside. */
  asked?: AskedQuestion[];
  /** Those it met answered, each with the answer it carried out: what may be answered otherwise. None in a file of before they were kept. */
  answered?: AnsweredQuestion[];
  /** Every seed its line counts but does not name - made none, or not read, with why (workflow/programs `seedsSaid`) - and every SMILES it could not read, as given, with why (`notReadNamed`), and each molecule in 3D checked beside drawings with nothing found (workflow/beside3d `clear3dNamed`): shown where the line is pointed at. */
  named?: string;
  /** The structures it ran on, by their places among those that came in, from 1, that an earlier version of Meno read otherwise as it ran, or whose values are of such a reading: its results stand, and it has changed (workflow/flow `stateOf`). */
  anew?: RanAnew[];
};
/** Who did a run, by name; its options in words, where they say anything; and, of a Render step's look and studio, the plugins added that they are of, each `id@version` (workflow/doneBy). */
export type DoerKept = { name: string; how?: string; looks?: string[] };
/** One of a run's structures read otherwise now (`StepRan.anew`): its place among those that came in, and how it is read now and was then (lib/entry `ReadAnew`). */
export type RanAnew = ReadAnew & { structure: number };
/**
 * What a run's structures drawn were (workflow/flow `ranOn`): the key of all else it ran on (`rest`), and each structure, in the order it
 * came in: its drawing's key, and after a colon its compound's (workflow/compoundOf `compoundHash`) - left out where that is not known, or
 * where its atoms carry map numbers (`mapped`, where any does), which no identity says. `maps`: the map numbers of the molecules in 3D
 * that came in, as one key, "0" where none had any - left out where no such molecule came in.
 */
export type RanOn = { rest: string; structures: string[]; mapped?: true; maps?: string };
/** A job's file a workspace's file keeps (docs/FILE-IO.md, *A step's jobs*): its name in the job's folder, SHA-256, size, and what it is to the job. */
export type KeptJobEntry = { name: string; sha256: string; size: number; role: KeptRole };
/** A job's file a workspace's file does not keep - its step keeps no raw outputs, it was not to be had, or the file had no room for it - by its name and size; and whether no job's folder gave it either as it was left out (`gone`) - then by its SHA-256 too, and what it is to the job, so that it is looked for again by every save, and kept again once it is found and there is room. */
export type LeftJobEntry = { name: string; size: number; why: "raw" | "not had" | "no room"; gone?: true; sha256?: string; role?: KeptRole };
/** What a workspace's file keeps of one of a step's jobs, and what it left out: nothing left out unsaid. */
export type KeptJob = { job: string; files: KeptJobEntry[]; left?: LeftJobEntry[] };
/**
 * An earlier run a step keeps (docs/WORKFLOWS.md, *Results*): what it did
 * then - its kind and options as they were - and what it gave, as its
 * result set held it, so that it can be shown again.
 */
export type StepRunKept = StepRan & { kind: StepKind; options?: OptionValues; results?: RunKeptResults };
/**
 * What a run gave, as its exits' sets hold it and an earlier run kept
 * keeps it (workflow/runGave, the one place that reads and writes it). What
 * its first exit held and what it set aside, where its first exit holds
 * entries: the molecules of both, and what kind of set the first make -
 * with how many of each did not read from a file, and were left out
 * (`unread`, `restUnread`). Where they are structures drawn, `drawn` holds
 * them instead, each as drawn - its atoms, its bonds and where they lie -
 * and the two lists of molecules are empty. All else an exit held is in
 * `more`, by exit: a chart, a table, a number, pictures, and what a later
 * exit gave that is not what the step set aside.
 */
export type RunKeptResults = {
  molecules: Omit<Molecule3D, "id" | "at">[];
  rest: Omit<Molecule3D, "id" | "at">[];
  /** What kind of set its first exit's entries make; none, where it holds no entries (a chart, a number, a table, pictures: `more`). */
  holds?: SetKind;
  unread?: number;
  restUnread?: number;
  drawn?: { made: DrawnModel[]; rest: DrawnModel[]; core?: SeriesCore };
  more?: Record<string, ExitKept>;
};
/** A picture a run gave, as a run kept keeps it: as the page's, without its place on it - its bytes by their SHA-256, held as the page's are. */
export type PictureKept = Omit<PictureItem, "id" | "x" | "y">;
/** What one exit of a step held, as a run kept keeps it: what kind of thing, and the thing - none, where it held none of it. */
export type ExitKept =
  | { holds: Exclude<SetKind, "structures">; molecules: Omit<Molecule3D, "id" | "at">[]; unread?: number }
  | { holds: "structures"; drawn: DrawnModel[]; core?: SeriesCore; unread?: number }
  | { holds: "table"; table?: Table }
  | { holds: "number"; number?: NumberValue }
  | { holds: "chart"; chart?: ChartValue | DiagramValue }
  | { holds: "pictures"; pictures: PictureKept[]; unread?: number };
/**
 * A job a step's run started (lib/jobs): its id; the entries it is for, by
 * their place among those that came in; and the files of its folder its
 * plugin reads back once it is done.
 */
/** A job of a step's run: its id, the entries it is for, the files it reads back - and, a Render's, the size its picture takes on the page. */
export type StepJob = {
  id: string;
  entries: number[];
  reads: string[];
  size?: [number, number];
  /** Its key (lib/jobKeys): what it runs and the versions of what runs it. */
  key?: string;
  /** A job whose key this workspace had run to the end before: not run again, what it gave taken up again. */
  reused?: true;
  /** A job taken up again: what it gave when it was first read, as one digest - what it gives now must be the same. */
  gave?: string;
  /** Its options, where they are not its run's: a step whose options its entries take from a property, one job's group's (lib/boundOptions `boundGroups`). */
  options?: OptionValues;
};
/**
 * A step's run while its jobs wait or run (docs/WORKFLOWS.md, *Running*):
 * when it started, what came into it (`inputKey`), its options as they
 * were, and its jobs - kept in the workspace, so that one opened again picks
 * them up.
 */
export type StepRunning = {
  at: number;
  input: string;
  options: OptionValues;
  jobs: StepJob[];
  kind?: StepKind;
  /** The jobs whose output the chemist adopted, by id, with when: not checked again as it is taken up. */
  adopted?: Record<string, number>;
  /** Where some of its jobs ask for more than Settings lets jobs use, though no more than the computer has: said, in plain words: nothing else that declares memory runs beside one. */
  over?: string;
  /** What its plugin says of how it prepared its jobs, in plain words (programs `readNote`): said on its line when it ends. */
  note?: string;
  /** How a step of two inputs paired them, where it is said on its line: "paired in order, by place", two conformer sets paired by their places (programs `programEntries`). */
  paired?: string;
  /** What hydrogens were added to entries that came without theirs and could take them in one way only, as its line says it: "Hydrogens added: C7H8" (hydrogensAsked `hydrogensGiven`); none, where none were - and so taken again as it ran. */
  added?: string;
  /** The entries its plugin refused as it prepared the others' jobs: each by its place among those that came in, and why - out of its Failed exit when it ends. */
  refused?: { entry: number; kind: FailureKind; why: string; aside?: true }[];
  /** Of a step that asks: the questions it left waiting, how many of what came in wait, those answered with what was chosen, the keys of all it met, and the answers it ran on - kept with the run when it ends, whatever is answered meanwhile. */
  asks?: { asked: AskedQuestion[]; waits: number; answered?: AnsweredQuestion[]; met: string[]; answers?: WorkflowStep["answers"] };
  /** The lone atoms it passed through as they came, its plugin's program taking none (workflow/programs `passesAsLone`): each by its place among those that came in - out of its Done exit when it ends, never sent. */
  passed?: number[];
};
/**
 * A question a step's run left waiting (workflow/asked): its key, all an
 * answer to it hangs on; the kind of question; the row it is about, by its
 * lasting id; what is open in it, in plain words, with its atoms and bonds by
 * their places in the structure; each answer that is drawn, by its SMILES -
 * of a match, by the entry it is (workflow/entryRows `entryRow`), of a map, by
 * its digest, the maps themselves in `pair` -; and how many structures
 * *Every* makes of it.
 */
export type AskedQuestion = { key: string; kind: "stereo" | "half" | "isomer" | "match" | "map" | "hydrogens" | "electrons" | "carrier" | "reading" | "number"; row: string; said: string; atoms: number[]; bonds: [number, number][]; choices: string[]; every: number; pair?: AskedPair };
/** One a run met answered, with the choice it went on by. */
export type AnsweredQuestion = AskedQuestion & { chosen: string };
/** What a question about a map is of: the entries mapped as one side and those they go onto, each by its `entryRow`, and of each map the side's atom each of the other's is, from 0, in the order of the question's choices. */
export type AskedPair = { side: string[]; onto: string[]; orders: number[][] };
/** An answer to one: the choice - a SMILES the question draws, "every" or "aside" - and when. `by`: a conversation's, kept by the person; none, the person's own. `missed`: no question of the last run was the one it answers. */
export type AskedAnswer = { choice: string; at: number; by?: "conversation"; missed?: true };
/** What a conversation (`by`, its id) says of one, waiting for the person to keep or discard: the choice it proposes, or none - it leaves the question open - and why, in a line. No answer: nothing runs on it. */
export type ProposedAnswer = { choice?: string; why?: string; by: number; at: number };
/** A step on the page: its kind, where its card's top left stands, who does it - Meno, or a plugin, by id - its options, what it last did - and its run, while its jobs wait or run. */
export type WorkflowStep = {
  id: number;
  kind: StepKind;
  x: number;
  y: number;
  by?: string;
  options?: OptionValues;
  /** Its options each entry takes from a property it carries, by option id: the property's name (lib/boundOptions; docs/WORKFLOWS.md, *Options from a property*). */
  bound?: Bound;
  ran?: StepRan;
  /** Its earlier runs, newest first. */
  runs?: StepRunKept[];
  running?: StepRunning;
  /** What the person answered of what it asked (workflow/asked), by the question's key. */
  answers?: Record<string, AskedAnswer>;
  /** The conversation the person handed its questions to, by its id: that one alone reads them and proposes answers. A permission, no step of the history. */
  handed?: number;
  /** What that conversation proposes for them, by the question's key, till the person keeps or discards it. */
  proposed?: Record<string, ProposedAnswer>;
  /** *Don't keep raw outputs*: its jobs' files kept in the workspace's file are only what they were given, what was read back of them, and their logs. */
  keepRaw?: false;
  /** A Repeat's frame (workflow/repeat): how wide and how high from its card's top left, in the page's units. */
  frame?: { w: number; h: number };
  /** A Repeat's steps: those whose cards' middles lie inside its frame, in reading order (workflow/model `repeatsSettled`). */
  holds?: number[];
  /** A step copied, as it is put down: the atoms, by id, of the structures its options name atoms of, and what those say (utils/drawnLink `signatureOf`) - to know them by, then gone (workflow/atomsNamed). */
  names?: { atoms: number[]; as: string };
};
/**
 * Where a wire starts: a set - a step's exits are sets of their own, and each exit's port on its card is its set's (look `stepGives`).
 * A set of a PDF's compounds gives from two ports: its own, the rows that need no check, and *To check* (`exit: "check"`), the rows that
 * do (workflow/flow `wiredMembers`); a wire from any other set has no `exit`.
 */
export type WireEnd = { set: number; exit?: "check" };
/** Where a wire ends: a step, and which of its inputs. */
export type WireTo = { step: number; port: string };
/** A wire, from the set that gives to the input that takes it. */
export type Wire = { id: number; from: WireEnd; to: WireTo };
/** What of a workflow is the view's, not the document's. */
/** What a frames chip's Copy items put on the clipboard: all it says of the frame shown, and each frame's energy as a table, where it has energies (utils/chipSaid). */
export type ChipCopy = { all: string; energies: string | null };

/** A line a card says that its menu copies - a step's failure, its program's last line - by the item's name (Workflow2D). */
export type CopyLine = { name: string; text: string };

export type WorkflowView = "hoveredSet" | "hoveredExit" | "chosenSet" | "hoveredStep" | "hoveredWire" | "openStep" | "choosingAtoms" | "wireDrag" | "wireRefused" | "workflowMenu" | "chipOver" | "askDelete";
/**
 * A job of a step's, as last looked at (lib/jobs): where it is, when it
 * was asked for, started and ended; its place among those waiting, where it
 * waits; and the last line of its log, where it runs.
 */
export type JobSeen = { state: JobState; created: number; started?: number; ended?: number; place?: number; line?: string; progress?: { done: number; total: number }; lastWritten?: number };
/** A turn, as a quaternion's x, y, z and w. */
export type Turn3D = [number, number, number, number];
/** A molecule in 3D rising out of its drawing (EditorState `rising3d`). */
export type Rising3D = { from: { x: number; y: number }; start: number; flat?: number[] };
/**
 * Structures with the arrows and "+" signs drawn among them: what a copy
 * takes, a picture shows and a paste brings.
 */
/**
 * A molecule in 3D as a copy carries it: as the document has it, and how it
 * was turned and which frame it showed, so that a paste shows it the same.
 */
/** One of its calculation's lists, open, as a file carries it: the list, the row chosen, and the value its surface is drawn at. */
export type CarriedList = { id: string; row: number | null; iso?: number };
export type Carried3D = Omit<Molecule3D, "id"> & { turn?: Turn3D; frame?: number; list?: CarriedList; shown?: true };
/** What is drawn, as a copy carries it: the drawing, its arrows, pluses and words, molecules in 3D - and a workflow's parts (sets, steps and the wires among them). */
export type Drawn = Model & {
  /** The bond's printed length in the style of the workspace it was copied from (`bondLengthPt`): pasted where that differs, what it carries is converted (docs/WORKSPACE.md, *Drawing style*). */
  bondPt?: number;
  /** How large the style it was copied in set its labels, in pt (restyle `labelPtOf`): words given no size are kept that large where pasted. */
  labelPt?: number;
  /** Of a file's drawing, the captions whose place is where their words start - the left end of the first line's baseline - not their middle, by id: their middles are worked out as it is put down, in the workspace's style (utils/copyPaste `drawnInStyle`). Never kept or copied. */
  starts?: readonly number[];
  relations?: readonly Relation[];
  ringFills?: RingFills;
  /** The aromatic rings drawn with a circle, by ring key (`RingCircles`). */
  aromaticRings?: RingCircles;
  arrows?: Arrow[];
  pluses?: Plus[];
  captions?: Caption[];
  molecules3d?: Carried3D[];
  flow?: FlowParts;
  pictures?: PictureItem[];
  /** PDFs carried: each as it lies - its file by its SHA-256, held in Meno's cache - not where it is read. */
  pdfs?: PdfItem[];
  /** Texts' sheets carried: each text whole, where its sheet lies. */
  sheets?: WorkspaceText[];
  /** Slides carried, in their order (docs/PRESENTING.md), their steps' things by their places among those carried. */
  slides?: SlideCarried[];
  /**
   * Where their steps show things that are not carried: what this one taking of them is known by, the page they are of
   * (`EditorState.pageKey`), and of each such slide how many of its steps do. The slides cut by it, and pasted there again, have their
   * steps on those too; pasted where they are not, the steps left without are said (store/slices/modelSlice `pasteModel`).
   */
  apart?: { taken: string; page: string; slides: { slide: number; steps: number }[] };
  /**
   * Of words carried without a compound that a number in them is tied to: the page they are of (`EditorState.pageKey`), and each such
   * number (utils/mentions `NumberLeft`). Pasted on that page it is tied to the compound still; anywhere else it is letters.
   */
  numbersLeft?: { page: string; of: NumberLeft[] };
  /** Shapes carried, from the back (docs/PRESENTING.md, *Shapes*). */
  shapes?: Shape[];
  /** Writing by hand carried, each piece whole (docs/PRESENTING.md, *Handwriting*). */
  inks?: Ink[];
  /** Catalytic cycles carried (lib/chem/cycle). */
  cycles?: Cycle[];
  /** What the copy held that could not be read, and was left out (utils/readNotes): said as it is pasted. */
  leftOut?: LeftOut;
  /** Of what is exported, the structures each set selected holds off the page, by the set's id (`WorkflowSet.drawnCollection`): written with it, after those it shows - holding is for the page only. */
  held?: Record<number, DrawnModel[]>;
  /**
   * Of what is exported or copied from the page, each arrow's map's Before numbers as a file of its one step writes them, by the arrow's id
   * (chem/schemeNumbers `file`): its scheme's, worked out on the whole page. Never kept or pasted; where none is given, the map's own alone.
   */
  mapNumbers?: Record<number, number[]>;
  /** Atom maps between structures carried, each with every structure of it (chem/structureMaps). */
  structureMaps?: StructureMap[];
  /** Of what is copied from the page, what atom maps that do not go whole with it put on it (utils/mapsCopied): shown in a picture of it, never kept or pasted. */
  mapsLeft?: MapsLeft;
  /** Of what is exported, the names of the PDFs on the page, by SHA-256: written with the compounds that came from them (utils/compoundItems). Never kept or pasted. */
  pdfNames?: Record<string, string>;
  /** Of what is exported or copied from the page, what went with it, or lies on the slide it is, that no picture of it has a drawing of, by name ("a text", "2 tables": presenting/notDrawn): said once it is written. Never kept or pasted. */
  undrawn?: string[];
  /** Of what is exported from the page, the journal's column it is all that lies in: its pictures are the column's page, at its own width (presenting/columnPicture). Never kept or pasted. */
  column?: ColumnFrame;
};

/** What a copy took of the page: the part, the molecules in 3D that went with it, and the page as it was then (utils/partTaken `partTaken`). */
export type CopyTaken = { part: Drawn; ids3d: readonly number[]; page: Pick<EditorState, "fullModel" | "molecules3d"> };

export type EditorState = {
  /** The drawing as it is shown: of each stack of drawings, the record it shows, and the rest (utils/stacks `shownModel`). What the canvas draws and works on. */
  model: Model;
  /** The document's whole drawing, every record of each stack of drawings in it: what is saved and exported. */
  fullModel: Model;
  sel: Sel;
  /** The last atom chosen into the selection: where a Shift+click's path starts. */
  selAnchor: number | null;
  /**
   * A box or a lasso being drawn to select what it holds, in world units:
   * the box's two corners, or the lasso's path.
   */
  boxSelect: { active: boolean; kind: "box" | "lasso"; points: { x: number; y: number }[] };
  hovered: { atomId: number | null; bondId: number | null };
  /** The molecule in 3D under the pointer: on its atoms, its bonds or within its rings. */
  hovered3d: { id: number } | null;
  /** The atom of a molecule in 3D under the pointer, by index: lit in its drawing too. */
  hoveredAtom3d: { id: number; atom: number } | null;
  /** The drawing's atom read from a figure whose place there is under the pointer, by id: lit in the drawing too. */
  figureLit: number | null;
  /** The molecules in 3D on the page. */
  molecules3d: Molecule3D[];
  /** The texts the workspace holds, in their column's order. */
  texts: WorkspaceText[];
  /** The texts its file was to hold that could not be read, after them in the column (`LostText`). */
  textsLost: LostText[];
  /** The text its column shows, or showed as it was closed, by id; null, none. */
  textShown: number | null;
  /** Whether the column of texts is open beside the canvas. */
  textsOpen: boolean;
  /**
   * How much of the canvas, from its right edge, the column covers now, in
   * CSS pixels - the column lies over the canvas (docs/PDF.md, *One
   * canvas*), so what is in view is the rest of it.
   */
  cover: number;
  setCover: (px: number) => void;
  /**
   * The marks the canvas shows on the drawing this moment (chem/useChemMarks),
   * for a picture made of it to show R, S, E and Z as the canvas does
   * (chem/marks `stereoPictureItems`): neither saved nor undone.
   */
  shownMarks: ChemMarks | null;
  setShownMarks: (marks: ChemMarks | null) => void;
  /** How wide the column is when it is open, in CSS pixels, as its edge was dragged: what it shows is laid out at that width as it slides. */
  columnWidth: number;
  setColumnWidth: (px: number) => void;
  /**
   * Whether the PDF or text in the column fills the workspace - the canvas
   * covered, the tabs and the column's header kept (docs/WORKSPACE.md,
   * *Texts*): the tab's own while it is open, never saved. Hiding the
   * column takes it back beside the canvas.
   */
  columnFilled: boolean;
  setColumnFilled: (on: boolean) => void;
  /** How wide the column was dragged showing a PDF, in CSS pixels; none, three quarters of the canvas (utils/texts `columnWidthFor`). */
  pdfColumnWidth: number | null;
  setPdfColumnWidth: (px: number) => void;
  /** The PDF the column shows, among those read there; none, it shows the text it shows (docs/PDF.md, *In the column*). */
  pdfShown: number | null;
  /**
   * The sets read as tables in the column, by id, in the order they were
   * opened (docs/WORKFLOWS-FOUNDATION.md, *What a set shows*); and the one it
   * shows - over a text or a PDF - or none. The view's, never saved.
   */
  setsRead: number[];
  setTableShown: number | null;
  /** A set opened as a table in the column, and shown there. */
  readSetTable: (id: number) => void;
  showSetTable: (id: number) => void;
  /** A set's table closed in the column. */
  stopReadingSetTable: (id: number) => void;
  /** The PDF a page of in the column is under the pointer: it is lit on the page, as one hovered there is. */
  litPdf: number | null;
  setLitPdf: (id: number | null) => void;
  /** A PDF read in the column: its page on top rising into it from the page, the column opened on it. */
  readPdf: (id: number) => void;
  /** A PDF read in the column shown there. */
  showPdf: (id: number) => void;
  /** A PDF no longer read in the column: its page going back down to it on the page. */
  stopReadingPdf: (id: number) => void;
  /** Where a PDF is read in the column now - kept with it, not a step to undo. */
  setPdfReading: (id: number, reading: PdfReading) => void;
  /**
   * The page the column has come to, on top on the page too (docs/PDF.md,
   * *The two are one thing*) - not a step to undo: every state it was the
   * page `from` in, undone to or redone, has it instead, so that undoing
   * goes back past the pages turned on the page, not the column's.
   */
  readToPage: (id: number, from: number, to: number) => void;
  /** Words selected in a PDF, on its stack or in the column - one selection at a time, the drawing's let go as it is made. */
  pdfSel: PdfSelection | null;
  setPdfSel: (sel: PdfSelection | null) => void;
  /** The canvas asked to open a PDF's menu where the column was right-clicked, in the window's pixels. */
  /**
   * A menu asked for from outside the canvas: a PDF's, by the column it is read in - on a link there, the link, its menu the one way
   * to follow it; a structure's, by the mark beside it (an atom of it); a molecule in 3D's, by its mark - it selected, as a right-click
   * on it selects it; or a conversation's, by its frame - never selected.
   */
  menuAsk: { id: number; clientX: number; clientY: number; kind?: "atom" | "arrow" | "caption" | "shape" | "push" | "ink" | "molecule3d" | "conversation"; link?: PdfLink } | null;
  askPdfMenu: (ask: { id: number; clientX: number; clientY: number; kind?: "atom" | "arrow" | "caption" | "shape" | "push" | "ink" | "molecule3d" | "conversation"; link?: PdfLink } | null) => void;
  /**
   * What the canvas is asked to export from outside it - rows chosen in the table of a PDF's compounds - in its own card, a kind of
   * file suggested (`as`): opened there, beside the button that asks (`by`, on the screen), and the ask gone.
   */
  exportAsk: { part: Drawn; as?: string; by?: { right: number; bottom: number } } | null;
  askExport: (ask: EditorState["exportAsk"]) => void;
  /** The structures of these atoms said to have been checked against the figure they were read from, or not: one step to undo. */
  setFigureChecked: (atoms: readonly number[], checked: boolean) => void;
  /** The labels among these atoms that an earlier Meno's file left in doubt (utils/labelMarks) said to have been checked: one step to undo. */
  setLabelsChecked: (atoms: readonly number[]) => void;
  /** What of a structure, of words, an arrow or a shape was read nearly said to have been checked (utils/nearlyRead): its mark goes. */
  setNearlyChecked: (at: NearlyAt) => void;
  /** Words being carried out of a PDF, as Meno's own, peeling off it. */
  pdfWords: WordsFlight | null;
  setPdfWords: (words: WordsFlight | null) => void;
  /** A place in a PDF shown, marked for a moment: words gone back to where they came from. */
  pdfFlash: { id: number; from: WordPlace; to: WordPlace; start: number; box?: [number, number, number, number] } | null;
  setPdfFlash: (flash: { id: number; from: WordPlace; to: WordPlace; start: number; box?: [number, number, number, number] } | null) => void;
  /** A box drawn on a PDF's page, to be taken out as a picture - one selection in a PDF at a time, with its words'. */
  pdfBox: PdfBox | null;
  setPdfBox: (box: PdfBox | null) => void;
  /** The structure of a PDF's figure under the pointer, lit whole (docs/PDF.md, *Structures picked from a PDF*). */
  pdfStructureLit: PdfStructurePick | null;
  setPdfStructureLit: (pick: PdfStructurePick | null) => void;
  /** A compound's number in a PDF's text under the pointer, its structure's card by it (components/CompoundCard). */
  pdfLens: PdfLens | null;
  setPdfLens: (lens: PdfLens | null) => void;
  /** Structures picked in a PDF, Shift adding more - one selection in a PDF at a time, with its words' and its box's. */
  pdfStructures: { id: number; picks: PdfStructurePick[] } | null;
  setPdfStructures: (picked: { id: number; picks: PdfStructurePick[] } | null) => void;
  /**
   * What edits did to the configurations the drawing states (configuration/watch), each note's words tied to its structure as the edit
   * left it: said by the structure's mark while it is so (utils/configurationNotes), the latest last.
   */
  configurationNotes: ConfigurationNote[];
  /** A structure being carried out of a PDF as Meno's own drawing of it. */
  pdfStructureFlight: StructureFlight | null;
  setPdfStructureFlight: (flight: StructureFlight | null) => void;
  /** A box being carried out of a PDF as a picture. */
  pdfPicture: PictureFlight | null;
  setPdfPicture: (flight: PictureFlight | null) => void;
  /** A search of PDFs, its field open at the column's top; none, closed. */
  pdfFind: PdfFind | null;
  setPdfFind: (find: PdfFind | null) => void;
  /** Words looked for in the text shown in the column: what is asked, and which place is gone to (components/textFinding). */
  textFind: { id: number; q: string; now: number } | null;
  setTextFind: (find: EditorState["textFind"]) => void;
  /** A page going between the page and the column, as a PDF is read there or no longer. */
  pdfFlight: PdfFlight | null;
  endPdfFlight: () => void;
  /**
   * Texts added to the workspace, as one undo step, the last shown: each
   * one the workspace holds already - the same name and text - shown instead.
   */
  /** Texts added - each a sheet on the page too, in a row from `onPage`, where it is given - and the last shown in the column. */
  addTexts: (texts: Omit<WorkspaceText, "id">[], onPage?: { x: number; y: number }) => void;
  /** A new text, empty - its sheet at `onPage` - shown in the column, and given the keys there as it shows (`textToWrite`). */
  newText: (onPage?: { x: number; y: number }) => void;
  /** The text just made to be written in: the column gives it the keys as it shows it, and lets go of this. */
  textToWrite: number | null;
  wroteText: () => void;
  /** A text as typed: a run of typing in it is one undo step. */
  editText: (id: number, text: string) => void;
  /** A text taken out of the workspace, as one undo step. */
  removeText: (id: number) => void;
  /** A text that could not be read taken out of the workspace, as one undo step. */
  removeLostText: (id: number) => void;
  /** Texts deleted, their sheets with them, as one step. */
  removeTexts: (ids: Iterable<number>) => void;
  /** A text read in the column - its tab there again, where it had none - and shown. */
  readText: (id: number) => void;
  /** A text's sheet made an icon, or shown full size again, as one step. */
  setTextIcon: (id: number, icon: boolean) => void;
  /** What a text is the text of, its body on the page - not a step to undo, as reading it is not. */
  setTextOf: (id: number, of: TextOf) => void;
  /** A text's tab in the column closed: one with a sheet on the page is read there no longer; one without goes. */
  stopReadingText: (id: number) => void;
  /**
   * A text's sheet going into the column as it is read - rising from where
   * it lies on the page, growing to the column's width - or the column's
   * text going back down to its sheet as the column shuts (components/
   * TextFlight).
   */
  textFlight: { id: number; to: "column" | "page"; start: number } | null;
  /** A text shown in the column rising into it from its body - an output, from its molecule. */
  riseText: (id: number) => void;
  endTextFlight: () => void;
  /** The text whose sheet the pointer is on. */
  hoveredText: number | null;
  setHoveredText: (id: number | null) => void;
  /** The texts whose sheets are selected, with the rest of the selection. */
  selTexts: Set<number>;
  selectTexts: (ids: Iterable<number>, add?: boolean) => void;
  toggleTextSel: (id: number) => void;
  /** A text shown in its column, which opens. */
  showText: (id: number) => void;
  /** The column of texts closed: the texts kept. */
  closeTexts: () => void;
  /** How each molecule in 3D is turned, by id; unturned if absent. */
  turns3d: Record<number, Turn3D>;
  /** Which frame each molecule in 3D shows, by id; the first if absent. */
  frames3d: Record<number, number>;
  /**
   * What each molecule's frames chip marks with a dot, by id: since the
   * chemist picked a conformer, a later round found one lower than the
   * lowest there was at the pick (`"lower"`); or the conformer shown left
   * the energy window, and the lowest is shown (`"window"`) - until a
   * conformer is picked (`setFrame3d`) or the dot pressed (`followLowest3d`;
   * docs/WORKSPACE.md, *As its search goes on*). The view's; never saved.
   */
  lowerFound3d: Readonly<Record<number, "lower" | "window">>;
  /**
   * The molecules whose search shows the lowest conformer found so far, by
   * id: from the making, until a conformer is picked (`setFrame3d`), and
   * again once the chip's dot is pressed (`followLowest3d`). A round that
   * finds a lower one shows it - once the molecule is out of the chemist's
   * hand (`inHand3d`). The view's; never saved: a molecule read from a file
   * never changes by itself.
   */
  following3d: Readonly<Record<number, true>>;
  /** The molecules being turned or moved by the chemist's drag now: a step to a lower conformer waits for the release. */
  inHand3d: readonly number[];
  /** The molecules being turned or moved now (`inHand3d`): those let go, and owed a step to the lowest, step to it. */
  setInHand3d: (ids: readonly number[]) => void;
  /** The lowest conformer shown, and the molecule follows the lowest again (the chip's dot pressed). */
  followLowest3d: (id: number) => void;
  /** Which molecule each stack of molecules in 3D shows, by the stack's id: by the molecule's id; its first if absent (utils/stacks). */
  stacksShown: Record<number, number>;
  /** The stacks the selection in 3D takes whole, by a box round them or Select all (utils/stacks `WholeStacks`); null, none. */
  stacksWhole: WholeStacks | null;
  /** A stack shows another of its molecules - turned as the one it showed was. */
  showInStack: (stack: number, id: number) => void;
  /** Which molecule each large result set that shows them one at a time shows, by the set's id: its place in its collection; the first if absent (workflow/heldView). */
  heldShown: Record<number, number>;
  /** A large result set's view shows another of its molecules - turned as the one it showed was; not an undo step. */
  showHeld: (setId: number, index: number) => void;
  /** A stack's molecules laid out as a grid where it stands, each shown: one undo step. */
  spreadStack: (stack: number) => void;
  /** A stack's molecules, laid out as a grid, stacked again in its middle, `shown` the one it shows: one undo step. */
  gatherStack: (stack: number, shown: number) => void;
  /** Which record each stack of drawings shows, by the stack's id: by the record's place in its file; its first if absent (utils/stacks). */
  recordsShown: Record<number, number>;
  /**
   * Molecules in 3D shown in their other look for a talk - two clicks on
   * one while it is given (docs/PRESENTING.md) - by id: the view's alone,
   * gone as the talk ends; the document's looks as they were, nothing to
   * undo, nothing unsaved.
   */
  talkLooks: Readonly<Record<number, Look3D>>;
  /**
   * 3D structures whose search goes on (docs/WORKSPACE.md, *As its search
   * goes on*), by id: what each has brought so far, shown over what the
   * document holds of it - the view's alone until the search ends, when it
   * is written into the document once (`settleGrown3d`). Gone where its
   * molecule is: an undo that took it away, a 3D structure made again.
   */
  growing3d: Readonly<Record<number, Growing3D>>;
  /** A 3D structure's search going on from now (`growing3d`): what it has brought so far shown, its making's `key`, its atoms as the document holds them now its `base`. */
  startGrowing3d: (id: number, grown: Grown3D, key: string) => void;
  /** What a 3D structure's search going on has brought since shown (`growing3d`): the conformer shown kept shown, where it is still among them. None, to let it go. Nothing where its search has ended - its molecule gone or edited: never begun again. */
  grow3d: (id: number, grown: Grown3D | null) => void;
  /** What a 3D structure's search brought written into the document and let go: one step with its making, where nothing came between (its `key`). */
  settleGrown3d: (id: number) => void;
  /** A molecule in 3D shown in its other look for the talk being given. */
  switchTalkLook3d: (id: number) => void;
  /** The looks a talk switched let go: each molecule as the document has it. */
  endTalkLooks: () => void;
  /** A stack of drawings shows another of its records - selected in its place, where the one it showed was. */
  showRecord: (stack: number, record: number) => void;
  /**
   * Stacks of drawings going over from one record to the next, by the
   * stack's id: the atoms of the record let go of and of the next, by id,
   * and since when (STACK_SWAP_MS). The next is drawn as it comes
   * (components/StackSwap2D), not by the drawing, until it is there.
   */
  recordSwaps: Record<number, RecordSwap>;
  /** A stack of drawings laid out as a grid where it stands, every record shown: one undo step. */
  spreadRecords: (stack: number) => void;
  /** A stack of drawings, laid out as a grid, stacked again in its middle, `shown` the record it shows: one undo step. */
  gatherRecords: (stack: number, shown: number) => void;
  /** The molecules in 3D selected, whole, by id: besides `sel`, which is the drawing's. */
  sel3d: Set<number>;
  /** The sets and steps selected, with the rest - by a box, a lasso, Ctrl or ⌘ and a click, or Select all. */
  selFlow: SelFlow;
  /** A set, a step or a wire added to the selection, or taken out of it. */
  toggleFlowSel: (part: { set: number } | { step: number } | { wire: number }) => void;
  /** These wires selected: alone, or (`add`) besides those already - only those on the page. */
  selectWires: (ids: Iterable<number>, add?: boolean) => void;
  /** The sets and steps selected: these, or (`add`) these besides those already. */
  selectFlow: (flow: { sets: Iterable<number>; steps: Iterable<number> }, add?: boolean) => void;
  /**
   * Molecules in 3D rising out of their drawing, by id: where each started,
   * over the drawing, and when (`performance.now()`); and where each of its
   * atoms started - on its drawing's atom - about its centre, as it is
   * turned. Gone once risen.
   */
  rising3d: Record<number, Rising3D>;
  /** Molecules in 3D shown with all their frames at once - their conformers overlaid - by id. */
  overlay3d: Record<number, true>;
  setOverlay3d: (id: number, on: boolean) => void;
  /** Those whose other conformers, shown with the one they stand in, are each as strong as its share (utils/together3d) - by id; kept as `overlay3d` is, and on while they are not shown. */
  overlayByShare3d: Record<number, true>;
  setOverlayByShare3d: (id: number, on: boolean) => void;
  /**
   * Molecules in 3D with one of their calculation's lists open under them
   * (lib/calc/results), by id: the list, by its result's id; the row chosen
   * in it - the molecule moving in it, showing its frame or its surface -
   * and the row pointed at, its atoms marked; or null, none; and the value
   * a surface is drawn at, where it has been set (unset: the grid's own).
   */
  lists3d: Record<number, { list: string; row: number | null; pointed: number | null; iso?: number }>;
  /** Opens one of a molecule's lists under it, in place of one open, none of its rows chosen. */
  openList3d: (id: number, list: string) => void;
  /** The row chosen in a molecule's open list; null, none - its motion comes to rest. */
  chooseRow3d: (id: number, row: number | null) => void;
  /** The row pointed at in a molecule's open list; null, none. */
  pointRow3d: (id: number, row: number | null) => void;
  /** The value the surface of a molecule's open list is drawn at. */
  setIso3d: (id: number, iso: number) => void;
  closeList3d: (id: number) => void;
  /**
   * The atoms and bonds selected in one molecule in 3D, by index, each in
   * the order clicked: what a measurement is of (utils/molecule3d
   * `chosenPath`). They are the page's one selection: with them selected,
   * nothing else is (./oneSelection).
   */
  chosen3d: { id: number; atoms: number[]; bonds: number[] } | null;
  /** The atom or the bond of a molecule in 3D the last press on it was on, by index (none: off them): what its right-click's menu is about. */
  pressed3d: { id: number; atom: number | null; bond: number | null } | null;
  /** The measurement under the pointer: its molecule and its own id. */
  hoveredMeasure3d: { id: number; measure: number } | null;
  /** The measurement whose value is being typed in its chip: a molecule's, by id, and its own id. */
  measureEdit3d: { id: number; measure: number } | null;
  editMeasure3d: (x: { id: number; measure: number } | null) => void;
  /**
   * A measurement set to a value (utils/edit3d), the side of its last atom
   * moved, in the frame shown - in a copy beside it, where the molecule is
   * a result; edits sharing `gesture` are one undo step. The molecule
   * edited, by id - the copy's, where one was made - or null where the
   * value cannot be set so.
   */
  setMeasure3d: (id: number, measure: number, value: number, gesture?: string) => number | null;
  /**
   * The copy a value set on a result made last (`setMeasure3d`): the
   * molecule it was made from and the copy, by id, and when - for the view
   * to bring it into sight and light it a moment (Molecules3D); `undone`,
   * when an undo took it away again - it goes back into the one it came
   * from - until a redo puts it back.
   */
  copied3d: { from: number; copy: number; at: number; undone?: number } | null;
  /** What is selected of a molecule in 3D measured - in the order clicked - and its value opened to be typed. */
  setChosen3d: () => void;
  /** The atom or the bond of a molecule in 3D a press is on (`pressed3d`). */
  setPressed3d: (p: { id: number; atom: number | null; bond: number | null } | null) => void;
  setHoveredMeasure3d: (h: { id: number; measure: number } | null) => void;
  setHovered3d: (h: { id: number } | null) => void;
  /** The atom of molecule `id` under the pointer; null, none of its atoms. */
  setHoveredAtom3d: (id: number, atom: number | null) => void;
  setFigureLit: (atom: number | null) => void;
  /** A structure read from a figure put on the page - selected - as one step. */
  putRead: (model: Model, scheme?: ImportedScheme) => void;
  /** The same put on the page as one step, and nothing else: neither selected nor shown (a conversation's, conversation/figure). Whether it was. */
  placeRead: (model: Model, scheme?: ImportedScheme) => boolean;
  setTurn3d: (id: number, turn: Turn3D) => void;
  /**
   * Molecules in 3D made from a drawing, as one undo step: each where it is
   * to rest, turned as `turn` says, rising out of the drawing from `from` -
   * in place of the molecules `replacing`, made from it before it changed.
   */
  riseMolecules3d: (made: ({ m: Omit<Molecule3D, "id">; turn: Turn3D } & Omit<Rising3D, "start">)[], replacing?: number[], key?: string) => number[];
  /** A molecule in 3D has risen. */
  risen3d: (id: number) => void;
  /**
   * A molecule in 3D drawn as a formula: `model` added to the drawing, and
   * the molecule tied to it - `link`, each of its atoms' atom in `model` -
   * as one undo step.
   */
  drawFormula3d: (id: number, model: Model, link: (number | null)[]) => void;
  /** A molecule in 3D turned back to face as its file has it. */
  resetTurn3d: (id: number) => void;
  setFrame3d: (id: number, frame: number) => void;
  /**
   * The frames shown by molecules in 3D, as they now are, kept as a step of
   * the document's: what is in the page stays as it was, and an undo or a
   * redo across the step puts the frames back too (frameJournal) - as
   * `keepTurns3d` keeps turns. A conversation's frame shown, kept with its
   * change set (conversation/view3d).
   */
  keepFrames3d: (framesBefore: Record<number, number | undefined>, framesAfter: Record<number, number>) => void;
  /** Molecules in 3D selected, alone or (`add`) with what is selected already; `round`, by a box round them, which takes a stack whole by the one it shows (utils/stacks `stacksTaken`). */
  selectMolecules3d: (ids: Iterable<number>, add?: boolean, round?: boolean) => void;
  /** A molecule in 3D taken into the selection, or out of it. */
  toggleMolecule3dSel: (id: number) => void;
  /**
   * An atom of a molecule in 3D selected, or let go if it was: one in
   * another molecule, or a fifth, starts the selection afresh.
   */
  chooseAtom3d: (id: number, atom: number) => void;
  /** Some atoms of a molecule in 3D selected, however many, in the place of what was: a residue's, a chain's (utils/selectRow). None it has: the selection as it is. */
  chooseAtoms3d: (id: number, atoms: Iterable<number>) => void;
  /** A bond of a molecule in 3D selected, or let go if it was; likewise (a fourth). */
  chooseBond3d: (id: number, bond: number) => void;
  /**
   * Molecules in 3D turned together, as one body: where each now stands is
   * the document's, one undo step for all that share `gesture`, and how each
   * is turned the view's - but an undo or a redo of the step puts the turns
   * back as they were too. The drawing turned with them, if any, likewise.
   */
  turnMolecules3d: (
    moves: { id: number; at: { x: number; y: number; z?: number }; turn: Turn3D }[],
    gesture: string,
    drawing?: { id: number; x: number; y: number }[],
    marks?: MarkPlaces,
  ) => void;
  /** A turn made with turnMolecules3d (`gesture`) let go, the drawing's `atoms` turned by it: settled as a turn of the drawing alone is (`settleMove`), in the turn's own step - and where a group under a label kept its last frame back, why is said, once, in the same words. */
  settleTurn3d: (gesture: string, atoms: Iterable<number>) => void;
  /** A turn made with turnMolecules3d (`gesture`) let go of by Escape: taken back, nothing left to redo, and the molecules turned as they were (`turnsBefore`). */
  dropTurnMolecules3d: (gesture: string, turnsBefore: Record<number, Turn3D | undefined>) => void;
  /**
   * Molecules in 3D turned where they stand, by the selection's handle, from
   * `turnsBefore` to `turnsAfter` (each set as it turned): one undo step,
   * which puts the turns back - though how each is turned is the view's,
   * and where they stand has not changed.
   */
  keepTurns3d: (turnsBefore: Record<number, Turn3D | undefined>, turnsAfter: Record<number, Turn3D>) => void;
  /** Moves a molecule in 3D on the page; moves sharing `gesture` are one undo step. */
  moveMolecule3d: (id: number, at: { x: number; y: number }, gesture?: string) => void;
  /** Moves molecules in 3D on the page together; moves sharing `gesture` are one undo step. */
  moveMolecules3d: (moves: { id: number; at: { x: number; y: number; z?: number } }[], gesture?: string) => void;
  removeMolecule3d: (id: number) => void;
  /**
   * Some of a molecule in 3D's atoms and bonds deleted, one undo step, the rest standing where it is seen (utils/partOf3d
   * `withoutParts`); the molecule itself, where no atom is left. A result is never edited: a copy of it without them, beside it.
   */
  removeParts3d: (id: number, gone: { atoms: readonly number[]; bonds?: readonly number[] }) => void;
  /** Molecules in 3D drawn in the primary look or the secondary, in one step. */
  setLook3d: (ids: number[], look: Look3D) => void;
  /** Molecules in 3D shown `k` times as large as they are, each about its own place (docs/WORKSPACE.md, *Magnified display*): one step - a drag's run of them in one `gesture`. */
  setMagnified3d: (ids: number[], k: number, gesture?: string) => void;
  /** The chips under molecules in 3D hidden, or shown again (document `setChipHidden3d`): one step, and nothing else on the page moves. */
  setChipHidden3d: (ids: readonly number[], hidden: boolean) => void;
  /** What is seen of PDB entries' chains chosen, in the look each is drawn in (lib/chem/biopolymer `chainsChanged`): one step - a colour's run of them in one `gesture`. */
  setChainsDrawn: (ids: number[], change: ChainsChange, gesture?: string) => void;
  /**
   * Structures in 2D - each holding one of `atoms` - and molecules in 3D shown
   * `k` times as large as they are, each about its own centre, in one step - a
   * drag's run of them in one `gesture` (docs/WORKSPACE.md, *Magnified display*).
   */
  setMagnified: (atoms: number[], molecules: number[], k: number, gesture?: string) => void;
  /** What is learnt of a molecule in 3D - its bond orders found from its shape - with no undo step of its own (doc.amend). */
  learnMolecule3d: (id: number, change: (m: Molecule3D) => Molecule3D) => void;
  /** A molecule in 3D changed by the chemist - its bond orders given, its hydrogens added - as one undo step. */
  changeMolecule3d: (label: string, id: number, change: (m: Molecule3D) => Molecule3D) => void;
  /** Its frames marked a conformer set, or the mark taken off (utils/asConformers): one step to undo; marked, its lowest shown where every frame has an energy. */
  setFramesConformers: (id: number, on: boolean) => void;
  /**
   * Molecules of one compound joined as one conformer set, in the page's order, at the first's place (utils/asConformers
   * `joined`): one step to undo, which gives them back as they were. Judged as *As conformers* judges - the same
   * constitution and the same stereoisomer, which is asked first, as that step asks it - and, where they are not one
   * compound, or which atom of one is which of another is not certain, not joined: why not given back, in one plain
   * sentence (utils/asConformers `JOIN_REFUSED`). Joined, what is to be said of it (`joined`): atoms put in the first's
   * order, a nearer order that could be missed; null, nothing.
   */
  joinAsConformers: (ids: readonly number[], asker?: Asker) => Promise<string | null>;
  /**
   * Lays molecules in 3D (`ids`) on one that stays, as one step to undo: worked out off the thread the drawing runs on, and done once
   * that is, if they are still as they were asked of. Answers why any of them could not be laid, in words, or null.
   */
  superpose3d: (stays: number, ids: readonly number[]) => Promise<string | null>;
  /** Undoes the superposition a molecule is one of: its first where it is, the others beside it, each turned as it is. */
  separate3d: (id: number) => void;
  /** Has the structures of the superposition a molecule is one of told apart by strength (`pale`), or by colour. */
  tellApart3d: (id: number, pale: boolean) => void;
  /** A molecule in 3D switched to its other look - the secondary, or back to the primary - and those selected with it to the same. */
  switchLook3d: (id: number) => void;
  /** A measurement of the atoms and bonds selected in 3D, which are then let go. */
  measureChosen3d: () => void;
  /** The two atoms selected in a molecule in 3D marked as joined by a forming bond (`Molecule3D.forming`) - or, marked so already, no longer. */
  formingChosen3d: () => void;
  /** Two atoms of a molecule in 3D, by index, marked so, or no longer. */
  setForming3d: (id: number, atoms: readonly [number, number], on: boolean) => void;
  /**
   * A measurement of a molecule in 3D's atoms, by index, in the order given,
   * as one undo step: a new one - or, `ordered`, one of the same atoms
   * either way along put in this order (*Set distance…*'s). The
   * measurement's id; null where there is none, or none new is made.
   */
  measure3d: (id: number, atoms: readonly number[], ordered?: boolean) => number | null;
  removeMeasure3d: (id: number, measure: number) => void;
  /** The relations on the page: its electron-pushing arrows, its arrows between atoms and its orbitals (lib/chem/relation). */
  relations: readonly Relation[];
  /** Atom maps between structures on the page, not on an arrow (chem/structureMaps). */
  structureMaps: StructureMap[];
  /** The electron-pushing arrow, the arrow between atoms or the orbital under the pointer: its menu is the one a right-click opens. */
  hoveredPush: number | null;
  /**
   * Which of its handles' places has the pointer, where one takes it - its
   * tail (`from`), its middle or its head (`to`) - or null, on its line: a
   * right drag from the tail of one that leaves an atom - the lone pair's
   * dots, the charge or the radical's dot there - draws from the atom
   * (utils/rightDrag).
   */
  hoveredPushGrip: "from" | "middle" | "to" | null;
  setHoveredPush: (id: number | null, grip?: "from" | "middle" | "to") => void;
  /**
   * An electron-pushing arrow being drawn - or, `link`, an arrow between
   * atoms: from where - none yet, begun from Quick Add, until an atom (or,
   * for an electron-pushing arrow, a bond) is pressed - with a half head or a
   * full one, to where the pointer is, or the end under it (`to`). `held`:
   * drawn by a right drag (utils/rightDrag), the button held - put down as
   * it comes up, or let go on nothing.
   */
  pushDraw: { from: Ref | null; half: boolean; pointer: { x: number; y: number } | null; to: Ref | null; link?: true; held?: number } | null;
  setPushDraw: (draw: EditorState["pushDraw"]) => void;
  /** An electron-pushing arrow added, as one step; its id. */
  addPush: (from: Ref, to: Ref, half: boolean) => number;
  /** An electron-pushing arrow changed - its head, its bend (null: as Meno bends it), its ends, its lone pair - a run of changes in one gesture one step. */
  /** A bend let go: the arrow back as it was at the press (Escape). */
  dropPushChange: (id: number, gesture: string) => void;
  updatePush: (id: number, patch: PushPatch, gesture?: string) => void;
  /** An arrow between atoms added, as one step; its id. */
  addLink: (from: Ref, to: Ref) => number;
  /** An arrow between atoms changed - its heads, its line, its side (null: as Meno lays it), its ends - a run of changes in one gesture one step. */
  updateLink: (id: number, patch: LinkPatch, gesture?: string) => void;
  /** An orbital of the form `form` put on each of `on` - atoms, or bonds - as one step; their ids. */
  addOrbitals: (form: OrbitalForm, on: readonly Ref[]) => number[];
  /** An orbital of the form `form` put where `to` says - on an atom or a bond, or free at a point of the page - as one step; its id, or null where it cannot be there. */
  putOrbital: (form: OrbitalForm, to: OrbitalPut) => number | null;
  /** The orbital `id` put elsewhere by a drag (`gesture`: all of it one step), onto an atom or a bond, or off it; `was`: the page's relations as the drag began (utils/orbitals `placeOrbital`). */
  placeOrbital: (id: number, to: OrbitalPut, gesture: string, was: readonly Relation[]) => void;
  /** Orbitals changed - what each is, its way (null: as Meno lays it), its size, its phases, its colours (utils/orbitals `OrbitalPatch`) - a run of changes in one gesture one step. */
  updateOrbitals: (ids: readonly number[], patch: OrbitalPatch | ((r: Relation) => OrbitalPatch), gesture?: string) => void;
  /** A change of orbitals by a drag let go: each back as it was at the press (Escape). */
  dropOrbitalChange: (gesture: string) => void;
  /** An arrow taken away - an electron-pushing arrow, or an arrow between atoms - or an orbital, with others (`more`) or none, as one step. */
  removePush: (id: number, ...more: number[]) => void;
  /**
   * The electron-pushing arrows and arrows between atoms selected for themselves (docs/EDITOR-2D.md, *Selecting*): a Delete takes
   * them, a copy takes them with the atoms they are drawn on, and nothing moves them - they follow what they join. The view's.
   */
  selPushes: Set<number>;
  /** These arrows selected: alone, or (`add`) besides those already - only those on the page. */
  selectPushes: (ids: Iterable<number>, add?: boolean) => void;
  /** An arrow on the atoms added to the selection, or taken out of it (Ctrl or ⌘ and a click). */
  togglePushSel: (id: number) => void;
  /** The reaction arrow under the pointer: its menu is the one a right-click opens. */
  hoveredArrow: number | null;
  /** Which of a branched arrow's heads is under the pointer, by the line to it alone: none on what its heads share, or on an arrow with one (lib/chem/arrowBranches). */
  hoveredHead: number | null;
  /** The arrow clicked last, and which of its heads its line was clicked by, as `hoveredHead`: where words typed for it go while it is selected and the pointer is elsewhere (utils/wordsTyped `headAimed`). */
  clickedHead: { arrow: number; head: number | null } | null;
  /** The "+" under the pointer, likewise. */
  hoveredPlus: number | null;
  /** The words under the pointer, likewise. */
  hoveredCaption: number | null;
  /** The compound's number tied in words under the pointer, and the compounds of those the caret is in, or that are selected, as words are written: each lights its compound (utils/numbersLit). */
  hoveredNumber: NumberInWords | null;
  setHoveredNumber: (n: NumberInWords | null) => void;
  /** The numbers in words offered to be tied, while the menu's line that offers them is pointed at: lit, each with its compound. */
  offeredNumbers: readonly NumberInWords[];
  setOfferedNumbers: (offered: readonly NumberInWords[]) => void;
  writtenNumbers: readonly number[];
  setWrittenNumbers: (of: readonly number[]) => void;
  /** The PDF under the pointer, likewise. */
  hoveredPdf: number | null;
  setHoveredPdf: (id: number | null) => void;
  /** The PDFs on the page. */
  pdfs: PdfItem[];
  /** PDFs held put on the page, as one step: the first where `at` is, the others beside it in a row. */
  addPdfs: (pdfs: { name: string; sha256: string; pages: [number, number][] }[], at: { x: number; y: number }) => void;
  /** A PDF locked with a password opened with it: each of its items has its pages' real sizes (kept at the next save, no step to undo). */
  setPdfPages: (sha256: string, pages: [number, number][]) => void;
  /** A PDF moved, its top page's middle to (x, y): one step for a drag (`gesture`). */
  movePdf: (id: number, x: number, y: number, gesture?: string) => void;
  /** Another page on top of a PDF's stack. */
  turnPdf: (id: number, page: number) => void;
  /** The PDFs selected, by id: moved, copied and deleted with the rest of the selection (docs/PDF.md). */
  selPdfs: Set<number>;
  /** These PDFs selected: alone, or (`add`) besides what is already. */
  selectPdfs: (ids: Iterable<number>, add?: boolean) => void;
  /** A PDF added to the selection, or taken out of it (Ctrl or ⌘ and a click). */
  togglePdfSel: (id: number) => void;
  /**
   * A page of a PDF spread, selected by a click on it - alone, the rest of the selection let go (store/oneSelection): moved by a
   * drag or the arrow keys, its PDF copied or cut, put back in its row by Delete. None.
   */
  selPdfPage: PdfPageSel | null;
  /** That page of that PDF selected, alone: nothing where the PDF is not spread or has no such page. */
  selectPdfPage: (id: number, page: number) => void;
  /** A PDF's pages spread out, or gathered again. */
  spreadPdf: (id: number, spread: boolean) => void;
  /** PDFs spread or gathered together, one step (a menu's item reaching the PDFs selected). */
  spreadPdfs: (ids: readonly number[], spread: boolean) => void;
  /** PDFs made icons or full size together, one step. */
  iconPdfs: (ids: readonly number[], icon: boolean) => void;
  /** A page of a PDF spread put in a place of its own, its middle at (x, y) on the page, on top of the others: one step for a drag (`gesture`). */
  placePdfPage: (id: number, page: number, x: number, y: number, gesture?: string) => void;
  /** A PDF's pages spread put back in their rows, none in a place of its own. */
  pdfPagesInRows: (id: number) => void;
  /** A PDF made small, an icon - its pages gathered - or full size again. */
  iconPdf: (id: number, icon: boolean) => void;
  removePdf: (id: number) => void;
  /** The pictures on the page. */
  pictures: PictureItem[];
  /** The picture under the pointer: its menu is the one a right-click opens. */
  hoveredPicture: number | null;
  /** Pictures put where they were made for - renders' - that come onto the page as the view is: it eased to them as they were begun, and moves no more. */
  picturesLaid: ReadonlySet<number>;
  /** Where renders under way will put what they make, in the page's units (render/renders): kept clear by what is put on the page meanwhile. */
  renderFrames: readonly { x0: number; y0: number; x1: number; y1: number }[];
  setHoveredPicture: (id: number | null) => void;
  /** The pictures selected, by id: besides `sel`, which is the drawing's. */
  selPictures: Set<number>;
  /** The pictures selected: these, or (`add`) these besides those already. */
  selectPictures: (ids: Iterable<number>, add?: boolean) => void;
  /** A picture added to the selection, or taken out of it (Ctrl or ⌘ and a click). */
  togglePictureSel: (id: number) => void;
  /** Pictures held put on the page, as one step: the first's middle where `at` is, the others beside it in a row - clear of what lies there, unless `just` there - selected; their ids. */
  addPictures: (pictures: PictureToAdd[], at: { x: number; y: number }, just?: boolean) => number[];
  /** A picture made for a place on the page - a render's - put just there, as one step: its id; none where nothing changed. */
  putPicture: (picture: Omit<PictureItem, "id">) => number | null;
  /** A picture moved, made larger or smaller, or turned: one step for a drag (`gesture`). */
  updatePicture: (id: number, patch: Partial<Pick<PictureItem, "x" | "y" | "w" | "h" | "turn">>, gesture?: string) => void;
  /** A drag of a picture's (`gesture`, as updatePicture took it) let go of by Escape: taken back, nothing left to redo. */
  dropPictureChange: (id: number, gesture: string) => void;
  removePicture: (id: number) => void;
  /** The slides on the page, in the talk's order (docs/PRESENTING.md) - and the print frames, slides with a paper, which are not in it; which are selected, and which is under the pointer - the view's. */
  slides: Slide[];
  selSlides: Set<number>;
  hoveredSlide: number | null;
  setHoveredSlide: (id: number | null) => void;
  selectSlides: (ids: Iterable<number>, add?: boolean) => void;
  toggleSlideSel: (id: number) => void;
  /** A slide put on the page, last in the talk's order; its id. */
  addSlide: (slide: Omit<Slide, "id">) => number | null;
  /** A slide moved, made larger or smaller, given other proportions, or shown with the page about it; a print frame moved, or given another paper. */
  updateSlide: (id: number, patch: Partial<Pick<Slide, "x" | "y" | "w" | "h" | "paper">> & { around?: boolean }, gesture?: string) => void;
  /** A slide put at `to` in the talk's order (from 0, among the slides in it), the others moving up or down one. */
  orderSlide: (id: number, to: number) => void;
  removeSlide: (id: number) => void;
  /** The steps of the talk's slides (presenting/slideSteps), listed in the column over what it showed: whether it shows them - and the slide most nearly in view meanwhile, which the list holds open. The view's. */
  stepListShown: boolean;
  slideSeen: number | null;
  setSlideSeen: (id: number | null) => void;
  /** The column showing the steps' list, or back to what it showed before - shut, where that was nothing. */
  showStepList: (shown: boolean) => void;
  /** A step added for what is selected, on each slide it lies on (presenting/stepThings `stepTargets`, `view` what is seen of the page), as one step to undo; whether there was any. */
  addStepsForSelection: (motion: StepMotion, view: ShowBox | null) => boolean;
  /** A step's start, length or motion changed; put at `to` among its slide's, from 0; taken away. */
  changeSlideStep: (id: number, patch: Partial<Pick<SlideStep, "start" | "seconds" | "motion">>) => void;
  orderSlideStep: (id: number, to: number) => void;
  removeSlideStep: (id: number) => void;
  /** How the talk comes to a slide from the one before it: null, by the view's move. */
  changeToSlide: (id: number, change: SlideChange | null) => void;
  /** A slide's notes as they are typed: a run of typing is one step to undo. None, where there are no words. */
  noteSlide: (id: number, notes: string) => void;
  /** What a step names, or a pair, selected on the page: it alone; of one out of sight in its stack, what the stack shows. */
  selectThings: (things: readonly Thing[]) => void;
  /** What is selected made to become something else in the talk (presenting/pairs `morphOffered`): two things, or several each with its own kind, paired, as one step to undo; a single one, waiting for the one it becomes (`morphFrom`, the view's), which the next press on the page says. */
  morphSelected: (view: ShowBox | null) => void;
  morphFrom: Thing | null;
  /** The structure waiting paired with `into`, where the two can be; and let go of, with nothing done. */
  morphInto: (into: Thing, view: ShowBox | null) => void;
  dropMorph: () => void;
  /** A step's two things the other way round; one of several that become one by it taken off it; and a pair of the talk's coming to a slide taken away, by its place among them. */
  swapMorph: (step: number) => void;
  leaveMorph: (step: number, thing: Thing) => void;
  removeSlidePair: (slide: number, at: number) => void;
  /** A copy of a slide, with what its steps leave on it, put beside it and next in the talk, each structure on it becoming its copy (presenting/pairs), as one step to undo; its id. */
  duplicateSlide: (id: number) => number | null;
  /** What is on a slide selected, the slide with it: all of it whose middle lies in it, as a box selects. */
  selectOnSlide: (id: number) => void;
  /** The shapes on the page, from the back (docs/PRESENTING.md, *Shapes*); which are selected, which is under the pointer, and one being drawn - the view's. */
  shapes: Shape[];
  selShapes: Set<number>;
  hoveredShape: number | null;
  shapeDraft: ShapeDraft | null;
  /** The brackets whose word is being typed where it stands: a shape's, or a repeat unit's count, by its id. */
  bracketTyping: { shape: number } | { unit: number } | null;
  /** An orbital being carried from Quick Add, as it would be put down now (components/orbitalFrom) - the view's. */
  orbitalDraft: OrbitalDraft | null;
  /** A table being carried from Quick Add: its middle, where it would be put down now (components/tableFrom) - the view's. */
  tableDraft: { x: number; y: number } | null;
  /** The conversations on the page, each in its frame (conversation/types); which are selected (by their cards: conversation/selected), which is under the pointer, which is read in the column, and each one's turn - the view's. */
  conversations: Conversation[];
  selConversations: Set<number>;
  /** Conversations selected by their cards, or added to the selection (`add`): never one of the whole page, which has no card. */
  selectConversations: (ids: Iterable<number>, add?: boolean) => void;
  hoveredConversation: number | null;
  conversationShown: number | null;
  talking: Record<number, Talking>;
  setHoveredConversation: (id: number | null) => void;
  addConversation: (frame: { x0: number; y0: number; x1: number; y1: number }) => number | null;
  moveConversation: (id: number, dx: number, dy: number, gesture?: string) => void;
  resizeConversation: (id: number, frame: { x0: number; y0: number; x1: number; y1: number }, gesture?: string) => void;
  updateConversation: (id: number, patch: ConversationPatch) => void;
  removeConversation: (id: number) => void;
  readConversation: (id: number) => void;
  stopReadingConversation: () => void;
  clearConversation: (id: number) => void;
  /** A conversation's card left scrolled to `offset` page px from the top of its history, or at its latest (null): the view's, no step of the history. */
  scrollConversation: (id: number, offset: number | null) => void;
  sendToConversation: (id: number, words: string) => Promise<void>;
  stopConversation: (id: number) => void;
  keepConversationChanges: (id: number) => void;
  discardConversationChanges: (id: number) => "dropped" | "running" | "since" | "none";
  /** The question a conversation has put to the person, waiting on their pick (conversation/ask): one at a time - the view's, no step of the history. */
  asked: Asked | null;
  /** A question put to the person: answered by the atom they pick, or none; "busy" where one is before them already. */
  askPerson: (q: Asked) => Promise<Picked>;
  /** The person's answer to the question before them: an atom of its structure they picked, or none (Escape). */
  answerAsk: (atom: number | null) => void;
  /** The catalytic cycles on the page (lib/chem/cycle); which are selected, which is under the pointer - the view's. */
  cycles: Cycle[];
  selCycles: Set<number>;
  hoveredCycle: number | null;
  setHoveredCycle: (id: number | null) => void;
  selectCycles: (ids: Iterable<number>, add?: boolean) => void;
  /** A cycle added to the selection, or taken out of it where it was in it; the rest of the selection kept. */
  toggleCycleSel: (id: number) => void;
  /** A cycle put on the page, as one step; its id, or null where none was. */
  addCycle: (cycle: Omit<Cycle, "id">) => number | null;
  /** A cycle turned round, given arrows coming in and going out, or a colour - the words by its arrows put where `captions` says - one step, or one a gesture's changes make together. */
  updateCycle: (id: number, patch: CyclePatch, gesture?: string, captions?: { id: number; x: number; y: number }[]) => void;
  /** Cycles given the same patch, one step. */
  updateCycles: (ids: readonly number[], patch: CyclePatch) => void;
  removeCycle: (id: number) => void;
  /**
   * The arrows and "+" signs selected for themselves - one standing alone,
   * pointing at something on a slide - beside those a selection carries as
   * it lies among its atoms (utils/selectionScheme); the view's.
   */
  selArrows: Set<number>;
  selPluses: Set<number>;
  selectArrows: (ids: Iterable<number>, add?: boolean) => void;
  selectPluses: (ids: Iterable<number>, add?: boolean) => void;
  /** An arrow or a "+" added to the selection, or taken out of it (Ctrl or ⌘ and a click). */
  toggleArrowSel: (id: number) => void;
  togglePlusSel: (id: number) => void;
  /** An arrow being drawn from Quick Add, from a point to its point - the view's (components/arrowFrom). */
  arrowDraft: { from: { x: number; y: number }; to: { x: number; y: number } } | null;
  setArrowDraft: (draft: EditorState["arrowDraft"]) => void;
  setHoveredShape: (id: number | null) => void;
  setShapeDraft: (draft: ShapeDraft | null) => void;
  setOrbitalDraft: (draft: OrbitalDraft | null) => void;
  setTableDraft: (draft: EditorState["tableDraft"]) => void;
  selectShapes: (ids: Iterable<number>, add?: boolean) => void;
  toggleShapeSel: (id: number) => void;
  /** A shape put on the page, over the others; its id. */
  addShape: (shape: Omit<Shape, "id">) => number | null;
  /** A shape moved, made larger or smaller, its corners rounded, or its look changed: one step for a drag (`gesture`). */
  /** A resize let go: back as it was at the press (Escape, or undo during it). */
  dropShapeChange: (id: number, gesture: string) => void;
  updateShape: (id: number, patch: ShapePatch, gesture?: string) => void;
  /** The shapes `ids` given the same look - their lines' width, dashed or not - as one step. */
  setBracketTyping: (at: { shape: number } | { unit: number } | null) => void;
  /** Brackets put round a repeat unit, the atoms `ids`: the unit's id, or null where they have brackets already. */
  bracketUnit: (ids: Iterable<number>) => number | null;
  /** A repeat unit's count (nothing written, n), or its brackets round or square. */
  updateUnit: (id: number, patch: { count?: string; round?: boolean }) => void;
  styleShapes: (ids: readonly number[], patch: Pick<ShapePatch, "width" | "dash" | "round">) => void;
  /** The shapes `ids` given a colour for their line or their fill - or none of their own - as one step; one for all a chooser gives (`gesture`). */
  colourShapes: (ids: readonly number[], which: "stroke" | "fill", color: string | null, gesture?: string) => void;
  /** The things chosen, of any kind, brought over everything else on the page, or put under it (utils/pageOrder). */
  orderThings: (things: ChosenThings, front: boolean) => void;
  removeShape: (id: number) => void;
  /** Writing by hand on the page (docs/PRESENTING.md, *Handwriting*): its pieces, which are selected and which is under the pointer; the pen's card, open or not; and a stroke being written - the view's. */
  inks: Ink[];
  selInks: Set<number>;
  hoveredInk: number | null;
  inkMode: InkMode | null;
  inkDraft: { look: InkLook; stroke: InkStroke } | null;
  setInkMode: (mode: InkMode | null) => void;
  setInkDraft: (draft: { look: InkLook; stroke: InkStroke } | null) => void;
  setHoveredInk: (id: number | null) => void;
  selectInks: (ids: Iterable<number>, add?: boolean) => void;
  toggleInkSel: (id: number) => void;
  /** A stroke written, one step: added to the piece `join` - where it is still in the same pen - or a piece of its own; the piece's id. */
  writeStroke: (look: InkLook, stroke: InkStroke, join?: number | null) => number | null;
  /** Strokes rubbed out - each by its piece and its place in it - one step for a rub (`gesture`). */
  eraseStrokes: (cuts: readonly { id: number; index: number }[], gesture?: string) => void;
  /** The pieces `ids` given a colour of their own, or none; one step for all a chooser gives (`gesture`). */
  colourInks: (ids: readonly number[], color: string | null, gesture?: string) => void;
  removeInk: (id: number) => void;
  /** A stroke written on a PDF's page, one step: on the piece there `join` (by its place) where it is in the same pen, else a piece of its own; the piece's place. */
  writePdfStroke: (pdf: number, page: number, look: InkLook, stroke: InkStroke, join?: number | null) => number | null;
  /** Strokes rubbed out of PDFs' pages - each by its PDF, its piece's place and its own - one step for a rub (`gesture`). */
  erasePdfStrokes: (cuts: readonly { pdf: number; piece: number; index: number }[], gesture?: string) => void;
  /** A pen's writing over the slide while a talk is given: gone as the slide goes (docs/PRESENTING.md, *Handwriting*) - the view's, never the document's. */
  talkInk: { look: InkLook; stroke: InkStroke }[];
  writeTalkStroke: (look: InkLook, stroke: InkStroke) => void;
  eraseTalkStrokes: (indices: readonly number[]) => void;
  /** A talk being given from the slides, or none; begun at a slide, gone on and back by its steps, to a slide as it comes, ended. */
  presenting: Presenting | null;
  /** The page this is, in this window: told from every other, and another once a file is opened in its place. Never saved. */
  pageKey: string;
  /** What a move or a resize under way lines up with, shown as guides (presenting/guides) - the view's. */
  guides: GuideMarks | null;
  setGuides: (guides: GuideMarks | null) => void;
  present: (from: number) => void;
  presentAt: (at: number) => void;
  presentOn: () => void;
  presentBack: () => void;
  /** The slide shown has come: what comes by itself after it does. */
  presentCome: () => void;
  endPresenting: () => void;
  setHoveredCaption: (id: number | null) => void;
  /** Words on the page selected, each as one thing (a long press on them): deleted, copied and moved with the rest of the selection. */
  selCaptions: Set<number>;
  /** These words selected: alone, or (`add`) besides what is already. */
  selectCaptions: (ids: Iterable<number>, add?: boolean) => void;
  /**
   * A charge, an R or S, an E or Z put where a hand put it - `at`, from what
   * it is of, in ems of the drawing's labels - or (null) back where the
   * drawing puts it; a run of changes in one gesture one step.
   */
  putMark: (of: MarkOf, at: MarkAt | null, gesture?: string) => void;
  /** The mark under the pointer: a charge or an R or S of an atom, or an E or Z of a bond. */
  hoveredMark: MarkOf | null;
  setHoveredMark: (mark: MarkOf | null) => void;
  /**
   * The marks selected for themselves, each by its key (utils/markPlaces `markKey`): the arrow keys and a drag of the selection move
   * them, a Delete puts them back where the drawing puts them. The view's.
   */
  selMarks: Set<string>;
  /** These marks selected: alone, or (`add`) besides those already. */
  selectMarks: (keys: Iterable<string>, add?: boolean) => void;
  /** A mark added to the selection, or taken out of it (Ctrl or ⌘ and a click). */
  toggleMarkSel: (key: string) => void;
  /** Words on the page. */
  captions: Caption[];
  nextCaptionId: number;
  /**
   * Words being written, in place: the caption's, or (null) new ones where
   * `at` is - where Quick Add or the menu was opened. Each writing its own
   * `n`, given as it opens. `drawn` once the words being written are drawn,
   * in place of the caption's own. `press`, where a press on the caption's
   * words opened it: the caret put there - and a drag (`drag`) selecting on
   * from there - as if it had pressed there among them. `beyond`, new
   * words set on from a point as they grow - an arrow's far end - the gap
   * clear of it and of `clear` (lib/chem/cycle `wordsBeyond`) - the words,
   * kept, those of the cycle's arrow `branch`. `words`, words saved as they
   * were being written (Ctrl/Cmd+S) and written on: what they hold, their
   * caret and what can be undone of them. `begun`, the letter typed with
   * an arrow chosen that opened new ones: in them already, typed on after.
   */
  captionEdit: { id: number | null; at: { x: number; y: number }; n?: number; begun?: string; words?: WordsEditor; drawn?: boolean; press?: CaptionPress; put?: true; of?: CaptionOf; beyond?: WordsBeyond & { clear?: readonly { x: number; y: number }[] }; branch?: Caption["branch"] } | null;
  setCaptionEdit: (edit: EditorState["captionEdit"]) => void;
  /** The words being written, drawn in place of their caption's own: from now. */
  markCaptionDrawn: (n: number) => void;
  /**
   * Words written, kept or let go - the caption they are now (`id`), or
   * none - drawn as they were written until the caption's own are drawn
   * (`captionLeft`), so that the words never go from the page for a frame.
   */
  leaveCaptionEdit: (n: number, id: number | null) => void;
  captionLeft: { id: number; n: number; at: { x: number; y: number } } | null;
  /** Words being written over an arrow, or to go over one as they are kept (`captionEdit` of the same `n`), as they would be kept - a new one's id none's -, for the arrow's others to be laid among: utils/arrowWords. */
  wordsWriting: { n: number; words: Caption } | null;
  setWordsWriting: (words: EditorState["wordsWriting"]) => void;
  /** The caption's own words drawn again: what was written no longer drawn over them. */
  captionShown: (id: number) => void;
  /** Words added, as one step - taken out of a PDF, where they came from, as wide as their lines were and lying as they did; their id. */
  addCaption: (text: string, x: number, y: number, arrow?: number, from?: WordsFrom, width?: number, align?: Caption["align"], more?: { size?: number; font?: string; marks?: WordsMark[]; of?: CaptionOf; branch?: Caption["branch"]; grid?: WordsGrid; put?: true }) => number;
  /** The table `id`, put down just now and written in at once (`put`, of `addCaption` and of `captionEdit`), let go with no letter in it: its step taken back as if it had never been. False where something was done since, and the table stays. */
  letGoTable: (id: number) => boolean;
  /**
   * Words changed - written anew, moved, put over an arrow or taken from
   * one (`arrow` null), made as wide as something or as their words
   * (`width` null) - a run of changes in one gesture one step.
   */
  updateCaption: (
    id: number,
    patch: CaptionPatch,
    gesture?: string,
  ) => void;
  /** Words each given their own patch, one step named `label` (a menu's item reaching the words selected). */
  updateCaptions: (patches: readonly (readonly [number, CaptionPatch])[], label: string) => void;
  removeCaption: (id: number) => void;
  /** The words `id` made free of the structure they belong to: free words, where they are - one step. */
  freeCaption: (id: number) => void;
  /**
   * The compounds of a scheme, by its arrows' ids, or those on a catalytic
   * cycle, by its id, numbered in reading order from `from` - 1, 2, 3 from 1 (unset), 5, 6, 7 from 5 - each number
   * words under its structure belonging to it (utils/compoundNumbers) - one
   * step; nothing where there is none.
   */
  numberCompounds: (of: Numbered, from?: number) => void;
  /** Names put under the structures of the atoms `atom`, each of the structure of the key `key` and following it, where it has none on the page yet: one step (utils/nameFollows). */
  addNames: (names: readonly NamedHere[]) => void;
  /** The names that follow the structures of `atoms` taken off the page: one step. */
  removeNames: (atoms: readonly number[]) => void;
  /** Numbers in words that read as compounds' numbers tied to them, or letters said to be words (utils/numbersFound). */
  tieFound: (found: readonly NumberInWords[]) => void;
  foundAreWords: (at: readonly { caption: number; from: number; to: number }[]) => void;
  /** All the letters of the words `ids` in a colour, or (null) in none of their own - a gesture's changes one step. */
  colourWords: (ids: number[], color: string | null, gesture?: string) => void;
  /** All the letters of the words `ids` set bold, in italics, raised or lowered - or, every one of them so already, not. */
  styleWords: (ids: number[], side: "bold" | "italic" | "sup" | "sub") => void;
  /**
   * The icons a double-click on empty space opens there (QuickAdd): where,
   * on the page and in the canvas, and how big the canvas is, for them to
   * stay inside it.
   */
  quickAdd: {
    at: { x: number; y: number };
    x: number;
    y: number;
    within: { width: number; height: number };
    /** Opened by a wire let go on empty space, from what gives: at its calculations, those that take it. */
    wire?: WireEnd;
    /** Opened by Space pressed twice: its field alone, standing about (`x`, `y`), the middle of the view (hooks/useSpaceTwice). */
    typed?: true;
    /** The words it was opened with, typed in its field and entered once (*Draw as structure* on a text's menu: utils/drawWords): it stands beside them, (`x`, `y`) the middle of their right edge. */
    given?: string;
    /** And the middle of those words on the page: in a conversation's frame, what is drawn of them goes in it too (utils/quickAddSmiles `askedBy`). */
    wordsAt?: { x: number; y: number };
    /** What was selected until the double-click that opened it let it go: brackets taken from Quick Add still go round it (components/bracketsFrom). */
    had?: Pick<Sel, "atoms" | "bonds">;
    /** Opened by Space pressed twice: what a group or a ring typed in its field is put on - the atom or bond selected or under the pointer, or the pointer's point (utils/fieldAim `fieldAimOf`); none, where Quick Add puts what it draws. */
    aim?: FieldAim;
    /** Opened by Space pressed twice with the pointer over a reaction arrow's line, there: a whole compound typed in its field is a step put into the scheme at that point (utils/stepPutIn), wherever the field stands. */
    over?: { x: number; y: number };
    /** And the arrow words typed in it go over: the one selected alone, or the one the pointer is on (utils/wordsTyped `arrowAimed`). */
    arrow?: number;
    /** And which of that arrow's heads they are for (utils/wordsTyped `headAimed`): null, the shaft. */
    head?: number | null;
    /** And the PDB entry whose residues and chains a name typed in it is read of first: the one selected, or under the pointer (utils/entryTyped `entryAimed`). */
    entry?: EntryAim;
  } | null;
  setQuickAdd: (q: EditorState["quickAdd"]) => void;
  /** The atoms and bonds a click on nothing let go last, and when (`letSelGo`). */
  selLetGo: { sel: Pick<Sel, "atoms" | "bonds">; at: number } | null;
  /** A click on nothing: the selection let go (`clearSel`), its atoms and bonds kept in mind for the double-click it may be the first of. */
  letSelGo: () => void;
  /**
   * A double-click on empty space: Quick Add there - or, with the column
   * open beside the canvas, the column shut, the work coming back to the
   * canvas (the maintainer, 2026-10-10).
   */
  doubleClickOnEmpty: (q: NonNullable<EditorState["quickAdd"]>) => void;
  /** A workflow on the page (docs/WORKFLOWS.md): its sets, steps and wires. */
  sets: WorkflowSet[];
  steps: WorkflowStep[];
  wires: Wire[];
  /** The set whose tab is under the pointer; the set chosen (its tab clicked); the step and the wire under the pointer; the step open to its options. */
  hoveredSet: number | null;
  /** The step's result set whose exit's port is under the pointer (`exitPortHovered`): what it holds said beside the port, where it is held off the page. */
  hoveredExit: number | null;
  chosenSet: number | null;
  hoveredStep: number | null;
  hoveredWire: number | null;
  openStep: number | null;
  /** A step's atoms being chosen on the drawing - Enumerate's positions: a click on an atom takes it into the step's option, or out of it (`AtomsOption`). */
  choosingAtoms: { step: number; option: string } | null;
  /**
   * A set's tab or a step's card right-clicked, or a molecule's frames chip
   * (its molecule's id, and what its Copy items put on the clipboard): its
   * menu asked for, there (Workspace opens it).
   */
  workflowMenu: { kind: "set" | "step" | "chip"; id: number | null; clientX: number; clientY: number; copy?: ChipCopy; /** The molecules in 3D whose chip it is, hidden from here. */ hides?: readonly number[]; lines?: CopyLine[]; /** The row of a chip of properties under the pointer, of `lines`; what all of it copies; and the atom that says it, where it can be hidden. */ properties?: { at: number; all: string; atom?: number } } | null;
  /** Where a molecule's frames chip lies opened, in the page's units: the workflow's ports under it not drawn, as under an opened card - it is over them (components/useFramesChip). */
  chipOver: { x0: number; y0: number; x1: number; y1: number } | null;
  /**
   * A wire being drawn, to where the pointer is: from what gives, or back
   * from a step that takes (`to`); picked up off the step it went into,
   * the wire it was (`was`).
   */
  wireDrag: { from?: WireEnd; to?: WireTo; at: { x: number; y: number }; was?: number } | null;
  /** A wire let go on a step's input that does not take it: the step, and why (flow `wireRefusal`) - said on its card until a wire is drawn again. */
  wireRefused: { step: number; said: string } | null;
  setWorkflowView: (patch: Partial<Pick<EditorState, WorkflowView>>) => void;
  /**
   * The result sets whose molecules no longer fit them, as the 3D look in
   * Settings draws them, laid out again (workflow/run `fitResultSets`):
   * in every state the history holds, with no step of its own and the
   * document as saved as it was - the look is Settings', not the document's.
   */
  fitResultSets: () => void;
  /** A step's jobs forgotten, as it is deleted: those running stopped, its run ended - no folder taken away (another step, or a copy of the workspace, may use it). */
  forgetStepJobs: (step: Pick<WorkflowStep, "id" | "running" | "ran" | "runs">) => void;
  /** Whether a step's last run's jobs are kept still - not those of jobs taken away as the step went before they ran. */
  jobsKept: (step: Pick<WorkflowStep, "ran">) => boolean;
  /** A set round `frame`, as one step; its id. */
  /** Molecules in 3D put on the page as a set of their own, named `name`, its middle at `at` or the free space nearest it: one step. */
  placeAsSet: (ms: Omit<Molecule3D, "id" | "at">[], at: { x: number; y: number }, name?: string) => number | undefined;
  /**
   * Structures drawn on the page - the rows chosen in the table of a PDF's compounds, each by its atoms' ids, with its record - copied
   * as a set of their own beside the set they are of (`from`), named `name`: to its right and level with its top, or the free space
   * nearest there; one step (utils/compoundSetPage `chosenAsSet`). The set's id.
   */
  placeChosen: (from: { x1: number; y1: number }, chosen: readonly { ids: readonly number[]; record?: DrawnRecord }[], name: string) => number | undefined;
  /** Structures drawn, each with its record where it has one, put on the page as a set of their own in their order, named `name`: its middle at `at`, or the free space nearest it; one step. The set's id. */
  placeDrawnAsSet: (drawn: readonly DrawnModel[], at: { x: number; y: number }, name: string) => number | undefined;
  /** A chemist's set named anew; an empty name takes its name away (*Input* again). */
  renameSet: (id: number, name: string) => void;
  /** A step's result set kept in the workspace's file, or not: one step. */
  keepSet: (id: number, keep: boolean) => void;
  /** A step's jobs' raw outputs kept in the workspace's file, or not (*Don't keep raw outputs*): an edit. */
  keepRawOutputs: (id: number, keep: boolean) => void;
  /** The raw outputs of the steps `ids` left out, as a save's question was answered: an edit, one step for them all. What it gives puts them back as they were: for a save that is then not written. */
  leaveRawOut: (ids: readonly number[]) => () => void;
  addSet: (frame: { x0: number; y0: number; x1: number; y1: number }) => number;
  /** A table put on the page as a set of its own, its middle at `at`, named `name` - a text read as one (lib/table `tableOfText`); its id. */
  placeTable: (table: Table, at: { x: number; y: number }, name?: string) => number;
  /** A procedure saved, put down with its middle at (x, y), as one step - selected. */
  putDownProcedure: (id: string, x: number, y: number) => void;
  /**
   * A procedure's parts put down with their middle at (x, y), as one step (`putDownProcedure`'s, and a conversation's `put` of one):
   * the sets and steps they were given, in order - none, where nothing was put down. The selection is left as it is.
   */
  placeProcedure: (parts: FlowParts, x: number, y: number) => { sets: number[]; steps: number[] } | null;
  /** A set moved with all it holds - or several at once, none taking in what another holds on its way: a run of it in one gesture one step. */
  moveSet: (id: number | readonly number[], dx: number, dy: number, gesture?: string) => void;
  /** A set's frame sized by a side or a corner to `asked` (workflow/fitFrames `setSized`): never inside its members' room; a run of it in one gesture one step. */
  sizeSet: (id: number, side: "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw", asked: { x0: number; y0: number; x1: number; y1: number }, gesture?: string) => void;
  /**
   * Every frame its members' room, and what no set holds eased out of the
   * frames it lies over (workflow/fitFrames `framesSettled`), as the pointer
   * is let go: `down`, the document as it was when it was pressed. One edit that
   * joins the gesture's step to undo, never a step of its own after one;
   * with `inLast` it joins the last step, whatever made that.
   */
  settleFrames: (down: WorkspaceDocument, inLast?: boolean) => void;
  /** Settles frames (`settleFrames`) as each pointer is let go; the call that stops it. */
  watchFrames: () => () => void;
  /**
   * Rows of PDF `pdf`'s compounds (utils/compoundSet `compoundRows`) put in the set of its compounds, as one step: the one there is
   * (utils/compoundSetPage `compoundSetOf`), else one made with its top left at `at`, named by its PDF - each row put as the set's
   * filling puts it (`compoundsFilled`), a row it holds given its sources. The set's id; none where there is no such PDF, no row, or
   * nothing changes.
   */
  putCompounds: (pdf: number, rows: readonly CompoundRow[], at: { x: number; y: number }) => number | null;
  /** A set deleted, or several in one step - one that holds its molecules itself, on no page, which go with it, only once asked about (`askDelete`), `asked`. */
  removeSet: (id: number | readonly number[], asked?: boolean) => void;
  /**
   * Sets and steps asked to be deleted that are asked about before anything is (workflow/leaves) - by a menu, or in a selection: all of
   * that as it was when Delete was pressed (`selected`). The question asked (Workspace, workflow/deleteAsked `questionNow`) is of these,
   * whatever is selected since; what of them leaves the page meanwhile leaves the question.
   */
  askDelete: { sets: number[]; steps: number[]; selected?: SelectionHeld } | null;
  /**
   * What was asked about (`askDelete`) deleted, and the whole selection it was in, in one step - or, `go` false, all left as it is. A yes
   * is to the question as it was `shown`: where it says something else by now - a step has begun to run - nothing goes, and it still asks.
   */
  letDelete: (go: boolean, shown?: DeleteQuestion) => void;
  /**
   * A step of `kind`, done by `by` - Meno, or a plugin - put down, its
   * card's top left at (x, y), with the defaults Settings has for its kind
   * done by it; its id. Brought by a wire drawn out of a set (`from`), let
   * go at (x, y): wired from it in the same edit, and put close by the card
   * it is wired from, where the set is a step's exit's.
   */
  addStep: (kind: StepKind, by: string, x: number, y: number, from?: WireEnd, outside?: boolean) => number;
  /** A step put down from Quick Add (`addStep`) - its card in the conversation's frame it was opened in, where that has room, its exits' sets outside every one: and, where it cannot run until a value of its options is given (stepNeeds `optionsNeed`), its card opened at once to ask for it. */
  putDownStep: (kind: StepKind, by: string, x: number, y: number, from?: WireEnd) => number;
  moveStep: (id: number, x: number, y: number, gesture?: string) => void;
  /** A step's options changed - its own, the defaults left as they are - or its kind, to another who does it fills. */
  /** A Repeat made round steps (*Repeat these steps*: workflow/model `repeatAround`), the wires that crossed their edge routed through it - one undo step; its id, why it could not be made (`workflow/model` `repeatMade`), or none where there is nothing to make it round. */
  repeatSteps: (ids: readonly number[]) => number | { why: string } | null;
  updateStep: (id: number, patch: { options?: OptionValues; kind?: StepKind; bound?: Bound }) => void;
  /** The person's answers to questions a step's run left waiting (workflow/asked), each a question's key and the choice: one step of the history, however many. */
  answerQuestions: (step: number, answers: readonly { key: string; choice: string }[]) => void;
  /** A step's questions handed to a conversation, by its id, or taken back (null): what one may do, so no step of the history. */
  handQuestions: (step: number, conversation: number | null) => void;
  /** Rows to check of a set of PDFs' compounds answered on its card (workflow/rowsAsked), each by its question: one step. */
  answerRows: (set: number, answers: readonly { key: string; choice: string }[]) => void;
  /** The questions of a set's rows to check, as a step's are: handed to a conversation or taken back, answered as proposed by it - whether any was put down -, and those proposed kept or discarded. */
  handRows: (set: number, conversation: number | null) => void;
  proposeRows: (set: number, conversation: number, said: readonly { key: string; choice?: string; why?: string }[]) => boolean;
  settleRows: (set: number, how: "keep" | "discard", keys: readonly string[]) => void;
  /** What a conversation says of a step's questions put down as proposed: whether any was. */
  proposeAnswers: (step: number, conversation: number, said: readonly { key: string; choice?: string; why?: string }[]) => boolean;
  /** Proposed answers of a step kept - they are its answers then - or discarded: those of `keys`, one step of the history. */
  keepProposed: (step: number, keys: readonly string[]) => void;
  discardProposed: (step: number, keys: readonly string[]) => void;
  chooseAtom: (atom: number) => void;
  /** A step deleted, its jobs stopped; one running, or with a run the chemist keeps, only once asked about (`askDelete`), `asked`. */
  removeStep: (id: number, asked?: boolean) => void;
  /**
   * Steps back (below 0) or forward that would take away a running step - an
   * undo, a redo, or many at once from the history: held, and the question
   * deleting it asks asked first, once (`askUndo`, Workspace) - true where
   * they are held so; false where they take nothing running away, left to be
   * taken as any undo.
   */
  holdUndo: (by: number) => boolean;
  /** The undo held (`holdUndo`) let go: done - the running steps it takes away stopped first, their jobs as deleting them stops them - or, `go` false, not. */
  letUndo: (go: boolean) => void;
  /** An undo or a redo held, that would take away running steps (`holdUndo`). */
  askUndo: {
    by: number;
    /** The page they come to: found again where the page is changed while the question stands - a step came to its end. */
    to: WorkspaceDocument;
    /** The running steps they take away, by id. */
    steps: number[];
  } | null;
  /** A wire from a set into a step's input - the first that takes it, where none is named - where it may go (workflow/flow `canWire`); whether it went. */
  connect: (from: WireEnd, to: number, port?: string) => boolean;
  removeWire: (id: number) => void;
  /** A step's result set held off the page opened to be seen on it, or closed again: an edit. */
  openHeld: (id: number, open: boolean) => void;
  /** A click on a step's exit's port, no wire drawn from it: its result set, wired on, shown on the page or held off it again (`openHeld`); nothing where its exit is wired on to none. */
  exitPortClicked: (set: number) => void;
  /** The pointer come onto a step's exit's port, or gone off it (`on`): its result set's, `set` - whatever draws the port. */
  exitPortHovered: (set: number, on: boolean) => void;
  /** A step's atoms chosen on the drawing from `option`, or no longer (null): what comes into it held off the page opened first. */
  chooseAtomsFor: (step: number, option: string | null) => void;
  /**
   * A step run, and first the steps before it that need it - each step's
   * results coming in one step to undo. A step that runs a program waits
   * for its jobs; the promise is kept when the last of them has run.
   */
  runStep: (id: number) => Promise<void>;
  /** A step run, and every step after it - those that take what it gives, and those after them. */
  runFrom: (id: number) => Promise<void>;
  /** Every step on the page that has not run, or has changed, run in order - those that do not wait on one another at once. */
  runAll: () => Promise<void>;
  /** A step's jobs asked to stop: those waiting never start, those running are stopped with what they started. */
  stopStep: (id: number) => void;
  /** One of a running step's jobs asked to stop alone (*Stop this job*): recorded failed, its entries said stopped - its step goes on, bringing in what its other jobs gave. */
  stopJobAlone: (job: string) => void;
  /** Every step's jobs asked to stop. */
  stopAll: () => void;
  /** The page gone: what Meno itself was working out for its steps let go of, a Repeat making no pass after the one under way; the programs' jobs go on. */
  leaveSteps: () => void;
  /** A step's run kept, or no longer (docs/WORKFLOWS.md, *Earlier runs*): the one it shows at -1, an earlier one by its place among them - one step to undo. */
  keepRunOf: (id: number, index: number, keep: boolean) => void;
  /** An earlier run of a step shown again - its results in its result set - what it showed kept among its runs instead: one step to undo. */
  showRun: (id: number, index: number) => void;
  /** A step's logs opened in the column of texts, following its jobs while they run. */
  showStepLog: (id: number) => Promise<void>;
  /** A step's log of several jobs (`TextOf.jobs`), by its text: showing the `k`th of them. */
  showStepLogJob: (text: number, k: number) => Promise<void>;
  /** The folder of a step's last job shown where the system shows files. */
  /** A step's job's files shown - written back out first, where its folder is not on this computer: what is said of those not written back, if anything. */
  showStepFiles: (id: number) => Promise<string | null | void>;
  /** A job whose output Meno could not account for, adopted: taken as the step's result, recorded with when. */
  adoptJob: (id: number, job: string) => Promise<void>;
  /** The jobs of the steps that have any looked at: where each is, and, those that have all ended, their results brought in. */
  lookAtJobs: () => Promise<void>;
  /** Each step's jobs, as last looked at, by job id. */
  jobsSeen: Record<string, JobSeen>;
  /** Each Repeat running, by step: the pass under way, of how many where it says (until none goes again, none), and whether Stop was pressed - its tab says it; and what the exits it writes over held before its passes (`was`), which a copy of it carries (workflow/run `runsCarried`); and the steps inside whose turn in the pass is still to come (`left`). Not the document's. */
  repeatPasses: Record<number, { pass: number; of?: number; stopping?: true; left?: readonly number[]; was?: Readonly<Record<string, ExitKept | undefined>> }>;
  /** The runs of steps under way in this window (workflow/runOrder): a step of one answered meanwhile waits for it. Not the document's. */
  runsGoing: readonly RunGoing[];
  /** The steps whose jobs are being readied and asked for, one after another, by step: since when, how many there are to be - none said till its plugin has - and those asked for so far. Each says it waits, or runs once one of them does, and can be stopped. Not the document's: gone once all are asked for. */
  stepsReadying: Record<number, { since: number; total: number; jobs: readonly string[] }>;
  /** Meno's steps working in turns (Duplicates and As conformers, `runMenoInTurns`), by step: since when, and how many of their entries they have been through. Not the document's: gone once each is done. */
  menoWorking: Record<number, { since: number; done: number; total: number }>;
  /** A wire picked up off its step and let go on another's port: into that one instead, as one step. */
  rewire: (id: number, to: number, port?: string) => void;
  hoverPulse: { id: number | null; nonce: number; until: number };
  /** The atom a click again on it pulses, as a click that changes a bond pulses its band (`pulseAtom`): its ring narrower, brighter, and back. */
  atomPulse: { id: number | null; nonce: number };
  arrows: Arrow[];
  pluses: Plus[];
  fitNonce: number;
  /** The fit, by its `fitNonce`, whose middle the view keeps though it is the first the canvas comes to (`keepFit`); none, null. Not the document's. */
  fitKept: number | null;
  /** The fit asked for last by hand (`requestFit`), by its `fitNonce`; none, null. Not the document's. */
  fitByHand: number | null;
  /** The fit asked for last by a file that came onto a page with nothing on it (`fitAsOpened`), by its `fitNonce`, and where its middle was put; none, null. Not the document's. */
  openedFit: { n: number; at: { x: number; y: number } | null } | null;
  /** The atoms a put-down brought into view lately, each by when (utils/appear): the drawing grows each structure of them from its middle, till its time is up. Not the document's. */
  appeared: Appeared;
  /** What came onto the page in one step with a structure lately - arrows, "+" signs, words, what is drawn on it (utils/appear `broughtWith`): each comes into view as that structure does. Not the document's. */
  brought: Brought;
  /** The structures taken off the page lately, as they were (utils/appear `leftNow`): the drawing shrinks each to its middle till its time is up. Not the document's: the document has no part of them. */
  leaving: readonly Left<Atom, Bond>[];
  /**
   * What was just put down on the page, to be shown (utils/viewShow): the
   * view moved along to take it in, or out as little as needed - each
   * request its own number. `larger`: only where it is larger than the
   * view, as what is pasted where the pointer is.
   */
  showRequest: { box: ShowBox; n: number; larger?: true } | null;
  /** The view to show `box`, as what was just put down is shown (`showRequest`). */
  requestShow: (box: ShowBox, larger?: true) => void;
  /** The page slid on the screen by so many px, right and down where positive: a menu opened past the canvas's edge (menuAt) - or, `back`, the view gone back to where it was before menus moved it, every one of them shut (menuRoom). */
  panRequest: { dx: number; dy: number; back?: boolean; n: number } | null;
  requestPan: (dx: number, dy: number) => void;
  /** The view back where it stood before menus moved it, if it is still where they sent it (`panRequest`, menuRoom). */
  requestPanBack: () => void;
  autoFitSuspended: boolean;
  aromaticEnabled: boolean; // legacy/global
  aromaticRings: Record<string, boolean>; // per-ring enabled flags by ringKey
  /** The rings filled with a colour (`RingFills`). */
  ringFills: RingFills;
  /**
   * The atoms and bonds named given a colour - drawn in it (`which` "color"),
   * or highlighted in it - or (null) none: one step.
   */
  colourParts: (parts: { atoms: Iterable<number>; bonds: Iterable<number>; pushes?: Iterable<number> }, which: "color" | "highlight", color: string | null, gesture?: string) => void;
  /** One colour given to all a selection holds - atoms and bonds, electron arrows, words, reaction arrows, writing by hand - as one step. */
  colourTogether: (
    what: { atoms?: Iterable<number>; bonds?: Iterable<number>; pushes?: Iterable<number>; words?: readonly number[]; arrows?: readonly number[]; inks?: readonly number[]; cycles?: readonly number[] },
    color: string | null,
    gesture?: string,
  ) => void;
  /** The rings named (by key) filled with a colour, or (null) not: one step - a run of them in one `gesture` too. */
  fillRings: (keys: readonly string[], color: string | null, gesture?: string) => void;
  /** The document's own drawing style, if it has one (see useDrawingStyle). */
  docStyle: StyleChoice;
  /** The workspace's styles in 3D (document.ts `style3d`): what its molecules are drawn in. */
  docStyle3d: Workspace3D;
  /** Which page the document is (document.ts `pageId`): unset until one is opened from a file. */
  pageId?: number;
  labelEdit: {
    active: boolean;
    atomId: number | null;
    value: string;
    /** When it was begun, and with what: a double-click takes back one its first click began. */
    opened?: { at: number; value: string };
    /** Each edit its own number, given as it begins. */
    n?: number;
    /** Begun by a letter typed over the atom: its first letter grows out of the atom (LabelTyping2D). */
    grow?: boolean;
    /** Begun with what it says selected: the atom's menu's *Edit label* on a carbon drawn as a corner, or a click on the atom selected alone. */
    selectAll?: boolean;
    /**
     * Begun by a click on the atom selected alone (Atoms2D): opened quiet - a carbon drawn as a corner with a caret and no C, its
     * bonds where they are - and, left as it was, kept with no step and nothing armed for an Enter after it (`commitLabelEdit`).
     */
    quiet?: boolean;
    /**
     * Begun on the selection's atoms - a letter typed with atoms selected, wherever the pointer is: every atom it is written on,
     * the one with the caret among them (docs/EDITOR-2D.md, *Labels typed in place*). Unset, the one atom's alone.
     */
    atoms?: number[];
  };
  /**
   * How the last label edit ended: kept and changed (`kept`),
   * kept as it was (`same`), or let go (`cancelled`) - what the writing and
   * the label it had do as it goes (LabelTyping2D, Labels2D).
   */
  labelEnd: { n: number; atomId: number; how: "kept" | "same" | "cancelled" } | null;
  /**
   * A label just written, drawn as it was written until the drawing's own is
   * drawn in its place (LabelTyping2D), so that it never goes from the page
   * for a frame: its atom, its edit's number, what it says; and, written on
   * several atoms, all of them.
   */
  labelLeft: { atomId: number; n: number; text: string; atoms?: readonly number[] } | null;
  /**
   * A label just kept by Enter (`commitLabelEdit`): an Enter straight after
   * draws it out, as *Expand abbreviation* does - nothing in between, the
   * drawing and what is selected as they were when it was kept.
   */
  labelKept: { atomId: number; model: Model; sel: EditorState["sel"] } | null;
  /** The drawing's labels drawn again: a label just written no longer drawn over its own. */
  labelShown: () => void;
  moveDrag: {
    active: boolean;
    atomId: number | null;
    pointer: { x: number; y: number } | null;
    mode?: "snap" | "free";
    /** The key that holds the guides off (`holdsGuidesOff`) held now, an atom dragged: it goes as the pointer goes while it is. (A bond's: `bond.free`.) */
    keyFree?: boolean;
    /**
     * Where the dragged atom is actually previewed (after snapping), published
     * by MovePreview2D so other layers - the label, for one - can follow it.
     */
    preview?: { x: number; y: number } | null;
    /** Where that preview is on its way to - the place it snaps to, or the pointer -, published with it: what the labels beside it are set for (utils/rowsOnWay). */
    to?: { x: number; y: number } | null;
    /**
     * A bond dragged by itself (docs/EDITOR-2D.md, *A bond dragged*): `atomId`
     * is one of its atoms, previewed at `preview`, and `with` the other, laid
     * out as far from it as it is; `from`, where the pointer took the bond (on
     * the page); `shift` and `free`, Shift and the key that holds the guides
     * off (`holdsGuidesOff`), held now. None for an atom dragged.
     */
    bond?: { id: number; with: number; from: { x: number; y: number }; shift: boolean; free: boolean } | null;
    /** The rest of a projection's group, dragged by its first atom, `atomId`: laid out with it (projections/extend `carriedTo`). */
    carried?: Carried | null;
  };
  extend: {
    active: boolean;
    atomId: number | null;
    pointer: { x: number; y: number } | null;
    /** "free" once a bond stroke has paused: it follows the pointer exactly. */
    mode: "snap" | "free";
    /** The stroke being drawn: a bond or a chain, and what it has laid down. */
    stroke?: Stroke | null;
    /**
     * A chain traced with the button up - started by a click, ended by
     * another - rather than dragged: the pointer's moves lead it as they come.
     */
    tracing?: boolean;
    /**
     * Where the bond the pointer is leading ends, as ExtendPreview2D shows it
     * (after snapping, and the spring into place) - on an atom already there
     * or one of the stroke's own when it closes onto it - so the drawing can
     * lay it out there.
     */
    preview?: { x: number; y: number; atomId?: number; pathIndex?: number; position?: string } | null;
  };
  panHold: { active: boolean; pointerId: number | null };
  suppressDblClickUntil: number;
  nextId: number;
  nextArrowId: number;
  nextPlusId: number;
  addAtom: (x: number, y: number, el?: string, r?: number) => number;
  addBond: (a: number, b: number, order?: Bond["order"]) => number;
  /** New atom plus its bond to `baseId`, as one undo step. */
  addAtomBonded: (
    baseId: number,
    x: number,
    y: number,
    el?: string,
    order?: Bond["order"],
  ) => number;
  /** Two new atoms and the bond between them, as one undo step. */
  addBondedPair: (
    first: { x: number; y: number; el?: string },
    second: { x: number; y: number; el?: string },
    order?: Bond["order"],
  ) => void;
  connectAtoms: (a: number, b: number, order?: Bond["order"]) => number | null;
  /**
   * One bond out of atom `id`, where there is room (utils/geometry `newBondFrom`, `toward` the pointer), as one undo step:
   * to the atom its end falls on, where it falls on one, else to a new carbon; single, or of `order`. The atom it ends at; null where none.
   */
  bondOut: (id: number, toward: { x: number; y: number }, order?: Bond["order"]) => number | null;
  replaceDraggedAtomWith: (movingId: number, targetId: number) => void;
  /** An atom moved; `along`, atoms that go with it in the same step: the rest of a projection's group. */
  moveAtom: (id: number, x: number, y: number, along?: { id: number; x: number; y: number }[]) => void;
  /**
   * Deletes an atom and its bonds, or a bond, as one undo step; a carbon
   * left with no bonds goes too.
   */
  /** An atom's charge one up (+1) or one down (-1), as one undo step. */
  stepCharge: (id: number, step: 1 | -1) => void;
  /** Each atom's charge stepped by one, as one undo step: the selection's, by + or -. */
  stepCharges: (ids: Iterable<number>, step: 1 | -1) => void;
  /** An atom's unpaired electron given, or taken away. */
  toggleRadical: (id: number) => void;
  /** An unpaired electron given to every atom of `ids`, or taken from each, one step. */
  setRadicals: (ids: Iterable<number>, on: boolean) => void;
  /** The side the label of every atom of `ids` runs to, set by the chemist (`Atom.labelSide`), one step; null, Meno decides again. */
  setLabelSides: (ids: Iterable<number>, side: LabelSide | null) => void;
  /** The labels of the atoms `ids` set bold (`Atom.weight`), one step; null, regular again. */
  setLabelWeight: (ids: Iterable<number>, weight: LabelWeight | null) => void;
  deleteAtom: (id: number) => void;
  deleteBond: (id: number) => void;
  /**
   * A new layout for some of the structure - a clean-up - as one undo step:
   * the labels it judged drawn out first, where it draws them out
   * (`drawnOut`, document `drawnOutAsJudged`), then groups written by their
   * labels, where it writes them, then atoms moved, and wedges changed
   * where the layout needs them.
   */
  relayout: (laid: LaidAnew) => void;
  /**
   * `laid` made ready to be put on the page as it now is, in steps (utils/inTurns): the page as `relayout` leaves it, what its structures
   * state kept with it (configuration/keptAhead), and its drawing (utils/drawnAhead). Nothing of the page changes. `relayout` takes it
   * where the page is still the one it was made for. Gives that page, or nothing where it would change nothing.
   */
  relayoutAhead: (laid: LaidAnew) => Steps<WorkspaceDocument | void>;
  /**
   * The atoms the last edit drew out of an abbreviation - a run of them,
   * where the edits before it did too - which Clean-up leaves drawn out;
   * none after any other edit.
   */
  justExpanded: () => ReadonlySet<number>;
  updateBond: (id: number, patch: Partial<Bond>) => void;
  /** Bonds given a kind from a bond's menu, one step - with `stepOn`, each already of that kind one step on in its round instead; false where nothing changed. */
  setBondsKind: (ids: readonly number[], kind: import("../utils/bondKinds").BondKindName, stepOn?: boolean) => boolean;
  /**
   * The structure holding atom `at` read as a Fischer projection (utils/fischer): at each of its crosses of plain bonds on the page's
   * axes that is a stereocentre, its two level bonds made solid wedges narrow at it - one step. False where it has none.
   */
  readFischer: (at: number) => boolean;
  /** Bond `bondId` said to be in front of bond `otherId`, or behind it, where they cross; said again, taken away (chem/crossings). One step. */
  orderCrossing: (bondId: number, otherId: number, how: "front" | "behind") => void;
  /**
   * A bond key (utils/bondKinds `bondKeyPatch`) with the pointer on bond `id`: what it makes of that bond, made of it alone,
   * selected or not, as one step. False where it would change nothing.
   */
  bondKey: (id: number, key: import("../utils/bondKinds").BondKey) => boolean;
  /**
   * Clicks on bond `id`, `clicks` of them in a row (components/BondsPick2D): one turns its kind as the key 1 does - a double or
   * triple made single, a single round its wedge, hashed wedge and plain with the other end narrow; two make it double, or a
   * double's second line its next side; three, a triple.
   */
  bondClicked: (id: number, clicks: number) => void;
  /** A click's turn of a bond taken back where the drawing is still `after`, the one it made (utils/press `turnTakenBack`); false where it is not. */
  takeBackTurn: (after: unknown) => boolean;
  setBondOrder: (id: number, order: Bond["order"]) => void;
  setBondStereo: (id: number, stereo: NonNullable<Bond["stereo"]>) => void;
  setBondDoubleMode: (
    id: number,
    mode: NonNullable<Bond["doubleMode"]>,
  ) => void;
  setSel: (sel: Sel, anchor?: number | null) => void;
  /**
   * An atom clicked: selected alone at once - whatever else was selected let go - its shade spreading from it,
   * and, the second click of a double-click following, taken back, the selection as it was, its shade drawn back in
   * (`clickTakeBack`).
   */
  clickSelectAtom: (id: number) => void;
  /** The click on `id` taken back by a double-click's second (`clickSelectAtom`): false where nothing was. */
  clickTakeBack: (id: number) => boolean;
  /**
   * The atom a click selected last, when, the whole selection before it (`was`), whether
   * it was not selected then (`fresh`: its shade spreads from it, and draws
   * back in, taken back - SelectionShade2D) and whether it has been taken
   * back since.
   */
  clickShade: { atomId: number; at: number; was: SelectionHeld; fresh: boolean; back: boolean } | null;
  /**
   * A bond clicked that was not the whole selection: selected alone at once, whatever else was selected let go - and,
   * the second click of a double-click following, taken back, the selection as it was (`clickTakeBackBond`).
   */
  clickSelectBond: (id: number) => void;
  /** The click on bond `id` taken back by a double-click's second (`clickSelectBond`): false where nothing was. */
  clickTakeBackBond: (id: number) => boolean;
  /** The bond a click selected last, and the whole selection before it: what a double-click's second puts back. */
  clickBond: { bondId: number; was: SelectionHeld } | null;
  toggleAtomSel: (id: number) => void;
  toggleBondSel: (id: number) => void;
  selectPathTo: (id: number) => void;
  selectStructure: (id: number) => void;
  /** Everything on the page selected - and the marks shown (`marks`, by their keys), which the view knows. */
  selectAll: (marks?: Iterable<string>) => void;
  clearSel: () => void;
  /** The thing right-clicked, selected alone, whatever was selected let go (docs/EDITOR-2D.md, *Selecting*). */
  selectAlone: (kind: import("./slices/selectionSlice").SelectableKind, id: number) => void;
  /**
   * A long press on a thing (docs/EDITOR-2D.md, *A long press*): it with what belongs to it selected - or, all of that selected
   * already, the selection kept (utils/smartSelect). Not a step of the document.
   */
  holdSelect: (p: import("../utils/smartSelect").HeldThing) => void;
  /** A mark (by its key) selected alone, whatever was selected let go. */
  selectMarkAlone: (key: string) => void;
  /** An atom or a bond of a molecule in 3D right-clicked, by index: it selected alone, or the selection kept where it is among it. */
  selectAlone3d: (id: number, part: { atom: number } | { bond: number }) => void;
  setBoxSelect: (box: EditorState["boxSelect"]) => void;
  /** Atoms moved together - a selection dragged or turned - the moves of one gesture one undo step. */
  /**
   * Atoms moved to where they go - and `marks`, arrows and pluses, with them
   * - all of one gesture one step.
   */
  moveAtoms: (moves: { id: number; x: number; y: number }[], gesture: string, marks?: MarkPlaces) => void;
  /** An edit of the page in the step a move's gesture is (moveAtoms): one undo for both, and Escape drops both. */
  editMoving: (gesture: string, to: (d: WorkspaceDocument) => WorkspaceDocument) => void;
  /** Atoms put at the places and depths of another picture of the same solid - a chair flipped (../projections/chair) - as one undo step. */
  placeSolid: (moves: { id: number; x: number; y: number; z?: number }[], name: string) => void;
  /** Atoms with their depth, and bonds to them or from them to atoms already there, added together - a ring fused on a chair (../projections/fuse) - as one undo step. */
  addSolid: (atoms: Omit<Atom, "id">[], bonds: { a: { id: number } | { new: number }; b: { id: number } | { new: number } }[], name: string) => void;
  /** A group joined to an atom by a new bond and drawn out as its atoms and bonds - typed in Quick Add's field with the atom selected (../document `joinGroup`) - as one undo step (`GROUP_STEP`), at true size. */
  joinGroup: (atomId: number, group: GroupStructure) => void;
  /** A move's end: a mark between two bonds it has left apart - one with an atom among `atoms`, those it moved - taken away, in the move's own step (chem/crossings `crossingsApart`). */
  settleMove: (gesture: string, atoms: Iterable<number>, byHand?: boolean) => void;
  /** A move or a turn made with moveAtoms (`gesture`) let go of by Escape: taken back, nothing left to redo. */
  dropMoveAtoms: (gesture: string) => void;
  /** A drag's own run of edits, named as its slice names it (`arrow:<id>:<gesture>`, `caption:<id>:<gesture>`, a 3D move's `gesture`), taken back as the copy key turns the drag into a copy (utils/dragCopy `copyTakesOver`): nothing left to redo. */
  dropGesture: (coalesceKey: string) => void;
  /** The selection turned over, left to right or top to bottom (utils/selection). */
  turnSelectionOver: (axis: "vertical" | "horizontal") => void;
  /** The atoms `atoms` turned over, left to right or top to bottom, as a selection of them and nothing else is - the selection itself untouched: one step. */
  turnOver: (atoms: ReadonlySet<number>, axis: "vertical" | "horizontal") => void;
  /** The atoms `atoms` turned by `angle` (radians, anticlockwise) about their middle, as the turn handle turns a selection of them and nothing else (utils/turnBy): one step. */
  turnDrawn: (atoms: ReadonlySet<number>, angle: number) => void;
  /** The atoms `atoms` moved by `by`, as a drag moves a selection of them and nothing else - the arrows, "+" signs and words among them with them: one step. */
  moveDrawn: (atoms: ReadonlySet<number>, by: { x: number; y: number }) => void;
  /**
   * The atoms, bonds, arrows, "+" signs and words named deleted, as the Delete key deletes a selection of them and nothing else (document
   * `deleteDrawn`): one step. Whether it deleted any.
   */
  deleteNamed: (parts: { atoms?: Iterable<number>; bonds?: Iterable<number>; arrows?: Iterable<number>; pluses?: Iterable<number>; captions?: Iterable<number> }) => boolean;
  /**
   * A structure made as `edit` gives it, whole - its atoms kept by their ids where it keeps them, the rest new, an atom left out gone with
   * each relation an end of which went (document `structureRewritten`): a conversation's `rewrite`, one step. Whether it changed anything.
   */
  rewriteStructure: (edit: StructureEdit) => boolean;
  /** Before a turn of the selection: the depth worked out for a ring in perspective drawn with none stored on its atoms, in the turn's own step (chem/depthHeld), so that the turn keeps the compound. `with3d`: molecules in 3D are turned with it (`turnMolecules3d`), whose step it is. */
  holdRecognisedDepth: (atoms: ReadonlySet<number>, gesture: string, with3d?: boolean) => void;
  /** The selection deleted, as one undo step. */
  /** All that is selected deleted, in one step, asked about first where it holds what a Delete does not take at once (`askDelete`) - or, given `asked`, what was asked about, whatever is selected now. */
  deleteSelection: (asked?: SelectionHeld) => void;
  /** A structure from the clipboard added where it already stands, selected, as one undo step. */
  /**
   * What was copied, or read, put down - one step to undo, named `step` where it is not a paste ("Add aspirin (CID 2244)"); with
   * `gesture`, the first edit of a drag's step (moveAtoms), which the drag's frames join and Escape drops whole: a copy dragged.
   */
  pasteModel: (next: Drawn, step?: string, gesture?: string) => void;
  /**
   * A chair put down from Quick Add, its ring's middle at `at`, seen from the right (form 1); or, where the chair this put down is still as it
   * was, nothing done since, that chair turned to the view from the other side as one step - and back (docs/EDITOR-2D.md, *Projections*).
   */
  putChair: (at: { x: number; y: number }) => void;
  /**
   * A flat ring drawn as a chair (projections/fromFlat `chairFromFlat`'s atoms and bonds) as one step - "draw as chair" - where the drawing
   * reads as the same compound after it; else nothing changed and the words that say so returned (Meno's fault).
   */
  drawAsChair: (made: { atoms: Atom[]; bonds: Bond[] }) => string | null;
  /** The flat drawings a chair was drawn from given back (projections/flatAgain `flatsGivenBack`'s atoms and bonds) as one step - "draw flat". */
  giveFlatBack: (made: { atoms: Atom[]; bonds: Bond[] }) => void;
  /**
   * A Haworth ring of six (a pyranose's) put down from Quick Add, its middle at `at`; or, where the ring this put down is still as it was,
   * nothing done since, that ring made a ring of five (a furanose's) in its place as one step - and back (docs/EDITOR-2D.md, *Projections*).
   */
  putHaworth: (at: { x: number; y: number }) => void;
  setHoveredFromId: (id: number) => void;
  clearHovered: () => void;
  setHoveredArrow: (id: number | null, head?: number | null) => void;
  setHoveredPlus: (id: number | null) => void;
  clearAtomHover: () => void;
  clearBondHover: () => void;
  /** Begins a stroke out of an atom: one bond, or a chain. */
  /** A stroke from an atom: `tracing`, a chain led with the button up (see `extend.tracing`). */
  startExtend: (atomId: number, kind?: Stroke["kind"], tracing?: boolean) => void;
  /** A chain from a new atom at a point on empty space. */
  startChainAt: (x: number, y: number, tracing?: boolean) => void;
  updateExtend: (x: number, y: number) => void;
  /** A pause in the stroke: see `holdStroke`. */
  holdExtend: () => void;
  commitExtend: () => void;
  cancelExtend: () => void;
  /** A finished stroke, added as one undo step. */
  drawStroke: (
    baseId: number,
    nodes: readonly StrokeNode[],
    kind: Stroke["kind"],
  ) => void;
  /**
   * A press being held, for a long press: on an atom (its structure is
   * what it selects) or at a point of empty space (a box begins there), and
   * when it began. Null once it moves, comes up, or has been held long
   * enough.
   */
  pressHold: {
    atomId?: number;
    at?: { x: number; y: number };
    start: number;
    /** A long press on any other thing (utils/holdPress): what it would take, lit as it is held from where it was pressed, `from` (HeldGroup2D). */
    group?: { from: { x: number; y: number }; of: import("../utils/smartSelect").Group };
  } | null;
  setPressHold: (h: EditorState["pressHold"]) => void;
  /** A press come down on the page, noted: the document and the selection as they were, for `takeBackPress`. */
  notePress: () => void;
  /**
   * The press noted last taken back as if it had never been - a finger that
   * turned out to be a pinch's first: what it did to the document gone,
   * leaving nothing to redo, the selection as it was, and its gesture let
   * go. False where the document could not be put back (an undo since).
   */
  takeBackPress: () => boolean;
  /**
   * R and S, E and Z shown - or hidden - on the drawing's atoms and bonds
   * given, by id, and the molecules in 3D's, by index (all of a molecule's,
   * given none): one undo step (document `setStereoShown`).
   */
  /** Atom numbers shown on molecules in 3D, by id - on the atoms given, by index, all of them given none - and on drawn atoms, by id, or hidden: one undo step (document `setAtomNumbers`). */
  setAtomNumbers: (of: readonly { id: number; atoms?: readonly number[] }[], show: boolean, drawn?: readonly number[]) => void;
  /** The kind of number shown by every group holding the molecules in 3D and the drawn atoms given, by id (document `setAtomNumberKind`): one undo step. */
  setAtomNumberKind: (molecules: readonly number[], kind: AtomNumberKind, drawn?: readonly number[]) => void;
  /** The properties of the structures holding the drawn atoms given shown on a chip under each, or hidden: one undo step (document `setPropertiesShown`). */
  setPropertiesShown: (atoms: readonly number[], show: boolean) => void;
  setStereoShown: (of: { atoms?: readonly number[]; bonds?: readonly number[]; molecules?: readonly { id: number; atoms?: readonly number[]; bonds?: readonly number[] }[] }, show: boolean) => void;
  /**
   * Metal `metal` bound to a ring through all its atoms - one bond to a star
   * at its centre, its endpoints the ring's atoms (chem/eta) - as one edit.
   */
  bindRing: (metal: number, ring: readonly number[]) => void;
  /** A chain drawn from a new atom on empty space, as one edit. */
  drawStrokeAt: (start: { x: number; y: number }, nodes: readonly StrokeNode[]) => void;
  suppressDoubleClick: (ms?: number) => void;
  triggerHoverPulse: (bondId: number) => void;
  /** The ring of atom `id` pulsed (`atomPulse`). */
  pulseAtom: (id: number) => void;
  beginPanHold: (pointerId: number | null) => void;
  endPanHold: (pointerId?: number | null) => void;
  /**
   * The canvas at rest: nothing under the pointer, no gesture under way,
   * nothing being written, carried out of a PDF or asked over it - as it
   * is made again after it failed, the press that would have ended a
   * gesture lost with it (docs/ARCHITECTURE.md, *When a part fails*). What
   * is selected - words in a PDF too - how the molecules in 3D are turned
   * and the column stay as they are.
   */
  letGo: () => void;
  /**
   * No gesture under way any more (store/gesture): the flags a gesture
   * lost - the window left, the pointer taken - leaves, cleared. What is
   * drawn, selected or being typed stays as it is.
   */
  endGestures: () => void;
  setMoveMode: (mode: "snap" | "free") => void;
  beginMoveDrag: (
    atomId: number,
    pointer?: { x: number; y: number } | null,
  ) => void;
  updateMovePointer: (x: number, y: number) => void;
  setMoveDragPreview: (x: number, y: number, to?: { x: number; y: number }) => void;
  /** A bond dragged by itself begins (`moveDrag.bond`): the pointer took it at `from`, on the page. Nothing is moved until it is let go. */
  beginBondDrag: (bondId: number, from: { x: number; y: number }) => void;
  /** Shift, and the key that holds the guides off, as held now during a bond's drag. */
  /** The keys held during the drag of an atom or a bond alone, as they are pressed and let go: Shift (a bond's), and the one that holds the guides off. */
  setMoveKeys: (shift: boolean, free: boolean) => void;
  /**
   * The file this canvas was last saved to, which Save writes to again; none
   * until it has been saved once.
   */
  savedPath: string | null;
  /**
   * What the last save of this session kept of each of the steps' jobs, by
   * job id: what the next save keeps again, where a job's folder does not
   * give it (workflow/keptJobs `jobsToKeep`). None until it has been saved:
   * what a file opened keeps, its steps say themselves (`StepRan`'s `kept`).
   */
  jobsSaved: ReadonlyMap<string, KeptJob>;
  /**
   * What the workspace's file held, as it was opened, that could not be
   * read and was left out (utils/readNotes) - said on every save, for none
   * of it is in the file saved - and whether the file it was opened from
   * has been kept beside the first one saved over it (`kept`).
   */
  leftOnOpen: { left: LeftOut; kept: boolean } | null;
  /** What opening a workspace left out, as `leftOnOpen` keeps it; null for none. */
  markLeftOnOpen: (left: LeftOut | null) => void;
  /** The file it was opened from is kept beside the first one saved over it. */
  markLeftKept: () => void;
  /**
   * The file last opened over what the canvas held - where it is, where
   * Open said, else its name: what Save As suggests, beside it, the canvas
   * being saved nowhere since.
   */
  openedName: string | null;
  /**
   * The document has just been written to `path`: it is saved there - as
   * it was when its writing began (`written`, from `writing`), where it may
   * have changed since - with what that file keeps of its steps' jobs
   * (`jobsSaved`); none where it was opened from it.
   */
  markSavedAs: (path: string, written?: WorkspaceDocument, jobsSaved?: ReadonlyMap<string, KeptJob>) => void;
  /** The document as it is: what is about to be written, for `markSavedAs` once it is. */
  writing: () => WorkspaceDocument;
  /**
   * A file - where it is, or its name - has been opened on the canvas, as
   * what it starts with: it is saved nowhere yet, and Save asks where,
   * suggesting that name beside it.
   */
  markOpenedOver: (name: string) => void;
  setExtendPreview: (
    x: number,
    y: number,
    join?: { atomId?: number; pathIndex?: number; position?: string },
  ) => void;
  endMoveDrag: () => void;
  /** The structure a tab opens with: where its document starts, not an edit. */
  openModel: (next: Model & Pick<Drawn, "inks" | "slides" | "molecules3d" | "structureMaps">, scheme?: ImportedScheme) => void;
  /** Joins what readers reading an output as well have found to each molecule read from it (lib/calc/readings): learnt of the document, not done to it - nothing to undo. */
  joinReadings: () => void;
  /** A file opened over the canvas's contents, as one undo step. */
  replaceModel: (next: Model, scheme?: ImportedScheme) => void;
  /**
   * A workspace file opened: everything in it, as it was saved - over what
   * the canvas holds, as one step, or (`start`) as where the document starts.
   */
  openWorkspace: (ws: Workspace, start?: boolean) => void;
  /** A file dropped onto the canvas, or a SMILES beside what is drawn: added, selected, as one undo step. */
  appendModel: (next: Model, scheme?: ImportedScheme, at?: { x: number; y: number }) => void;
  /**
   * What `put` adds to the page - several files dropped or pasted, each by
   * its own action - as ONE undo step, `label`: one undo takes all of it
   * away, one redo puts all of it back. `put` does its work at once.
   */
  asOneStep: (label: string, put: () => void) => void;
  /** Clears hover, selection and gestures after the structure is replaced. */
  forgetInteraction: () => void;
  /** A reaction arrow added, pointing `angle` radians from the x axis (right), as one step; its id. */
  addArrow: (x: number, y: number, angle?: number, length?: number) => number;
  /** An arrow drawn from a point to its point, as one step; its id. */
  addArrowBetween: (from: { x: number; y: number }, to: { x: number; y: number }) => number;
  /** An arrow moved or reshaped; a run of changes in one gesture - a drag - is one step. */
  /** An arrow changed in place - an end, a head or a corner of it dragged: `wordsBy`, which of its heads each of its words goes with; `held`, one that turns, as it was taken hold of (document `updateArrow`). */
  updateArrow: (id: number, patch: Partial<Arrow>, gesture?: string, wordsBy?: ReadonlyMap<number, number | null>, held?: ArrowHeld) => void;
  /** One more head on an arrow, on a branch of its line; and one of them taken away (document `addArrowHead`, `removeArrowHead`). */
  addArrowHead: (id: number) => void;
  removeArrowHead: (id: number, head: number) => void;
  /**
   * An arrow dragged by itself: moved to `at`, its words left where they stand - over it (`links`, by word, the arrow's id) or let go
   * of it (null) - a run of them in one gesture one step (document `arrowMovedAlone`).
   */
  moveArrowAlone: (id: number, at: { x: number; y: number }, links: ReadonlyMap<number, number | null>, gesture: string) => void;
  /** Arrows given a kind, heads, dashes, a weight, corners or a colour - or theirs taken away - as one step. */
  setArrowForm: (ids: readonly number[], patch: ArrowFormPatch, gesture?: string) => void;
  /** An arrow given its reaction's atom map, or its map taken away (null), what it shows on the drawing with it - one step (chem/atomMap). */
  setAtomMap: (arrowId: number, map: ArrowAtomMap | null) => void;
  /** Maps between structures on the page added (chem/structureMaps), what they show put on the drawing and its molecules in 3D: one undo step. `cycles`: by their place, the catalytic cycle each is made on, where it is. */
  addStructureMaps: (maps: readonly ArrowAtomMap[], replacing?: readonly number[], cycles?: readonly (number | undefined)[]) => void;
  /** The structures holding these atoms made one structure of several parts (utils/joinedParts): one undo step, nothing moved. */
  joinStructures: (ids: Iterable<number>) => void;
  /** The structures of several parts holding these atoms taken apart: one undo step. */
  separateStructures: (ids: Iterable<number>) => void;
  /** The maps between structures given, by id, shown or hidden: one step. */
  showStructureMaps: (ids: readonly number[], shown: boolean) => void;
  /** Each map between structures given, by id, showing its next map: one step. */
  otherStructureMaps: (ids: readonly number[]) => void;
  /** Each complete map between structures given, by id, its Before's atoms numbered by the drawing's order (chem/atomMap `renumbered`): one step. */
  renumberStructureMaps: (ids: readonly number[]) => void;
  /** An arrow's complete atom map renumbered likewise: one step. */
  renumberAtomMap: (arrowId: number) => void;
  /** A map between structures given its conformers paired (chem/structureMaps `conformerPairs`), Before's frames and After's: one step. */
  pairStructureMap: (id: number, pairs: { before: number[]; after: number[] }) => void;
  /** An arrow's atom map shown on the drawing - its numbers and reacting centres - or taken off it, kept: one step. */
  showAtomMap: (arrowId: number, shown: boolean) => void;
  /** An arrow's next map, of those its reaction has, shown and used instead: one step. */
  otherAtomMap: (arrowId: number) => void;
  /** A "+" added, as one step; its id. */
  addPlus: (x: number, y: number) => number;
  removeArrow: (id: number) => void;
  /** A "+" moved; a run of moves in one gesture, a drag, is one step. */
  movePlus: (id: number, x: number, y: number, gesture?: string) => void;
  removePlus: (id: number) => void;
  /** What a cut takes, gone as one undo step: atoms, bonds, arrows and pluses. */
  /** What a cut took, gone: the drawn part, and the molecules in 3D by id, in one step. */
  /** `part` deleted, as a cut deletes what it copied; how many sets among it that hold their molecules themselves were left, which a copy does not carry. (`copied`: all that was copied, where a cut deletes less of it, and the page it was copied from.) */
  deleteDrawn: (part: Drawn, molecules3d?: number[], copied?: CopyTaken) => number;
  /** An abbreviation drawn out as the atoms it stands for, as one undo step. */
  expandAbbreviation: (id: number) => void;
  /**
   * Of the atoms `ids`, just labelled by typing, each whose label is an atom with an H of its own (CHOH, CHPh) and whose row lies on a bond
   * beside it, drawn as a branch (document `branchDrawnOut`), all in one undo step. The atom at the end of the first one's new bond; null for none.
   */
  drawBranchesOut: (ids: readonly number[]) => number | null;
  /** A group of atoms shown as one atom labelled `label`, holding them, as one undo step. */
  contractToAbbreviation: (ids: ReadonlySet<number>, label: string) => void;
  /**
   * What an arrow sets for itself, in place of what it had. `coalesceKey`
   * takes a run of changes to one setting - a slider dragged - as one step.
   */
  setArrowLook: (id: number, look: ArrowLook, coalesceKey?: string) => void;
  /** All on the page fitted in the view, in its middle. Asked for by the person looking (`byHand`: its key, the menu), the view always goes there eased; as what was opened is shown, a page's first is simply there. */
  requestFit: (byHand?: boolean) => void;
  /** The fit asked for last by something put on the page is one asked for by `requestFit`: for the structure of an Office document a canvas starts with, drawn anywhere on its page. (Another, the canvas's first, keeps the view's middle where all is seen there: components/FitToContent2D.) */
  keepFit: () => void;
  /** A structure's or a drawing's file has just come onto a page with nothing on it, its middle at `at` (without one, the middle of all it holds): in the middle of the view, as large as what is pasted there stands, farther out only where it does not fit (components/openingFit `openedView`). The one way for all of them: opened, dropped, handed to Meno, a tab or the element starting with it. */
  fitAsOpened: (at?: { x: number; y: number } | null) => void;
  /** The show or the fit asked for last is of what the step on top put on the page: that undone, the view goes back with it (components/viewBack). */
  viewWithStep: () => void;
  beginAutoFitSuspend: () => void;
  endAutoFitSuspend: () => void;
  findAtomNear: (
    x: number,
    y: number,
    tol?: number,
    excludeId?: number | null,
  ) => number | null;
  /** An atom's label opened to be written: as it is, or begun with `initial`, a letter typed over it. */
  beginLabelEdit: (atomId: number, initial?: string, how?: { select?: boolean; atoms?: readonly number[]; quiet?: boolean }) => void;
  setLabelEditValue: (value: string) => void;
  /** The label written kept; `typed`, what was typed for it, where it is read as something else; `byEnter`, where Enter kept it. */
  commitLabelEdit: (typed?: string, byEnter?: boolean) => void;
  /**
   * A label written on atoms, as one step, read as a label typed is read: on `ids` (the first, the
   * one it is written on), whatever is being typed or selected. True where it changed anything.
   */
  writeLabel: (ids: readonly number[], value: string, how?: { typed?: string; untouched?: boolean }) => boolean;
  /** A key pressed after a label kept by Enter: an Enter draws it out, any other key leaves it as it is. Whether there was one to answer. */
  keyAfterLabel: (enter: boolean) => boolean;
  /** A label kept by Enter no longer to be drawn out by the next: something done in between. */
  forgetLabelKept: () => void;
  /** An atom's label made what was typed for it, read as nothing else: obz, not OBz - one step. */
  labelAsTyped: (atomId: number) => void;
  cancelLabelEdit: () => void;
  setAromaticEnabled: (v: boolean) => void;
  /**
   * Gives the document its own drawing style, or the application's again
   * (undefined). Changes sharing `coalesceKey` - a drag along a slider - are
   * one undo step.
   */
  /** The workspace's drawing style set and its page converted with it, one step; with `coalesceKey`, a slider's ticks, each from the page as the drag began, coalesced. */
  setDocumentStyle: (style: StyleChoice, coalesceKey?: string) => void;
  /** A preset chosen in the Drawing style card: the style taken, its bond eased in from the old one, one step (../styleEase). */
  easeDocumentStyle: (style: StyleChoice) => void;
  /** The workspace's styles in 3D set: one step to undo - a run of a slider's in one `coalesceKey`. Its molecules go over to them, eased. */
  setDocumentStyle3d: (style3d: Workspace3D, coalesceKey?: string) => void;
  /**
   * Settings' styles taken by the workspace, asked (../SettingsStyleAsk):
   * its drawing style - its bond eased in, as a preset chosen in its card -
   * and its two looks in 3D, primary and secondary, its molecules going
   * over to them eased; either left as it is where none is given. One step.
   */
  adoptSettingsStyles: (drawing: StyleChoice | null, roles: Pick<Workspace3D, "primary" | "secondary"> | null) => void;
  toggleAromatic: () => void;
  setRingEnabled: (key: string, v: boolean) => void;
  toggleRing: (key: string) => void;
};
