import { TABLE_LINES, type TableLines } from "../../../lib/chem/tableWords";
import { ATOM_ORBITALS, BOND_ORBITALS, ORBITAL_SIZES, type OrbitalForm } from "../../../lib/chem/orbitals";
import { orbitalLetter } from "./utils/orbitals";
import type { ArrowKind, ArrowLonger, ArrowWeight } from "../../../lib/chem/reactionArrow";
import { SHAPE_WIDTHS_PT } from "../../../lib/chem/shapes";
import type { LabelSide } from "../../../lib/layout/names";
import { WORDS_SIZE_CHIPS, WORDS_SPACINGS } from "../../../lib/chem/captions";
import { LABEL_TYPEFACES } from "../../../lib/chem/styleFields";
import { shortcutLabel } from "../../../lib/doc/shortcuts";
import type { ChoiceOption, ChoiceSet } from "./MenuChoice";
import { LABEL_SIDE_NAMES } from "./utils/labelSide";
import { MAGNIFICATIONS, magnificationText } from "./utils/magnified";
import { faceFor, spacingFor } from "./utils/wordsFont";
import type { Paper, StepMotion } from "./store/types";
import { COLUMN_CHOICES, PAPER_CHOICES, isColumn, paperName, samePaper } from "./presenting/printFrames";
import { MORPH_INTO, MOTIONS_OFFERED, MOTION_SAID } from "./presenting/slideSteps";
import type { LineUpWay } from "./utils/lineUp";

// Each set of choices of which one is on, in a right-click menu, as one row (MenuChoice): what the thing has now, and each
// choice setting that and nothing else (docs/EDITOR-2D.md, *What a right-click gives*).

/** The choice the thing has now, said: the option on - or, none on, `otherwise`. */
export function nowOf(options: readonly ChoiceOption[], otherwise: string): string {
  return options.find((o) => o.on)?.name ?? otherwise;
}

/** A number as a menu says it: to two places, no trailing zeros. */
const ROUND = (v: number) => String(Math.round(v * 100) / 100);

/** A reaction arrow's: what it is, its heads - one or two; an equilibrium's half or full; none to choose for a retrosynthetic or a dipole arrow - which of an equilibrium's lines is the longer, and how heavy its line is. */
export function arrowChoices(arrow: {
  /** Several heads, by branches: of a reaction arrow's kind, with a head at each point - neither chosen. */
  branched?: boolean;
  kind: ArrowKind | null;
  setKind: (kind: ArrowKind | null) => void;
  heads: 1 | 2;
  setHeads: (heads: 1 | 2) => void;
  full: boolean;
  setFull: (full: boolean) => void;
  longer: ArrowLonger | "even";
  setLonger: (longer: ArrowLonger | "even") => void;
  weight: ArrowWeight | "regular";
  setWeight: (weight: ArrowWeight | "regular") => void;
}): ChoiceSet[] {
  const kinds = (
    [
      [null, "Reaction arrow"],
      ["equilibrium", "Equilibrium"],
      ["retrosynthetic", "Retrosynthetic"],
      ["noReaction", "No reaction"],
      ["dipole", "Dipole"],
    ] as const
  ).map(([k, name]) => ({ name, on: arrow.kind === k, pick: () => arrow.setKind(k) }));
  const heads =
    arrow.kind === "equilibrium"
      ? [
          { name: "Half", on: !arrow.full, pick: () => arrow.setFull(false) },
          { name: "Full", on: arrow.full, pick: () => arrow.setFull(true) },
        ]
      : arrow.kind === "retrosynthetic" || arrow.kind === "dipole"
        ? []
        : [
            { name: "At the end", on: arrow.heads === 1, pick: () => arrow.setHeads(1) },
            { name: "At both ends", on: arrow.heads === 2, pick: () => arrow.setHeads(2) },
          ];
  const lengths =
    arrow.kind === "equilibrium"
      ? (
          [
            ["even", "Even"],
            ["forward", "Forward longer"],
            ["backward", "Backward longer"],
          ] as const
        ).map(([l, name]) => ({ name, on: arrow.longer === l, pick: () => arrow.setLonger(l) }))
      : [];
  const weights = (
    [
      ["thin", "Thin"],
      ["regular", "Regular"],
      ["thick", "Thick"],
    ] as const
  ).map(([w, name]) => ({ name, on: arrow.weight === w, pick: () => arrow.setWeight(w) }));
  return [
    ...(arrow.branched ? [] : [{ name: "Kind", now: nowOf(kinds, "Reaction arrow"), options: kinds }]),
    ...(heads.length && !arrow.branched ? [{ name: "Heads", now: nowOf(heads, ""), options: heads }] : []),
    ...(lengths.length ? [{ name: "Lengths", now: nowOf(lengths, "Even"), options: lengths }] : []),
    { name: "Line", now: nowOf(weights, "Regular"), options: weights },
  ];
}

