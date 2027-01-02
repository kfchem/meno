import type { NamesOfDrawn } from "./chem/namesOfDrawn";
import type { NameRows } from "./nameRows";
import NamesRow, { NoteComing } from "./NamesRow";
import { useNameOfDrawn } from "./useNameOfDrawn";
import type { TableLines } from "../../../lib/chem/tableWords";
import { ofPart, useOffered, usePageUse, type OfPart, type PagePart } from "./pageParts";
import type { ArrowKind, ArrowLonger, ArrowWeight } from "../../../lib/chem/reactionArrow";
import { compoundNumberTyped } from "../../../lib/chem/reactionScheme";
import { AnimatePresence, motion } from "motion/react";
import { heardAt, usePage } from "../../page";
import { RISE } from "../../theme/motion";
import { useLeaving } from "../../theme/leaving";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CheckIcon } from "@heroicons/react/24/outline";
import { BOND_ICONS, bondIconAsLying, MENU_ICONS } from "./menuIcons";
import type { MenuOf, MenuScope } from "./utils/menuScope";
import { offeredWithRules, withRules } from "./menuRules";
import { ICONS_WIDEST, MENU_ICON, iconLines, iconsWidth, oneLineWidth } from "./menuIconLines";
import { BOND_KIND_KEYS, BOND_KIND_NAMES, COMMON_BOND_KINDS, OTHER_BOND_KINDS, type BondKindName } from "./utils/bondKinds";
import { swallowPress } from "./utils/press";
import type { OrbitalForm } from "../../../lib/chem/orbitals";
import { orbitalName } from "./utils/orbitals";
import ScrollRail from "../../controls/ScrollRail";
import { askedFocus, takesSaid } from "../../controls/number";
import Takes from "../../controls/Takes";
import MenuChoice, { ChoicesEasing, ChoicesOpen, type ChoiceSet } from "./MenuChoice";
import { EASING_BOX } from "./choicesOpen";
import CleanUpWithOptions, { CLEAN_UP_WITH_OPTIONS } from "./CleanUpWithOptions";
import type { CleanUpOptions, CleanUpRow } from "../../../lib/chem/cleanUpOptions";
import { TypedWidth } from "./ExportSize";
import { readWidth } from "../../../lib/picture/askedWidth";
import { COLUMN_LEAST, COLUMN_MOST, isColumn } from "./presenting/printFrames";
import { alignChoice, arrowChoices, bracketFormChoice, bracketWordChoice, columnChoice, crossingChoice, cycleGapChoice, labelSideChoice, labelWeightChoice, linkChoices, lineUpChoice, magnifyChoice, numberKindChoice, orbitalChoices, paperChoice, pushSourceChoice, shapeLineChoice, slideShapeChoice, stepChoice, tableChoice, tableLinesChoice, toldApartChoice } from "./menuChoices";
import type { LabelSide } from "../../../lib/layout/names";
import type { LineUpWay } from "./utils/lineUp";
import { arrowMovesMenu, enterGives, wheelClosesMenu } from "./utils/menuKeys";
import { copying, writeClipboard } from "../../../lib/clipboard";
import type { ChipCopy, CopyLine, Paper, StepMotion } from "./store/types";
import type { PdfLink } from "../../../lib/pdf/reader";
import { MENU_MARGIN, MENU_OFF } from "./menuAt";
import { useMenuAt, type MenuAnchor } from "./useMenuAt";
import { useIdentitiesAnswered } from "./chem/identityOff";
import { useHost } from "../../../lib/page/host";

/** `text` put on the clipboard as words (a chip's Copy). */
const copyText = (text: string) => copying(() => writeClipboard([{ flavor: "text", text }])).catch(() => {});

/**
 * What was right-clicked, where in the canvas the menu opens, and how big
 * the canvas is, so that the menu stays inside it.
 */
export type MenuTarget = {
  /**
   * The atom, bond, reaction arrow or "+" right-clicked, or a molecule in 3D
   * or a measurement on one; null, when it was nothing.
   */
  kind: "atom" | "bond" | "arrow" | "plus" | "caption" | "pdf" | "picture" | "text" | "molecule3d" | "measure3d" | "chip" | "set" | "step" | "wire" | "push" | "ring" | "slide" | "shape" | "unit" | "ink" | "cycle" | "conversation" | null;
  /** Its id: for a measurement, its molecule's; for a ring, one of its atoms'. */
  id: number | null;
  /** A ring right-clicked inside: its key (utils/rings). */
  ring?: string;
  /** A measurement's own id. */
  measure?: number;
  /** A molecule's frames chip's: what its Copy items put on the clipboard. */
  copy?: ChipCopy;
  /** A chip of a structure's properties or of a molecule in 3D: it hidden; unset on any other chip, and on a page only looked at. */
  onHideChip?: () => void;
  /** A chip of a structure's properties: which of `lines` is the row under the pointer (-1, none), and what all of it copies. */
  properties?: { at: number; all: string };
  /** A step's: what its card says that its menu copies, each an item of its own. */
  lines?: CopyLine[];
  /** A PDF right-clicked on a link in it, on the page or in the column: the link, which its menu alone follows. */
  link?: PdfLink;
  /** Asked for in the column: it stands over it, by the pointer (useMenuAt). */
  overColumn?: boolean;
  /** A molecule in 3D's atom under the pointer as it was right-clicked, by index: which of its ligands the menu is about. */
  atom?: number;
  /** A molecule in 3D's bond under the pointer as it was right-clicked, by index (no atom under it). */
  bond?: number;
  /**
   * A molecule in 3D right-clicked on an atom or a bond: the menu of the atoms and bonds selected in it (store `chosen3d`), their
   * own rows alone - nothing of the molecule's, which is not selected (`selection` none).
   */
  parts3d?: true;
  /** The atoms selected in it as that menu opened, by index: what its *Select* row goes from, whatever has been picked in it since (utils/selectRow). */
  atoms3d?: number[];
  /**
   * Whether there is a selection, and whether the menu is its: right-clicked
   * on something selected, or on nothing.
   */
  selection: "none" | "elsewhere" | "here";
  /** Whether the selection has any of the drawing in it, not molecules in 3D alone; so unless false. */
  drawing?: boolean;
  /** Where in the drawing it was opened: where a paste from it goes. */
  at: { x: number; y: number };
  x: number;
  y: number;
  within: { width: number; height: number };
};

/** What setting a measurement of two, three or four atoms is called. */
const SET_NAME = ["", "", "Set distance…", "Set angle…", "Set torsion angle…"];

const MAC =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/**
 * The least width the menu takes. It grows past that to fit its longest item on one line:
 * a shortcut is written out on Windows (Ctrl+Shift+K) where a Mac has three
 * symbols, and an item that wrapped would spill into the one below it.
 */
const WIDTH = 240;
/** Each icon's square along the top, as Quick Add's are, in px. */
const ROW = MENU_ICON;
/** The margin either side of the icons, in px (`px-1`). */
const ICONS_PAD = 4;
/** The menu's border and the room above and under its rows, together. */
const FRAME = 10;
/** How a row comes into the menu or leaves it while it is open: as a set of choices eases open. */
const ROW_EASE = { duration: 0.18, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] };

/** What the clipboard's items in the menu do. */
export type MenuClipboard = {
  onCut: () => void;
  onCopy: () => void;
  onCopySmiles: () => void;
  /** The structures' names copied, one a line - or `name`, one of those their one structure has; and those names, or why there are none, asked as the menu opens (./useNameOfDrawn). */
  onCopyName?: (name?: string) => void;
  nameOf?: (signal: AbortSignal) => Promise<NamesOfDrawn>;
  onPaste: () => void;
  onSelectAll: () => void;
};

/**
 * One thing the menu does: with an icon, along its top (`del`, Delete, at
 * the right end of them); without, in the list under them, a rule above it
 * where `divider` says.
 */
// (`choice`: a set of choices of which one is on, the row it is - MenuChoice - its `run` unused; `more`, what its open row holds
//  after the choices; `own`, a row that draws itself and does what it does - CleanUpWithOptions - its `run` unused)
// (`part`: the part of the page it is of, where that is not its menu's - ./pageParts)
type Item = Partial<OfPart> & { name: string; keys: string; run: () => void; note?: string; tip?: string; divider?: boolean; checked?: boolean; icon?: ReactNode; del?: boolean; disabled?: boolean; press?: (e: React.PointerEvent) => void; compact?: boolean; keep?: boolean; after?: ReactNode; choice?: ChoiceSet; more?: (shut: () => void) => ReactNode; own?: ReactNode };

/** An item as the menu lists it, its part said. */
type Entry = Item & OfPart;
/** `items` as listed: each that says no part of its own of `part`. */
const entriesOf = (part: OfPart["part"], items: readonly Item[]): Entry[] => ofPart(part, items);
/** What a reaction written in 3D is of: made in 3D, and a file. */
const WRITTEN_IN_3D: OfPart["part"] = ["molecules", "files"];

/** The part of the page each menu is of, by what it is on: what its items are of that say no other. */
const MENU_PART: Record<NonNullable<MenuTarget["kind"]> | "page", PagePart> = {
  page: "drawing",
  atom: "drawing",
  bond: "drawing",
  ring: "drawing",
  arrow: "drawing",
  plus: "drawing",
  push: "drawing",
  cycle: "drawing",
  caption: "drawing",
  shape: "drawing",
  unit: "drawing",
  ink: "drawing",
  molecule3d: "molecules",
  measure3d: "molecules",
  chip: "molecules",
  picture: "pictures",
  text: "texts",
  pdf: "pdfs",
  slide: "slides",
  set: "steps",
  step: "steps",
  wire: "steps",
  conversation: "conversations",
};

/** A set of choices as a menu's item: one row, named as the set is. */
const choiceItem = (set: ChoiceSet, extra?: Partial<Item>): Item => ({ name: set.name, keys: "", run: () => {}, keep: true, choice: set, ...extra });

/** What the workspace does as a whole, offered on empty space: a rule above it where `divider` says. */
/** A command of the canvas's menu - with a note under it, where it says what pressing it drops. */
export type CanvasCommand = OfPart & { name: string; keys: string; run: () => void; divider?: boolean; note?: string };

/** What a superposition's menu does (docs/WORKSPACE.md, *Superposition*): what its structures are told apart by, and taking it apart. */
export type MenuSuperposition = { pale: boolean; onPale: (pale: boolean) => void; onSeparate: () => void };

/** What can be done to a molecule in 3D from the menu. */
export type MenuMolecule3D = {
  /**
   * Its other look - the 3D style's secondary, or back to its primary - one
   * step away: that style's name, whether it draws balls and sticks or
   * space-filling (its icon), and the switch.
   */
  otherLook: { name: string; atoms: "balls" | "space"; run: () => void };
  /** How many atoms what is selected of it measures: two, three or four make a measurement. */
  chosen: number;
  onMeasure: () => void;
  /** Two atoms of it selected: marks them as joined by a forming bond - or, marked so (`on`), takes the mark off. */
  forming?: { on: boolean; run: () => void };
  /** What is selected of it measured and its value opened to be typed, to set it; unset, where it cannot be set (a torsion angle about a ring's bond). */
  onSetChosen?: () => void;
  /** Turned back to face as its file has it. */
  onResetTurn: () => void;
  /** Turned once round about the screen's up, and back as it was - with the others selected with it, each about its own centre. */
  onTurnOnce: () => void;
  /** It alone, cut or copied; on the menu of atoms selected in it, those. */
  onCut: () => void;
  onCopy: () => void;
  /** The atoms selected in it are cut, copied and deleted by themselves, on their menu: a PDB entry's (utils/menuOn3d `partsTaken`). */
  taken?: boolean;
  /** Turned to lie as the drawing it was made from does; unset, where it was made from none there is. */
  onTurnLikeDrawing?: () => void;
  /** Made again from its drawing, which has changed since; unset, where it has not. */
  onRemake?: () => void;
  /** Drawn as a formula beside it, by Meno's engine: unset, where it has a drawing already. */
  onDrawFormula?: () => void;
  /** A PDB entry's residues' bond orders given from the wwPDB's Chemical Component Dictionary: unset, where it is none, or they are known. */
  onOrdersFromDictionary?: () => void;
  /** Its bond orders - its ligand's - given from a SMILES: unset, where they are known (utils/completeness). */
  onOrdersFromSmiles?: () => void;
  /** Its bond orders - its ligand's - estimated from its atoms' distances: unset, where they are known. */
  onEstimateOrders?: () => void;
  /** The hydrogens its file leaves out - its ligand's - added, the chemist choosing how it is protonated (ProtonationCard): unset, where it has them or its bond orders are not known. */
  onAddHydrogens?: () => void;
  /** The hydrogens its file leaves out of its chains - a PDB entry's - added, the chemist choosing how each kind of residue is protonated (ChainHydrogensCard): unset, where they have them, or a ligand is pointed at. */
  onAddToChains?: () => void;
  /** Its waters' hydrogens added, or its waters taken off, on the same card: unset, where they have them, its chains have none - asked with them - or a ligand is pointed at. */
  onAddToWaters?: () => void;
  /** Its hydrogens wait for its bond orders - its ligand's - which are not known: said so in the place of *Add hydrogens…*, not to be pressed. */
  hydrogensWait?: boolean;
  /** Its bond orders and its hydrogens are its ligand's - a PDB entry's - and their rows say so: a chain's are not among them. */
  ofLigand?: boolean;
  /** Said to be whole without hydrogens - it has none to add (lib/chem/skeleton): unset, where it is no skeleton; of a PDB entry, also where its chains can be given theirs, or a ligand is pointed at. */
  onWholeWithoutH?: () => void;
  /** The residues, the ligand and the chain the atoms selected are of, each to be selected: on the menu of those atoms, of a PDB entry (utils/selectRow). */
  select?: ChoiceSet;
  /** What is seen of a PDB entry's chains - their ribbon, their atoms: rows of the whole entry, or of the residues and the chains the atoms selected are of (utils/chainRows); unset, where it has none. */
  chains?: ChoiceSet[];
  /** The ribbon of the chains the atoms selected are of given a colour, on a card of them (utils/chainRows `ribbonToColour`); unset, where none is drawn. */
  ribbonColour?: { name: string; run: () => void };
  /** Its frames all shown at once, or one: unset, where it has one only; `conformers`, whether they are a conformer set's. */
  overlay?: { on: boolean; conformers: boolean; set: (on: boolean) => void };
  /** *Paleness by share*, while its conformers are shown together: ticked where each of the others is as strong as its share; unset, where they are not shown so or have no shares. */
  overlayByShare?: { on: boolean; set: (on: boolean) => void } | { why: string };
  /** *Show chip*: the chip under it, hidden, shown again - of each molecule selected with it, too; unset, where none is hidden. */
  onShowChip?: () => void;
  /** *Frames are conformers*, ticked where they are marked so: unset, where its frames are not each alike (utils/asConformers `conformersOffered`). */
  framesConformers?: { on: boolean; set: (on: boolean) => void };
  /** *Join as conformers*: the molecules selected with it, one compound, made one set; unset, where they are not (utils/asConformers `joinable`). */
  onJoinConformers?: () => void;
  /** *Superpose*: the molecules selected with it laid on it; unset, where it is the only one (utils/superposeOffered). */
  onSuperpose?: () => void;
  /** The superposition it is of, the menu of its structures alone (utils/superposeOffered). */
  superposition?: MenuSuperposition;
  /** Its calculation's lists - its vibrations, its orbitals - each opened under it by name: none, where it gave none. */
  lists?: { name: string; open: () => void }[];
  /** The output it was read from, shown in a tab of its own, by its name: unset, where it was read from none. */
  output?: { name: string; show: () => void };
  /** One of a stack (utils/stacks): its molecules laid out as a grid, or - laid out - stacked again; unset, where it is none. */
  stack?: { spread: boolean; run: () => void };
};

/**
 * What can be done to the atom or bond under the pointer - or to the
 * selection, or on empty space - at the pointer: the mouse alone reaches
 * everything a key does. What is done most comes first, as a row of icons
 * named as the pointer rests on them, Delete at its right end; the rest is
 * listed under it (the maintainer, 2026-10-10: the menus had grown busy).
 * Closes on Escape, on a press anywhere else, and on a turn of the wheel.
 */
/**
 * What a map shown - complete or partial - offers: shown or hidden; the next
 * map taken ("2 of 4": most differ only in where the hydrogens go, which the
 * drawing does not show); and the reaction written in 3D, which needs every
 * atom paired - a partial map's atoms that do not pair named instead, and its
 * export said to need them all.
 */
