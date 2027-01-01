import "./fonts";
import { allylCurve } from "./allylArc";
import { ARIAL } from "./arial";
import { bracketLine, END_CLEAR, groupBrackets, lastBracket, UNIT_HALF, UNIT_HALF_MOST } from "./brackets";
import { segmentsCross } from "../layout/geometry";
import { isHeavy, labelFont, letterPlaces, runWeight, THICKENED, weightSet, type Cut as LetterCut, type LabelFont } from "./labelFonts";
import { doubleBondSides } from "./doubleSides";
import {
  chargeText,
  implicitHydrogens,
  setValenceOrder,
  valenceOrder,
  type AtomChem,
  type BondChem,
  type SgroupMark,
  type StereoGroup,
} from "./molecule";
import { abbreviationOf, chargeCircled, circledRuns, italicUnits, labelRuns, labelUnits, namesRingFirst, raisedCharge, readsAsNothing, readsAsResidue, reversedUnits, unitRuns, wholeLetters } from "./abbreviations";
import { chargeWritten, ionsSpaced } from "./chargeWritten";
import { chargedEnd, ionsFromBond, minusBeyond, pieceBetween, readsFromFirst } from "./labelOnBonds";
import { unitsAtBond } from "./ligandsNotStated";
import { ELEMENTS } from "./elements";
import { NOMINAL_BOND_LENGTH } from "./acs";
import { countNearer } from "./countGap";
import { insidePolygon } from "../layout/geometry";
import { metal, notMetal } from "./perception/elements";
import { faceOnValence } from "./perception/faceOn";
import { chargedBrackets } from "./formula";
import { lentMore } from "./perception/hydrogens";
import { plainPairs } from "./perception/plainPair";
import { readUnits } from "./abbreviations";
import { hydrogensAfter, raisedRuns, rNumbersIn, writtenWay } from "./rNumbers";
import { symbolsAsGroups } from "./labelVariables";
import { factsOf } from "./perception/facts";
import { runsOf } from "./perception/stereo/runs";
import { groupsAlike, identity, type IdentityInput } from "./identity";
import { greatest, least, pushAll } from "./lists";
import { bondingPairs, isQuadruple, ofTheStructure } from "./perception/graph";
import { groupDepths, readStereo, type DrawnAtom, type DrawnBond } from "../layout/drawn";
import { clearRowSide, isName, LABEL_SIDE_CLEAR_DEG, LABEL_SIDES, namesLaid, rowClearer, type LabelSide } from "../layout/names";
import { embeddedFonts, noteText, type TextUse } from "./svgFonts";
import { outlinedRun } from "./svgOutlines";
import { losesSpaces, svgPieces } from "./svgPieces";
import * as ownMath from "../ownMath";

export { implicitHydrogens };

/** An atom as the drawing takes it: its chemistry (./molecule), and where it is. */
export type Atom = AtomChem & {
  id: number;
  x: number;
  y: number;
  /**
   * How near the atom is to the viewer, where the structure is drawn in
   * perspective (a cage): a bond passing behind another is broken where it
   * crosses it.
   */
  z?: number;
  /**
   * Its symbol drawn, whatever it is: a carbon between two double bonds (an
   * allene's, a ketene's, a carbodiimide's middle), which a straight line
   * through it would hide (`cumulatedShown`).
   */
  shown?: boolean;
  /**
   * Where its charge - and a radical's dots - was put by hand: their middle,
   * from the atom, in ems of the labels' size. Unset, where the drawing
   * puts them: after the label, or beside it, or beside a bare vertex.
   */
  chargeAt?: Vec2;
  /**
   * Its charge written elsewhere - at the upper right of the brackets round its structure (the page's *Brackets*) - and so not at
   * the atom: counted as ever, its hydrogens by it, but not drawn.
   */
  chargeAside?: true;
  /**
   * Which way its label reads from it where its one bond is upright, so that it could be read either way: leftward (HO, HOH2C) or
   * rightward (OH, CH2OH) - put so where the other way would run into the drawing (a Haworth ring's labels: the editor's
   * projections/haworthLabels). An element's label with H, put so by the layout where a bond would run through it as its bonds
   * set its H, or another label into it (lib/layout/engine `readClear`): its H on the row on that side - NH, or HN; OH, or HO - or over or
   * under it. Drawn where that side is free
   * (`labelSidesFree`), as a side set by hand is, under it; unset, or not free, its bonds decide.
   */
  reads?: LabelSide;
  /**
   * The side its label runs to, where the chemist set it: to the left (HO, MeO, HOH2C) or the right (OH, OMe, CH2OH) - an
   * element's H before or after its symbol, a name read outward to the left or set as typed - or, an element's H and the group of
   * an atom written with what it carries between its bonds (NMOM, NBoc: `groupSides`), on a line above or below its symbol. Over the
   * bonds and over `reads`. Unset, they decide.
   */
  labelSide?: LabelSide;
  /**
   * How the label of an atom written with what it carries is set meanwhile, in place of what the bonds beside it say: on its way from one
   * drawing to another, over which it changes once (components/DrawnLayout). A side set by hand stands over it. Unset, they decide.
   */
  rows?: LabelRows;
  /** The colour its label is drawn in - its charge with it - where it is given one (as CSS: "#d55e00"). */
  color?: string;
  /** The colour it is highlighted in, behind the drawing, where it is: drawn in it exactly. */
  highlight?: string;
  /** Its label - its charge with it - set bold, for emphasis, or regular: a look, no chemistry. Unset, as the style sets labels (`LayoutOptions.labelWeight`). */
  weight?: LabelWeight;
  /** How large its structure is shown: laid out in the style so many times over (layoutStructures `magnifiedOptions`). Unset, 1. */
  magnified?: number;
  /** Laid out apart from what is near it, with those of the same number alone (layoutStructures): its structure drawn by a strength of its own for now, coming into view or leaving. */
  apart?: number;
  /**
   * A label being written over it, or just kept or let go (the canvas's
   * LabelTyping2D): what its bonds stop short of, on its way there.
   * Unset, its label as drawn.
   */
  writing?: Writing;
};
/** How the label of an atom written with what it carries - CHPh, NBoc - is set: on a row, or the rest of it on a line over or under its symbol. */
export type LabelRows = "row" | "above" | "below";
/**
 * What an atom's bonds stop short of while a label is written over it:
 * `items`, the letters as they are written there, about the atom - or,
 * none given, its label as drawn - `k` of the way (0 to 1) from what they
 * stopped short of before (`was`; none, the atom itself). Where `hidden`,
 * no label is drawn for it: the writing draws its own.
 */
export type Writing = { items?: readonly TextItem[]; k: number; was?: Writing; hidden?: boolean };
export type Bond = BondChem & {
  a1: number;
  a2: number;
  order: 1 | 2 | 3;
  /** A single bond's wedge, hash or wave; a double bond's "either": cis or trans not known. */
  stereo?: "up" | "down" | "wavy" | "either" | "none";
  // Double-bond offset layout modes
  doubleMode?: "auto" | "center" | "left" | "right";
  /**
   * The atom (`a1` or `a2`) a wedge is narrow at: a stereo wedge's centre, a
   * perspective wedge's far end. None given, the end with more bonds (`a1`
   * on a tie).
   */
  narrow?: number;
  /**
   * How a single bond with no stereo is drawn: as a plain line (the
   * default), as a bold bar, as hashes across it, or dashed along it.
   */
  display?: BondDisplay;
  /** A dative bond, drawn as an arrow from `a1`, the donor, to `a2`. */
  dative?: boolean;
  /** The colour it is drawn in, where it is given one (as CSS). */
  color?: string;
  /** The colour it is highlighted in, behind the drawing (`Atom.highlight`). */
  highlight?: string;
  /** Its id in the drawing, where the drawing gives one: what another bond's `behind` names it by. */
  id?: number;
  /**
   * The bonds (by `id`) it passes behind where they cross, said by the chemist or laid by Clean-up: it is drawn broken there where the four
   * atoms of the two do not all carry a depth (`brokenBehind`). A look.
   */
  behind?: number[];
  /**
   * Its line stops closer to the label at its end than a bond does - `LABEL_MARGIN_CLOSE` of the style's label clearance, not all of
   * it: a group's bond inside a Haworth ring's picture, so that its stem shows as long as the figures draw it (the editor's
   * projections/haworthLabels). Unset, the style's clearance.
   */
  close?: boolean;
  /**
   * How far open each of those gaps is, 0 to 1, by the front bond's `id`, where one is opening or closing (the page eases it, never at once);
   * fully open where not given.
   */
  behindShare?: Record<number, number>;
};
export type Vec2 = { x: number; y: number };

/**
 * How a bond is drawn where it says nothing of stereochemistry. "wedge" is
 * a ring's bond in perspective running toward the viewer, narrow at its far
 * end (as a stereo wedge is narrow at its centre: `narrow`); on a
 * double bond it, or "bold", takes the place of the line the second one is
 * drawn beside.
 */
export type BondDisplay = "plain" | "bold" | "hashed" | "dashed" | "wedge";

/**
 * How a bond is actually drawn: stereo first, then a single bond's display,
 * then as a dative arrow; a double or triple bond is always its lines.
 */
export function bondKind(
  b: Bond,
): "wedge" | "hashedWedge" | "wavy" | "bold" | "hashed" | "dashed" | "dotted" | "dative" | "lines" {
  // A hydrogen bond is a partial bond, dotted (IUPAC GR-1.8)
  if (b.hydrogen) return "dotted";
  // A bond to a pi system's centre, plain (GR-1.7), whatever its type
  if (b.endpoints?.length) return "lines";
  if (b.stereo === "up") return "wedge";
  if (b.stereo === "down") return "hashedWedge";
  if (b.stereo === "wavy") return "wavy";
  if (b.order !== 1) return "lines";
  if (b.display === "bold" || b.display === "hashed" || b.display === "dashed") {
    return b.display;
  }
  if (b.display === "wedge") return "wedge";
  return b.dative ? "dative" : "lines";
}

export type LayoutOptions = {
  lineWidthPx: number;
  doubleOffsetPx: number;
  tripleOffsetPx: number;
  wedgeWidthPx: number;
  /** Least distance between the hashes of a hashed wedge, centre to centre. */
  hashSpacingPx: number;
  /** The fewest hashes a short hashed bond or wedge is drawn with, where the style asks (`FEWEST_HASHES`); unset, as the spacing gives. */
  fewestHashes?: number;
  /** A hashed wedge's widest hash stops short of a bare atom at its wide end, by a hash's clear gap; unset, it reaches the atom. */
  hashedWedgeShort?: boolean;
  /**
   * A bold bond's width, and the length of a hashed bond's hashes. Left
   * unset, two thirds of a wedge's broad end.
   */
  boldWidthPx?: number;
  /**
   * How far the first hash sits from an unlabelled atom the hashes start at.
   * Left unset, one hash spacing.
   */
  hashFirstGapPx?: number;
  /** A dashed bond's dashes, and the least gap between them. */
  dashLengthPx?: number;
  dashGapPx?: number;
  /** The head of a dative bond's arrow: how long, and how wide at its base. */
  dativeHeadLengthPx?: number;
  dativeHeadWidthPx?: number;
  /** How far a wavy bond swings either side of its line. */
  wavyAmpPx: number;
  /** One whole wave of a wavy bond: a turn to either side. */
  wavyPeriodPx: number;
  /** How long a point is, in the same units: what words on the page given a size of their own in points are set at (lib/chem/captions `wordsFontPx`). */
  pointPx?: number;
  fontPx: number;
  /** The weight labels are set in, and words on the page with no typeface of their own, as CSS numbers weights: see `LabelSet.labelWeight`. */
  labelWeight?: number;
  /**
   * How far a bond stops short of a label's letters. Left unset, it is 16%
   * of the font size - ACS 1996's 1.6 pt at 10 pt.
   */
  labelMarginPx?: number;
  /** The typeface labels are set in; Arial when unset. */
  fontFamily?: string;
  /**
   * Runs set bold or italic measured by the typeface's own bold and italic,
   * once their files have been read (./labelFonts `registerCut`): as the
   * page and a picture set them. Unset, by its upright letters, whatever has
   * been read: what a clean-up goes by, the same every time.
   */
  ownCuts?: boolean;
  /** How a label is set, as fractions of its font size; ACS 1996's when unset. */
  labelSet?: LabelSet;
  /** The colours bonds and labels are drawn in, as CSS; black when unset. */
  bondColor?: string;
  labelColor?: string;
  /**
   * The rules the drawing decides by, each left unset for ACS 1996's own:
   * see the matching settings in style.ts for what each means.
   */
  hydrogenBandDeg?: number;
  symbolCentringDeg?: number;
  labelShareMax?: number;
  doubleSideThreshold?: number;
  doubleCrowdingDeg?: number;
  innerLineMaxShortening?: number;
  centredJoinMinDeg?: number;
  wedgeCutMaxDeg?: number;
  wedgeCornerReach?: number;
  aromaticCircleSize?: number;
  paddingPx: number;
  showCarbonLabels: boolean;
  /** A charge of one drawn circled (⊕, ⊖) rather than as a plain sign; unset, circled. */
  circleCharges?: boolean;
  /** A charged carbon, or one with an unpaired electron, drawn with its C; unset, as a bare vertex, the charge beside it. */
  showChargedCarbons?: boolean;
  /** R, S, E and Z written in parentheses, (R), rather than plainly; unset, plainly. */
  stereoParentheses?: boolean;
  /** How far R or S stands off its atom, to its nearest letter, as a fraction of the font size; unset, half a capital's height (0.35). */
  stereoGap?: number;
  /** Draw the hydrogens a labelled atom carries, e.g. OH, NH2. Default: on. */
  showImplicitHydrogens?: boolean;
  /**
   * How bonds meet. "round" (the default) rounds the corners of a wedge and
   * fills the join where bonds meet with a round cap; "sharp" leaves the
   * wedge's corners as they are cut and mitres the join instead.
   */
  joinStyle?: "round" | "sharp";
  units?: "px" | "world";
  /** The least a line is laid out at, in pixels at the zoom it is laid out for: never under half a pixel (`leastLinePx`). */
  minLinePx?: number;
  /**
   * The view draws a line thinner than one of its device pixels itself (a
   * device pixel wide and as much fainter): no least width is laid out, and
   * every line is as wide as the drawing makes it at any zoom.
   */
  thinDrawn?: boolean;
  // boolean: all rings ON, undefined/false: OFF
  // { enabled: Set<string> }: enable only rings with ringKey (ascending concat of 6 atom ids)
  aromaticCircle?: boolean | { enabled: Set<string> };
  /**
   * The rings filled with a colour, behind the drawing: the colour (as CSS)
   * by the ring's key - its atoms' ids, ascending, joined by "-" - drawn in
   * it exactly.
   */
  ringFills?: Readonly<Record<string, string>>;
};

export type LineSeg = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  widthPx: number;
  /** Its colour, where it is not the bonds' (as CSS). */
  color?: string;
};
export type Poly = { points: Vec2[]; color?: string };
/**
 * A stroked curve: cubic Bezier segments end to end, its points the start
 * then three for each segment (two controls and an end) - as EMF's
 * PolyBezier takes them - its width in the drawing's units, its ends round
 * or flat. A picture draws it as the curve it is, smooth however far it is
 * enlarged (an electron-pushing arrow's line).
 */
export type Curve = { points: Vec2[]; width: number; round?: boolean; color?: string };
/** What is drawn behind the drawing, filled flat, its edge sharp: a ring's fill, a part's highlight. */
export type Under = { points: Vec2[]; color: string };
/**
 * A shape on the page as a picture draws it, under everything of the
 * drawing (lib/chem/shapes): its fill, and its line - whole or in dashes,
 * each `width` wide in the layout's units, its corners mitred. Where it
 * curves - an ellipse, a rounded corner - and its line is whole, the line
 * is that curve (`curve`: cubic Bezier segments end to end, closed where it
 * began, as EMF's PolyBezier takes them), and so is the fill's edge
 * (`fill.curve`, its `points` the same edge in fine steps for a picture
 * that fills polygons): smooth however far the picture is enlarged.
 */
/** Writing by hand as a picture draws it: each stroke's outline, filled in its colour - a marker's see-through (`opacity`) and under the drawing, a pen's over everything (`over`). */
export type InkMark = { points: Vec2[]; color: string; opacity?: number; over: boolean };
export type ShapeMark = {
  fill?: { points: Vec2[]; color: string; curve?: Vec2[] };
  lines: { points: Vec2[]; closed: boolean; width: number; color: string }[];
  curve?: { points: Vec2[]; width: number; color: string };
};
/** Where a line of the drawing runs into another's end, and which way it leaves that point. */
export type Meet = { at: Vec2; dir: Vec2 };
/** A corner within one stroke - a wavy bond's - and the ways its two pieces leave it. */
export type Bend = { at: Vec2; dirs: Vec2[] };
/**
 * What one bond draws, and where its lines need finishing off: `ends` are
 * line ends nothing else meets, `meets` the points where its lines run into
 * a neighbour's, `bends` the corners along a wavy bond. The drawing rounds
 * them all or squares them all, never some of each.
 */
export type BondPrimitives = {
  lines: LineSeg[];
  polys: Poly[];
  meets?: Meet[];
  ends?: Vec2[];
  bends?: Bend[];
};
/**
 * A piece of a label: `sub` marks a subscript such as the 2 in NH2, `sup` a
 * superscript - a charge of two or more, an isotope's mass number. A `mark`
 * is drawn rather than set in type, where a superscript would go: a charge
 * of one in its circle (its `text` the sign), a radical's dot or dots.
 */
export type TextRun = {
  text: string;
  sub?: boolean;
  sup?: boolean;
  mark?: "charge" | "radical";
  /**
   * A superscript that is part of the label itself - an Rgroup's number,
   * the 2- of SO42- - which bonds stop short of as of the rest, where a charge is moved clear
   * of them instead.
   */
  part?: boolean;
  /** Set in italics: the t of t-Bu, the p of p-Ts (IUPAC's Table II). */
  italic?: boolean;
  /** Set bold, as words on the page are marked (lib/chem/captions `WordsMark`), or a label to stand out: in which of its typeface's weights, lib/chem/labelFonts `runWeight` says. */
  bold?: boolean;
  /** The weight it is drawn in, whatever the style's and `bold` say. */
  weight?: number;
  /** Its colour, where it is not the text's (as #rrggbb): words on the page marked so. */
  color?: string;
  /** Set in a typeface of its own, by its name, where it is not the label's: words on the page marked so. */
  family?: string;
};

/**
 * How a label is set, as fractions of its font size (ACS 1996): its baseline
 * sits `BASELINE_DROP` below the atom, and a subscript is `SUB_SCALE` the
 * size, its baseline `SUB_DROP` below the label's.
 */
export const BASELINE_DROP = 0.4;
export const SUB_SCALE = 0.75;
export const SUB_DROP = 0.225;

/**
 * How far below its atom a capital's middle sits, in ems: where ACS 1996's
 * baseline puts an Arial capital's. Set by it, a capital of any typeface
 * sits on its atom as an Arial one does.
 */
export const CAP_MIDDLE_DROP =
  BASELINE_DROP - ARIAL.capHeight / ARIAL.unitsPerEm / 2;

/** The baseline that sets a capital `capHeight` ems tall on its atom as ACS 1996 sets Arial's. */
export function automaticBaseline(capHeight: number): number {
  return capHeight / 2 + CAP_MIDDLE_DROP;
}
/** How far apart the lines of a stacked label are, baseline to baseline. */
export const STACK_SPACING = 0.857;

/**
 * How far above the label's baseline a superscript's sits, in ems: a
 * charge's sign level with the top of a capital, as a formula has it.
 */
export const SUP_RISE = 0.42;
/** How wide a mark - a charge in its circle, a radical's dot - is set, in the superscript's ems. */
export const MARK_WIDTH = 0.82;
/** The circle round a charge of one, as a share of the superscript's em. */
export const MARK_RADIUS = 0.34;
/** How far above its baseline a mark's middle is, in the superscript's ems: where a plus sign's is. */
export const MARK_MIDDLE = 0.36;

/** How a label is set, as fractions of its font size, and in what. */
export type LabelSet = {
  /** Below the atom, in ems; unset, as `automaticBaseline` has it for the typeface. */
  baseline?: number;
  subscriptSize: number;
  subscriptDrop: number;
  /** Above the baseline, in ems; unset, `SUP_RISE`. */
  superscriptRise?: number;
  stackSpacing: number;
  fontFamily?: string;
  /** The weight its letters are set in, as CSS numbers weights, regular (400) when unset: of its typeface's the nearest to it, and heavier for what is set bold (lib/chem/labelFonts `weightSet`). Not of words in a typeface of their own (`inTypeface`). */
  labelWeight?: number;
  /** Its bold and italic runs measured by the typeface's own bold and italic: see `LayoutOptions`. */
  ownCuts?: boolean;
};

/** ACS 1996's way of setting a label. */
export const ACS_LABEL_SET: LabelSet = {
  baseline: BASELINE_DROP,
  subscriptSize: SUB_SCALE,
  subscriptDrop: SUB_DROP,
  stackSpacing: STACK_SPACING,
  fontFamily: "Arial",
};

/** How labels are set under these options. */
export function labelSetOf(opts: Pick<LayoutOptions, "labelSet" | "fontFamily" | "labelWeight" | "ownCuts">): LabelSet {
  return {
    ...(opts.labelSet ?? ACS_LABEL_SET),
    fontFamily: opts.labelSet?.fontFamily ?? opts.fontFamily ?? "Arial",
    ...(opts.labelWeight ? { labelWeight: opts.labelWeight } : {}),
    ...(opts.ownCuts ? { ownCuts: true } : {}),
  };
}

export type TextItem = {
  x: number;
  y: number;
  /** The whole label as plain text (subscripts inline), for simple consumers. */
  text: string;
  /** Its size, on the page and in every picture of it (`textSize`): the labels', or its own - a note's beside an atom, that of words given one. */
  fontPx: number;
  /** The label split into runs, so subscripts can be drawn smaller. */
  runs?: TextRun[];
  /**
   * Which run sits on the atom: the element symbol, so that OH hangs to the
   * right of the atom and HO to its left.
   */
  anchorRun?: number;
  /**
   * The runs after the symbol set on a line of their own, below it or above
   * it: CH2 between two bonds rising either side has its H2 underneath.
   */
  stack?: "below" | "above";
  /** A row that lies on a bond beside it and stays one, as an atom written with its own H is never set on two lines (CHOH: `carriedPastH`). */
  overBond?: true;
  /**
   * The whole symbol centred on the atom rather than its first letter: an Si
   * between bonds leaving straight out to either side sits square between
   * them.
   */
  centreSymbol?: boolean;
  /** The atom this label belongs to, by index. */
  atom?: number;
  /**
   * Not a label but a charge or a radical's dots set beside a carbon drawn
   * without one: centred on (x, y) as a whole, and at the middle of a
   * superscript rather than on a baseline.
   */
  beside?: boolean;
  /** Set beside: the atom, by index, whose charge it is. */
  markOf?: number;
  /** Written of a group of atoms (an S-group), no label of one - what stands at its bracket, n or ht, or its data: the group, by its id, and the first made of its atoms, by index. */
  by?: { group: number; atom: number };
  /**
   * What is said of an atom, a bond or a whole structure, beside it - a number, inv, and1, a bond's topology, and enantiomer -: of which of
   * them, by index the atom, the bond's two, or the structure's first made. What draws it knows it again by that in the next layout,
   * whatever place it has in the list.
   */
  about?: { what: "atom" | "bond" | "structure"; atom: number; to?: number };
  /**
   * Two electrons of its atom's own, and where they go round its symbol: a triplet's two unpaired electrons on two opposite sides, well
   * apart - above and below, or left and right where a bond or its H are in the way (Brecher 2008, GR-5.3: two dots next to each other stand
   * for a lone pair); a singlet's pair - a lone pair in GR-5.2's sense - two dots together on one side, square above, below, left or right of
   * the symbol and parallel to that side. The sides are those its bonds, its H and a charge set beside it leave free.
   */
  twoElectrons?: { kind: "triplet" | "singlet"; sides: readonly ("up" | "down" | "left" | "right")[] };
  /** Its colour, where it is not the labels' (as CSS). */
  color?: string;
  /** How strongly it is drawn on the page while it comes or goes there by itself, a word gone to an arrow's other side: none, whole. In no picture. */
  opacity?: number;
  /** Of its runs, by their places among them, those drawn: its letters come and go by themselves on the page as it becomes another label (workspace utils/labelRuns). In no picture. */
  only?: readonly number[];
  /**
   * Set in a typeface of its own, by name, in pictures too, not the
   * labels': words on the page given one (docs/EDITOR-2D.md, *Text*).
   */
  family?: string;
  /**
   * A ground of this colour round its letters, as the canvas sets R and S on
   * a molecule in 3D against the balls under them (StereoInk3D's halo).
   */
  halo?: string;
  /**
   * What it is a part of, where words on the page are set as several texts -
   * a line each, or a spread line's words: the whole of them, and where in
   * them it begins, in code units. A metafile tells by it the typeface of
   * letters its own has not, the same from line to line (./emf). Set only
   * for words that may have such letters.
   */
  among?: { text: string; at: number };
};

/** Whether two sets of texts are drawn alike: the same letters, set the same way, in the same places. */
export function sameTexts(a: readonly TextItem[], b: readonly TextItem[]): boolean {
  return a === b || (a.length === b.length && JSON.stringify(a) === JSON.stringify(b));
}

/** How far a label's ink reaches from its atom: left, right, up and down. */
export type LabelBox = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};
/**
 * A run of a label as it is set: where its pen starts, the baseline it sits
 * on (y up, as the drawing is) and its font size.
 */
export type PlacedRun = {
  text: string;
  sub: boolean;
  /** In italics: see `TextRun`. */
  italic?: boolean;
  /** Bold, in a colour and in a typeface of its own: see `TextRun`. */
  bold?: boolean;
  /** The weight its letters are drawn in, where it is neither the typeface's regular one nor the bold `bold` says. */
  weight?: number;
  color?: string;
  family?: string;
  /** Drawn, not set in type: see `TextRun`. */
  mark?: "charge" | "radical";
  x: number;
  y: number;
  size: number;
};
/**
 * A ring's circle: round, or - a ring seen in perspective - an ellipse,
 * `r` its long half-axis along `angle` and `squash` its short one's share
 * of that. `arc`: the part of it drawn, where a label is in its way
 * (`clearOfLetters`), from one angle to a larger, as `circlePoints` counts
 * them - from the long half-axis on, on the circle the ellipse is a squashed
 * one of. `times`: how many times over its structure is drawn magnified (`Atom.magnified`), and so how much wider than the style's its
 * line is, as its bonds' are; unset, once.
 */
export type Circle = { c: Vec2; r: number; key?: string; squash?: number; angle?: number; color?: string; arc?: readonly [number, number]; times?: number };

/** The points round a circle or an ellipse, `n` of them, closed - or along the part of it drawn, from its one end to its other. */
export function circlePoints(c: Circle, n = 64): Vec2[] {
  const out: Vec2[] = [];
  const on = circleAt(c);
  const [from, to] = c.arc ?? [0, Math.PI * 2];
  for (let k = 0; k <= n; k++) out.push(on(from + (k / n) * (to - from)));
  return out;
}

/** The point of a circle or an ellipse at each angle, as `Circle.arc` counts them. */
export function circleAt(c: Circle): (t: number) => Vec2 {
  const cos = ownMath.cos(c.angle ?? 0);
  const sin = ownMath.sin(c.angle ?? 0);
  return (t) => {
    const u = ownMath.cos(t) * c.r;
    const v = ownMath.sin(t) * c.r * (c.squash ?? 1);
    return { x: c.c.x + u * cos - v * sin, y: c.c.y + u * sin + v * cos };
  };
}

/** A circle of the structure `a` is of, its line as wide as that structure's bonds are drawn. */
const magnifiedLine = (c: Circle, a: Atom | undefined): Circle => ((a?.magnified ?? 1) === 1 ? c : { ...c, times: a!.magnified });

/** The part of a circle or an ellipse drawn, as cubic Bezier segments end to end (`Curve.points`), none more than an eighth of the way round. */
function arcCurve(c: Circle): Vec2[] {
  const [from, to] = c.arc ?? [0, Math.PI * 2];
  const n = Math.max(1, Math.ceil((to - from) / (Math.PI / 4) - 1e-9));
  const step = (to - from) / n;
  const k = (4 / 3) * (ownMath.sin(step / 4) / ownMath.cos(step / 4));
  const on = circleAt(c);
  const out = [on(from)];
  for (let i = 0; i < n; i++) {
    const [a, b] = [from + i * step, from + (i + 1) * step];
    // (a control lies along the line's way at its end: the way at an angle is the place a quarter round from it, from the middle)
    const way = (t: number) => vsub(on(t + Math.PI / 2), c.c);
    const [p, q] = [on(a), on(b)];
    out.push({ x: p.x + k * way(a).x, y: p.y + k * way(a).y }, { x: q.x - k * way(b).x, y: q.y - k * way(b).y }, q);
  }
  return out;
}

/** How far `p` is from a letter's convex outline `hull`, in order round: 0 within it. */
function offLetter(p: Vec2, hull: readonly Vec2[]): number {
  if (aroundOrigin(hull.map((q) => vsub(q, p)))) return 0;
  let least = Infinity;
  hull.forEach((q, i) => {
    const e = vsub(hull[(i + 1) % hull.length], q);
    const d = vsub(p, q);
    const t = Math.min(1, Math.max(0, vdot(d, e) / (vdot(e, e) || 1)));
    least = Math.min(least, ownMath.hypot(d.x - t * e.x, d.y - t * e.y));
  });
  return least;
}

/** How many places round a ring's circle are looked at for a letter in its way. */
const ROUND_LOOKS = 180;

/**
 * A ring's circle stopped short of the letters in its way, as a bond is:
 * what of it lies `room` or more from each of `letters` (their outlines) -
 * itself where all of it does, a part for each stretch that does where not,
 * none shorter than `room`.
 */
export function clearOfLetters(c: Circle, letters: readonly (readonly Vec2[])[], room: number): Circle[] {
  const on = circleAt(c);
  const free = (t: number) => letters.every((h) => offLetter(on(t), h) >= room);
  const step = (2 * Math.PI) / ROUND_LOOKS;
  const looks = Array.from({ length: ROUND_LOOKS }, (_, k) => free(k * step));
  const stopped = looks.indexOf(false);
  if (stopped < 0) return [c];
  /** The angle at which the line is free no longer, or first is, between a look and the next. */
  const edge = (k: number) => {
    let [lo, hi] = [k * step, (k + 1) * step];
    const was = free(lo);
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (free(mid) === was) lo = mid;
      else hi = mid;
    }
    return was ? lo : hi;
  };
  const out: Circle[] = [];
  let from: number | null = null;
  for (let k = stopped; k < stopped + ROUND_LOOKS; k++) {
    const [here, next] = [looks[k % ROUND_LOOKS], looks[(k + 1) % ROUND_LOOKS]];
    if (!here && next) from = edge(k);
    if (here && !next && from != null) {
      const part: Circle = { ...c, arc: [from, edge(k)] };
      const pts = circlePoints(part, 16);
      if (pts.slice(1).reduce((l, p, i) => l + ownMath.hypot(p.x - pts[i].x, p.y - pts[i].y), 0) >= room) out.push(part);
    }
  }
  return out;
}

/**
 * The rings bound face-on to a metal through all their atoms - Cp, an
 * arene, at a haptic bond's end - each as its atoms' indices, where they
 * make a ring by bonds of their own.
 */
export function hapticRings(atoms: readonly Atom[], bonds: readonly Bond[]): number[][] {
  const out: number[][] = [];
  // (most drawings have none)
  if (!bonds.some((b) => (b.endpoints?.length ?? 0) >= 3 && b.attach !== "any")) return out;
  const indexOf = new Map(atoms.map((a, i) => [a.id, i]));
  for (const b of bonds) {
    if ((b.endpoints?.length ?? 0) < 3 || b.attach === "any") continue;
    const ring = b.endpoints!.map((id) => indexOf.get(id)).filter((i): i is number => i != null);
    const inside = new Set(ring);
    const own = bonds.filter((e) => !e.endpoints?.length && ofTheStructure(e) && inside.has(e.a1) && inside.has(e.a2));
    const degree = new Map<number, number>();
    for (const e of own) for (const i of [e.a1, e.a2]) degree.set(i, (degree.get(i) ?? 0) + 1);
    if (ring.length === inside.size && own.length === ring.length && ring.every((i) => degree.get(i) === 2)) {
      if (!out.some((r) => r.length === ring.length && r.every((i) => inside.has(i)))) out.push(ring);
    }
  }
  return out;
}

/**
 * The atoms as the drawing shows their charges: a ring bound face-on to a
 * metal is drawn with its circle (`buildAllPrimitives`), and a charge its
 * carbons carry - a cyclopentadienide's - is the circle's, not drawn; the
 * metal it is bound to is shown with that much less, so that ferrocene,
 * Fe²⁺ and two Cp⁻ as written, is drawn as it is written by chemists, with
 * none. So is an unpaired electron of the ring's (Cp* as a neutral ligand),
 * or of any pi system bound so (an η³-allyl's). A valence that states the
 * hydrogens of a carbon bound so (the odd one of a five-ring: two bonds, one
 * hydrogen) writes no CH there, where nothing else has its symbol drawn.
 */
/**
 * The atoms, a carbon between two double bonds with its symbol drawn: the
 * middle of an allene, a ketene, CO2 or a carbodiimide, which its bonds run
 * straight through, hidden in a line as it would be (O=C=O read as O=O) -
 * and the C of a carbonyl, a cyanide or an isocyanide on a metal, M-C≡O,
 * M-C≡N, M-C≡N-R, its two bonds in one line as well: shown, the ligand
 * reads as the CO, CN or CNR it is, its atoms atoms still. (A carbon
 * bonded to no metal - an acylium's, a nitrile's - and one with a third
 * bond - a bridging carbonyl's - as ever.)
 *
 * So is a carbon with a charge at a triple bond's end - carbon monoxide's,
 * an isocyanide's, a cyanide ion's -: three lines' bare ends with a minus
 * over them are not read as an atom.
 */
export function cumulatedShown(atoms: Atom[], bonds: readonly Bond[]): Atom[] {
  const doubles = atoms.map(() => 0);
  const all = atoms.map(() => 0);
  const triple = atoms.map(() => false);
  const tripleToON = atoms.map(() => false);
  const toMetal = atoms.map(() => false);
  const metal = (el: string | undefined) => !!el && ELEMENTS.some((e) => e.symbol === el) && !notMetal.has(el);
  for (const b of bonds) {
    if (!ofTheStructure(b)) continue;
    for (const [e, o] of [[b.a1, b.a2], [b.a2, b.a1]]) {
      all[e]++;
      if (b.order === 2) doubles[e]++;
      if (b.order === 3) triple[e] = true;
      if (b.order === 3 && (atoms[o]?.el === "O" || atoms[o]?.el === "N")) tripleToON[e] = true;
      if (metal(atoms[o]?.el)) toMetal[e] = true;
    }
  }
  const straight = (i: number) => all[i] === 2 && (doubles[i] === 2 || (tripleToON[i] && toMetal[i]));
  const chargedEnd = (i: number) => all[i] === 1 && triple[i] && !!atoms[i].charge;
  return atoms.map((a, i) => (a.el === "C" && (straight(i) || chargedEnd(i)) ? { ...a, shown: true } : a));
}

function chargesAsDrawn(atoms: Atom[], bonds: readonly Bond[], opts: Pick<LayoutOptions, "showCarbonLabels" | "showChargedCarbons">): Atom[] {
  // (most drawings have no bond with more ends than two, and nothing to change)
  if (!bonds.some((b) => b.endpoints?.length)) return atoms;
  const rings = hapticRings(atoms, bonds);
  const indexOf = new Map(atoms.map((a, i) => [a.id, i]));
  // (an unpaired electron of any pi system bound so - an allyl's - is its
  // bond's, not drawn)
  const pi = new Set(bonds.flatMap((b) => (b.attach === "any" ? [] : (b.endpoints ?? []).map((id) => indexOf.get(id)!))));
  if (!rings.length && ![...pi].some((i) => atoms[i]?.el === "C" && (atoms[i].radical || atoms[i].valence != null))) return atoms;
  const out = atoms.map((a, i) => (pi.has(i) && a.el === "C" && a.radical ? { ...a, radical: undefined } : { ...a }));
  for (const b of bonds) {
    const ring = rings.find((r) => r.length === b.endpoints?.length && b.endpoints.every((id) => r.includes(indexOf.get(id)!)));
    if (!ring) continue;
    const metal = atoms[b.a1]?.el === "*" ? b.a2 : b.a1;
    let moved = 0;
    for (const i of ring) {
      if (out[i].el !== "C") continue;
      if (out[i].radical) out[i].radical = undefined;
      if (!out[i].charge) continue;
      moved += out[i].charge!;
      out[i].charge = 0;
    }
    if (moved && out[metal]) out[metal].charge = (out[metal].charge ?? 0) + moved;
  }
  return out.map((a, i) => (pi.has(i) && a.el === "C" && a.valence != null && !showsLabel({ ...a, valence: undefined }, opts) ? { ...a, valence: undefined } : a));
}

/**
 * Something of a molecule in 3D as seen, from the back forward: a ball, or a
 * stick from end to end - where the molecule is on the page. A picture shows
 * the molecule itself only as the image it was drawn as (`Layout.solidsImage`).
 */
export type SolidMark =
  | { kind: "ball"; c: Vec2; r: number; color: string }
  | { kind: "stick"; a: Vec2; b: Vec2; width: number; color: string };

/**
 * A measurement on a molecule in 3D as a picture shows it, over the
 * molecules, in `color`: its lines, each `width` wide (a distance's already
 * cut into dashes); a fan, as triangles, `fanOpacity` strong; and its
 * value, `text`, `size` high, centred on `label` on a white ground
 * (`measureLabelBox`). A value that is a `chip` - a measurement's, `w` by `h`
 * about `label` - is drawn in the molecules' image, as the canvas draws it,
 * and not written over it.
 */
export type MeasureMark = {
  lines: [Vec2, Vec2][];
  width: number;
  fan: [Vec2, Vec2, Vec2][];
  fanOpacity: number;
  label: Vec2;
  text: string;
  size: number;
  color: string;
  chip?: { w: number; h: number };
};

/**
 * Where a measurement's value is written, in a typeface: the white ground
 * round it, and the start of its baseline - centred on its point; a chip,
 * its box about its point.
 */
export function measureLabelBox(
  m: Pick<MeasureMark, "label" | "text" | "size" | "chip">,
  family: string | undefined,
): { min: Vec2; max: Vec2; baseline: Vec2 } {
  if (m.chip) {
    const { w, h } = m.chip;
    return { min: { x: m.label.x - w / 2, y: m.label.y - h / 2 }, max: { x: m.label.x + w / 2, y: m.label.y + h / 2 }, baseline: { x: m.label.x - w / 2, y: m.label.y } };
  }
  const font = labelFont(family);
  const width = [...m.text].reduce((w, ch) => w + font.advance(ch) * m.size, 0);
  const padX = 0.3 * m.size;
  const halfHeight = 0.65 * m.size;
  return {
    min: { x: m.label.x - width / 2 - padX, y: m.label.y - halfHeight },
    max: { x: m.label.x + width / 2 + padX, y: m.label.y + halfHeight },
    // (the letters' middle on the point: the baseline a third of the size below it)
    baseline: { x: m.label.x - width / 2, y: m.label.y - 0.35 * m.size },
  };
}

/** A picture on the page, as an SVG of it holds it: the image (a data URL), its middle, width and height in the page's units, and its turn, anticlockwise, in radians. */
export type PictureOnPage = { href: string; x: number; y: number; w: number; h: number; turn?: number };

export type Layout = {
  /** The pictures on the page, under all of it, from the back: in an SVG alone. */
  pictures?: PictureOnPage[];
  /** Shapes on the page, under the drawing, from the back. */
  shapes?: ShapeMark[];
  /** Writing by hand: a marker's over the shapes and under the drawing, a pen's over everything. */
  inks?: InkMark[];
  /** What is drawn behind all of it, from the back: the rings' fills, then the parts' highlights. */
  under?: Under[];
  lines: LineSeg[];
  polys: Poly[];
  /** Curves stroked, over the filled shapes. */
  curves?: Curve[];
  texts: TextItem[];
  circles: Circle[];
  fills: Circle[];
  /** Molecules in 3D, as seen, from the back forward. */
  solids?: SolidMark[];
  /**
   * The same molecules drawn as the canvas draws them, lit and in depth, as
   * an image (a data URL) and where on the page it goes: a picture shows
   * them only so - without it, a picture of a layout that holds them is
   * refused (`SolidsNotDrawn`). With no href, the image is drawn under the
   * SVG by whoever draws it, and the SVG holds only what is over it.
   */
  solidsImage?: { href: string; bounds: { min: Vec2; max: Vec2 } };
  /** Measurements on the molecules in 3D, drawn over them. */
  measures?: MeasureMark[];
  /** R, S, E and Z on the molecules in 3D, written over them as the canvas writes them. */
  solidsTexts?: TextItem[];
  bounds: { min: Vec2; max: Vec2 };
  /**
   * Pixels per coordinate unit this layout was built for. Sizes the layout
   * reports in pixels (a line's width, a label's font in px units) divide by
   * it to land back in the coordinates everything else is in.
   */
  zoom: number;
  /** How far each bond's drawing reaches off its own line, by the bonds' order. */
  reach: BondReach[];
  /**
   * The bonds between two labels that would take more of them than their
   * room (`labelTrims`), by their atoms' ids, and how long each would have
   * to be for the two to fit: what Clean-up draws one to a terminal atom as
   * (Workspace/chem/engineLayout).
   */
  crowded?: Crowded[];
  /**
   * Where each structure's part of the lists ends, in the order they were laid out (lib/chem/layoutStructures `layoutByStructure`):
   * the first atom of it, by its place in the drawing, and the length of `lines`, `polys`, `fills`, `under`, `circles` and `texts`
   * once its own are in - so that what draws the drawing can tell which structure each line, shape and filled circle is of. None
   * where the drawing was laid out whole.
   */
  parts?: LayoutPart[];
  /** How strong each of these is drawn, 0 to 1, by its place in its list, where some are fainter than whole: of a drawing on its way from one shape to another, what only one of the two has (Workspace/utils/layoutOnWay). */
  faint?: Partial<Record<"lines" | "polys" | "fills" | "circles" | "under", Float32Array>>;
};

/** A structure's part of a layout: its first atom - and all its atoms and bonds (`its`), where it is one of a drawing's, and whose of these each line and shape is (`whose`, by their places in `its`) -, by their places in the drawing, and where its lines, shapes, filled circles, what lies behind it (`under`), rings' circles and texts end. */
export type LayoutPart = { atom: number; its?: { atoms: readonly number[]; bonds: readonly number[] }; whose?: Readonly<Whose>; lines: number; polys: number; fills: number; under: number; circles: number; texts: number };

/**
 * Whose each line, shape and filled circle of a structure's layout is, in their order: a bond's, by its place `k`; an atom's - a join
 * there -, by `-1 - i`; past the end of the list, or `NOBODY`'s, one that is told of none (a bracket's); past `NOBODY`, a sign beside an
 * atom's label or its corner - a charge's, a radical's dots -, by `NOBODY + 1 + i`. What a drawing
 * on its way from one shape to another finds each of them again by (Workspace/utils/layoutOnWay).
 */
export type Whose = { lines: number[]; polys: number[]; fills: number[] };
export const NOBODY = 0x40000000;

/** A bond between two labels too short for them: its atoms' ids, and the length they fit in. */
export type Crowded = { atoms: [number, number]; need: number };

/**
 * How far a bond's drawing reaches either side of its own line, at each end,
 * in the drawing's coordinates: `left` on the side `vperp(a2 - a1)` points
 * to, `right` on the other; `1` at its a1 and `2` at its a2. A line reaches
 * half its width; a wedge widens to its broad end; a double bond reaches its
 * second line, or half the gap either side when it is centred; a triple bond
 * its outer lines; a wavy bond its swing; a bold or hashed bond its width.
 * What a highlight round the bond follows, so that nothing of the bond stands
 * out past it.
 */
export type BondReach = { left1: number; right1: number; left2: number; right2: number };

/** The least width a line is laid out at, in pixels at the zoom: `minLinePx`, never under half a pixel - none where the view draws thin lines itself (`thinDrawn`). */
export function leastLinePx(opts: LayoutOptions): number {
  return opts.thinDrawn ? 0 : Math.max(0.5, opts.minLinePx ?? 1);
}

/** Half the width of a line as the drawing draws it, in its coordinates. */
export function lineHalfOf(opts: LayoutOptions, zoom: number): number {
  const units = opts.units ?? "px";
  let lwPx = units === "world" ? opts.lineWidthPx * zoom : opts.lineWidthPx;
  const minPx = leastLinePx(opts);
  if (!(lwPx >= minPx)) lwPx = minPx;
  return pxToWorld(lwPx * 0.5, zoom);
}

/** See BondReach. `doubleSides` and `deg` as the drawing works them out. */
export function bondReach(
  bond: Bond,
  opts: LayoutOptions,
  zoom: number,
  deg?: Map<number, number>,
  doubleSides?: Map<Bond, number | undefined>,
): BondReach {
  const units = opts.units ?? "px";
  const line = lineHalfOf(opts, zoom);
  const even = (half: number): BondReach => ({ left1: half, right1: half, left2: half, right2: half });
  const kind = bondKind(bond);
  if (kind === "wedge" || kind === "hashedWedge") {
    // narrow at one end, a line's width there, to its broad end at the other
    const broad = Math.max(line, toWorld(opts.wedgeWidthPx * 0.5, zoom, units));
    const [h1, h2] = wedgeBaseAtom(bond, deg) === bond.a1 ? [broad, line] : [line, broad];
    return { left1: h1, right1: h1, left2: h2, right2: h2 };
  }
  if (kind === "wavy") return even(toWorld(opts.wavyAmpPx, zoom, units) + line);
  if (kind === "bold" || kind === "hashed") {
    const bold =
      (opts.boldWidthPx != null
        ? toWorld(opts.boldWidthPx, zoom, units)
        : (toWorld(opts.wedgeWidthPx, zoom, units) * 2) / 3) / 2;
    return even(Math.max(line, bold));
  }
  if (bond.order === 3) return even(outermost(bond) * toWorld(opts.tripleOffsetPx, zoom, units) + line);
  if (bond.order === 2) {
    const offsets = doubleOffsets(bond, toWorld(opts.doubleOffsetPx, zoom, units), doubleSides);
    // (a double bond with one line off its axis has its other line on it)
    const lines = offsets.length === 1 ? [0, ...offsets] : offsets;
    const left = line + Math.max(0, ...lines);
    const right = line + Math.max(0, ...lines.map((v) => -v));
    return { left1: left, right1: right, left2: left, right2: right };
  }
  return even(line);
}

/**
 * Whether a layout made at zoom `a` is the drawing at zoom `b` as well. In
 * world units the zoom comes into it only where a line is kept from getting
 * thinner on screen than the least it is drawn at, and in the steps a wavy
 * bond's turns are drawn in: with the lines wider than that at both zooms,
 * and a turn drawn in as many steps at both (or nothing wavy), the two
 * layouts are the same, number for number but for the last bit or two of
 * rounding - a line's width, kept in pixels at the zoom it was laid out
 * for, scaled with it. So a view can be zoomed without its drawing being
 * laid out again at every step.
 */
export function sameAtZooms(opts: LayoutOptions, bonds: readonly Bond[], a: number, b: number): boolean {
  if ((opts.units ?? "px") !== "world") return false;
  const least = leastLinePx(opts);
  if (!(opts.lineWidthPx * a >= least && opts.lineWidthPx * b >= least)) return false;
  // (a bond next to a double bond whose stereo is not known is drawn wavy)
  if (!bonds.some((x) => x.stereo === "wavy" || x.stereo === "either")) return true;
  const half = opts.wavyPeriodPx / 2;
  return waveSteps(opts.wavyAmpPx, half, a) === waveSteps(opts.wavyAmpPx, half, b);
}

export function pxToWorld(px: number, zoom: number): number {
  return px / Math.max(zoom, 1e-6);
}

function runWidth(font: LabelFont, text: string, size: number): number {
  const places = letterPlaces(font, text);
  return places[places.length - 1] * size;
}

/** The letters a run is set in: of its own typeface (`TextRun.family`), or the label's - bold or italic, the typeface's own, where it is set so (`LayoutOptions.ownCuts`). */
export function runFont(run: LetterCut & { family?: string }, set: Pick<LabelSet, "fontFamily" | "labelWeight" | "ownCuts">): LabelFont {
  const font = labelFont(run.family ?? set.fontFamily);
  return set.ownCuts ? font.cut({ ...run, ...runWeight(run, set) }) : font;
}

/** The set of words given a typeface of their own: in its regular weight, whatever the style's labels are set in. */
export const inTypeface = (set: LabelSet, family: string): LabelSet => ({ ...set, fontFamily: family, labelWeight: undefined });

/** How much nearer to the run before it than that one's width has it run `i` is set, in ems of the label: a count after its bracket (./countGap), both in one typeface. */
function nearerBy(runs: readonly TextRun[], i: number, set: LabelSet): number {
  return runs[i]?.sub && runs[i].family === runs[i - 1]?.family ? countNearer(runFont(runs[i], set), runs[i - 1], runs[i], set) : 0;
}

/** How wide `runs` come to set side by side at `fontSize`, as `placeLabel` sets them: each at its own size, a mark at its own width, a count nearer to its bracket (`nearerBy`). */
export function runsWidth(runs: readonly TextRun[], fontSize: number, set: LabelSet = ACS_LABEL_SET): number {
  let w = 0;
  for (const [i, r] of runs.entries()) {
    const size = fontSize * (r.sub || r.sup || r.mark ? set.subscriptSize : 1);
    w -= nearerBy(runs, i, set) * fontSize;
    w += r.mark ? size * MARK_WIDTH : runWidth(runFont(r, set), r.text, size);
  }
  return w;
}

/**
 * How far in each place of `runs` set side by side lies - before each of
 * their letters, by its place in their text, and at their end: what
 * `runsWidth` measures of them cut there, in one pass, not a measure for
 * each place.
 */
export function runsPlaces(runs: readonly TextRun[], fontSize: number, set: LabelSet = ACS_LABEL_SET): number[] {
  const out = [0];
  // (the runs before, added up as runsWidth adds them, and the one cut, as runWidth adds its letters: the same sums, so the same numbers)
  let done = 0;
  for (const [i, r] of runs.entries()) {
    done -= nearerBy(runs, i, set) * fontSize;
    const size = fontSize * (r.sub || r.sup || r.mark ? set.subscriptSize : 1);
    let w = 0;
    if (r.mark) {
      w = size * MARK_WIDTH;
      for (let k = 1; k < r.text.length; k++) out.push(done + w);
    } else {
      const face = runFont(r, set);
      const places = letterPlaces(face, r.text);
      let k = 0;
      for (const ch of r.text) {
        if (k > 0) out.push(done + places[k] * size);
        // (cut between the halves of a letter of two code units: the first half, as runWidth reads it)
        if (ch.length === 2) out.push(done + (places[k] + face.advance(ch[0])) * size);
        k++;
      }
      w = places[places.length - 1] * size;
    }
    done += w;
    if (r.text.length) out.push(done);
  }
  return out;
}

export function computeBounds(atoms: Atom[]): { min: Vec2; max: Vec2 } {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const a of atoms) {
    if (a.x < minX) minX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.x > maxX) maxX = a.x;
    if (a.y > maxY) maxY = a.y;
  }
  if (!isFinite(minX)) return { min: { x: -1, y: -1 }, max: { x: 1, y: 1 } };
  return { min: { x: minX, y: minY }, max: { x: maxX, y: maxY } };
}

/**
 * A label set as ACS 1996 has it: the first letter of the element symbol
 * centred on the atom - the C of Cl, as of CH3 - and the rest following on
 * either side at the typeface's own advances, all on one baseline but for
 * subscripts. A stacked label sets what follows the symbol on a line of
 * its own, below or above, its first letter centred under the symbol's.
 */
export function placeLabel(
  t: TextItem,
  fontSize: number,
  set: LabelSet = ACS_LABEL_SET,
): PlacedRun[] {
  const font = labelFont(set.fontFamily);
  const runs = t.runs ?? [{ text: t.text }];
  const anchor = Math.min(t.anchorRun ?? 0, runs.length - 1);
  const small = (r: TextRun) => r.sub || r.sup || r.mark;
  const sizes = runs.map((r) => fontSize * (small(r) ? set.subscriptSize : 1));
  // (how far on from each the next one starts)
  const widths = runs.map((r, i) => (r.mark ? sizes[i] * MARK_WIDTH : runWidth(runFont(r, set), r.text, sizes[i])) - nearerBy(runs, i + 1, set) * fontSize);
  /** Where a run starts so that its first letter (or its mark) is centred on the atom. */
  const centredOn = (i: number) =>
    t.x - (runs[i].mark ? widths[i] : runFont(runs[i], set).advance([...runs[i].text][0] ?? " ") * sizes[i]) / 2;
  /** Where the symbol starts: its first letter on the atom, or all of it. */
  const symbolAt = () =>
    t.centreSymbol ? t.x - widths[anchor] / 2 : centredOn(anchor);
  const baseline =
    t.y - fontSize * (set.baseline ?? automaticBaseline(font.capHeight));
  const rise = fontSize * (set.superscriptRise ?? SUP_RISE);
  const setRun = (i: number, x: number, line: number): PlacedRun => ({
    text: runs[i].text,
    sub: !!runs[i].sub,
    ...(runs[i].italic ? { italic: true } : {}),
    ...(runs[i].bold ? { bold: true } : {}),
    ...(runs[i].mark && !set.labelWeight ? {} : runWeight(runs[i], set)),
    ...(runs[i].color ? { color: runs[i].color } : {}),
    ...(runs[i].family ? { family: runs[i].family } : {}),
    ...(runs[i].mark ? { mark: runs[i].mark } : {}),
    x,
    y: runs[i].sub ? line - fontSize * set.subscriptDrop : runs[i].sup || runs[i].mark ? line + rise : line,
    size: sizes[i],
  });
  const out: PlacedRun[] = [];
  if (t.beside) {
    // a charge beside a bare vertex: centred on its spot, its sign's middle there
    const total = widths.reduce((sum, w) => sum + w, 0);
    let x = t.x - total / 2;
    const line = t.y - rise - (sizes[0] ?? fontSize) * MARK_MIDDLE;
    for (let i = 0; i < runs.length; i++) {
      out.push(setRun(i, x, line));
      x += widths[i];
    }
    return out;
  }
  // (a charge or a radical after the symbol stays beside it)
  let firstLineEnd = anchor;
  while (firstLineEnd + 1 < runs.length && (runs[firstLineEnd + 1].sup || runs[firstLineEnd + 1].mark)) firstLineEnd++;
  if (t.stack && firstLineEnd + 1 < runs.length) {
    // the symbol, and whatever precedes it, on the first line
    let x = symbolAt();
    for (let i = 0; i < anchor; i++) x -= widths[i];
    for (let i = 0; i <= firstLineEnd; i++) {
      out.push(setRun(i, x, baseline));
      x += widths[i];
    }
    const line =
      baseline +
      fontSize * set.stackSpacing * (t.stack === "below" ? -1 : 1);
    x = centredOn(firstLineEnd + 1);
    for (let i = firstLineEnd + 1; i < runs.length; i++) {
      out.push(setRun(i, x, line));
      x += widths[i];
    }
    return out;
  }
  let x = symbolAt();
  for (let i = 0; i < anchor; i++) x -= widths[i];
  for (let i = 0; i < runs.length; i++) {
    out.push(setRun(i, x, baseline));
    x += widths[i];
  }
  return out;
}

/**
 * Where a charge's runs, placed, are together - their middle: across, and
 * up where a superscript's middle is - and how far their ink reaches from it
 * either way. A charge put beside an atom is centred so (`beside`).
 */
export function markExtent(runs: readonly PlacedRun[], set: LabelSet = ACS_LABEL_SET): { x: number; y: number; halfW: number; halfH: number } {
  const x0 = Math.min(...runs.map((r) => r.x));
  const x1 = Math.max(...runs.map((r) => r.x + (r.mark ? r.size * MARK_WIDTH : runWidth(runFont(r, set), r.text, r.size))));
  const first = runs[0];
  return {
    x: (x0 + x1) / 2,
    y: first.y + first.size * MARK_MIDDLE,
    halfW: (x1 - x0) / 2,
    halfH: Math.max(...runs.map((r) => r.size * (r.mark ? MARK_RADIUS : 0.4))),
  };
}

/** Where a placed mark's circle is: a charge's, or the one a radical's dots sit in. */
export function markCircle(run: PlacedRun): { c: Vec2; r: number } {
  return {
    c: { x: run.x + (run.size * MARK_WIDTH) / 2, y: run.y + run.size * MARK_MIDDLE },
    r: run.size * MARK_RADIUS,
  };
}

/**
 * Where a label's two electrons of its atom's own are drawn (`TextItem.twoElectrons`), in the label's own places, each with how large it is:
 * a triplet's two on two opposite sides of its symbol, one each; a singlet's pair both on its one side, together, side by side along it. Each
 * a dot's width clear of the letters, at the symbol's middle. A charge set beside the symbol is kept off their sides where it is placed.
 */
export function unpairedDots(t: TextItem, fontSize: number, set: LabelSet, lineWorld: number): { c: Vec2; r: number }[] {
  const two = t.twoElectrons;
  if (!two) return [];
  const run = placeLabel(t, fontSize, set)[t.anchorRun ?? 0];
  if (!run || run.mark) return [];
  const font = runFont(run, set);
  const places = letterPlaces(font, run.text);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [k, ch] of [...run.text].entries()) {
    const pen = run.x + places[k] * run.size;
    for (const p of font.hull(ch)) {
      xs.push(pen + p.x * run.size);
      ys.push(run.y + p.y * run.size);
    }
  }
  if (!xs.length) return [];
  const r = Math.max(lineWorld * 1.25, fontSize * set.subscriptSize * 0.075);
  const [left, right, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [cx, cy] = [(left + right) / 2, (bottom + top) / 2];
  const at = (side: "up" | "down" | "left" | "right") =>
    side === "up" ? { x: cx, y: top + 3 * r } : side === "down" ? { x: cx, y: bottom - 3 * r } : side === "left" ? { x: left - 3 * r, y: cy } : { x: right + 3 * r, y: cy };
  const dots: { c: Vec2; r: number }[] = [];
  for (const side of two.sides) {
    const base = at(side);
    const along = side === "up" || side === "down" ? { x: 1, y: 0 } : { x: 0, y: 1 };
    // (a singlet's pair side by side along its side, a triplet's one on each side)
    for (const k of two.kind === "singlet" ? [-1.1, 1.1] : [0]) dots.push({ c: { x: base.x + along.x * k * r, y: base.y + along.y * k * r }, r });
  }
  return dots;
}

/** The heaviest a charge's circle and its sign are drawn, of the circle's radius: a style of heavy lines would fill it. */
const MARK_LINE_MOST = 0.4;

/**
 * The marks of the labels, drawn: a charge of one as its sign in a circle,
 * a radical as a dot, or two for a carbene's pair - in lines, shapes and
 * filled circles, as the rest of the drawing is, a little lighter than a
 * bond's line - a bold label's as heavy as it.
 */
function labelMarks(
  texts: readonly TextItem[],
  fontSize: number,
  set: LabelSet,
  lineWorld: number,
  lwPx: number,
): { lines: LineSeg[]; polys: Poly[]; fills: Circle[]; whose: Whose } {
  const lines: LineSeg[] = [];
  const polys: Poly[] = [];
  const fills: Circle[] = [];
  const whose: Whose = { lines: [], polys: [], fills: [] };
  const drawn = { lines, polys, fills };
  // (whose what is drawn since is: the atom's of the label `t`)
  const said = (t: TextItem) => {
    const i = t.atom ?? t.markOf;
    for (const kind of ["lines", "polys", "fills"] as const) while (whose[kind].length < drawn[kind].length) whose[kind].push(i == null ? NOBODY : NOBODY + 1 + i);
  };
  for (const t of texts) {
    // (most labels have neither)
    if (!t.twoElectrons && !t.runs?.some((r) => r.mark)) continue;
    // (two electrons of the atom's own: a triplet's apart, a singlet's pair together)
    for (const dot of unpairedDots(t, fontSize, set, lineWorld)) fills.push({ ...dot, ...(t.color ? { color: t.color } : {}) });
    for (const run of placeLabel(t, fontSize, set)) {
      if (!run.mark) continue;
      const { c, r } = markCircle(run);
      // (a bold label's as heavy as a bond's line - never so heavy that the circle closes on its sign)
      const light = Math.min(isHeavy(run) ? 1 : 0.8, (MARK_LINE_MOST * r) / lineWorld);
      const w = lineWorld * light;
      // (in its label's colour, where it has one)
      const color = t.color ? { color: t.color } : {};
      if (run.mark === "radical") {
        const dot = Math.max(lineWorld * 1.25, run.size * 0.075);
        const two = [...run.text].length > 1;
        for (const dx of two ? [-r * 0.55, r * 0.55] : [0]) fills.push({ c: { x: c.x + dx, y: c.y }, r: dot, ...color });
        continue;
      }
      // the circle, as a ring of thin pieces
      const n = 40;
      for (let k = 0; k < n; k++) {
        const a0 = (k * 2 * Math.PI) / n;
        const a1 = ((k + 1) * 2 * Math.PI) / n;
        const at = (a: number, rr: number) => ({ x: c.x + rr * ownMath.cos(a), y: c.y + rr * ownMath.sin(a) });
        polys.push({ points: [at(a0, r - w / 2), at(a0, r + w / 2), at(a1, r + w / 2), at(a1, r - w / 2)], ...color });
      }
      const arm = r * 0.58;
      lines.push({ x1: c.x - arm, y1: c.y, x2: c.x + arm, y2: c.y, widthPx: lwPx * light, ...color });
      if (run.text === "+") lines.push({ x1: c.x, y1: c.y - arm, x2: c.x, y2: c.y + arm, widthPx: lwPx * light, ...color });
    }
    said(t);
  }
  return { lines, polys, fills, whose };
}

/** Whether a label's run `k` is its atom's charge or its radical's dots: set after its symbol, above the line. */
export function isTail(runs: readonly TextRun[], k: number, anchor: number): boolean {
  return k > anchor && !!(runs[k]?.sup || runs[k]?.mark) && !runs[k]?.part;
}

/**
 * The ink of a label, as the convex outline of each of its letters, around
 * its atom: the atom is at the origin.
 */
export function labelHulls(
  t: TextItem,
  fontSize: number,
  set: LabelSet = ACS_LABEL_SET,
  tail = true,
): Vec2[][] {
  const out: Vec2[][] = [];
  const anchor = t.anchorRun ?? 0;
  const runs = t.runs ?? [{ text: t.text }];
  for (const [k, run] of placeLabel(t, fontSize, set).entries()) {
    // (its charge and a radical's dots, which a bond is kept clear of by
    // where they are put, not by stopping short of them)
    if (!tail && isTail(runs, k, anchor)) continue;
    if (run.mark) {
      const { c, r } = markCircle(run);
      out.push(
        Array.from({ length: 12 }, (_, k) => ({
          x: c.x - t.x + r * ownMath.cos((k * Math.PI) / 6),
          y: c.y - t.y + r * ownMath.sin((k * Math.PI) / 6),
        })),
      );
      continue;
    }
    const face = runFont(run, set);
    const places = letterPlaces(face, run.text);
    for (const [i, ch] of [...run.text].entries()) {
      const pen = run.x - t.x + places[i] * run.size;
      const hull = face.hull(ch).map((p) => ({
        x: pen + p.x * run.size,
        y: run.y - t.y + p.y * run.size,
      }));
      if (hull.length > 0) out.push(hull);
    }
  }
  // (two electrons of the atom's own round its symbol, as a charge's circle is: a bond is kept clear of them by where they are put)
  if (tail) {
    for (const { c, r } of unpairedDots(t, fontSize, set, 0)) {
      out.push(Array.from({ length: 12 }, (_, k) => ({ x: c.x - t.x + r * ownMath.cos((k * Math.PI) / 6), y: c.y - t.y + r * ownMath.sin((k * Math.PI) / 6) })));
    }
  }
  return out;
}

/** How far a label's ink reaches either side of its atom, and above and below. */
export function labelBox(
  t: TextItem,
  fontSize: number,
  set: LabelSet = ACS_LABEL_SET,
  /** Its letters' outlines (`labelHulls`), where the caller has them. */
  hulls: readonly Vec2[][] = labelHulls(t, fontSize, set),
): LabelBox {
  const box = { left: 0, right: 0, top: 0, bottom: 0 };
  for (const hull of hulls) {
    for (const p of hull) {
      box.left = Math.max(box.left, -p.x);
      box.right = Math.max(box.right, p.x);
      box.top = Math.max(box.top, p.y);
      box.bottom = Math.max(box.bottom, -p.y);
    }
  }
  return box;
}

/** Each label's letters' outlines (`labelHulls`), worked out once for a layout: what cuts the bonds at it and what makes room for it both go by them. */
type LabelHulls = { get(t: TextItem): Vec2[][] };

/** `alike`: those of a drawing turned, by what each label writes and how (`labelWritten`) - a few of them, the same from one place of the turn to the next. */
function hullsOf(fontSize: number, set: LabelSet, alike?: Map<string, Vec2[][]>): LabelHulls {
  const found = new Map<TextItem, Vec2[][]>();
  return {
    get(t) {
      let hulls = found.get(t);
      if (hulls) return hulls;
      const key = alike && labelWritten(t);
      hulls = (key && alike.get(key)) || labelHulls(t, fontSize, set);
      if (key) alike.set(key, hulls);
      found.set(t, hulls);
      return hulls;
    },
  };
}

/** What a label writes and how it is set about its atom, wherever that is: two labels of which it is the same reach alike from their atoms, at one size in one label set. */
export const labelWritten = (t: TextItem): string => JSON.stringify([t.runs ?? t.text, t.anchorRun, t.stack, t.centreSymbol, t.beside, t.twoElectrons]);

/** The box a label takes up, so the drawing's bounds can make room for it. */
function expandBoundsForLabels(
  bounds: { min: Vec2; max: Vec2 },
  texts: TextItem[],
  fontSize: number,
  set: LabelSet,
  hulls: LabelHulls,
): { min: Vec2; max: Vec2 } {
  const out = {
    min: { x: bounds.min.x, y: bounds.min.y },
    max: { x: bounds.max.x, y: bounds.max.y },
  };
  for (const t of texts) {
    const { left, right, top, bottom } = labelBox(t, fontSize, set, hulls.get(t));
    out.min.x = Math.min(out.min.x, t.x - left);
    out.max.x = Math.max(out.max.x, t.x + right);
    out.min.y = Math.min(out.min.y, t.y - bottom);
    out.max.y = Math.max(out.max.y, t.y + top);
  }
  return out;
}

function toWorld(
  n: number,
  zoom: number,
  units: "px" | "world" | undefined
): number {
  return units === "world" ? n : pxToWorld(n, zoom);
}

/** How large a text is set, in the drawing's coordinates: as the page sets it, for every picture. */
export function textSize(t: Pick<TextItem, "fontPx">, opts: LayoutOptions, zoom: number): number {
  return toWorld(t.fontPx, zoom, opts.units);
}

/**
 * The bounds, grown to take in everything the bonds draw: the outer lines of
 * a triple bond, a wedge's broad end and a wavy bond's swing all reach past
 * the atoms, and an export cut at the atoms clips them.
 */
function expandBoundsForBonds(
  bounds: { min: Vec2; max: Vec2 },
  prim: { lines: LineSeg[]; polys: Poly[]; circles: Circle[]; fills: Circle[] },
  zoom: number,
): { min: Vec2; max: Vec2 } {
  const out = {
    min: { x: bounds.min.x, y: bounds.min.y },
    max: { x: bounds.max.x, y: bounds.max.y },
  };
  const take = (x: number, y: number, r: number) => {
    out.min.x = Math.min(out.min.x, x - r);
    out.max.x = Math.max(out.max.x, x + r);
    out.min.y = Math.min(out.min.y, y - r);
    out.max.y = Math.max(out.max.y, y + r);
  };
  for (const l of prim.lines) {
    // a line's width is in pixels whatever the drawing's units
    const half = pxToWorld(l.widthPx, zoom) / 2;
    take(l.x1, l.y1, half);
    take(l.x2, l.y2, half);
  }
  for (const p of prim.polys) for (const q of p.points) take(q.x, q.y, 0);
  for (const c of [...prim.circles, ...prim.fills]) take(c.c.x, c.c.y, c.r);
  return out;
}

function vsub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}
function vadd(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}
function vscale(a: Vec2, s: number): Vec2 {
  return { x: a.x * s, y: a.y * s };
}
function vlen(a: Vec2): number {
  return ownMath.hypot(a.x, a.y);
}
function vnorm(a: Vec2): Vec2 {
  const L = vlen(a);
  return L > 1e-9 ? { x: a.x / L, y: a.y / L } : { x: 1, y: 0 };
}
function vcross(a: Vec2, b: Vec2): number {
  return a.x * b.y - a.y * b.x;
}

function vdot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}
function vperp(a: Vec2): Vec2 {
  return { x: -a.y, y: a.x };
}

/**
 * How far out from an atom, along `d`, a bond stops for the atom's label: the
 * label margin beyond the furthest the letter it ends at reaches in that
 * direction. That is how ACS 1996 keeps a bond clear of the letter it ends
 * at - measured along the bond, not to the nearest point of the letter - so a
 * bond meeting the flat side of an N at a slant stops as far out as the N's
 * corner reaches, while one meeting an O's round side comes in closer.
 *
 * The letter on the atom is measured whole: the bond leaves from within it.
 * Every other letter, index and charge of the label is kept the margin clear
 * of the bond's ink at every angle, letter by letter: the bond stops where the
 * nearest of them is the margin from it - square to it or slantwise past its
 * end, as near as it comes - so that a letter beside the bond's path, an H
 * set below an N or a Cl's l the bond rises past, is kept as far from it as
 * the letter it ends at, never nearer and never further. One the bond passes
 * clear of (the H set below an N whose two bonds leave it downward at a
 * slant) does not stop it, nor does the space between two letters' tops.
 * `band` is how far the bond's ink reaches either side of its line along `n`;
 * `cap` how far a round end reaches back past where the line stops (half the
 * line's width; none for a flat end): the margin is the clearance the letter
 * it ends at is kept, measured to the line's end, the end's round taken from
 * it as it is head on (IUPAC GR-2.1.5: close to the label, never touching its letters).
 * Without the margin (`whole` false) only what lies where the line runs counts,
 * as far as it reaches along the bond.
 */
function labelClearance(
  hulls: Vec2[][],
  d: Vec2,
  margin: number,
  band: { n: Vec2; lo: number; hi: number },
  /** The letter on the atom measured whole (the bond leaves from within it); false: only where the line runs, as of the others. */
  whole = true,
  cap = 0,
): number {
  const lo = band.lo - margin;
  const hi = band.hi + margin;
  let reach = -Infinity;
  // (the line's middles, where the ink is a round end's reach in from the band's edges)
  const inner = [Math.min(band.lo + cap, (band.lo + band.hi) / 2), Math.max(band.hi - cap, (band.lo + band.hi) / 2)] as const;
  // (each hull is convex and in order round: its part in the band is cut by
  // the band's edges, and reaches furthest at a corner of it or where an edge
  // crosses the band's)
  for (const hull of hulls) {
    if (whole && aroundOrigin(hull)) {
      for (const p of hull) reach = Math.max(reach, vdot(p, d));
      continue;
    }
    if (whole && margin > 0) {
      reach = Math.max(reach, clearPast(hull, d, band.n, inner, margin) - margin);
      continue;
    }
    hull.forEach((p, i) => {
      const q = hull[(i + 1) % hull.length];
      const sp = vdot(p, band.n);
      const sq = vdot(q, band.n);
      if (sp >= lo && sp <= hi) reach = Math.max(reach, vdot(p, d));
      for (const edge of [lo, hi]) {
        if ((sp - edge) * (sq - edge) >= 0) continue;
        const t = (edge - sp) / (sq - sp);
        reach = Math.max(reach, vdot(p, d) + t * (vdot(q, d) - vdot(p, d)));
      }
    });
  }
  return reach === -Infinity ? 0 : Math.max(0, reach + margin);
}

/**
 * How far along `d` a bond must stop for the convex outline `hull` to be `margin` clear of it: of every point of the outline, how far along
 * it lies and, where it lies within `margin` across of the bond's middles (`inner`, along `n`), the rest of the margin past it - as near
 * as a point beside the line's end can come, square or slantwise. -Infinity where no point of it is that near the line. The furthest is
 * at a corner, where an edge crosses the middles' or the margin's edges, or where an edge slants past the end as far as the margin round
 * it reaches.
 */
function clearPast(hull: readonly Vec2[], d: Vec2, n: Vec2, inner: readonly [number, number], margin: number): number {
  const [lo, hi] = inner;
  let most = -Infinity;
  // (how far across a point lies off the middles: 0 between them)
  const off = (s: number) => (s < lo ? lo - s : s > hi ? s - hi : 0);
  const past = (a: number, s: number) => {
    const o = off(s);
    if (o <= margin) most = Math.max(most, a + Math.sqrt(Math.max(0, margin * margin - o * o)));
  };
  hull.forEach((p, i) => {
    const q = hull[(i + 1) % hull.length];
    const [ap, aq, sp, sq] = [vdot(p, d), vdot(q, d), vdot(p, n), vdot(q, n)];
    // (the edge in stretches over which it is off the middles to one side, or between them)
    const ts = [0, 1];
    for (const edge of [lo - margin, lo, hi, hi + margin]) if ((sp - edge) * (sq - edge) < 0) ts.push((edge - sp) / (sq - sp));
    ts.sort((x, y) => x - y);
    for (const t of ts) past(ap + t * (aq - ap), sp + t * (sq - sp));
    // (within a stretch off them to one side, as far as it slants past the end: where the margin's round turns to the edge's way)
    for (let k = 0; k + 1 < ts.length; k++) {
      const mid = sp + ((ts[k] + ts[k + 1]) / 2) * (sq - sp);
      const side = mid > hi ? 1 : mid < lo ? -1 : 0;
      if (!side) continue;
      const off1 = side * (sq - sp);
      const a1 = aq - ap;
      if (Math.abs(off1) < 1e-15 || a1 / off1 <= 0) continue;
      const slope = a1 / off1;
      const o = (margin * slope) / Math.sqrt(1 + slope * slope);
      // (the offset on this side as a line through the stretch: o0 at the edge's start)
      const o0 = side > 0 ? sp - hi : lo - sp;
      const t = (o - o0) / off1;
      if (t > ts[k] && t < ts[k + 1]) past(ap + t * a1, sp + t * (sq - sp));
    }
  });
  return most;
}
/** Whether a convex outline, in order round, has the origin within it. */
function aroundOrigin(hull: readonly Vec2[]): boolean {
  if (hull.length < 3) return false;
  let sign = 0;
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i];
    const q = hull[(i + 1) % hull.length];
    const turn = Math.sign(vcross(p, q));
    if (!turn) continue;
    if (sign && turn !== sign) return false;
    sign = turn;
  }
  return sign !== 0;
}
/**
 * Where the lines of a bond of order 3 lie either side of its axis, in steps of the room between two of them: a triple bond's, one on the
 * axis and one either side; a quadruple bond's, two either side and none on it.
 */
const multipleLines = (b: { order: number; quadruple?: boolean }): readonly number[] => (isQuadruple(b) ? [1.5, 0.5, -0.5, -1.5] : [1, 0, -1]);
/** How far from its axis the outermost of them lies, in the same steps. */
const outermost = (b: { order: number; quadruple?: boolean }): number => multipleLines(b)[0];

/** The lines of a bond of order 3 from `p1` to `p2`, each `steps` of `offsetWorld` beside its axis (`multipleLines`). */
function buildParallelLines(p1: Vec2, p2: Vec2, offsetWorld: number, steps: readonly number[], widthPx: number): LineSeg[] {
  const o = vscale(vnorm(vperp(vsub(p2, p1))), offsetWorld);
  return steps.map((k) => (k ? { x1: p1.x + k * o.x, y1: p1.y + k * o.y, x2: p2.x + k * o.x, y2: p2.y + k * o.y, widthPx } : { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, widthPx }));
}

/**
 * A line as a point and a direction; the cut the wide end of a wedge follows.
 * `reach` is how far a corner may travel to land on it - see WEDGE_MITRE_REACH.
 * `square` says it is no bond's edge but the cut straight across the end, made
 * for a bond that runs straight on: a corner on it is as free as a square
 * end's, and may be rounded.
 */
type Cut = { on: Vec2; dir: Vec2; key: number; reach: number; square?: boolean };

/**
 * A bond carrying on from the wide end of a wedge: which way it goes, how far
 * it reaches either side of its own line - `plus` on the side `vperp(dir)`
 * points to, `minus` on the other - and how long it is. A double bond reaches
 * past its centre where its lines are: half the gap either side when it is
 * drawn centred, and the whole gap on the one side its second line takes
 * otherwise, with nothing past its own line on the other. A cut that only
 * knew about a single line would leave the outer one stranded off the wedge;
 * one that took a second line to be on both sides would stand the wedge's
 * corner out past a bond that has nothing there.
 *
 * `wide` says it is drawn as more than one line, and `centred` that none of
 * them runs along the bond itself: the two lines of a centred double bond.
 */
type Neighbour = {
  dir: Vec2;
  plus: number;
  minus: number;
  wide: boolean;
  centred: boolean;
  len: number;
  /** Where its lines lie off its own line, the `plus` side positive. */
  lines: number[];
  /**
   * How far out from the atom its ink runs on in one straight piece along the
   * edge a cut follows: without end for a line, a dash's length for dashes,
   * and nothing for hashes, dots, a wave or a wedge narrowing away from here.
   */
  run: number;
};

/**
 * A bond that runs nearly straight on through the wide end of a wedge cannot
 * be followed: its edge is almost the wedge's own, so the corner that chases
 * it runs off towards infinity. Past this angle between the two the wide end
 * is cut square across instead.
 */
const WEDGE_CUT_MAX_DEG = 175;

/**
 * How far along the bond it follows a corner of the wide end may travel. This
 * is a mitre limit: the shallower the angle, the further the corner has to go
 * to meet the bond's edge, and letting it run would swallow the bond whole.
 * Half the bond keeps the join inside the bond that makes it; beyond that the
 * wide end is cut square and the bond leaves it with a step.
 */
const WEDGE_MITRE_REACH = 0.5;

/** The limits a broad end's cut keeps to: see WEDGE_CUT_MAX_DEG and WEDGE_MITRE_REACH. */
type CutRule = { minSin: number; reach: number };

function cutRuleOf(opts: LayoutOptions): CutRule {
  const maxDeg = opts.wedgeCutMaxDeg ?? WEDGE_CUT_MAX_DEG;
  return {
    minSin: ownMath.sin(((180 - maxDeg) * Math.PI) / 180),
    reach: opts.wedgeCornerReach ?? WEDGE_MITRE_REACH,
  };
}

const ACS_CUT_RULE: CutRule = cutRuleOf({} as LayoutOptions);

/**
 * Where the wide end of a wedge meets another bond, a square cut leaves a
 * notch on the side the bond descends to. Pick, for this side of the wedge,
 * the bond to follow and the line to cut along: one of that bond's edges,
 * half a line width off its centre, so the cut face and that edge are one run.
 *
 * Which edge depends on what else is at the atom. A single bond carries on
 * away from the wedge, and the edge that carries the outline round is its far
 * one, so the cut takes the bond in whole. Where two bonds carry on, each is
 * followed by its near edge, which is the outline between them, and the two
 * cuts meet in the dent.
 */
function baseCut(
  atom: Vec2,
  side: number,
  axis: Vec2,
  neighbours: Neighbour[],
  rule: CutRule = ACS_CUT_RULE,
): Cut | null {
  if (neighbours.length === 0) return null;
  const n = vperp(axis);
  // the neighbour furthest round to this side; with only one bond both sides
  // follow it, which is the cut parallel to that bond
  let key = -1;
  let best = -Infinity;
  for (let i = 0; i < neighbours.length; i++) {
    const m = neighbours[i].dir;
    const d = (m.x * n.x + m.y * n.y) * side;
    if (d > best) {
      best = d;
      key = i;
    }
  }
  if (key < 0) return null;
  const { dir, plus, minus, wide, centred, len } = neighbours[key];
  const half = Math.max(plus, minus);
  // A bond running nearly straight on through the wide end cannot usefully be
  // cut along: its line is almost the wedge's own, and following it would
  // draw the end out into a spike. Square across the wedge is what carries
  // such a bond out of it, and the other side still follows its own bond.
  if (Math.abs(vcross(dir, axis)) < rule.minSin) {
    // (past the atom by the bond's own line's half width, so that its butt end is under the cut: never by its outer lines' spread -
    // a triple bond's, a nitrile's - which drove the wedge's end into the bond, a spike between its outer lines)
    const lines = neighbours[key].lines;
    const own = half - Math.max(0, ...lines.map((o) => Math.abs(o)));
    return {
      on: vadd(atom, vscale(axis, -own)),
      dir: vperp(axis),
      key,
      // square across the axis: the corner only has to come back as far as
      // the cut itself, whatever the bond does
      reach: half * 4,
      square: true,
    };
  }
  const off = vperp(dir);
  const towardsTip = off.x * axis.x + off.y * axis.y >= 0 ? 1 : -1;
  // Take the bond in whole when it is the only one carrying on: its second
  // line, wherever it is, then runs into the end rather than stopping short
  // of it. Where another bond carries on too, each is followed by the edge of
  // its own line nearest the narrow end, as a single bond is, and a second
  // line beside it is left short, as it is drawn - it lies in the dent
  // between the two, where the end has no business; drawn out to it, the
  // corner would run into a spike. A centred double bond has no line of its
  // own there: its near line is followed, which runs into the end, while its
  // far one goes on to meet the other bond (see centredClose). A triple bond,
  // a line either side of its own, is taken whole as before.
  const lines = neighbours[key].lines;
  const triple = lines.length > 2;
  const takeWhole = neighbours.length === 1 || triple;
  const edge = takeWhole ? -towardsTip : towardsTip;
  // (its own line's edge: a second line beside it does not count here)
  const ownHalf = Math.min(plus, minus);
  const reach = !takeWhole && wide && !centred ? ownHalf : edge > 0 ? plus : minus;
  return {
    on: vadd(atom, vscale(off, edge * reach)),
    dir,
    key,
    reach: len * rule.reach,
  };
}

/**
 * Where a double bond meets another at an atom, the line beside each of them
 * should meet its neighbour's rather than stop short of it: run on to where
 * the two would cross. Returns the point to end at, or the one given, and
 * says whether it found a line to meet: two thick lines that end on the same
 * point still want a cap over the corner they leave open.
 */
function mitreOffsetEnd(
  atoms: Atom[],
  atIdx: number,
  from: Vec2,
  along: Vec2,
  outward: Vec2,
  offset: number,
  fallback: Vec2,
  sideOf: (b: Bond) => number[],
  others: Bond[],
  limit: number,
): { at: Vec2; met: boolean } {
  const at = { x: atoms[atIdx].x, y: atoms[atIdx].y };
  const mine = { on: vadd(from, vscale(vperp(along), offset)), dir: along };
  let best: Vec2 | null = null;
  let bestD = Infinity;
  for (const b of others) {
    const far = b.a1 === atIdx ? b.a2 : b.a1;
    const o = atoms[far];
    if (!o) continue;
    const d = vsub({ x: o.x, y: o.y }, at);
    if (vlen(d) < 1e-9) continue;
    const dir = vnorm(d);
    // Offsets are reported against the bond's own direction, a1 to a2. Here
    // the direction runs from this atom outwards, which is the other way
    // round when the bond ends at this atom rather than starting from it, and
    // a line taken to the wrong side of it is one no end will ever meet.
    const flip = b.a1 === atIdx ? 1 : -1;
    // the two bonds' own directions from the atom; a line belongs to the
    // side of the corner its offset leans towards
    const bisect = vnorm(vadd(outward, dir));
    const sideMine = Math.sign(
      vperp(along).x * offset * bisect.x + vperp(along).y * offset * bisect.y,
    );
    for (const raw of sideOf(b)) {
      const off = raw * flip;
      const sideOther = Math.sign(
        vperp(dir).x * off * bisect.x + vperp(dir).y * off * bisect.y,
      );
      // only ever meet the line on the same side of the corner
      if (sideMine * sideOther < 0) continue;
      const line = { on: vadd(at, vscale(vperp(dir), off)), dir };
      const den = vcross(mine.dir, line.dir);
      if (Math.abs(den) < 1e-6) continue;
      const s = vcross(vsub(line.on, mine.on), line.dir) / den;
      const p = vadd(mine.on, vscale(mine.dir, s));
      const dist = vlen(vsub(p, at));
      if (dist > limit || dist >= bestD) continue;
      best = p;
      bestD = dist;
    }
  }
  return { at: best ?? fallback, met: best != null };
}

/**
 * How far the line beside a double bond stops short of an atom. Where it runs
 * inside the angle the bond makes with another bond there, it ends on the
 * bisector of that angle - its offset over the tangent of half the angle, so
 * 1.5 pt at a 120 degree corner in ACS proportions. With nothing on its side
 * it runs right up to the atom.
 */
function sideLineBack(
  atoms: Atom[],
  atIdx: number,
  outward: Vec2,
  side: Vec2,
  offset: number,
  others: Bond[],
): number {
  const at = atoms[atIdx];
  let back = 0;
  for (const b of others) {
    const o = atoms[b.a1 === atIdx ? b.a2 : b.a1];
    if (!o) continue;
    const d = vsub({ x: o.x, y: o.y }, { x: at.x, y: at.y });
    if (vlen(d) < 1e-9) continue;
    const u = vnorm(d);
    if (vdot(u, side) <= 1e-9) continue;
    const theta = ownMath.acos(Math.max(-1, Math.min(1, vdot(u, outward))));
    if (theta < 1e-6) continue;
    back = Math.max(back, offset / ownMath.tan(theta / 2));
  }
  return back;
}

/** A plain bond: one line, no stereo, nothing else to it. */
function isPlainSingle(b: Bond): boolean {
  return b.order === 1 && (b.stereo == null || b.stereo === "none");
}

/**
 * Where the line of a centred double bond that lies `offset` off it (on the
 * side of its own a1-to-a2 normal) meets a plain bond leaving `atIdx` along
 * `u`: on that bond's own line. The double bond and the plain one each ask
 * this with the same arguments, so they agree on the point exactly.
 */
function centredMeetPoint(
  atoms: Atom[],
  dbl: Bond,
  atIdx: number,
  offset: number,
  u: Vec2,
): Vec2 | null {
  const a = atoms[dbl.a1];
  const c = atoms[dbl.a2];
  const at = atoms[atIdx];
  const d = vnorm(vsub({ x: c.x, y: c.y }, { x: a.x, y: a.y }));
  const n = vperp(d);
  const den = vcross(d, u);
  if (Math.abs(den) < 1e-6) return null;
  // at + n*offset + t*d lies on at + k*u
  const t = (-offset * vcross(n, u)) / den;
  return vadd({ x: at.x, y: at.y }, vadd(vscale(n, offset), vscale(d, t)));
}

/** Where the lines of a double bond sit, either side of its own line. */
function doubleOffsets(
  b: Bond,
  off: number,
  doubleSides?: Map<Bond, number | undefined>,
): number[] {
  if (b.order !== 2) return [];
  const mode = b.doubleMode || "auto";
  if (mode === "center") return [off * 0.5, -off * 0.5];
  if (mode === "left") return [off];
  if (mode === "right") return [-off];
  const sgn = doubleSides?.get(b);
  return sgn == null ? [off * 0.5, -off * 0.5] : [off * sgn];
}

/**
 * The two lines of a double bond drawn centred, each carried on to meet the
 * line of a neighbouring double bond where they share an atom. Left to stop
 * short, consecutive double bonds read as four loose lines rather than a
 * chain. Not at a labelled atom, though: the label has already taken the
 * bond's end, and a line run on from there would cross the letters.
 */
function centredPair(
  p1: Vec2,
  p2: Vec2,
  dir: Vec2,
  n: Vec2,
  off: number,
  widthPx: number,
  bond: Bond,
  atoms: Atom[],
  labelled: (idx: number) => boolean,
  adjBonds?: Map<number, Bond[]>,
  doubleSides?: Map<Bond, number | undefined>,
  joinMinDeg = 20,
): { lines: LineSeg[]; meets: Meet[]; ends: Vec2[] } {
  const half = off * 0.5;
  const limit = off * 2;
  const sideOf = (b: Bond) => doubleOffsets(b, off, doubleSides);
  const others = (idx: number) =>
    labelled(idx)
      ? []
      : (adjBonds?.get(idx) ?? []).filter(
          (b) => b !== bond && b.order === 2 && b.stereo !== "up" && b.stereo !== "down",
        );
  const out: LineSeg[] = [];
  const meets: Meet[] = [];
  const ends: Vec2[] = [];
  for (const sgn of [1, -1]) {
    const o = vscale(n, half * sgn);
    const a = vadd(p1, o);
    const b = vadd(p2, o);
    const endA = mitreOffsetEnd(
      atoms,
      bond.a1,
      p1,
      dir,
      dir,
      half * sgn,
      a,
      sideOf,
      others(bond.a1),
      limit,
    );
    const endB = mitreOffsetEnd(
      atoms,
      bond.a2,
      p2,
      dir,
      vscale(dir, -1),
      half * sgn,
      b,
      sideOf,
      others(bond.a2),
      limit,
    );
    // Not met by a double bond's line: run on to the plain bond on this
    // line's side, the way ACS 1996 draws a centred double bond. That bond
    // still reaches the atom, so the line ends on it partway, and the corner
    // is finished between the line and that bond both ways.
    const plainEnd = (
      atIdx: number,
      outward: Vec2,
      end: { at: Vec2; met: boolean },
    ): { at: Vec2; met: boolean; through?: Vec2 } => {
      if (end.met || labelled(atIdx)) return end;
      const atom = atoms[atIdx];
      let best: Vec2 | null = null;
      let bestU: Vec2 | null = null;
      let bestT = -Infinity;
      for (const nb of adjBonds?.get(atIdx) ?? []) {
        if (nb === bond || !isPlainSingle(nb)) continue;
        const far = atoms[nb.a1 === atIdx ? nb.a2 : nb.a1];
        if (!far) continue;
        const u0 = vsub({ x: far.x, y: far.y }, { x: atom.x, y: atom.y });
        if (vlen(u0) < 1e-9) continue;
        const u = vnorm(u0);
        if (Math.sign(vdot(u, n)) !== Math.sign(sgn)) continue;
        const pt = centredMeetPoint(atoms, bond, atIdx, half * sgn, u);
        if (!pt) continue;
        // A bond leaving nearly straight on is met far behind the atom, or
        // nowhere: past 20 degrees off straight on the line meets it, closer
        // than that it stops at the atom like any line with nothing to meet.
        const behind = -vdot(vsub(pt, { x: atom.x, y: atom.y }), outward);
        if (behind > half / ownMath.tan((joinMinDeg * Math.PI) / 180)) continue;
        // the first plain bond the line reaches, coming in from the bond
        const t = vdot(vsub(pt, { x: atom.x, y: atom.y }), outward);
        if (t > bestT) {
          best = pt;
          bestU = u;
          bestT = t;
        }
      }
      return best && bestU ? { at: best, met: true, through: bestU } : end;
    };
    const endA2 = plainEnd(bond.a1, dir, endA);
    const endB2 = plainEnd(bond.a2, vscale(dir, -1), endB);
    endA.at = endA2.at;
    endA.met = endA2.met;
    endB.at = endB2.at;
    endB.met = endB2.met;
    const along = vnorm(vsub(endB.at, endA.at));
    if (endA.met) meets.push({ at: endA.at, dir: along });
    else ends.push(endA.at);
    if (endB.met) meets.push({ at: endB.at, dir: vscale(along, -1) });
    else ends.push(endB.at);
    for (const e of [endA2, endB2]) {
      if (!e.through) continue;
      meets.push({ at: e.at, dir: e.through }, { at: e.at, dir: vscale(e.through, -1) });
    }
    out.push({
      x1: endA.at.x,
      y1: endA.at.y,
      x2: endB.at.x,
      y2: endB.at.y,
      widthPx,
    });
  }
  return { lines: out, meets, ends };
}

/**
 * Whether the bond a corner's cut follows carries on from that corner, so that
 * the wedge's outline goes over into the bond's there. A cut runs through the
 * atom and out the other side of it, where there is no bond: the corner there
 * sticks out free, as at a CH2OH drawn on a wedge, the one away from the OH.
 */
function runsOnFrom(corner: Vec2, atom: Vec2, bond: Neighbour): boolean {
  const out = vdot(vsub(corner, atom), bond.dir);
  return out > 0 && out < bond.run;
}

/** Where two cuts cross: the point both bonds' outlines meet at. */
function cutsCross(a: Cut, b: Cut): Vec2 | null {
  const den = vcross(a.dir, b.dir);
  if (Math.abs(den) < 1e-6) return null;
  const s = vcross(vsub(b.on, a.on), b.dir) / den;
  return vadd(a.on, vscale(a.dir, s));
}

/**
 * Slides a base corner along the wedge's edge until it sits on the cut, or
 * gives up. A bond leaving the atom at a shallow angle to the wedge meets that
 * edge far away; cutting to it would draw the wedge out into a spike instead
 * of tidying its end, and a square end there is no worse than any other bond
 * end, so the corner is left alone.
 */
function cornerOnCut(
  cut: Cut | null,
  corner: Vec2,
  tipCorner: Vec2,
  intoWedge: number,
): Vec2 | null {
  if (!cut) return null;
  const e = vnorm(vsub(tipCorner, corner));
  const den = vcross(e, cut.dir);
  // nearly parallel to the edge: the cut would run off to infinity
  if (Math.abs(den) < 1e-6) return null;
  const t = vcross(vsub(cut.on, corner), cut.dir) / den;
  if (t > intoWedge || t < -cut.reach) return null;
  return vadd(corner, vscale(e, t));
}

/**
 * Replaces each corner of a polygon with an arc of `radius`, the way a round
 * join does. The radius is reduced where an edge is too short to give it room,
 * so a wedge's narrow end becomes a semicircle rather than losing its shape.
 *
 * Only corners that stick out are rounded, and only those `soften` allows. A
 * corner that folds inwards, or one that a bond runs into, keeps its point:
 * rounding it would scoop out the join instead of softening a free edge.
 */
export function roundPolyCorners(
  points: Vec2[],
  radius: number,
  soften?: boolean[],
  segments = 4,
): Vec2[] {
  const n = points.length;
  if (n < 3 || radius <= 0) return points;
  // which way the outline is wound, so a corner can be told from a dent
  let twice = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const q = points[(i + 1) % n];
    twice += p.x * q.y - q.x * p.y;
  }
  const winding = twice >= 0 ? 1 : -1;
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const b = points[i];
    const a = points[(i - 1 + n) % n];
    const c = points[(i + 1) % n];
    if (soften && !soften[i]) {
      out.push(b);
      continue;
    }
    if (vcross(vsub(b, a), vsub(c, b)) * winding < 0) {
      out.push(b);
      continue;
    }
    const v1 = vsub(a, b);
    const v2 = vsub(c, b);
    const l1 = vlen(v1);
    const l2 = vlen(v2);
    if (l1 < 1e-9 || l2 < 1e-9) {
      out.push(b);
      continue;
    }
    const u1 = vscale(v1, 1 / l1);
    const u2 = vscale(v2, 1 / l2);
    const cosA = Math.max(-1, Math.min(1, u1.x * u2.x + u1.y * u2.y));
    const angle = ownMath.acos(cosA);
    // straight or folded back on itself: nothing to round
    if (angle < 1e-3 || Math.PI - angle < 1e-3) {
      out.push(b);
      continue;
    }
    const half = angle / 2;
    // keep the arc inside both edges, sharing each with the next corner
    const dist = Math.min(radius / ownMath.tan(half), l1 / 2, l2 / 2);
    const r = dist * ownMath.tan(half);
    const t1 = vadd(b, vscale(u1, dist));
    const t2 = vadd(b, vscale(u2, dist));
    const bis = vnorm(vadd(u1, u2));
    const centre = vadd(b, vscale(bis, r / ownMath.sin(half)));
    const a1 = ownMath.atan2(t1.y - centre.y, t1.x - centre.x);
    const a2 = ownMath.atan2(t2.y - centre.y, t2.x - centre.x);
    let sweep = a2 - a1;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    while (sweep < -Math.PI) sweep += 2 * Math.PI;
    const steps = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 8)));
    const count = Math.max(steps, segments);
    for (let k = 0; k <= count; k++) {
      const ang = a1 + (sweep * k) / count;
      out.push({
        x: centre.x + r * ownMath.cos(ang),
        y: centre.y + r * ownMath.sin(ang),
      });
    }
  }
  return out;
}

/**
 * Fills the notches where bonds meet at an atom the way a mitre join does:
 * for each gap between two bonds, out to the point where the outlines of the
 * two would cross. A gap too shallow for that is cut off square instead.
 */
export function mitreJoinPolys(
  centre: Vec2,
  dirs: Vec2[],
  halfWidth: number,
  miterLimit = 4,
): Poly[] {
  if (dirs.length < 2 || halfWidth <= 0) return [];
  const round = [...dirs].sort(
    (a, b) => ownMath.atan2(a.y, a.x) - ownMath.atan2(b.y, b.x),
  );
  const out: Poly[] = [];
  for (let i = 0; i < round.length; i++) {
    const d1 = round[i];
    const d2 = round[(i + 1) % round.length];
    // the two outlines facing the gap that runs anticlockwise from d1 to d2
    const e1 = vadd(centre, vscale(vperp(d1), halfWidth));
    const e2 = vsub(centre, vscale(vperp(d2), halfWidth));
    const den = vcross(d1, d2);
    let apex: Vec2 | null = null;
    if (Math.abs(den) > 1e-6) {
      const s = vcross(vsub(e2, e1), d2) / den;
      const p = vadd(e1, vscale(d1, s));
      if (vlen(vsub(p, centre)) <= halfWidth * miterLimit) apex = p;
    }
    out.push({
      points: apex ? [centre, e1, apex, e2] : [centre, e1, e2],
    });
  }
  return out;
}

/**
 * A broad end at `p`: the wide end of a wedge, or either end of a bold bond,
 * `half` either side of the bond, which leaves `p` along `dir`. It is cut
 * along the bonds that continue from the atom - following each of them where
 * there are two, which dents the middle of the cut inwards - and square
 * across where nothing does. `farL` and `farR` are the corners at the other
 * end, on the left and right of `dir`, which no corner may slide past;
 * `capHalf` is how far a square end reaches back past an atom other bonds
 * meet at, to cover the join there.
 *
 * Returns the end's outline from its left corner to its right, and which of
 * those points are free corners that rounding may soften.
 */
function broadEnd(
  p: Vec2,
  dir: Vec2,
  half: number,
  neighbours: Neighbour[],
  farL: Vec2,
  farR: Vec2,
  capHalf: number,
  rule: CutRule = ACS_CUT_RULE,
): { points: Vec2[]; soften: boolean[] } {
  const nb = vscale(vperp(dir), half);
  const cutL = baseCut(p, 1, dir, neighbours, rule);
  const cutR = baseCut(p, -1, dir, neighbours, rule);
  // A corner may slide towards the far end as far as the far corner and no
  // further, and back past the atom as far as the cut it follows allows.
  const squareL = vadd(p, nb);
  const squareR = vsub(p, nb);
  const cornerL = cornerOnCut(cutL, squareL, farL, vlen(vsub(farL, squareL)));
  const cornerR = cornerOnCut(cutR, squareR, farR, vlen(vsub(farR, squareR)));
  // Either both corners follow their cut or neither does. One alone leaves the
  // end slewed across the bond, which at some angles no longer covers the
  // atom at all and cuts the bonds there adrift.
  const mitredL = cornerR ? cornerL : null;
  const mitredR = cornerL ? cornerR : null;
  // A square end left at an atom other bonds meet would stop right at the
  // atom, and the cap that fills the join there would bulge out of it. Reach
  // the cap's width past the atom instead, so the end covers it.
  const back =
    neighbours.length > 0
      ? vscale(dir, -Math.min(capHalf, half))
      : { x: 0, y: 0 };
  const baseL = mitredL ?? vadd(squareL, back);
  const baseR = mitredR ?? vadd(squareR, back);
  const points = [baseL];
  // A corner the bond it is cut along carries on from is not a free corner
  // and must stay as it is; the rest may be softened - one on the other side
  // of the atom from that bond, and one on a cut straight across the end, for
  // a bond running straight on, as well.
  const free = (mitred: Vec2 | null, cut: Cut | null) => !mitred || !cut || !!cut.square || !runsOnFrom(mitred, p, neighbours[cut.key]);
  const soften = [free(mitredL, cutL)];
  const close =
    mitredL && mitredR && cutL && cutR && cutL.key !== cutR.key
      ? centredClose(p, neighbours, cutL.key, cutR.key)
      : null;
  if (close) {
    // one of the two is a centred double bond: the end closes the gap between
    // its lines (see centredClose)
    points.push(close);
    soften.push(false);
  } else if (mitredL && mitredR && cutL && cutR && cutL.key !== cutR.key) {
    // Two bonds carry on from the end, so the cut follows one on each side
    // and turns between them.
    const edge = vsub(baseR, baseL);
    const n = vperp(edge);
    const outwards = n.x * dir.x + n.y * dir.y >= 0 ? 1 : -1;
    const inwards =
      ((p.x - baseL.x) * n.x + (p.y - baseL.y) * n.y) * outwards > 0;
    if (inwards) {
      // the turn is inwards: stop at the atom rather than at where the two
      // outlines cross, which is further out than anything else there reaches
      // and would show a sliver of background through the join
      points.push(p);
      soften.push(false);
    } else {
      // the turn is outwards - a bond carrying straight on through the end
      // puts it there - so follow both cuts to where they meet
      const cross = cutsCross(cutL, cutR);
      if (cross && vlen(vsub(cross, p)) <= half) {
        points.push(cross);
        soften.push(false);
      }
    }
  }
  points.push(baseR);
  soften.push(free(mitredR, cutR));
  return { points, soften };
}

/**
 * Where a broad end between two bonds turns when one of them is a centred
 * double bond, or null when neither or both are. A centred double bond has
 * no line along its own: its near line runs into the end, which follows that
 * line's edge, and its far line runs on to meet the other bond. Between them
 * is a gap, open towards the atom. A turn at the atom would cut back across
 * it and leave the other bond's square end standing in it; a straight cut
 * from corner to corner would leave the atom out. Turning at the corner of
 * the other bond's end on the gap's side closes the gap with one straight
 * edge and takes that end in whole.
 */
function centredClose(
  p: Vec2,
  neighbours: Neighbour[],
  keyL: number,
  keyR: number,
): Vec2 | null {
  const a = neighbours[keyL];
  const b = neighbours[keyR];
  if (!a || !b || a.centred === b.centred) return null;
  const [double, other] = a.centred ? [a, b] : [b, a];
  // (the gap's side is told by where the double bond lies from the other)
  const n = vperp(other.dir);
  const towardsDouble = vdot(n, double.dir) >= 0 ? 1 : -1;
  // the other bond's own line's half width, on that side
  const half = towardsDouble > 0 ? other.plus - Math.max(0, ...other.lines) : other.minus - Math.max(0, ...other.lines.map((v) => -v));
  return vadd(p, vscale(n, towardsDouble * half));
}

/**
 * Solid wedge. Neither end is a point: the narrow end is as wide as a plain
 * bond so the join at an atom is as clean as a line-to-line one, and the wide
 * end is a broad end, cut along the bonds that continue from its atom.
 * `tipAtLabel` says a label has taken the narrow end, which then stops where
 * a line would.
 */
function buildWedgeTriangle(
  p1: Vec2,
  p2: Vec2,
  baseHalfWorld: number,
  tipHalfWorld: number,
  baseNeighbours: Neighbour[] = [],
  round = false,
  tipAtLabel = false,
  rule: CutRule = ACS_CUT_RULE,
  squareBase = false,
): Poly {
  const dir = vnorm(vsub(p2, p1));
  // Keep a taper even when the minimum line width would otherwise make the
  // narrow end as wide as the base (very low zoom).
  const tipHalf = Math.min(tipHalfWorld, baseHalfWorld * 0.5);
  const nt = vscale(vperp(dir), tipHalf);
  // Reach just past the atom so the flat tip overlaps the bonds meeting there,
  // the way a mitred line join does. At a label there is nothing to overlap:
  // a square end stops flat where the line would, and a round one is rounded
  // about that point, as a line's cap is.
  const tip = vadd(p2, vscale(dir, tipAtLabel && !round ? 0 : tipHalf));
  const tipL = vadd(tip, nt);
  const tipR = vsub(tip, nt);
  const base = broadEnd(
    p1,
    dir,
    baseHalfWorld,
    baseNeighbours,
    tipL,
    tipR,
    tipHalfWorld,
    rule,
  );
  const points = [...base.points, tipR, tipL];
  // (a base another shape in perspective meets is kept square: see buildBoldBar)
  const soften = [...base.soften.map((v) => v && !squareBase), true, true];
  if (!round) return { points };
  // Rounding a broad end's corner draws it in a little - the more, the more
  // the wedge tapers: the corners rounded at its full width are set out
  // across the bond by as much, so that it is as broad as the style says.
  const across = vperp(dir);
  const off = (q: Vec2) => vdot(vsub(q, p1), across);
  const outer = points.map((q, i) => i < base.points.length && soften[i] && Math.abs(Math.abs(off(q)) - baseHalfWorld) <= 1e-6 * baseHalfWorld);
  let shaped = points;
  for (let k = 0; k < 3 && outer.some(Boolean); k++) {
    const rounded = roundPolyCorners(shaped, tipHalf, soften);
    const short = (side: 1 | -1) => baseHalfWorld - rounded.reduce((m, q) => Math.max(m, side * off(q)), -Infinity);
    const left = short(1);
    const right = short(-1);
    if (Math.abs(left) < 1e-9 * baseHalfWorld && Math.abs(right) < 1e-9 * baseHalfWorld) break;
    shaped = shaped.map((q, i) => (outer[i] ? vadd(q, vscale(across, off(q) >= 0 ? left : -right)) : q));
  }
  return { points: roundPolyCorners(shaped, tipHalf, soften) };
}

/**
 * A bold bond, as ACS 1996 draws it: a bar `half` either side of the line,
 * each end a broad end cut along the bonds continuing from its atom, as a
 * wedge's wide end is. Round ends round its free corners as a line's end is
 * rounded, by half a line's width, so an end that meets nothing is a
 * rectangle's with rounded corners, not a half circle (the maintainer,
 * 2026-10-24) - but for one another of a ring in perspective's shapes is
 * broad at (`square1`, `square2`): that end stays square, the outer corner
 * between the two filled after (perspectiveCorners).
 */
function buildBoldBar(
  p1: Vec2,
  p2: Vec2,
  half: number,
  lineHalf: number,
  neighbours1: Neighbour[],
  neighbours2: Neighbour[],
  round: boolean,
  rule: CutRule = ACS_CUT_RULE,
  square1 = false,
  square2 = false,
): Poly {
  const dir = vnorm(vsub(p2, p1));
  const n = vscale(vperp(dir), half);
  // each end may reach no further than the middle of the bar
  const mid = vscale(vadd(p1, p2), 0.5);
  const end1 = broadEnd(p1, dir, half, neighbours1, vadd(mid, n), vsub(mid, n), lineHalf, rule);
  const back = vscale(dir, -1);
  const end2 = broadEnd(p2, back, half, neighbours2, vsub(mid, n), vadd(mid, n), lineHalf, rule);
  const points = [...end1.points, ...end2.points];
  const soften = [...end1.soften.map((v) => v && !square1), ...end2.soften.map((v) => v && !square2)];
  return {
    points: round ? roundPolyCorners(points, lineHalf, soften) : points,
  };
}

/** A free end of a line, rounded where ends are: `share` of a whole line's round end, where its line was thinned (a squeezed hash's or dash's). */
type FreeEnd = Vec2 & { share?: number };

/**
 * The fewest hashes a hashed bond or wedge is drawn with where the style asks
 * for it (`fewestHashes`; Meno's own styles, the maintainer, 2026-10-24; a
 * journal's style keeps its spacing exactly, the maintainer, 2026-10-27),
 * and the fewest dashes of a dashed bond in every style (IUPAC GR-1.3): two
 * read as a pair of lines - an equals sign - and three are the fewest that
 * read as a row along the bond, a wedge's widening from hash to hash. Where
 * the spacing gives fewer, they come closer; where not even a line width's
 * gap is left, the gaps give way and the count stands.
 */
export const FEWEST_HASHES = 3;

/**
 * The hashes of a hashed wedge, from `narrow` (the stereocentre) along `dir`,
 * over `start`..`end` of the bond, measured from the narrow atom.
 *
 * ACS 1996 draws it as a solid wedge cut into hashes: an outline running from
 * `startHalf` either side at `start` - half a line width, for a wedge - to
 * `wideHalf` at `end`, and each hash the part of it one line width deep - a trapezoid, its ends following the
 * outline. The first hash sits flush with `start` and the last with `end`,
 * and as many lie between as fit at least the hash spacing apart, spread
 * evenly - but, where the style asks, never fewer than `fewest`: as many a
 * line width clear of each other, and where not even that fits, the gaps and
 * the hashes narrower together: a short one, to a label, still reads as hashed. Those it is given so, from a bare narrow atom (`root`),
 * are set at even steps from it - each gap the same, the first from the
 * atom as well, the last flush with `end` (the maintainer, 2026-10-28): not
 * the first a hash spacing out and the rest crowded after it. From a label,
 * the first is flush with it, as ever, and the rest even after it. Round ends make each hash a line with a cap at either end instead,
 * reaching across the outline as far as the trapezoid does at its middle.
 */
function buildHashes(
  narrow: Vec2,
  dir: Vec2,
  start: number,
  end: number,
  startHalf: number,
  wideHalf: number,
  spacing: number,
  lineWidth: number,
  round: boolean,
  fewest = 1,
  root = 0,
): { lines: LineSeg[]; polys: Poly[]; ends: Vec2[] } {
  const out = { lines: [] as LineSeg[], polys: [] as Poly[], ends: [] as Vec2[] };
  if (!(end > 0) || !(lineWidth > 0)) return out;
  // Too short for more than one: a single hash, flush with the wide end.
  const from = Math.max(0, Math.min(start, end - lineWidth));
  const n = vperp(dir);
  let depth = Math.min(lineWidth, end - from);
  let first = from + depth / 2;
  let last = end - depth / 2;
  const spaced = spacing > 0 ? 1 + Math.floor((last - first) / spacing + 1e-9) : 1;
  // (more than the spacing gives: as many as fit, each a line width deep and a line width clear - from the first on, or,
  // where the first would stand off the root - a bare atom's spacing - from the root on, never fewer that way)
  const base = Math.max(0, Math.min(root, from));
  const offRoot = from > base + 1e-9;
  const fromFirst = 1 + Math.floor((last - first) / (2 * lineWidth) + 1e-9);
  const fit = offRoot ? Math.max(fromFirst, Math.floor((last - base) / (2 * lineWidth) + 1e-9)) : fromFirst;
  let count = Math.max(spaced, Math.min(fewest, fit));
  // (and where not even that many fit a line width clear, the count still wins (GR-1.3: three at least): the gaps give way,
  // each as deep as a hash, the hashes thinner where they must be to stay apart - from the first on, or from the root where
  // the first stands off it, the gap before the first as deep as the rest: (2 count + 1/2) depths from the root to the end)
  let squeezed = false;
  if (count < fewest && end - from > 0) {
    count = fewest;
    depth = Math.min(lineWidth, offRoot ? (end - base) / (2 * fewest + 0.5) : (end - from) / (2 * fewest - 1));
    first = from + depth / 2;
    last = end - depth / 2;
    squeezed = true;
  }
  // (set from the root where it stands off it: at a label the first is flush, and the rest even after it)
  const even = (squeezed || count > spaced) && offRoot;
  // half the outline's width, a distance `at` from the narrow atom: from where the hashes start
  const o = even ? base : from;
  const halfAt = (at: number) =>
    Math.max(0, startHalf + (wideHalf - startHalf) * ((at - o) / (end - o)));
  const point = (at: number, side: number) =>
    vadd(narrow, vadd(vscale(dir, at), vscale(n, side)));
  for (let k = 0; k < count; k++) {
    const at = even ? base + ((last - base) * (k + 1)) / count : count > 1 ? first + ((last - first) * k) / (count - 1) : last;
    if (round) {
      // (a line across, a line width thick - as thick as the hash is deep, where three were squeezed in: `widthPx` its share of a line's)
      const half = Math.max(0, halfAt(at) - depth / 2);
      const a = point(at, half);
      const b = point(at, -half);
      out.lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, widthPx: depth / lineWidth });
      // (its round ends as thin as its line)
      const share = depth / lineWidth;
      const ea: FreeEnd = { ...a, share };
      const eb: FreeEnd = { ...b, share };
      out.ends.push(ea, eb);
    } else {
      const near = at - depth / 2;
      const far = at + depth / 2;
      out.polys.push({
        points: [
          point(near, halfAt(near)),
          point(far, halfAt(far)),
          point(far, -halfAt(far)),
          point(near, -halfAt(near)),
        ],
      });
    }
  }
  return out;
}

/**
 * A dashed bond: dashes of `dash` along the line from `p1` to `p2`, one flush
 * with each end and as many between as leave gaps of at least `gap`, spread
 * evenly - three at least, however short (IUPAC GR-1.3). Where three do not
 * fit so, the gaps close up first, to a line width `lineWidth` seen between
 * two dashes - past the round caps (`cap`, each dash's end reaching that far
 * beyond it) - then the dashes shorten, down to the caps alone, round dots.
 */
function buildDashes(p1: Vec2, p2: Vec2, dash: number, gap: number, lineWidth = 0, cap = 0): LineSeg[] {
  const d = vsub(p2, p1);
  const L = vlen(d);
  if (!(L > 0)) return [];
  const seg = (a: number, b: number): LineSeg => {
    const u = vscale(d, 1 / L);
    const s = vadd(p1, vscale(u, a));
    const e = vadd(p1, vscale(u, b));
    return { x1: s.x, y1: s.y, x2: e.x, y2: e.y, widthPx: 0 };
  };
  if (!(dash > 0)) return [seg(0, L)];
  // (three dashes at least, GR-1.3: on a short bond the gaps give way first, to a line width seen between two, then the dashes)
  const count = Math.max(FEWEST_HASHES, Math.floor((L + gap) / (dash + gap) + 1e-9));
  const least = lineWidth + 2 * cap;
  // (the dashes kept whole where they fit at the style's gap, or with a line width seen between them; else shortened to that -
  // never shorter than they are wide where their ends are square, a round end's dot at the least - and where not even that
  // fits, the line thinner, dashes and gaps alike: three marks seen apart, however short)
  const shortest = cap > 0 ? 0 : lineWidth;
  const whole = count * dash + (count - 1) * gap <= L + 1e-9 || (L - count * dash) / (count - 1) >= least;
  let size = whole ? dash : Math.max(shortest, (L - (count - 1) * least) / count);
  let thin = 1;
  if (!whole && count * size + (count - 1) * least > L + 1e-9 && lineWidth > 0) {
    // (round: dots a width w across, w seen between two - L = 4w past the ends' caps; square: dashes and gaps w - L = 5w)
    const w = cap > 0 ? L / (2 * count - 2) : L / (2 * count - 1);
    thin = Math.min(1, w / lineWidth);
    size = cap > 0 ? 0 : w;
  }
  const g = (L - count * size) / (count - 1);
  const out: LineSeg[] = [];
  for (let k = 0; k < count; k++) {
    const at = k * (size + g);
    out.push({ ...seg(at, at + size), widthPx: thin });
  }
  return out;
}

/**
 * A dative bond: a line from the donor `from` to the acceptor `to`, and a
 * filled head at the acceptor's end, its point where the line would end.
 */
function buildDativeArrow(
  from: Vec2,
  to: Vec2,
  headLength: number,
  headHalf: number,
): { line: LineSeg | null; head: Poly } {
  const d = vsub(to, from);
  const L = vlen(d);
  const u = L > 0 ? vscale(d, 1 / L) : { x: 1, y: 0 };
  const length = Math.min(headLength, L);
  const base = vsub(to, vscale(u, length));
  const n = vscale(vperp(u), headHalf);
  // the line runs into the head, so no sliver shows between them
  const into = vsub(to, vscale(u, length / 2));
  return {
    line:
      L > length
        ? { x1: from.x, y1: from.y, x2: into.x, y2: into.y, widthPx: 0 }
        : null,
    head: { points: [vadd(base, n), to, vsub(base, n)] },
  };
}

/**
 * Whether a wavy bond's wave starts at its a1: the stereocentre, the atom
 * with more bonds, or a1 when they have as many. The drawing and the caps at
 * its atoms both ask this, so that they cannot come to disagree about which
 * end the wave reaches.
 */
function wavyFromA1(bond: Bond, deg?: Map<number, number>): boolean {
  return (deg?.get(bond.a1) || 0) >= (deg?.get(bond.a2) || 0);
}

/**
 * How many steps a wavy bond's turn is drawn in: even in angle, so a turn
 * stays round - about 2 px each on screen.
 */
function waveSteps(amp: number, half: number, zoom: number): number {
  return Math.max(12, Math.min(64, Math.ceil((Math.PI * Math.max(amp, half / 2) * zoom) / 2)));
}

/**
 * A wavy bond, as ACS 1996 draws it: half circles alternately either side of
 * the line - half ellipses, if the amplitude is not a quarter of the period -
 * starting on the line at `from`, the stereocentre, and swinging first to the
 * right going out. The wave is made of quarter turns, as many as fit between
 * the two atoms, so it ends either back on the line or at the top of a turn.
 * Only `start`..`end` of it is drawn, measured from `from`: a label cuts the
 * wave where it is rather than squeezing it into less room - unless fewer
 * than three half-waves would be seen, when the period shortens (GR-1.3).
 */
function buildWavySegments(
  from: Vec2,
  to: Vec2,
  start: number,
  end: number,
  styleAmp: number,
  period: number,
  zoom: number,
): LineSeg[] {
  const dir = vnorm(vsub(to, from));
  // to the right, going out
  const right = vscale(vperp(dir), -1);
  let amp = styleAmp;
  let half = period / 2;
  if (!(half > 0)) return [];
  // (three half-waves at least seen between `start` and `end`, IUPAC GR-1.3: where the style's period gives fewer - a short
  // bond, or one a label cuts - a shorter period, a whole number of half-waves to the end, the amplitude in proportion)
  const reach = Math.min(end, vlen(vsub(to, from)));
  const seen = (h: number) => Math.floor(reach / h + 1e-9) - Math.ceil(start / h - 1e-9);
  if (reach > start && seen(half) < FEWEST_HASHES) {
    for (let n = FEWEST_HASHES; n <= 64; n++) {
      const h = reach / n;
      if (seen(h) >= FEWEST_HASHES) {
        amp *= h / half;
        half = h;
        break;
      }
    }
  }
  const quarters = Math.floor(vlen(vsub(to, from)) / (half / 2) + 1e-9);
  const last = Math.min(end, (quarters * half) / 2);
  if (!(last > start)) return [];
  // A point on the wave, a distance `u` along the line: turn k runs from
  // k half-waves out to k + 1, as an angle from 0 to pi about its middle.
  const at = (u: number): Vec2 => {
    const k = Math.min(Math.floor(u / half), Math.max(0, Math.ceil(last / half) - 1));
    const phi = ownMath.acos(Math.max(-1, Math.min(1, 1 - (2 * (u - k * half)) / half)));
    return waveAt(k, phi);
  };
  const waveAt = (k: number, phi: number): Vec2 => {
    const along = k * half + (half / 2) * (1 - ownMath.cos(phi));
    const side = (k % 2 === 0 ? 1 : -1) * amp * ownMath.sin(phi);
    return vadd(from, vadd(vscale(dir, along), vscale(right, side)));
  };
  const perTurn = waveSteps(amp, half, zoom);
  const points: Vec2[] = [at(start)];
  const firstTurn = Math.floor(start / half);
  for (let k = firstTurn; k * half < last; k++) {
    for (let i = 1; i <= perTurn; i++) {
      const phi = (Math.PI * i) / perTurn;
      const along = k * half + (half / 2) * (1 - ownMath.cos(phi));
      if (along <= start + 1e-12) continue;
      if (along >= last - 1e-12) break;
      points.push(waveAt(k, phi));
    }
  }
  points.push(at(last));
  const out: LineSeg[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (vlen(vsub(b, a)) < 1e-12) continue;
    out.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, widthPx: 0 });
  }
  return out;
}

/**
 * Whether an atom with bonds is drawn with its label: anything but a
 * carbon, and a carbon when every carbon is, when it is one isotope in
 * particular (¹³C), or - where the style has it so - when it is charged or
 * has an electron unpaired. Otherwise a carbon is its bonds' meeting, and
 * its charge sits beside it.
 */
export function showsLabel(
  a: Pick<Atom, "el" | "charge" | "radical" | "isotope" | "valence" | "shown">,
  opts: Pick<LayoutOptions, "showCarbonLabels" | "showChargedCarbons">,
): boolean {
  return (
    opts.showCarbonLabels ||
    a.el !== "C" ||
    !!a.shown ||
    !!a.isotope ||
    // (a carbon of other than four bonds' valence says so: its hydrogens with it)
    (a.valence != null && a.valence !== 4) ||
    (!!opts.showChargedCarbons && (!!a.charge || !!a.radical)) ||
    // (two electrons of its own, paired or not, sit round a symbol: Brecher 2008, GR-5.3 finds the C preferable, and its carbenes all have it)
    a.radical === "singlet" ||
    a.radical === "triplet"
  );
}

const ELEMENT_SYMBOLS = new Set(ELEMENTS.map((e) => e.symbol));

/**
 * Each atom's bond orders summed as its label's H are counted from them (`labelHydrogens`): toward its own valence (a dative bond
 * as perception/hydrogens `valenceOrder` counts it, at either end; a line to a metal that binds its ligand face-on what the metal takes,
 * perception/faceOn; a plain line that holds a donor's pair what an arrow takes, perception/plainPair), toward a valence a file sets
 * (molecule `setValenceOrder`), and its bonds to metals.
 */
export function bondValenceSums(atoms: readonly Atom[], bonds: readonly Bond[]): { orderSum: Map<number, number>; setSum: Map<number, number>; toMetals: Map<number, number> } {
  const orderSum = new Map<number, number>();
  const setSum = new Map<number, number>();
  const toMetals = new Map<number, number>();
  const add = (to: Map<number, number>, i: number, order: number) => void to.set(i, (to.get(i) ?? 0) + order);
  // (a bond to a ring's centre names the ring's atoms by id, and is counted by their places; a wedge's narrow end is a place already)
  const placeOf = bonds.some((b) => b.endpoints?.length) ? new Map(atoms.map((a, i) => [a.id, i])) : null;
  const bound = (b: Bond) => (placeOf && b.endpoints?.length ? { endpoints: b.endpoints.flatMap((id) => placeOf.get(id) ?? []) } : {});
  const [lines, orders] = [bonds.map((b) => ({ ...b, a: b.a1, b: b.a2, dative: bondKind(b) === "dative", ...bound(b), ...(b.stereo === "up" || b.stereo === "down" ? { wedgeAt: b.narrow ?? b.a1 } : {}) })), bonds.map((b) => b.order)];
  for (const b of lines) for (const i of [b.a, b.b]) add(setSum, i, setValenceOrder(b, atoms[i]?.el));
  // (its hydrogens told of an atom a file sets the valence of: a BH3's count with its boron's bonds, an alkene's with its carbon's)
  const told = atoms.map((a, i) => (a.valence != null ? { ...a, hs: Math.max(0, a.valence - (setSum.get(i) ?? 0)) } : a));
  const faceOn = faceOnValence(told, lines, orders);
  lines.forEach((b, k) => {
    for (const [i, j] of [[b.a, b.b], [b.b, b.a]] as const) {
      const order = faceOn?.lines.get(k) ?? valenceOrder(b, atoms[i]?.el, i === b.b ? atoms[j]?.el : undefined);
      add(orderSum, i, order);
      if (metal.has(atoms[j]?.el ?? "")) add(toMetals, i, order);
    }
  });
  faceOn?.held.forEach((order, i) => [orderSum, toMetals].forEach((sum) => add(sum, i, order)));
  for (const pair of plainPairs(told, lines, orders, atoms.map((_, i) => orderSum.get(i) ?? 0), faceOn?.lines)) {
    if (!pair.told) continue;
    const more = lentMore(atoms[pair.donor].el);
    add(orderSum, pair.donor, more);
    if (metal.has(atoms[pair.taker].el)) add(toMetals, pair.donor, more);
    add(orderSum, pair.taker, -1);
  }
  return { orderSum, setSum, toMetals };
}

/** An atom's H as its label writes them: by a valence the file sets, what its bonds leave of it - else by its own valence. */
export function labelHydrogens(
  a: Atom,
  i: number,
  sums: ReturnType<typeof bondValenceSums>,
  opts: Pick<LayoutOptions, "showImplicitHydrogens">,
): number {
  if (opts.showImplicitHydrogens === false) return 0;
  return a.valence != null
    ? Math.max(0, a.valence - (sums.setSum.get(i) ?? 0))
    : implicitHydrogens(a.el, sums.orderSum.get(i) ?? 0, a.charge ?? 0, a.radical, sums.toMetals.get(i) ?? 0);
}

export { LABEL_SIDE_CLEAR_DEG };
const SIDE_WAYS: Record<LabelSide, Vec2> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, above: { x: 0, y: 1 }, below: { x: 0, y: -1 } };

/**
 * The atom a group's label is written from, where what it carries can stand on a line of its own over or under it - the N of NMOM and
 * NBoc, the C of CHPh -, else null: on two bonds or more (`bonds`: each one's order, and the atom it leads to), the label no piece of a
 * chain, whose other end has a bond too (OCH2O), and more to it than the symbol and a charge. The one rule of a group's two lines: set
 * by the drawing where the row would lie on a bond (`buildTextLabels`), and by hand (`groupSides`).
 */
function overOrUnder(a: Atom, bonds: readonly { order: number; to: Atom }[]): string | null {
  if (bonds.length < 2) return null;
  const symbol = symbolFirst(a.el);
  return symbol && chargeWritten(a.el)?.body !== symbol && !pieceBetween(a, bonds) ? symbol : null;
}

/**
 * The sides the label of each atom of `only`, by index, takes where it is a group's, however its bonds lie: left and right for one of
 * more than one letter (OMe, CO2Et, PPh3), and above and below too for an atom written with what it carries between its bonds (NMOM,
 * NBoc, NMe: `overOrUnder`); none for a lone letter. An element's label is not in it.
 */
export function groupSides(atoms: readonly Atom[], bonds: readonly Bond[], only: readonly number[]): Map<number, LabelSide[]> {
  const out = new Map<number, LabelSide[]>();
  const on = new Map<number, { order: number; to: Atom }[]>();
  for (const i of only) if (atoms[i] && (!ELEMENT_SYMBOLS.has(atoms[i].el) || atoms[i].abbrev)) on.set(i, []);
  if (!on.size) return out;
  for (const b of bonds) {
    for (const [i, j] of [[b.a1, b.a2], [b.a2, b.a1]] as const) if (atoms[j]) on.get(i)?.push({ order: orderAsWritten(b), to: atoms[j] });
  }
  for (const [i, ways] of on) {
    const letters = labelRuns(atoms[i].el).filter((r) => !r.mark).reduce((n, r) => n + [...r.text].length, 0);
    out.set(i, letters <= 1 ? [] : overOrUnder(atoms[i], ways) ? [...LABEL_SIDES] : ["left", "right"]);
  }
  return out;
}

/** A bond's order as the labels at its ends are read by it. */
const orderAsWritten = (b: Bond): number => valenceOrder({ ...b, dative: bondKind(b) === "dative" });

/**
 * The sides each atom's label (of those `only` names, by index; all, unset) can be set to run to and drawn so: of the sides its
 * label takes - left and right, and above and below, for an element's label with H to place (OH, NH, NH2); a group's as `groupSides`
 * has them - those no bond of it leaves toward: each bond more than
 * `LABEL_SIDE_CLEAR_DEG` from the side's way, so that the H or the group never sits on a bond, nor a bond comes out of them. None
 * for an atom drawn with no label, a label with nothing to place (Cl, a lone letter, an Rgroup, an atom list) or a haptic bond's
 * centre. One pass over the bonds, however many atoms are asked.
 */
export function labelSidesFree(
  atoms: readonly Atom[],
  bonds: readonly Bond[],
  opts: Pick<LayoutOptions, "showImplicitHydrogens" | "showCarbonLabels" | "showChargedCarbons">,
  only?: readonly number[],
): Map<number, LabelSide[]> {
  const asked = only ?? atoms.map((_, i) => i);
  const sums = bondValenceSums(atoms, bonds);
  const ways = new Map<number, Vec2[]>(asked.map((i) => [i, []]));
  const haptic = new Set<number>();
  for (const b of bonds) {
    for (const [i, j] of [[b.a1, b.a2], [b.a2, b.a1]] as const) {
      if (b.endpoints?.length && atoms[i]?.el === "*") haptic.add(i);
      const here = ways.get(i);
      if (!here || !atoms[i] || !atoms[j]) continue;
      const d = vsub({ x: atoms[j].x, y: atoms[j].y }, { x: atoms[i].x, y: atoms[i].y });
      if (vlen(d) > 1e-9) here.push(vnorm(d));
    }
  }
  const clear = ownMath.cos((LABEL_SIDE_CLEAR_DEG * Math.PI) / 180) - 1e-9;
  const groups = groupSides(atoms, bonds, asked);
  const out = new Map<number, LabelSide[]>();
  for (const i of asked) {
    const a = atoms[i];
    if (!a || haptic.has(i) || a.el === "*" || a.el === "R#" || a.rgroups?.length || a.list) continue;
    const bonded = ways.get(i)!.length > 0;
    if (!showsLabel(a, opts) && bonded) continue;
    const takes = groups.get(i) ?? (labelHydrogens(a, i, sums, opts) > 0 ? [...LABEL_SIDES] : []);
    const sides = takes.filter((side) => ways.get(i)!.every((w) => w.x * SIDE_WAYS[side].x + w.y * SIDE_WAYS[side].y < clear));
    if (sides.length) out.set(i, sides);
  }
  return out;
}

/** A label's runs, and which of them is where (`specialLabel`). */
type SpecialLabel = { runs: TextRun[]; anchor: number; chargeAt?: number; own?: [number, number] };

/**
 * An atom's label as `specialLabel` sets it, each number of an R atom behind it raised with its R (./rNumbers): R(2) of R2N one unit,
 * whichever way the label is turned, and never two R's. Such a label Meno does not read is turned round where the atom its bond is at is known
 * (./rNumbers `writtenWay`): NR(2) is R(2)N with its bond on the right, and R(2)N NR(2) with it on the left, the N at the bond. So is one
 * with an R of no number, or another symbol for a kind of group (./labelVariables): R2N is NR2 with its bond on the left. `text`: the
 * label as its charge is read from it.
 */
function groupLabel(a: Atom, fromRight: boolean, orders: number, held: (text: string) => TextRun[]): (SpecialLabel & { text: string }) | null {
  const r = rNumbersIn(a.el, a.abbrev);
  if (!r) {
    // (one that holds an R, an Ar or a PG: drawn as it is with a methyl there, whose place in it is known, the symbol then put back)
    const found = a.list || ELEMENT_SYMBOLS.has(a.el) ? null : symbolsAsGroups(a.el, orders, a.charge);
    // (with a group behind it, only where the atom that group is bonded by is the one the letters say)
    const by = a.abbrev?.atoms[a.abbrev.attach[0]]?.el;
    const known = found && (!a.abbrev || labelUnits(found.outward)[0] === by) ? found : null;
    const el = known ? (fromRight ? known.typed : known.outward) : a.el;
    const set = specialLabel(known ? { ...a, el } : a, fromRight, orders, held);
    if (!set || !known) return set && { ...set, text: el };
    return { ...set, runs: set.runs.map((run) => ({ ...run, text: known.back(run.text) })), text: known.back(el) };
  }
  const body = chargeWritten(r.el)?.body ?? /^(.+)[+\u2212-]$/.exec(r.el)?.[1] ?? r.el;
  const units = labelUnits(body);
  const way = orders > 0 ? writtenWay(units, a.abbrev) : null;
  const el = way === "toward" && !fromRight ? hydrogensAfter(reversedUnits(body), units).join("") + r.el.slice(body.length) : r.el;
  const set = specialLabel({ ...a, el }, fromRight, orders, held, way === "from");
  if (!set) return null;
  const { runs, at } = raisedRuns(set.runs, r.numbers);
  return { runs, anchor: at(set.anchor), ...(set.chargeAt != null ? { chargeAt: at(set.chargeAt) } : {}), ...(set.own ? { own: [at(set.own[0]), at(set.own[1])] } : {}), text: el };
}

/**
 * How an atom that is not an element is labelled, or nothing for one that
 * is: an Rgroup R with its numbers set superscript (IUPAC GR-9.1: R¹, not
 * R₁); an atom list in brackets (GR-9.1); any other label - an
 * abbreviation, a class such as Ar, a reserved atom type such as A or Q -
 * with its counts subscript, read outward from its bond where that comes in
 * from the right (GR-2.3.3, GR-2.1.6: TBSO). `orders`, its bonds' orders in all. `anchor` is the run that sits on the atom; `chargeAt`,
 * before which of the runs a charge set at the atom goes, where not after them all: at its acid, 0, before all else of the label; at its onium.
 * `held` sets what its parentheses hold. `own`, of ions side by side, the runs from and to which the one at the bond has: its sign alone
 * may stand beside the label. `fromFirst`: a label Meno does not read is known to be written from the atom at its bond, and is turned round as
 * one it reads is.
 */
function specialLabel(a: Atom, fromRight: boolean, orders: number, held: (text: string) => TextRun[], fromFirst = false): SpecialLabel | null {
  if (a.el === "R#" || (a.rgroups?.length && !ELEMENT_SYMBOLS.has(a.el))) {
    const n = a.rgroups?.join(",") ?? "";
    return { runs: n ? [{ text: "R" }, { text: n, sup: true, part: true }] : [{ text: "R" }], anchor: 0 };
  }
  if (a.list) {
    const text = `${a.list.not ? "NOT " : ""}[${a.list.symbols.join(",")}]`;
    return { runs: [{ text }], anchor: 0 };
  }
  // (a group named as an element is - Ac, Pr, Ts - set as the group it holds)
  if (ELEMENT_SYMBOLS.has(a.el) && !a.abbrev) return null;
  // (an ion in square brackets, its charge behind them - [Re2Cl8]2- -: the charge raised after the label, whichever way that is turned)
  const ion = chargedBrackets(a.el);
  if (ion) {
    const within = specialLabel({ ...a, el: ion.body }, fromRight, orders, held);
    return within && { ...within, runs: [...within.runs, { text: chargeText(ion.charge), sup: true }] };
  }
  // (ions side by side: the group at the bond first - NMe3+ Cl- -, or, read outward from a bond on its right, last: Cl- Me3N+ -, whichever
  //  way they were typed)
  const beside = ionsSpaced(a.el) && ionsSpaced((!a.charge && ionsFromBond(a.el, orders)) || a.el);
  const outward = !!beside && fromRight && !a.charge && !!ionsFromBond(a.el, orders);
  if (beside && (outward || !fromRight)) {
    const [first, ...rest] = beside.map(({ ion, before }, k) => (k ? null : specialLabel({ ...a, el: before + ion }, fromRight, orders, held)) ?? { runs: labelRuns(before + ion, labelUnits, held), anchor: 0 });
    const others = rest.map(({ runs }) => runs);
    if (!outward) return { ...first, runs: [...first.runs, ...others.flatMap((runs) => [{ text: " " }, ...runs])], own: [0, first.runs.length] };
    const before = others.flatMap((runs) => [...runs, { text: " " }]);
    return { runs: [...before, ...first.runs], anchor: before.length + first.anchor, own: [before.length, before.length + first.runs.length] };
  }
  // (a charge behind its formula with more to it than a sign - SO42-, SO4 2-, PO3(2-) - is no unit of the label: raised after it, whichever
  //  way that is turned, the bond under it)
  const said = beside ? null : chargeWritten(a.el);
  const signs = said && a.el.length > said.body.length + 1 ? a.el.slice(said.body.length) : "";
  if (signs && said!.body.endsWith("]")) {
    const within = specialLabel({ ...a, el: said!.body }, fromRight, orders, held);
    return within && { ...within, runs: [...within.runs, ...raisedCharge(signs)] };
  }
  // (a ring's substituents named before it - 2,6-diMeBz - are not read
  // outward: on the right of its bond, the label starts at the bond)
  // (a metal whose ligands are not stated - LnPd, MgX - drawn with the metal at its bond, whichever order it was typed in)
  const metalAt = unitsAtBond(a.el.slice(0, a.el.length - signs.length), fromRight);
  if (metalAt) {
    const { units, at } = metalAt;
    const before = unitRuns(units.slice(0, at), [], held);
    return { runs: [...before, ...unitRuns([units[at]], [], held), ...unitRuns(units.slice(at + 1), [], held), ...(signs ? raisedCharge(signs) : [])], anchor: before.length };
  }
  const ringFirst = namesRingFirst(a.el);
  // (words Meno does not read - CH2CH2, xyz - are drawn in the order typed, never turned round: one piece, its last letter on the
  // atom where its bond comes in from the right, its counts as they were typed - asked only where a label would be turned round. One
  // that reads on its bonds though it is no name - CO2Ag, PPh3Br, SiMe2 between two - is turned as a name is: the C, the P at the bond)
  const turned = fromRight && !ringFirst && (fromFirst || (!readsAsNothing(a.el) && !abbreviationOf(a.el)?.ions) || readsFromFirst(a.el, orders, a.charge));
  // (a label read as an atom with its H and groups is drawn in the units it is read in, the atom on the bond however typed: PtBu3,
  //  the phosphine, tBu3P at a left end; Ph3P as typed there, PPh3 at a right end)
  const el = a.el.slice(0, a.el.length - signs.length);
  const allUnits =
    readsAsResidue(a.el) || (fromRight && !ringFirst && !turned) ? [a.el] : (readUnits(el, turned) ?? (turned ? reversedUnits(el) : labelUnits(el)));
  // (a sign that ends the label is its charge, set raised after the label as `labelRuns` sets it - PF6-, whichever way the units
  //  are turned - and no unit of the label: it never takes the atom)
  const charge = allUnits.length > 1 && !signs ? trailingCharge(a.el) : null;
  const units = charge ? withoutCharge(allUnits, charge) : allUnits;
  if (units.length < 2) {
    const runs = labelRuns(a.el, labelUnits, held);
    // one unit read outward from a bond coming in from the right - TMS on
    // a carbon to its right - is set before the bond, its last letter on
    // the atom
    const last = runs.map((r) => !r.sub && !r.sup && !r.mark).lastIndexOf(true);
    const letters = last < 0 ? [] : wholeLetters(runs[last].text);
    if (!fromRight || last < 0 || letters.length + last < 2) return { runs, anchor: 0 };
    const end = letters.pop()!;
    const split = [...(letters.length ? [{ ...runs[last], text: letters.join("") }] : []), { ...runs[last], text: end }];
    const out = [...runs.slice(0, last), ...split, ...runs.slice(last + 1)];
    // (of ions side by side that read as nothing there, the sign at the atom is the last one's; each of the rest stays with its own)
    const own: [number, number] | null = beside ? [out.map((r) => r.text).lastIndexOf(" ") + 1, out.length] : null;
    return { runs: out, anchor: last + split.length - 1, ...(own ? { own } : {}) };
  }
  // the unit at the bond as runs of its own, so that it sits on the atom:
  // a formula's ring by its C6
  const ring = ringFirst ? units.lastIndexOf("C6") : -1;
  const at = fromRight ? (ring >= 0 ? ring : units.length - 1) : 0;
  const italic = italicUnits(units);
  // (an onium's charge at the onium, where the label turned round goes on from it to the bond: CH2NMe3+ as Me3N+H2C, no charge on its C)
  const onium = turned && at > 0 && (charge === "+" || (!charge && a.charge === 1)) ? oniumUnit(charge ? a.el.slice(0, -1) : a.el, units) : -1;
  // (an acid's minus at the acid, whose end is the label's first there: CO2- as -O2C, CH2SO3- as -O3SH2C, no carbanions; OSO3- as -O3SO)
  const chargeFirst = turned && at > 0 && minusBeyond(a.el, orders, a.charge);
  const plus = onium >= 0 ? unitRuns(units.slice(0, onium + 1), italic.slice(0, onium + 1), held) : [];
  const before = [...plus, ...(onium >= 0 && charge ? [chargeRun(charge)] : []), ...unitRuns(units.slice(onium + 1, at), italic.slice(onium + 1, at), held)];
  const own = unitRuns([units[at]], [italic[at]], held);
  const after = unitRuns(units.slice(at + 1), italic.slice(at + 1), held);
  const last = [...(charge && onium < 0 ? [chargeRun(charge)] : []), ...(signs ? raisedCharge(signs) : [])];
  const letters = [...(at > 0 ? before : []), ...own, ...(at < units.length - 1 ? after : [])];
  const anchor = at > 0 ? before.length : 0;
  if (chargeFirst) return { runs: [...last, ...letters], anchor: last.length + anchor, chargeAt: 0 };
  return { runs: [...letters, ...last], anchor, ...(onium >= 0 && !charge ? { chargeAt: plus.length } : {}) };
}

/** Which of a label's units, turned round, is the atom its + is on where more of a chain stands before it: the N of CH2NMe3; -1 for none. */
function oniumUnit(text: string, units: readonly string[]): number {
  const end = chargedEnd(text, 1);
  if (!end) return -1;
  // (the group the label ends in is what it begins with turned round, letter for letter as long)
  let long = 0;
  return units.findIndex((u) => (long += u.length) === text.length - end.at);
}

/** The sign that ends a label, as its charge, else null (asked only of a label of two units or more). */
function trailingCharge(text: string): string | null {
  const m = /[+−-]$/.exec(text);
  return m ? m[0] : null;
}

/** Units without the one that is the charge sign, wherever turning the label has put it. */
function withoutCharge(units: readonly string[], sign: string): string[] {
  const at = units[units.length - 1] === sign ? units.length - 1 : units[0] === sign ? 0 : -1;
  return at < 0 ? [...units] : units.filter((_, k) => k !== at);
}

/** A charge as `labelRuns` sets it: the sign raised, a minus as the minus sign. */
const chargeRun = (sign: string): TextRun => ({ text: sign.replace("-", "−"), sup: true });

/** How far a bond's ink reaches from its middle line: half the line's width, a double or triple bond's other lines besides, a bold near edge's own width. */
function lineReach(opts: LayoutOptions, w: { order: number; bold?: boolean }): number {
  const more = w.order >= 3 ? outermost({ order: 3, quadruple: w.order > 3 }) * (opts.tripleOffsetPx ?? 0) : w.order === 2 ? (opts.doubleOffsetPx ?? 0) : 0;
  return opts.lineWidthPx * 0.5 + more + (w.bold ? Math.max(0, (opts.boldWidthPx ?? (opts.wedgeWidthPx * 2) / 3) - opts.lineWidthPx) / 2 : 0);
}

/** How far from a bond's middle line a label's charge is kept: as far as its ink reaches (`lineReach`), and a little. */
const chargeRoom = (opts: LayoutOptions, w: { order: number; bold?: boolean }): number => lineReach(opts, w) + (opts.labelMarginPx ?? opts.fontPx * 0.16) * 0.35;

/** A bond near an atom that is none of its own - a ring's edge its label's charge would run into - from end to end. */
type OtherBond = { p: Vec2; q: Vec2; order: number; bold: boolean };

/** How far a point is from a line between two others. */
function offLine(c: Vec2, p: Vec2, q: Vec2): number {
  const d = { x: q.x - p.x, y: q.y - p.y };
  const long = d.x * d.x + d.y * d.y;
  const along = long > 0 ? Math.max(0, Math.min(1, ((c.x - p.x) * d.x + (c.y - p.y) * d.y) / long)) : 0;
  return ownMath.hypot(c.x - p.x - along * d.x, c.y - p.y - along * d.y);
}

/**
 * Each atom's bonds that are none of its own but pass within `reach` of it, asked for an atom with a charge: the bonds filed by where they
 * lie, once, the first time one is asked for, so that an entry's thousand charges do not each go through all its bonds.
 */
function otherBondsOf(atoms: readonly Atom[], bonds: readonly Bond[], reach: number): (i: number) => OtherBond[] {
  let cells: Map<string, number[]> | null = null;
  const cell = Math.max(reach, 1e-6);
  const at = (v: number) => Math.floor(v / cell);
  const filed = () => {
    const out = new Map<string, number[]>();
    bonds.forEach((b, k) => {
      const [p, q] = [atoms[b.a1], atoms[b.a2]];
      if (!p || !q) return;
      const [x0, x1, y0, y1] = [at(Math.min(p.x, q.x)), at(Math.max(p.x, q.x)), at(Math.min(p.y, q.y)), at(Math.max(p.y, q.y))];
      // (a line across the whole page, a hand's: no ring's edge, and too many cells to file)
      if (!((x1 - x0 + 1) * (y1 - y0 + 1) <= 256)) return;
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.set(`${x},${y}`, [...(out.get(`${x},${y}`) ?? []), k]);
    });
    return out;
  };
  return (i) => {
    cells ??= filed();
    const a = atoms[i];
    const found = new Set<number>();
    for (let x = at(a.x) - 1; x <= at(a.x) + 1; x++) for (let y = at(a.y) - 1; y <= at(a.y) + 1; y++) for (const k of cells.get(`${x},${y}`) ?? []) found.add(k);
    return [...found].flatMap((k): OtherBond[] => {
      const b = bonds[k];
      if (b.a1 === i || b.a2 === i) return [];
      const [p, q] = [atoms[b.a1], atoms[b.a2]];
      return offLine(a, p, q) <= reach ? [{ p, q, order: b.order ?? 1, bold: b.display === "bold" || b.display === "wedge" }] : [];
    });
  };
}

/** Where a drawn sign is, and how far it reaches round there. */
type Sign = { c: Vec2; r: number };

/** The signs of `tail` - a charge, a radical's dots - as `item` has them. */
function signsIn(item: TextItem, tail: readonly TextRun[], opts: LayoutOptions): Sign[] {
  const runs = item.runs ?? [];
  return placeLabel(item, opts.fontPx, labelSetOf(opts)).flatMap((run, k): Sign[] =>
    !tail.includes(runs[k]) ? [] : [run.mark ? markCircle(run) : { c: { x: run.x + run.size * 0.5, y: run.y + run.size * MARK_MIDDLE }, r: run.size * 0.5 }],
  );
}

/** What a sign may lie on that is no bond: the signs and the letters of the atoms about it. */
type Taken = { signs: readonly Sign[]; letters: readonly (readonly Vec2[])[] };

/** How much of it a sign at `c`, reaching `r`, lies on, `gap` round it: each sign as much as a bond's line would be, and letters less than the side of another metal charged alike (`toCharged`). */
function covering({ signs, letters }: Taken, c: Vec2, r: number, gap: number): number {
  const inside = (hull: readonly Vec2[]) => hull.length > 2 && new Set(hull.map((p, k) => Math.sign((hull[(k + 1) % hull.length].x - p.x) * (c.y - p.y) - (hull[(k + 1) % hull.length].y - p.y) * (c.x - p.x))).values()).size === 1;
  return (
    signs.filter((o) => ownMath.hypot(o.c.x - c.x, o.c.y - c.y) < o.r + r + gap).length +
    (letters.some((hull) => inside(hull) || hull.some((p, k) => offLine(c, p, hull[(k + 1) % hull.length]) < r + gap)) ? 0.4 : 0)
  );
}

/** An atom whose charge the drawing places (`buildTextLabels`): what is drawn of it, the first of them `at` its place among the labels, and the same with its charge kept off what is `taken`; none, one put by hand, which stays. */
type Charged = { atom: Atom; of: number; at: number; tail: readonly TextRun[]; items: readonly TextItem[]; again: ((taken: Taken) => TextItem[]) | null };

/**
 * The atoms whose charge lies on another atom's charge or letters, by their place among the labels (`Charged.at`), each with what is drawn
 * of it anew, its charge where it lies on none. Each charge is placed by its own atom's bonds and label, and two atoms may so send theirs
 * to one place: the two N+'s of a cage drawn in space, one behind the other. They are gone through from left to right, whatever they are
 * numbered, and once one is moved the other stays.
 */
function chargesApart(items: readonly TextItem[], charged: readonly Charged[], opts: LayoutOptions): Map<number, TextItem[]> {
  const out = new Map<number, TextItem[]>();
  if (opts.units !== "world" || !charged.length) return out;
  // (each from left to right, with how far from its atom it may reach: only what is near a charge is looked at)
  const byX = <T extends { x: number; y: number; reach: number }>(of: T[]) => {
    const sorted = of.sort((p, q) => p.x - q.x || p.y - q.y);
    const widest = sorted.reduce((far, o) => Math.max(far, o.reach), 0);
    const near = (a: Atom, reach: number): T[] => {
      let lo = 0;
      for (let hi = sorted.length; lo < hi; ) {
        const mid = (lo + hi) >> 1;
        if (sorted[mid].x < a.x - reach - widest) lo = mid + 1;
        else hi = mid;
      }
      const found: T[] = [];
      for (; lo < sorted.length && sorted[lo].x <= a.x + reach + widest; lo++) if (Math.max(Math.abs(sorted[lo].x - a.x), Math.abs(sorted[lo].y - a.y)) <= reach + sorted[lo].reach) found.push(sorted[lo]);
      return found;
    };
    return { sorted, near };
  };
  const reach = (text: string) => (text.length + 3) * opts.fontPx;
  const labels = byX(items.flatMap((t) => (t.atom != null && t.text.trim() ? [{ x: t.x, y: t.y, reach: reach(t.text), t }] : [])));
  const all = byX(charged.map((q) => ({ x: q.atom.x, y: q.atom.y, reach: reach(q.items[0].text), q, signs: q.items.flatMap((t) => signsIn(t, q.tail, opts)) })));
  for (const own of all.sorted) {
    const { q } = own;
    if (!q.again) continue;
    const taken: Taken = {
      signs: all.near(q.atom, own.reach).flatMap((o) => (o === own ? [] : o.signs)),
      letters: labels.near(q.atom, own.reach).flatMap(({ t }) => (t.atom === q.of ? [] : labelHulls(t, opts.fontPx, labelSetOf(opts), false).map((hull) => hull.map((p) => ({ x: t.x + p.x, y: t.y + p.y }))))),
    };
    // (on it where their ink meets: the circle's line and the other's)
    const on = (signs: readonly Sign[]) => signs.reduce((sum, { c, r }) => sum + covering(taken, c, r, opts.lineWidthPx), 0);
    if (!on(own.signs)) continue;
    const anew = q.again(taken);
    const there = anew.flatMap((t) => signsIn(t, q.tail, opts));
    // (nowhere clearer: left as it is)
    if (on(there) >= on(own.signs)) continue;
    own.signs = there;
    out.set(q.at, anew);
  }
  return out;
}

/**
 * Whether a label's charge, set after it above the line, would sit on one of
 * its atom's bonds (widened by a double bond's lines, and the labels'
 * clearance), or on another bond beside it (`others`: the edge of the ring a
 * phosphonium's P hangs from), or stand `toward` another metal charged as
 * its own is. Only where the drawing is in world units: elsewhere the size
 * of a label is not known here.
 */
function tailClashes(
  item: TextItem,
  tail: readonly TextRun[],
  ways: readonly { dir: Vec2; len: number; order: number }[],
  a: Atom,
  opts: LayoutOptions,
  others: readonly OtherBond[],
  toward: readonly Vec2[] = [],
): boolean {
  return opts.units === "world" && signsClash(signsIn(item, tail, opts), ways, a, opts, others, toward);
}

/** The same of a charge's `signs`, wherever they are set. */
function signsClash(
  signs: readonly Sign[],
  ways: readonly { dir: Vec2; len: number; order: number }[],
  a: Atom,
  opts: LayoutOptions,
  others: readonly OtherBond[],
  toward: readonly Vec2[] = [],
): boolean {
  if (!ways.length) return false;
  return signs.some(({ c, r }) => {
    if (toward.some((w) => w.x * (c.x - a.x) + w.y * (c.y - a.y) > 1e-6)) return true;
    return ways.some((w) => {
      const v = { x: c.x - a.x, y: c.y - a.y };
      const along = Math.max(0, Math.min(w.len, v.x * w.dir.x + v.y * w.dir.y));
      const off = ownMath.hypot(v.x - along * w.dir.x, v.y - along * w.dir.y);
      return off < r + chargeRoom(opts, w);
    }) || others.some((o) => offLine(c, o.p, o.q) < r + chargeRoom(opts, o));
  });
}

/**
 * How far out along `dir` from an atom, at the origin, a point is first `room` clear of each of its label's letters (`hulls`, `labelHulls`):
 * past the letter on the atom, and past those that close the way behind it - no farther for a letter elsewhere in the label.
 */
function outOfLetters(hulls: readonly (readonly Vec2[])[], dir: Vec2, room: number): number {
  // (each letter shuts one stretch of the way: that within `room` of its outline - of its corners, and of its edges)
  const shut = hulls.flatMap((hull): [number, number][] => {
    let [from, to] = [Infinity, -Infinity];
    const at = (t: number) => ([from, to] = [Math.min(from, t), Math.max(to, t)]);
    hull.forEach((p, k) => {
      const along = p.x * dir.x + p.y * dir.y;
      const off = p.x * dir.y - p.y * dir.x;
      const left = room * room - off * off;
      if (left > 0) for (const s of [-1, 1]) at(along + s * Math.sqrt(left));
      const q = hull[(k + 1) % hull.length];
      const d = { x: q.x - p.x, y: q.y - p.y };
      const long = ownMath.hypot(d.x, d.y);
      const n = { x: -d.y / (long || 1), y: d.x / (long || 1) };
      const over = n.x * dir.x + n.y * dir.y;
      if (long < 1e-9 || Math.abs(over) < 1e-9) return;
      for (const s of [-1, 1]) {
        const t = (n.x * p.x + n.y * p.y + s * room) / over;
        const foot = ((t * dir.x - p.x) * d.x + (t * dir.y - p.y) * d.y) / long;
        if (foot >= 0 && foot <= long) at(t);
      }
    });
    return to > 0 ? [[from, to]] : [];
  });
  let out = 0;
  for (const [from, to] of shut.sort((p, q) => p[0] - q[0])) if (from <= out + 1e-9) out = Math.max(out, to);
  return out;
}

/**
 * Where a charge goes that a letter of its own label lies on - the 2 of an NH2+ with its H's over the N, set low, comes down on the sign
 * after the N: from `at`, its place after the symbol, on along its line to the right until it is `room` clear of every letter (`hulls`);
 * else as far to the symbol's left, clear of them there. Each only where it is `clear` of all else; none, where neither is. (Its atom at the
 * origin, as `labelHulls` has it.)
 */
function pastItsLetters(at: Vec2, hulls: readonly (readonly Vec2[])[], room: number, clear: (c: Vec2) => boolean): Vec2 | null {
  for (const side of [1, -1]) {
    const from = side * at.x;
    const on = outOfLetters(hulls.map((hull) => hull.map((p) => ({ x: p.x - from, y: p.y - at.y }))), { x: side, y: 0 }, room);
    const c = { x: from + side * on, y: at.y };
    if (clear(c)) return c;
  }
  return null;
}

/**
 * A charge, or a radical's dots, set beside a carbon drawn as its bonds'
 * meeting: out along whichever way its bonds leave most room, above and to
 * the right where that is as good, a little under half a bond out.
 */
function besideVertex(
  a: Atom,
  ways: readonly { dir: Vec2; len: number; order?: number }[],
  runs: TextRun[],
  opts: Pick<LayoutOptions, "fontPx">,
  reach?: (dir: Vec2) => number,
  /** The way it would rather go, in degrees: a charge's 45, above and to the right. */
  prefer = 45,
  /**
   * How many things it would cover set out along `dir`, `out` from the atom - bonds, labels - where the way its bonds leave
   * is not enough to tell: a way that covers fewer goes before any that covers more, whatever its angle.
   */
  covers?: (dir: Vec2, out: number) => number,
  /** How much farther out it may go, nearest first, where close by it would cover something - as long as it is nearer this atom than those bonded to it: a clear place there goes before a covered one, after any clear one close by. */
  farther: readonly number[] = [],
): TextItem {
  const deg = Math.PI / 180;
  let best = prefer * deg;
  let bestMore = 0;
  let bestScore = -Infinity;
  /** The angle between two ways, 0 to pi. */
  const apart = (p: number, q: number) => Math.abs(p - q - 2 * Math.PI * Math.round((p - q) / (2 * Math.PI)));
  const angles = ways.map((w) => ownMath.atan2(w.dir.y, w.dir.x));
  const lens = ways.map((w) => w.len).sort((p, q) => p - q);
  const half = 0.42 * (lens[lens.length >> 1] ?? 1);
  for (let k = 0; k < 24; k++) {
    const t = k * 15 * deg;
    const room = angles.reduce((least, u) => Math.min(least, apart(t, u)), 90 * deg);
    const off = apart(t, prefer * deg);
    // (each thing covered outweighs every angle: those score under 2)
    let covered = 0;
    let more = 0;
    if (covers) {
      const d = { x: ownMath.cos(t), y: ownMath.sin(t) };
      const close = reach ? reach(d) : half;
      covered = covers(d, close);
      for (const m of covered >= 1 ? farther : []) {
        // (nearer the atom at a bond's other end, it would read as that one's)
        if (ways.some((w) => 2 * (close + m) * (d.x * w.dir.x + d.y * w.dir.y) > w.len)) break;
        const c = covers(d, close + m);
        if (c > covered - 1) continue;
        covered = c;
        more = m;
      }
    }
    const score = Math.min(room, 70 * deg) - 0.15 * off - 10 * covered - (more ? 2 : 0);
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = t;
      bestMore = more;
    }
  }
  const dir = { x: ownMath.cos(best), y: ownMath.sin(best) };
  // (beside a label, clear of its letters: `reach` says how far they go that way)
  const out = reach ? reach(dir) + bestMore : half;
  return {
    x: a.x + out * ownMath.cos(best),
    y: a.y + out * ownMath.sin(best),
    text: runs.map((r) => r.text).join(""),
    fontPx: opts.fontPx,
    runs,
    anchorRun: 0,
    // (the whole of it centred there, set as a superscript would be)
    beside: true,
  };
}

/** An atom's charge where a hand put it: `at` ems of the labels from the atom (`Atom.chargeAt`). */
function besideAt(a: Atom, at: Vec2, runs: TextRun[], opts: Pick<LayoutOptions, "fontPx">): TextItem {
  return {
    x: a.x + at.x * opts.fontPx,
    y: a.y + at.y * opts.fontPx,
    text: runs.map((r) => r.text).join(""),
    fontPx: opts.fontPx,
    runs,
    anchorRun: 0,
    beside: true,
  };
}

/**
 * Where an atom's two electrons of its own go round its label `t` (`TextItem.twoElectrons`): on the sides its bonds (`ways`, as angles in
 * radians) and what the label writes beside its symbol leave free - its H on the row before or after it, a line of H above or below it, a
 * charge after it above the line. A triplet's two on the clearer pair of opposite sides, above and below where that is as clear (GR-5.3's
 * figure); a singlet's pair on the clearest side, above where that is as clear. None for any other atom.
 */
function twoElectronsAt(a: Atom, t: TextItem, ways: readonly number[]): TextItem["twoElectrons"] {
  if (a.radical !== "triplet" && a.radical !== "singlet") return undefined;
  const taken = [...ways];
  const runs = t.runs ?? [];
  const anchor = t.anchorRun ?? 0;
  const tailFrom = runs.findIndex((_, k) => k > anchor && isTail(runs, k, anchor));
  if (runs.some((r, k) => k < anchor && !r.sup)) taken.push(Math.PI);
  if (runs.some((r, k) => k > anchor && (tailFrom < 0 || k < tailFrom) && !r.mark)) taken.push(t.stack === "above" ? Math.PI / 2 : t.stack === "below" ? -Math.PI / 2 : 0);
  // (a charge after the symbol, above its line: up and to the right)
  if (tailFrom >= 0) taken.push(Math.PI / 4);
  const angle = { up: Math.PI / 2, down: -Math.PI / 2, left: Math.PI, right: 0 } as const;
  const clear = (side: keyof typeof angle) => Math.min(Math.PI, ...taken.map((u) => Math.abs(ownMath.atan2(ownMath.sin(u - angle[side]), ownMath.cos(u - angle[side])))));
  if (a.radical === "triplet") {
    const upright = Math.min(clear("up"), clear("down"));
    const across = Math.min(clear("left"), clear("right"));
    return { kind: "triplet", sides: across > upright + 1e-6 ? ["left", "right"] : ["up", "down"] };
  }
  const order = ["up", "down", "right", "left"] as const;
  return { kind: "singlet", sides: [order.reduce((best, side) => (clear(side) > clear(best) + 1e-6 ? side : best), order[0] as (typeof order)[number])] };
}

/** What a label writes after its symbol, on the symbol's line: its charge, then its radical's dots. */
function tailRuns(a: Atom, opts: Pick<LayoutOptions, "circleCharges">): TextRun[] {
  const out: TextRun[] = [];
  const q = a.chargeAside ? 0 : (a.charge ?? 0);
  if (q) {
    out.push(
      Math.abs(q) === 1 && opts.circleCharges !== false
        ? { text: q > 0 ? "+" : "\u2212", mark: "charge" }
        : { text: chargeText(q), sup: true },
    );
  }
  // (one unpaired electron a dot, after the symbol; two of the atom's own - a triplet's, a singlet's pair - round the symbol, not here:
  // `TextItem.twoElectrons`)
  if (a.radical === "doublet") out.push({ text: "\u2022", mark: "radical" });
  return out;
}

/** The element a label is written from, where more follows it: the C of CHPh and CO2Me, the N of NiPr, the Si of SiMe2; null for a name of its own (Boc, Ph). */
function symbolFirst(el: string): string | null {
  if (readsAsResidue(el)) return null;
  const first = (readUnits(el) ?? labelUnits(el))[0];
  return first !== el && ELEMENT_SYMBOLS.has(first) ? first : null;
}

/**
 * A label whose first atom is written with an H of its own and more after it - CHOH, CHPh, CH(OMe), SiHMe: `carried`, the letters of what it
 * carries. Null for any other: CMe2 and NBoc have no H there, a CH2 nothing after it, and the He of CHex2 is a hexyl's.
 */
export function carriedPastH(el: string): string | null {
  const symbol = symbolFirst(el);
  if (!symbol) return null;
  const h = (readUnits(el) ?? labelUnits(el))[1];
  return /^H\d*$/.test(h ?? "") && el.startsWith(symbol + h) ? el.slice(symbol.length + h.length) || null : null;
}

/** Whether a line from `p` to `q` comes within `room` of a letter's convex outline `hull`, or runs over it. */
function lineOnLetter(p: Vec2, q: Vec2, hull: readonly Vec2[], room: number): boolean {
  if (offLetter(p, hull) < room || offLetter(q, hull) < room || hull.some((c) => offLine(c, p, q) < room)) return true;
  const side = hull.map((c) => vcross(vsub(q, p), vsub(c, p)));
  const along = hull.map((c) => vdot(vsub(q, p), vsub(c, p)));
  // (across it from edge to edge, no corner near: its corners on both sides of the line, between the line's ends)
  return side.some((v) => v > 0) && side.some((v) => v < 0) && along.some((v) => v > 0) && along.some((v) => v < vdot(vsub(q, p), vsub(q, p)));
}

/** The elements whose hydrides are written hydrogens first: groups 16 and 17. */
const HYDROGENS_FIRST = new Set(["O", "S", "Se", "Te", "Po", "F", "Cl", "Br", "I", "At"]);

/** How an atom's label is set beside the others (`Atom.weight`): "bold", to stand out from them, or - where the style sets labels in the heaviest weight there is - "regular". In which weight that is, lib/chem/labelFonts `weightSet` says. */
export type LabelWeight = "regular" | "bold";

/** The weight the label of `a` is drawn in, as `opts` sets labels. */
export const labelWeightAt = (a: Pick<Atom, "weight"> | undefined, opts: Pick<LayoutOptions, "labelSet" | "fontFamily" | "labelWeight">): number =>
  weightSet(labelSetOf(opts).fontFamily, opts.labelWeight, a?.weight);

/** How far a bold letter's ink stands out past the regular one's, in ems: the outline the page draws a bold label with (the canvas's textBatch `BOLD`). */
export const BOLD_GROWS = 0.035;

/** A label set as its atom's own weight says: every run of it. */
export const weightedLabel = (t: TextItem, weight: LabelWeight | undefined, opts: Pick<LayoutOptions, "labelSet" | "fontFamily" | "labelWeight">): TextItem =>
  weight === "bold"
    ? boldLabel(t)
    : weight === "regular" && labelWeightAt({ weight }, opts) !== labelWeightAt(undefined, opts)
      ? { ...t, runs: (t.runs ?? [{ text: t.text }]).map((r) => ({ ...r, weight: labelWeightAt({ weight }, opts) })) }
      : t;

/** A label set bold: each of its runs. */
export const boldLabel = (t: TextItem): TextItem => ({ ...t, runs: (t.runs ?? [{ text: t.text }]).map((r) => ({ ...r, bold: true })) });

/**
 * The labels of the atoms that have one, and where their hydrogens go.
 *
 * Two angles decide it (options hydrogenBandDeg, symbolCentringDeg). How far
 * from vertical, either way, the bonds of a labelled atom may lean and still
 * count as vertical for placing its hydrogens: 10 degrees by default. Not
 * 15: bonds snap to 15-degree steps, and the edge of the band should not sit
 * on one of them. And how close to horizontal bonds on both sides have to
 * leave for the whole symbol to be centred between them: within 25 degrees.
 * Bonds of a zigzag, 30 degrees off, leave the first letter on the atom.
 */
export function buildTextLabels(
  given: Atom[],
  opts: LayoutOptions,
  bonds: Bond[] = [],
  // (the bond orders each atom's H are counted from, where the caller has them)
  sums: ReturnType<typeof bondValenceSums> = bondValenceSums(given, bonds),
): TextItem[] {
  // (a sign typed as part of a label - BF4-, NMe3+ - taken off it where its charge is written elsewhere)
  const atoms = given.some((a) => a.chargeAside) ? given.map((a) => (a.chargeAside && !ELEMENT_SYMBOLS.has(a.el) && trailingCharge(a.el) ? { ...a, el: a.el.slice(0, -1) } : a)) : given;
  // Bond orders and directions per atom: the first decides how many hydrogens
  // an atom carries, the second which side to write them on.
  // the bands that decide where the hydrogens and the symbol go
  const band = ownMath.sin(((opts.hydrogenBandDeg ?? 10) * Math.PI) / 180);
  const sideways = ownMath.cos(((opts.symbolCentringDeg ?? 25) * Math.PI) / 180);
  const away = new Map<number, Vec2>();
  const bonded = new Set<number>();
  // which sides of each atom its bonds leave from, outside the vertical band
  const leftward = new Set<number>();
  const rightward = new Set<number>();
  // and which have a bond leaving close to straight out to the side
  const straightLeft = new Set<number>();
  const straightRight = new Set<number>();
  // each bond out of each atom, as a direction and a length, and the atom it leads to
  const ways = new Map<number, { dir: Vec2; len: number; order: number; to: number }[]>();
  const note = (i: number, j: number, order: number) => {
    bonded.add(i);
    const from = atoms[i];
    const to = atoms[j];
    if (!from || !to) return;
    // (asked only of an atom something is written at: its label, or its charge or radical beside it)
    if (!from.charge && !from.radical && !showsLabel(from, opts)) return;
    const d = vnorm(vsub({ x: to.x, y: to.y }, { x: from.x, y: from.y }));
    const way = { dir: d, len: vlen(vsub({ x: to.x, y: to.y }, { x: from.x, y: from.y })), order, to: j };
    const here = ways.get(i);
    if (here) here.push(way);
    else ways.set(i, [way]);
    const acc = away.get(i) ?? { x: 0, y: 0 };
    away.set(i, { x: acc.x + d.x, y: acc.y + d.y });
    if (d.x < -band) leftward.add(i);
    if (d.x > band) rightward.add(i);
    if (d.x < -sideways) straightLeft.add(i);
    if (d.x > sideways) straightRight.add(i);
  };
  /** The metals a bond of several lines to another metal leaves toward their symbol's second letter (`linesBetweenMetals`): within 60 degrees of level, where its lines meet that letter. */
  const linesRight = new Set<number>();
  /** Of a charged metal, the ways to the metals bonded to it with a charge of the same sign: its own charge goes on its own side, [Re2Cl8]2-'s. */
  const toCharged = new Map<number, Vec2[]>();
  for (const b of bonds) {
    const order = orderAsWritten(b);
    note(b.a1, b.a2, order);
    note(b.a2, b.a1, order);
    const [p, q] = [atoms[b.a1], atoms[b.a2]];
    if (p?.charge && q?.charge && p.charge > 0 === q.charge > 0 && metal.has(p.el) && metal.has(q.el))
      for (const [i, from, to] of [[b.a1, p, q], [b.a2, q, p]] as const) toCharged.set(i, [...(toCharged.get(i) ?? []), vnorm(vsub(to, from))]);
    if (!linesBetweenMetals(b, atoms)) continue;
    for (const [i, j] of [[b.a1, b.a2], [b.a2, b.a1]]) if (vnorm(vsub(atoms[j], atoms[i])).x > 0.5 - 1e-9) linesRight.add(i);
  }

  const hapticCentres = new Set<number>();
  for (const b of bonds) {
    if (!b.endpoints?.length) continue;
    for (const e of [b.a1, b.a2]) if (atoms[e]?.el === "*") hapticCentres.add(e);
  }
  // which way each name runs, as the layout reckons it (lib/layout/names):
  // read outward from its bond, or, on a bond near upright, the way with
  // more room
  const lengthOfMost = () => {
    const lengths = bonds
      .filter((b) => atoms[b.a1] && atoms[b.a2])
      .map((b) => ownMath.hypot(atoms[b.a1].x - atoms[b.a2].x, atoms[b.a1].y - atoms[b.a2].y))
      .filter((d) => d > 1e-9)
      .sort((p, q) => p - q);
    return lengths.length ? lengths[lengths.length >> 1] : 1;
  };
  // (each atom's H as its label writes it: `labelHydrogens`)
  const hydrogensAt = (a: Atom, i: number) => labelHydrogens(a, i, sums, opts);
  // (the side each label set to one runs to, where it is free: `labelSidesFree` - else as its bonds give it)
  const setSides = atoms.flatMap((a, i) => (a.labelSide || a.reads ? [i] : []));
  const free = setSides.length ? labelSidesFree(atoms, bonds, opts, setSides) : null;
  const sideOf = (a: Atom, i: number): LabelSide | undefined => (a.labelSide && free?.get(i)?.includes(a.labelSide) ? a.labelSide : undefined);
  // (and, no side set by hand drawn, the way the layout put it to read - HO or OH, NH or HN - where that side is free: `Atom.reads`)
  const readOf = (a: Atom, i: number): LabelSide | undefined => (!sideOf(a, i) && a.reads && free?.get(i)?.includes(a.reads) ? a.reads : undefined);
  // (most drawings have none)
  const names = !atoms.some((a) => isName(a.el))
    ? new Map<number, { left: boolean }>()
    : namesLaid(
        {
          x: atoms.map((a) => a.x),
          y: atoms.map((a) => a.y),
          edges: bonds.filter((b) => atoms[b.a1] && atoms[b.a2]).map((b) => [b.a1, b.a2] as const),
          elements: atoms.map((a) => a.el),
          // (each label's H, counted as the label writes it below)
          hydrogens: atoms.map(hydrogensAt),
          reads: atoms.map((a) => a.reads),
          sides: atoms.map(sideOf),
        },
        lengthOfMost(),
      );
  // (as far as a charge set beside a label of a few letters can reach)
  const othersOf = otherBondsOf(atoms, bonds, 4 * opts.fontPx);
  /** The line of its own a label between bonds on both sides of it has beside its symbol: over it or under it, on the side further from every bond; where neither is, as the bonds lean. */
  const lineBetween = (i: number): "above" | "below" => {
    const rise = Math.max(...(ways.get(i) ?? []).map((w) => w.dir.y));
    const fall = Math.max(...(ways.get(i) ?? []).map((w) => -w.dir.y));
    return rise < fall - 1e-6 ? "above" : fall < rise - 1e-6 ? "below" : (away.get(i)?.y ?? 0) >= 0 ? "below" : "above";
  };
  /** A group's label, `row`, on two lines: its atom's `symbol` where it is, the rest over or under it. */
  const onTwoLines = (row: TextItem, symbol: string, stack: "above" | "below", centred: { centreSymbol?: boolean }): TextItem => {
    const [runs, k] = [row.runs!, row.anchorRun!];
    const rest = runs[k].text.slice(symbol.length);
    return { ...row, runs: [...runs.slice(0, k), { ...runs[k], text: symbol }, ...(rest ? [{ ...runs[k], text: rest }] : []), ...runs.slice(k + 1)], stack, ...centred };
  };
  // (each atom's bonds, read the first time a label asks for them)
  let bondsAt: Map<number, Bond[]> | null = null;
  /**
   * An atom written with what it carries - CHPh, CMe2, NBoc, CO2Me - on the line set for it by hand (`labelSidesFree`), over or under
   * its symbol, or as it is set on its way (`Atom.rows`). None set, and between bonds on both sides of it: its row where that lies clear of
   * the bonds beside it, else its symbol on the atom and the rest on a line of its own, as a CH's H is set there (`lineBetween`). A piece
   * of a chain, OCH2O, has its other end's bond at the end of its row: always the row. So is an atom with an H of its own there, CHOH or
   * CHPh, which reads wrong wherever it is parted (`carriedPastH`): its row is told to lie on a bond, and one typed is drawn out as a branch.
   */
  const offTheBonds = (row: TextItem, a: Atom, i: number, centred: { centreSymbol?: boolean }): TextItem => {
    const here = ways.get(i) ?? [];
    const side = sideOf(a, i) ?? a.rows;
    if (side === "left" || side === "right" || side === "row") return row;
    if (!side && (opts.units !== "world" || !leftward.has(i) || !rightward.has(i) || rowClearer(here.map((w) => w.dir)))) return row;
    const symbol = overOrUnder(a, here.map((w) => ({ order: w.order, to: atoms[w.to] })));
    if (!symbol || !row.runs![row.anchorRun!].text.startsWith(symbol)) return row;
    if (side) return onTwoLines(row, symbol, side, centred);
    bondsAt ??= bondsByAtom(bonds);
    const at = bondsAt;
    // (the bonds that go on from the atoms its own lead to; of its own, whose ends may touch its letters, the far part of what is always seen)
    const lines = here.flatMap((w): OtherBond[] => {
      const to = atoms[w.to];
      const seen = w.len * BOND_SEEN_LEAST * 0.6;
      const on = at.get(w.to)!.filter((b) => b.a1 !== i && b.a2 !== i && atoms[b.a1] && atoms[b.a2]);
      return [
        { p: { x: to.x - w.dir.x * seen, y: to.y - w.dir.y * seen }, q: to, order: w.order, bold: false },
        ...on.map((b) => ({ p: atoms[b.a1], q: atoms[b.a2], order: b.order ?? 1, bold: b.display === "bold" || b.display === "wedge" })),
      ];
    });
    const set = labelSetOf(opts);
    const met = (t: TextItem) => {
      const hulls = labelHulls(t, opts.fontPx, set, false);
      // (a row alike at a peak and in a valley, though a count hangs lower than its letters rise: the CF2 of a chain)
      const letters = (t.stack ? [1] : [1, -1]).flatMap((up) => hulls.map((hull) => hull.map((p) => ({ x: t.x + p.x, y: t.y + up * p.y }))));
      return lines.filter((l) => letters.some((hull) => lineOnLetter(l.p, l.q, hull, chargeRoom(opts, l)))).length;
    };
    const onRow = met(row);
    if (!onRow) return row;
    if (carriedPastH(a.el)) return { ...row, overBond: true };
    // (on the side its bonds lean from; on the other where only that one is clear, its letters going on to the right along a bond that rises there)
    const leaning = lineBetween(i);
    const [near, far] = [leaning, leaning === "above" ? "below" as const : "above" as const].map((stack) => onTwoLines(row, symbol, stack, centred));
    const [onNear, onFar] = [met(near), met(far)];
    return Math.min(onNear, onFar) >= onRow ? row : onFar < onNear ? far : near;
  };
  let out: TextItem[] = [];
  const charged: Charged[] = [];
  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i];
    // A carbon with no bonds has nothing to stand for it but its label: ACS
    // 1996 writes methane CH4.
    // (a pi system's centre, where a haptic bond ends, is drawn as nothing)
    if (hapticCentres.has(i)) continue;
    // (a label being written over it: its letters the writing's own)
    if (a.writing?.hidden) continue;
    const show = showsLabel(a, opts) || !bonded.has(i);
    // its charge and its radical's dots, after the symbol on its line; its
    // mass number before it
    const tail = tailRuns(a, opts);
    const head: TextRun[] = a.isotope ? [{ text: String(a.isotope), sup: true }] : [];
    // A label's charge goes after it, above the line - unless a bond runs
    // there (a nitro group's N=O); then beside the label, where its bonds
    // leave most room.
    // (put by hand: where it was put, whatever the drawing would do)
    const nudged = a.chargeAt ?? null;
    /** A label as it is drawn, its charge, `tail`, in it or beside it. */
    const push = (given: TextItem, tail: readonly TextRun[]) => {
      const items = labelled(given, tail);
      if (tail.length) charged.push({ atom: a, of: i, at: out.length, tail, items, again: nudged ? null : (taken) => labelled(given, tail, taken) });
      out.push(...items);
    };
    /** The same, its charge kept off what is `taken`, where some of that is where it would go. */
    const labelled = (given: TextItem, tail: readonly TextRun[], taken?: Taken): TextItem[] => {
      const others = tail.length > 0 && !nudged && opts.units === "world" ? othersOf(i) : [];
      // (its two electrons of its own, a triplet's or a singlet's pair: their sides chosen first, so that a charge set beside keeps clear of them)
      const two = twoElectronsAt(a, given, (ways.get(i) ?? []).map((w) => ownMath.atan2(w.dir.y, w.dir.x)));
      const item = two ? { ...given, twoElectrons: two } : given;
      if (!tail.length) return [item];
      const set = labelSetOf(opts);
      const onBond = !nudged && tailClashes(item, tail, ways.get(i) ?? [], a, opts, others, toCharged.get(i));
      // (where its H's stand over the symbol, their count, set low, may lie where the charge is written)
      const letters = !nudged && !onBond && item.stack === "above" && opts.units === "world" ? labelHulls(item, opts.fontPx, set, false) : [];
      const onLetters = letters.length > 0 && signsIn(item, tail, opts).some(({ c, r }) => covering({ signs: [], letters }, { x: c.x - item.x, y: c.y - item.y }, r, opts.lineWidthPx) > 0);
      if (!nudged && !taken && !onBond && !onLetters) return [item];
      const runs = (item.runs ?? []).filter((r) => !tail.includes(r));
      const bare = { ...item, runs, text: runs.map((r) => r.text).join("") };
      if (nudged) return [bare, { ...besideAt(a, nudged, [...tail], opts), markOf: i }];
      const size = opts.fontPx * set.subscriptSize;
      // (the marks are set centred where they go, side by side: a charge and
      // a radical's dot are wider than one mark, and the first of them came
      // over the letters where they went out across them - an N+'s circle
      // on its N; out by that much more across)
      const wide = tail.reduce((w, r) => w + (r.mark ? MARK_WIDTH : 0.6 * r.text.length), 0) * size;
      const more = Math.max(0, wide / 2 - (MARK_WIDTH / 2) * size);
      // (the sides its two electrons of its own take, as bonds would: the charge kept off them)
      const unit = { up: { x: 0, y: 1 }, down: { x: 0, y: -1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } } as const;
      const hulls = labelHulls(bare, opts.fontPx, set, false);
      if (onLetters) {
        const { x, y } = markExtent(placeLabel(item, opts.fontPx, set).filter((_, k) => tail.includes((item.runs ?? [])[k])), set);
        const near = pastItsLetters({ x: x - a.x, y: y - a.y }, hulls, size * (MARK_RADIUS + 0.2) + more, (c) => {
          const sign = { c: { x: a.x + c.x, y: a.y + c.y }, r: size * MARK_RADIUS + more };
          return !signsClash([sign], ways.get(i) ?? [], a, opts, others, toCharged.get(i)) && !(taken && covering(taken, sign.c, sign.r, chargeRoom(opts, { order: 1 })));
        });
        if (near) return [bare, { ...besideAt(a, { x: near.x / opts.fontPx, y: near.y / opts.fontPx }, [...tail], opts), markOf: i }];
      }
      /** How far the letters reach along `dir`. */
      const lettersTo = (dir: Vec2) => hulls.reduce((far, hull) => hull.reduce((most, p) => Math.max(most, p.x * dir.x + p.y * dir.y), far), 0);
      // (its own bonds' lines, from where they leave the letters)
      const own = (ways.get(i) ?? []).map((w) => {
        const from = Math.min(w.len, lettersTo(w.dir));
        return { p: { x: a.x + w.dir.x * from, y: a.y + w.dir.y * from }, q: { x: a.x + w.dir.x * w.len, y: a.y + w.dir.y * w.len }, order: w.order };
      });
      const occupied = [...(ways.get(i) ?? []), ...(two?.sides ?? []).map((side) => ({ dir: unit[side], len: ways.get(i)?.[0]?.len ?? 1 }))];
      const beside = {
        ...besideVertex(
          a,
          occupied,
          [...tail],
          opts,
          // (as near its atom as it is clear of the letters there, whatever else the label goes on to say that way: over the N of NH3+, of
          //  NMe3+ and of NMe3+ Cl- alike)
          (dir) => outOfLetters(hulls, dir, size * (MARK_RADIUS + 0.2) + more * Math.abs(dir.x)),
          undefined,
          // (and off the lines of its own bonds - one between two metals has up to four -, and off the bonds near it that are none of its own)
          (dir, far) => {
            const c = { x: a.x + dir.x * far, y: a.y + dir.y * far };
            // (and on its own side of another metal charged as it is: a way toward that one after every clear way that is not, before one that covers a line)
            const toward = toCharged.get(i)?.some((w) => w.x * dir.x + w.y * dir.y > 1e-6) ? 0.5 : 0;
            const over = taken ? covering(taken, c, size * MARK_RADIUS + more, chargeRoom(opts, { order: 1 })) : 0;
            return toward + over + [...own, ...others].filter((o) => offLine(c, o.p, o.q) < size * MARK_RADIUS + more + chargeRoom(opts, o)).length;
          },
        ),
        markOf: i,
      };
      return [bare, beside];
    };
    if (!show) {
      // A carbon drawn as its bonds' meeting carries its charge beside it,
      // where its bonds leave most room - above and to the right, if that
      // is free.
      if (!tail.length) continue;
      const r = opts.fontPx * labelSetOf(opts).subscriptSize * MARK_RADIUS;
      const covers = (taken: Taken) => (dir: Vec2, far: number) => {
        const c = { x: a.x + dir.x * far, y: a.y + dir.y * far };
        return covering(taken, c, r, chargeRoom(opts, { order: 1 })) + othersOf(i).filter((o) => offLine(c, o.p, o.q) < r + chargeRoom(opts, o)).length;
      };
      const beside = (taken?: Taken): TextItem => ({ ...besideVertex(a, ways.get(i) ?? [], tail, opts, undefined, undefined, taken && covers(taken)), markOf: i });
      const item = nudged ? { ...besideAt(a, nudged, tail, opts), markOf: i } : beside();
      charged.push({ atom: a, of: i, at: out.length, tail, items: [item], again: nudged ? null : (taken) => [beside(taken)] });
      out.push(item);
      continue;
    }
    // A label that is not an element: an Rgroup, an atom list, an
    // abbreviation or any text, written as such, with no hydrogens of its own
    // (read outward from its bonds where they come in from the right, all of them together and none leaving to the left - a
    // ring's atom on its left side, an NFmoc at a ring's lower left reading FmocN, as one bond so does)
    const towardAll = away.get(i) ?? { x: 0, y: 0 };
    // (the side the chemist set: read outward to the left - MeO, Ph3P - or set as typed to the right, and where the rest is over or under its atom)
    const side = sideOf(a, i);
    const fromRight =
      (side && side === "left") ??
      names.get(i)?.left ?? ((ways.get(i)?.length ?? 0) >= 1 && !leftward.has(i) && towardAll.x > ownMath.hypot(towardAll.x, towardAll.y) * band);
    const circles = opts.circleCharges !== false;
    const centreSymbol =
      (straightLeft.has(i) && straightRight.has(i)) || linesRight.has(i) ? { centreSymbol: true } : {};
    const special = groupLabel(a, fromRight, (ways.get(i) ?? []).reduce((sum, w) => sum + Math.max(1, Math.floor(w.order)), 0), circles ? circledRuns : labelRuns);
    if (special) {
      // (a charge of one written in the label - NMe3+, BF4- - is drawn as one set at its atom: in its circle, or plain where the style has none,
      //  and beside the label where a bond runs through it or a hand put it. Any other raised with it - SO42-'s, the chloride's of NMe3+ Cl- -
      //  is of the label's letters: a bond stops short of it, and no hand moves it)
      const circled = chargeCircled(special.runs, special.text);
      const ofAtom = (k: number) => circled[k] !== special.runs[k] && (!special.own || (k >= special.own[0] && k < special.own[1]));
      const written = (circles ? circled : special.runs).map((r, k) => ((r.sup || r.mark) && !r.part && !ofAtom(k) ? { ...r, part: true } : r));
      const own = written.filter((_, k) => ofAtom(k));
      const at = special.chargeAt ?? written.length;
      const runs = [...(at ? [] : tail), ...head, ...written.slice(0, at), ...(at ? tail : []), ...written.slice(at)];
      const row: TextItem = {
        x: a.x,
        y: a.y,
        text: runs.map((r) => r.text).join(""),
        fontPx: opts.fontPx,
        runs,
        anchorRun: head.length + special.anchor + (at <= special.anchor ? tail.length : 0),
        atom: i,
      };
      push(offTheBonds(row, a, i, centreSymbol), [...tail, ...own]);
      continue;
    }
    const h = hydrogensAt(a, i);
    if (h <= 0) {
      const runs = [...head, { text: a.el }, ...tail];
      push({
        x: a.x,
        y: a.y,
        text: runs.map((r) => r.text).join(""),
        fontPx: opts.fontPx,
        runs,
        anchorRun: head.length,
        ...centreSymbol,
        atom: i,
      }, tail);
      continue;
    }
    const hydrogens: TextRun[] =
      h > 1 ? [{ text: "H" }, { text: String(h), sub: true }] : [{ text: "H" }];
    // Keep the hydrogens clear of the bonds: if the neighbours sit to the
    // right, write HO rather than OH. Within a band either side of vertical
    // they sit neither side, and OH it is - otherwise a bond that leans a
    // hair to the right flips the label, and a dragged atom swinging through
    // vertical flickers between the two.
    const toward = away.get(i) ?? { x: 0, y: 0 };
    // Bonds leaving on both sides leave no side for the hydrogens: ACS 1996
    // sets them on a line of their own, below the symbol when the bonds rise
    // and above it when they fall - on the side further from every bond, so
    // that three bonds evenly spread, one of them straight down (a borate's
    // BH), keep the line clear of it; where neither is, as the bonds lean.
    // (and only where the line above or below is clearer of the bonds
    // than the row beside the symbol: two bonds nearly in a line, steep -
    // tetrodotoxin's guanidine NH - leave the sides open and the line
    // above or below on a bond)
    // (lib/layout/names `rowClearer`, as the engine reckons where the H goes)
    const dirs = (ways.get(i) ?? []).map((w) => w.dir);
    const onRow = leftward.has(i) && rightward.has(i) && rowClearer(dirs);
    // (the side the chemist set: above or below on a line of their own, whatever the bonds; left or right on the row - else the
    // way the layout put it to read, on the row)
    const put = side ?? readOf(a, i);
    const setStack = put === "above" || put === "below" ? put : undefined;
    const setRow = put === "left" || put === "right";
    if (setStack || (leftward.has(i) && rightward.has(i) && !onRow && !setRow)) {
      const stack = setStack ?? lineBetween(i);
      const runs = [...head, { text: a.el }, ...tail, ...hydrogens];
      push({
        x: a.x,
        y: a.y,
        text: runs.map((r) => r.text).join(""),
        fontPx: opts.fontPx,
        runs,
        anchorRun: head.length,
        stack,
        ...centreSymbol,
        atom: i,
      }, tail);
      continue;
    }
    // An atom on its own has no bonds to keep the hydrogens clear of: they
    // go where its formula is written with them - first for oxygen and the
    // halogens and their groups, H2O, H2S, HCl, H3O+; after the symbol for
    // the rest, NH3, CH4, PH3.
    let neighboursRight = bonded.has(i)
      ? toward.x > ownMath.hypot(toward.x, toward.y) * band
      : HYDROGENS_FIRST.has(a.el);
    // (on the row because it is clearer than the line above or below: on its
    // clearer side - NH, or HN - and, the two alike, after the symbol)
    if (onRow) neighboursRight = clearRowSide(dirs) === "before";
    // (the side the chemist set, or the way it is put to read: HO to the left, OH to the right)
    if (setRow) neighboursRight = put === "left";
    // (the charge after all of it where the H follow the symbol: NH3+; after
    // the symbol where they come first: H3N+)
    const runs = neighboursRight
      ? [...hydrogens, ...head, { text: a.el }, ...tail]
      : [...head, { text: a.el }, ...hydrogens, ...tail];
    push({
      x: a.x,
      y: a.y,
      text: runs.map((r) => r.text).join(""),
      fontPx: opts.fontPx,
      runs,
      anchorRun: neighboursRight ? hydrogens.length + head.length : head.length,
      atom: i,
    }, tail);
  }
  // (and a charge that came to lie on another atom's, or on its letters, set where it lies on none)
  const anew = chargesApart(out, charged, opts);
  if (anew.size) {
    const items = new Map(charged.map((q) => [q.at, q.items.length]));
    const parts: TextItem[] = [];
    for (let k = 0; k < out.length; k += items.get(k) ?? 1) parts.push(...(anew.get(k) ?? out.slice(k, k + (items.get(k) ?? 1))));
    out = parts;
  }
  // (a label set bold: every run of it, its charge or numbers beside it with it - a drawn mark's own strokes: `labelMarks`)
  return atoms.some((a) => a.weight) ? out.map((t) => weightedLabel(t, atoms[t.atom ?? t.markOf ?? -1]?.weight, opts)) : out;
}

/**
 * Which end of a wedge carries the wide base: the end it is not narrow at
 * (`Bond.narrow`). None given, the thin end points at the stereocentre by the
 * usual principle, the atom of higher degree.
 */
function wedgeBaseAtom(bond: Bond, deg?: Map<number, number>): number {
  return wedgeNarrowAtom(bond, deg) === bond.a1 ? bond.a2 : bond.a1;
}

/**
 * Which atom a wedge's narrow end is at: the stereocentre, which a MOL file
 * lists first.
 */
export function wedgeNarrowAtom(
  bond: Pick<Bond, "a1" | "a2" | "narrow">,
  deg?: Map<number, number>,
): number {
  if (bond.narrow === bond.a1 || bond.narrow === bond.a2) return bond.narrow;
  const degA = deg?.get(bond.a1) || 0;
  const degB = deg?.get(bond.a2) || 0;
  return degA >= degB ? bond.a1 : bond.a2; // tie: thin end at a1
}

/** How many bonds of the structure (perception/graph `ofTheStructure`) each atom has. */
function degreeMap(bonds: Bond[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const b of bonds) {
    if (!ofTheStructure(b)) continue;
    m.set(b.a1, (m.get(b.a1) || 0) + 1);
    m.set(b.a2, (m.get(b.a2) || 0) + 1);
  }
  return m;
}

/**
 * How much of the style's label clearance a bond marked `close` keeps from its label: 0.3. Set for a Haworth ring's group inside the ring's
 * picture by what the six-ring's one vertical holds, at Meno's default style (MEASURED in this layout, as shares of the ring's level bond:
 * the ring 1.155 tall; an OH's ink up from a front atom from 0.154 below its place to 0.122 above, an H's down from the back atom from
 * 0.119 above its place to 0.151 below, an OH's from 0.122 to 0.154; the style's clearance 0.062). The stems the figures under Brecher
 * 2006's ST-1.9 show - 0.29 up from a front atom, 0.25 down from the back atom above it - and the two labels a gap of 0.02 apart leave
 * 1.155 - (0.29 + 0.154 + 0.122) - (0.25 + 0.122 + 0.154) - 0.02 = 0.043 for the two bonds' clearances, 0.021 each at the most: 0.3 of
 * the style's is 0.019, its line's rounded end (half the line's width, 0.012) still clear of the letter. In the five-ring it gives a
 * front atom's OH at 0.51 a stem of 0.337, the figures' 0.33.
 */
export const LABEL_MARGIN_CLOSE = 0.3;

/**
 * How far a bond stops short of the labels at its ends - `a` at its first
 * atom's, `b` at its second's - and the most of it two labels may take
 * (`room`, labelShareMax of it): what drawing it goes by, and what Clean-up
 * draws a bond long enough for (Workspace/chem/engineLayout). A label keeps
 * the bond its margin beyond the furthest its letters reach along it. How
 * far that is depends on which way the bond leaves and on the letters
 * themselves - a bond comes closer to the round side of an O than to the
 * corner of an N - but not on how wide the bond is there, so a wedge's
 * broad end stops where a line would.
 */
export function labelTrims(
  atoms: Atom[],
  bond: Bond,
  opts: LayoutOptions,
  zoom: number,
  deg?: Map<number, number>,
  labelShapes?: Map<number, Vec2[][]>,
  doubleSides?: Map<Bond, number | undefined>,
): { a: number; b: number; room: number; inkA: number; inkB: number } {
  const units = opts.units ?? "px";
  const fontWorld = toWorld(opts.fontPx, zoom, units);
  const margin = (opts.labelMarginPx != null ? toWorld(opts.labelMarginPx, zoom, units) : fontWorld * 0.16) * (bond.close ? LABEL_MARGIN_CLOSE : 1);
  const p = atoms[bond.a1];
  const q = atoms[bond.a2];
  const L0 = ownMath.hypot(q.x - p.x, q.y - p.y);
  const dir = L0 > 1e-9 ? { x: (q.x - p.x) / L0, y: (q.y - p.y) / L0 } : { x: 1, y: 0 };
  const n = vperp(dir);
  const across = bondReach(bond, opts, zoom, deg, doubleSides);
  // (how far a round end reaches back past where the line stops: none for a flat one)
  const cap = (opts.joinStyle ?? "round") === "round" ? lineHalfOf(opts, zoom) : 0;
  // (a bold label's letters stand out past the outlines measured, the same all round: kept clear of by as much more)
  const heavier = (at: Atom) => (isHeavy({ weight: labelWeightAt(at, opts) }) ? BOLD_GROWS * fontWorld : 0);
  /** Where a bond stops, leaving the atom along `towards`, its ink from `lo` to `hi` along `n`. */
  const reach = (idx: number, at: Atom, towards: Vec2, lo: number, hi: number, margined: number) => {
    // (a label being written: on its way from what its bonds stopped short of before, `k` of the way)
    if (at.writing) {
      const band = { n, lo, hi };
      const set = labelSetOf(opts);
      const clear = (w: Writing): number => {
        const k = Math.min(1, Math.max(0, w.k));
        const now = w.items ? labelClearance(itemsHulls(w.items, fontWorld, set), towards, margined, band, margined > 0, cap) : drawn(idx, at, towards, band, margined);
        return k >= 1 ? now : (w.was ? clear(w.was) : 0) * (1 - k) + now * k;
      };
      return clear(at.writing);
    }
    return drawn(idx, at, towards, { n, lo, hi }, margined);
  };
  const drawn = (idx: number, at: Atom, towards: Vec2, band: { n: Vec2; lo: number; hi: number }, margined: number) => {
    // (a pi system's centre, where a haptic bond ends, has no label to stop
    // short of: the line reaches the centre, as the bond is to the system
    // as a whole - IUPAC GR-1.7)
    if (!showsLabel(at, opts) || (bond.endpoints?.length && at.el === "*")) return 0;
    const hulls =
      (idx >= 0 ? labelShapes?.get(idx) : undefined) ??
      labelHulls({ x: 0, y: 0, text: at.el, fontPx: opts.fontPx, runs: [{ text: at.el }] }, fontWorld, labelSetOf(opts));
    return labelClearance(hulls, towards, margined, band, margined > 0, cap);
  };
  // (and how far each label's letters reach where the line itself runs, with no margin - the letter on the atom measured there too, not
  // whole: what the line's end would run into, `seenTrims`)
  return {
    a: reach(bond.a1, p, dir, -across.right1, across.left1, margin + heavier(p)),
    b: reach(bond.a2, q, vscale(dir, -1), -across.right2, across.left2, margin + heavier(q)),
    room: L0 * (opts.labelShareMax ?? 0.9),
    inkA: reach(bond.a1, p, dir, -across.right1, across.left1, 0),
    inkB: reach(bond.a2, q, vscale(dir, -1), -across.right2, across.left2, 0),
  };
}

/**
 * How far an atom a label is being written over (`Atom.writing`) has come
 * to being drawn as labelled, 0 to 1 - its bonds' ends cut by a label, a
 * double bond's second line running up to it - each step `k` of the way
 * from the one before: none before, none labelled. Null where nothing is
 * being written over it.
 */
export function writingShare(at: Atom, opts: Pick<LayoutOptions, "showCarbonLabels" | "showChargedCarbons">): number | null {
  if (!at.writing) return null;
  const labelled = showsLabel(at, opts) ? 1 : 0;
  const share = (w: Writing): number => {
    const k = Math.min(1, Math.max(0, w.k));
    const now = w.items ? (w.items.length ? 1 : 0) : labelled;
    return k >= 1 ? now : (w.was ? share(w.was) : 0) * (1 - k) + now * k;
  };
  return share(at.writing);
}

/**
 * A bond's lines and shapes `t` of the way from `a` to `b`, drawn the two
 * ways (writingShare): each line's and shape's points between, where the
 * two have as many - otherwise the nearer way - the meets and bends of the
 * nearer way, and the free ends of `b`, any of the way along.
 */
function blendPrimitives(a: BondPrimitives, b: BondPrimitives, t: number): BondPrimitives {
  const near = t < 0.5 ? a : b;
  const mix = (p: number, q: number) => p + (q - p) * t;
  const lines =
    a.lines.length === b.lines.length
      ? a.lines.map((l, i) => ({ ...b.lines[i], x1: mix(l.x1, b.lines[i].x1), y1: mix(l.y1, b.lines[i].y1), x2: mix(l.x2, b.lines[i].x2), y2: mix(l.y2, b.lines[i].y2) }))
      : near.lines;
  const polys =
    a.polys.length === b.polys.length && a.polys.every((p, i) => p.points.length === b.polys[i].points.length)
      ? a.polys.map((p, i) => ({ ...b.polys[i], points: p.points.map((v, j) => ({ x: mix(v.x, b.polys[i].points[j].x), y: mix(v.y, b.polys[i].points[j].y) })) }))
      : near.polys;
  // (a line's free end finished round where it stops: both ways stop it where the letters are)
  return { ...near, lines, polys, ends: t > 0 ? b.ends : a.ends };
}

/** The ink of letters set about an atom (each `TextItem` where it is set, the atom at the origin), its charge with it: labelHulls of each. */
function itemsHulls(items: readonly TextItem[], fontSize: number, set: LabelSet): Vec2[][] {
  return items.flatMap((t) => labelHulls(t, fontSize, set).map((h) => h.map((p) => ({ x: p.x + t.x, y: p.y + t.y }))));
}

/** The least share of a bond seen between the labels at its ends, however much of it they would take. */
export const BOND_SEEN_LEAST = 1 / 3;

/**
 * Where a bond's two labels would take more of it than leaves a third seen (`BOND_SEEN_LEAST`), how far each end stops from its atom,
 * the two together `most`. `trims` are what each label asks (its letters' reach and the margin past them); `ink` how far its letters
 * reach where the line itself runs, no margin; `half` the line's half width, its round end's reach. An end with no label asks nothing
 * and is not moved. An end's depth is how far the line's ink runs into its letters: its letters' reach and `half`, less its trim (under
 * 0, a margin is left). The margins give way first; what is still lacking is shared so that the deeper end goes in as little as it can,
 * the two alike where they may - but no end deeper into its letters than taking from each end alike, in proportion to what it asks,
 * would take it, nor past its own atom. So an end that would be left clear gives its margin to the other; where both would run into
 * their letters, both do, as they would alike.
 */
export function seenTrims(trims: readonly [number, number], ink: readonly [number, number], most: number, half: number): [number, number] {
  const total = trims[0] + trims[1];
  const alike = trims.map((t) => (total > 0 ? (t * most) / total : 0));
  // (each end's depth: its letters and the line's round end, less its trim - an end with no label is not moved)
  const base = trims.map((t, k) => (t > 0 ? ink[k] + half : 0));
  const need = base[0] + base[1] - most;
  // (the least depth - its whole trim kept - and the most: no deeper than alike, nor past its atom)
  const lo = base.map((b, k) => (trims[k] > 0 ? b - trims[k] : 0));
  const hi = base.map((b, k) => (trims[k] > 0 ? Math.max(lo[k], Math.min(Math.max(0, b - alike[k]), b)) : 0));
  const clamp = (v: number, k: number) => Math.min(hi[k], Math.max(lo[k], v));
  let d0 = clamp(trims[0] > 0 && trims[1] > 0 ? need / 2 : trims[0] > 0 ? need : 0, 0);
  const d1 = clamp(need - d0, 1);
  d0 = clamp(need - d1, 0);
  return [base[0] - d0, base[1] - d1];
}

/** The least share seen of a bond of several lines between two metals, where the letters leave less than a third of it (`trimsDrawn`). */
export const LINES_SEEN_LEAST = 0.15;

/**
 * A bond of several lines between two metals: Mo to Mo in dimolybdenum tetraacetate. None where a charge or a radical is written at the end
 * of either's symbol (`Atom.chargeAt` unset): it stands beside the lines, and a symbol moved would put a minus on one of them.
 */
const linesBetweenMetals = (b: Bond, atoms: readonly Atom[]): boolean =>
  b.order >= 2 && b.order <= 3 && b.a1 !== b.a2 && [atoms[b.a1], atoms[b.a2]].every((a) => a && metal.has(a.el) && (a.chargeAt || !(a.charge || a.radical)));

/**
 * How far a bond `length` long is drawn short of the labels at its ends, of what they ask (`labelTrims`): labels at both ends may not take
 * more than nine tenths of it between them - if they would, each gives up its share - and whatever the labels, a bond is seen for a third of
 * its length at least (BOND_SEEN_LEAST): its end may touch a label's letters or digits - 13C's - and a wedge shows its width (the
 * maintainer, 2026-10-14). How the two ends give way: `seenTrims`. The two to four `lines` between two metals end at the letters, half a
 * line's width clear of them, rather than run over them - a third of them seen where the letters leave that much, else what they leave,
 * a seventh or so (LINES_SEEN_LEAST) at the least.
 */
function trimsDrawn(asked: ReturnType<typeof labelTrims>, length: number, lineHalf: number, lines = false): [number, number] {
  let { a, b } = asked;
  if (a + b > asked.room) {
    const k = asked.room / (a + b);
    a *= k;
    b *= k;
  }
  const left = lines ? Math.max(length * LINES_SEEN_LEAST, length - asked.inkA - asked.inkB - 4 * lineHalf) : Infinity;
  const seen = Math.min(length * BOND_SEEN_LEAST, left);
  return a + b > 0 && length - a - b < seen ? seenTrims([a, b], [asked.inkA, asked.inkB], Math.max(0, length - seen), lineHalf) : [a, b];
}

/**
 * A ring in perspective's tapered edge whose broad end a label has taken - an azaferrocene's N in its ring's front edge - keeps its breadth
 * at the label where at least four times that breadth is seen of it. Shorter, it would read as a wedge of its own, a stereobond's, or as a
 * speck: from there down to three times it is narrowed to the line's own width, a little at a time, so that nothing jumps while a label is
 * written or an atom dragged, and under that it is the plain line it stands for (`taperAsLine`). By eye, a matter of look: what a label
 * leaves of the edge of a ring bound to a metal is 0.7 to 2.1 breadths, of a Haworth ring's 5.9 to 7.5 (measured in this layout, at the
 * default style and ACS 1996's).
 */
const TAPER_LEAST = 3;

/** How much of its breadth past the line's own such an edge keeps, 0 to 1, with `seen` of it seen and `broad` its whole breadth. */
const taperKept = (seen: number, broad: number): number => (broad > 0 ? Math.min(1, Math.max(0, seen / broad - TAPER_LEAST)) : 0);

/** Whether a bond is a ring in perspective's tapered edge drawn as a plain line, so little of it a label at its broad end leaves (`TAPER_LEAST`). */
function taperAsLine(atoms: Atom[], b: Bond, opts: LayoutOptions, zoom: number, deg: Map<number, number>, labelShapes: Map<number, Vec2[][]>, doubleSides: Map<Bond, number | undefined>): boolean {
  if (b.display !== "wedge" || !inPerspective(b)) return false;
  if (!labelStands(atoms[wedgeBaseAtom(b, deg)], opts)) return false;
  const length = ownMath.hypot(atoms[b.a2].x - atoms[b.a1].x, atoms[b.a2].y - atoms[b.a1].y);
  const [a, c] = trimsDrawn(labelTrims(atoms, b, opts, zoom, deg, labelShapes, doubleSides), length, lineHalfOf(opts, zoom));
  return taperKept(length - a - c, 2 * boldHalfOf(opts, zoom)) === 0;
}

/** Whether an atom's bonds stop at a label: its own, or one being written over it. */
const labelStands = (at: Atom, opts: LayoutOptions): boolean => (writingShare(at, opts) ?? (showsLabel(at, opts) ? 1 : 0)) > 0;

/** Half a bold bond's width, in the drawing's coordinates. */
function boldHalfOf(opts: LayoutOptions, zoom: number): number {
  const units = opts.units ?? "px";
  return (opts.boldWidthPx != null ? toWorld(opts.boldWidthPx, zoom, units) : (toWorld(opts.wedgeWidthPx, zoom, units) * 2) / 3) / 2;
}

export function buildBondPrimitives(
  atoms: Atom[],
  bond: Bond,
  opts: LayoutOptions,
  zoom: number,
  deg?: Map<number, number>,
  // Where a second line stops no longer depends on whether the bond is in a
  // ring - the angles at its atoms decide - but callers still pass it.
  _inRing?: boolean,
  autoSgn?: number,
  adjBonds?: Map<number, Bond[]>,
  labelShapes?: Map<number, Vec2[][]>,
  doubleSides?: Map<Bond, number | undefined>,
  // (an atom a label is being written over, as labelled - false: as it was, unlabelled - writingShare)
  writtenAs = true,
): BondPrimitives {
  const a = atoms[bond.a1];
  const c = atoms[bond.a2];
  const p1o = { x: a.x, y: a.y };
  const p2o = { x: c.x, y: c.y };
  const lines: LineSeg[] = [];
  const polys: Poly[] = [];
  const units = opts.units ?? "px";
  let lwPx = units === "world" ? opts.lineWidthPx * zoom : opts.lineWidthPx;
  const minPx = leastLinePx(opts);
  if (!(lwPx >= minPx)) lwPx = minPx;
  // (a label being written over it takes the bond's end as a label does)
  const hasLabel = (at: Atom) => showsLabel(at, opts) || (!!at.writing && writtenAs);
  const lineHalf = pxToWorld(lwPx * 0.5, zoom);
  // how wide a bold bond is, and a wedge at its broad end, either side of its line
  const boldHalf = boldHalfOf(opts, zoom);
  const broadHalf = toWorld(opts.wedgeWidthPx * 0.5, zoom, units);
  const dir0 = vsub(p2o, p1o);
  const L0 = vlen(dir0);
  const dir = L0 > 1e-9 ? vscale(dir0, 1 / L0) : { x: 1, y: 0 };
  const [trimA, trimB] = trimsDrawn(labelTrims(atoms, bond, opts, zoom, deg, labelShapes, doubleSides), L0, lineHalf, linesBetweenMetals(bond, atoms));
  const p1 = vadd(p1o, vscale(dir, trimA));
  const p2 = vadd(p2o, vscale(dir, -trimB));
  // Where a label has taken the bond's end, the line simply stops there, and
  // that end is finished off like any other free end.
  const labelEnds: Vec2[] = [];
  if (hasLabel(a) && trimA > 0) labelEnds.push(p1);
  if (hasLabel(c) && trimB > 0) labelEnds.push(p2);
  const round = (opts.joinStyle ?? "round") === "round";
  // how broad a ring in perspective's tapered edge is at its broad end, either side of its line: as the bold front edge it runs into - less
  // where a label there leaves little of it (`TAPER_LEAST`)
  const taperHalf = (at: number) =>
    hasLabel(atoms[at]) ? lineHalf + Math.max(0, boldHalf - lineHalf) * taperKept(L0 - trimA - trimB, 2 * boldHalf) : boldHalf;
  /** Whether `b` is broad at `at`: a bold bond at either end, a solid wedge at its wide end. */
  const broadAt = (b: Bond, at: number): boolean => {
    const k = bondKind(b);
    if (k === "bold" || (b.order === 2 && b.display === "bold")) return true;
    return (k === "wedge" || (b.order === 2 && b.display === "wedge")) && wedgeBaseAtom(b, deg) === at;
  };
  /**
   * The bonds carrying on from `at`, other than to `other`, to cut a broad
   * end along. A labelled atom has none: the bond stops short of the label,
   * so there is no join to make. Where another bond is broad at `at` too,
   * the two broad ends are joined to each other alone - one thick line round
   * the corner - and a thin bond there is left out of the cut: it starts at
   * the atom, inside the thick corner, as it would from a thick line's middle.
   */
  const neighboursAt = (at: number, other: number): Neighbour[] => {
    const atom = atoms[at];
    const out: Neighbour[] = [];
    if (!atom || hasLabel(atom)) return out;
    const doubleOff = toWorld(opts.doubleOffsetPx, zoom, units);
    const tripleOff = toWorld(opts.tripleOffsetPx, zoom, units);
    const dashLength = opts.dashLengthPx != null ? toWorld(opts.dashLengthPx, zoom, units) : toWorld(opts.hashSpacingPx, zoom, units) * 0.6;
    const here = adjBonds?.get(at) ?? [];
    const thickCorner = broadAt(bond, at) && here.some((b) => b !== bond && broadAt(b, at));
    for (const b of here) {
      const far = b.a1 === at ? b.a2 : b.a1;
      if (far === other || far === at) continue;
      if (thickCorner && !broadAt(b, at)) continue;
      // (a ring in perspective's bold edge and wedge meet square, their
      // outer corner filled to a point after (perspectiveCorners))
      if (inPerspective(bond) && inPerspective(b)) continue;
      const o = atoms[far];
      if (!o) continue;
      const d = vsub({ x: o.x, y: o.y }, { x: atom.x, y: atom.y });
      if (vlen(d) < 1e-9) continue;
      // Where that bond's lines lie either side of its own line, seen going
      // out from this atom: its offsets are taken from a1 to a2, so they turn
      // over when it leaves this atom from its a2 end.
      const turn = b.a1 === at ? 1 : -1;
      const offsets =
        b.order === 3
          ? multipleLines(b).map((k) => k * tripleOff)
          : b.order === 2
            ? doubleOffsets(b, doubleOff, doubleSides)
            : [0];
      // (a double bond with one line off its axis has its other line on it)
      const lines = (b.order === 2 && offsets.length === 1 ? [0, ...offsets] : offsets).map(
        (v) => v * turn,
      );
      // its own line as wide as it is drawn here: a bold bond's, a wedge's
      // broad end (a ring in perspective's front edge and the bonds toward
      // it meet flush, not with a step)
      const kind = bondKind(b);
      const shape = kind === "bold" || (b.order === 2 && b.display === "bold") ? "bold" : kind === "wedge" || (b.order === 2 && b.display === "wedge") ? "wedge" : null;
      const broad = b.display === "wedge" && b.stereo !== "up" ? boldHalf : broadHalf;
      const broadHere = shape === "wedge" && wedgeBaseAtom(b, deg) === at;
      const own = shape === "bold" ? boldHalf : broadHere ? broad : lineHalf;
      const halfOf = (v: number) => (Math.abs(v) < 1e-12 ? own : lineHalf);
      const broken = kind === "hashedWedge" || kind === "hashed" || kind === "dotted" || kind === "wavy";
      out.push({
        dir: vnorm(d),
        plus: Math.max(own, ...lines.map((v) => v + halfOf(v))),
        minus: Math.max(own, ...lines.map((v) => -v + halfOf(v))),
        wide: lines.length > 1,
        centred: !lines.includes(0),
        len: vlen(d),
        lines,
        run: broken || broadHere ? 0 : kind === "dashed" ? dashLength : Infinity,
      });
    }
    return out;
  };
  const kind = bondKind(bond);
  // an end of a ring in perspective's shape where another is broad too: kept
  // square, the outer corner between them filled after (perspectiveCorners)
  const metInPerspective = (at: number) =>
    inPerspective(bond) &&
    (adjBonds?.get(at) ?? []).some((b) => b !== bond && inPerspective(b) && (b.display === "bold" || wedgeBaseAtom(b, deg) === at));
  // how far the first hash sits from a bare atom the hashes start at
  const firstGap = toWorld(opts.hashFirstGapPx ?? opts.hashSpacingPx, zoom, units);
  if (kind === "bold") {
    polys.push(
      buildBoldBar(
        p1,
        p2,
        boldHalf,
        lineHalf,
        neighboursAt(bond.a1, bond.a2),
        neighboursAt(bond.a2, bond.a1),
        round,
        cutRuleOf(opts),
        metInPerspective(bond.a1),
        metInPerspective(bond.a2),
      ),
    );
    return { lines, polys };
  }
  if (kind === "hashed") {
    // Hashes as long as a bold bond is wide, set out as a hashed wedge's are:
    // from the atom with more bonds, one hash spacing out, or from a label
    // there, to flush with the far end.
    const fromA = (deg?.get(bond.a1) || 0) >= (deg?.get(bond.a2) || 0);
    const towards = fromA ? dir : vscale(dir, -1);
    const tStart = fromA ? trimA : trimB;
    const tEnd = fromA ? trimB : trimA;
    const spacing = toWorld(opts.hashSpacingPx, zoom, units);
    const hashes = buildHashes(
      fromA ? p1o : p2o,
      towards,
      tStart > 0 ? tStart : firstGap,
      L0 - tEnd,
      boldHalf,
      boldHalf,
      spacing,
      pxToWorld(lwPx, zoom),
      round,
      opts.fewestHashes,
      tStart > 0 ? tStart : 0,
    );
    for (const l of hashes.lines) l.widthPx = lwPx * (l.widthPx || 1);
    lines.push(...hashes.lines);
    polys.push(...hashes.polys);
    return { lines, polys, ends: hashes.ends };
  }
  if (kind === "dotted") {
    // round dots, whatever the ends: a line's width and a half across, three
    // line widths clear of each other (IUPAC GR-1.3: 2 to 4), at least three
    const lw = pxToWorld(lwPx, zoom);
    polys.push(...buildDots(p1, p2, lw * 0.75, lw * 3));
    return { lines, polys, ends: [] };
  }
  if (kind === "dashed") {
    const spacing = toWorld(opts.hashSpacingPx, zoom, units);
    const dash =
      opts.dashLengthPx != null
        ? toWorld(opts.dashLengthPx, zoom, units)
        : spacing * 0.6;
    const gap =
      opts.dashGapPx != null ? toWorld(opts.dashGapPx, zoom, units) : spacing * 0.4;
    const lw = pxToWorld(lwPx, zoom);
    const dashes = buildDashes(p1, p2, dash, gap, lw, round ? lw / 2 : 0);
    for (const l of dashes) l.widthPx = lwPx * (l.widthPx || 1);
    lines.push(...dashes);
    // every dash's ends are free, bar the ones on an atom, whose join sees to
    // them
    // (each as round as its line is thick: a squeezed dash's thinner - at a label too)
    const ends: Vec2[] = labelEnds.map((e) => {
      const at: FreeEnd = { ...e, share: dashes.length ? dashes[0].widthPx / lwPx : 1 };
      return at;
    });
    dashes.forEach((l, i) => {
      const share = l.widthPx / lwPx;
      const start: FreeEnd = { x: l.x1, y: l.y1, share };
      const end: FreeEnd = { x: l.x2, y: l.y2, share };
      if (i > 0) ends.push(start);
      if (i < dashes.length - 1) ends.push(end);
    });
    return { lines, polys, ends };
  }
  if (kind === "dative") {
    const headLength =
      opts.dativeHeadLengthPx != null
        ? toWorld(opts.dativeHeadLengthPx, zoom, units)
        : boldHalf * 3;
    const headHalf =
      opts.dativeHeadWidthPx != null
        ? toWorld(opts.dativeHeadWidthPx, zoom, units) / 2
        : boldHalf;
    const arrow = buildDativeArrow(p1, p2, headLength, headHalf);
    if (arrow.line) {
      arrow.line.widthPx = lwPx;
      lines.push(arrow.line);
    }
    polys.push(arrow.head);
    // the head's point is its own end; a label at the donor takes the line's
    return {
      lines,
      polys,
      ends: hasLabel(a) && trimA > 0 ? [p1] : [],
    };
  }
  if (kind === "wedge" || kind === "hashedWedge") {
    const baseAtP1 = wedgeBaseAtom(bond, deg) === bond.a1;
    const baseHalf = bond.display === "wedge" && bond.stereo !== "up" && bond.stereo !== "down" ? taperHalf(baseAtP1 ? bond.a1 : bond.a2) : broadHalf;
    // The narrow end is a bond's width, matching the join caps at atoms.
    const tipHalf = pxToWorld(lwPx * 0.5, zoom);
    const wideO = baseAtP1 ? p1o : p2o;
    const narrowO = baseAtP1 ? p2o : p1o;
    const trimWide = baseAtP1 ? trimA : trimB;
    const trimNarrow = baseAtP1 ? trimB : trimA;
    const bp1 = baseAtP1 ? p1 : p2;
    const bp2 = baseAtP1 ? p2 : p1;
    if (kind === "wedge") {
      // Directions of the bonds continuing from the wide end, to cut it along
      // them. A labelled atom is left out: the bond stops short of the label,
      // so there is no join to make.
      const baseIdx = baseAtP1 ? bond.a1 : bond.a2;
      const tipIdx = baseAtP1 ? bond.a2 : bond.a1;
      const neighbours = neighboursAt(baseIdx, tipIdx);
      const tri = buildWedgeTriangle(
        bp1,
        bp2,
        baseHalf,
        tipHalf,
        neighbours,
        round,
        hasLabel(atoms[tipIdx]) && trimNarrow > 0,
        cutRuleOf(opts),
        metInPerspective(baseIdx),
      );
      polys.push(tri);
      return { lines, polys };
    } else {
      // The hashes start where a label at the narrow atom leaves off, or one
      // hash spacing out from a bare atom, and run to the wide end or the
      // label there - or, where the style asks (`hashedWedgeShort`), stop
      // short of a bare atom there by a hash's own clear gap, the bonds on
      // from it starting at the atom on their own. Only where bonds go on
      // from it: at a bare end with none, the widest hash is the bond's
      // end, or the wedge would have none and look short (the maintainer,
      // 2026-11-05).
      const spacing = toWorld(opts.hashSpacingPx, zoom, units);
      const lw = pxToWorld(lwPx, zoom);
      const hashesTo = (end: number) =>
        buildHashes(
          narrowO,
          vnorm(vsub(wideO, narrowO)),
          trimNarrow > 0 ? trimNarrow : firstGap,
          end,
          lw / 2,
          baseHalf,
          spacing,
          lw,
          (opts.joinStyle ?? "round") === "round",
          opts.fewestHashes,
          trimNarrow > 0 ? trimNarrow : 0,
        );
      const reaching = hashesTo(L0 - trimWide);
      // (never below what the style asks for: where stopping short would leave fewer than its three - or than
      // reaching the atom gives, if that is fewer - or none at all on the very shortest, the hashes reach the atom)
      const wideIdx = baseAtP1 ? bond.a1 : bond.a2;
      const bondsAtWide = deg?.get(wideIdx) ?? adjBonds?.get(wideIdx)?.length;
      // (not known - no bonds told - as bonds going on, as it was)
      const goesOn = bondsAtWide == null || bondsAtWide > 1;
      const shortBy = opts.hashedWedgeShort && goesOn && !(trimWide > 0) ? Math.max(lw, spacing - lw) : 0;
      const stopped = shortBy > 0 ? hashesTo(L0 - trimWide - shortBy) : reaching;
      const count = (h: { lines: unknown[]; polys: unknown[] }) => h.lines.length + h.polys.length;
      const least = Math.max(1, Math.min(count(reaching), opts.fewestHashes ?? 1));
      const hashes = count(stopped) >= least ? stopped : reaching;
      for (const l of hashes.lines) l.widthPx = lwPx * (l.widthPx || 1);
      lines.push(...hashes.lines);
      polys.push(...hashes.polys);
      return { lines, polys, ends: hashes.ends };
    }
  }
  if (bond.stereo === "wavy") {
    // The wave starts at the stereocentre: the atom with more bonds, or the
    // first when they have as many.
    const fromA = wavyFromA1(bond, deg);
    lines.push(
      ...buildWavySegments(
        fromA ? p1o : p2o,
        fromA ? p2o : p1o,
        fromA ? trimA : trimB,
        L0 - (fromA ? trimB : trimA),
        toWorld(opts.wavyAmpPx, zoom, units),
        toWorld(opts.wavyPeriodPx, zoom, units),
        zoom,
      )
    );
    for (const l of lines) l.widthPx = lwPx;
    // A wave is short straight pieces end to end; the corner between two of
    // them wants the same finish as a join, or it shows as a nick.
    const bends: Bend[] = [];
    for (let i = 1; i < lines.length; i++) {
      const prev = lines[i - 1];
      const next = lines[i];
      bends.push({
        at: { x: next.x1, y: next.y1 },
        dirs: [
          vnorm({ x: prev.x1 - prev.x2, y: prev.y1 - prev.y2 }),
          vnorm({ x: next.x2 - next.x1, y: next.y2 - next.y1 }),
        ],
      });
    }
    // Both ends of the wave are free: the far one can stop at the top of a
    // turn, off the line and away from the atom's own join.
    const waveEnds =
      lines.length > 0
        ? [
            { x: lines[0].x1, y: lines[0].y1 },
            { x: lines[lines.length - 1].x2, y: lines[lines.length - 1].y2 },
          ]
        : [];
    return { lines, polys, bends, ends: waveEnds };
  }
  if (bond.order === 1) {
    // No trimming: ensure bonds meet cleanly at atoms
    lines.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, widthPx: lwPx });
    return { lines, polys, ends: labelEnds };
  }
  if (bond.order === 2) {
    const off = toWorld(opts.doubleOffsetPx, zoom, units);
    const dir = vnorm(vsub(p2, p1));
    const n = vperp(dir);

    const mode = bond.doubleMode || "auto";
    // Which side the second line goes: null puts one either side, at half
    // the offset, and a number puts a single one that far off the axis.
    const sgn =
      mode === "center"
        ? null
        : mode === "left"
          ? 1
          : mode === "right"
            ? -1
            : autoSgn == null || !isFinite(autoSgn)
              ? null
              : autoSgn >= 0
                ? 1
                : -1;
    if (sgn == null) {
      // Symmetric placement: two lines at +/-off/2 from the axis, each run on
      // to meet its neighbour's where two double bonds share an atom
      const pair = centredPair(
        p1,
        p2,
        dir,
        n,
        off,
        lwPx,
        bond,
        atoms,
        (idx) => hasLabel(atoms[idx]),
        adjBonds,
        doubleSides,
        opts.centredJoinMinDeg ?? 20,
      );
      lines.push(...pair.lines);
      return { lines, polys, meets: pair.meets, ends: pair.ends };
    }
    // Skew placement: the bond's own line, and a second one to one side of
    // it. That one meets the line of a double bond next door where they share
    // an atom, rather than stopping short of it: two double bonds in a row
    // read as a chain that way, and as four loose lines otherwise. Elsewhere
    // it stops on the bisector of the angle it runs inside, and runs up to an
    // atom with nothing on its side - in a ring, both ends; in a chain, the
    // end inside the zigzag. A label takes both lines' ends alike, and meets
    // nothing: the lines stop where it has cut them.
    const o = vscale(n, off * sgn);
    const around = (idx: number) =>
      (adjBonds?.get(idx) ?? []).filter((nb) => nb !== bond);
    const back1 = hasLabel(a)
      ? 0
      : sideLineBack(atoms, bond.a1, dir, vscale(n, sgn), off, around(bond.a1));
    const back2 = hasLabel(c)
      ? 0
      : sideLineBack(
          atoms,
          bond.a2,
          vscale(dir, -1),
          vscale(n, sgn),
          off,
          around(bond.a2),
        );
    const room = Math.max(
      0,
      vlen(vsub(p2, p1)) * (opts.innerLineMaxShortening ?? 0.45),
    );
    const ps1 = vadd(p1, vscale(dir, Math.min(back1, room)));
    const ps2 = vadd(p2, vscale(dir, -Math.min(back2, room)));
    const others = (idx: number) =>
      hasLabel(atoms[idx])
        ? []
        : (adjBonds?.get(idx) ?? []).filter(
            (nb) =>
              nb !== bond &&
              nb.order === 2 &&
              nb.stereo !== "up" &&
              nb.stereo !== "down",
          );
    const sideOf = (nb: Bond) => doubleOffsets(nb, off, doubleSides);
    const ps1b = mitreOffsetEnd(
      atoms,
      bond.a1,
      p1,
      dir,
      dir,
      off * sgn,
      vadd(ps1, o),
      sideOf,
      others(bond.a1),
      off * 2,
    );
    const ps2b = mitreOffsetEnd(
      atoms,
      bond.a2,
      p2,
      dir,
      vscale(dir, -1),
      off * sgn,
      vadd(ps2, o),
      sideOf,
      others(bond.a2),
      off * 2,
    );
    // a ring's bond in perspective: its own line bold, or a wedge toward
    // the viewer, the second line beside it as ever
    if (bond.display === "bold") {
      polys.push(
        buildBoldBar(
          p1,
          p2,
          boldHalf,
          lineHalf,
          neighboursAt(bond.a1, bond.a2),
          neighboursAt(bond.a2, bond.a1),
          round,
          cutRuleOf(opts),
          metInPerspective(bond.a1),
          metInPerspective(bond.a2),
        ),
      );
    } else if (bond.display === "wedge") {
      const baseAtP1 = wedgeBaseAtom(bond, deg) === bond.a1;
      const [baseIdx, tipIdx] = baseAtP1 ? [bond.a1, bond.a2] : [bond.a2, bond.a1];
      polys.push(
        buildWedgeTriangle(
          baseAtP1 ? p1 : p2,
          baseAtP1 ? p2 : p1,
          taperHalf(baseIdx),
          pxToWorld(lwPx * 0.5, zoom),
          neighboursAt(baseIdx, tipIdx),
          round,
          hasLabel(atoms[tipIdx]) && (baseAtP1 ? trimB : trimA) > 0,
          cutRuleOf(opts),
          metInPerspective(baseIdx),
        ),
      );
    } else lines.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, widthPx: lwPx });
    lines.push({
      x1: ps1b.at.x,
      y1: ps1b.at.y,
      x2: ps2b.at.x,
      y2: ps2b.at.y,
      widthPx: lwPx,
    });
    const meets: Meet[] = [];
    const ends: Vec2[] = [...labelEnds];
    const along = vnorm(vsub(ps2b.at, ps1b.at));
    if (ps1b.met) meets.push({ at: ps1b.at, dir: along });
    else ends.push(ps1b.at);
    if (ps2b.met) meets.push({ at: ps2b.at, dir: vscale(along, -1) });
    else ends.push(ps2b.at);
    return { lines, polys, meets, ends };
  }
  if (bond.order === 3) {
    // Triple bond outer offset matches the double-bond offset
    const off = toWorld(opts.doubleOffsetPx, zoom, units);
    // The outer lines run the bond's whole length, square to the atoms at
    // either end, as ACS 1996 draws them; a quadruple bond's four as far
    // apart as a triple bond's three.
    const steps = multipleLines(bond);
    const drawn = buildParallelLines(p1, p2, off, steps, lwPx);
    lines.push(...drawn);
    // (the bond's own ends, on its axis, are a line's ends only where a line lies there: rounded off beside a label else, a dot in mid air)
    const ends = [...(steps.includes(0) ? labelEnds : []), ...drawn.flatMap((l, k) => (steps[k] ? [{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }] : []))];
    return { lines, polys, ends };
  }
  lines.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, widthPx: lwPx });
  return { lines, polys, ends: labelEnds };
}

/**
 * Where bonds meet, and where one simply ends, the drawing is finished off:
 * with a cap of half a line width when joins are round, and with a mitre
 * between the bonds when they are sharp. Not every atom wants one.
 *
 * `caps` are the atoms a round cap belongs on and `mitres` the atoms a sharp
 * join is built at, with the directions of the plain bonds arriving there.
 * The drag preview draws the atom it is carrying itself, so it asks the same
 * question of the same function rather than guessing: a dot the drawing does
 * not have must not appear for as long as the atom is moving.
 */
export function joinsAtAtoms(
  atoms: Atom[],
  bonds: Bond[],
  opts: LayoutOptions,
  deg: Map<number, number>,
  doubleSides?: Map<Bond, number | undefined>,
): { caps: Set<number>; mitres: Map<number, Vec2[]> } {
  // A double bond drawn centred has no line along the bond itself, so nothing
  // of it reaches the atom for a cap to round off: a cap there is a dot in
  // mid air between the two lines. Which way an automatic one went is known
  // once the sides are worked out; without them, it is taken as centred.
  // Nor has a quadruple bond a line there, two of its four either side.
  const onAxis = (b: Bond) =>
    !isQuadruple(b) &&
    (b.order !== 2 ||
      (doubleSides
        ? doubleOffsets(b, 1, doubleSides).length === 1
        : b.doubleMode !== undefined &&
          b.doubleMode !== "auto" &&
          b.doubleMode !== "center"));
  // A wavy bond starts on the line at its stereocentre but stops short of
  // the other atom - at the top of a turn, if that is where it falls - and
  // its own end is finished where it stops. Nothing of it reaches that atom,
  // and a cap there is a dot out beyond the wave.
  const wavyFar = (b: Bond): number | null =>
    bondKind(b) !== "wavy" ? null : wavyFromA1(b, deg) ? b.a2 : b.a1;
  const reaching = new Map<number, number>();
  for (const b of bonds) {
    if (!onAxis(b)) continue;
    for (const e of [b.a1, b.a2]) {
      if (e !== wavyFar(b)) reaching.set(e, (reaching.get(e) ?? 0) + 1);
    }
  }
  const plainDirs = new Map<number, Vec2[]>();
  const plainEnds = new Set<number>();
  for (const b of bonds) {
    // A wedge or a bold bond is a shape of its own, and a hashed one is a row
    // of hashes: a cap at any of them would sit past its end as a loose dot.
    const kind = bondKind(b);
    if (
      kind === "wedge" ||
      kind === "hashedWedge" ||
      kind === "bold" ||
      kind === "hashed" ||
      kind === "dotted"
    ) {
      continue;
    }
    if (!onAxis(b)) continue;
    // a dative bond's line ends at the donor; at the acceptor its arrow's
    // point is the end, and a cap there would blunt it. A wave ends at its
    // stereocentre only.
    const ends =
      kind === "dative" ? [b.a1] : [b.a1, b.a2].filter((e) => e !== wavyFar(b));
    const p = { x: atoms[b.a1].x, y: atoms[b.a1].y };
    const q = { x: atoms[b.a2].x, y: atoms[b.a2].y };
    for (const e of ends) plainEnds.add(e);
    if (vlen(vsub(q, p)) < 1e-9) continue;
    const dirTo = (e: number, d: Vec2) => {
      const here = plainDirs.get(e);
      if (here) here.push(d);
      else plainDirs.set(e, [d]);
    };
    if (ends.includes(b.a1)) dirTo(b.a1, vnorm(vsub(q, p)));
    if (ends.includes(b.a2)) dirTo(b.a2, vnorm(vsub(p, q)));
  }
  // The wide end of a solid wedge covers the join at its atom itself, either
  // by reaching past it or by being cut along the bonds there; a cap on top of
  // that only bulges out of the wedge.
  const wedgeEnds = new Set<number>();
  for (const b of bonds) {
    if (bondKind(b) === "wedge" || (b.order === 2 && b.display === "wedge")) wedgeEnds.add(wedgeBaseAtom(b, deg));
  }
  const caps = new Set<number>();
  const mitres = new Map<number, Vec2[]>();
  for (let i = 0; i < atoms.length; i++) {
    const d = deg.get(i) || 0;
    const showLabel = showsLabel(atoms[i], opts) || (writingShare(atoms[i], opts) ?? 0) > 0;
    // A label takes the bond's end with it - one being written over the
    // atom too - and a wedge's wide end covers its own join, so neither
    // wants anything here.
    if (showLabel || wedgeEnds.has(i)) continue;
    // A free end of a plain bond, or any atom bonds meet at - including one
    // where only wedges meet, whose thin ends are each a bond wide and do
    // not fill the join between them on their own. Something has to reach
    // the atom for the cap to round off, though.
    if (plainEnds.has(i) || (d >= 2 && (reaching.get(i) ?? 0) > 0)) caps.add(i);
    if (d >= 2) mitres.set(i, plainDirs.get(i) ?? []);
  }
  return { caps, mitres };
}

/** Each atom's bonds (by index), in their order - a bond to itself twice. */
function bondsByAtom(bonds: Bond[]): Map<number, Bond[]> {
  const adjBonds = new Map<number, Bond[]>();
  const add = (k: number, b: Bond) => {
    const here = adjBonds.get(k);
    if (here) here.push(b);
    else adjBonds.set(k, [b]);
  };
  for (const b of bonds) {
    add(b.a1, b);
    add(b.a2, b);
  }
  return adjBonds;
}

/**
 * The circles a drawing's rings are drawn with, as the layout draws them -
 * a ring bound face-on to a metal through all its atoms always, and a
 * six-membered ring with three double bonds where `opts.aromaticCircle`
 * asks for its circle - with the bonds they stand in for, by the ids of
 * their atoms ("3-7"). They depend only on where the atoms are and how they
 * are bonded, not on the zoom: what the canvas offers a circle at is found
 * without laying the drawing out.
 */
export function ringCircles(
  atoms: Atom[],
  bonds: Bond[],
  opts: LayoutOptions,
  adjBonds: Map<number, Bond[]> = bondsByAtom(bonds),
): { circles: Circle[]; edges: Set<string>; faceOn: Map<Circle, readonly number[]> } {
  const circles: Circle[] = [];
  // (the atoms of each ring bound face-on, by its circle)
  const faceOn = new Map<Circle, readonly number[]>();
  // Every six-membered cycle, as found walking out from each atom in turn
  // (each once from each of its atoms, either way round), its atoms in
  // order: a path of six led back to where it started.
  const sixCycles = (found: (cycle: number[]) => void) => {
    const adj = new Map<number, number[]>();
    for (const b of bonds) {
      if (!ofTheStructure(b)) continue;
      for (const [k, v] of [[b.a1, b.a2], [b.a2, b.a1]]) {
        const here = adj.get(k);
        if (here) here.push(v);
        else adj.set(k, [v]);
      }
    }
    const n = atoms.length;
    const path: number[] = [];
    const visited = new Set<number>();
    // How many bonds each atom is from the one walked out from, up to three
    // (no atom of a six-membered ring is further from another): a step to
    // an atom too far out to get back from in the steps left is not taken,
    // which finds the same cycles in the same order without walking every
    // chain and ring system out to six atoms. (Not where a bond names an
    // atom that is not there: then every step is taken.)
    const near = bonds.every((b) => Number.isInteger(b.a1) && Number.isInteger(b.a2) && b.a1 >= 0 && b.a2 >= 0 && b.a1 < n && b.a2 < n);
    const from = new Int32Array(near ? n : 0).fill(-1);
    const dist = new Int8Array(near ? n : 0);
    const reach = (start: number) => {
      from[start] = start;
      dist[start] = 0;
      const q = [start];
      for (let h = 0; h < q.length; h++) {
        const u = q[h];
        if (dist[u] === 3) continue;
        for (const v of adj.get(u) || []) {
          if (from[v] === start) continue;
          from[v] = start;
          dist[v] = dist[u] + 1;
          q.push(v);
        }
      }
    };
    // (a cycle's k-th atom is at most 7 - k bonds from its first)
    const canReturn = (a: number, start: number, length: number) =>
      !near || (from[a] === start && dist[a] <= 7 - length);
    const walk = (startIdx: number, currIdx: number) => {
      if (path.length === 6) {
        if ((adj.get(currIdx) || []).includes(startIdx)) found([...path]);
        return;
      }
      for (const nxt of adj.get(currIdx) || []) {
        if (nxt === startIdx && path.length >= 3) continue;
        if (visited.has(nxt)) continue;
        if (!canReturn(nxt, startIdx, path.length + 1)) continue;
        visited.add(nxt);
        path.push(nxt);
        walk(startIdx, nxt);
        path.pop();
        visited.delete(nxt);
      }
    };
    for (let i = 0; i < n; i++) {
      if (near) reach(i);
      path.push(i);
      visited.add(i);
      walk(i, i);
      path.pop();
      visited.delete(i);
    }
  };
  // optional aromatic circle detection (6-cycle with >=3 double bonds)
  const aromaticEdges = new Set<string>();
  // and a ring bound face-on to a metal through all its atoms, always: its
  // pi system the circle's - an ellipse where it is seen in perspective -
  // not double bonds (Cp, an arene), the circle fitted to its atoms
  for (const ring of hapticRings(atoms, bonds)) {
    const pts = ring.map((i) => atoms[i]);
    const c = { x: pts.reduce((t, p) => t + p.x, 0) / pts.length, y: pts.reduce((t, p) => t + p.y, 0) / pts.length };
    let xx = 0;
    let yy = 0;
    let xy = 0;
    for (const p of pts) {
      xx += ownMath.sq(p.x - c.x);
      yy += ownMath.sq(p.y - c.y);
      xy += (p.x - c.x) * (p.y - c.y);
    }
    xx /= pts.length;
    yy /= pts.length;
    xy /= pts.length;
    // (a regular ring's corners spread as an ellipse's points do: its
    // half-axes the root of twice the spread along each)
    const mid = (xx + yy) / 2;
    const span = Math.sqrt(ownMath.sq((xx - yy) / 2) + xy * xy);
    const long = Math.sqrt(2 * (mid + span));
    const short = Math.sqrt(2 * Math.max(0, mid - span));
    const angle = 0.5 * ownMath.atan2(2 * xy, xx - yy);
    const circle: Circle = { c, r: long * (opts.aromaticCircleSize ?? 0.5), squash: long ? short / long : 1, angle };
    circles.push(circle);
    faceOn.set(circle, ring);
    for (const e of bonds) {
      if (e.endpoints?.length || !ring.includes(e.a1) || !ring.includes(e.a2)) continue;
      const u = atoms[e.a1].id;
      const v = atoms[e.a2].id;
      aromaticEdges.add(u < v ? `${u}-${v}` : `${v}-${u}`);
    }
  }
  const enableAll = opts.aromaticCircle === true;
  const enabledSet: Set<string> | null =
    typeof opts.aromaticCircle === "object" &&
    opts.aromaticCircle &&
    (opts.aromaticCircle as any).enabled
      ? (opts.aromaticCircle as any).enabled
      : null;
  if (enableAll || enabledSet) {
    const seen = new Set<string>();
    sixCycles((cycle) => {
      // ringKey: concatenation of atom.id in ascending order
      const ids = cycle.map((i) => atoms[i].id).sort((a, b) => a - b);
      const ringKey = ids.join("-");
      if (seen.has(ringKey)) return;
      seen.add(ringKey);
      let doubles = 0;
      const pts: Vec2[] = [];
      for (let i = 0; i < 6; i++) {
        const u = cycle[i];
        const v = cycle[(i + 1) % 6];
        // (the first bond between them, as in the whole list: the first at u)
        const be = (adjBonds.get(u) ?? []).find(
          (bb) =>
            (bb.a1 === u && bb.a2 === v) || (bb.a1 === v && bb.a2 === u)
        );
        if (be && be.order === 2) doubles++;
        pts.push({ x: atoms[u].x, y: atoms[u].y });
        // Edge-key calculation is deferred to demotion time; skip here
      }
      const isAromatic = doubles >= 3;
      const isEnabled =
        enableAll || (!!enabledSet && enabledSet.has(ringKey));
      if (isAromatic && isEnabled) {
        const c = pts.reduce(
          (acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }),
          { x: 0, y: 0 }
        );
        c.x /= 6;
        c.y /= 6;
        let r = 0;
        for (const p of pts) r += ownMath.hypot(p.x - c.x, p.y - c.y);
        r /= 6;
        circles.push({ c, r: r * (opts.aromaticCircleSize ?? 0.5), key: ringKey });
        // Demote these 6 edges (belonging to this ring)
        for (let i = 0; i < 6; i++) {
          const u = cycle[i];
          const v = cycle[(i + 1) % 6];
          const idu = atoms[u].id,
            idv = atoms[v].id;
          const ekey = idu < idv ? `${idu}-${idv}` : `${idv}-${idu}`;
          aromaticEdges.add(ekey);
        }
      }
    });
  }
  return { circles, edges: aromaticEdges, faceOn };
}

/**
 * Of a haptic bond `b`, its atoms as an η3-allyl - three, bonded in a chain,
 * its ends not bonded to each other - by index, an end, the middle, the
 * other end; null for a ring or anything else.
 */
function allylChainOf(atoms: Atom[], bonds: readonly Bond[], b: Bond): [number, number, number] | null {
  if (b.endpoints?.length !== 3 || b.attach === "any") return null;
  const indexOf = new Map(atoms.map((a, i) => [a.id, i]));
  const e = b.endpoints.map((id) => indexOf.get(id));
  if (e.some((i) => i == null)) return null;
  const bonded = (u: number, v: number) => bonds.some((x) => !x.endpoints?.length && ((x.a1 === u && x.a2 === v) || (x.a1 === v && x.a2 === u)));
  for (const k of [0, 1, 2]) {
    const [p, q] = e.filter((_, i) => i !== k) as number[];
    if (bonded(p, e[k]!) && bonded(q, e[k]!) && !bonded(p, q)) return [p, e[k]!, q];
  }
  return null;
}

/**
 * The bonds as drawn, an η3-allyl's two bonds single whatever their orders
 * (the maintainer, 2026-10-18; IUPAC GR-6.4: the curve is the delocalised
 * system, the single bonds its frame), as a ring's circle does. The drawing's own bonds keep their orders.
 */
function allylsSingle(atoms: Atom[], bonds: Bond[]): Bond[] {
  if (!bonds.some((b) => b.endpoints?.length === 3)) return bonds;
  const single = new Set<string>();
  for (const b of bonds) {
    const chain = allylChainOf(atoms, bonds, b);
    if (!chain) continue;
    for (const [u, v] of [[chain[0], chain[1]], [chain[1], chain[2]]]) single.add(u < v ? `${u}-${v}` : `${v}-${u}`);
  }
  if (!single.size) return bonds;
  return bonds.map((b) => (!b.endpoints?.length && b.order !== 1 && single.has(b.a1 < b.a2 ? `${b.a1}-${b.a2}` : `${b.a2}-${b.a1}`) ? { ...b, order: 1 } : b));
}

/**
 * An η3-allyl's delocalisation curve (lib/chem/allylArc), where `b` is the
 * haptic bond of one - three atoms bonded in a chain, its ends not bonded
 * to each other: short straight pieces just inside the chain, solid and as
 * wide as the bond's line (IUPAC GR-6.2), the corners between them finished
 * as a wave's are; none otherwise.
 */
function allylCurvePrimitives(
  atoms: Atom[],
  bonds: readonly Bond[],
  b: Bond,
  widthPx: number,
  opts: LayoutOptions,
  zoom: number,
): { lines: LineSeg[]; bends: Bend[]; ends: Vec2[]; middle: Vec2 } | null {
  const chain = allylChainOf(atoms, bonds, b);
  if (!chain) return null;
  // (kept from the chain's bonds by a double bond's spacing in the style, measured where it comes nearest: GR-6.1)
  const { points, middle } = allylCurve(atoms[chain[0]], atoms[chain[1]], atoms[chain[2]], toWorld(opts.doubleOffsetPx, zoom, opts.units ?? "px"));
  const lines: LineSeg[] = [];
  for (let i = 1; i < points.length; i++) lines.push({ x1: points[i - 1].x, y1: points[i - 1].y, x2: points[i].x, y2: points[i].y, widthPx });
  const bends: Bend[] = [];
  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1];
    const next = lines[i];
    bends.push({ at: { x: next.x1, y: next.y1 }, dirs: [vnorm({ x: prev.x1 - prev.x2, y: prev.y1 - prev.y2 }), vnorm({ x: next.x2 - next.x1, y: next.y2 - next.y1 })] });
  }
  return { lines, bends, ends: [points[0], points[points.length - 1]], middle };
}

/** The radius of a Newman projection's circle, in bond lengths: by eye, no basis claimed. A group's atom lies a whole bond length from the centre. */
export const NEWMAN_CIRCLE = 0.5;

/**
 * Whether two bonded atoms are seen end-on: at one place on the page, one nearer than the other - a Newman projection's central bond, which has no
 * drawn length and no direction. The one place that says so; the atom with the greater depth is the front atom.
 */
export function isEndOn(a: { x: number; y: number; z?: number }, b: { x: number; y: number; z?: number }): boolean {
  return a.z != null && b.z != null && a.z !== b.z && ownMath.hypot(a.x - b.x, a.y - b.y) < 1e-6;
}

/** The Newman pairs of a drawing: each single bond seen end-on (`isEndOn`), by its place among the bonds, with its front atom and its back atom's indices. */
export function newmanPairs(atoms: readonly Atom[], bonds: readonly Bond[]): { bond: number; front: number; back: number }[] {
  if (!atoms.some((a) => a.z != null)) return [];
  return bonds.flatMap((b, bond) => {
    const [p, q] = [atoms[b.a1], atoms[b.a2]];
    if (b.order !== 1 || !p || !q || !isEndOn(p, q)) return [];
    return p.z! > q.z! ? [{ bond, front: b.a1, back: b.a2 }] : [{ bond, front: b.a2, back: b.a1 }];
  });
}

/**
 * A drawing's primitives, a Newman projection's drawn as one: the central bond - seen end-on, no length - is not drawn at all; a bond out of the
 * back atom starts at the circle's rim, not at the centre (the front atom's bonds meet there: Moss 1996, *Newman Projection*, the circle stands for the
 * nearer atom); and the circle itself is one of the drawing's circles, a bond length across at its half (`NEWMAN_CIRCLE`). Every other drawing
 * goes straight to `primitivesOf`.
 */
export function buildAllPrimitives(
  atoms: Atom[],
  bonds: Bond[],
  opts: LayoutOptions,
  zoom: number,
  labels: TextItem[] = buildTextLabels(atoms, opts, bonds),
  hulls?: LabelHulls,
  turned?: TurnedBonds,
  /** Filled with whose each of it is - not told of a Newman projection, some of whose bonds are drawn between points of its own. */
  whose?: Whose,
): ReturnType<typeof primitivesOf> {
  const pairs = newmanPairs(atoms, bonds);
  if (!pairs.length) return primitivesOf(atoms, bonds, opts, zoom, labels, hulls, turned, whose);
  const ends = new Set(pairs.map((p) => p.bond));
  const backOf = new Map(pairs.map((p) => [p.back, p]));
  const drawnAtoms = [...atoms];
  let nextId = Math.max(0, ...atoms.map((a) => a.id)) + 1;
  const kept: number[] = [];
  const drawnBonds: Bond[] = [];
  bonds.forEach((b, k) => {
    if (ends.has(k)) return;
    let c = b;
    for (const end of ["a1", "a2"] as const) {
      const pair = backOf.get(b[end]);
      if (!pair) continue;
      const [back, other] = [atoms[pair.back], atoms[end === "a1" ? b.a2 : b.a1]];
      const rim = NEWMAN_CIRCLE * NOMINAL_BOND_LENGTH * (back.magnified ?? 1);
      const d = ownMath.hypot(other.x - back.x, other.y - back.y);
      if (d <= rim) continue;
      // (the bond starts at the rim: a bare vertex of its own there, the back atom's other bonds each its own)
      drawnAtoms.push({ id: nextId++, x: back.x + ((other.x - back.x) / d) * rim, y: back.y + ((other.y - back.y) / d) * rim, el: "C" } as Atom);
      c = { ...c, [end]: drawnAtoms.length - 1 };
    }
    drawnBonds.push(c);
    kept.push(k);
  });
  const prim = primitivesOf(drawnAtoms, drawnBonds, opts, zoom, labels, hulls, turned);
  // (the reach of the bonds drawn, each at its own place among the drawing's bonds; the central bond reaches nowhere)
  const reach: BondReach[] = bonds.map(() => ({ left1: 0, right1: 0, left2: 0, right2: 0 }));
  kept.forEach((k, i) => (reach[k] = prim.reach[i]));
  const circles = pairs.map((p) => magnifiedLine({ c: { x: atoms[p.front].x, y: atoms[p.front].y }, r: NEWMAN_CIRCLE * NOMINAL_BOND_LENGTH * (atoms[p.front].magnified ?? 1), key: `newman-${atoms[p.front].id}-${atoms[p.back].id}` }, atoms[p.front]));
  return { ...prim, circles: [...prim.circles, ...circles], reach };
}

function primitivesOf(
  atoms: Atom[],
  bonds: Bond[],
  opts: LayoutOptions,
  zoom: number,
  // (the labels, where the caller has them already, and their letters' outlines)
  labels: TextItem[] = buildTextLabels(atoms, opts, bonds),
  hulls: LabelHulls = hullsOf(toWorld(opts.fontPx, zoom, opts.units), labelSetOf(opts)),
  // (the drawing turned whole: its bonds as they were drawn before the turn, or where to note them)
  turned?: TurnedBonds,
  whose?: Whose,
): {
  lines: LineSeg[];
  polys: Poly[];
  circles: Circle[];
  fills: Circle[];
  reach: BondReach[];
  crowded: Crowded[];
} {
  bonds = allylsSingle(atoms, bonds);
  // (each atom's depth: as drawn, or a group's out of a ring in perspective as its ring atom is read to send it - for where a bond passes behind another)
  const depthOf = depthsOf(atoms, bonds);
  const lines: LineSeg[] = [];
  const polys: Poly[] = [];
  const circles: Circle[] = [];
  const fills: Circle[] = [];
  // (what was drawn since the last said to be `who`'s)
  const said = (who: number) => {
    if (!whose) return;
    while (whose.lines.length < lines.length) whose.lines.push(who);
    while (whose.polys.length < polys.length) whose.polys.push(who);
    while (whose.fills.length < fills.length) whose.fills.push(who);
  };
  const deg = degreeMap(bonds);
  // adjacency by index
  // Which side the second line of each double bond takes. Worked out for all
  // of them before any is drawn, so that a bond can meet its neighbour's line
  // where they share an atom instead of stopping short of it - by the one rule
  // the editor reads them by too (doubleSides, IUPAC 2008 GR-1.10).
  const doubleSides = new Map<Bond, number | undefined>();
  const sidesOf = (of: Bond[]) => {
    for (const [i, sgn] of doubleBondSides(atoms, of, opts)) doubleSides.set(of[i], sgn);
  };
  sidesOf(bonds);

  // measure the labels once: the bonds are trimmed to them
  const labelShapes = new Map<number, Vec2[][]>();
  for (const tx of labels) {
    if (tx.atom != null) labelShapes.set(tx.atom, hulls.get(tx));
  }
  // (a ring in perspective's tapered edge that a label leaves too little of: the plain line it stands for, to all that is drawn with it)
  const asLines = bonds.map((b) => (taperAsLine(atoms, b, opts, zoom, deg, labelShapes, doubleSides) ? { ...b, display: undefined } : b));
  if (asLines.some((b, i) => b !== bonds[i])) {
    bonds = asLines;
    sidesOf(bonds);
  }
  // bonds at each atom
  const adjBonds = bondsByAtom(bonds);
  // the rings' circles, and the bonds they stand in for - in the colour of
  // the ring's bonds where they are all given one
  const ringed = ringCircles(atoms, bonds, opts, adjBonds);
  // (a ring's bonds found from its own atoms' bonds - not every bond tried
  // again for every circle)
  const indexOfId = ringed.circles.length ? new Map(atoms.map((a, i) => [a.id, i])) : null;
  const ringBonds = (key: string): Bond[] => {
    const ids = new Set(key.split("-").map(Number));
    const out: Bond[] = [];
    for (const id of ids) {
      const i = indexOfId!.get(id);
      for (const b of i == null ? [] : (adjBonds.get(i) ?? [])) if (b.a1 === i && ids.has(atoms[b.a2].id)) out.push(b);
    }
    return out;
  };
  // (a ring's in perspective, its short way no more than a label's height, stopped short of its own atoms' labels as a bond is: the N of an azaferrocene)
  const roomAtLabel = (opts.labelMarginPx != null ? toWorld(opts.labelMarginPx, zoom, opts.units) : toWorld(opts.fontPx, zoom, opts.units) * 0.16) + lineHalfOf(opts, zoom);
  for (const found of ringed.circles) {
    const its = found.key ? indexOfId!.get(Number(found.key.split("-")[0])) : ringed.faceOn.get(found)?.[0];
    const c = magnifiedLine(found, its == null ? undefined : atoms[its]);
    const color = c.key ? sameColor(ringBonds(c.key)) : undefined;
    const letters = (ringed.faceOn.get(found) ?? []).flatMap((i) => (labelShapes.get(i) ?? []).map((h) => h.map((p) => ({ x: atoms[i].x + p.x, y: atoms[i].y + p.y }))));
    for (const part of letters.length ? clearOfLetters(c, letters, roomAtLabel) : [c]) circles.push(color ? { ...part, color } : part);
  }
  const aromaticEdges = ringed.edges;
  // join fill caps for degree==2 to avoid wedge gaps at ~120°
  const widthPx =
    opts.units === "world" ? opts.lineWidthPx * zoom : opts.lineWidthPx;
  const rWorld =
    opts.units === "world"
      ? opts.lineWidthPx * 0.5
      : pxToWorld(widthPx * 0.5, zoom); // restore previous size
  // How a plain bond ends, and how plain bonds meet. Round: a cap of half a
  // line width at every end, so a join and the end of a chain are rounded to
  // the same degree. Sharp: a flat end, and a mitre where two bonds meet.
  const roundJoins = (opts.joinStyle ?? "round") === "round";
  const joins = joinsAtAtoms(atoms, bonds, opts, deg, doubleSides);
  // (a join in the colour its bonds share, where they share one)
  const joinColor = (i: number) => sameColor(adjBonds.get(i) ?? []);
  if (!roundJoins) {
    for (const [i, dirs] of joins.mitres) {
      const color = joinColor(i);
      polys.push(
        ...mitreJoinPolys({ x: atoms[i].x, y: atoms[i].y }, dirs, rWorld).map((p) => (color ? { ...p, color } : p)),
      );
      said(-1 - i);
    }
  }
  said(NOBODY);
  // build lines/polys - each in its bond's colour, where it has one, the
  // ends and corners it leaves to be finished too
  const meets: (Meet & { color?: string })[] = [];
  const freeEnds: (Vec2 & { color?: string })[] = [];
  const bends: (Bend & { color?: string })[] = [];
  const reach: BondReach[] = [];
  const crowded: Crowded[] = [];
  const drawn = new Map<Bond, ReturnType<typeof buildBondPrimitives>>();
  const carries = turned?.motion ? carriedBonds(atoms, bonds, doubleSides, labelShapes, turned.kept) : null;
  if (turned) turned.anew = 0;
  for (const [k, b] of bonds.entries()) {
    if (carries?.(b, k)) {
      drawn.set(b, carriedBuilt(turned!.kept[k].built, turned!.motion!));
      reach.push(turned!.kept[k].reach);
      continue;
    }
    if (turned) turned.anew++;
    const u = atoms[b.a1].id,
      v = atoms[b.a2].id;
    const key = u < v ? `${u}-${v}` : `${v}-${u}`;
    const beff: Bond = aromaticEdges.has(key) ? { ...b, order: 1 } : b;
    // which side the second line of a double bond takes, worked out for every
    // one of them first so that each knows what its neighbours are doing
    const autoSgn = doubleSides.get(b);
    // (at an atom on its way between labelled and not - a label being
    // written over a carbon, or let go - the bond drawn both ways, the
    // share of the way it has come between them: a double bond's second
    // line goes over to where a label leaves it, not there at once)
    const shares = [writingShare(atoms[b.a1], opts), writingShare(atoms[b.a2], opts)].filter((w): w is number => w != null);
    const share = shares.find((w) => w > 0 && w < 1);
    const build = (writtenAs: boolean) => buildBondPrimitives(atoms, beff, opts, zoom, deg, undefined, autoSgn, adjBonds, labelShapes, doubleSides, writtenAs);
    const r = share != null ? blendPrimitives(build(false), build(true), share) : build(!shares.includes(0));
    reach.push(bondReach(beff, opts, zoom, deg, doubleSides));
    // (two labels wanting more of it than their room: said, for Clean-up)
    if (b.a1 !== b.a2 && showsLabel(atoms[b.a1], opts) && showsLabel(atoms[b.a2], opts)) {
      const t = labelTrims(atoms, beff, opts, zoom, deg, labelShapes, doubleSides);
      if (t.room > 0 && t.a + t.b > t.room) {
        const L = ownMath.hypot(atoms[b.a2].x - atoms[b.a1].x, atoms[b.a2].y - atoms[b.a1].y);
        crowded.push({ atoms: [atoms[b.a1].id, atoms[b.a2].id], need: ((t.a + t.b) / t.room) * L });
      }
    }
    // (an η3-allyl's bond: its curve, as the bond's own ink, and its line from the metal pointing at the curve's
    // middle, stopping short of it as a bond stops short of a label - the maintainer, 2026-10-18)
    const arc = r.lines.length ? allylCurvePrimitives(atoms, bonds, beff, r.lines[0].widthPx, opts, zoom) : null;
    if (arc) {
      const metal = atoms[b.a1].el === "*" ? atoms[b.a2] : atoms[b.a1];
      const main = r.lines[0];
      const near = ownMath.hypot(main.x1 - metal.x, main.y1 - metal.y) <= ownMath.hypot(main.x2 - metal.x, main.y2 - metal.y) ? { x: main.x1, y: main.y1 } : { x: main.x2, y: main.y2 };
      const trim = ownMath.hypot(near.x - metal.x, near.y - metal.y);
      const L = ownMath.hypot(arc.middle.x - metal.x, arc.middle.y - metal.y);
      const units = opts.units ?? "px";
      const margin = opts.labelMarginPx != null ? toWorld(opts.labelMarginPx, zoom, units) : toWorld(opts.fontPx, zoom, units) * 0.16;
      if (L > trim + margin) {
        const dir = { x: (arc.middle.x - metal.x) / L, y: (arc.middle.y - metal.y) / L };
        const start = { x: metal.x + dir.x * trim, y: metal.y + dir.y * trim };
        const end = { x: metal.x + dir.x * (L - margin), y: metal.y + dir.y * (L - margin) };
        r.lines = [{ ...main, x1: start.x, y1: start.y, x2: end.x, y2: end.y }, ...arc.lines];
        r.ends = [start, end, ...arc.ends];
      } else {
        r.lines = [...arc.lines];
        r.ends = [...arc.ends];
      }
      r.bends = [...(r.bends ?? []), ...arc.bends];
    }
    drawn.set(b, r);
    if (turned && !turned.motion) turned.kept.push({ built: r, reach: reach[k], side: doubleSides.get(b) });
  }
  // (every bond is built before any is broken: a bond behind is cut by the width of what is drawn in front of it)
  // (a drawing whose lines thin out with the zoom, the page's, keeps no least clear space either: its gap scales with it - leastLinePx)
  const breakWith = { zoom, round: roundJoins, raster: !opts.thinDrawn && (opts.minLinePx ?? 1) > 0 };
  // (of a bond broken behind another, the pieces kept: what its ends, meets and bends - and a join at its atom - are kept by)
  const brokenInk = new Map<Bond, { lines: LineSeg[]; polys: Poly[] }>();
  // (whose bond each meet, end and bend is: finished off below, once every bond is drawn)
  const [meetOf, endOf, bendOf]: number[][] = [[], [], []];
  const bondSaid = (k: number) => {
    if (!whose || k < 0) return;
    said(k);
    while (meetOf.length < meets.length) meetOf.push(k);
    while (endOf.length < freeEnds.length) endOf.push(k);
    while (bendOf.length < bends.length) bendOf.push(k);
  };
  for (const [k, b] of bonds.entries()) {
    bondSaid(k - 1);
    const r = drawn.get(b)!;
    const behind = brokenBehind(atoms, bonds, b, r, drawn, rWorld, breakWith, depthOf);
    if (!b.color && behind.lines === r.lines && behind.polys === r.polys) {
      // (whole, and in the drawing's own colour, as most are: as it was built)
      pushAll(lines, r.lines);
      pushAll(polys, r.polys);
      if (r.meets) pushAll(meets, r.meets);
      if (r.ends) pushAll(freeEnds, r.ends);
      pushAll(freeEnds, behind.ends);
      if (r.bends) pushAll(bends, r.bends);
      continue;
    }
    const tint = <T extends object>(x: T): T & { color?: string } => (b.color ? { ...x, color: b.color } : x);
    lines.push(...behind.lines.map(tint));
    polys.push(...behind.polys.map(tint));
    // (of a piece of the bond not drawn, nothing is drawn: a round end, a meet or a bend is the piece's it lies on, kept with it)
    const broken = behind.lines !== r.lines || behind.polys !== r.polys;
    if (broken) brokenInk.set(b, behind);
    const kept = <T,>(at: (x: T) => Vec2) => (x: T) => !broken || inkHolds(behind, at(x), zoom);
    meets.push(...(r.meets ?? []).filter(kept((m: Meet) => m.at)).map(tint));
    freeEnds.push(...[...(r.ends ?? []).filter(kept((e: Vec2) => e)), ...behind.ends].map(tint));
    bends.push(...(r.bends ?? []).filter(kept((e: Bend) => e.at)).map(tint));
  }
  bondSaid(bonds.length - 1);
  // a join at an atom, round: kept where a bond there is drawn to it - not where every bond reaching it is broken and its piece there not drawn
  for (const i of roundJoins ? joins.caps : []) {
    const at = { x: atoms[i].x, y: atoms[i].y };
    const here = adjBonds.get(i) ?? [];
    if (here.some((b) => brokenInk.has(b)) && !here.some((b) => inkHolds(brokenInk.get(b) ?? drawn.get(b)!, at, zoom))) continue;
    const color = joinColor(i);
    fills.push({ c: at, r: rWorld, ...(color ? { color } : {}) });
    said(-1 - i);
  }
  // a ring in perspective: where its bold edges and wedges meet, the outer
  // corner filled to a point
  pushAll(polys, perspectiveCorners(atoms, bonds, opts, zoom, deg, rWorld));
  said(NOBODY);
  // Every end and corner the joins at atoms have not already seen to:
  // rounded all, or squared all. Two lines of neighbouring double bonds run
  // on to the same point, but a point is all they share, so the corner they
  // turn needs finishing as much as a wave's does. A free end needs nothing
  // when ends are square: a line already stops flat.
  const colored = (color?: string) => (color ? { color } : {});
  if (roundJoins) {
    for (const m of meets) fills.push({ c: m.at, r: rWorld, ...colored(m.color) });
    for (const e of freeEnds) fills.push({ c: { x: e.x, y: e.y }, r: rWorld * ((e as FreeEnd).share ?? 1), ...colored(e.color) });
    for (const b of bends) fills.push({ c: b.at, r: rWorld, ...colored(b.color) });
    if (whose) for (const of of [meetOf, endOf, bendOf]) pushAll(whose.fills, of);
  } else {
    const byPoint = new Map<string, { at: Vec2; dirs: Vec2[]; color?: string }>();
    for (const m of meets) {
      const key = `${m.at.x.toFixed(6)},${m.at.y.toFixed(6)}`;
      const g = byPoint.get(key) ?? { at: m.at, dirs: [], ...colored(m.color) };
      g.dirs.push(m.dir);
      byPoint.set(key, g);
    }
    for (const g of [...byPoint.values(), ...bends]) {
      polys.push(...mitreJoinPolys(g.at, g.dirs, rWorld).map((p) => ({ ...p, ...colored(g.color) })));
    }
  }
  return { lines, polys, circles, fills, reach, crowded };
}

/** A turn by an angle (its cosine and sine) about the origin, then a shift. */
export type Motion = { cos: number; sin: number; dx: number; dy: number };

/** A place taken where `m` takes it. */
export const movedBy = (m: Motion, p: Vec2): Vec2 => ({ x: p.x * m.cos - p.y * m.sin + m.dx, y: p.x * m.sin + p.y * m.cos + m.dy });

/** The bonds of a drawing turned whole: as each was drawn where the turn was first laid out (`kept`, by its place among the bonds), and how the drawing stands to that now - unset while they are being noted. */
type TurnedBonds = {
  kept: { built: BondPrimitives; reach: BondReach; side: number | undefined }[];
  motion?: Motion;
  /** How many bonds were drawn anew the last time. */
  anew: number;
};

/**
 * What a turn of a whole drawing leaves as it is, for `layoutMolecule` to lay the drawing out at one place of the turn after another: noted the
 * first time (`kept` empty then), taken from there after. A turn changes no length, no angle, no count of H, no configuration; it does change
 * how the labels stand to the bonds, since they stay upright.
 */
export type Turning = {
  kept?: {
    /** The atoms where it was noted, and the bonds, as they are drawn (charges, unspecified double bonds, an allene's middle). */
    atoms: Atom[];
    bonds: Bond[];
    sums: ReturnType<typeof bondValenceSums>;
    groups: ReturnType<typeof centresLabelled>;
    drawn: TurnedBonds["kept"];
    hulls: Map<string, Vec2[][]>;
  };
  /** How the drawing stands to how it stood where that was noted. */
  motion?: Motion;
  /** How many of its bonds were drawn anew the last time it was laid out. */
  anew?: number;
};

/**
 * Which bonds of a drawing turned whole are as they were drawn before, only turned: those with no label at either end - a bond stops at a label
 * by the label's letters, which stay upright - and at no atom of a double bond whose second line goes over to its other side (doubleSides: of
 * two sides alike, the lower on the page).
 */
function carriedBonds(atoms: Atom[], bonds: Bond[], doubleSides: Map<Bond, number | undefined>, labelShapes: Map<number, unknown>, kept: TurnedBonds["kept"]): ((b: Bond, k: number) => boolean) | null {
  if (kept.length !== bonds.length) return null;
  const over = new Set<number>();
  bonds.forEach((b, k) => {
    if (doubleSides.get(b) !== kept[k].side) over.add(b.a1).add(b.a2);
  });
  const free = (i: number) => !labelShapes.has(i) && !over.has(i) && !atoms[i].writing;
  return (b) => free(b.a1) && free(b.a2);
}

/** A bond's primitives turned with it. */
function carriedBuilt(r: BondPrimitives, m: Motion): BondPrimitives {
  const at = (p: Vec2) => movedBy(m, p);
  const way = (d: Vec2) => ({ x: d.x * m.cos - d.y * m.sin, y: d.x * m.sin + d.y * m.cos });
  return {
    lines: r.lines.map((l) => {
      const a = at({ x: l.x1, y: l.y1 });
      const b = at({ x: l.x2, y: l.y2 });
      return { ...l, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    }),
    polys: r.polys.map((p) => ({ ...p, points: p.points.map(at) })),
    ...(r.meets ? { meets: r.meets.map((x) => ({ ...x, at: at(x.at), dir: way(x.dir) })) } : {}),
    ...(r.ends ? { ends: r.ends.map((e) => ({ ...e, ...at(e) })) } : {}),
    ...(r.bends ? { bends: r.bends.map((x) => ({ ...x, at: at(x.at), dirs: x.dirs.map(way) })) } : {}),
  };
}

/** The colour every one of `bonds` is drawn in, where they all have the same; none, else. */
function sameColor(bonds: readonly Bond[]): string | undefined {
  const c = bonds[0]?.color;
  return c && bonds.every((b) => b.color === c) ? c : undefined;
}

/** A ring's bond in perspective: bold, or a wedge toward the viewer (display, not stereo). */
function inPerspective(b: Bond): boolean {
  return b.display === "bold" || (b.display === "wedge" && b.stereo !== "up" && b.stereo !== "down");
}

/**
 * Where a ring in perspective's bold edge meets a wedge broad at the same
 * atom - or another bold edge - each cut square: the notch between their
 * outer edges filled to the point where those edges meet (a mitre, as a
 * pen drawing them as one stroke would), or across, where they meet too far
 * out. None at an atom with a label, which both stop short of.
 */
function perspectiveCorners(atoms: Atom[], bonds: Bond[], opts: LayoutOptions, zoom: number, deg: Map<number, number>, lineHalf: number): Poly[] {
  const half = boldHalfOf(opts, zoom);
  const out: Poly[] = [];
  const broadAt = new Map<number, Bond[]>();
  for (const b of bonds) {
    if (!inPerspective(b)) continue;
    const ends = b.display === "bold" ? [b.a1, b.a2] : [wedgeBaseAtom(b, deg)];
    for (const e of ends) {
      const here = broadAt.get(e);
      if (here) here.push(b);
      else broadAt.set(e, [b]);
    }
  }
  for (const [at, here] of broadAt) {
    // (at a label there is no corner: each of the two stops short of it, and what filled one would lie between its letters' strokes)
    if (here.length < 2 || labelStands(atoms[at], opts)) continue;
    const v = { x: atoms[at].x, y: atoms[at].y };
    // each shape's way out of the atom, and the line of its edge on a side
    const shapes = here.map((b) => {
      const far = b.a1 === at ? b.a2 : b.a1;
      const u = vnorm(vsub({ x: atoms[far].x, y: atoms[far].y }, v));
      const edge = (n: Vec2) => {
        const corner = vadd(v, vscale(n, half));
        if (b.display === "bold") return { corner, along: vscale(u, -1) };
        const tip = vadd({ x: atoms[far].x, y: atoms[far].y }, vscale(n, lineHalf));
        return { corner, along: vnorm(vsub(corner, tip)) };
      };
      return { u, edge };
    });
    for (let i = 0; i < shapes.length; i++) {
      for (let k = i + 1; k < shapes.length; k++) {
        const [p, q] = [shapes[i], shapes[k]];
        // the outer side of each: away from the other
        const np = vperp(p.u);
        const nq = vperp(q.u);
        const sp = vdot(np, q.u) < 0 ? np : vscale(np, -1);
        const sq = vdot(nq, p.u) < 0 ? nq : vscale(nq, -1);
        const a = p.edge(sp);
        const c = q.edge(sq);
        const den = vcross(a.along, c.along);
        let mitre: Vec2 | null = null;
        if (Math.abs(den) > 1e-9) {
          const t = vcross(vsub(c.corner, a.corner), c.along) / den;
          const m = vadd(a.corner, vscale(a.along, t));
          // (no further out than twice its half width: a corner sharper than
          // 60 degrees, the tub of a cod's, is cut across instead)
          if (t >= 0 && vlen(vsub(m, v)) <= half * 2) mitre = m;
        }
        out.push({ points: mitre ? [v, a.corner, mitre, c.corner] : [v, a.corner, c.corner] });
      }
    }
  }
  return out;
}

/**
 * Each atom's depth, by index, where the structure is drawn in perspective: its own `z`, or - a group drawn out of a ring in perspective - the
 * depth the way its ring atom is read to send it gives it (lib/layout/drawn `groupDepths`). Nothing kept: asked again as the drawing is drawn.
 */
function depthsOf(atoms: Atom[], bonds: Bond[]): (i: number) => number | undefined {
  const own = (i: number) => atoms[i]?.z;
  const drawn = bonds.filter((b) => atoms[b.a1] && atoms[b.a2] && b.a1 !== b.a2 && !b.endpoints?.length);
  // (no bond from an atom with depth to one without: no group's depth to work out)
  if (!drawn.some((b) => (atoms[b.a1].z == null) !== (atoms[b.a2].z == null))) return own;
  const { atoms: drawnAtoms, bonds: drawnBonds } = drawnOf(atoms, drawn);
  const worked = groupDepths(drawnAtoms, drawnBonds);
  return (i) => atoms[i]?.z ?? worked.get(i);
}

/** The drawing's atoms and `drawn` bonds as the one reader takes them (lib/layout/drawn): each atom's H as its bonds leave them, each wedge by its narrow end, a hydrogen bond said to be one - no bond of the structure, counted at neither end. */
function drawnOf(atoms: Atom[], drawn: Bond[]): { atoms: DrawnAtom[]; bonds: DrawnBond[] } {
  const orderSum = new Map<number, number>();
  for (const b of drawn) for (const i of [b.a1, b.a2]) orderSum.set(i, (orderSum.get(i) ?? 0) + (b.dative || b.hydrogen ? 0 : bondingPairs(b)));
  // (each atom's bonds to metals, of that sum: as the page counts its H)
  const toMetals = new Map<number, number>();
  for (const b of drawn)
    for (const [i, j] of [
      [b.a1, b.a2],
      [b.a2, b.a1],
    ])
      if (metal.has(atoms[j]?.el ?? "")) toMetals.set(i, (toMetals.get(i) ?? 0) + (b.dative || b.hydrogen ? 0 : bondingPairs(b)));
  const deg = degreeMap(drawn);
  return {
    atoms: atoms.map((a, i) => ({
      x: a.x,
      y: a.y,
      el: a.el,
      hs: a.valence != null ? Math.max(0, a.valence - (orderSum.get(i) ?? 0)) : implicitHydrogens(a.el, orderSum.get(i) ?? 0, a.charge ?? 0, a.radical, toMetals.get(i) ?? 0),
      ...(a.charge ? { charge: a.charge } : {}),
      ...(a.z != null ? { z: a.z } : {}),
    })),
    bonds: drawn.map((b) => ({
      a: b.a1,
      b: b.a2,
      order: b.order,
      ...(b.stereo === "up" || b.stereo === "down" ? { wedge: { narrow: wedgeNarrowAtom(b, deg), stereo: b.stereo } } : {}),
      ...(b.stereo === "wavy" ? { either: true } : {}),
      ...(b.hydrogen ? { hydrogen: true } : {}),
    })),
  };
}

/**
 * The clear space kept each side of a bond in front where a bond behind passes under it, in line widths: from the front bond's edge, square to
 * it, to the cut end of the bond behind, which runs PARALLEL to the front bond - the gap is a band of one width along the bond in front. Brecher
 * 2006, ST-3.1: "the front-to-back ordering of crossing bonds must be indicated. That ordering is depicted with a small discontinuity in the
 * backmost bond"; for print the discontinuity is "at least twice as wide as the width of a single bond". Two line widths of clear space each side
 * is 4 widths with a plain front bond's own, never under that. By eye, a matter of look: a plain bond crossing a plain one at a right angle is
 * cut where it always was (5 half widths each side of the crossing).
 */
export const CROSSING_CLEAR = 2;
/** The least width of the break itself, square to the bond in front, in line widths (Brecher 2006, ST-3.1: at least twice a single bond's): the band holds it by itself. */
export const CROSSING_LEAST_BREAK = 2;
/**
 * Bonds crossing at less than this angle (degrees) are all but along each other: nothing is cut, as nothing is for bonds exactly parallel.
 * By eye, a matter of look: the clear space is constant, so a shallower crossing cuts the bond behind over a longer way.
 */
export const CROSSING_LEAST_ANGLE_DEG = 10;
/**
 * The clear space is never under this many pixels in a drawing laid out for pixels with a least line width (a floor, as that least width
 * is); a vector writer has none, and nor has the page's drawing (`thinDrawn`), whose gap scales with the page as its lines do.
 */
export const CROSSING_CLEAR_FLOOR_PX = 3;
/**
 * The least gap, in line widths, a break narrowed so that the bond behind still reads (`brokenBehind`) leaves each side of the bond in
 * front: a gap as wide as a line is seen as one. Narrower, the break would be a nick, and none is made: the bond behind is drawn whole.
 */
export const CROSSING_LEAST_GAP = 1;
/**
 * How many line widths long a bond crossed twice must be for both its breaks, as narrow as they come, to leave it what `brokenBehind` asks of
 * any bond: at each end the clear space from the atom and as much again that is seen, and between the breaks as long as a break is then. 17
 * widths. A style whose bond of the usual length is shorter than that, in widths of its own line, has heavy lines: its bonds can never
 * keep so much, and shorter pieces do there (`CROSSING_SHORTEST_PIECE`).
 */
export const CROSSING_ROOM = 4 * CROSSING_CLEAR + 3 * (1 + 2 * CROSSING_LEAST_GAP);
/** In heavy lines (`CROSSING_ROOM`), the least length of a piece between two breaks, along the bond's middle, in line widths: still plainly longer than wide, no dot. By eye, a matter of look. */
export const CROSSING_SHORTEST_PIECE = 1.5;

type Built = ReturnType<typeof buildBondPrimitives>;

/**
 * Across a bond in front: the span, either side of the line through its atoms, that what is drawn there fills at `along` from its first atom -
 * a plain line its width, a bold bond or a wedge the width it has there, a double or triple bond from the outer edge of one outer line to the
 * outer edge of the other, a hashed bond the length of the stroke nearest. Signed as `vcross(dir, point - origin)`.
 */
function acrossSpan(front: Built, origin: Vec2, dir: Vec2, along: number, halfWidthOf: (l: LineSeg) => number): { lo: number; hi: number } | null {
  const spans: [number, number][] = [];
  let stroke: { gap: number; span: [number, number] } | null = null;
  for (const l of front.lines) {
    const p = { x: l.x1, y: l.y1 };
    const q = { x: l.x2, y: l.y2 };
    const len = vlen(vsub(q, p));
    if (len < 1e-12) continue;
    const half = halfWidthOf(l);
    const a1 = vdot(vsub(p, origin), dir);
    const a2 = vdot(vsub(q, origin), dir);
    const across = (pt: Vec2) => vcross(dir, vsub(pt, origin));
    if (Math.abs(a2 - a1) >= 0.7 * len) {
      // a line along the bond
      if (along < Math.min(a1, a2) - half || along > Math.max(a1, a2) + half) continue;
      const t = Math.min(1, Math.max(0, (along - a1) / (a2 - a1)));
      const c = across({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      spans.push([c - half, c + half]);
    } else {
      // a stroke across it (a hashed bond's): the nearest one's whole length
      const gap = along < Math.min(a1, a2) ? Math.min(a1, a2) - along : along > Math.max(a1, a2) ? along - Math.max(a1, a2) : 0;
      const [c1, c2] = [across(p), across(q)];
      const span: [number, number] = [Math.min(c1, c2) - half, Math.max(c1, c2) + half];
      if (!stroke || gap < stroke.gap) stroke = { gap, span };
    }
  }
  for (const poly of front.polys) {
    const hits: number[] = [];
    const pts = poly.points;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      const ap = vdot(vsub(p, origin), dir) - along;
      const aq = vdot(vsub(q, origin), dir) - along;
      if (ap * aq > 0 || ap === aq) continue;
      const t = ap / (ap - aq);
      hits.push(vcross(dir, vsub({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, origin)));
    }
    if (hits.length) spans.push([Math.min(...hits), Math.max(...hits)]);
    else {
      // (the crossing falls between a hashed bond's strokes: the nearest stroke's whole width)
      const alongs = pts.map((q) => vdot(vsub(q, origin), dir));
      const gap = along < Math.min(...alongs) ? Math.min(...alongs) - along : along - Math.max(...alongs);
      const acrosses = pts.map((q) => vcross(dir, vsub(q, origin)));
      if (!stroke || gap < stroke.gap) stroke = { gap, span: [Math.min(...acrosses), Math.max(...acrosses)] };
    }
  }
  if (stroke) spans.push(stroke.span);
  if (!spans.length) return null;
  return { lo: Math.min(...spans.map((x) => x[0])), hi: Math.max(...spans.map((x) => x[1])) };
}

/** A polygon clipped to the side of the line `vdot(p - at, dir) = 0` that `keep` (1 or -1) names. */
function clipPoly(points: Vec2[], at: Vec2, dir: Vec2, keep: 1 | -1): Vec2[] {
  const side = (p: Vec2) => keep * vdot(vsub(p, at), dir);
  const out: Vec2[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    const [sp, sq] = [side(p), side(q)];
    if (sp >= 0) out.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) {
      const t = sp / (sp - sq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return out;
}

/** A band across the page along a bond in front: where `vdot(p - origin, normal)` lies between `lo` and `hi`. */
type Band = { origin: Vec2; normal: Vec2; lo: number; hi: number };

/** A line of a bond as the shape it fills: its width across it, flat at both ends. */
function lineShape(l: LineSeg, half: number): Vec2[] {
  const d = vnorm({ x: l.x2 - l.x1, y: l.y2 - l.y1 });
  const n = { x: -d.y * half, y: d.x * half };
  return [
    { x: l.x1 + n.x, y: l.y1 + n.y },
    { x: l.x2 + n.x, y: l.y2 + n.y },
    { x: l.x2 - n.x, y: l.y2 - n.y },
    { x: l.x1 - n.x, y: l.y1 - n.y },
  ];
}

/**
 * Whether the ink of a bond - its lines, each as wide as it is drawn, and its shapes - holds `at`, within or on its edge: where a round
 * end, a meet or a bend of the bond lies on a piece of it that is drawn.
 */
function inkHolds(ink: { lines: readonly LineSeg[]; polys: readonly Poly[] }, at: Vec2, zoom: number): boolean {
  const near = 1e-7;
  for (const l of ink.lines) {
    const d = { x: l.x2 - l.x1, y: l.y2 - l.y1 };
    const len2 = vdot(d, d);
    const t = len2 > 0 ? Math.min(1, Math.max(0, vdot(vsub(at, { x: l.x1, y: l.y1 }), d) / len2)) : 0;
    if (vlen(vsub(at, { x: l.x1 + d.x * t, y: l.y1 + d.y * t })) <= pxToWorld(l.widthPx, zoom) / 2 + near) return true;
  }
  for (const poly of ink.polys) {
    const pts = poly.points;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [p, q] = [pts[i], pts[j]];
      if (p.y > at.y !== q.y > at.y && at.x < ((q.x - p.x) * (at.y - p.y)) / (q.y - p.y) + p.x) inside = !inside;
      // (on an edge: a cut piece's uncut end has the line's end at the middle of its edge)
      const e = vsub(q, p);
      const len2 = vdot(e, e);
      const t = len2 > 0 ? Math.min(1, Math.max(0, vdot(vsub(at, p), e) / len2)) : 0;
      if (vlen(vsub(at, { x: p.x + e.x * t, y: p.y + e.y * t })) <= near) return true;
    }
    if (inside) return true;
  }
  return false;
}

/**
 * Whether `bond` passes behind `o` where they cross, at `t` along the one and `u` along the other - in one place, three sources in turn:
 * where all four atoms have a depth (`depths`: `bond`'s two ends, then `o`'s - each atom's own `z`, or a group's out of a ring in
 * perspective, `depthsOf`), the depth says it (a ring drawn in perspective, a cage as Clean-up draws it); else the mark, the chemist's or
 * Clean-up's, where `bond` names `o` among those it is behind (`Bond.behind`); else neither is behind - a crossing drawn by hand is drawn whole until
 * it is said.
 */
export function passesBehind(bond: Bond, o: Bond, depths: readonly (number | undefined)[], t: number, u: number): boolean {
  const [az, cz, ez, fz] = depths;
  if (az != null && cz != null && ez != null && fz != null) {
    const mine = az + (cz - az) * t;
    const theirs = ez + (fz - ez) * u;
    return mine < theirs - 1e-6;
  }
  return o.id != null && !!bond.behind?.includes(o.id);
}

/**
 * A bond's lines and shapes, broken where the bond passes behind another - both drawn in perspective, their atoms' `z` saying which is
 * nearer where they cross. The gap is a band along the bond in front, of one width at every angle: the front bond's own width there and
 * `CROSSING_CLEAR` line widths each side of it (never under `CROSSING_CLEAR_FLOOR_PX` pixels where pixels are drawn with a least width). What the front bond
 * fills is what is drawn: a plain line, a bold bond, a wedge at the crossing, a double or triple bond from its outer edge to its outer edge - one
 * break across all of it, no stub of the back bond left between its lines - a hashed bond the stroke nearest. Every line of the back bond (a
 * double bond's two, a hashed bond's strokes) and every shape of it (a bold bond, a wedge) is cut along the band's edges: each cut end runs
 * PARALLEL to the bond in front, flat, with no cap; ends away from a cut keep the style's. A line that is cut is drawn as the shape it fills.
 * The break is a true gap - the pieces with nothing between - for every writer. A piece left shorter than the clear space is not drawn, nor
 * one between two breaks shorter than a break (twice the clear space and a line width): what is left of a short bond behind two others is
 * never a dot or a dash between its gaps, which are then one; a piece at an end of the bond, its own end there, keeps the bond's end. Where one
 * so made leaves less than half of the bond, the breaks are narrowed instead, each still a gap seen, and the piece between them drawn. And
 * what is left always reads as the bond: where the breaks would leave too little of it, they are narrowed while each still leaves a gap
 * seen (`CROSSING_LEAST_GAP`), and past that none is made - the bond drawn whole, a stroke the front lies on left out where two others
 * are left. In heavy lines (`CROSSING_ROOM`), where a bond of the usual length is too short for all that, the narrowest breaks are made all
 * the same where half of the bond is left and no piece is a dot (`CROSSING_SHORTEST_PIECE`); bonds
 * all but along each other (`CROSSING_LEAST_ANGLE_DEG`) are not cut. The band runs the whole line of the bond in front, past its atoms: where
 * a back bond crosses near the front bond's end, it is cut there as it would be at the middle. Returns the lines and shapes, and the ends the
 * breaks make (none: a cut end is finished flat by the cut).
 */
function brokenBehind(
  atoms: Atom[],
  bonds: Bond[],
  bond: Bond,
  built: Built,
  drawn: Map<Bond, Built>,
  halfWidth: number,
  how: { zoom: number; round: boolean; raster: boolean },
  /** Each atom's depth (`depthsOf`): its own `z`, or a group's out of a ring in perspective. */
  depthOf: (i: number) => number | undefined = (i) => atoms[i]?.z,
): { lines: LineSeg[]; polys: Poly[]; ends: Vec2[] } {
  const { lines, polys } = built;
  const a = atoms[bond.a1];
  const c = atoms[bond.a2];
  const [az, cz] = [depthOf(bond.a1), depthOf(bond.a2)];
  // (a bond to a pi system's centre goes into its ring, not over or under
  // its edges: neither is broken for the other)
  if (!a || !c || bond.endpoints?.length) return { lines, polys, ends: [] };
  // (nothing can put it behind: no depth at its ends, and nothing said of it)
  if ((az == null || cz == null) && !bond.behind?.length) return { lines, polys, ends: [] };
  const lineWidth = 2 * halfWidth;
  const halfWidthOf = (l: LineSeg) => pxToWorld(l.widthPx, how.zoom) / 2;
  const clear = Math.max(CROSSING_CLEAR * lineWidth, how.raster ? pxToWorld(CROSSING_CLEAR_FLOOR_PX, how.zoom) : 0);
  const p = { x: a.x, y: a.y };
  const d = { x: c.x - a.x, y: c.y - a.y };
  const length = vlen(d);
  if (length < 1e-9) return { lines, polys, ends: [] };
  const dir = { x: d.x / length, y: d.y / length };
  const sinLeast = ownMath.sin((CROSSING_LEAST_ANGLE_DEG * Math.PI) / 180);
  // where the bond crosses the ones in front of it: a band along each, to leave clear
  const bands: Band[] = [];
  // (for each band, how far the front's own ink reaches either side of its middle: what a narrowed band leaves seen past it)
  const inkHalves: number[] = [];
  for (const o of bonds) {
    if (o === bond || o.endpoints?.length) continue;
    if (o.a1 === bond.a1 || o.a1 === bond.a2 || o.a2 === bond.a1 || o.a2 === bond.a2) continue;
    const e = atoms[o.a1];
    const f = atoms[o.a2];
    if (!e || !f) continue;
    const [ez, fz] = [depthOf(o.a1), depthOf(o.a2)];
    const q = { x: e.x, y: e.y };
    const g = { x: f.x - e.x, y: f.y - e.y };
    const den = vcross(d, g);
    if (Math.abs(den) < 1e-9) continue;
    const t = vcross(vsub(q, p), g) / den;
    const u = vcross(vsub(q, p), d) / den;
    if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue;
    if (!passesBehind(bond, o, [az, cz, ez, fz], t, u)) continue;
    const frontLength = vlen(g);
    const fd = { x: g.x / frontLength, y: g.y / frontLength };
    // (the angle between the two bonds: all but along each other, nothing is cut)
    if (Math.abs(vcross(fd, dir)) < sinLeast) continue;
    const span = acrossSpan(drawn.get(o)!, q, fd, u * frontLength, halfWidthOf) ?? { lo: -halfWidth, hi: halfWidth };
    // (a gap said, not a depth's, on its way open or closed: as wide as it has come, about its middle)
    const deep = a.z != null && c.z != null && e.z != null && f.z != null;
    const share = deep || o.id == null ? 1 : Math.min(1, Math.max(0, bond.behindShare?.[o.id] ?? 1));
    if (share <= 0) continue;
    const [lo, hi] = [span.lo - clear, span.hi + clear];
    const [middle, half] = [(lo + hi) / 2, ((hi - lo) / 2) * share];
    // (across the front bond as `vcross(fd, point - q)` measures it: the normal (-fd.y, fd.x))
    bands.push({ origin: q, normal: { x: -fd.y, y: fd.x }, lo: middle - half, hi: middle + half });
    inkHalves.push((span.hi - span.lo) / 2);
  }
  if (!bands.length) return { lines, polys, ends: [] };
  const alongOf = (pt: Vec2) => vdot(vsub(pt, p), dir);
  const acrossOf = (band: Band, pt: Vec2) => vdot(vsub(pt, band.origin), band.normal);
  // (a piece between two breaks, cut at both its ends, is drawn only as long as a break or longer: shorter, it would be a dot or a dash
  // floating between the gaps, not a stretch of the bond)
  const leastBetween = 2 * clear + lineWidth;
  /**
   * The bond with every band, `share` of its width about its middle, taken out of each of its lines and shapes: the pieces left either side
   * of each band, cut along its edges; crumbs left out - a piece shorter than the clear space, and one between two breaks shorter than a
   * break (`least`), the two breaks then one (`joined`). Each line or shape with the pieces kept of it.
   */
  const broken = (share: number, least = leastBetween) => {
    let joined = false;
    const narrowed = bands.map((band) => {
      const [middle, half] = [(band.lo + band.hi) / 2, ((band.hi - band.lo) / 2) * share];
      return { ...band, lo: middle - half, hi: middle + half };
    });
    const reaching = (pts: readonly Vec2[]) =>
      narrowed.filter((band) => {
        const across = pts.map((pt) => acrossOf(band, pt));
        return Math.max(...across) > band.lo && Math.min(...across) < band.hi;
      });
    const cut = (pts: Vec2[], reached: readonly Band[]): Vec2[][] => {
      const whole = pts.map(alongOf);
      const [from, to] = [Math.min(...whole), Math.max(...whole)];
      let pieces: Vec2[][] = [pts];
      for (const band of reached) {
        const [below, above] = [
          { x: band.origin.x + band.normal.x * band.lo, y: band.origin.y + band.normal.y * band.lo },
          { x: band.origin.x + band.normal.x * band.hi, y: band.origin.y + band.normal.y * band.hi },
        ];
        pieces = pieces.flatMap((piece) => [clipPoly(piece, below, band.normal, -1), clipPoly(piece, above, band.normal, 1)]).filter((piece) => piece.length >= 3);
      }
      return pieces.filter((piece) => {
        const along = piece.map(alongOf);
        const [lo, hi] = [Math.min(...along), Math.max(...along)];
        const atAnEnd = lo <= from + 1e-9 || hi >= to - 1e-9;
        const kept = hi - lo >= (atAnEnd ? clear : least);
        if (!kept && !atAnEnd) joined = true;
        return kept;
      });
    };
    const out = { lines: [] as LineSeg[], polys: [] as Poly[], kept: [] as { span: [number, number]; pieces: Vec2[][] }[] };
    for (const l of lines) {
      const ll = ownMath.hypot(l.x2 - l.x1, l.y2 - l.y1);
      const ends = [alongOf({ x: l.x1, y: l.y1 }), alongOf({ x: l.x2, y: l.y2 })];
      const span: [number, number] = [Math.min(...ends), Math.max(...ends)];
      if (ll < 1e-9) {
        out.lines.push(l);
        continue;
      }
      const shape = lineShape(l, halfWidthOf(l));
      const reached = reaching(shape);
      // (a line no band reaches, whole; one cut, the shape it fills, cut)
      if (!reached.length) {
        out.lines.push(l);
        out.kept.push({ span, pieces: [shape] });
        continue;
      }
      const pieces = cut(shape, reached);
      for (const piece of pieces) out.polys.push({ points: piece, ...(l.color ? { color: l.color } : {}) });
      out.kept.push({ span, pieces });
    }
    for (const poly of polys) {
      const along = poly.points.map(alongOf);
      const span: [number, number] = [Math.min(...along), Math.max(...along)];
      const reached = reaching(poly.points);
      const pieces = reached.length ? cut(poly.points, reached) : [poly.points];
      for (const piece of pieces) out.polys.push(reached.length ? { ...poly, points: piece } : poly);
      out.kept.push({ span, pieces });
    }
    return { ...out, joined };
  };
  // A break is the bond in front's, and never costs the bond behind its being seen: what is left must read as that bond. A bond of strokes
  // (hashed, a hashed wedge, dashed, dotted) keeps two strokes, or as many as it has; any other keeps, of each of its own lines and shapes
  // (those running most of its length: each line of a double bond, a wedge, a bold bar), a piece seen for the clear space at least
  // (`clear`: the speck rule's length) beyond the joints at its atoms - the clear space from each - and a wavy bond as much of its wave.
  // Where the breaks would leave less, they are narrowed, all alike, while each still leaves a gap seen (`CROSSING_LEAST_GAP`), until it
  // reads; past that, none is made.
  const kind = bondKind(bond);
  const strokes = kind === "hashed" || kind === "hashedWedge" || kind === "dashed" || kind === "dotted";
  const seenOf = (piece: Vec2[]) => {
    const along = piece.map(alongOf);
    return Math.max(0, Math.min(Math.max(...along), length - clear) - Math.max(Math.min(...along), clear));
  };
  const reads = (out: ReturnType<typeof broken>) => {
    if (strokes) return out.kept.filter((k) => k.pieces.length).length >= Math.min(2, out.kept.length);
    const own = out.kept.filter((k) => k.span[1] - k.span[0] >= length / 2);
    if (own.length) return own.every((k) => k.pieces.some((piece) => seenOf(piece) >= clear - 1e-9));
    return out.kept.reduce((sum, k) => sum + k.pieces.reduce((t, piece) => t + seenOf(piece), 0), 0) >= clear - 1e-9;
  };
  /** Whether half of the bond or more is left, of each of its own lines and shapes. */
  const halfLeft = (out: ReturnType<typeof broken>) =>
    out.kept.every(({ span, pieces }) => {
      const left = pieces.map((piece) => piece.map(alongOf)).reduce((sum, along) => sum + Math.max(...along) - Math.min(...along), 0);
      return span[1] - span[0] < length / 2 || left >= length / 2;
    });
  // (a break is seen or absent: narrowed only while the gap it leaves each side of the front's ink is a gap to the eye -
  // `CROSSING_LEAST_GAP` line widths - and below that, none)
  const leastGap = CROSSING_LEAST_GAP * lineWidth;
  const seenGap = (share: number) => Math.min(...bands.map((band, k) => ((band.hi - band.lo) / 2) * share - inkHalves[k]));
  const shares = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1].filter((share) => share === 1 || seenGap(share) >= leastGap - 1e-9);
  /**
   * In heavy lines, the bond with its narrowest breaks where they leave it short pieces, yet all of them: at each end the clear space or more,
   * between two breaks `CROSSING_SHORTEST_PIECE` or more, measured along the bond's middle (a slanting cut makes one side of a piece longer),
   * and half of the bond in all. Undefined where the lines are not heavy, the bond is one of strokes or a wave, or a piece would be less.
   */
  const inShortPieces = () => {
    if (strokes || NOMINAL_BOND_LENGTH >= CROSSING_ROOM * lineWidth) return undefined;
    const share = shares[shares.length - 1];
    const cuts = bands
      .map((band) => {
        const [from, by] = [acrossOf(band, p), vdot(dir, band.normal)];
        const [middle, half] = [(band.lo + band.hi) / 2, ((band.hi - band.lo) / 2) * share];
        return { at: (middle - from) / by, reach: half / Math.abs(by) };
      })
      .sort((x, y) => x.at - y.at);
    const last = cuts[cuts.length - 1];
    const shortest = CROSSING_SHORTEST_PIECE * lineWidth;
    if (cuts[0].at - cuts[0].reach < clear || length - last.at - last.reach < clear) return undefined;
    if (cuts.some((cut, k) => k > 0 && cut.at - cut.reach - cuts[k - 1].at - cuts[k - 1].reach < shortest)) return undefined;
    const out = broken(share, shortest);
    return !out.joined && out.kept.some((k) => k.span[1] - k.span[0] >= length / 2) && halfLeft(out) ? out : undefined;
  };
  for (const share of shares) {
    const out = broken(share);
    if (!reads(out)) continue;
    // (two breaks made one that leave less than half of the bond: its two ends alone, far apart, are not seen for one bond - camphor laid
    // flat, a ring bond behind both methyls of its bridge. Narrowed on until the piece between them is as long as a break is then, and
    // so is drawn; where it never is, the two stay one - but for heavy lines' shorter pieces)
    const parted = out.joined && !halfLeft(out) ? (shares.filter((s) => s < share).map((s) => broken(s, leastBetween * s)).find((o) => !o.joined && reads(o)) ?? inShortPieces()) : undefined;
    return { lines: (parted ?? out).lines, polys: (parted ?? out).polys, ends: [] };
  }
  const short = inShortPieces();
  if (short) return { lines: short.lines, polys: short.polys, ends: [] };
  // (drawn whole, which is in front no longer shown; a bond of strokes leaves out a stroke the front's line lies on - no small cross of
  // the two - where two others are left)
  if (strokes) {
    const onFront = (pts: readonly Vec2[]) =>
      bands.some((band, k) => {
        const middle = (band.lo + band.hi) / 2;
        const across = pts.map((pt) => acrossOf(band, pt));
        return Math.max(...across) > middle - inkHalves[k] && Math.min(...across) < middle + inkHalves[k];
      });
    const lineOn = (l: LineSeg) => onFront(lineShape(l, halfWidthOf(l)));
    const left = lines.filter((l) => !lineOn(l)).length + polys.filter((poly) => !onFront(poly.points)).length;
    if (left >= 2 && left < lines.length + polys.length) return { lines: lines.filter((l) => !lineOn(l)), polys: polys.filter((poly) => !onFront(poly.points)), ends: [] };
  }
  return { lines, polys, ends: [] };
}

/**
 * A hydrogen bond's dots between `p` and `q`: `r` across, `gap` clear of
 * each other, spread evenly, never fewer than three.
 */
export function buildDots(p: Vec2, q: Vec2, r: number, gap: number): Poly[] {
  const d = vsub(q, p);
  const len = vlen(d);
  if (len < 1e-9 || r <= 0) return [];
  const n = Math.max(3, Math.round(len / (2 * r + gap)));
  const out: Poly[] = [];
  for (let k = 0; k < n; k++) {
    const c = vadd(p, vscale(d, (k + 0.5) / n));
    const points: Vec2[] = [];
    for (let j = 0; j < 12; j++) {
      const t = (j / 12) * Math.PI * 2;
      points.push({ x: c.x + r * ownMath.cos(t), y: c.y + r * ownMath.sin(t) });
    }
    out.push({ points });
  }
  return out;
}

/**
 * The bonds as they are drawn where a double bond's configuration is not
 * known: the double bond as it is, and a wavy bond beside it on a single
 * substituent - as IUPAC's ST-4.4 prefers, rather than a crossed double bond,
 * which it does not accept. Never on a bond to another stereocentre - one
 * the page reads as a centre (`wedgedCentres`), not every atom a wedge starts
 * at: an isopropyl's CH, wedged, its two methyls alike, is none; on both
 * substituents of an end that has two, where no end has one; and none where
 * the drawing shows no configuration anyway - a substituent straight on, or
 * an end with none. The same bonds, in the same order: only how they look.
 * `centres`: the page's read of them, where the layout has it already.
 */
export function unspecifiedDoubles(atoms: Atom[], bonds: Bond[], centres: () => ReadonlySet<number> = () => wedgedCentres(atoms, bonds)): Bond[] {
  if (!bonds.some((b) => b.order === 2 && b.stereo === "either")) return bonds;
  // (the atoms a wedge starts at: only one of them can be a centre, and the page is asked only where a double bond's group leads to one)
  const deg = degreeMap(bonds);
  const wedged = new Set(bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => wedgeNarrowAtom(b, deg)));
  const out = bonds.map((b) => (b.order === 2 && b.stereo === "either" ? { ...b, stereo: "none" as const } : b));
  // each atom's bonds of the structure, by index, in their order
  const at = new Map<number, number[]>();
  bonds.forEach((b, k) => {
    if (!ofTheStructure(b)) return;
    for (const e of b.a1 === b.a2 ? [b.a1] : [b.a1, b.a2]) {
      const here = at.get(e);
      if (here) here.push(k);
      else at.set(e, [k]);
    }
  });
  const plain = (b: Bond) =>
    b.order === 1 &&
    (b.stereo ?? "none") === "none" &&
    !b.dative &&
    !b.hydrogen &&
    !b.coordination &&
    !b.query &&
    (b.display ?? "plain") === "plain";
  const otherEnd = (k: number, x: number) => (bonds[k].a1 === x ? bonds[k].a2 : bonds[k].a1);
  // (its runs of cumulated double bonds, as the reader takes them: perception/stereo/runs - a carbon, or an N+, between two double bonds
  //  and bonded to nothing else, a run goes on through; a sulfur's C=S=C is bent, no run)
  const runs = runsOf({ atoms, bonds: bonds.filter(ofTheStructure).map((b) => ({ a: b.a1, b: b.a2, order: b.order })) });
  /** The run of cumulated double bonds from `from` on through `to`, to its end: that end, the atom before it, and the double bonds walked past `from`-`to`. */
  const runEnd = (from: number, to: number): [number, number, number] => {
    const run = runs.from(from, to);
    return [run[run.length - 1], run[run.length - 2], run.length - 2];
  };
  bonds.forEach((d, i) => {
    if (d.order !== 2 || d.stereo !== "either") return;
    // (an odd cumulene's either is across its run - a butatriene's: the bond's ends are the run's far ends; an allene's run, even, has an
    //  axis instead, and its bond is taken as one of no run)
    const pairs = [
      [d.a1, d.a2],
      [d.a2, d.a1],
    ];
    const walked = pairs.map(([end, other]) => runEnd(other, end));
    const odd = (1 + walked[0][2] + walked[1][2]) % 2 === 1;
    const ends = (odd ? walked : pairs).map(([end, other]) => {
      const subs = (at.get(end) ?? []).filter((k) => k !== i && !(otherEnd(k, end) === other && bonds[k].order === 2));
      const far = (k: number) => (bonds[k].a1 === end ? bonds[k].a2 : bonds[k].a1);
      // straight on from the double bond: within ten degrees of it
      const straight =
        subs.length === 1 &&
        (() => {
          const u = vsub({ x: atoms[end].x, y: atoms[end].y }, { x: atoms[other].x, y: atoms[other].y });
          const w = vsub({ x: atoms[far(subs[0])].x, y: atoms[far(subs[0])].y }, { x: atoms[end].x, y: atoms[end].y });
          const lu = vlen(u);
          const lw = vlen(w);
          return lu > 1e-9 && lw > 1e-9 && vdot(u, w) / (lu * lw) > ownMath.cos((10 * Math.PI) / 180);
        })();
      const free = (k: number) => plain(bonds[k]) && !(wedged.has(far(k)) && centres().has(far(k)));
      return { subs, straight, free };
    });
    if (ends.some((e) => e.subs.length === 0 || e.straight)) return;
    // (on the group of an end that has one; else on both groups of an end, where neither leads to a stereocentre; else on the group of an
    //  end of two that does not, the bond to the centre kept plain - Brecher 2006, ST-4.4)
    const single = ends.find((e) => e.subs.length === 1 && e.free(e.subs[0]));
    const both = ends.find((e) => e.subs.length === 2 && e.subs.every(e.free));
    const one = ends.find((e) => e.subs.length === 2 && e.subs.some(e.free));
    for (const k of single ? single.subs : both ? both.subs : (one?.subs.filter(one.free) ?? [])) out[k] = { ...out[k], stereo: "wavy" };
  });
  return out;
}

/** How a query bond is labelled: the two kinds it stands for, or any. */
const QUERY_LABEL = {
  "single-or-double": "S/D",
  "single-or-aromatic": "S/A",
  "double-or-aromatic": "D/A",
  any: "Any",
} as const;

/** An annotation's size against an atom label's: set smaller, so it reads as one (IUPAC GR-11.1). */
const ANNOTATION_SIZE = 0.8;

/** How a reacting centre that is not drawn with strokes is tagged ("CTfile Formats": 1, a centre; 2, no change). */
const CENTRE_TAG: Record<number, string> = { 1: "rc", 2: "nc" };

/** An enhanced stereo group as a label: abs, and1, or2. */
const groupText = (g: StereoGroup) => (g.kind === "abs" ? "abs" : `${g.kind}${g.n ?? 1}`);

/**
 * Which enhanced stereo groups are labelled at their centres: in a
 * structure (a connected part of the drawing) whose centres are not all of
 * one group - a centre drawn with a wedge and in no group among them, as
 * drawn (an ether's (S) side chain beside a racemic ring: its two forms
 * diastereomers, no enantiomers), unless the group's forms are each other's
 * mirror image all the same (`groupTurnedIsMirror`). One that is says so once, beneath it
 * (`structureNotes`), as IUPAC's ST-6.3 would have it - and an absolute
 * one needs nothing said.
 */
function centresLabelled(atoms: Atom[], bonds: Bond[], centres: () => ReadonlySet<number>, mirrors: (group: readonly number[], part: readonly number[]) => boolean): { atoms: Set<number>; bonds: Set<number>; notes: { atoms: number[]; text: string }[] } {
  const parts = components(atoms.length, bonds);
  const out = { atoms: new Set<number>(), bonds: new Set<number>(), notes: [] as { atoms: number[]; text: string }[] };
  // (each part's bonds in a group, by the part their first atom is in)
  const partOf = new Map<number, number>();
  parts.forEach((part, p) => part.forEach((i) => partOf.set(i, p)));
  const grouped: number[][] = parts.map(() => []);
  bonds.forEach((b, k) => {
    const p = b.stereoGroup ? partOf.get(b.a1) : undefined;
    if (p != null) grouped[p].push(k);
  });
  // (a centre drawn with a wedge and in no group: a centre of the structure not of its group - only one the page reads as a centre
  //  (`wedgedCentres`), not a wedge that sets none, an isopropyl's CH, an unread one; read only where a group is drawn at all)
  const deg = degreeMap(bonds);
  const ungrouped = new Set<number>();
  const wedged = bonds.filter((b) => (b.stereo === "up" || b.stereo === "down") && !atoms[wedgeNarrowAtom(b, deg)]?.stereoGroup);
  if (wedged.length && (atoms.some((a) => a.stereoGroup) || bonds.some((b) => b.stereoGroup))) {
    const read = centres();
    for (const w of wedged) if (read.has(wedgeNarrowAtom(w, deg))) ungrouped.add(wedgeNarrowAtom(w, deg));
  }
  for (const [p, part] of parts.entries()) {
    const groups = new Set<string>();
    const ats = part.filter((i) => atoms[i].stereoGroup);
    const bds = grouped[p];
    for (const i of ats) groups.add(groupText(atoms[i].stereoGroup!));
    for (const k of bds) groups.add(groupText(bonds[k].stereoGroup!));
    if (!groups.size) continue;
    const [only] = groups;
    if (groups.size === 1 && only === "abs") continue;
    // (beside a centre in no group, said once beneath only where the group's centres turned give the structure's mirror image - the
    //  centres outside it, turned with them, the same compound - as a 1,4-disubstituted cyclohexane's wedged ring carbons are)
    if (groups.size === 1 && !bds.length && (!part.some((i) => ungrouped.has(i)) || mirrors(ats, part))) {
      out.notes.push({ atoms: part, text: only.startsWith("and") ? "and enantiomer" : "or enantiomer" });
      continue;
    }
    for (const i of ats) out.atoms.add(i);
    for (const k of bds) out.bonds.add(k);
  }
  return out;
}

/** The last drawing `wedgedCentres` read for its wedges: the centres it found among them, and the structure as identity reads it. */
let wedgedRead: { key: string; shape: string; centres: number[]; input: IdentityInput } | null = null;

/**
 * Of the atoms at the narrow ends of the drawing's wedges and hashed wedges, those the page reads as stereocentres (`centresInNoGroup`):
 * the one answer the labels of enhanced stereo groups (`centresLabelled`) and the wavy bond beside a double bond of either configuration
 * (`unspecifiedDoubles`) both take. A double bond of either configuration is read with no cis or trans, as the wavy bond drawn beside it
 * says. `held`: a gesture under way.
 */
function wedgedCentres(atoms: Atom[], bonds: Bond[], held = false): ReadonlySet<number> {
  const deg = degreeMap(bonds);
  const narrows = [...new Set(bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((w) => wedgeNarrowAtom(w, deg)))];
  if (!narrows.length) return new Set();
  // (while a gesture lasts - an atom dragged - taken as last read where it was read of this structure, by its first atom, with the same
  //  atoms and wedges: read again once it ends, never at each frame of it; and worked out once for a drawing as it stands: laid out
  //  again unchanged, a zoom, a redraw)
  const shape = `${atoms[0]?.id ?? ""}|${atoms.length}|${narrows.join(",")}`;
  if (!(held && wedgedRead?.shape === shape)) {
    const drawn = bonds.filter((b) => atoms[b.a1] && atoms[b.a2] && b.a1 !== b.a2 && !b.endpoints?.length);
    const d = drawnOf(atoms, drawn);
    const either = drawn.flatMap((b, k) => (b.order === 2 && b.stereo === "either" ? [k] : []));
    const key = JSON.stringify([d.atoms, d.bonds, narrows, either]);
    if (wedgedRead?.key !== key) {
      const input = structureRead(d, new Set(either));
      wedgedRead = { key, shape, centres: centresInNoGroup(input, narrows), input };
    }
  }
  return new Set(wedgedRead.centres);
}

/**
 * Of the atoms at the narrow ends of wedges (`narrows`), those that are centres of the drawing read as `input` (`structureRead`): each the reader reads as a centre no
 * two of whose groups are alike - an isopropyl's two methyls are, its CH is no centre - or an axis's end. Alike by the one test
 * (./identity `groupsAlike`): the structure, with every other centre's and double bond's configuration as read, maps one group onto the
 * other and keeps the centre - a pseudoasymmetric centre's two arms, pentane-2,3,4-triol's C3 between an R and an S, are not alike, nor
 * are a ring carbon's two ring branches where the ring's far carbon is read too (a cis- or trans-1,4-dimethylcyclohexane's: turning one
 * carbon makes the other isomer).
 */
function centresInNoGroup(input: IdentityInput, narrows: readonly number[]): number[] {
  const ends = new Set((input.axes ?? []).flatMap((ax) => [...ax.atoms]));
  const alike = groupsAlike(input);
  return narrows.filter((c) => (input.atoms[c]?.tetra && !alike(c)) || ends.has(c));
}

/** The drawing `d` as identity reads it (./identity `IdentityInput`), every configuration read with it - a double bond of either configuration (`either`) with none. */
function structureRead(d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }, either: ReadonlySet<number>): IdentityInput {
  const read = readStereo(d.atoms, d.bonds);
  return {
    atoms: d.atoms.map((a, i) => ({
      el: a.el ?? "C",
      hs: a.hs,
      ...(a.charge ? { charge: a.charge } : {}),
      ...(a.isotope ? { isotope: a.isotope } : {}),
      ...(read.tetra.has(i) ? { tetra: read.tetra.get(i)! } : {}),
    })),
    bonds: d.bonds.flatMap((x, k) => (ofTheStructure(x) ? [{ a: x.a, b: x.b, order: x.order, ...(read.cisTrans.has(k) && !either.has(k) ? { stereo: read.cisTrans.get(k)! } : {}) }] : [])),
    ...(read.axes.length ? { axes: read.axes.map((x) => ({ atoms: x.atoms, refs: x.refs, sense: x.sense })) } : {}),
    ...(read.cumulated.length ? { cumulated: read.cumulated.map((x) => ({ atoms: x.atoms, refs: x.refs, cis: x.cis })) } : {}),
  };
}

/**
 * Whether an AND or OR group's other form is the structure's mirror image (the note "and enantiomer", `centresLabelled`): the structure
 * `part` (atom indices) with the group's centres (`group`) turned over is the same compound, by identity, as it with every centre and
 * axis turned - the centres outside the group, turned with them, then make nothing else. So beside a 1,4-disubstituted cyclohexane wedged
 * at both ring carbons, cis or trans, the group's other form is the enantiomer; beside a centre of its own, an (S) side chain, it is a
 * diastereomer. Asked of the drawing `wedgedCentres` last read - the one this layout reads. Two writes of the structure's identity: so
 * kept with the structure - its atoms, bonds and configurations, not where they lie - and asked once for each change of it, never as
 * it is drawn again, moved or dragged.
 */
function groupTurnedIsMirror(group: readonly number[], part: readonly number[]): boolean {
  if (!wedgedRead) return false;
  // (the part alone, by its own atoms: identity is written of that structure, not of the whole drawing)
  const at = new Map(part.map((i, k) => [i, k]));
  const all = wedgedRead.input;
  const to = (i: number) => (i < 0 ? i : at.get(i)!);
  const input: IdentityInput = {
    atoms: part.map((i) => {
      const a = all.atoms[i];
      return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(to) } } : a;
    }),
    bonds: all.bonds.flatMap((b) => (at.has(b.a) && at.has(b.b) ? [{ ...b, a: to(b.a), b: to(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: b.stereo.refs.map(to) as [number, number] } } : {}) }] : [])),
    axes: (all.axes ?? []).flatMap((x) => (at.has(x.atoms[0]) ? [{ ...x, atoms: x.atoms.map(to) as [number, number], refs: x.refs.map(to) as [number, number] }] : [])),
    cumulated: (all.cumulated ?? []).flatMap((x) => (at.has(x.atoms[0]) ? [{ ...x, atoms: x.atoms.map(to) as [number, number], refs: x.refs.map(to) as [number, number] }] : [])),
  };
  const key = `${group.map(to).join(",")}|${JSON.stringify(input)}`;
  const known = mirrorsKnown.get(key);
  if (known != null) return known;
  const turned = (which: ReadonlySet<number>): IdentityInput => ({
    ...input,
    atoms: input.atoms.map((a, i) => (a.tetra && which.has(i) ? { ...a, tetra: { ...a.tetra, volume: a.tetra.volume > 0 ? -1 : 1 } } : a)),
    ...(input.axes ? { axes: input.axes.map((x) => (which.has(x.atoms[0]) || which.has(x.atoms[1]) ? { ...x, sense: x.sense > 0 ? -1 : 1 } : x)) } : {}),
  });
  const mirror = identity(turned(new Set(group.map(to)))).text === identity(turned(new Set(input.atoms.keys()))).text;
  if (mirrorsKnown.size >= MIRRORS_KEPT) mirrorsKnown.clear();
  mirrorsKnown.set(key, mirror);
  return mirror;
}
/** What `groupTurnedIsMirror` answered, by group and structure. */
const mirrorsKnown = new Map<string, boolean>();
/** How many answers `mirrorsKnown` keeps before it starts again. */
const MIRRORS_KEPT = 256;

/** The drawing's connected parts, by the bonds of the structure (perception/graph `ofTheStructure`), as atom indices. */
function components(n: number, bonds: Bond[]): number[][] {
  const parent = Array.from({ length: n }, (_, i) => i);
  // (without recursion: a long chain would overflow the stack)
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    while (parent[i] !== root) [parent[i], i] = [root, parent[i]];
    return root;
  };
  for (const b of bonds) if (ofTheStructure(b)) parent[find(b.a1)] = find(b.a2);
  const parts = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const part = parts.get(r);
    if (part) part.push(i);
    else parts.set(r, [i]);
  }
  return [...parts.values()];
}

/**
 * What is said about a bond beside its middle - a query bond's kind, a
 * reacting centre's tag, an enhanced stereo group's label - on whichever
 * side has the more room, the farther from the atoms around it and from
 * what is already set, small, as an annotation of the bond rather than a
 * label of an atom (IUPAC GR-11.1, GR-11.2).
 */
function bondNotes(atoms: Atom[], bonds: Bond[], groupsAt: Set<number>, opts: LayoutOptions, zoom: number): TextItem[] {
  const out: TextItem[] = [];
  const fontPx = opts.fontPx * ANNOTATION_SIZE;
  const size = toWorld(fontPx, zoom, opts.units) * labelSetOf(opts).subscriptSize;
  const taken: Vec2[] = [];
  bonds.forEach((b, k) => {
    const parts = [
      b.query ? QUERY_LABEL[b.query] : "",
      b.reactingCentre != null ? (CENTRE_TAG[b.reactingCentre] ?? "") : "",
      groupsAt.has(k) && b.stereoGroup ? groupText(b.stereoGroup) : "",
    ].filter(Boolean);
    if (!parts.length) return;
    const text = parts.join(" ");
    const p = { x: atoms[b.a1].x, y: atoms[b.a1].y };
    const q = { x: atoms[b.a2].x, y: atoms[b.a2].y };
    const len = vlen(vsub(q, p));
    if (len < 1e-9) return;
    const n = vperp(vscale(vsub(q, p), 1 / len));
    const mid = vscale(vadd(p, q), 0.5);
    const spread = b.order === 2 ? toWorld(opts.doubleOffsetPx, zoom, opts.units) : 0;
    // (half the text's width, roughly, and its height, clear of the line)
    const off = spread + size * (0.6 + 0.3 * text.length * 0.6);
    const room = (c: Vec2) => {
      let near = Infinity;
      for (const a of atoms) near = Math.min(near, vlen(vsub({ x: a.x, y: a.y }, c)));
      for (const t of taken) near = Math.min(near, vlen(vsub(t, c)) * 0.75);
      return near;
    };
    const sides = [1, -1].map((s) => vadd(mid, vscale(n, off * s)));
    const at = room(sides[0]) >= room(sides[1]) - 1e-9 ? sides[0] : sides[1];
    taken.push(at);
    out.push({ x: at.x, y: at.y, text, fontPx, runs: [{ text, sup: true }], anchorRun: 0, beside: true, about: { what: "bond", atom: b.a1, to: b.a2 } });
  });
  return out;
}

/**
 * A reacting centre's strokes across the middle of its bond ("CTfile
 * Formats" numbers; the marks are Meno's own): one where its order changes,
 * two where it is made or broken, three where both; a cross where it is not
 * a centre.
 */
function centreStrokes(atoms: Atom[], bonds: Bond[], opts: LayoutOptions, zoom: number): LineSeg[] {
  const out: LineSeg[] = [];
  const units = opts.units ?? "px";
  const lwPx = Math.max(units === "world" ? opts.lineWidthPx * zoom : opts.lineWidthPx, leastLinePx(opts));
  for (const b of bonds) {
    const c = b.reactingCentre;
    if (!c) continue;
    const p = { x: atoms[b.a1].x, y: atoms[b.a1].y };
    const q = { x: atoms[b.a2].x, y: atoms[b.a2].y };
    const len = vlen(vsub(q, p));
    if (len < 1e-9) continue;
    const u = vscale(vsub(q, p), 1 / len);
    const n = vperp(u);
    const mid = vscale(vadd(p, q), 0.5);
    const half = len * 0.09;
    const line = (a: Vec2, d: Vec2) => {
      const from = vsub(a, vscale(d, half));
      const to = vadd(a, vscale(d, half));
      out.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y, widthPx: lwPx });
    };
    if (c === -1) {
      const s = Math.SQRT1_2;
      line(mid, vadd(vscale(u, s), vscale(n, s)));
      line(mid, vsub(vscale(u, s), vscale(n, s)));
      continue;
    }
    const strokes = (c & 4 ? 2 : 0) + (c & 8 ? 1 : 0);
    const gap = len * 0.05;
    for (let k = 0; k < strokes; k++) line(vadd(mid, vscale(u, (k - (strokes - 1) / 2) * gap)), n);
  }
  return out;
}

/** A box by its sides. */
type Box2 = { minX: number; maxX: number; minY: number; maxY: number };

/** The box a note set `beside` takes, its letters `halfW` either side of its middle and `halfH` above and below. */
function textBox(t: TextItem, halfW: number, halfH: number): Box2 {
  return { minX: t.x - halfW, maxX: t.x + halfW, minY: t.y - halfH, maxY: t.y + halfH };
}

/** Whether the line from `p` to `q` meets the box `b` (Liang-Barsky clipping). */
export function segmentMeetsBox(p: Vec2, q: Vec2, b: Box2): boolean {
  // (most lie wholly to one side of it)
  if (Math.max(p.x, q.x) < b.minX || Math.min(p.x, q.x) > b.maxX || Math.max(p.y, q.y) < b.minY || Math.min(p.y, q.y) > b.maxY) return false;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  let t0 = 0;
  let t1 = 1;
  for (const [den, num] of [
    [-dx, p.x - b.minX],
    [dx, b.maxX - p.x],
    [-dy, p.y - b.minY],
    [dy, b.maxY - p.y],
  ]) {
    if (Math.abs(den) < 1e-12) {
      if (num < 0) return false;
      continue;
    }
    const t = num / den;
    if (den < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * What is said about an atom, set small in the most open space beside it:
 * its atom number shown (`numberText`: of whatever kind), its configuration inverted or retained, the
 * change on it exact, its enhanced stereo group where that is labelled at
 * its centre (IUPAC GR-11.1: close to the atom, about half a capital's
 * height clear of it, smaller than its label).
 */
function atomNotes(
  atoms: Atom[],
  bonds: Bond[],
  labels: TextItem[],
  groupsAt: Set<number>,
  opts: LayoutOptions,
  zoom: number,
  /** The lines the bonds are drawn with - a double bond's inner line among them - kept off as the bonds are. */
  drawn: readonly LineSeg[] = [],
): TextItem[] {
  const out: TextItem[] = [];
  // (most drawings have none: nothing is filed for them)
  if (!atoms.some((a, i) => a.numberText || a.invRet || a.exactChange || (a.stereoGroup && groupsAt.has(i)))) return out;
  const fontPx = opts.fontPx * ANNOTATION_SIZE;
  const font = toWorld(opts.fontPx, zoom, opts.units);
  const set = labelSetOf(opts);
  const ways = new Map<number, { dir: Vec2; len: number }[]>();
  for (const b of bonds) {
    for (const [i, j] of [
      [b.a1, b.a2],
      [b.a2, b.a1],
    ]) {
      const d = vsub({ x: atoms[j].x, y: atoms[j].y }, { x: atoms[i].x, y: atoms[i].y });
      const len = vlen(d);
      if (len > 1e-9) {
        const way = { dir: vscale(d, 1 / len), len };
        const here = ways.get(i);
        if (here) here.push(way);
        else ways.set(i, [way]);
      }
    }
  }
  // what a note is kept off: the bonds as lines, every line drawn, the labels' boxes, and the notes put before it
  const segments: [Vec2, Vec2][] = [];
  for (const b of bonds) if (b.a1 !== b.a2 && atoms[b.a1] && atoms[b.a2]) segments.push([atoms[b.a1], atoms[b.a2]]);
  // (its own atom's label is kept clear of already, by how far out it goes; a charge or a radical's dots set beside that atom are not: an
  //  iminium's 4 stood on the circle of its N+)
  const taken: (Box2 & { of?: number })[] = labels.map((t) => {
    const box = labelBox(t, font, set);
    return { minX: t.x - box.left, maxX: t.x + box.right, minY: t.y - box.bottom, maxY: t.y + box.top, of: t.atom };
  });
  // (a little room either side of its letters: touching is not clear)
  const pad = font * 0.08;
  // (what a note is kept off, filed by cells about a bond long: each note looks only at what lies near its atom, so placing every note of
  //  a large mapped drawing takes time as its notes do, not as their number times the drawing's size)
  const lengths = segments.map(([p, q]) => ownMath.hypot(q.x - p.x, q.y - p.y)).filter((d) => d > 1e-9).sort((p, q) => p - q);
  const cell = Math.max(lengths[lengths.length >> 1] ?? 0, font * 2);
  const grid = new Map<string, { segs: number[]; boxes: number[] }>();
  const cellsOf = (b: Box2, visit: (key: string) => void) => {
    for (let x = Math.floor(b.minX / cell); x <= Math.floor(b.maxX / cell); x++) for (let y = Math.floor(b.minY / cell); y <= Math.floor(b.maxY / cell); y++) visit(`${x},${y}`);
  };
  const filed = (key: string) => {
    let c = grid.get(key);
    if (!c) grid.set(key, (c = { segs: [], boxes: [] }));
    return c;
  };
  const boxOf = ([p, q]: [Vec2, Vec2]): Box2 => ({ minX: Math.min(p.x, q.x), maxX: Math.max(p.x, q.x), minY: Math.min(p.y, q.y), maxY: Math.max(p.y, q.y) });
  segments.forEach((s, k) => cellsOf(boxOf(s), (key) => filed(key).segs.push(k)));
  // (every line drawn is kept off too, a double bond's inner line among them. One drawn along a bond - its single line, shortened at
  //  a label - is that bond, kept off already: counted once, so that where no place is clear the least covered is chosen as before)
  const bondCount = segments.length;
  const along = ([a, b]: [Vec2, Vec2], q: Vec2) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = ownMath.hypot(dx, dy);
    if (d < 1e-9) return false;
    const t = ((q.x - a.x) * dx + (q.y - a.y) * dy) / (d * d);
    return t > -1e-6 && t < 1 + 1e-6 && Math.abs((q.x - a.x) * dy - (q.y - a.y) * dx) / d < 1e-6 * d;
  };
  for (const l of drawn) {
    const line: [Vec2, Vec2] = [{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }];
    let ofBond = false;
    cellsOf(boxOf(line), (key) => {
      if (!ofBond) ofBond = (grid.get(key)?.segs ?? []).some((k) => k < bondCount && along(segments[k], line[0]) && along(segments[k], line[1]));
    });
    if (ofBond) continue;
    segments.push(line);
    cellsOf(boxOf(line), (key) => filed(key).segs.push(segments.length - 1));
  }
  const fileBox = (k: number) => cellsOf(taken[k], (key) => filed(key).boxes.push(k));
  taken.forEach((_, k) => fileBox(k));
  /** The bonds and boxes filed in the cells a box `r` about `p` reaches, each once. */
  const near = (p: Vec2, r: number) => {
    const segs = new Set<number>();
    const boxes = new Set<number>();
    cellsOf({ minX: p.x - r, maxX: p.x + r, minY: p.y - r, maxY: p.y + r }, (key) => {
      const c = grid.get(key);
      if (!c) return;
      for (const k of c.segs) segs.add(k);
      for (const k of c.boxes) boxes.add(k);
    });
    return { segs: [...segs], boxes: [...boxes] };
  };
  // (the rings an atom is on, by the outlines they are drawn with)
  let facts: ReturnType<typeof factsOf> | null = null;
  const ringsRound = (i: number): Vec2[][] => {
    facts ??= factsOf({ atoms: atoms.map((x) => ({ el: x.el })), bonds: bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) });
    return facts.ringsAt[i].map((k) => facts!.rings[k].map((j) => atoms[j]));
  };
  // (each atom's own label, found once)
  const labelOf = new Map<number, TextItem>();
  for (const t of labels) if (t.atom != null && !t.beside && !labelOf.has(t.atom)) labelOf.set(t.atom, t);
  atoms.forEach((a, i) => {
    // (its atom number, of whatever kind its structure shows - a locant with a superscript after it, smaller and higher, where it has one)
    const supOf = a.numberText?.sup;
    const parts = [
      a.numberText?.base ?? "",
      a.invRet === "invert" ? "inv" : a.invRet === "retain" ? "ret" : "",
      a.exactChange ? "exact" : "",
      groupsAt.has(i) && a.stereoGroup ? groupText(a.stereoGroup) : "",
    ].filter(Boolean);
    if (!parts.length) return;
    const text = parts.join(" ");
    const label = labelOf.get(i);
    // (its own letters' half width and half height, near enough to place it by)
    const size = font * ANNOTATION_SIZE * set.subscriptSize;
    const halfW = size * 0.3 * (text.length + (supOf?.length ?? 0) * set.subscriptSize);
    const halfH = size * 0.4;
    // (as far as its box can reach from its atom, whichever way it goes: its label's letters, the gap, and its own letters twice over)
    const letters = label ? labelHulls(label, font, set, true).flat() : [];
    const lb = label ? labelBox(label, font, set) : null;
    const reachMost = (lb ? ownMath.hypot(Math.max(lb.left, lb.right), Math.max(lb.top, lb.bottom)) : 0) + font * 0.65 + 2 * (halfW + halfH + pad);
    const around = near(a, reachMost);
    // (with a superscript: the rest set at the size a note's letters have, the superscript after the locant's own letters)
    const runs: TextRun[] = supOf
      ? [{ text: parts[0] }, { text: supOf, sup: true }, ...(parts.length > 1 ? [{ text: ` ${parts.slice(1).join(" ")}` }] : [])]
      : [{ text, sup: true }];
    // (what stands inside a ring its atom is on reads as the ring's, or as that of the atom across from it: a place in there costs half
    //  a thing covered, so that a number, and1 or inv goes inside only where nothing outside is clear - the maintainer's call for a
    //  group's label, 2026-11-17; a ring's numbers go round it the same way)
    const rings = ringsRound(i);
    const item = besideVertex(
      a,
      ways.get(i) ?? [],
      runs,
      { fontPx: supOf ? fontPx * set.subscriptSize : fontPx },
      (dir) => {
        // clear of its label's letters, or of the bare vertex, by half a capital
        let far = 0;
        for (const p of letters) far = Math.max(far, p.x * dir.x + p.y * dir.y);
        // and of its own letters: half their extent that way
        return far + font * 0.25 + Math.abs(dir.x) * halfW + Math.abs(dir.y) * halfH;
      },
      // (above, where it can: beside a label's right, a small number reads
      // as a charge's or a count's - GR-11.1)
      90,
      // and off every bond, label and note near it: a word as long as "and1" set between two bonds may reach a third, a ring's
      // across the ring (GR-11.1: clear of the drawing, close to its atom)
      (dir, far) => {
        const c = { x: a.x + dir.x * far, y: a.y + dir.y * far };
        const box = { minX: c.x - halfW - pad, maxX: c.x + halfW + pad, minY: c.y - halfH - pad, maxY: c.y + halfH + pad };
        let n = 0;
        for (const k of around.segs) if (segmentMeetsBox(segments[k][0], segments[k][1], box)) n++;
        if (rings.some((r) => insidePolygon(c, r))) n += 0.5;
        for (const k of around.boxes) {
          const r = taken[k];
          if (r.of !== i && r.minX < box.maxX && box.minX < r.maxX && r.minY < box.maxY && box.minY < r.maxY) n++;
        }
        return n;
      },
      // (between two bonds of rings that share one, 4a needs a little more room than close by)
      [font * 0.15, font * 0.3],
    );
    taken.push(textBox(item, halfW, halfH));
    fileBox(taken.length - 1);
    out.push({ ...item, about: { what: "atom", atom: i } });
  });
  return out;
}

/**
 * What is said about a whole structure, beneath it, half a bond and more
 * clear of it, as large as its labels (IUPAC GR-11.3): an enhanced stereo
 * group that takes in all its centres, as ST-6.3 would put it - "and
 * enantiomer", "or enantiomer".
 */
function structureNotes(atoms: Atom[], notes: { atoms: number[]; text: string }[], opts: LayoutOptions, zoom: number): TextItem[] {
  const font = toWorld(opts.fontPx, zoom, opts.units);
  return notes.map((n) => {
    const xs = n.atoms.map((i) => atoms[i].x);
    const ys = n.atoms.map((i) => atoms[i].y);
    const bond = typicalBond(atoms, n.atoms);
    return {
      x: (least(xs) + greatest(xs)) / 2,
      y: least(ys) - bond * 0.6 - font,
      text: n.text,
      fontPx: opts.fontPx,
      runs: [{ text: n.text }],
      anchorRun: 0,
      beside: true,
      about: { what: "structure", atom: firstMade(atoms, n.atoms) },
    };
  });
}

/** Of some atoms, by index, the first made, whatever the order they are given in. */
const firstMade = (atoms: readonly Atom[], of: Iterable<number>) => [...of].reduce((p, q) => ((atoms[q].id ?? q) < (atoms[p].id ?? p) ? q : p));

/** About how long a structure's bonds are: from how far its atoms lie from their nearest. */
function typicalBond(atoms: Atom[], part: number[]): number {
  let sum = 0;
  let n = 0;
  for (const i of part) {
    let near = Infinity;
    for (const j of part) if (j !== i) near = Math.min(near, ownMath.hypot(atoms[i].x - atoms[j].x, atoms[i].y - atoms[j].y));
    if (Number.isFinite(near)) {
      sum += near;
      n++;
    }
  }
  return n ? sum / n : 1;
}

/** What a polymer's or other group's bracket says, by its type: Meno's, after IUPAC's polymer terms where they have one. */
function bracketLabel(g: SgroupMark): string {
  switch (g.type) {
    case "SRU":
      return g.label || "n";
    case "COP":
      return g.subtype === "ALT" ? "alt" : g.subtype === "RAN" ? "ran" : g.subtype === "BLO" ? "block" : "co";
    case "GRA":
      return "graft";
    case "MON":
      return "mon";
    case "MER":
      return "mer";
    case "CRO":
      return "xl";
    case "MOD":
      return "mod";
    case "COM":
      return `c${g.componentNumber ?? ""}`;
    case "MIX":
      return "mix";
    case "FOR":
      return "f";
    case "ANY":
      return "any";
    default:
      return g.label ?? "";
  }
}

/** What `make` gives, made once, as it is first asked for. */
function lazily<T>(make: () => T): () => T {
  let made: { it: T } | undefined;
  return () => (made ??= { it: make() }).it;
}

/** The boxes the labels' ink takes on the page, a letter's or a sign's each. */
const inkBoxes = (labels: readonly TextItem[], font: number, set: LabelSet): Box2[] =>
  labels.flatMap((t) =>
    labelHulls(t, font, set).map((hull) => {
      const [xs, ys] = [hull.map((p) => t.x + p.x), hull.map((p) => t.y + p.y)];
      return { minX: least(xs), maxX: greatest(xs), minY: least(ys), maxY: greatest(ys) };
    }),
  );

/** The box what is written by a bracket takes, with the room it keeps from what is beside it (`bracketWords`). */
function wordsBox(t: TextItem, opts: LayoutOptions, zoom: number): Box2 {
  const size = toWorld(t.fontPx, zoom, opts.units);
  const b = labelBox(t, size, labelSetOf(opts));
  const room = WORDS_CLEAR * size;
  return { minX: t.x - b.left - room, maxX: t.x + b.right + room, minY: t.y - b.bottom - room, maxY: t.y + b.top + room };
}

/** One bracketed group as it is drawn: the line of each of its brackets, what it is by its last bracket's lower outside end, its connectivity by the upper. */
export type BracketedGroup = { id: number; mark: SgroupMark; round: boolean; lines: Vec2[][]; text: TextItem | null; connect: TextItem | null };

/** The groups the atoms are marked with, each with its atoms by their places in `atoms`. */
function groupsOf(atoms: readonly Atom[]): Map<number, { mark: SgroupMark; members: Set<number> }> {
  const groups = new Map<number, { mark: SgroupMark; members: Set<number> }>();
  atoms.forEach((a, i) => {
    for (const g of a.sgroups ?? []) {
      if (!groups.has(g.id)) groups.set(g.id, { mark: g, members: new Set() });
      groups.get(g.id)!.members.add(i);
    }
  });
  return groups;
}

/** A bond's length in the drawing: the middle one of them all; `font * 3` where there is none. */
function bondLengthOf(atoms: readonly Atom[], bonds: readonly Bond[], font: number): number {
  const lens = bonds.map((b) => ownMath.hypot(atoms[b.a1].x - atoms[b.a2].x, atoms[b.a1].y - atoms[b.a2].y)).filter((l) => l > 1e-9).sort((p, q) => p - q);
  return lens[lens.length >> 1] ?? font * 3;
}

/**
 * The bracketed groups of a drawing as they are drawn, worked out from where
 * their atoms are (`sgroupDrawing`). A repeat unit's brackets are a bond
 * tall; where its count, or its connectivity, would stand on a label or a
 * bond beside it, both are as much taller as takes it clear, still by the
 * bracket's end - so it reads as the bracket's, not as the label's. `labels`:
 * the drawing's, where the caller has them.
 */
export function bracketedGroups(atoms: readonly Atom[], bonds: readonly Bond[], opts: LayoutOptions, zoom: number, groups = groupsOf(atoms), labels?: readonly TextItem[]): BracketedGroup[] {
  if (!groups.size) return [];
  const labelled = lazily(() => labels ?? buildTextLabels([...atoms], opts, [...bonds]));
  const font = toWorld(opts.fontPx, zoom, opts.units);
  const boxes = lazily(() => inkBoxes(labelled(), font, labelSetOf(opts)));
  // (as large as every note beside an atom or a bond is)
  const small = opts.fontPx * ANNOTATION_SIZE * labelSetOf(opts).subscriptSize;
  const L = bondLengthOf(atoms, bonds, font);
  return [...groups].flatMap(([id, { mark, members }]): BracketedGroup[] => {
    if (mark.type === "DAT" || mark.type === "MUL" || mark.type === "SUP") return [];
    const at = [...members].map((i) => ({ x: atoms[i].x, y: atoms[i].y }));
    const round = mark.bracketStyle === "paren";
    const out = bonds.flatMap((b) => {
      const within = members.has(b.a1);
      if (b.endpoints?.length || within === members.has(b.a2)) return [];
      return [{ inside: atoms[within ? b.a1 : b.a2], outside: atoms[within ? b.a2 : b.a1] }];
    });
    // (left by one bond: what its own labels take, which the bracket past its far end stands clear of)
    const taken =
      out.length === 1
        ? inkBoxes(labelled().filter((t) => members.has(t.atom ?? t.markOf ?? -1)), font, labelSetOf(opts)).flatMap((b) => [b.minX, b.maxX].flatMap((x) => [b.minY, b.maxY].map((y) => ({ x, y }))))
        : [];
    const reaching = (half?: number) => {
      const brackets = groupBrackets(out, at, L, L * END_CLEAR + font * 0.5, round, half, taken);
      const last = lastBracket(brackets);
      const words = (text: string, end: "lower" | "upper") => (last && text ? bracketWords(text, last[end], { x: -last.inward.x, y: -last.inward.y }, small, opts, zoom) : null);
      return {
        lines: brackets.map((k) => bracketLine(k, round)),
        text: words(bracketLabel(mark), "lower"),
        connect: mark.connect === "HH" || mark.connect === "HT" ? words(mark.connect.toLowerCase(), "upper") : null,
      };
    };
    // (how many labels and bonds stand where a bracket of these, or what is written by it, is drawn: none in the way of most)
    const others = lazily(() => bonds.filter((b) => !b.endpoints?.length && members.has(b.a1) === members.has(b.a2)).map((b) => [atoms[b.a1], atoms[b.a2]] as const));
    const met = (g: ReturnType<typeof reaching>) => {
      const written = [g.text, g.connect].flatMap((t) => (t ? [wordsBox(t, opts, zoom)] : []));
      const strokes = g.lines.flatMap((l) => l.slice(1).map((q, j) => [l[j], q] as const));
      return (
        written.reduce((n, w) => n + boxes().filter((b) => b.minX < w.maxX && b.maxX > w.minX && b.minY < w.maxY && b.maxY > w.minY).length + others().filter(([p, q]) => segmentMeetsBox(p, q, w)).length, 0) +
        boxes().filter((b) => strokes.some(([p, q]) => segmentMeetsBox(p, q, b))).length +
        others().filter(([p, q]) => strokes.some(([r, s]) => segmentsCross(p, q, r, s))).length
      );
    };
    let drawn = reaching();
    if (out.length && (drawn.text || drawn.connect)) {
      let least = met(drawn);
      for (let half = UNIT_HALF + 0.05; least && half <= UNIT_HALF_MOST + 1e-9; half += 0.05) {
        const taller = reaching(half);
        const n = met(taller);
        if (n < least) [drawn, least] = [taller, n];
      }
    }
    return [{ id, mark, round, ...drawn }];
  });
}

/**
 * The brackets of a file's polymer and other bracketed Sgroups (CTfile
 * Formats' SRU, COP, MON, MER, CRO, MOD, GRA, COM, MIX, FOR, ANY, GEN),
 * worked out from where their atoms are: one across each bond out of the
 * group, at its middle, its ends turned in towards the group - a second past
 * its far end where that is one bond alone, or, for a group with no bond out,
 * one either side of it - in square brackets or
 * parentheses as the file has them, with what the group is set small at the
 * lower outside end of its last bracket (an SRU's n), and its connectivity
 * (hh, ht) at the upper. A data Sgroup's data is set small beneath its atoms.
 * A multiple group and an abbreviation shown expanded are their atoms alone.
 */
function sgroupDrawing(atoms: Atom[], bonds: Bond[], opts: LayoutOptions, zoom: number, labels: readonly TextItem[]): { lines: LineSeg[]; texts: TextItem[] } {
  const lines: LineSeg[] = [];
  const texts: TextItem[] = [];
  const groups = groupsOf(atoms);
  if (!groups.size) return { lines, texts };
  const units = opts.units ?? "px";
  const lwPx = Math.max(units === "world" ? opts.lineWidthPx * zoom : opts.lineWidthPx, leastLinePx(opts));
  const fontPx = opts.fontPx * ANNOTATION_SIZE;
  const font = toWorld(opts.fontPx, zoom, opts.units);
  const L = bondLengthOf(atoms, bonds, font);
  const line = pxToWorld(lwPx, zoom);
  const note = (at: Vec2, text: string, by: TextItem["by"]) =>
    texts.push({ x: at.x, y: at.y, text, fontPx, runs: [{ text, sup: true }], anchorRun: 0, beside: true, by });
  // (the first made, whatever the order they are given in: the same as its structure is drawn on, leaving the page)
  const byOf = (group: number, members: ReadonlySet<number>) => ({ group, atom: firstMade(atoms, members) });
  let dataRow = 0;
  for (const { mark, members } of groups.values()) {
    if (mark.type === "DAT") {
      const at = [...members].map((i) => ({ x: atoms[i].x, y: atoms[i].y }));
      const xs = at.map((p) => p.x);
      const ys = at.map((p) => p.y);
      const text = [...(mark.field?.data ?? []), mark.field?.units ?? ""].filter(Boolean).join(" ");
      if (text) note({ x: (least(xs) + greatest(xs)) / 2, y: least(ys) - L * (0.6 + 0.35 * dataRow++) - font * 0.5 }, text, byOf(mark.id, members));
    }
  }
  for (const { id, round, lines: drawn, text, connect } of bracketedGroups(atoms, bonds, opts, zoom, groups, labels)) {
    for (const p of drawn)
      for (let j = 0; j + 1 < p.length; j++) {
        // (its line between two corners drawn on by half its width, so that its ends meet it square; a round one's pieces, each on into the next)
        const on = round || j === 1 ? line / 2 : 0;
        const d = vsub(p[j + 1], p[j]);
        const u = vscale(d, on / Math.max(vlen(d), 1e-9));
        const [q, r] = [round && j === 0 ? p[j] : vsub(p[j], u), round && j + 2 === p.length ? p[j + 1] : vadd(p[j + 1], u)];
        lines.push({ x1: q.x, y1: q.y, x2: r.x, y2: r.y, widthPx: lwPx });
      }
    // what it is, by its last bracket's lower outside end; its connectivity by the upper
    const by = byOf(id, groups.get(id)!.members);
    texts.push(...[text, connect].flatMap((t) => (t ? { ...t, by } : [])));
  }
  return { lines, texts };
}

/** How far what is set by a bracket stands from the end of it, in its own ems. */
const WORDS_CLEAR = 0.25;

/** What is written by a bracket, as it is set: a letter alone - n, a number not said - in italics, a sign at the end of a charge a minus sign. */
export function bracketRuns(text: string): TextRun[] {
  const said = text.replace(/^(\d*)-$/, "$1\u2212");
  const out: TextRun[] = [];
  for (const m of said.matchAll(/[a-z]+|[^a-z]+/gi)) out.push(/^[a-z]$/i.test(m[0]) ? { text: m[0], italic: true } : { text: m[0] });
  return out;
}

/** What is written by an end of a bracket, `away` the way out from what the bracket is round: its middle level with the end, its near side clear of the line. `set in` given runs, or as `bracketRuns` has the text. */
export function bracketWords(text: string, end: Vec2, away: Vec2, fontPx: number, opts: LayoutOptions, zoom: number, runs: TextRun[] = bracketRuns(text)): TextItem {
  const set = labelSetOf(opts);
  const size = toWorld(fontPx, zoom, opts.units);
  const w = runsWidth(runs, size, set);
  const first = runWidth(runFont(runs[0], set), [...runs[0].text][0], size);
  const h = labelFont(set.fontFamily).capHeight * size;
  // (as far out as its box, met on the way out from the end, is from its middle)
  const reach = Math.min(w / 2 / Math.max(Math.abs(away.x), 1e-9), h / 2 / Math.max(Math.abs(away.y), 1e-9)) + WORDS_CLEAR * size;
  const c = vadd(end, vscale(away, reach));
  return { x: c.x - w / 2 + first / 2, y: c.y, text: runs.map((r) => r.text).join(""), fontPx, runs, anchorRun: 0 };
}

export function layoutMolecule(
  drawn: Atom[],
  given: Bond[],
  opts: LayoutOptions,
  zoom: number,
  /** A gesture under way on the drawing (a drag): what is read of its configuration kept as last read, read again once it ends (`centresLabelled`). */
  held = false,
  /** The drawing turned whole, laid out at one place of the turn after another: the same layout, what the turn does not change taken as noted the first time. */
  turning?: Turning,
  /** Filled with whose each line, shape and filled circle of it is. */
  whose?: Whose,
): Layout {
  // (the page's stereocentres among the wedges' narrow ends, read once for the layout and only where asked: the wavy bond's side, the
  //  groups' labels)
  const charged = turning?.motion ? drawn : chargesAsDrawn(drawn, given, opts);
  let read: ReadonlySet<number> | undefined;
  const centres = () => (read ??= wedgedCentres(charged, given, held));
  const noted = turning?.motion ? turning.kept : undefined;
  const bonds = noted?.bonds ?? unspecifiedDoubles(drawn, given, centres);
  const atoms = noted ? noted.atoms.map((a, i) => ({ ...a, x: drawn[i].x, y: drawn[i].y })) : cumulatedShown(charged, bonds);
  const sums = noted?.sums ?? bondValenceSums(atoms, bonds);
  // (each label in its atom's colour, where it has one - a charge set
  // beside a bare vertex too)
  const labels = buildTextLabels(atoms, opts, bonds, sums).map((t) => {
    const color = atoms[t.atom ?? t.markOf ?? -1]?.color;
    return color ? { ...t, color } : t;
  });
  const hulls = hullsOf(toWorld(opts.fontPx, zoom, opts.units), labelSetOf(opts), noted?.hulls);
  const bondsDrawn: TurnedBonds | undefined = turning && { kept: noted?.drawn ?? [], anew: 0, ...(noted ? { motion: turning.motion } : {}) };
  const prim = buildAllPrimitives(atoms, bonds, opts, zoom, labels, hulls, bondsDrawn, whose);
  // what is said about bonds, atoms and whole structures (IUPAC GR-11)
  const groups =
    noted?.groups ??
    centresLabelled(atoms, bonds, centres, (group, part) => {
      centres();
      return groupTurnedIsMirror(group, part);
    });
  if (turning) {
    turning.anew = bondsDrawn!.anew;
    if (!noted) turning.kept = { atoms, bonds, sums, groups, drawn: bondsDrawn!.kept, hulls: new Map() };
  }
  // (each list put on as it is, not spread into one call: one may be as long as the drawing's atoms - lib/chem/lists)
  pushAll(prim.lines, centreStrokes(atoms, bonds, opts, zoom));
  const sgroups = sgroupDrawing(atoms, bonds, opts, zoom, labels);
  pushAll(prim.lines, sgroups.lines);
  const texts = [
    ...sgroups.texts,
    ...labels,
    ...bondNotes(atoms, bonds, groups.bonds, opts, zoom),
    ...atomNotes(atoms, bonds, labels, groups.atoms, opts, zoom, prim.lines),
    ...structureNotes(atoms, groups.notes, opts, zoom),
  ];
  // the labels' marks - a charge's circle, a radical's dots - drawn as the
  // rest of the drawing is
  const units = opts.units ?? "px";
  const lwPx = Math.max(units === "world" ? opts.lineWidthPx * zoom : opts.lineWidthPx, leastLinePx(opts));
  const marks = labelMarks(texts, toWorld(opts.fontPx, zoom, opts.units), labelSetOf(opts), pxToWorld(lwPx, zoom), lwPx);
  for (const kind of ["lines", "polys", "fills"] as const) {
    if (whose && marks[kind].length) {
      while (whose[kind].length < prim[kind].length) whose[kind].push(NOBODY);
      pushAll(whose[kind], marks.whose[kind]);
    }
    pushAll<LineSeg | Poly | Circle>(prim[kind], marks[kind]);
  }
  // behind it all, the rings' fills and the parts' highlights
  const under = underOf(atoms, bonds, labels, opts, zoom);
  // A label hangs off its atom, so the drawing is wider than the atoms are:
  // leave it out and a label at the edge is cut off, on the canvas as in an
  // export.
  const bounds = expandBoundsForUnder(
    expandBoundsForBonds(
      expandBoundsForLabels(
        computeBounds(atoms),
        texts,
        toWorld(opts.fontPx, zoom, opts.units),
        labelSetOf(opts),
        hulls,
      ),
      prim,
      zoom,
    ),
    under,
  );
  return {
    ...(under.length ? { under } : {}),
    lines: prim.lines,
    polys: prim.polys,
    texts,
    circles: prim.circles,
    fills: prim.fills,
    bounds,
    zoom,
    reach: prim.reach,
    ...(prim.crowded.length ? { crowded: prim.crowded } : {}),
  };
}

/** How far a part's highlight reaches either side of its bonds and round its atoms, in ems of the labels. */
const HIGHLIGHT_REACH = 0.4;

/** What finding rings by their keys looks up: the atoms' indices by id, and each atom's bonds by their indices - made once, for every ring. */
type RingLookup = { index: Map<number, number>; bondsAt: Map<number, number[]> };

function ringLookup(atoms: readonly Atom[], bonds: readonly Bond[]): RingLookup {
  const bondsAt = new Map<number, number[]>();
  bonds.forEach((b, k) => {
    for (const i of b.a1 === b.a2 ? [b.a1] : [b.a1, b.a2]) {
      const here = bondsAt.get(i);
      if (here) here.push(k);
      else bondsAt.set(i, [k]);
    }
  });
  return { index: new Map(atoms.map((a, i) => [a.id, i])), bondsAt };
}

/** A ring's atoms by index, in order round it, from its key (`LayoutOptions.ringFills`); null where they are not one ring of bonds. */
export function ringOfKey(atoms: readonly Atom[], bonds: readonly Bond[], key: string, lookup: RingLookup = ringLookup(atoms, bonds)): number[] | null {
  const ids = key.split("-").map(Number);
  const ring = ids.map((id) => lookup.index.get(id));
  if (ring.length < 3 || ring.some((i) => i == null)) return null;
  const inRing = new Set(ring as number[]);
  // (the bonds at its atoms, each once - from its first atom - in the
  // drawing's order, as the whole list would give them)
  const among = [...inRing].flatMap((i) => (lookup.bondsAt.get(i) ?? []).filter((k) => bonds[k].a1 === i)).sort((p, q) => p - q);
  const next = new Map<number, number[]>();
  for (const b of among.map((k) => bonds[k])) {
    if (b.endpoints?.length || !inRing.has(b.a1) || !inRing.has(b.a2) || b.a1 === b.a2) continue;
    next.set(b.a1, [...(next.get(b.a1) ?? []), b.a2]);
    next.set(b.a2, [...(next.get(b.a2) ?? []), b.a1]);
  }
  if ([...inRing].some((i) => new Set(next.get(i) ?? []).size !== 2)) return null;
  const order = [ring[0] as number];
  for (let prev = -1; order.length < inRing.size; ) {
    const here = order[order.length - 1];
    const on = next.get(here)!.find((j) => j !== prev && !order.includes(j));
    if (on == null) return null;
    prev = here;
    order.push(on);
  }
  return next.get(order[order.length - 1])!.includes(order[0]) ? order : null;
}

/** Points round `c` at radius `r`. */
function roundOf(c: Vec2, r: number, n = 32): Vec2[] {
  return Array.from({ length: n }, (_, k) => ({ x: c.x + r * ownMath.cos((2 * Math.PI * k) / n), y: c.y + r * ownMath.sin((2 * Math.PI * k) / n) }));
}

/** A band from `p` to `q`, `h` either side of its line, its ends round. */
function bandOf(p: Vec2, q: Vec2, h: number, n = 12): Vec2[] {
  const a = ownMath.atan2(q.y - p.y, q.x - p.x);
  const out: Vec2[] = [];
  for (let k = 0; k <= n; k++) {
    const t = a - Math.PI / 2 - (Math.PI * k) / n;
    out.push({ x: p.x + h * ownMath.cos(t), y: p.y + h * ownMath.sin(t) });
  }
  for (let k = 0; k <= n; k++) {
    const t = a + Math.PI / 2 - (Math.PI * k) / n;
    out.push({ x: q.x + h * ownMath.cos(t), y: q.y + h * ownMath.sin(t) });
  }
  return out;
}

/** A box `left` to `right`, `bottom` to `top`, its corners rounded by `r`. */
function roundedBox(left: number, bottom: number, right: number, top: number, r: number, n = 6): Vec2[] {
  const rr = Math.max(0, Math.min(r, (right - left) / 2, (top - bottom) / 2));
  const corners: [number, number, number][] = [
    [right - rr, top - rr, 0],
    [left + rr, top - rr, Math.PI / 2],
    [left + rr, bottom + rr, Math.PI],
    [right - rr, bottom + rr, (3 * Math.PI) / 2],
  ];
  return corners.flatMap(([cx, cy, from]) =>
    Array.from({ length: n + 1 }, (_, k) => ({ x: cx + rr * ownMath.cos(from + (Math.PI / 2) * (k / n)), y: cy + rr * ownMath.sin(from + (Math.PI / 2) * (k / n)) })),
  );
}

/**
 * What is drawn behind the drawing: each ring filled (`LayoutOptions.ringFills`),
 * then each part highlighted - a band along each bond, round each atom, or
 * round its label where it has one - flat in its colour exactly (a pale one
 * from the palette reads the drawing over), so that one colour's pieces run
 * together into one shape with a sharp edge.
 */
function underOf(atoms: Atom[], bonds: Bond[], labels: readonly TextItem[], opts: LayoutOptions, zoom: number): Under[] {
  const out: Under[] = [];
  const fills = Object.entries(opts.ringFills ?? {});
  // (looked up in once for every ring, not made again for each)
  const lookup = fills.length ? ringLookup(atoms, bonds) : null;
  for (const [key, color] of fills) {
    const ring = ringOfKey(atoms, bonds, key, lookup!);
    // (in the colour given, exactly - the maintainer, 2026-10-11)
    if (ring) out.push({ points: ring.map((i) => ({ x: atoms[i].x, y: atoms[i].y })), color });
  }
  if (!atoms.some((a) => a.highlight) && !bonds.some((b) => b.highlight)) return out;
  const font = toWorld(opts.fontPx, zoom, opts.units);
  const h = HIGHLIGHT_REACH * font;
  const set = labelSetOf(opts);
  for (const b of bonds) {
    if (!b.highlight || b.endpoints?.length || b.a1 === b.a2) continue;
    out.push({ points: bandOf(atoms[b.a1], atoms[b.a2], h), color: b.highlight });
  }
  const labelOf = new Map(labels.filter((t) => t.atom != null).map((t) => [t.atom!, t]));
  atoms.forEach((a, i) => {
    if (!a.highlight) return;
    const t = labelOf.get(i);
    const color = a.highlight;
    if (!t) {
      out.push({ points: roundOf(a, h), color });
      return;
    }
    // (round its label, as far past its ink as a band reaches past a bond's line, but no smaller than round a bare atom)
    const box = labelBox(t, font, set);
    const pad = 0.2 * font;
    out.push({
      points: roundedBox(a.x - Math.max(box.left + pad, h), a.y - Math.max(box.bottom + pad, h), a.x + Math.max(box.right + pad, h), a.y + Math.max(box.top + pad, h), h),
      color,
    });
  });
  return out;
}

/** `bounds` taking in what is drawn behind the drawing. */
function expandBoundsForUnder(bounds: { min: Vec2; max: Vec2 }, under: readonly Under[]): { min: Vec2; max: Vec2 } {
  if (!under.length) return bounds;
  const min = { ...bounds.min };
  const max = { ...bounds.max };
  for (const u of under)
    for (const p of u.points) {
      min.x = Math.min(min.x, p.x);
      min.y = Math.min(min.y, p.y);
      max.x = Math.max(max.x, p.x);
      max.y = Math.max(max.y, p.y);
    }
  return { min, max };
}

function toSvgPath(poly: Poly): string {
  if (!poly.points.length) return "";
  const p0 = poly.points[0];
  const segs = [`M ${p0.x} ${-p0.y}`];
  for (let i = 1; i < poly.points.length; i++) {
    const p = poly.points[i];
    segs.push(`L ${p.x} ${-p.y}`);
  }
  segs.push("Z");
  return segs.join(" ");
}

function expandBounds(
  bounds: { min: Vec2; max: Vec2 },
  pad: number
): { min: Vec2; max: Vec2 } {
  return {
    min: { x: bounds.min.x - pad, y: bounds.min.y - pad },
    max: { x: bounds.max.x + pad, y: bounds.max.y + pad },
  };
}

/**
 * What XML 1.0 does not allow in a document, at all (Characters, [2]): the
 * control characters but tab, line feed and carriage return; U+FFFE and
 * U+FFFF; and a surrogate with no other half. Written as they came - a
 * NUL from a damaged file, an escape from a PDF's words - the SVG was no
 * well-formed XML, and a picture of it was dropped from the clipboard.
 */
function xmlChars(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    // (a surrogate with its other half: a character beyond the first plane, kept)
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff) {
      out += text[i] + text[++i];
      continue;
    }
    const banned = (c < 0x20 && c !== 0x9 && c !== 0xa && c !== 0xd) || c === 0xfffe || c === 0xffff || (c >= 0xd800 && c <= 0xdfff);
    out += banned ? "\uFFFD" : text[i];
  }
  return out;
}

const XML_ESCAPES: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

/** Text as an element holds it: its markup escaped, what XML cannot hold the replacement character. */
function escapeXml(text: string): string {
  return xmlChars(String(text)).replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);
}

/**
 * A value as an attribute in double quotes holds it: escaped as text is,
 * but for an apostrophe, which a font stack quotes names in. Every value an
 * SVG is written with that is not a number goes through it - a typeface's
 * name, a colour, an image's address - as a document or the settings may
 * give any of them.
 */
export function xmlAttr(value: string): string {
  return xmlChars(String(value)).replace(/[&<>"]/g, (c) => XML_ESCAPES[c]);
}

/**
 * The CSS font stack for a typeface: itself, its nearest stand-ins, then
 * IBM Plex Sans JP for what it lacks - as the canvas draws it. IBM Plex
 * Sans, which Meno carries but a picture's reader seldom has, stands in as
 * Arial or Helvetica there, the nearest most have. A name with more than
 * letters, digits and hyphens is quoted, an apostrophe in it escaped.
 */
export function fontStack(family: string): string {
  const quote = (name: string) => (/[^A-Za-z0-9-]/.test(name) ? `'${name.replace(/[\\']/g, "\\$&")}'` : name);
  const standIn =
    family === "Arial" ? ["Helvetica"] : family === "Helvetica" ? ["Arial"] : family === "IBM Plex Sans" ? ["Arial", "Helvetica"] : [];
  return [family, ...standIn, "IBM Plex Sans JP", "sans-serif"]
    .map((name, i, all) => (i === all.length - 1 ? name : quote(name)))
    .join(", ");
}

/**
 * How a picture holds its letters: as text in typefaces it names (false), as
 * text whose letters it carries too (true; ./svgFonts), or "drawn", as shapes
 * (./svgOutlines) - for a picture that is made a bitmap, which is then whole
 * at its first drawing.
 */
export type SvgLetters = boolean | "drawn";

/** A run as an SVG writes it: where its baseline starts, y down, its size, what it is set in - as attributes say it, and the letters it is placed by - and its colour; `halo`, the ground round its letters in place of them. */
type SvgRun = { x: number; y: number; size: number; text: string; font: LabelFont; typeface: string; as?: LetterCut; color: string; halo?: boolean };

/** The paint of a run's letters, `thicker` ems further out all round where they are upright ones standing in for bold. */
function paintOf({ color, halo, size }: SvgRun, thicker = 0): string {
  const line = (ems: number) => `stroke="${xmlAttr(color)}" stroke-width="${ems * 2 * size}" stroke-linejoin="round"`;
  if (halo) return `fill="none" ${line(HALO_EMS + thicker)}`;
  return `fill="${xmlAttr(color)}" ${thicker ? line(thicker) : 'stroke="none"'}`;
}

/** A run as an SVG's `<text>`: its spaces kept, and its letters where the canvas draws them (./svgPieces) - a reader told not to kern them again by itself, where Meno knows how they are kerned. */
function svgText(run: SvgRun): string {
  const { x, y, size, text, font, as } = run;
  const [first, ...rest] = svgPieces(font, text, !!(as?.bold || as?.italic || as?.weight));
  return (
    `<text x="${x}" y="${y}"${losesSpaces(text) ? ' xml:space="preserve"' : ""}${font.places ? ' style="font-kerning:none"' : ""} ${run.typeface} ${paintOf(run)} text-anchor="start">${escapeXml(first.text)}` +
    rest.map((p) => `<tspan x="${x + p.at * size}">${escapeXml(p.text)}</tspan>`).join("") +
    `</text>`
  );
}

/** A run with its letters drawn, as the canvas draws them (./svgOutlines); one with a letter no file has, still text. */
function svgOutlined(run: SvgRun): string {
  const drawn = outlinedRun(run.font, xmlChars(run.text), run.x, run.y, run.size, run.as);
  if (!drawn) return svgText(run);
  const { d, thickened } = drawn;
  return (d ? `<path d="${d}" ${paintOf(run)} />` : "") + (thickened ? `<path d="${thickened}" ${paintOf(run, THICKENED)} />` : "");
}

/** How far a text's halo reaches out round its letters, in ems of them: as the canvas's (StereoInk3D, its outline's width). */
export const HALO_EMS = 0.12;

/** The weight a run is set in, as an SVG says it: "bold", or a weight between by its number; nothing for the typeface's regular one. */
const fontWeight = (run: PlacedRun): string => {
  const w = run.weight ?? (run.bold ? 700 : undefined);
  return w === undefined ? "" : ` font-weight="${w === 700 ? "bold" : w}"`;
};

/** A label as the canvas draws it: set by `placeLabel`, run by run. */
function svgLabel(
  t: TextItem,
  fontSize: number,
  set: LabelSet,
  fill: string,
  letters: SvgLetters,
  use?: TextUse,
): string {
  const family = set.fontFamily ?? "Arial";
  const fontFamily = xmlAttr(fontStack(family));
  let out = "";
  const runs = placeLabel(t, fontSize, set).filter((run) => !run.mark);
  // (each run in its typeface: its own, where it has one - letters of words marked so - or the label's)
  if (use) for (const run of runs) noteText(use, run.family ?? family, run, xmlChars(run.text));
  const written = (run: (typeof runs)[number], color: string, halo = false) =>
    (letters === "drawn" ? svgOutlined : svgText)({
      x: run.x, y: -run.y, size: run.size, text: run.text, font: runFont(run, set), as: { bold: isHeavy(run), italic: run.italic, weight: run.weight }, color, halo,
      typeface: `font-family="${run.family ? xmlAttr(fontStack(run.family)) : fontFamily}"` +
        ` font-size="${run.size}"${run.italic ? ' font-style="italic"' : ""}${fontWeight(run)}`,
    });
  // (a halo: a stroke round the letters, as far out round them as the canvas's outline - HALO_EMS of their size - every run's
  // first, then every run's letters, so that no halo lies over the letters of the run before it: one outline, as the canvas sets it)
  if (t.halo) for (const run of runs) out += written(run, svgColor(t.halo, "white"), true);
  // (a mark is drawn with the lines and shapes)
  for (const run of runs) out += written(run, svgColor(run.color, fill));
  return out;
}

/**
 * A drawing that holds molecules in 3D, asked to be written as a picture
 * without the image they were drawn as (`Layout.solidsImage`, or the bitmap
 * an EMF is given): a molecule in 3D is in a picture only as it was drawn,
 * never as flat marks standing in for it, and never left out of it.
 */
export class SolidsNotDrawn extends Error {
  constructor() {
    super("The molecules in 3D were not drawn, so no picture of them is made.");
    this.name = "SolidsNotDrawn";
  }
}

/** Whether `layout` holds molecules in 3D - their balls and sticks, or a measurement's lines or value's chip on them - which a picture shows only as their image. */
export function solidsHeld(layout: Pick<Layout, "solids" | "measures">): boolean {
  return !!layout.solids?.length || !!layout.measures?.some((m) => m.lines.length > 0 || m.fan.length > 0 || !!m.chip);
}

/** What `createSVG` shows of a layout: its bounds with the margin round them, in the layout's units, and the pixels to one. */
function svgView(layout: Layout, opts: LayoutOptions) {
  const zoom = layout.zoom > 0 ? layout.zoom : 1;
  const b = expandBounds(layout.bounds, opts.paddingPx / zoom);
  return { zoom, b, width: b.max.x - b.min.x, height: b.max.y - b.min.y };
}

/** The size `createSVG` says a layout's picture is, in CSS pixels, and the box of the page it shows, in the layout's units. */
export function svgSize(layout: Layout, opts: LayoutOptions): { width: number; height: number; box: { x0: number; x1: number; y0: number; y1: number } } {
  const { zoom, b, width, height } = svgView(layout, opts);
  return { width: width * zoom, height: height * zoom, box: { x0: b.min.x, x1: b.max.x, y0: b.min.y, y1: b.max.y } };
}

/**
 * The same drawing as the canvas, as SVG. Everything is written in the
 * coordinates the layout is in: a line's width and a label's font size are
 * converted out of pixels with the zoom the layout was built for, so the
 * drawing keeps its proportions at any size it is shown at. The px size the
 * layout was built for is kept as the SVG's own width and height. Its letters
 * are text, named only, unless asked for otherwise (`SvgLetters`).
 */
export function createSVG(layout: Layout, opts: LayoutOptions, letters: SvgLetters = false): string {
  if (solidsHeld(layout) && !layout.solidsImage) throw new SolidsNotDrawn();
  const { zoom, b, width, height } = svgView(layout, opts);
  const toCoord = (px: number) => px / zoom;
  const vb = `${b.min.x} ${-b.max.y} ${width} ${height}`;
  const stroke = opts.bondColor ?? "black";
  const fill = opts.labelColor ?? "black";
  const set = labelSetOf(opts);
  const strokeWidth = toWorld(opts.lineWidthPx, zoom, opts.units);
  // (the characters of the text, by typeface, for the letters the picture carries - ./svgFonts)
  const use: TextUse | undefined = letters === true ? new Map() : undefined;
  let s = "";
  s += `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"` +
    ` width="${width * zoom}" height="${height * zoom}" fill="none">`;
  const rootEnd = s.length;
  // under it all: the pictures on the page, each turned about its middle
  for (const p of layout.pictures ?? []) {
    s += `<image href="${xmlAttr(p.href)}" x="${p.x - p.w / 2}" y="${-p.y - p.h / 2}" width="${p.w}" height="${p.h}" preserveAspectRatio="none"` +
      (p.turn ? ` transform="rotate(${(-p.turn * 180) / Math.PI} ${p.x} ${-p.y})"` : "") + " />";
  }
  // over them, the shapes on the page, each filled, its line over its fill
  const curvePath = (pts: readonly Vec2[]) => {
    let d = `M${pts[0].x} ${-pts[0].y}`;
    for (let i = 1; i + 2 < pts.length; i += 3) d += `C${pts[i].x} ${-pts[i].y} ${pts[i + 1].x} ${-pts[i + 1].y} ${pts[i + 2].x} ${-pts[i + 2].y}`;
    return d + "Z";
  };
  for (const m of layout.shapes ?? []) {
    if (m.fill) s += `<path d="${m.fill.curve ? curvePath(m.fill.curve) : toSvgPath(m.fill)}" fill="${xmlAttr(svgColor(m.fill.color))}" stroke="none" />`;
    if (m.curve) s += `<path d="${curvePath(m.curve.points)}" fill="none" stroke="${xmlAttr(svgColor(m.curve.color))}" stroke-width="${m.curve.width}" stroke-linejoin="miter" stroke-miterlimit="3" />`;
    for (const l of m.lines) {
      const d = l.points.map((p, i) => `${i ? "L" : "M"} ${p.x} ${-p.y}`).join(" ") + (l.closed ? " Z" : "");
      s += `<path d="${d}" fill="none" stroke="${xmlAttr(svgColor(l.color))}" stroke-width="${l.width}" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="3" />`;
    }
  }
  // a marker's writing, over the shapes and under the drawing
  for (const k of layout.inks ?? []) if (!k.over) s += svgInk(k);
  // behind the drawing: the rings' fills and the parts' highlights
  for (const u of layout.under ?? []) {
    s += `<path d="${toSvgPath(u)}" fill="${xmlAttr(svgColor(u.color))}" stroke="none" />`;
  }
  // (a line with a round cap at each end - a hash, a dash, a short bond - drawn as one line with round ends rather
  // than a line and two discs: a disc anti-aliased apart from its line shows as a seam at a small size, a hash as
  // a little x on a screen at its own pixels - the same shape either way)
  const capKey = (x: number, y: number) => `${Math.round(x * 1e6)},${Math.round(y * 1e6)}`;
  const caps = new Map<string, number[]>();
  (layout.fills || []).forEach((c, i) => {
    const k = capKey(c.c.x, c.c.y);
    caps.set(k, [...(caps.get(k) ?? []), i]);
  });
  const capAt = (x: number, y: number, r: number, color: string | undefined) =>
    (caps.get(capKey(x, y)) ?? []).find((i) => Math.abs(layout.fills![i].r - r) < 1e-9 * Math.max(1, r) && layout.fills![i].color === color);
  const used = new Set<number>();
  const rounded = new Set<number>();
  layout.lines.forEach((l, i) => {
    const r = toCoord(l.widthPx > 0 ? l.widthPx : 1) / 2;
    const a = capAt(l.x1, l.y1, r, l.color);
    const z = capAt(l.x2, l.y2, r, l.color);
    if (a == null || z == null || a === z) return;
    rounded.add(i);
    used.add(a);
    used.add(z);
  });
  // filled join caps
  (layout.fills || []).forEach((c, i) => {
    if (used.has(i)) return;
    s += `<circle cx="${c.c.x}" cy="${-c.c
      .y}" r="${c.r}" fill="${xmlAttr(svgColor(c.color, stroke))}" stroke="none" />`;
  });
  for (const p of layout.polys) {
    s += `<path d="${toSvgPath(p)}" fill="${xmlAttr(svgColor(p.color, stroke))}" stroke="none" />`;
  }
  for (const c of layout.curves ?? []) {
    if (c.points.length < 4) continue;
    let d = `M${c.points[0].x} ${-c.points[0].y}`;
    for (let i = 1; i + 2 < c.points.length; i += 3) {
      const [p, q, r] = [c.points[i], c.points[i + 1], c.points[i + 2]];
      d += `C${p.x} ${-p.y} ${q.x} ${-q.y} ${r.x} ${-r.y}`;
    }
    s += `<path d="${d}" fill="none" stroke="${xmlAttr(svgColor(c.color, stroke))}" stroke-width="${c.width}"` +
      ` stroke-linecap="${c.round ? "round" : "butt"}" stroke-linejoin="round" />`;
  }
  for (const c of layout.circles || []) {
    const width = strokeWidth * (c.times ?? 1);
    if (c.arc) {
      const [start, ...on] = arcCurve(c).map((p) => `${p.x} ${-p.y}`);
      s += `<path d="M${start}${on.map((p, i) => `${i % 3 ? " " : "C"}${p}`).join("")}" fill="none" stroke="${xmlAttr(svgColor(c.color, stroke))}" stroke-width="${width}" />`;
      continue;
    }
    s +=
      c.squash != null && c.squash < 1
        ? `<ellipse cx="${c.c.x}" cy="${-c.c.y}" rx="${c.r}" ry="${c.r * c.squash}"` +
          ` transform="rotate(${(-(c.angle ?? 0) * 180) / Math.PI} ${c.c.x} ${-c.c.y})"` +
          ` fill="none" stroke="${xmlAttr(svgColor(c.color, stroke))}" stroke-width="${width}" />`
        : `<circle cx="${c.c.x}" cy="${-c.c.y}" r="${c.r}" fill="none" stroke="${xmlAttr(svgColor(c.color, stroke))}" stroke-width="${width}" />`;
  }
  layout.lines.forEach((l, i) => {
    const w = toCoord(l.widthPx > 0 ? l.widthPx : 1);
    s += `<line x1="${l.x1}" y1="${-l.y1}" x2="${l.x2}" y2="${-l.y2}"` +
      ` stroke="${xmlAttr(svgColor(l.color, stroke))}" stroke-width="${w}" stroke-linecap="${rounded.has(i) ? "round" : "butt"}"` +
      ` stroke-linejoin="miter" stroke-miterlimit="2" />`;
  });
  for (const t of layout.texts) {
    s += svgLabel(t, textSize(t, opts, zoom), t.family ? inTypeface(set, t.family) : set, svgColor(t.color, fill), letters, use);
  }
  const img = layout.solidsImage;
  // (an image with no href: the molecules are drawn under the SVG, not in it - a copy's picture lays what is over them on its own canvas)
  if (img?.href) {
    s += `<image href="${xmlAttr(img.href)}" x="${img.bounds.min.x}" y="${-img.bounds.max.y}"` +
      ` width="${img.bounds.max.x - img.bounds.min.x}" height="${img.bounds.max.y - img.bounds.min.y}" preserveAspectRatio="none" />`;
  }
  // (R, S, E and Z on them, over them)
  for (const t of layout.solidsTexts ?? []) {
    s += svgLabel(t, textSize(t, opts, zoom), t.family ? inTypeface(set, t.family) : set, svgColor(t.color, fill), letters, use);
  }
  // (their measurements' lines and fans are in the molecules' image, in
  // depth among the atoms, and their values' chips over them: only what is
  // said over a molecule is written over it)
  for (const m of layout.measures ?? []) if (!m.chip) s += svgMeasure(m, set.fontFamily, letters, use);
  // a pen's writing, over everything
  for (const k of layout.inks ?? []) if (k.over) s += svgInk(k);
  s += `</svg>`;
  // (the letters it carries, first, where a reader meets them before the text that is set in them)
  return use ? s.slice(0, rootEnd) + embeddedFonts(use) + s.slice(rootEnd) : s;
}

/** A stroke written by hand, as SVG: its outline, filled - see-through where it is a marker's. */
function svgInk(k: InkMark): string {
  return `<path d="${toSvgPath(k)}" fill="${xmlAttr(svgColor(k.color))}"${k.opacity != null && k.opacity < 1 ? ` fill-opacity="${k.opacity}"` : ""} stroke="none" />`;
}

/** A part's colour as an SVG attribute takes it: a #rrggbb colour as it is, anything else as `otherwise`. */
function svgColor(css: string | undefined, otherwise = "black"): string {
  return css && /^#[0-9a-f]{6}$/i.test(css) ? css : otherwise;
}

/** A measurement's value as an SVG writes it, on its white ground. */
function svgMeasure(m: MeasureMark, family: string | undefined, letters: SvgLetters, use?: TextUse): string {
  const box = measureLabelBox(m, family);
  if (use) noteText(use, family ?? "Arial", {}, xmlChars(m.text));
  return (
    `<rect x="${box.min.x}" y="${-box.max.y}" width="${box.max.x - box.min.x}" height="${box.max.y - box.min.y}"` +
    ` rx="${(box.max.y - box.min.y) / 2}" fill="white" fill-opacity="0.9" stroke="none" />` +
    (letters === "drawn" ? svgOutlined : svgText)({
      x: box.baseline.x, y: -box.baseline.y, size: m.size, text: m.text, font: labelFont(family), color: m.color,
      typeface: `font-family="${xmlAttr(fontStack(family ?? "Arial"))}" font-size="${m.size}"`,
    })
  );
}

/** How far molecules in 3D reach on the page, drawn as their marks are; null with none. */
export function solidsBounds(marks: readonly SolidMark[]): { min: Vec2; max: Vec2 } | null {
  if (!marks.length) return null;
  const min = { x: Infinity, y: Infinity };
  const max = { x: -Infinity, y: -Infinity };
  const take = (x: number, y: number, r: number) => {
    min.x = Math.min(min.x, x - r);
    min.y = Math.min(min.y, y - r);
    max.x = Math.max(max.x, x + r);
    max.y = Math.max(max.y, y + r);
  };
  for (const m of marks) {
    if (m.kind === "ball") take(m.c.x, m.c.y, m.r);
    else {
      take(m.a.x, m.a.y, m.width / 2);
      take(m.b.x, m.b.y, m.width / 2);
    }
  }
  return { min, max };
}