/** An arrow between atoms': at which ends it has heads, and how they are drawn. */
export function linkChoices(link: {
  heads: readonly [boolean, boolean];
  setHeads: (heads: readonly [boolean, boolean]) => void;
  filled: boolean;
  setFilled: (filled: boolean) => void;
}): ChoiceSet[] {
  const [first, second] = link.heads;
  const ends = (
    [
      [[true, true], "At both ends"],
      [[true, false], "At the first end"],
      [[false, true], "At the second end"],
      [[false, false], "None"],
    ] as const
  ).map(([h, name]) => ({ name, on: h[0] === first && h[1] === second, pick: () => link.setHeads(h) }));
  const look = [
    { name: "Open", on: !link.filled, pick: () => link.setFilled(false) },
    { name: "Filled", on: link.filled, pick: () => link.setFilled(true) },
  ];
  return [
    { name: "Heads", now: nowOf(ends, ""), options: ends },
    { name: "Head", now: nowOf(look, ""), options: look },
  ];
}

/** What an orbital right-clicked is and how large it is drawn (docs/EDITOR-2D.md, *Orbital lobes*): an atom's one of the atom's, a bond's one of the bond's. */
export function orbitalChoices(orbital: { form: OrbitalForm | null; setForm: (form: OrbitalForm) => void; onBond: boolean; size: number | null; setSize: (size: number) => void }): ChoiceSet[] {
  const forms = (orbital.onBond ? BOND_ORBITALS : ATOM_ORBITALS).map((f) => ({ name: orbitalLetter(f), on: f === orbital.form, pick: () => orbital.setForm(f) }));
  const sizes = (
    [
      ["Small", ORBITAL_SIZES.small],
      ["Regular", ORBITAL_SIZES.regular],
      ["Large", ORBITAL_SIZES.large],
    ] as const
  ).map(([name, k]) => ({ name, on: orbital.size != null && Math.abs(orbital.size - k) < 1e-3, pick: () => orbital.setSize(k) }));
  return [
    { name: "Orbital", now: nowOf(forms, ""), options: forms },
    { name: "Size", now: nowOf(sizes, orbital.size == null ? "" : `${Math.round(orbital.size * 100)} %`), options: sizes },
  ];
}

/** An electron-pushing arrow from an atom with a negative charge: whether it leaves from the charge's mark or from a lone pair. */
export function pushSourceChoice(source: { fromPair: boolean; set: (fromPair: boolean) => void }): ChoiceSet {
  const options = [
    { name: "The charge", on: !source.fromPair, pick: () => source.set(false) },
    { name: "A lone pair", on: source.fromPair, pick: () => source.set(true) },
  ];
  return { name: "From", now: nowOf(options, ""), options };
}

type Align = "left" | "center" | "right" | "justify";

/** How words' lines lie; `cells`, a table's cells, which are spread to no edges. */
export function alignChoice(align: { now: Align; cells?: boolean; set: (align: Align) => void }): ChoiceSet {
  const options = (
    [
      ["left", "Left"],
      ["center", "Centre"],
      ["right", "Right"],
      ...(align.cells ? [] : ([["justify", "Justify"]] as const)),
    ] as const
  ).map(([a, name]) => ({ name, on: align.now === a, pick: () => align.set(a) }));
  return { name: "Align", now: nowOf(options, ""), options };
}