function mapShownItems(
  m: {
    standing: "ready" | "incomplete";
    shown: boolean;
    maps: number;
    chosen: number;
    onShow: (shown: boolean) => void;
    onOther: () => void;
    onRenumber?: () => void;
    /** What its numbering is, once renumbered (chem/atomMap `numberingSaid`): the line under *Renumber atoms*. */
    numbering?: string;
    onExport: () => void;
    unpaired?: string;
    conformers?: string[];
    pair?: { name: string; run: () => void };
    /** How many pairs of conformers it keeps, paired: what its export writes. */
    paired?: number;
    /** Where it brings its scheme back to a structure numbered already, the atoms its pairs set against other numbers (chem/atomMap `closingSaid`). */
    closing?: string;
    /** The atoms it pairs that have no number in 3D (chem/atomMap `notNumberedSaid`). */
    notNumbered?: string;
    /** The metals with their ligands not stated that alone are mapped of what is drawn (chem/atomMap `metalAloneSaid`). */
    metalAlone?: string;
  },
  divider: boolean,
): Item[] {
  return [
    { name: m.shown ? "Hide atom map" : "Show atom map", keys: "", run: () => m.onShow(!m.shown), divider },
    // (a ring closed: said, under it, nothing drawn on the page)
    ...(m.closing ? [{ name: m.closing, keys: "", run: () => {}, disabled: true }] : []),
    ...(m.maps > 1 ? [{ name: "Other map", keys: `${m.chosen + 1} of ${m.maps}`, run: m.onOther, keep: true }] : []),
    // (Before's atoms numbered as IUPAC numbers each molecule, the rest following - a complete map's only - and, once so, a line saying
    //  whether a rule decided every number)
    ...(m.onRenumber
      ? [m.standing === "ready" ? { name: "Renumber atoms", keys: "", run: m.onRenumber, ...(m.numbering ? { note: m.numbering } : {}) } : { name: "Renumber atoms (needs every atom mapped)", keys: "", run: () => {}, disabled: true }]
      : []),
    ...(m.standing === "ready"
      ? [{ part: WRITTEN_IN_3D, name: m.paired ? `Export reaction in 3D… (${m.paired} ${m.paired === 1 ? "pair" : "pairs"} of conformers)` : "Export reaction in 3D…", keys: "", run: m.onExport }]
      : [
          { name: m.unpaired ?? "Not every atom mapped", keys: "", run: () => {}, disabled: true },
          { part: WRITTEN_IN_3D, name: "Export reaction in 3D… (needs every atom mapped)", keys: "", run: () => {}, disabled: true },
        ]),
    // (the atoms it pairs that have no number in 3D; the sides' conformers, said: how many pairs there are, before any is made; those not
    //  numbered; then paired, as said)
    ...(m.metalAlone ? [{ name: m.metalAlone, keys: "", run: () => {}, disabled: true }] : []),
    ...(m.notNumbered ? [{ name: m.notNumbered, keys: "", run: () => {}, disabled: true }] : []),
    ...(m.conformers ?? []).map((name) => ({ name, keys: "", run: () => {}, disabled: true })),
    ...(m.pair ? [{ name: m.pair.name, keys: "", run: m.pair.run }] : []),
  ];
}

/** A menu's line saying what it acts on: "This atom", "3 atoms, 2 bonds" (utils/menuScope). */
function ScopeLine({ text }: { text: string }) {
  return (
    <div role="note" className="px-3 pt-0.5 pb-1 text-[11px] leading-4 text-gh-gray whitespace-nowrap">
      {text}
    </div>
  );
}

/**
 * The number a scheme's compounds start at, typed (docs/EDITOR-2D.md,
 * *Numbering a scheme's compounds*): the number they start at now, there
 * and selected as it opens, so that one typed takes its place; Enter
 * numbers them from it - a whole number, 1 or more, else the field says
 * it is wrong and Enter does nothing - and Escape closes the menu,
 * nothing numbered.
 */
function StartAt({ from, onNumber }: { from: number; onNumber: (from: number) => void }) {
  const [typed, setTyped] = useState(() => String(from));
  const ok = compoundNumberTyped(typed) != null;
  const field = useRef<HTMLInputElement>(null);
  // (the keys its own as it opens, nothing scrolled to it)
  useEffect(() => askedFocus(field.current), []);
  return (
    <>
      <span className="text-xs text-gh-gray">Start at</span>
      <Takes field={field} refused={!ok} said={takesSaid({ min: 1, whole: true })} />
      <input
        ref={field}
        aria-label="Start at"
        inputMode="numeric"
        onFocus={(e) => e.currentTarget.select()}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          const given = enterGives(e.key, typed, compoundNumberTyped);
          if (given != null) onNumber(given);
        }}
        className={`w-14 h-7 rounded-md border px-2 text-xs text-right text-gh-black tabular-nums outline-none transition-colors duration-150 ease-meno ${ok ? "border-gh-line focus:border-accel-base" : "border-accel-accent"}`}
      />
    </>
  );
}

/** The numbers in words that read as a scheme's compounds and are not tied, offered under *Number compounds* (utils/numbersFound): how many; `light` lights them on the page, or no more; `words`, where some were left by a numbering before. */
export type NumbersOffered = { count: number; tie: () => void; words?: () => void; light: (on: boolean) => void };

/** The line that offers them: lit on the page, each with its compound, while the pointer is on it or a button of it has the keys. */
function Offered({ count, tie, words, light }: NumbersOffered) {
  const lit = useRef(light);
  lit.current = light;
  useEffect(() => () => lit.current(false), []);
  const button = "h-6 px-2 rounded-md text-xs text-gh-black outline-none hover:bg-gh-base focus-visible:bg-gh-base transition-colors duration-150 ease-meno";
  return (
    <div className="pt-1.5 pb-1" onPointerEnter={() => light(true)} onPointerLeave={() => light(false)} onFocus={() => light(true)} onBlur={() => light(false)}>
      {count > 0 && <div className="text-[11px] leading-4 text-gh-gray">{count === 1 ? "1 number in words reads as one of these" : `${count} numbers in words read as these`}</div>}
      <div className="flex gap-1 -mx-2">
        {count > 0 && (
          <button type="button" className={button} onClick={tie}>
            {count === 1 ? "Tie it" : "Tie them"}
          </button>
        )}
        {words && (
          <button type="button" className={button} onClick={words}>
            These are words
          </button>
        )}
      </div>
    </div>
  );
}

/** *Paleness by share*: ticked or not - or there and saying why it cannot be. */
const byShareItem = (o: { on: boolean; set: (on: boolean) => void } | { why: string }): Item =>
  "why" in o ? { name: "Paleness by share", keys: "", run: () => {}, disabled: true, tip: o.why } : { name: "Paleness by share", keys: "", run: () => o.set(!o.on), checked: o.on };

/** A chip of properties' items: the row under the pointer, then each value, and all of them, a line each, as an experimental part has them. */
function propertyItems(lines: readonly CopyLine[], { at, all }: { at: number; all: string }) {
  const item = (l: CopyLine, divider?: boolean) => ({ name: l.name, changes: false, keys: "", run: () => void copyText(l.text), ...(divider ? { divider } : {}) });
  const rest = lines.filter((_, i) => i !== at);
  return [...(lines[at] ? [item(lines[at])] : []), ...rest.map((l, i) => item(l, i === 0 && !!lines[at])), item({ name: "Copy all", text: all }, !lines[at] && !rest.length ? undefined : !rest.length)];
}