/** The lines a table is drawn with (lib/chem/tableWords): over it, under its head and at its foot; round every cell; none. */
export function tableLinesChoice(table: { now: TableLines; set: (lines: TableLines) => void }): ChoiceSet {
  const names: Record<TableLines, string> = { three: "Three", all: "All", none: "None" };
  const options = TABLE_LINES.map((l) => ({ name: names[l], on: table.now === l, pick: () => table.set(l) }));
  return { name: "Lines", now: nowOf(options, ""), options };
}

/** A table's rows and columns put in beside the cell right-clicked, or that cell's taken away (utils/tableMenu), and the table copied as text: none is on, each pressed does so. */
export function tableChoice(changes: readonly { name: string; run: () => void }[]): ChoiceSet {
  return { name: "Table", now: "", options: changes.map((c) => ({ name: c.name, on: false, pick: c.run })) };
}

/** A shape's line: as wide as the drawing's bonds, or a width of its own in points. */
export function shapeLineChoice(shape: { width: number | null; onWidth: (width: number | null) => void }): ChoiceSet {
  const options = [
    { name: "As bonds", on: shape.width == null, pick: () => shape.onWidth(null) },
    ...SHAPE_WIDTHS_PT.map((w) => ({ name: `${w} pt`, on: shape.width === w, pick: () => shape.onWidth(w) })),
  ];
  return { name: "Line", now: nowOf(options, shape.width == null ? "As bonds" : `${shape.width} pt`), options };
}

/** The two forms of brackets, a shape's and a repeat unit's alike. */
export function bracketFormChoice(brackets: { round: boolean; onRound: (round: boolean) => void }): ChoiceSet {
  const options = [
    { name: "Square", on: !brackets.round, pick: () => brackets.onRound(false) },
    { name: "Round", on: brackets.round, pick: () => brackets.onRound(true) },
  ];
  return { name: "Form", now: nowOf(options, ""), options };
}

/**
 * What stands at the upper right of brackets (docs/PRESENTING.md, *Brackets*): the charge of what is inside where it has one, as it
 * comes by itself; a double dagger; nothing; the word written there; or another, written in place (`onWrite`).
 */
export function bracketWordChoice(corner: { word: string | null; own: string; set: (word: string | null) => void; onWrite: () => void }): ChoiceSet {
  const { word, own, set } = corner;
  const now = word ?? own;
  const nothing = own ? "" : null;
  const options = [
    ...(own ? [{ name: own, on: now === own, pick: () => set(null) }] : []),
    { name: "\u2021", on: now === "\u2021", pick: () => set("\u2021") },
    { name: "Nothing", on: now === "", pick: () => set(nothing) },
    ...(now !== "" && now !== own && now !== "\u2021" ? [{ name: now, on: true, pick: () => {} }] : []),
    { name: "Write\u2026", on: false, pick: corner.onWrite },
  ];
  return { name: "At the corner", now: nowOf(options, ""), options };
}

/** The gaps a cycle's arrows can keep from what is on it, in bonds, as its menu offers them. */
export const CYCLE_GAPS: readonly (readonly [number, string])[] = [
  [0.25, "Close"],
  [0.5, "A little apart"],
  [0.75, "Apart"],
  [1, "Well apart"],
];

/** How far a catalytic cycle's arrows stop short of what is on it. */
export function cycleGapChoice(cycle: { gap: number; setGap: (gap: number) => void }): ChoiceSet {
  const options = CYCLE_GAPS.map(([gap, name]) => ({ name, on: Math.abs(cycle.gap - gap) < 1e-6, pick: () => cycle.setGap(gap) }));
  return { name: "Arrows", now: nowOf(options, ""), options };
}

/** What superposed structures are told apart by, besides the first of them, which is as it is by itself (docs/WORKSPACE.md, *Superposition*): each its own colour, or all but the first paler. */
export function toldApartChoice(superposition: { pale: boolean; onPale: (pale: boolean) => void }): ChoiceSet {
  const options = [
    { name: "Colour", on: !superposition.pale, pick: () => superposition.onPale(false) },
    { name: "Paleness", on: superposition.pale, pick: () => superposition.onPale(true) },
  ];
  return { name: "Told apart by", now: nowOf(options, ""), options };
}