export default function PartMenu({
  target,
  scope,
  records,
  stereo,
  properties,
  projection,
  asChair,
  fischer,
  figure,
  nearly,
  donorsSaid,
  labels,
  numbers,
  onDelete,
  onCleanUp,
  cleanUpWith,
  onCleanUpPart,
  keyCleansPart,
  onMake3d,
  bondKind,
  crossing,
  onTurnOver,
  onCharge,
  onRadical,
  radical,
  onExpand,
  onChain,
  asTyped,
  onEditLabel,
  onArrowStyle,
  onEditText,
  onAddText,
  nameRows,
  onFreeText,
  asLabel,
  onDrawWords,
  onShowSource,
  onFitWords,
  captionAlign,
  tableLines,
  tableChanges,
  onRunStep,
  onStepOptions,
  step,
  pdf,
  onReadStructure,
  text,
  conversation,
  onSaveProcedure,
  onRepeatSteps,
  keepInFile,
  shownOnPage,
  onOpenAsTable,
  setCleanUp,
  setHoldsOwn,
  onUseAsInput,
  onSelectionAsTable,
  onJoinConformers,
  onSuperpose,
  superposition,
  joinKnownNot,
  onSaveAbbreviation,
  onSaveTemplate,
  onExport,
  onPush,
  push,
  onLink,
  link,
  orbital,
  arrow,
  pageMap,
  parts,
  onColour,
  onRender,
  picture,
  words,
  slide,
  onSlideAround,
  onStep,
  onMorph,
  printFrame,
  onPrintFrameAround,
  shape,
  unit,
  cycle,
  onBoxAround,
  onBracketsAround,
  lineUp,
  onFrontBack,
  onCombinePdfs,
  onPdfsCompounds,
  canvas = [],
  clipboard,
  molecule3d,
  measure3d,
  magnify,
  labelSide,
  labelWeight,
  onClose,
  anchor,
}: {
  target: MenuTarget;
  /** The canvas, for the menu to stand at its point on the page and the view to ease along for it (useMenuAt). */
  anchor?: MenuAnchor;
  /** The part deleted, or the selection when the menu is its. */
  onDelete: () => void;
  /**
   * What the menu acts on, said in its first line (utils/menuScope): the thing right-clicked and the selection it is in
   * (docs/EDITOR-2D.md, *Selecting*). Unset, a menu of a thing that is not selected (a measurement, a wire).
   */
  scope?: MenuScope;

  /** The part's structure cleaned up, or the selection's structures. */
  onCleanUp: () => void;
  /**
   * What `onCleanUp` cleans up, cleaned up once as the chemist sets it (CleanUpWithOptions): the options that can change anything for
   * those structures (lib/chem/cleanUpOptions `rowsFor`), and that one Clean-up run. Unset where none can.
   */
  cleanUpWith?: { rows: readonly CleanUpRow[]; bond?: number; run: (options: CleanUpOptions) => void };
  /**
   * The selected part of the structure under the pointer cleaned up alone, the rest of it as it is: where two or more of its atoms or
   * bonds are selected and the part they make is less than the whole (chem/cleanUp `partSelected`). An icon next to the
   * structure's own, to its right, the key on it, as the key cleans that part.
   */
  onCleanUpPart?: () => void;
  /** The key cleans a part of a structure the selection holds only some of: it is then shown on no entry that cleans whole structures. */
  keyCleansPart?: boolean;
  /** The part's structure made in 3D, or the selection's structures. */
  onMake3d: () => void;
  /** The kind of the bond right-clicked - or of the bonds selected, where it is one of them - and a kind chosen for it (utils/bondKinds); `current` is null where the bond is none of them. */
  bondKind?: {
    current: BondKindName | null;
    choose: (kind: BondKindName) => void;
    /** How the right-clicked bond lies: its kind's icon drawn so (utils/bondKinds `bondLie`). */
    lie?: { narrowLeft: boolean; side: "upper" | "lower" | "center" };
    /** Whether the menu acts on that one bond alone: only then is each kind's key shown beside it - a key changes one bond. */
    one?: boolean;
    /** The kinds it does not take, each with why, in words. */
    refused?: Partial<Record<BondKindName, string>>;
  };
  /**
   * Where the bond right-clicked crosses another bond of its structure that no depth orders: which of the two is in front, said of the bond
   * right-clicked at the crossing nearest the pointer (chem/crossings) - the one that holds now chosen, chosen again to take it away.
   */
  crossing?: { front: boolean; behind: boolean; onFront: () => void; onBehind: () => void };
  /** The selection turned over, left to right or top to bottom. */
  onTurnOver: (axis: "vertical" | "horizontal") => void;
  /** An atom's charge one up or one down. */
  onCharge: (step: 1 | -1) => void;
  /** An atom's unpaired electron given or taken away; `radical`, whether it has one. */
  onRadical: () => void;
  radical: boolean;
  /** An abbreviation's atoms drawn out; unset, where the atom is none. */
  onExpand?: () => void;
  /** Where the atom can take another bond: a chain begun from it, traced with the button up. */
  onChain?: () => void;
  /** Its label as it was typed (obz, read as OBz), and the label made that again; unset, where it was read as typed. */
  asTyped?: { typed: string; run: () => void };
  /** The atom's label opened to be written in place, holding what it says (docs/EDITOR-2D.md, *Labels typed in place*). */
  onEditLabel?: () => void;
  /** A reaction arrow's own line and head, in a panel beside the canvas. */
  onArrowStyle: () => void;
  /** The words right-clicked, written anew. */
  onEditText: () => void;
  /** Text put under the structure right-clicked - a drawing or a molecule in 3D - belonging to it, the caret in it (docs/EDITOR-2D.md, *Text*); none where it has its text already. */
  onAddText?: () => void;
  /** The names of the structures right-clicked put under them, or taken off (./nameRows); none where it is of no drawing. */
  nameRows?: NameRows;
  /** The words right-clicked, belonging to a structure, made free of it: free text where they are. */
  onFreeText?: () => void;
  /** The words right-clicked made one atom carrying them as its label, where they read as one (chem/wordsAsLabel): to do it, or why it is not offered. */
  asLabel?: { run: () => void } | { why: string };
  /** The words right-clicked read as the Space-twice field reads what is typed in it, and drawn beside them (utils/drawWords). */
  onDrawWords?: () => void;
  /** Words taken out of a PDF: where they came from shown, marked, in the column. */
  onShowSource?: () => void;
  /** Words made as wide as something: as wide as their words again, a line for each line typed. */
  onFitWords?: () => void;
  /** How the words' lines lie, and setting it. */
  /** The lines the table right-clicked is drawn with. */
  tableLines?: { now: TableLines; set: (lines: TableLines) => void };
  /** What is done to its rows and columns, at the cell right-clicked. */
  tableChanges?: readonly { name: string; run: () => void }[];
  captionAlign?: { now: "left" | "center" | "right" | "justify"; /** A table's cells. */ cells?: boolean; set: (align: "left" | "center" | "right" | "justify") => void };
  /**
   * What the words right-clicked can do besides (docs/EDITOR-2D.md,
   * *Text*): a size, line spacing and typeface of their own, under the
   * menu's icons (`WordsFont`); all their letters bold or in italics -
   * pressed in where all are already; their lines a list, or plain again.
   * (Raised and lowered letters are the keys' and the menu's of words being
   * written.)
   */
  words?: {
    /** Their size, line spacing and typeface (`WordsFont`), placed under the icons. */
    font: ReactNode;
    bold: boolean;
    italic: boolean;
    list: boolean;
    onBold: () => void;
    onItalic: () => void;
    onList: () => void;
  };
  /** A workflow's step right-clicked: run, or opened to its options. */
  onRunStep: () => void;
  onStepOptions: () => void;
  /** What a step right-clicked can do besides, as it is: stopped, while its jobs wait or run; its logs and files shown, where it has jobs. */
  step?: {
    onRunFrom?: () => void;
    onStop?: () => void;
    onShowLog?: () => void;
    onShowFiles?: () => void;
    /** Each job whose output Meno could not account for: *Adopt* it, by its id. */
    adopt?: { job: string; run: () => void }[];
    /** Whether its jobs' raw outputs are kept in the workspace's file (*Don't keep raw outputs*, workflow/keptJobs): a step a plugin does. */
    keepRaw?: { kept: boolean; set: (keep: boolean) => void };
    /** What running it drops of earlier runs, said under its icons before it is pressed (workflow/earlierRuns `runNote`). */
    note?: string;
  };
  /** What a PDF right-clicked can do: read in the column, its pages turned, spread or gathered, made an icon or full size (docs/PDF.md). */
  pdf?: {
    /** Right-clicked on a link: the link followed - *Open link*, its address the row's tip, or *Go to page 3* - the one way to follow it. */
    link?: { name: string; tip?: string; run: () => void };
    spread: boolean;
    icon: boolean;
    onSpread: () => void;
    /** Its pages spread, some in places of their own: all put back in their rows. */
    onRows?: () => void;
    onIcon: () => void;
    onNext?: () => void;
    onPrevious?: () => void;
    onRead: () => void;
    onCopy?: () => void;
    /** A box drawn on it put on the page as a picture, or copied as one. */
    onPutBox?: () => void;
    onCopyBox?: () => void;
    /** Structures picked in it (docs/PDF.md, *Structures picked from a PDF*) put on the page beside it, or copied. */
    onPutStructures?: () => void;
    onCopyStructures?: () => void;
    /** The coordinates in the words selected, or in the box drawn, shown as structures to place in 3D (lib/io/coordinates). */
    onStructures?: () => void;
    /** Its compounds - each structure its figures number - as a set beside it, read as a table (docs/PDF.md, *A PDF's compounds as a set*). */
    onCompounds?: () => void;
    /** The pen's card opened, to write on its pages by hand (docs/PRESENTING.md, *Handwriting*). */
    onWrite?: () => void;
    /** A new PDF made from it (docs/PDF.md, *A new PDF from pages*): its pages numbered, or put in order, turned, some left out - each from a card. */
    onNumbers: () => void;
    onPages: () => void;
    /** Its bytes written to a file. */
    onSave: () => void;
    /** Its pages printed (docs/PDF.md, *Printing*); `printNot`: its author does not allow it, so the command is there and cannot be used. */
    onPrint?: () => void;
    printNot?: boolean;
  };
  /** The PDFs selected made one new PDF, in the order they are read on the page. */
  onCombinePdfs?: () => void;
  /** The compounds of the PDFs selected as one set: a paper's and its supporting information's. */
  onPdfsCompounds?: () => void;
  /** The figure in the box drawn on the PDF right-clicked, or the picture right-clicked cut out of a PDF, read as a structure drawn beside it (docs/PDF.md, *Stage 5*). */
  onReadStructure?: () => void;
  /** What a text whose sheet was right-clicked can do: read in the column, made an icon or full size. */
  text?: { icon: boolean; onRead: () => void; onIcon: () => void; onStructures?: () => void; onTable?: () => void };
  /**
   * What a conversation right-clicked on its tab can do, as a click and a key do it there (docs/CONVERSATIONS.md): read in the
   * column, or deleted - not while it talks (`talking`), as the key does not.
   */
  conversation?: { onRead: () => void; talking: boolean };
  /** The whole flow a step or a set right-clicked is part of, saved as a procedure, named. */
  onSaveProcedure?: () => void;
  /** *Repeat these steps*: a Repeat made round the step pointed at - or round every step chosen, where it is among them (workflow/model `repeatAround`). */
  onRepeatSteps?: () => void;
  /** A step's result set right-clicked: whether its molecules are kept in the workspace's file, and that changed. */
  keepInFile?: { kept: boolean; set: (keep: boolean) => void };
  /** A step's result set whose exit is wired on (workflow/held) - the set right-clicked, or the one a wire right-clicked comes from: shown on the page, opened, or held off it; and shown or held as asked. */
  shownOnPage?: { shown: boolean; set: (show: boolean) => void };
  /** A large result set right-clicked (`WorkflowSet.collection`): read as a table in the column. */
  onOpenAsTable?: () => void;
  /** A set right-clicked that holds structures drawn on the page: they, and no others, cleaned up; and whether the Clean-up key does the same there (chem/cleanUpAsked `keyCleansSet`). */
  setCleanUp?: { run: () => void; key: boolean };
  /** A set right-clicked that holds its molecules itself, on no page (a large set's `collection`): what it holds, said ("118 molecules"), since they go with it when it is deleted. */
  setHoldsOwn?: string;
  /** The selection made a set, a workflow's input; unset, where it holds no whole structure or molecule in 3D. */
  onUseAsInput?: () => void;
  /** That set made and read as a table in the column, in one: where the selection is two compounds or more (workflow/selectionSet `tableOfFrame`). */
  onSelectionAsTable?: () => void;
  /** *Join as conformers*, on the page beside the molecules selected: they, one compound, made one set (utils/asConformers `joinOffered`). */
  onJoinConformers?: () => void;
  /** *Superpose*, on the page beside the molecules selected: laid on the first of them (utils/superposeOffered); and the superposition selected there. */
  onSuperpose?: () => void;
  superposition?: MenuSuperposition;
  /**
   * Whether the molecules *Join as conformers* is offered for - here or on a molecule of them - are known since the menu opened
   * not to be one compound (utils/asConformers `joinKnownNot`): asked again as each structure's identity is answered while the
   * menu is open (chem/identityOff), the item then kept in its place, saying so, and not to be chosen.
   */
  joinKnownNot?: () => boolean;
  /** The selection saved as an abbreviation of the user's own. */
  onSaveAbbreviation: () => void;
  /** The drawing selected kept as a template of the chemist's own, by a name (./SaveTemplatePanel). */
  onSaveTemplate: () => void;
  /** The selection exported - written as a file of another kind - where the menu is the selection's. */
  onExport?: () => void;
  /** An electron-pushing arrow begun from the atom or bond right-clicked, its head full or (`half`) a fishhook's. */
  onPush?: (half: boolean, press?: React.PointerEvent) => void;
  /** What an electron-pushing arrow right-clicked can do: its head made full or half, its lone pair's dots shown or left off (where it leaves one), bent as Meno bends it. */
  push?: {
    half: boolean;
    setHalf: (half: boolean) => void;
    /** From an atom with a negative charge: whether it leaves from a lone pair rather than the charge's mark. */
    source?: { fromPair: boolean; set: (fromPair: boolean) => void };
    pair?: { shown: boolean; set: (shown: boolean) => void };
    onUnbend?: () => void;
  };
  /** An arrow between atoms begun from the atom or bond right-clicked (docs/EDITOR-2D.md, *Arrows between atoms*). */
  onLink?: (press?: React.PointerEvent) => void;
  /**
   * What an arrow between atoms right-clicked can be: a head at both ends, at one or at none; its heads open or filled; its line
   * dashed or not; laid on its side again as Meno lays it, where it was set on one by hand.
   */
  link?: {
    heads: readonly [boolean, boolean];
    setHeads: (heads: readonly [boolean, boolean]) => void;
    filled: boolean;
    setFilled: (filled: boolean) => void;
    dash: boolean;
    setDash: (dash: boolean) => void;
    onUnside?: () => void;
  };
  /**
   * What the orbitals right-clicked can be (docs/EDITOR-2D.md, *Orbital lobes*): their two phases swapped, where they have two; which
   * orbital each is, and how large; and, turned by hand, laid again as Meno lays them.
   */
  orbital?: {
    form: OrbitalForm | null;
    setForm: (form: OrbitalForm) => void;
    onBond: boolean;
    size: number | null;
    setSize: (size: number) => void;
    onSwap?: () => void;
    onLay?: () => void;
  };
  /**
   * What an arrow right-clicked can be (docs/EDITOR-2D.md, *Arrows*): its
   * kind, its heads - one or two; an equilibrium's half or full - which of
   * an equilibrium's lines is the longer, dashed or not, how heavy its line
   * is, and straight again where it turns. A reaction's with one head given
   * another, on a branch of its line, and another after that (`onAddHead`);
   * one of several taken away, where the line to it alone was right-clicked
   * (`onRemoveHead`, by the Delete key too where that takes it: `byKey`).
   */
  arrow?: {
    branched?: boolean;
    onAddHead?: () => void;
    onRemoveHead?: { run: () => void; byKey: boolean };
    kind: ArrowKind | null;
    setKind: (kind: ArrowKind | null) => void;
    heads: 1 | 2;
    setHeads: (heads: 1 | 2) => void;
    full: boolean;
    setFull: (full: boolean) => void;
    longer: ArrowLonger | "even";
    setLonger: (longer: ArrowLonger | "even") => void;
    dash: boolean;
    setDash: (dash: boolean) => void;
    weight: ArrowWeight | "regular";
    setWeight: (weight: ArrowWeight | "regular") => void;
    onStraighten?: () => void;
    /** One more step put in at it: a copy of its starting material past it, with an arrow on from there (utils/stepPutIn); where it has one. */
    onAddStep?: () => void;
    /** Words over it, the caret in them. */
    onAddText?: () => void;
    /**
     * Its scheme's compounds numbered in reading order, under each (docs/EDITOR-2D.md, *Numbering a scheme's compounds*): the
     * number they start at now - the lowest of the scheme's numbers, or 1 - and numbered from the one given; where a compound is
     * drawn by it.
     */
    numberCompounds?: { from: number; run: (from: number) => void; found?: NumbersOffered };
    /**
     * Its reaction's atom map (docs/ATOM-MAPPING.md, *On a drawn scheme*):
     * how it stands - none made, made of a drawing changed since, made with
     * atoms that do not all map, or ready - whether it is shown, how many
     * maps there are to step through, and what can be done: made (again),
     * shown or hidden, the next map taken, the reaction written in 3D.
     */
    atomMap?: {
      standing: "none" | "refused" | "changed" | "incomplete" | "ready";
      /** A map taken off its arrow: one of an arrow that no longer means a reaction. */
      onRemove?: () => void;
      shown: boolean;
      maps: number;
      /** Which of them is in use, from 0: the best first. */
      chosen: number;
      onMake: () => void;
      onShow: (shown: boolean) => void;
      onOther: () => void;
      /** Its reactants' atoms numbered as IUPAC numbers each molecule, the molecules in the drawing's order (chem/atomMap `renumbering`), and the line saying so. */
      onRenumber?: () => void;
      numbering?: string;
      onExport: () => void;
      /** A partial map's atoms that do not pair, in words. */
      unpaired?: string;
      /** Where it brings its scheme back to a structure numbered already: the atoms under other numbers, in words. */
      closing?: string;
      /** The atoms it pairs that have no number in 3D, in words. */
      notNumbered?: string;
      /** The metals of which nothing but themselves is mapped, in words. */
      metalAlone?: string;
    };
  };
  /**
   * Atom maps between structures on the page (docs/ATOM-MAPPING.md,
   * *Between structures on the page*): made, where two or more structures
   * are selected and one of them right-clicked - it Before, each other After;
   * and those its structure is in, as one: how they stand, whether shown, how
   * many maps the first steps through - and shown or hidden, the next map
   * taken, the first written in 3D.
   */
  /**
   * One structure of several parts (docs/EDITOR-2D.md): the structures
   * selected made one, where there are two or more of them; the structure
   * right-clicked, one of several parts, taken apart.
   */
  parts?: { onJoin?: () => void; onSeparate?: () => void };
  pageMap?: {
    onMake?: () => void;
    /** The scheme of arrows' maps its structure is in, where no map between structures holds it: shown or hidden as one (chem/schemeNumbers). */
    scheme?: { shown: boolean; onShow: (shown: boolean) => void };
    held?: {
      standing: "changed" | "incomplete" | "ready";
      shown: boolean;
      maps: number;
      chosen: number;
      onShow: (shown: boolean) => void;
      onOther: () => void;
      onRenumber?: () => void;
      numbering?: string;
      onExport: () => void;
      onAgain?: () => void;
      unpaired?: string;
      conformers?: string[];
      /** Its conformers paired, the menu line saying how many (chem/structureMaps `conformerPairs`); unset, where those are paired already. */
      pair?: { name: string; run: () => void };
      /** How many pairs of conformers it keeps, paired. */
      paired?: number;
      closing?: string;
      notNumbered?: string;
      metalAlone?: string;
    };
  };
  /** The part - an atom, a bond, a ring, the selection - given a colour, a highlight or a fill, in a card where the menu was. */
  onColour?: () => void;
  /** The molecules in 3D right-clicked - or selected - rendered as a picture or a film (docs/RENDER.md); unset, where no plugin added renders. */
  onRender?: () => void;
  /** What the picture right-clicked can do besides: saved as a file - a picture, or a film, which plays on the page and can be paused. */
  picture?: { film: boolean; playing: boolean | null; onPlay: (on: boolean) => void; onSave: () => void };
  /**
   * What the slide right-clicked can do (docs/PRESENTING.md): a talk given
   * from it; put earlier or later in the talk - none, where it is first or
   * last; put beside a copy of itself, next in the talk; the page about it shown while it is, or not; the other
   * proportions; and what is on it selected.
   */
  slide?: { onPresent: () => void; onEarlier?: () => void; onLater?: () => void; onDuplicate: () => void; around: boolean; onAround: () => void; standard: boolean; onShape: () => void; onSelectOn: () => void; onSteps: () => void; onPdf: () => void };
  /** A slide made round what is selected, last in the talk. */
  onSlideAround?: () => void;
  /** A step of its slide made for what is selected (docs/PRESENTING.md, *Steps*): fading in, or out. Unset, where none of it lies on a slide of the talk. */
  onStep?: (motion: StepMotion) => void;
  /** What is selected made to become something else in the talk (docs/PRESENTING.md, *One thing becoming another*). Unset, where it cannot. */
  onMorph?: () => void;
  /**
   * What the print frame right-clicked can do (docs/PRESENTING.md, *Print
   * frames*) - a slide with a paper, in its place: what lies in it printed,
   * at its true size, through the system's print dialog; its paper, one row
   * easing open to the four; and what is on it selected.
   */
  printFrame?: { paper: Paper; onPaper: (paper: Paper) => void; onPrint: () => void; onSelectOn: () => void };
  /** A print frame made round what is selected, centred on it, standing or on its side as it is taller or wider. */
  onPrintFrameAround?: () => void;
  /**
   * What the shape right-clicked can do (docs/PRESENTING.md, *Shapes*): a
   * rectangle's corners rounded (`onCorners`, the card of them); its line as
   * wide as the drawing's bonds or a width of its own in points (`width`,
   * null as the bonds'), dashed or not; and brought over the other shapes or
   * put under them.
   */
  shape?: {
    onCorners?: () => void;
    width: number | null;
    onWidth: (width: number | null) => void;
    dash: boolean;
    onDash: () => void;
    /** Brackets (docs/PRESENTING.md, *Brackets*): square or round, and - one pair right-clicked - what stands at their upper right. */
    brackets?: { round: boolean; onRound: (round: boolean) => void; corner?: Parameters<typeof bracketWordChoice>[0] };
  };
  /** A repeat unit's brackets right-clicked (docs/EDITOR-2D.md, *Brackets round a repeat unit*): its count written anew, square or round, and its atoms selected. */
  unit?: { onCount?: () => void; round: boolean; onRound: (round: boolean) => void; onSelect: () => void };
  /** What a catalytic cycle right-clicked on its line can do there: an arrow coming in or going out, the arrow there taken away, the atom map of its arrow there (chem/cycleMaps), the way it goes turned round (lib/chem/cycle). */
  cycle?: { onIn: () => void; onOut: () => void; inHere?: boolean; outHere?: boolean; onRemoveArrow?: () => void; atomMap?: Omit<Parameters<typeof mapShownItems>[0], "standing"> & { standing: "none" | "changed" | "incomplete" | "ready"; onMake: () => void }; numberCompounds?: { from: number; run: (from: number) => void; found?: NumbersOffered }; ccw: boolean; onTurn: () => void; gap: number; setGap: (gap: number) => void; onResetEnd?: () => void; onResetAll?: () => void };
  /** A rectangle, its corners rounded, made round what is selected. */
  onBoxAround?: () => void;
  /** Brackets round the atoms and bonds selected - a repeat unit's, or round all of them - or round whatever else is selected. */
  onBracketsAround?: () => void;
  /** What is selected lined up with each other (utils/lineUp): the ways there are, which it is lined up by already, and doing it; unset, where there are not two things to line up. */
  lineUp?: { ways: readonly { way: LineUpWay; on: boolean }[]; set: (way: LineUpWay) => void };
  /** What the menu acts on brought over everything else on the page (true), or sent under it: unset, where it overlaps nothing (utils/frontBack). */
  onFrontBack?: (front: boolean) => void;
  /** What the workspace does as a whole - open, save as, fit, R and S, its style - offered on empty space. */
  canvas?: CanvasCommand[];
  clipboard: MenuClipboard;
  /** The molecule in 3D right-clicked, when it is one. */
  molecule3d?: MenuMolecule3D;
  /** The stack of drawings what was right-clicked is a record of (utils/stacks): whether it is laid out as a grid, and laid out so, or stacked again. */
  records?: { spread: boolean; run: () => void };
  /** R and S, E and Z shown on what was right-clicked - or the selection there - or hidden from it, in the words it says (utils/stereoShown); unset, where it has none. */
  stereo?: { name: string; run: () => void };
  /** *Show properties* or *Hide properties* of the structures selected, each whole (utils/propertiesShown); unset, where part of one is, or none. */
  properties?: { name: string; run: () => void };
  /** The structure right-clicked is a projection (a chair the Projections tool put down: ../projections): laid out flat on the page, wedges for the depth - and, its chairs that can be flipped, flipped; a ring bond of a chair that stands alone, a ring fused on it, the three ways (../projections/fuse); unset where it is none. On a ring right-clicked inside, or atoms and bonds selected together, the rings the menu is on alone - its chairs flipped, its rings with depth laid flat - every other ring keeping its form (../projections/onRings). */
  projection?: { flat: () => void; flip?: () => void; fuse?: { name: string; run: () => void }[] };
  /** The flat six-rings the menu is on that *Draw as chair* draws (projections/fromFlat) - a ring right-clicked inside, the rings a selection holds whole, a structure's: to do it, or why it is not offered (its configuration not drawn). */
  asChair?: { run: () => void } | { why: string };
  /** The structure right-clicked drawn as a Fischer projection - crosses of plain bonds on the page's axes, one above another (utils/fischer): read so, on the chemist's word. Unset, where it is not so drawn. */
  fischer?: { run: () => void };
  /** The structure right-clicked read from a figure (utils/figureNotes): where it came from - and, not yet said to be checked against it, saying so. */
  figure?: { from: string; run?: () => void };
  /** What the drawing says of how the donors of the centre of five or six under the menu stand, or that it does not (chem/shapesOfDrawing `shapeSaid`): a greyed line. */
  donorsSaid?: string;
  /** What was right-clicked - a structure, words, an arrow, a shape - is drawn as something near what its file has (utils/nearlyRead): saying it was checked, its mark gone. */
  nearly?: () => void;
  /** The structure right-clicked has labels marked to be checked (utils/labelMarks), `n` of them: saying they are; and `here`, the one right-clicked. */
  labels?: { n: number; run: () => void; here?: () => void };
  /** Atom numbers on the molecules in 3D right-clicked, or chosen or selected there, and on the structures or drawn atoms the menu is on: shown or hidden, in the words each says, and the kinds offered (utils/atomNumbersShown); unset, where there is none. */
  numbers?: { items: { name: string; run: () => void }[]; kinds: { name: string; checked: boolean; run: () => void }[] };
  /** A measurement right-clicked that can be set: how many atoms it is of, and its value opened to be typed. */
  measure3d?: { atoms: number; onSet: () => void };
  /**
   * How large what was right-clicked is shown (docs/WORKSPACE.md,
   * *Magnified display*) - a selection's, the first of it - and its
   * magnification set, each object about its own centre; unset, where it
   * can be shown no other way.
   */
  magnify?: { now: number; set: (k: number) => void };
  /**
   * The side an atom's label runs to (docs/EDITOR-2D.md, *Labels*): the one set (null, Automatic), the sides it can be set to,
   * and the side set - on every atom selected with it; unset, for an atom whose label has nothing to place.
   */
  labelSide?: { now: LabelSide | null; sides: readonly LabelSide[]; set: (side: LabelSide | null) => void };
  /**
   * Whether the labels of the atoms it is on are bold (docs/EDITOR-2D.md, *Label weight*) - null, where not all alike - and all of them
   * set so, or regular; unset, where none of them has a label: a corner's carbon.
   */
  labelWeight?: { bold: boolean | null; names: [string, string]; set: (bold: boolean) => void };
  onClose: () => void;
}) {
  const host = useHost();
  const ref = useRef<HTMLDivElement>(null);
  // (the width the icons have: the menu's, less the icons' margins - read before it is painted, so that no line is seen to move)
  const [room, setRoom] = useState<number | null>(null);
  useLayoutEffect(() => {
    const w = ref.current?.clientWidth;
    if (w && w - 2 * ICONS_PAD !== room) setRoom(w - 2 * ICONS_PAD);
  });
  // a bond's second row of kinds: shown at once where the bond is one of them, else as "more" is pressed
  const [more, setMore] = useState(() => !!bondKind?.current && OTHER_BOND_KINDS.includes(bondKind.current));
  // (which of its sets of choices is open, by name: one at a time - MenuChoice)
  const [choosing, setChoosing] = useState<string | null>(null);
  // (the first number of a scheme's compounds, in a field under "Number compounds" as it is pressed)
  const [numbering, setNumbering] = useState(false);
  // opened at its point on the page, up and to the right; the view eases along where it would lie past the canvas (useMenuAt)
  useMenuAt(ref, target, anchor, target.overColumn);
  // (going, chosen from or closed: it does nothing more as it fades - theme/leaving)
  const { leaving, held } = useLeaving();
  const page = usePage();
  const offered = useOffered();
  const looking = usePageUse() === "looked at";
  // (looked at, a group keeps its rule though what began it is left out)
  const offeredOf = (items: readonly Entry[], here: (i: Entry) => boolean = offered): Entry[] => (looking ? offeredWithRules(items, here) : items.filter(here));
  const in3d = (name: string): Item[] => [{ part: "molecules", name, keys: "", run: onMake3d, icon: MENU_ICONS.make3d }];
  // (made again as each structure's identity is answered while it is open, where it lists *Join as conformers* - chem/identityOff: a
  //  large molecule's constitution, still being worked out as it opened, may say since that the molecules are not one compound)
  useIdentitiesAnswered((s) => (joinKnownNot ? s.answered : 0));
  useEffect(() => {
    if (leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // (taken: nothing behind the menu - the column - answers it too)
        e.preventDefault();
        onClose();
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      // (in a field of the menu's - a size typed - the keys are the field's)
      if (!arrowMovesMenu(e.target)) return;
      e.preventDefault();
      const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
      const at = buttons.indexOf(host.active() as HTMLButtonElement);
      const step = e.key === "ArrowDown" ? 1 : -1;
      // (from none, the first going down and the last going up)
      const next = at < 0 ? (step > 0 ? 0 : buttons.length - 1) : (at + step + buttons.length) % buttons.length;
      buttons[next]?.focus();
    };
    // (a press elsewhere only closes it: utils/press#swallowPress - one on the page: a site's own thing beside it is pressed all the same)
    const onPress = (e: PointerEvent) => {
      if (ref.current?.contains(heardAt(e) as Node)) return;
      if (page.has(e)) swallowPress(e);
      onClose();
    };
    // (a list scrolled inside it - the typefaces' - is no turn of the wheel elsewhere)
    const onWheel = (e: WheelEvent) => {
      if (wheelClosesMenu(heardAt(e), ref.current)) onClose();
    };
    host.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPress, true);
    host.addEventListener("wheel", onWheel, true);
    // (the keys the menu's - arrows go through its items from the first - with none of them lit as it opens)
    ref.current?.focus();
    return () => {
      host.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPress, true);
      host.removeEventListener("wheel", onWheel, true);
    };
  }, [onClose, leaving, page, host]);

  const deleteKey = MAC ? "⌫" : "Del";
  const cleanUpKey = MAC ? "⇧⌘K" : "Ctrl+Shift+K";
  // (whole structures cleaned up once as the chemist sets it: under the Clean-up that cleans them up, no key beside it -
  //  CleanUpWithOptions; it closes the menu as it runs)
  const withOptions: Item[] = cleanUpWith
    ? [
        {
          name: CLEAN_UP_WITH_OPTIONS,
          keys: "",
          run: () => {},
          keep: true,
          own: (
            <CleanUpWithOptions
              rows={cleanUpWith.rows}
              bond={cleanUpWith.bond}
              run={(options) => {
                onClose();
                cleanUpWith.run(options);
              }}
            />
          ),
        },
      ]
    : [];
  const shortcut = (key: string) => (MAC ? `⌘${key}` : `Ctrl+${key}`);
  // (a key acts on the selection: shown beside an item only where the item acts on it too - as every menu's items do, the
  //  thing's own reaching the selected of its kind: docs/EDITOR-2D.md, *Selecting*)
  const keys = target.selection !== "elsewhere";
  const drawing = target.drawing !== false;
  const toName = useNameOfDrawn(nameRows?.of);
  const nameItems: Item[] = nameRows
    ? [
        nameRows.add
          ? { name: "Add name", keys: "", run: nameRows.add, own: <NamesRow name="Add name" of={toName} take={(_, kind) => nameRows.add?.(kind)} done={onClose} /> }
          : { name: "Remove name", keys: "", run: () => nameRows.remove?.(), after: <NoteComing said={toName && "why" in toName ? `No name: ${toName.why}` : null} /> },
      ]
    : [];
  const named = useNameOfDrawn(drawing && target.selection === "here" ? clipboard.nameOf : undefined);
  const del = (name: string, withKey = true): Item => ({ name, keys: withKey ? deleteKey : "", run: onDelete, icon: MENU_ICONS.delete, del: true });
  // (an electron-pushing arrow from the atom or bond right-clicked: a pair's, or one electron's)
  // (what is set on an atom or a bond - charge, kind, label, electron - is not for a selection of whole structures: what it does to those is, as a whole)
  const wholeSel = !!scope?.whole;
  const pushFrom: Item[] = onPush && !wholeSel
    ? [
        { name: "Electron-pushing arrow", keys: "", run: () => onPush(false), press: (e) => onPush(false, e), icon: MENU_ICONS.pushArrow },
        { name: "Fishhook arrow", keys: "", run: () => onPush(true), press: (e) => onPush(true, e), icon: MENU_ICONS.fishhook },
      ]
    : [];
  // (an arrow from the atom right-clicked - or a bond's - to another atom)
  const linkFrom: Item[] = onLink && !wholeSel ? [{ name: "Arrow between atoms", keys: "", run: () => onLink(), press: (e) => onLink(e), icon: MENU_ICONS.linkArrow }] : [];
  // (a colour, a highlight or a ring's fill, for what is drawn)
  const colour: Item[] = onColour ? [{ name: "Colour…", keys: "", run: onColour, icon: MENU_ICONS.colour }] : [];
  // (a record of a stack of drawings: its stack laid out as a grid, or stacked again)
  // (its labels an earlier Meno's file left in doubt said to have been checked: their marks go)
  const labelItems: Item[] = labels ? [{ name: labels.n === 1 ? "Label checked" : "Labels checked", keys: "", run: labels.run, divider: !figure }] : [];
  // (what it is drawn near to, not as, said to have been checked: its mark goes)
  const nearlyItem = (divider = false): Item[] => (nearly ? [{ name: "Checked against the file", keys: "", run: nearly, divider }] : []);
  const stackItem: Item[] = records ? [{ name: records.spread ? "Stack again" : "Lay out as a grid", keys: "", run: records.run, divider: true }] : [];
  // (atom maps between structures on the page: made from two or more selected; those its structure is in, shown or hidden, another taken, written in 3D)
  const mapsHeld = pageMap?.held;
  const partsItems: Item[] = [
    ...(parts?.onJoin ? [{ name: "Make one structure", keys: "", run: parts.onJoin, divider: true }] : []),
    ...(parts?.onSeparate ? [{ name: "Separate", keys: "", run: parts.onSeparate, divider: !parts.onJoin }] : []),
  ];
  // (atoms and bonds, less than whole structures, put in brackets: a repeat unit - whole structures', beside *Box around*)
  const bracketsItem: Item[] = onBracketsAround && target.kind != null ? [{ name: `Brackets around ${scope?.more ? "these" : "this"}`, keys: "", run: onBracketsAround }] : [];
  const pageMapItems: Item[] = [
    ...(pageMap?.onMake ? [{ name: "Atom map", keys: "", run: pageMap.onMake, divider: true }] : []),
    // (a structure of a scheme of arrows' maps: the whole scheme's numbers and reacting centres shown or hidden from it)
    ...(pageMap?.scheme ? [{ name: pageMap.scheme.shown ? "Hide atom map" : "Show atom map", keys: "", run: () => pageMap.scheme!.onShow(!pageMap.scheme!.shown), divider: !pageMap.onMake }] : []),
    ...(mapsHeld?.standing === "ready" || mapsHeld?.standing === "incomplete"
      ? mapShownItems({ ...mapsHeld, standing: mapsHeld.standing }, !pageMap?.onMake)
      : mapsHeld?.standing === "changed"
          ? [
              // (of the structure as it was before an edit: it shows nothing - said, and made again)
              { name: "Atom map of the structure before its edit", keys: "", run: () => {}, disabled: true, divider: !pageMap?.onMake },
              ...(mapsHeld.onAgain ? [{ name: "Map again", keys: "", run: mapsHeld.onAgain }] : []),
            ]
          : []),
  ];
  // (atom numbers shown or hidden, and the kind shown - under R and S where it is offered, a line over them where not)
  const numberItems = (over: boolean): Item[] =>
    numbers
      ? [
          ...numbers.items.map((it, k) => ({ name: it.name, keys: "", run: it.run, ...(k === 0 && !over ? { divider: true } : {}) })),
          ...(numbers.kinds.length ? [choiceItem(numberKindChoice(numbers.kinds))] : []),
        ]
      : [];
  const stereoItem: Item[] = [
    ...(stereo ? [{ name: stereo.name, keys: "", run: stereo.run, divider: true }] : []),
    ...(fischer ? [{ name: "Read as Fischer projection", keys: "", run: fischer.run, ...(stereo ? {} : { divider: true }) }] : []),
    ...numberItems(!!stereo),
  ];
  // a molecule in 3D: its look and its turn, as icons; a measurement of the atoms selected in it, its frames, what its calculation gave and its drawing, listed
  const measureName = ["", "", "Measure distance", "Measure angle", "Measure torsion angle"];
  const moleculeRow: Item[] = molecule3d
    ? [
        // (the other look, one step away: the 3D style's secondary, or back to its primary)
        { name: molecule3d.otherLook.name, keys: "", run: molecule3d.otherLook.run, icon: MENU_ICONS[molecule3d.otherLook.atoms] },
        { name: "Turn once", changes: false, keys: "", run: molecule3d.onTurnOnce, icon: MENU_ICONS.turnOnce },
      ]
    : [];
  const measureItems: Item[] = molecule3d
    ? [
        ...(molecule3d.chosen >= 2 && molecule3d.chosen <= 4
          ? [{ name: measureName[molecule3d.chosen], changes: false, keys: "", run: molecule3d.onMeasure }]
          : []),
        ...(molecule3d.chosen >= 2 && molecule3d.chosen <= 4 && molecule3d.onSetChosen
          ? [{ name: SET_NAME[molecule3d.chosen], keys: "", run: molecule3d.onSetChosen }]
          : []),
        ...(molecule3d.forming ? [{ name: molecule3d.forming.on ? "Remove forming bond" : "Forming bond", keys: "", run: molecule3d.forming.run }] : []),
      ]
    : [];
  // (*Join as conformers* as offered when the menu opened; its molecules known since not to be one compound, in the same place - no
  //  item under it moved - saying so, not to be chosen)
  const joinNot = !!joinKnownNot?.();
  const joinItem = (run: () => void): Item =>
    joinNot ? { name: "Join as conformers (not one compound)", keys: "", run: () => {}, disabled: true } : { name: "Join as conformers", keys: "", run };
  // (structures superposed, taken apart, and what they are told apart by)
  const superposeItems = (superpose?: () => void, of?: MenuSuperposition): Item[] => [
    ...(superpose ? [{ name: "Superpose", keys: "", run: superpose }] : []),
    ...(of ? [choiceItem(toldApartChoice(of)), { name: "Separate", keys: "", run: of.onSeparate }] : []),
  ];
  // (the molecule's own, in groups, each a line above it where something is over it: what is shown on it; how it is turned; what
  //  it is made of; its conformers; what its calculations gave; and what is made of it - each row where it applies, as before)
  const group = (items: Item[]): Item[] => items.map((item, k) => (k === 0 ? { ...item, divider: true } : item));
  // (its bond orders given and its hydrogens added, or it said to be whole without - of a PDB entry, its ligand's, and said to be: the
  //  same rows on the ligand's atoms; and its chains', on theirs)
  const ligand = molecule3d?.ofLigand;
  const completing: Item[] = molecule3d
    ? [
        ...(molecule3d.onOrdersFromSmiles ? [{ name: ligand ? "Ligand's bond orders from SMILES…" : "Bond orders from SMILES…", keys: "", run: molecule3d.onOrdersFromSmiles }] : []),
        ...(molecule3d.onEstimateOrders ? [{ name: ligand ? "Estimate ligand's bond orders from distances" : "Estimate bond orders from distances", keys: "", run: molecule3d.onEstimateOrders }] : []),
        ...(molecule3d.onAddHydrogens
          ? [{ name: ligand ? "Add hydrogens to ligand…" : "Add hydrogens…", keys: "", run: molecule3d.onAddHydrogens }]
          : molecule3d.hydrogensWait
            ? [{ name: ligand ? "Add hydrogens to ligand… (needs its bond orders)" : "Add hydrogens… (needs its bond orders)", keys: "", run: () => {}, disabled: true }]
            : []),
        ...(molecule3d.onAddToChains ? [{ name: "Add hydrogens to chains…", keys: "", run: molecule3d.onAddToChains }] : []),
        ...(molecule3d.onAddToWaters ? [{ name: "Add hydrogens to waters…", keys: "", run: molecule3d.onAddToWaters }] : []),
        ...(molecule3d.onWholeWithoutH ? [{ name: "Complete without hydrogens", keys: "", run: molecule3d.onWholeWithoutH }] : []),
      ]
    : [];
  const moleculeOwn: Item[] = molecule3d
    ? [
        ...group([
          ...(molecule3d.chains ?? []).map((set) => choiceItem(set)),
          ...stereoItem,
          ...(molecule3d.overlay
            ? [
                {
                  changes: false,
                  name: `Show ${molecule3d.overlay.on ? "one" : "all"} ${molecule3d.overlay.conformers ? "conformer" : "frame"}${molecule3d.overlay.on ? "" : "s"}`,
                  keys: "",
                  run: () => molecule3d.overlay!.set(!molecule3d.overlay!.on),
                },
              ]
            : []),
          ...(molecule3d.overlayByShare
            ? [byShareItem(molecule3d.overlayByShare)]
            : []),
          ...(molecule3d.onShowChip ? [{ name: "Show chip", keys: "", run: molecule3d.onShowChip }] : []),
          ...(molecule3d.framesConformers
            ? [{ name: "Frames are conformers", keys: "", run: () => molecule3d.framesConformers!.set(!molecule3d.framesConformers!.on), checked: molecule3d.framesConformers.on }]
            : []),
        ]),
        ...group([
          // (in words, beside turning it like the drawing: no picture of it reads at a glance - the maintainer, 2026-10-28)
          { name: "Reset orientation", changes: false, keys: "", run: molecule3d.onResetTurn },
          ...(molecule3d.onTurnLikeDrawing ? [{ name: "Turn like the drawing", keys: "", run: molecule3d.onTurnLikeDrawing }] : []),
        ]),
        // (made again, or drawn; what its file leaves out, completed)
        ...group([
          ...(molecule3d.onRemake ? [{ name: "Make again from the drawing", keys: "", run: molecule3d.onRemake }] : []),
          ...(molecule3d.onDrawFormula ? [{ name: "Draw as formula", keys: "", run: molecule3d.onDrawFormula }] : []),
          ...(molecule3d.onOrdersFromDictionary ? [{ name: "Bond orders from the CCD", keys: "", run: molecule3d.onOrdersFromDictionary }] : []),
          ...completing,
        ]),
        ...group([
          ...(molecule3d.onJoinConformers ? [joinItem(molecule3d.onJoinConformers)] : []),
          ...superposeItems(molecule3d.onSuperpose, molecule3d.superposition),
          ...(molecule3d.stack ? [{ name: molecule3d.stack.spread ? "Stack again" : "Lay out as a grid", keys: "", run: molecule3d.stack.run }] : []),
        ]),
        ...group([
          ...(molecule3d.lists ?? []).map((l) => ({ part: "results" as const, name: l.name, changes: false, keys: "", run: l.open })),
          ...(molecule3d.output ? [{ part: ["results", "texts"] as const, name: `Show ${molecule3d.output.name}`, keys: "", run: molecule3d.output.show }] : []),
        ]),
      ]
    : [];
  // What each target's menu has: the frequent, as icons along its top -
  // Delete at its right end, always - and the rest listed under them.
  // (what is selected lined up with each other: one row, the ways easing open under it)
  const lineUpItem = (extra?: Partial<Item>): Item[] => (lineUp ? [choiceItem(lineUpChoice(lineUp), extra)] : []);
  // (shown larger or smaller: one row, its magnifications easing open under it - its true size among them)
  const magnifyItems: Item[] = magnify ? [choiceItem(magnifyChoice(magnify), { divider: true })] : [];
  // (the side an atom's label runs to: one row, the sides easing open under it)
  const labelSideItems: Item[] = labelSide ? [choiceItem(labelSideChoice(labelSide))] : [];
  // (its labels regular or bold: one row, the two easing open under it)
  const labelWeightItems = (extra?: Partial<Item>): Item[] => (labelWeight ? [choiceItem(labelWeightChoice(labelWeight), extra)] : []);
  // Which menu it is (utils/menuScope `MenuOf`, docs/EDITOR-2D.md, *What a right-click gives*): an atom's, a bond's, a ring's, a
  // reaction arrow's, a plus sign's, words', a shape's or a catalytic cycle's hold only their own rows - for every one of them
  // selected, where several of one kind are; atoms and bonds selected, less than whole structures, theirs together (`parts`);
  // whole structures selected, on one of them or the page beside them, the structures'; the page beside a selection of one kind,
  // or of atoms and bonds, the selection's. A selection of other kinds together keeps the menu it had (`mixed`), as do the kinds
  // not named here.
  // (none said: a thing's own - or, on the page beside a selection, the menu it gave before)
  const fromPage = target.kind == null;
  const menuOf: MenuOf = scope?.menu ?? (fromPage && target.selection === "here" ? "mixed" : "thing");
  const mixed = menuOf === "mixed";
  // (things that stand alone on the page: cut and copy beside their own icons, where they are selected)
  const alone =
    target.kind === "arrow" ||
    target.kind === "plus" ||
    target.kind === "caption" ||
    target.kind === "shape" ||
    target.kind === "cycle" ||
    target.kind === "pdf" ||
    target.kind === "picture" ||
    target.kind === "text" ||
    target.kind === "ink" ||
    target.kind === "slide";
  // (a molecule in 3D's own menu - "This molecule" - holds its own cut and copy; an atom's or a bond's of it, nothing of the selection's)
  const molecule = target.kind === "molecule3d" && !target.parts3d;
  const ownRule = !mixed && (fromPage || target.kind === "atom" || target.kind === "bond" || target.kind === "ring" || alone || molecule || target.kind === "conversation");
  const atomsAndBonds = ownRule && menuOf === "parts" && (target.kind === "atom" || target.kind === "bond");
  const structures = ownRule && menuOf === "structure" && (fromPage || target.kind === "atom" || target.kind === "bond");
  const pageSelection = ownRule && fromPage && menuOf === "selection";
  // (one structure, or one thing selected: "Slide around this"; several - and a selection of several kinds, as before - "these")
  const oneStructure = scope?.count === "This structure";
  const these = (structures ? oneStructure : pageSelection && !scope?.more) ? "this" : "these";
  // (several of one kind - arrows, "+" signs, words, shapes, cycles - on whose own menu the selection's rows are not: lined up there)
  const lineUpOwn = (extra?: Partial<Item>): Item[] => (ownRule && menuOf === "kind" ? lineUpItem(extra) : []);
  // (*Number compounds*, a scheme's by its arrow or a cycle's: from the number in a field under it, as it is pressed, given with Enter,
  //  as a size typed in the words' menu is)
  const numberRow = (numbered: { from: number; run: (from: number) => void; found?: NumbersOffered } | undefined): Item[] =>
    numbered
      ? [
          {
            name: "Number compounds",
            keys: "",
            run: () => setNumbering((m) => !m),
            keep: true,
            divider: true,
            after: (
              <ChoicesEasing open={numbering} name="Number compounds" intoView className="px-3">
                <div className="flex items-center gap-2 pb-1">
                  <StartAt
                    from={numbered.from}
                    onNumber={(from) => {
                      onClose();
                      numbered.run(from);
                    }}
                  />
                </div>
                <ChoicesEasing open={!!numbered.found}>{numbered.found && <Offered {...numbered.found} />}</ChoicesEasing>
              </ChoicesEasing>
            ),
          },
        ]
      : [];
  // (over everything else on the page, or under it: on a thing's own menu, on its kind's, on a structure's and on the selection's -
  //  there for all of the selection, once - with how it is lined up)
  const orderItems: Item[] = onFrontBack
    ? [
        { name: "Bring to front", keys: "", run: () => onFrontBack(true) },
        { name: "Send to back", keys: "", run: () => onFrontBack(false) },
      ]
    : [];
  const lieOwn = (): Item[] => [...lineUpOwn(), ...(mixed ? [] : orderItems)];
  const paste: Item = { name: "Paste", keys: shortcut("V"), run: clipboard.onPaste, icon: MENU_ICONS.paste };
  const donorsLine: Item[] = donorsSaid ? [{ name: donorsSaid, keys: "", run: () => {}, disabled: true, divider: true }] : [];
  // an atom's own: its charge - the + and - keys do it too - the arrows from it, its colour; its label and its electron
  const atomOwn: Item[] = [
    { name: "Charge one up", keys: "+", run: () => onCharge(1), icon: MENU_ICONS.chargeUp },
    { name: "Charge one down", keys: "\u2212", run: () => onCharge(-1), icon: MENU_ICONS.chargeDown },
    // (atoms of one structure selected, less than all of it: that part cleaned up, the key on it)
    ...(onCleanUpPart ? [{ name: "Clean up this part", keys: keys ? cleanUpKey : "", run: onCleanUpPart, icon: MENU_ICONS.cleanUp }] : []),
    ...pushFrom,
    ...linkFrom,
    ...colour,
    del("Delete atom", keys),
    ...(onEditLabel ? [{ name: "Edit label", keys: "", run: onEditLabel }] : []),
    ...labelSideItems,
    ...labelWeightItems(),
    ...(onChain ? [{ name: "Chain from here", keys: "", run: onChain }] : []),
    { name: radical ? "No unpaired electron" : "Unpaired electron", keys: "", run: onRadical },
    ...(onExpand ? [{ name: "Expand abbreviation", keys: "", run: onExpand }] : []),
    ...(asTyped ? [{ name: `As typed: ${asTyped.typed}`, keys: "", run: asTyped.run }] : []),
    ...(labels?.here ? [{ name: "Label checked", keys: "", run: labels.here }] : []),
    // (its structure's: the mark right-clicked gives an atom's menu)
    ...nearlyItem(),
    ...bracketsItem,
    ...(stereo ? [{ name: stereo.name, keys: "", run: stereo.run, divider: true }] : []),
    ...numberItems(!!stereo),
    // (how the donors of the one centre of five or six right-clicked stand as they are drawn, the last)
    ...(scope?.more ? [] : donorsLine),
  ];
  // a bond's own: its kinds first, as icons - the other ways it is drawn as a compact row under them - its colour; the arrows
  // that leave it, listed; which of two crossing bonds is in front; a chair fused on it
  // (the bond's own kind drawn as the bond lies - a wedge narrow where it is, a double bond's second line on its side - pressed
  //  again, one step on in its round; each kind's key beside it only where the menu acts on that one bond)
  // (one of the other kinds, in the compact row: one the bond does not take is shown as not to be pressed, its reason in its tip)
  const otherKind = (k: BondKindName): Item => {
    const why = bondKind?.refused?.[k];
    return { name: BOND_KIND_NAMES[k], keys: "", run: () => bondKind?.choose(k), icon: BOND_ICONS[k], checked: bondKind?.current === k, compact: true, ...(why ? { disabled: true, tip: `${BOND_KIND_NAMES[k]}: ${why}` } : {}) };
  };
  const bondKinds: Item[] = bondKind
    ? [
        ...COMMON_BOND_KINDS.map((k): Item => ({
          name: BOND_KIND_NAMES[k],
          keys: bondKind.one === false ? "" : (BOND_KIND_KEYS[k] ?? ""),
          run: () => bondKind.choose(k),
          icon: bondKind.current === k && bondKind.lie ? bondIconAsLying(k, bondKind.lie) : BOND_ICONS[k],
          checked: bondKind.current === k,
        })),
        { name: "More kinds of bond", keys: "", run: () => setMore((m) => !m), icon: BOND_ICONS.more, checked: more, keep: true },
        ...OTHER_BOND_KINDS.map(otherKind),
      ]
    : [];
  const bondOwn: Item[] = [
    ...bondKinds,
    ...colour,
    del("Delete bond", keys),
    ...[...pushFrom, ...linkFrom].map((i): Item => ({ ...i, icon: undefined })),
    ...nearlyItem(),
    ...bracketsItem,
    ...(crossing ? [choiceItem(crossingChoice(crossing), { divider: true })] : []),
    ...(stereo ? [{ name: stereo.name, keys: "", run: stereo.run, divider: true }] : []),
    // (the three ways, never two: the two cis are different compounds on a ring that carries a group)
    ...(projection?.fuse ?? []).map((f, k) => ({ name: f.name, keys: "", run: f.run, divider: k === 0 })),
  ];
  // (the rings the menu is on - a ring right-clicked inside, the rings a selection holds whole, a structure's: drawn as chairs, or why not;
  //  their chairs flipped; laid flat - one group, after the rest)
  const chairItems: Item[] = asChair
    ? "run" in asChair
      ? [{ name: "Draw as chair", keys: "", run: asChair.run }]
      : // (one row, why in its tip: as Make atom label's)
        [{ name: "Draw as chair", keys: "", run: () => {}, disabled: true, tip: asChair.why }]
    : [];
  const ringRows: Item[] = [
    ...chairItems,
    ...(projection?.flip ? [{ name: "Flip chair", keys: "", run: projection.flip }] : []),
    ...(projection ? [{ name: "Draw flat", keys: "", run: projection.flat }] : []),
  ].map((i, k) => (k === 0 ? { ...i, divider: true } : i));
  // atoms and bonds selected together, less than whole structures: what an atom's rows and a bond's do to every one of them -
  // the atoms' charges and unpaired electrons, the bonds' kind - their part cleaned up, their colour, Delete, how large they are
  // shown; what is about the one atom or bond right-clicked (an arrow from it, its label, the bonds crossing) is not here
  const partsOwn: Item[] = [
    { name: "Charge one up", keys: "+", run: () => onCharge(1), icon: MENU_ICONS.chargeUp },
    { name: "Charge one down", keys: "\u2212", run: () => onCharge(-1), icon: MENU_ICONS.chargeDown },
    ...bondKinds,
    // (and cleaned up once as the chemist sets it, under it: CleanUpWithOptions, where the part has anything to set)
    ...(onCleanUpPart ? [{ name: "Clean up this part", keys: keys ? cleanUpKey : "", run: onCleanUpPart, icon: MENU_ICONS.cleanUp }, ...withOptions] : []),
    ...colour,
    del("Delete", keys),
    { name: radical ? "No unpaired electron" : "Unpaired electron", keys: "", run: onRadical },
    ...bracketsItem,
    ...magnifyItems,
    ...labelWeightItems({ divider: !magnify }),
    ...numberItems(false),
    // (the rings the selection holds whole: drawn as chairs, flipped, laid flat - every other ring keeping its form)
    ...ringRows,
  ];
  // whole structures' own: cleaned up, made in 3D, coloured, deleted - Paste first on the page beside them - then what is about the
  // structure, and what is about one structure only where the menu is one's
  const structureOwn: Item[] = [
    ...(fromPage ? [paste] : []),
    { name: oneStructure ? "Clean up this structure" : "Clean up these structures", keys: keyCleansPart ? "" : cleanUpKey, run: onCleanUp, icon: MENU_ICONS.cleanUp },
    ...withOptions,
    ...in3d(oneStructure ? "3D structure" : "3D structures"),
    ...colour,
    del(oneStructure ? "Delete structure" : "Delete"),
    ...(oneStructure && onAddText ? [{ name: "Add text", keys: "", run: onAddText }] : []),
    ...nameItems,
    ...magnifyItems,
    ...labelWeightItems({ divider: !magnify }),
    ...(stereo ? [{ name: stereo.name, keys: "", run: stereo.run, divider: true }] : []),
    ...(properties ? [{ name: properties.name, keys: "", run: properties.run, divider: !stereo }] : []),
    ...(oneStructure && fischer ? [{ name: "Read as Fischer projection", keys: "", run: fischer.run, divider: !stereo && !properties }] : []),
    ...numberItems(!!stereo || !!properties || (oneStructure && !!fischer)),
    ...(oneStructure ? ringRows : []),
    ...(parts?.onJoin ? [{ name: "Make one structure", keys: "", run: parts.onJoin, divider: true }] : []),
    ...(oneStructure && parts?.onSeparate ? [{ name: "Separate", keys: "", run: parts.onSeparate, divider: !parts.onJoin }] : []),
    ...pageMapItems,
    ...donorsLine,
    ...(oneStructure && figure ? [{ name: figure.from, keys: "", run: () => {}, disabled: true, divider: true }, ...(figure.run ? [{ name: "Checked against the figure", keys: "", run: figure.run }] : [])] : []),
    ...(oneStructure ? [...labelItems, ...nearlyItem(!figure && !labels)] : []),
    ...(oneStructure ? stackItem : []),
  ];

  const rows: Item[] =
    target.kind === "measure3d"
      ? [{ ...del("Delete measurement"), changes: false }, ...(measure3d ? [{ name: SET_NAME[measure3d.atoms], keys: "", run: measure3d.onSet }] : [])]
      : target.kind === "molecule3d" && molecule3d && target.parts3d
      ? [
          // an atom or a bond of it right-clicked: what acts on the atoms and bonds selected in it, and nothing of the molecule's -
          // its own menu is had off its atoms, on its mark, or on it selected whole by a long press (the maintainer, 2026-12-02 and
          // 2026-12-11): measured and set; R and S, and their numbers, shown or hidden on them - the kind of number is the molecule's;
          // where they are a PDB entry's, their residue, their ligand, their chain selected, and what is seen of a chain's; and what is
          // under them completed: their ligand - which of them, only its atoms can say - or the chains; and those of an entry cut,
          // copied and deleted, as icons
          ...(molecule3d.taken
            ? [
                { name: "Cut", keys: shortcut("X"), run: molecule3d.onCut, icon: MENU_ICONS.cut },
                { name: "Copy", changes: false, keys: shortcut("C"), run: molecule3d.onCopy, icon: MENU_ICONS.copy },
                del("Delete"),
              ]
            : []),
          ...measureItems,
          ...(stereo ? [{ name: stereo.name, keys: "", run: stereo.run, divider: true }] : []),
          ...(numbers?.items ?? []).map((it, k) => ({ name: it.name, keys: "", run: it.run, ...(k === 0 && !stereo ? { divider: true } : {}) })),
          ...group([
            ...[...(molecule3d.select ? [molecule3d.select] : []), ...(molecule3d.chains ?? [])].map((set) => choiceItem(set)),
            ...(molecule3d.ribbonColour ? [{ name: molecule3d.ribbonColour.name, keys: "", run: molecule3d.ribbonColour.run }] : []),
          ]),
          ...group(ligand ? completing : []),
        ]
      : target.kind === "molecule3d" && molecule3d
      ? [
          // the molecule's own: its look and its turn, cut, copied and deleted, as icons; then its rows in groups, and what is made
          // of it last
          ...moleculeRow,
          { name: "Cut", keys: keys ? shortcut("X") : "", run: molecule3d.onCut, icon: MENU_ICONS.cut },
          { name: "Copy", changes: false, keys: keys ? shortcut("C") : "", run: molecule3d.onCopy, icon: MENU_ICONS.copy },
          del("Delete molecule", keys),
          ...moleculeOwn,
          ...group([
            ...(onAddText ? [{ name: "Add text", keys: "", run: onAddText }] : []),
            // (rendered, by a plugin added that renders)
            ...(onRender ? [{ part: "molecules" as const, name: "Render…", keys: "", run: onRender }] : []),
            ...magnifyItems.map((i) => ({ ...i, divider: false })),
            ...lieOwn(),
            // (a picture of it is made to be exported; and it taken into a workflow)
            ...(onExport ? [{ part: "files" as const, name: "Export…", changes: false, keys: "", run: onExport }] : []),
            ...(onUseAsInput ? [{ part: "steps" as const, name: "Use as input", keys: "", run: onUseAsInput }] : []),
          ]),
        ]
      : target.kind === "arrow"
      ? [
          ...colour,
          // (the key takes what is under the pointer: the one head, on the line to it alone)
          del("Delete arrow", !arrow?.onRemoveHead?.byKey),
          ...(arrow?.onRemoveHead ? [{ name: "Remove this head", keys: arrow.onRemoveHead.byKey ? deleteKey : "", run: arrow.onRemoveHead.run }] : []),
          ...(arrow?.onAddHead ? [{ name: "Add a head", keys: "", run: arrow.onAddHead }] : []),
          ...(arrow?.onAddStep ? [{ name: "Add a reaction step", keys: "", run: arrow.onAddStep }] : []),
          ...(arrow?.onAddText ? [{ name: "Add text", keys: "", run: arrow.onAddText }] : []),
          // (what it is - its kind, its heads, its line's weight - each one row the choices ease open under; dashed or not; straight again)
          ...(arrow
            ? [
                ...arrowChoices(arrow).map((set) => choiceItem(set)),
                { name: "Dashed line", keys: "", run: () => arrow.setDash(!arrow.dash), checked: arrow.dash, keep: true },
                ...(arrow.onStraighten ? [{ name: "Straighten", keys: "", run: arrow.onStraighten }] : []),
              ]
            : []),
          // (its reaction's atom map: made; shown or hidden, another taken, written in 3D - or said to be incomplete)
          ...(arrow?.atomMap
            ? arrow.atomMap.standing === "refused"
              ? [
                  // (made while the arrow meant a reaction: kept, said not to be one now, never shown - taken off by the chemist)
                  { name: arrow.branched ? "No map with several heads" : "Not a reaction now", keys: "", run: () => {}, disabled: true, divider: true },
                  ...(arrow.atomMap.onRemove ? [{ name: "Remove map", keys: "", run: arrow.atomMap.onRemove }] : []),
                ]
              : arrow.atomMap.standing === "ready" || arrow.atomMap.standing === "incomplete"
              ? mapShownItems({ ...arrow.atomMap, standing: arrow.atomMap.standing }, true)
              : [
                  { name: "Atom map", keys: "", run: arrow.atomMap.onMake, divider: true },
                  // (one of a drawing changed since, still shown: taken off it)
                  ...(arrow.atomMap.standing === "changed" && arrow.atomMap.shown ? [{ name: "Hide atom map", keys: "", run: () => arrow.atomMap!.onShow(false) }] : []),
                ]
            : []),
          // (its scheme's compounds numbered in reading order: where one is drawn by it)
          ...numberRow(arrow?.numberCompounds),
          ...group([...lieOwn(), { name: "Arrow style…", keys: "", run: onArrowStyle }, ...nearlyItem()]),
        ]
      : target.kind === "plus"
      ? [del("Delete plus"), ...lieOwn()]
      : target.kind === "caption"
      ? [
          { name: "Edit text", keys: "", run: onEditText, icon: MENU_ICONS.edit },
          ...(words
            ? [
                { name: "Bold", keys: shortcut("B"), run: words.onBold, icon: MENU_ICONS.bold, checked: words.bold },
                { name: "Italic", keys: shortcut("I"), run: words.onItalic, icon: MENU_ICONS.italic, checked: words.italic },
                // (a table's cells are no list's lines)
                ...(tableLines ? [] : [{ name: "Bullets", keys: "", run: words.onList, icon: MENU_ICONS.bullets, checked: words.list }]),
              ]
            : []),
          ...colour,
          del("Delete text"),
          // (how its lines lie: one row, after its size, line spacing and typeface - `font`, drawn before the list - the ways easing
          //  open under it; raised and lowered letters are the keys' and the menu's of words being written)
          ...(captionAlign ? [choiceItem(alignChoice(captionAlign))] : []),
          // (a table's rows and columns, easing open under one row; and its lines, their three ways under another)
          ...(tableChanges?.length ? [choiceItem(tableChoice(tableChanges))] : []),
          ...(tableLines ? [choiceItem(tableLinesChoice(tableLines))] : []),
          ...group([
            ...lieOwn(),
            ...(onFreeText ? [{ name: "Free from its structure", keys: "", run: onFreeText }] : []),
            ...(onFitWords ? [{ name: "As wide as its words", keys: "", run: onFitWords }] : []),
            ...(onShowSource ? [{ part: "pdfs" as const, name: "Show in the PDF", keys: "", run: onShowSource }] : []),
          // (made an atom's label - grey where the words read as no label, why in its tip)
          ...(asLabel ? [{ name: "Make atom label", keys: "", run: "run" in asLabel ? asLabel.run : () => {}, ...("why" in asLabel ? { disabled: true, tip: asLabel.why } : {}) }] : []),
          // (a name or a SMILES, drawn beside the words, which stay)
          ...(onDrawWords ? [{ name: "Draw as structure", keys: "", run: onDrawWords }] : []),
          ...nearlyItem(),
          ]),
        ]
      : target.kind === "pdf"
      ? [
          ...(pdf
            ? [
                { name: "Read", changes: false, keys: "", run: pdf.onRead, icon: MENU_ICONS.read },
                // (its pages turned, one on top: at the first or the last, the way on is not there)
                ...(!pdf.spread && !pdf.icon
                  ? [
                      { name: "Previous page", keys: "\u2190", run: pdf.onPrevious ?? (() => {}), icon: MENU_ICONS.previous, disabled: !pdf.onPrevious },
                      { name: "Next page", keys: "\u2192", run: pdf.onNext ?? (() => {}), icon: MENU_ICONS.next, disabled: !pdf.onNext },
                    ]
                  : []),
                { name: pdf.icon ? "Show full size" : "Minimize to an icon", keys: "", run: pdf.onIcon, icon: pdf.icon ? MENU_ICONS.fullSize : MENU_ICONS.toIcon },
              ]
            : []),
          del("Delete PDF"),
          // (right-clicked on a link: it followed - a click never follows one - first)
          ...group(pdf?.link ? [{ name: pdf.link.name, keys: "", run: pdf.link.run, ...(pdf.link.tip ? { tip: pdf.link.tip } : {}) }] : []),
          // (what is picked on it - words selected, structures picked, a box drawn: one of them at a time - copied or put on the
          //  page, each named for what it takes; the key's hint only where the key does it - words copied, as nothing else is
          //  selected then)
          ...group([
            ...(pdf?.onCopy ? [{ name: "Copy words", changes: false, keys: shortcut("C"), run: pdf.onCopy }] : []),
            ...(pdf?.onCopyStructures ? [{ name: "Copy structures", keys: "", run: pdf.onCopyStructures }] : []),
            ...(pdf?.onPutStructures ? [{ name: "Put structures on the page", keys: "", run: pdf.onPutStructures }] : []),
            ...(pdf?.onCopyBox ? [{ name: "Copy picture", changes: false, keys: "", run: pdf.onCopyBox }] : []),
            ...(pdf?.onPutBox ? [{ name: "Put picture on the page", keys: "", run: pdf.onPutBox }] : []),
          ]),
          // (what is read from it)
          ...group([
            ...(pdf && onReadStructure ? [{ name: "Read as structure", keys: "", run: onReadStructure }] : []),
            ...(pdf?.onStructures ? [{ name: "3D structures", keys: "", run: pdf.onStructures }] : []),
            ...(pdf?.onCompounds ? [{ name: "Compounds as a set", keys: "", run: pdf.onCompounds }] : []),
          ]),
          // (its pages: laid out, numbered, taken as a new PDF, written on)
          ...group([
            ...(pdf && !pdf.icon ? [{ name: pdf.spread ? "Gather pages" : "Spread pages", keys: "", run: pdf.onSpread }] : []),
            ...(pdf?.onRows ? [{ name: "Put pages in rows", keys: "", run: pdf.onRows }] : []),
            ...(pdf ? [{ name: "Page numbers…", keys: "", run: pdf.onNumbers }, { name: "Pages…", keys: "", run: pdf.onPages }] : []),
            ...(pdf?.onWrite && !pdf.icon ? [{ name: "Write on it", keys: "", run: pdf.onWrite }] : []),
          ]),
          ...group(lieOwn()),
          // (it as a file: saved, printed - greyed where its author does not allow printing, why said in the manual)
          ...group([
            ...(pdf ? [{ name: "Save as PDF…", changes: false, keys: "", run: pdf.onSave }] : []),
            ...(pdf?.onPrint ? [{ name: "Print…", keys: "", run: pdf.onPrint, disabled: pdf.printNot }] : []),
          ]),
        ]
      : target.kind === "text"
      ? [
          ...(text
            ? [
                { name: "Read", changes: false, keys: "", run: text.onRead, icon: MENU_ICONS.read },
                { name: text.icon ? "Show full size" : "Minimize to an icon", keys: "", run: text.onIcon, icon: text.icon ? MENU_ICONS.fullSize : MENU_ICONS.toIcon },
                ...(text.onStructures ? [{ name: "3D structures", keys: "", run: text.onStructures }] : []),
                // (a text that reads as a table - a CSV, a TSV - put on the page as a set holding it, for the steps that take tables)
                ...(text.onTable ? [{ name: "Put on the page as a table", keys: "", run: text.onTable }] : []),
              ]
            : []),
          del("Delete text"),
          ...group(lieOwn()),
        ]
      : target.kind === "picture"
      ? [
          // (its Copy, beside Cut, writes it for other programs and for Meno alike: no copy of another name)
          del("Delete picture"),
          // (saved as a file; read; where it came from; a film, played or paused where it lies)
          ...(picture ? [{ part: "files" as const, name: picture.film ? "Save film…" : "Save picture…", changes: false, keys: "", run: picture.onSave }] : []),
          ...(onReadStructure ? [{ name: "Read as structure", keys: "", run: onReadStructure }] : []),
          ...(onShowSource ? [{ part: "pdfs" as const, name: "Show in the PDF", keys: "", run: onShowSource }] : []),
          ...(picture?.film && picture.playing != null ? [{ name: picture.playing ? "Pause" : "Play", keys: "", run: () => picture.onPlay(!picture.playing) }] : []),
          ...group(lieOwn()),
        ]
      : target.kind === "slide" && printFrame
      ? [
          // (what lies in it printed; its paper - one row, the four easing open under it; a journal's column instead, its widths and one
          //  typed under theirs; what lies on it selected)
          { name: "Print…", keys: "", run: printFrame.onPrint },
          del("Delete print frame"),
          choiceItem(paperChoice(printFrame)),
          choiceItem(columnChoice(printFrame), {
            more: (shut) => (
              <TypedWidth
                done={(said) => {
                  const width = readWidth(said);
                  if (width == null || width < COLUMN_LEAST || width > COLUMN_MOST) return;
                  printFrame.onPaper({ width });
                  shut();
                }}
              />
            ),
          }),
          { name: "Select what is on it", keys: "", run: printFrame.onSelectOn },
          // (a column written at its own width: presenting/columnPicture)
          ...(onExport && isColumn(printFrame.paper) ? [{ name: "Export…", changes: false, keys: "", run: onExport }] : []),
        ]
      : target.kind === "slide" && slide
      ? [
          { name: "Present from here", keys: "", run: slide.onPresent, icon: MENU_ICONS.present },
          { name: "Earlier in the talk", keys: "", run: slide.onEarlier ?? (() => {}), icon: MENU_ICONS.earlier, disabled: !slide.onEarlier },
          { name: "Later in the talk", keys: "", run: slide.onLater ?? (() => {}), icon: MENU_ICONS.later, disabled: !slide.onLater },
          { name: "Show the page around it", keys: "", run: slide.onAround, icon: MENU_ICONS.around, checked: slide.around },
          del("Delete slide"),
          { name: "Duplicate", keys: "", run: slide.onDuplicate },
          // (its shape: one row, 16:9 and 4:3 easing open under it; what lies on it selected; a slide is made to be exported)
          choiceItem(slideShapeChoice(slide)),
          { name: "Select what is on it", keys: "", run: slide.onSelectOn },
          { name: "Steps", keys: "", run: slide.onSteps },
          ...(onExport ? [{ part: "files" as const, name: "Export…", changes: false, keys: "", run: onExport }] : []),
          // (all the talk's, a page each: docs/PRESENTING.md, *Slides as a PDF*)
          { name: "Slides as PDF…", keys: "", run: slide.onPdf },
        ]
      : target.kind === "shape" && shape
      ? [
          ...colour,
          del(shape.brackets ? "Delete brackets" : "Delete shape"),
          // (its line's width - as the bonds', as one is made, or its own - one row the widths ease open under; dashed or not; a
          //  rectangle's corners; its place among the shapes)
          choiceItem(shapeLineChoice(shape)),
          ...(shape.brackets ? [choiceItem(bracketFormChoice(shape.brackets)), ...(shape.brackets.corner ? [choiceItem(bracketWordChoice(shape.brackets.corner))] : [])] : []),
          { name: "Dashed line", keys: "", run: shape.onDash, checked: shape.dash, keep: true },
          ...(shape.onCorners ? [{ name: "Corners…", keys: "", run: shape.onCorners }] : []),
          ...nearlyItem(),
          ...group(lieOwn()),
        ]
      : target.kind === "unit" && unit
      ? [
          del("Delete brackets"),
          ...(unit.onCount ? [{ name: "Write count\u2026", keys: "", run: unit.onCount }] : []),
          choiceItem(bracketFormChoice(unit)),
          { name: "Select what is in them", keys: "", run: unit.onSelect },
        ]
      : target.kind === "ink"
      ? [...colour, del("Delete writing"), ...lieOwn(), ...nearlyItem(true)]
      : target.kind === "conversation" && conversation
      ? [
          // (what a click on its tab and the key do there: read in the column, deleted - not while it talks, as the key does not)
          { name: "Read", changes: false, keys: "", run: conversation.onRead, icon: MENU_ICONS.read },
          { ...del("Delete conversation"), disabled: conversation.talking },
        ]
      : target.kind === "cycle" && cycle
      ? [
          ...colour,
          // (one of that way there already: not put there again - the other way, yes)
          cycle.inHere ? { name: "Arrow coming in (one is here)", keys: "", run: () => {}, disabled: true } : { name: "Arrow coming in", keys: "", run: cycle.onIn },
          cycle.outHere ? { name: "Arrow going out (one is here)", keys: "", run: () => {}, disabled: true } : { name: "Arrow going out", keys: "", run: cycle.onOut },
          ...(cycle.onRemoveArrow ? [{ name: "Remove this arrow", keys: "", run: cycle.onRemoveArrow }] : []),
          // (the atom map of its arrow there: the rows a reaction arrow's has)
          ...(cycle.atomMap
            ? cycle.atomMap.standing === "ready" || cycle.atomMap.standing === "incomplete"
              ? mapShownItems({ ...cycle.atomMap, standing: cycle.atomMap.standing }, true)
              : [
                  { name: "Atom map", keys: "", run: cycle.atomMap.onMake, divider: true },
                  ...(cycle.atomMap.standing === "changed" && cycle.atomMap.shown ? [{ name: "Hide atom map", keys: "", run: () => cycle.atomMap!.onShow(false) }] : []),
                ]
            : []),
          // (the structures on it numbered, from the top round)
          ...numberRow(cycle.numberCompounds),
          ...group([...lieOwn(), { name: cycle.ccw ? "Turn clockwise" : "Turn anticlockwise", keys: "", run: cycle.onTurn }]),
          // (how far its arrows stop short of what is on it: one row, the gaps easing open under it)
          choiceItem(cycleGapChoice(cycle), { divider: true }),
          // (ends set by hand given back the cycle's gap: the arrow's right-clicked, or all)
          ...(cycle.onResetEnd ? [{ name: "Reset this arrow's gap", keys: "", run: cycle.onResetEnd, divider: true }] : []),
          ...(cycle.onResetAll ? [{ name: "Reset all arrow gaps", keys: "", run: cycle.onResetAll, ...(cycle.onResetEnd ? {} : { divider: true }) }] : []),
          del("Delete cycle"),
        ]
      : target.kind === "set"
      ? [
          ...(shownOnPage ? [{ name: "Show on the page", keys: "", run: () => shownOnPage.set(!shownOnPage.shown), checked: shownOnPage.shown }] : []),
          ...(setCleanUp ? [{ name: "Clean up its structures", keys: setCleanUp.key ? cleanUpKey : "", run: setCleanUp.run }] : []),
          // (read in the column: offered where that is)
          ...(onOpenAsTable ? [{ part: ["steps", "texts"] as const, name: "Open as a table", changes: false, keys: "", run: onOpenAsTable }] : []),
          // (what it holds on the page written, or a picture of it - as the menus of what lies in it have it)
          ...(onExport ? [{ part: "files" as const, name: "Export…", changes: false, keys: "", run: onExport }] : []),
          ...(setHoldsOwn ? [] : [{ ...del("Delete set"), divider: !!onOpenAsTable }]),
          ...(onSaveProcedure ? [{ name: "Save as procedure…", keys: "", run: onSaveProcedure }] : []),
          ...(keepInFile ? [{ name: "Don't keep in the file", keys: "", run: () => keepInFile.set(!keepInFile.kept), checked: !keepInFile.kept, divider: true }] : []),
          // (a set that holds its molecules itself, on no page: they go with it - said in words, listed last, not as an icon alone, before it is deleted)
          ...(setHoldsOwn ? [{ name: `Delete set and the ${setHoldsOwn} it holds`, keys: deleteKey, run: onDelete, del: true, divider: true }] : []),
        ]
      : target.kind === "step"
      ? [
          ...(step?.onStop
            ? [{ part: "calculations" as const, name: "Stop", keys: "", run: step.onStop, icon: MENU_ICONS.stop }]
            : [{ part: "calculations" as const, name: "Run", keys: "", run: onRunStep, icon: MENU_ICONS.run }, ...(step?.onRunFrom ? [{ part: "calculations" as const, name: "Run from here", keys: "", run: step.onRunFrom, icon: MENU_ICONS.runFrom }] : [])]),
          { name: "Options…", keys: "", run: onStepOptions, icon: MENU_ICONS.options },
          del("Delete step"),
          ...(step?.onShowLog ? [{ part: ["results", "texts"] as const, name: "Show log", keys: "", run: step.onShowLog }] : []),
          // (what its card says that a chemist copies: no words on the page are selected)
          ...(target.lines ?? []).map((l, i) => ({ name: l.name, changes: false, keys: "", run: () => void copyText(l.text), ...(i === 0 ? { divider: true } : {}) })),
          ...(step?.adopt ?? []).map((a, i) => ({ part: "calculations" as const, name: `Adopt ${a.job}`, keys: "", run: a.run, ...(i === 0 ? { divider: true } : {}) })),
          ...(step?.onShowFiles ? [{ part: ["results", "calculations"] as const, name: "Show files", changes: false, keys: "", run: step.onShowFiles }] : []),
          ...(onSaveProcedure ? [{ name: "Save as procedure…", keys: "", run: onSaveProcedure, divider: !!step?.onShowLog }] : []),
          ...(onRepeatSteps ? [{ name: "Repeat these steps", keys: "", run: onRepeatSteps }] : []),
          ...(step?.keepRaw
            ? [{ part: "calculations" as const, name: "Don't keep raw outputs", keys: "", run: () => step.keepRaw!.set(!step.keepRaw!.kept), checked: !step.keepRaw.kept, divider: true }]
            : []),
        ]
      : target.kind === "wire"
      ? [...(shownOnPage ? [{ part: "results" as const, name: "Show its results on the page", keys: "", run: () => shownOnPage.set(!shownOnPage.shown), checked: shownOnPage.shown }] : []), { ...del("Delete wire"), divider: !!shownOnPage }]
      : target.kind === "chip"
      ? [
          // (what it says, as text - its results, why it failed - and its energies as a table: copied from here, as no words on the page are selected)
          ...(target.copy ? [{ name: "Copy", changes: false, keys: "", run: () => void copyText(target.copy!.all) }] : []),
          ...(target.copy?.energies ? [{ name: "Copy energies", changes: false, keys: "", run: () => void copyText(target.copy!.energies!) }] : []),
          ...(target.properties ? propertyItems(target.lines ?? [], target.properties) : []),
          // (shown again from the menu of its structure, *Show properties*, or its molecule, *Show chip*)
          ...(target.onHideChip ? [{ name: "Hide", keys: "", run: target.onHideChip, divider: !!target.copy || !!target.properties }] : []),
        ]
      : target.kind === "push" && orbital
        ? [
            ...(orbital.onSwap ? [{ name: "Swap phases", keys: "", run: orbital.onSwap, icon: MENU_ICONS.swapPhases }] : []),
            ...colour,
            del("Delete orbital", keys),
            // (which it is and how large: each one row the choices ease open under)
            ...orbitalChoices(orbital).map((set) => choiceItem(set)),
            ...(orbital.onLay ? [{ name: "Lay as Meno does", keys: "", run: orbital.onLay, divider: true }] : []),
            ...group(mixed ? [] : orderItems),
          ]
      : target.kind === "push" && link
        ? [
            // (where its heads are and how they are drawn: each one row the choices ease open under; dashed or not)
            ...linkChoices(link).map((set) => choiceItem(set)),
            { name: "Dashed", keys: "", run: () => link.setDash(!link.dash), checked: link.dash, keep: true },
            ...colour,
            del("Delete arrow", keys),
            ...(link.onUnside ? [{ name: "Lay as Meno does", keys: "", run: link.onUnside, divider: true }] : []),
            ...group([...lieOwn(), ...nearlyItem()]),
          ]
      : target.kind === "push" && push
        ? [
            { name: "Full head", keys: "", run: () => push.setHalf(false), icon: MENU_ICONS.pushArrow, checked: !push.half },
            { name: "Fishhook (half head)", keys: "", run: () => push.setHalf(true), icon: MENU_ICONS.fishhook, checked: push.half },
            ...colour,
            del("Delete arrow", keys),
            ...(push.source ? [choiceItem(pushSourceChoice(push.source))] : []),
            ...(push.pair ? [{ name: "Lone pair", keys: "", run: () => push.pair!.set(!push.pair!.shown), checked: push.pair.shown, keep: true }] : []),
            ...(push.onUnbend ? [{ name: "Bend as Meno does", keys: "", run: push.onUnbend }] : []),
            ...group([...lieOwn(), ...nearlyItem()]),
          ]
      : target.kind === "ring"
        ? [...colour, ...labelWeightItems({ divider: true }), ...ringRows]
      : structures
        ? structureOwn
      : pageSelection
        ? [paste]
      : target.kind == null
        ? [paste, { name: "Select all", changes: false, keys: shortcut("A"), run: clipboard.onSelectAll, icon: MENU_ICONS.selectAll }, ...canvas]
      : atomsAndBonds
        ? partsOwn
      : target.kind === "atom" && ownRule
        ? atomOwn
      : target.kind === "bond" && ownRule
        ? bondOwn
        : [
          // (a selection of several kinds, right-clicked on an atom or a bond of it: the menu as it was)
          // an atom's charge - the + and - keys do it too - and its radical
          ...(target.kind === "atom" && !wholeSel
            ? [
                { name: "Charge one up", keys: "+", run: () => onCharge(1), icon: MENU_ICONS.chargeUp },
                { name: "Charge one down", keys: "\u2212", run: () => onCharge(-1), icon: MENU_ICONS.chargeDown },
              ]
            : []),
          ...(target.kind === "bond" && bondKind && !wholeSel
            ? [
                // a bond's kinds first, as icons; the other ways it is drawn as a compact row under them
                // (the bond's own kind drawn as the bond lies - a wedge narrow where it is, a double bond's second line on its side -
                //  pressed again, one step on in its round; each kind's key beside it only where the menu acts on that one bond)
                ...COMMON_BOND_KINDS.map((k): Item => ({
                  name: BOND_KIND_NAMES[k],
                  keys: bondKind.one === false ? "" : (BOND_KIND_KEYS[k] ?? ""),
                  run: () => bondKind.choose(k),
                  icon: bondKind.current === k && bondKind.lie ? bondIconAsLying(k, bondKind.lie) : BOND_ICONS[k],
                  checked: bondKind.current === k,
                })),
                { name: "More kinds of bond", keys: "", run: () => setMore((m) => !m), icon: BOND_ICONS.more, checked: more, keep: true },
                ...OTHER_BOND_KINDS.map(otherKind),
              ]
            : []),
          ...[
            { name: "Clean up this structure", keys: keys && !onCleanUpPart && !keyCleansPart ? cleanUpKey : "", run: onCleanUp, icon: MENU_ICONS.cleanUp },
            ...(onCleanUpPart ? [{ name: "Clean up this part", keys: keys ? cleanUpKey : "", run: onCleanUpPart, icon: MENU_ICONS.cleanUp }] : []),
            ...withOptions,
            ...in3d("3D structure"),
            ...pushFrom,
            ...linkFrom,
            ...colour,
          ].map((i): Item => (target.kind === "bond" && bondKind && !wholeSel ? { ...i, icon: undefined } : i)),
          del(target.kind === "atom" ? "Delete atom" : "Delete bond", keys),
          ...(target.kind === "bond" && crossing && !wholeSel ? [choiceItem(crossingChoice(crossing), { divider: true })] : []),
          ...(target.kind === "atom" && !wholeSel
            ? [
                ...(onEditLabel ? [{ name: "Edit label", keys: "", run: onEditLabel }] : []),
                ...labelSideItems,
                ...(onChain ? [{ name: "Chain from here", keys: "", run: onChain }] : []),
                { name: radical ? "No unpaired electron" : "Unpaired electron", keys: "", run: onRadical },
                ...(onExpand ? [{ name: "Expand abbreviation", keys: "", run: onExpand }] : []),
                ...(asTyped ? [{ name: `As typed: ${asTyped.typed}`, keys: "", run: asTyped.run }] : []),
              ]
            : []),
          ...stereoItem,
          ...(projection
            ? [
                ...(projection.flip ? [{ name: "Flip chair", keys: "", run: projection.flip }] : []),
                // (the three ways, never two: the two cis are different compounds on a ring that carries a group)
                ...(projection.fuse ?? []).map((f) => ({ name: f.name, keys: "", run: f.run })),
                { name: "Draw flat", keys: "", run: projection.flat },
              ]
            : []),
          ...partsItems,
          ...pageMapItems,
          ...(onAddText && !wholeSel ? [{ name: "Add text", keys: "", run: onAddText }] : []),
          ...(wholeSel ? [] : nameItems),
          ...(figure ? [{ name: figure.from, keys: "", run: () => {}, disabled: true, divider: true }, ...(figure.run ? [{ name: "Checked against the figure", keys: "", run: figure.run }] : [])] : []),
          ...labelItems,
          ...nearlyItem(!figure && !labels),
          ...stackItem,
          ...magnifyItems,
          ...labelWeightItems({ divider: !magnify }),
        ];
  // (a thing's own items reach every selected thing of its kind - an atom's charge, a bond's kind, a shape's line, words' bold -
  //  and what is about the one thing stays its own; clean up, 3D, colour and Delete reach the whole selection: each said for what
  //  it reaches where the selection holds more - "Charge one up on 3 atoms", "Delete selection" - docs/EDITOR-2D.md, *Selecting*)
  const ownRows: Entry[] = offeredOf(entriesOf(MENU_PART[target.kind ?? "page"], rows)).map((i): Entry => {
    // (and an atom's or a bond's of a molecule in 3D: its own rows the molecule's, acting on it alone)
    if (!scope?.more || target.kind == null || target.parts3d) return i;
    // (several of one kind: the first line counts them, and each row keeps its plain name - Delete is just that)
    if (ownRule) return (menuOf === "kind" || atomsAndBonds) && i.del ? { ...i, name: "Delete" } : i;
    if (i.del) return { ...i, name: "Delete selection" };
    if (i.name === "Clean up this structure") return { ...i, name: "Clean up these structures" };
    if (i.name === "3D structure") return { ...i, name: "3D structures" };
    if (target.kind === "atom" && (i.name === "Charge one up" || i.name === "Charge one down" || i.name === "Unpaired electron" || i.name === "No unpaired electron")) return { ...i, name: `${i.name} on ${scope.ofKind}` };
    return i;
  });
  // (a step in the talk for what stands alone on the page, an arrow or words or a molecule in 3D: last among its own rows, as the
  //  selection's rows - where the others have it - are not on its menu)
  // (and, several of what stands alone on the page chosen - words, arrows - a box round them, above the brackets: with a selection of
  //  several kinds, and whole structures, it is among the selection's rows)
  const steps: Entry[] = ownRule && (alone || molecule) && onStep ? [...ownRows, ...entriesOf("slides", [choiceItem(stepChoice(onStep, onMorph))]).filter(offered)] : ownRows;
  const boxed = ownRule && alone && menuOf === "kind" && onBoxAround;
  const under = steps.findIndex((i) => i.name.startsWith("Brackets around"));
  const boxAt = under < 0 ? steps.length : under;
  const own: Entry[] = boxed ? [...steps.slice(0, boxAt), { part: "drawing", name: `Box around ${these}`, keys: "", run: boxed }, ...steps.slice(boxAt)] : steps;
  // (the selection's own: cut and copy, after the thing's icons - on empty space, its clean up, 3D, colour and Delete beside them -
  //  and its listed items under a line; none twice)
  // (by the rule: cut and copy beside what stands alone on the page - an arrow, a plus sign, words, structures - and not beside an
  //  atom or a bond, parts of a structure, whose keys still cut and copy; the selection's listed rows only on whole structures'
  //  menu and the selection's)
  const here = target.selection === "here" && (!ownRule || structures || pageSelection || alone);
  const listsSelection = here && (!ownRule || structures || pageSelection);
  const ownNames = new Set(own.map((i) => i.name));
  const selIcons: Entry[] = entriesOf("drawing", here
    ? [
        { name: "Cut", keys: keys ? shortcut("X") : "", run: clipboard.onCut, icon: MENU_ICONS.cut },
        { name: "Copy", changes: false, keys: keys ? shortcut("C") : "", run: clipboard.onCopy, icon: MENU_ICONS.copy },
        // (on empty space: the selection's own clean up, 3D and colour - whole structures' are their own, before these)
        ...(fromPage && !structures && drawing
          ? [
              { name: "Clean up these structures", keys: keyCleansPart ? "" : cleanUpKey, run: onCleanUp, icon: MENU_ICONS.cleanUp },
              ...in3d("3D structures"),
            ]
          : []),
        ...(fromPage && !structures ? colour : []),
        ...(fromPage && !structures ? [{ ...del("Delete selection"), keys: deleteKey }] : []),
      ]
    : [],
  ).filter((i) => offered(i) && !ownNames.has(i.name));
  const lies = !!lineUp || orderItems.length > 0;
  // (a rule over the first of `items` that is offered, where `when` says)
  const led = (when: boolean, items: Item[]): Item[] => offeredOf(entriesOf("drawing", items)).map((i, k) => (k === 0 && when ? { ...i, divider: true } : i));
  const selList: Entry[] = listsSelection
    ? offeredOf(entriesOf("drawing", [
        // (on empty space: the selection's own clean up with options first, under its Clean-up among the icons)
        ...(fromPage && !structures && drawing ? withOptions : []),
        ...(structures ? [] : partsItems),
        ...(structures ? [] : pageMapItems),
        // (the names of the structures selected, put under them - of those right-clicked, among their own)
        ...(drawing && !structures ? nameItems : []),
        ...(drawing ? [{ name: "Copy as SMILES", changes: false, keys: "", run: clipboard.onCopySmiles }] : []),
        // (its words under it come once they are known, eased in, and so do its names where it has two: ./NamesRow)
        ...(drawing && clipboard.onCopyName
          ? [{ name: "Copy as name", changes: false, keys: "", run: clipboard.onCopyName, own: <NamesRow name="Copy as name" of={named} take={clipboard.onCopyName} done={onClose} /> }]
          : []),
        ...(onExport ? [{ part: "files" as const, name: "Export…", changes: false, keys: "", run: onExport }] : []),
        ...(onRender ? [{ part: "molecules" as const, name: "Render…", keys: "", run: onRender }] : []),
        // (how it lies on the page: lined up, over the rest or under it, turned over - with no drawing in it, lined up and what is made round it, one group)
        ...group([...lineUpItem(), ...orderItems]),
        ...(drawing
          ? [
              { name: "Turn over left to right", keys: "", run: () => onTurnOver("vertical"), divider: !lies },
              { name: "Turn over top to bottom", keys: "", run: () => onTurnOver("horizontal") },
            ]
          : []),
        ...led(drawing || !lies, [
          ...(onSlideAround ? [{ part: "slides" as const, name: `Slide around ${these}`, keys: "", run: onSlideAround }] : []),
          ...(onStep ? [choiceItem(stepChoice(onStep, onMorph), { part: "slides" })] : []),
          ...(onPrintFrameAround ? [{ part: "slides" as const, name: `Print frame around ${these}`, keys: "", run: onPrintFrameAround }] : []),
          ...(onBoxAround ? [{ name: `Box around ${these}`, keys: "", run: onBoxAround }] : []),
        ]),
        ...(onBracketsAround ? [{ name: `Brackets around ${these}`, keys: "", run: onBracketsAround }] : []),
        // (several PDFs: what is read from them, as one PDF's menu names it, and a new PDF of them)
        ...group([
          ...(onPdfsCompounds ? [{ part: "pdfs" as const, name: "Compounds as a set", keys: "", run: onPdfsCompounds }] : []),
          ...(onCombinePdfs ? [{ part: "pdfs" as const, name: "Combine into one PDF", keys: "", run: onCombinePdfs }] : []),
        ]),
        ...(target.kind == null ? group([...entriesOf("molecules", [...(onJoinConformers ? [joinItem(onJoinConformers)] : []), ...superposeItems(onSuperpose, superposition)])]) : []),
        ...led(true, [
          ...(onUseAsInput ? [{ part: "steps" as const, name: "Use as input", keys: "", run: onUseAsInput }] : []),
          ...(onSelectionAsTable ? [{ part: ["steps", "texts"] as const, name: "Open as a table", keys: "", run: onSelectionAsTable }] : []),
          ...(drawing
            ? [
                { part: "files" as const, name: "Save as abbreviation…", keys: "", run: onSaveAbbreviation },
                { part: "files" as const, name: "Save as template…", keys: "", run: onSaveTemplate },
              ]
            : []),
        ]),
      ]), (i) => offered(i) && !ownNames.has(i.name))
    : [];
  const row = own.filter((i) => i.icon && !i.compact);
  const compact = own.filter((i) => i.icon && i.compact);
  const row2 = more ? compact : [];
  // (the thing's own icons and the selection's, on as few lines as the menu's width holds: one, where they fit)
  const selSet = new Set(selIcons);
  // (the menu as wide as one line of its icons needs - up to the widest, ten - and never narrower than it was)
  const least = Math.max(WIDTH, Math.min(ICONS_WIDEST, oneLineWidth(row.length, selIcons.length)) + 2 * ICONS_PAD + 2);
  const lines = iconLines(row, selIcons, (i) => !!i.del, room ?? least - 2 - 2 * ICONS_PAD);
  const list = withRules(own.filter((i) => !i.icon));
  const selRules = withRules(selList);
  // (the first line: what the menu acts on - the thing alone, or the selection counted)
  const firstLine = scope ? scope.count : null;
  const stepNote = target.kind === "step" ? step?.note : undefined;
  // (words' size, line spacing and typeface, under the icons)
  const font = target.kind === "caption" && !looking ? words?.font : undefined;
  const run = (item: Item) => () => {
    if (!item.keep) onClose();
    item.run();
  };
  // (on a page looked at, nothing left that it may do: no menu)
  // (with nothing left to offer it is not open: said to who opened it, before anything of it is seen, so that Escape and the keys are the page's)
  const nothing = looking && !own.length && !selIcons.length && !selList.length;
  useLayoutEffect(() => {
    if (nothing) onClose();
  }, [nothing, onClose]);
  if (nothing) return null;
  return (
    <ChoicesOpen value={{ open: choosing, setOpen: setChoosing }}>
    <motion.div
      ref={ref}
      {...RISE}
      {...held}
      role="menu"
      aria-label={
        structures
          ? "Structure"
          : target.selection === "here" && !(ownRule && !fromPage)
          ? "Selection"
          : target.kind === "atom"
            ? "Atom"
            : target.kind === "bond"
              ? "Bond"
              : target.kind === "arrow"
                ? "Arrow"
                : target.kind === "plus"
                  ? "Plus"
                  : target.kind === "caption"
                    ? "Text"
                  : target.kind === "pdf"
                    ? "PDF"
                  : target.kind === "picture"
                    ? "Picture"
                  : target.kind === "text"
                    ? "Text"
                  : target.kind === "set"
                    ? "Set"
                  : target.kind === "step"
                    ? "Step"
                  : target.kind === "wire"
                    ? "Wire"
                  : target.kind === "molecule3d"
                    ? target.parts3d
                      ? scope?.more
                        ? "Selection"
                        : target.bond != null
                          ? "Bond"
                          : "Atom"
                      : "Molecule"
                  : target.kind === "chip"
                    ? target.properties
                      ? "Properties"
                      : "Frames"
                    : target.kind === "measure3d"
                      ? "Measurement"
                    : target.kind === "push"
                      ? orbital
                        ? orbital.form
                          ? orbitalName(orbital.form)
                          : "Orbitals"
                      : link
                        ? "Arrow between atoms"
                        : "Electron-pushing arrow"
                    : target.kind === "ring"
                      ? "Ring"
                    : target.kind === "slide"
                      ? printFrame
                        ? "Print frame"
                        : "Slide"
                    : target.kind === "shape"
                      ? shape?.brackets
                        ? "Brackets"
                        : "Shape"
                    : target.kind === "unit"
                      ? "Brackets"
                    : target.kind === "ink"
                      ? "Writing"
                    : target.kind === "cycle"
                      ? "Catalytic cycle"
                    : target.kind === "conversation"
                      ? "Conversation"
                      : "Canvas"
      }
      tabIndex={-1}
      className="absolute z-50 rounded-md border border-gh-line bg-white py-1 shadow-lg text-sm text-gh-black outline-none"
      style={{
        left: target.x + MENU_OFF,
        top: target.y - MENU_OFF,
        minWidth: least,
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {/* (taller than the canvas, it scrolls inside, by a rail of Meno's: the system's bar took its width from the rows, and Delete at
          the icons' right end lay past it) */}
      <ScrollRail maxHeight={target.within.height - 2 * MENU_MARGIN - FRAME}>
      {/* what it acts on, said first */}
      {firstLine && <ScopeLine text={firstLine} />}
      {/* the frequent, as icons - named as the pointer rests on one - the selection's after the thing's, a small gap between,
          on one line where they fit and Delete at its right end (menuIconLines) */}
      {lines.length > 0 && (
        <div
          role="group"
          aria-label="Frequent"
          className={`px-1 ${list.length + selRules.length ? "pb-1 mb-1 border-b border-gh-line" : ""}`}
          // (as wide as the menu, never widening it past the thing's own icons)
          style={{ width: 0, minWidth: `max(100%, ${iconsWidth(Math.max(row.length, selIcons.length)) + 2 * ICONS_PAD}px)` }}
        >
          {lines.map((line, k) => (
            <div key={k} className={`flex items-center gap-0.5 ${k > 0 ? "mt-0.5" : ""}`}>
              {line.map(({ item, starts }) => {
              const fromSelection = selSet.has(item);
              const tip = item.keys ? `${item.name} (${item.keys})` : item.name;
              const button = (
              <button
                key={item.name}
                role="menuitem"
                aria-label={item.name}
                aria-pressed={item.checked}
                data-tip={item.disabled ? undefined : tip}
                // (its keys said to a screen reader too, as the system's tooltip said them)
                aria-description={item.keys ? `${item.name} (${item.keys})` : undefined}
                disabled={item.disabled}
                // (one begun by its press is not begun again by its click - but by a key, it is)
                onClick={item.press ? (e) => e.detail === 0 && run(item)() : run(item)}
                onPointerDown={
                  item.press
                    ? (e) => {
                        if (e.button !== 0) return;
                        // (a drag from it, let go where it is put down: begun at once, the menu gone)
                        e.preventDefault();
                        onClose();
                        item.press!(e);
                      }
                    : undefined
                }
                data-of={fromSelection ? "selection" : undefined}
                className={`${item.del && !item.disabled ? "ml-auto " : starts ? "ml-1 " : ""}meno-press shrink-0 rounded-md flex items-center justify-center outline-none transition-colors duration-150 ease-meno disabled:pointer-events-none disabled:text-gh-line disabled:hover:bg-transparent ${item.checked ? "bg-gh-base text-gh-black" : "text-gh-black hover:bg-gh-base focus:bg-gh-base"}`}
                style={{ width: ROW, height: ROW }}
              >
                {item.icon}
              </button>
              );
              // (one not to be pressed is named from round it: a disabled button is not sent the pointer in every engine)
              return item.disabled ? (
                <span key={item.name} data-tip={tip} className={`${item.del ? "ml-auto " : starts ? "ml-1 " : ""}shrink-0 flex`}>
                  {button}
                </span>
              ) : (
                button
              );
              })}
            </div>
          ))}
        </div>
      )}
      {font && (
        // (its size, line spacing and typeface: each one row, as its alignment after them is)
        <div role="group" aria-label="Font">
          {font}
        </div>
      )}
      {/* (what running the step drops, said before it is pressed: as wide as the menu, never widening it) */}
      {stepNote && (
        <div className="px-3 pb-1.5 text-[11px] leading-4 text-gh-gray whitespace-normal" style={{ width: 0, minWidth: "100%" }}>
          {stepNote}
        </div>
      )}
      <AnimatePresence initial={false}>
      {row2.length > 0 && (
        <motion.div
          key="other-kinds"
          role="group"
          aria-label="Other kinds"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: ROW + 4, opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
          className="flex items-center gap-0.5 px-1 overflow-clip"
        >
          {row2.map((item) => (
            // (one not to be pressed says why from round it, as in the row above)
            <span key={item.name} data-tip={item.disabled ? item.tip : item.name} className="shrink-0 flex">
              <button
                role="menuitem"
                aria-label={item.name}
                aria-pressed={item.checked}
                aria-description={item.disabled ? item.tip : undefined}
                disabled={item.disabled}
                onClick={run(item)}
                className={`meno-press shrink-0 rounded-md flex items-center justify-center outline-none transition-colors duration-150 ease-meno disabled:pointer-events-none disabled:text-gh-line ${item.checked ? "bg-gh-base text-gh-black" : "text-gh-black hover:bg-gh-base focus:bg-gh-base"}`}
                style={{ width: ROW, height: ROW }}
              >
                {item.icon}
              </button>
            </span>
          ))}
        </motion.div>
      )}
      </AnimatePresence>
      {/* (the rows: one come or gone while the menu is open - a set of choices that changes with another - eases in or out) */}
      <AnimatePresence initial={false}>
        {list.map((item) => (
          <motion.div
            key={item.name}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={ROW_EASE}
            className={EASING_BOX}
            // (one not to be pressed is named from round it, as an icon is: a disabled button is not sent the pointer in every engine)
            data-tip={item.disabled ? item.tip : undefined}
          >
            {item.divider && <div role="separator" className="my-1 border-t border-gh-line" />}
            {item.own ?? (item.choice ? (
              <MenuChoice set={item.choice} more={item.more} />
            ) : (
              <button
                role="menuitem"
                // (one begun by its press is not begun again by its click - but by a key, it is)
                onClick={item.press ? (e) => e.detail === 0 && run(item)() : run(item)}
                onPointerDown={
                  item.press
                    ? (e) => {
                        if (e.button !== 0) return;
                        // (a drag from it, let go where it is put down: begun at once, the menu gone)
                        e.preventDefault();
                        onClose();
                        item.press!(e);
                      }
                    : undefined
                }
                // (one that says how something stands, not done: shown, not taken)
                disabled={item.disabled}
                // (where it goes, as the pointer rests on it: a link's address - IconTips)
                data-tip={item.disabled ? undefined : item.tip}
                className="w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none disabled:text-gh-gray disabled:hover:bg-transparent disabled:pointer-events-none"
              >
                <span>{item.name}</span>
                {/* (a row that is on or off: its tick easing in and out as it is turned) */}
                {item.checked != null && !item.keys ? (
                  <CheckIcon aria-label={item.checked ? "Chosen" : undefined} aria-hidden={!item.checked} data-chosen={item.checked} className={`h-4 w-4 text-gh-gray transition-opacity duration-150 ease-meno ${item.checked ? "opacity-100" : "opacity-0"}`} />
                ) : (
                  <kbd className="font-sans text-xs text-gh-gray">{item.keys}</kbd>
                )}
              </button>
            ))}
            {item.note && (
              <div className="px-3 pb-1.5 -mt-1 text-[11px] leading-4 text-gh-gray whitespace-normal" style={{ width: 0, minWidth: "100%" }}>
                {item.note}
              </div>
            )}
            {item.after}
          </motion.div>
        ))}
      </AnimatePresence>
      {/* the selection's listed items, after a rule */}
      {selRules.map((item, k) => [
        (item.divider || (k === 0 && list.length > 0)) && <div key={`${item.name}-sel-divider`} role="separator" className="my-1 border-t border-gh-line" />,
        item.own || item.choice ? <div key={`sel-${item.name}`}>{item.own ?? <MenuChoice set={item.choice!} more={item.more} />}</div> : <button
          key={`sel-${item.name}`}
          role="menuitem"
          onClick={run(item)}
          disabled={item.disabled}
          className="w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none disabled:text-gh-gray disabled:hover:bg-transparent"
        >
          <span>{item.name}</span>
          <kbd className="font-sans text-xs text-gh-gray">{item.keys}</kbd>
        </button>,
        item.after && <div key={`sel-${item.name}-after`}>{item.after}</div>,
      ])}
      </ScrollRail>
    </motion.div>
    </ChoicesOpen>
  );
}