/** How large what was right-clicked is shown, its true size among the choices (docs/WORKSPACE.md, *Magnified display*). */
export function magnifyChoice(magnify: { now: number; set: (k: number) => void }): ChoiceSet {
  const options = [...MAGNIFICATIONS, 1]
    .sort((a, b) => a - b)
    .map((k) => ({ name: magnificationText(k), on: Math.abs(magnify.now - k) < 1e-6, pick: () => magnify.set(k) }));
  return { name: "Magnification", now: magnificationText(magnify.now), options };
}

/** The side an atom's label runs to: Automatic, or one of the sides it can be drawn to. */
export function labelSideChoice(labelSide: { now: LabelSide | null; sides: readonly LabelSide[]; set: (side: LabelSide | null) => void }): ChoiceSet {
  const options = [null, ...labelSide.sides].map((side) => ({
    name: side ? LABEL_SIDE_NAMES[side] : "Automatic",
    on: labelSide.now === side,
    pick: () => labelSide.set(side),
  }));
  return { name: "Label side", now: nowOf(options, "Automatic"), options };
}

/** How heavy the labels right-clicked are set (docs/EDITOR-2D.md, *Label weight*): regular or bold, as their typeface is made. */
export function labelWeightChoice(labels: { bold: boolean | null; names: [string, string]; set: (bold: boolean) => void }): ChoiceSet {
  const options = [
    { name: labels.names[0], on: labels.bold === false, pick: () => labels.set(false) },
    { name: labels.names[1], on: labels.bold === true, pick: () => labels.set(true), keys: shortcutLabel("B") },
  ];
  return { name: "Label weight", now: nowOf(options, "Mixed"), options };
}

/**
 * Where the bond right-clicked crosses another: in front of it, behind it - the bond behind drawn with a gap - or neither said,
 * no gap. The one that holds chosen again takes the mark away: so "No gap" is that.
 */
export function crossingChoice(crossing: { front: boolean; behind: boolean; onFront: () => void; onBehind: () => void }): ChoiceSet {
  const none = () => (crossing.front ? crossing.onFront() : crossing.behind ? crossing.onBehind() : undefined);
  const options = [
    { name: "In front", on: crossing.front, pick: crossing.onFront },
    { name: "Behind", on: crossing.behind, pick: crossing.onBehind },
    { name: "No gap", on: !crossing.front && !crossing.behind, pick: none },
  ];
  return { name: "Crossing", now: nowOf(options, "No gap"), options };
}

/** The kind of atom number shown on molecules in 3D, where they show numbers and could show another kind. */
export function numberKindChoice(kinds: readonly { name: string; checked: boolean; run: () => void }[]): ChoiceSet {
  const options = kinds.map((k) => ({ name: k.name, on: k.checked, pick: k.run }));
  return { name: "Numbers", now: nowOf(options, "Mixed"), options };
}

/**
 * Words' size, line spacing and typeface as sets of choices (docs/EDITOR-2D.md, *Text*): their size in points - 8, 10, 12, 14,
 * 18 or 24, or one typed - how far apart their lines are - 1, 1.15, 1.5 or 2, or one typed - and their typeface: the drawing's,
 * those the journals' styles use, or one on this computer found by name. Each says what the words have now.
 */
export function wordsFontChoices(words: {
  /** Their size, in points: their own, or the labels'. */
  pt: number;
  /** Their line spacing: 1, single. */
  lines: number;
  /** Their own typeface; null, the drawing's. */
  family: string | null;
  /** The drawing's typeface. */
  drawing: string;
  onSize: (pt: number) => void;
  onLines: (lines: number | null) => void;
  onFont: (family: string | null) => void;
}): ChoiceSet[] {
  const sizes = WORDS_SIZE_CHIPS.map((v) => ({ name: `${v} pt`, on: Math.abs(words.pt - v) < 1e-6, pick: () => words.onSize(v) }));
  const spacings = WORDS_SPACINGS.map((v) => ({ name: ROUND(v), on: Math.abs(words.lines - v) < 1e-6, pick: () => words.onLines(spacingFor(v)) }));
  const face = words.family ?? words.drawing;
  // (the drawing's first: picked, the words follow the drawing's typeface again)
  const faces = [words.drawing, ...LABEL_TYPEFACES.filter((f) => f !== words.drawing)].map((f) => ({
    name: f,
    on: f === face,
    pick: () => words.onFont(faceFor(f, words.drawing)),
    face: f,
  }));
  return [
    { name: "Size", now: nowOf(sizes, `${ROUND(words.pt)} pt`), options: sizes },
    { name: "Line spacing", now: nowOf(spacings, ROUND(words.lines)), options: spacings },
    { name: "Typeface", now: face, options: faces },
  ];
}

/** A slide's shape: 16:9, as it is made, or 4:3 (docs/PRESENTING.md, *Slides on the page*). */
export function slideShapeChoice(slide: { standard: boolean; onShape: () => void }): ChoiceSet {
  const options = [
    { name: "16:9", on: !slide.standard, pick: slide.onShape },
    { name: "4:3", on: slide.standard, pick: slide.onShape },
  ];
  return { name: "Shape", now: slide.standard ? "4:3" : "16:9", options };
}

/** A step of its slide made for what is selected (docs/PRESENTING.md, *Steps*): what it does, one of those a talk can do - and, where it can (`onMorph`), becoming something else. None is on: each pressed makes one more. */
export function stepChoice(onStep: (motion: StepMotion) => void, onMorph?: () => void): ChoiceSet {
  const options = MOTIONS_OFFERED.map((m) => ({ name: MOTION_SAID[m], on: false, pick: () => onStep(m) }));
  return { name: "Add a step", now: "", options: [...options, ...(onMorph ? [{ name: MORPH_INTO, on: false, pick: onMorph }] : [])] };
}

/**
 * A print frame's paper (docs/PRESENTING.md, *Print frames*): A4 or Letter, standing or on its side - one row, the four easing
 * open under it, the paper it has now said in it.
 */
export function paperChoice(frame: { paper: Paper; onPaper: (paper: Paper) => void }): ChoiceSet {
  const options = PAPER_CHOICES.map((p) => ({ name: paperName(p), on: samePaper(p, frame.paper), pick: () => frame.onPaper(p) }));
  return { name: "Paper", now: isColumn(frame.paper) ? "" : paperName(frame.paper), options };
}

/** A print frame as a journal's column (docs/PRESENTING.md, *A column*): one row, its widths easing open under it - a single and a double column, and the one typed that it has - and the width it has now said in it; nothing, where it is a paper. */
export function columnChoice(frame: { paper: Paper; onPaper: (paper: Paper) => void }): ChoiceSet {
  const typed = isColumn(frame.paper) && !COLUMN_CHOICES.some((c) => samePaper(c, frame.paper)) ? [frame.paper] : [];
  const options = [...COLUMN_CHOICES, ...typed].map((c) => ({ name: paperName(c), on: samePaper(c, frame.paper), pick: () => frame.onPaper(c) }));
  return { name: "Column", now: isColumn(frame.paper) ? paperName(frame.paper) : "", options };
}

/** Each way things line up, as the menu says it: by their edges or their middles, not the words' lines *Align* sets. */
const LINE_UP_NAMES: Record<LineUpWay, string> = {
  left: "Left edges",
  centre: "Centres",
  right: "Right edges",
  top: "Top edges",
  middle: "Middles",
  bottom: "Bottom edges",
  across: "Equal gaps across",
  down: "Equal gaps down",
};

/**
 * What is selected lined up with each other (docs/EDITOR-2D.md, *Lining up*): the first way it is lined up now is said, with its gaps
 * where they are equal too - nothing, where it is not. Each way it is lined up already is on, and picks nothing.
 */
export function lineUpChoice(lineUp: { ways: readonly { way: LineUpWay; on: boolean }[]; set: (way: LineUpWay) => void }): ChoiceSet {
  const options = lineUp.ways.map(({ way, on }) => ({ name: LINE_UP_NAMES[way], on, pick: () => lineUp.set(way) }));
  const on = lineUp.ways.filter((w) => w.on).map((w) => w.way);
  const gaps = on.find((w) => w === "across" || w === "down");
  const line = on.find((w) => w !== "across" && w !== "down");
  return { name: "Line up", now: line ? `${LINE_UP_NAMES[line]}${gaps ? ", equal gaps" : ""}` : gaps ? LINE_UP_NAMES[gaps] : "", options };
}
