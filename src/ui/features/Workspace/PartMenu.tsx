import type { ArrowKind, ArrowWeight } from "../../../lib/chem/reactionArrow";
import { compoundNumberTyped } from "../../../lib/chem/reactionScheme";
import { SHAPE_WIDTHS_PT } from "../../../lib/chem/shapes";
import { AnimatePresence, motion } from "motion/react";
import { RISE } from "../../theme/motion";
import { useLeaving } from "../../theme/leaving";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CheckIcon } from "@heroicons/react/24/outline";
import { BOND_ICONS, bondIconAsLying, MENU_ICONS } from "./menuIcons";
import type { MenuOf, MenuScope } from "./utils/menuScope";
import { withRules } from "./menuRules";
import { ICONS_WIDEST, MENU_ICON, iconLines, iconsWidth, oneLineWidth } from "./menuIconLines";
import { BOND_KIND_KEYS, BOND_KIND_NAMES, COMMON_BOND_KINDS, OTHER_BOND_KINDS, type BondKindName } from "./utils/bondKinds";
import { swallowPress } from "./utils/press";
import { guideNotice } from "../../../lib/guide/guide";
import { NOT_ALLOWED } from "../../../lib/pdf/print";
import { MAGNIFICATIONS, magnificationText } from "./utils/magnified";
import { LABEL_SIDE_NAMES } from "./utils/labelSide";
import type { LabelSide } from "../../../lib/layout/names";
import { arrowMovesMenu, enterGives, wheelClosesMenu } from "./utils/menuKeys";
import { copying, writeClipboard } from "../../../lib/clipboard";
import type { ChipCopy, CopyLine } from "./store/types";
import { MENU_MARGIN, MENU_OFF } from "./menuAt";
import { useMenuAt, type MenuAnchor } from "./useMenuAt";
import { useIdentitiesAnswered } from "./chem/identityOff";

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
  kind: "atom" | "bond" | "arrow" | "plus" | "caption" | "pdf" | "picture" | "text" | "molecule3d" | "measure3d" | "chip" | "set" | "step" | "wire" | "push" | "ring" | "slide" | "shape" | "ink" | "cycle" | null;
  /** Its id: for a measurement, its molecule's; for a ring, one of its atoms'. */
  id: number | null;
  /** A ring right-clicked inside: its key (utils/rings). */
  ring?: string;
  /** A measurement's own id. */
  measure?: number;
  /** A molecule's frames chip's: what its Copy items put on the clipboard. */
  copy?: ChipCopy;
  /** A step's: what its card says that its menu copies, each an item of its own. */
  lines?: CopyLine[];
  /** A molecule in 3D's atom under the pointer as it was right-clicked, by index: which of its ligands the menu is about. */
  atom?: number;
  /** A molecule in 3D's bond under the pointer as it was right-clicked, by index (no atom under it). */
  bond?: number;
  /**
   * A molecule in 3D right-clicked on an atom or a bond: the menu of the atoms and bonds selected in it (store `chosen3d`),
   * the molecule's own rows after theirs, acting on it alone - it is not selected (`selection` none).
   */
  parts3d?: true;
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
/** A compact row under the icons: a molecule in 3D's magnifications. (The other kinds of bond, under the first row, are as large as it.) */
const ROW2 = 28;

/** What the clipboard's items in the menu do. */
export type MenuClipboard = {
  onCut: () => void;
  onCopy: () => void;
  onCopySmiles: () => void;
  onPaste: () => void;
  onSelectAll: () => void;
};

/**
 * One thing the menu does: with an icon, along its top (`del`, Delete, at
 * the right end of them); without, in the list under them, a rule above it
 * where `divider` says.
 */
/** The gaps a cycle's arrows can keep from what is on it, in bonds, as its menu offers them. */
const CYCLE_GAPS: readonly (readonly [number, string])[] = [
  [0.25, "Arrows close"],
  [0.5, "Arrows a little apart"],
  [0.75, "Arrows apart"],
  [1, "Arrows well apart"],
];

type Item = { name: string; keys: string; run: () => void; note?: string; divider?: boolean; checked?: boolean; icon?: ReactNode; del?: boolean; disabled?: boolean; press?: (e: React.PointerEvent) => void; compact?: boolean; keep?: boolean; after?: ReactNode };

/** What the workspace does as a whole, offered on empty space: a rule above it where `divider` says. */
/** A command of the canvas's menu - with a note under it, where it says what pressing it drops. */
export type CanvasCommand = { name: string; keys: string; run: () => void; divider?: boolean; note?: string };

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
  /** What is selected of it measured and its value opened to be typed, to set it; unset, where it cannot be set (a torsion angle about a ring's bond). */
  onSetChosen?: () => void;
  /** Turned back to face as its file has it. */
  onResetTurn: () => void;
  /** Turned once round about the screen's up, and back as it was - with the others selected with it, each about its own centre. */
  onTurnOnce: () => void;
  /** It alone, cut or copied. */
  onCut: () => void;
  onCopy: () => void;
  /** It selected whole, alone - the atoms and bonds selected in it let go: from the menu of one of its atoms or bonds. */
  onSelectWhole: () => void;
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
  /** Said to be whole without hydrogens - it has none to add (lib/chem/skeleton): unset, where it is no skeleton, or a PDB entry. */
  onWholeWithoutH?: () => void;
  /** Its frames all shown at once, or one: unset, where it has one only; `conformers`, whether they are a conformer set's. */
  overlay?: { on: boolean; conformers: boolean; set: (on: boolean) => void };
  /** *Frames are conformers*, ticked where they are marked so: unset, where its frames are not each alike (utils/asConformers `conformersOffered`). */
  framesConformers?: { on: boolean; set: (on: boolean) => void };
  /** *Join as conformers*: the molecules selected with it, one compound, made one set; unset, where they are not (utils/asConformers `joinable`). */
  onJoinConformers?: () => void;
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
  },
  divider: boolean,
): Item[] {
  return [
    { name: m.shown ? "Hide atom map" : "Show atom map", keys: "", run: () => m.onShow(!m.shown), divider },
    ...(m.maps > 1 ? [{ name: "Other map", keys: `${m.chosen + 1} of ${m.maps}`, run: m.onOther, keep: true }] : []),
    // (Before's atoms numbered as IUPAC numbers each molecule, the rest following - a complete map's only - and, once so, a line saying
    //  whether a rule decided every number)
    ...(m.onRenumber
      ? [m.standing === "ready" ? { name: "Renumber atoms", keys: "", run: m.onRenumber, ...(m.numbering ? { note: m.numbering } : {}) } : { name: "Renumber atoms (needs every atom mapped)", keys: "", run: () => {}, disabled: true }]
      : []),
    ...(m.standing === "ready"
      ? [{ name: m.paired ? `Export reaction in 3D… (${m.paired} ${m.paired === 1 ? "pair" : "pairs"} of conformers)` : "Export reaction in 3D…", keys: "", run: m.onExport }]
      : [
          { name: m.unpaired ?? "Not every atom mapped", keys: "", run: () => {}, disabled: true },
          { name: "Export reaction in 3D… (needs every atom mapped)", keys: "", run: () => {}, disabled: true },
        ]),
    // (the sides' conformers, said: how many pairs there are, before any is made; those not numbered; then paired, as said)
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
  return (
    <>
      <span className="text-xs text-gh-gray">Start at</span>
      <input
        aria-label="Start at"
        inputMode="numeric"
        autoFocus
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

export default function PartMenu({
  target,
  scope,
  records,
  stereo,
  projection,
  asChair,
  fischer,
  figure,
  numbers,
  onDelete,
  onCleanUp,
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
  onFreeText,
  onShowSource,
  onFitWords,
  captionAlign,
  onRunStep,
  onStepOptions,
  step,
  pdf,
  onCopyPicture,
  onReadStructure,
  text,
  onSaveProcedure,
  onRepeatSteps,
  keepInFile,
  shownOnPage,
  onOpenAsTable,
  setHoldsOwn,
  onUseAsInput,
  onJoinConformers,
  joinKnownNot,
  onSaveAbbreviation,
  onExport,
  onPush,
  push,
  onLink,
  link,
  arrow,
  pageMap,
  parts,
  onColour,
  onRender,
  picture,
  words,
  slide,
  onSlideAround,
  shape,
  cycle,
  onBoxAround,
  onCombinePdfs,
  canvas = [],
  clipboard,
  molecule3d,
  measure3d,
  magnify,
  labelSide,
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
  /** The words right-clicked, belonging to a structure, made free of it: free text where they are. */
  onFreeText?: () => void;
  /** Words taken out of a PDF: where they came from shown, marked, in the column. */
  onShowSource?: () => void;
  /** Words made as wide as something: as wide as their words again, a line for each line typed. */
  onFitWords?: () => void;
  /** How the words' lines lie, and setting it. */
  captionAlign?: { now: "left" | "center" | "right" | "justify"; set: (align: "left" | "center" | "right" | "justify") => void };
  /**
   * What the words right-clicked can do besides (docs/EDITOR-2D.md,
   * *Text*): a size, line spacing and typeface of their own, under the
   * menu's icons (`WordsFont`); all their letters bold, in italics, raised
   * or lowered - ticked where all are already; their lines a list, or plain
   * again.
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
    onSup: () => void;
    onSub: () => void;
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
  /** The picture right-clicked copied, for Meno and as a picture for other programs. */
  onCopyPicture?: () => void;
  /** The figure in the box drawn on the PDF right-clicked, or the picture right-clicked cut out of a PDF, read as a structure drawn beside it (docs/PDF.md, *Stage 5*). */
  onReadStructure?: () => void;
  /** What a text whose sheet was right-clicked can do: read in the column, made an icon or full size. */
  text?: { icon: boolean; onRead: () => void; onIcon: () => void; onStructures?: () => void; onTable?: () => void };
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
  /** A set right-clicked that holds its molecules itself, on no page (a large set's `collection`): what it holds, said ("118 molecules"), since they go with it when it is deleted. */
  setHoldsOwn?: string;
  /** The selection made a set, a workflow's input; unset, where it holds no whole structure or molecule in 3D. */
  onUseAsInput?: () => void;
  /** *Join as conformers*, on the page beside the molecules selected: they, one compound, made one set (utils/asConformers `joinOffered`). */
  onJoinConformers?: () => void;
  /**
   * Whether the molecules *Join as conformers* is offered for - here or on a molecule of them - are known since the menu opened
   * not to be one compound (utils/asConformers `joinKnownNot`): asked again as each structure's identity is answered while the
   * menu is open (chem/identityOff), the item then kept in its place, saying so, and not to be chosen.
   */
  joinKnownNot?: () => boolean;
  /** The selection saved as an abbreviation of the user's own. */
  onSaveAbbreviation: () => void;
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
   * What an arrow right-clicked can be (docs/EDITOR-2D.md, *Arrows*): its
   * kind, its heads - one or two; an equilibrium's half or full - dashed or
   * not, how heavy its line is, and straight again where it turns.
   */
  arrow?: {
    kind: ArrowKind | null;
    setKind: (kind: ArrowKind | null) => void;
    heads: 1 | 2;
    setHeads: (heads: 1 | 2) => void;
    full: boolean;
    setFull: (full: boolean) => void;
    dash: boolean;
    setDash: (dash: boolean) => void;
    weight: ArrowWeight | "regular";
    setWeight: (weight: ArrowWeight | "regular") => void;
    onStraighten?: () => void;
    /**
     * Its scheme's compounds numbered in reading order, under each (docs/EDITOR-2D.md, *Numbering a scheme's compounds*): the
     * number they start at now - the lowest of the scheme's numbers, or 1 - and numbered from the one given; where a compound is
     * drawn by it.
     */
    numberCompounds?: { from: number; run: (from: number) => void };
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
   * last; the page about it shown while it is, or not; the other
   * proportions; and what is on it selected.
   */
  slide?: { onPresent: () => void; onEarlier?: () => void; onLater?: () => void; around: boolean; onAround: () => void; standard: boolean; onShape: () => void; onSelectOn: () => void };
  /** A slide made round what is selected, last in the talk. */
  onSlideAround?: () => void;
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
    onFront: () => void;
    onBack: () => void;
  };
  /** What a catalytic cycle right-clicked on its line can do there: an arrow coming in or going out, the arrow there taken away, the way it goes turned round (lib/chem/cycle). */
  cycle?: { onIn: () => void; onOut: () => void; inHere?: boolean; outHere?: boolean; onRemoveArrow?: () => void; ccw: boolean; onTurn: () => void; gap: number; setGap: (gap: number) => void; onResetEnd?: () => void; onResetAll?: () => void };
  /** A rectangle, its corners rounded, made round what is selected. */
  onBoxAround?: () => void;
  /** What the workspace does as a whole - open, save as, fit, R and S, its style - offered on empty space. */
  canvas?: CanvasCommand[];
  clipboard: MenuClipboard;
  /** The molecule in 3D right-clicked, when it is one. */
  molecule3d?: MenuMolecule3D;
  /** The stack of drawings what was right-clicked is a record of (utils/stacks): whether it is laid out as a grid, and laid out so, or stacked again. */
  records?: { spread: boolean; run: () => void };
  /** R and S, E and Z shown on what was right-clicked - or the selection there - or hidden from it, in the words it says (utils/stereoShown); unset, where it has none. */
  stereo?: { name: string; run: () => void };
  /** The structure right-clicked is a projection (a chair the Projections tool put down: ../projections): laid out flat on the page, wedges for the depth - and, a chair that can be flipped, flipped; a ring bond of a chair that stands alone, a ring fused on it, the three ways (../projections/fuse); unset where it is none. */
  projection?: { flat: () => void; flip?: () => void; fuse?: { name: string; run: () => void }[] };
  /** A flat six-ring right-clicked inside that *Draw as chair* draws (projections/fromFlat): to do it, or why it is not offered (its configuration not drawn). */
  asChair?: { run: () => void } | { why: string };
  /** The structure right-clicked drawn as a Fischer projection - crosses of plain bonds on the page's axes, one above another (utils/fischer): read so, on the chemist's word. Unset, where it is not so drawn. */
  fischer?: { run: () => void };
  /** The structure right-clicked read from a figure (utils/figureNotes): where it came from - and, not yet said to be checked against it, saying so. */
  figure?: { from: string; run?: () => void };
  /** Atom numbers on the molecules in 3D right-clicked, or chosen or selected there - or the atom right-clicked: shown or hidden, in the words each says, and the kinds offered (utils/atomNumbersShown); unset, where there is none. */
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
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // (the width the icons have: the menu's, less the icons' margins - read before it is painted, so that no line is seen to move)
  const [room, setRoom] = useState<number | null>(null);
  useLayoutEffect(() => {
    const w = ref.current?.clientWidth;
    if (w && w - 2 * ICONS_PAD !== room) setRoom(w - 2 * ICONS_PAD);
  });
  // a bond's second row of kinds: shown at once where the bond is one of them, else as "more" is pressed
  const [more, setMore] = useState(() => !!bondKind?.current && OTHER_BOND_KINDS.includes(bondKind.current));
  // the magnifications offered, as "Magnification" is pressed
  const [magnifying, setMagnifying] = useState(false);
  const [siding, setSiding] = useState(false);
  // (the first number of a scheme's compounds, in a field under "Number compounds" as it is pressed)
  const [numbering, setNumbering] = useState(false);
  // opened at its point on the page, up and to the right; the view eases along where it would lie past the canvas (useMenuAt)
  useMenuAt(ref, target, anchor);
  // (going, chosen from or closed: it does nothing more as it fades - theme/leaving)
  const { leaving, held } = useLeaving();
  // (made again as each structure's identity is answered while it is open, where it lists *Join as conformers* - chem/identityOff: a
  //  large molecule's constitution, still being worked out as it opened, may say since that the molecules are not one compound)
  useIdentitiesAnswered((s) => (joinKnownNot ? s.answered : 0));
  // (opened: a guide's step waiting for it goes on)
  useEffect(() => guideNotice("menu"), []);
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
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const step = e.key === "ArrowDown" ? 1 : -1;
      // (from none, the first going down and the last going up)
      const next = at < 0 ? (step > 0 ? 0 : buttons.length - 1) : (at + step + buttons.length) % buttons.length;
      buttons[next]?.focus();
    };
    // (a press elsewhere only closes it: utils/press#swallowPress)
    const onPress = (e: PointerEvent) => {
      if (ref.current?.contains(e.target as Node)) return;
      swallowPress(e);
      onClose();
    };
    // (a list scrolled inside it - the typefaces' - is no turn of the wheel elsewhere)
    const onWheel = (e: WheelEvent) => {
      if (wheelClosesMenu(e.target, ref.current)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("wheel", onWheel, true);
    // (the keys the menu's - arrows go through its items from the first - with none of them lit as it opens)
    ref.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("wheel", onWheel, true);
    };
  }, [onClose, leaving]);

  const deleteKey = MAC ? "⌫" : "Del";
  const cleanUpKey = MAC ? "⇧⌘K" : "Ctrl+Shift+K";
  const shortcut = (key: string) => (MAC ? `⌘${key}` : `Ctrl+${key}`);
  // (a key acts on the selection: shown beside an item only where the item acts on it too - as every menu's items do, the
  //  thing's own reaching the selected of its kind: docs/EDITOR-2D.md, *Selecting*)
  const keys = target.selection !== "elsewhere";
  const drawing = target.drawing !== false;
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
  const stackItem: Item[] = records ? [{ name: records.spread ? "Stack again" : "Lay out as a grid", keys: "", run: records.run, divider: true }] : [];
  // (atom maps between structures on the page: made from two or more selected; those its structure is in, shown or hidden, another taken, written in 3D)
  const mapsHeld = pageMap?.held;
  const partsItems: Item[] = [
    ...(parts?.onJoin ? [{ name: "Make one structure", keys: "", run: parts.onJoin, divider: true }] : []),
    ...(parts?.onSeparate ? [{ name: "Separate", keys: "", run: parts.onSeparate, divider: !parts.onJoin }] : []),
  ];
  const pageMapItems: Item[] = [
    ...(pageMap?.onMake ? [{ name: "Atom map", keys: "", run: pageMap.onMake, divider: true }] : []),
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
  const stereoItem: Item[] = [
    ...(stereo ? [{ name: stereo.name, keys: "", run: stereo.run, divider: true }] : []),
    ...(fischer ? [{ name: "Read as Fischer projection", keys: "", run: fischer.run, ...(stereo ? {} : { divider: true }) }] : []),
    ...(numbers
      ? [
          ...numbers.items.map((it, k) => ({ name: it.name, keys: "", run: it.run, ...(k === 0 && !stereo ? { divider: true } : {}) })),
          ...numbers.kinds.map((k) => ({ name: k.name, keys: "", run: k.run, checked: k.checked })),
        ]
      : []),
  ];
  // a molecule in 3D: its look and its turn, as icons; a measurement of the atoms selected in it, its frames, what its calculation gave and its drawing, listed
  const measureName = ["", "", "Measure distance", "Measure angle", "Measure torsion angle"];
  const moleculeRow: Item[] = molecule3d
    ? [
        // (the other look, one step away: the 3D style's secondary, or back to its primary)
        { name: molecule3d.otherLook.name, keys: "", run: molecule3d.otherLook.run, icon: MENU_ICONS[molecule3d.otherLook.atoms] },
        { name: "Turn once", keys: "", run: molecule3d.onTurnOnce, icon: MENU_ICONS.turnOnce },
      ]
    : [];
  const measureItems: Item[] = molecule3d
    ? [
        ...(molecule3d.chosen >= 2 && molecule3d.chosen <= 4
          ? [{ name: measureName[molecule3d.chosen], keys: "", run: molecule3d.onMeasure }]
          : []),
        ...(molecule3d.chosen >= 2 && molecule3d.chosen <= 4 && molecule3d.onSetChosen
          ? [{ name: SET_NAME[molecule3d.chosen], keys: "", run: molecule3d.onSetChosen }]
          : []),
      ]
    : [];
  // (*Join as conformers* as offered when the menu opened; its molecules known since not to be one compound, in the same place - no
  //  item under it moved - saying so, not to be chosen)
  const joinNot = !!joinKnownNot?.();
  const joinItem = (run: () => void): Item =>
    joinNot ? { name: "Join as conformers (not one compound)", keys: "", run: () => {}, disabled: true } : { name: "Join as conformers", keys: "", run };
  const moleculeOwn: Item[] = molecule3d
    ? [
        ...(molecule3d.overlay
          ? [
              {
                name: `Show ${molecule3d.overlay.on ? "one" : "all"} ${molecule3d.overlay.conformers ? "conformer" : "frame"}${molecule3d.overlay.on ? "" : "s"}`,
                keys: "",
                run: () => molecule3d.overlay!.set(!molecule3d.overlay!.on),
              },
            ]
          : []),
        ...(molecule3d.framesConformers
          ? [{ name: "Frames are conformers", keys: "", run: () => molecule3d.framesConformers!.set(!molecule3d.framesConformers!.on), checked: molecule3d.framesConformers.on }]
          : []),
        ...(molecule3d.onJoinConformers ? [joinItem(molecule3d.onJoinConformers)] : []),
        ...(molecule3d.stack ? [{ name: molecule3d.stack.spread ? "Stack again" : "Lay out as a grid", keys: "", run: molecule3d.stack.run }] : []),
        ...(molecule3d.lists ?? []).map((l) => ({ name: l.name, keys: "", run: l.open })),
        ...(molecule3d.output ? [{ name: `Show ${molecule3d.output.name}`, keys: "", run: molecule3d.output.show }] : []),
        // (in words, beside turning it like the drawing: no picture of it reads at a glance - the maintainer, 2026-10-28)
        { name: "Reset orientation", keys: "", run: molecule3d.onResetTurn },
        ...(molecule3d.onTurnLikeDrawing ? [{ name: "Turn like the drawing", keys: "", run: molecule3d.onTurnLikeDrawing }] : []),
        ...(molecule3d.onRemake ? [{ name: "Make again from the drawing", keys: "", run: molecule3d.onRemake, divider: true }] : []),
        ...(molecule3d.onDrawFormula ? [{ name: "Draw as formula", keys: "", run: molecule3d.onDrawFormula }] : []),
        // (what its file leaves out, completed: one group, a line above it)
        ...[
          ...(molecule3d.onOrdersFromDictionary ? [{ name: "Bond orders from the CCD", keys: "", run: molecule3d.onOrdersFromDictionary }] : []),
          ...(molecule3d.onOrdersFromSmiles ? [{ name: "Bond orders from SMILES…", keys: "", run: molecule3d.onOrdersFromSmiles }] : []),
          ...(molecule3d.onEstimateOrders ? [{ name: "Estimate bond orders from distances", keys: "", run: molecule3d.onEstimateOrders }] : []),
          ...(molecule3d.onAddHydrogens ? [{ name: "Add hydrogens…", keys: "", run: molecule3d.onAddHydrogens }] : []),
          ...(molecule3d.onWholeWithoutH ? [{ name: "Complete without hydrogens", keys: "", run: molecule3d.onWholeWithoutH }] : []),
        ].map((item, k) => (k === 0 ? { ...item, divider: true } : item)),
      ]
    : [];
  const moleculeList: Item[] = [...measureItems, ...moleculeOwn];
  // What each target's menu has: the frequent, as icons along its top -
  // Delete at its right end, always - and the rest listed under them.
  // (shown larger or smaller: the magnifications, in a row under "Magnification" as it is pressed, and back to its true size)
  const magnifyItems: Item[] = magnify
    ? [
        {
          name: "Magnification",
          keys: magnificationText(magnify.now),
          run: () => setMagnifying((m) => !m),
          keep: true,
          divider: true,
          after: (
            <AnimatePresence initial={false}>
              {magnifying && (
                <motion.div
                  key="magnifications"
                  role="group"
                  aria-label="Magnifications"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: ROW2 + 4, opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
                  className="flex items-center gap-0.5 px-2 overflow-hidden"
                >
                  {MAGNIFICATIONS.map((k) => (
                    <button
                      key={k}
                      role="menuitem"
                      aria-pressed={Math.abs(magnify.now - k) < 1e-6}
                      onClick={() => {
                        onClose();
                        magnify.set(k);
                      }}
                      className={`shrink-0 h-7 px-1.5 rounded-md text-xs tabular-nums outline-none transition-colors duration-150 ease-meno ${Math.abs(magnify.now - k) < 1e-6 ? "bg-gh-base text-gh-black" : "text-gh-black hover:bg-gh-base focus:bg-gh-base"}`}
                    >
                      {magnificationText(k)}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          ),
        },
        ...(magnify.now !== 1 ? [{ name: "Back to 100 %", keys: "", run: () => magnify.set(1) }] : []),
      ]
    : [];
  // (the side an atom's label runs to: the sides, in a row under "Label side" as it is pressed, the one set pressed in)
  const labelSideItems: Item[] = labelSide
    ? [
        {
          name: "Label side",
          keys: labelSide.now ? LABEL_SIDE_NAMES[labelSide.now] : "Automatic",
          run: () => setSiding((m) => !m),
          keep: true,
          after: (
            <AnimatePresence initial={false}>
              {siding && (
                <motion.div
                  key="label-sides"
                  role="group"
                  aria-label="Label sides"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: ROW2 + 4, opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
                  className="flex items-center gap-0.5 px-2 overflow-hidden"
                >
                  {[null, ...labelSide.sides].map((side) => (
                    <button
                      key={side ?? "automatic"}
                      role="menuitem"
                      aria-pressed={labelSide.now === side}
                      onClick={() => {
                        onClose();
                        labelSide.set(side);
                      }}
                      className={`shrink-0 h-7 px-1.5 rounded-md text-xs outline-none transition-colors duration-150 ease-meno ${labelSide.now === side ? "bg-gh-base text-gh-black" : "text-gh-black hover:bg-gh-base focus:bg-gh-base"}`}
                    >
                      {side ? LABEL_SIDE_NAMES[side] : "Automatic"}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          ),
        },
      ]
    : [];
  // Which menu it is (utils/menuScope `MenuOf`, docs/EDITOR-2D.md, *What a right-click gives*): an atom's, a bond's, a ring's, a
  // reaction arrow's, a plus sign's or words' hold only their own rows - for every one of them selected, where several of one kind
  // are; whole structures selected, on one of them or the page beside them, the structures'; the page beside a selection of one
  // kind, the selection's. A selection of several kinds keeps the menu it had (`mixed`), as do the kinds not named here.
  // (none said: a thing's own - or, on the page beside a selection, the menu it gave before)
  const fromPage = target.kind == null;
  const menuOf: MenuOf = scope?.menu ?? (fromPage && target.selection === "here" ? "mixed" : "thing");
  const mixed = menuOf === "mixed";
  const ownRule = !mixed && (fromPage || target.kind === "atom" || target.kind === "bond" || target.kind === "arrow" || target.kind === "plus" || target.kind === "caption" || target.kind === "ring");
  const structures = ownRule && menuOf === "structure" && (fromPage || target.kind === "atom" || target.kind === "bond");
  const pageSelection = ownRule && fromPage && menuOf === "selection";
  // (one structure, or one thing selected: "Slide around this"; several - and a selection of several kinds, as before - "these")
  const oneStructure = scope?.count === "This structure";
  const these = (structures ? oneStructure : pageSelection && !scope?.more) ? "this" : "these";
  const paste: Item = { name: "Paste", keys: shortcut("V"), run: clipboard.onPaste, icon: MENU_ICONS.paste };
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
    ...(onChain ? [{ name: "Chain from here", keys: "", run: onChain }] : []),
    { name: radical ? "No unpaired electron" : "Unpaired electron", keys: "", run: onRadical },
    ...(onExpand ? [{ name: "Expand abbreviation", keys: "", run: onExpand }] : []),
    ...(asTyped ? [{ name: `As typed: ${asTyped.typed}`, keys: "", run: asTyped.run }] : []),
    ...(stereo ? [{ name: stereo.name, keys: "", run: stereo.run, divider: true }] : []),
  ];
  // a bond's own: its kinds first, as icons - the other ways it is drawn as a compact row under them - its colour; the arrows
  // that leave it, listed; which of two crossing bonds is in front; a chair fused on it
  // (the bond's own kind drawn as the bond lies - a wedge narrow where it is, a double bond's second line on its side - pressed
  //  again, one step on in its round; each kind's key beside it only where the menu acts on that one bond)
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
        ...OTHER_BOND_KINDS.map((k): Item => ({ name: BOND_KIND_NAMES[k], keys: "", run: () => bondKind.choose(k), icon: BOND_ICONS[k], checked: bondKind.current === k, compact: true })),
      ]
    : [];
  const bondOwn: Item[] = [
    ...bondKinds,
    ...colour,
    del("Delete bond", keys),
    ...[...pushFrom, ...linkFrom].map((i): Item => ({ ...i, icon: undefined })),
    ...(crossing
      ? [
          { name: "In front", keys: "", run: crossing.onFront, checked: crossing.front, divider: true },
          { name: "Behind", keys: "", run: crossing.onBehind, checked: crossing.behind },
        ]
      : []),
    ...(stereo ? [{ name: stereo.name, keys: "", run: stereo.run, divider: true }] : []),
    // (the three ways, never two: the two cis are different compounds on a ring that carries a group)
    ...(projection?.fuse ?? []).map((f, k) => ({ name: f.name, keys: "", run: f.run, divider: k === 0 })),
  ];
  // whole structures' own: cleaned up, made in 3D, coloured, deleted - Paste first on the page beside them - then what is about the
  // structure, and what is about one structure only where the menu is one's
  const structureOwn: Item[] = [
    ...(fromPage ? [paste] : []),
    { name: oneStructure ? "Clean up this structure" : "Clean up these structures", keys: keyCleansPart ? "" : cleanUpKey, run: onCleanUp, icon: MENU_ICONS.cleanUp },
    { name: oneStructure ? "3D structure" : "3D structures", keys: "", run: onMake3d, icon: MENU_ICONS.make3d },
    ...colour,
    del(oneStructure ? "Delete structure" : "Delete"),
    ...(oneStructure && onAddText ? [{ name: "Add text", keys: "", run: onAddText }] : []),
    ...magnifyItems,
    ...(stereo ? [{ name: stereo.name, keys: "", run: stereo.run, divider: true }] : []),
    ...(oneStructure && fischer ? [{ name: "Read as Fischer projection", keys: "", run: fischer.run, divider: !stereo }] : []),
    ...(oneStructure && projection
      ? [
          ...(projection.flip ? [{ name: "Flip chair", keys: "", run: projection.flip, divider: true }] : []),
          { name: "Draw flat", keys: "", run: projection.flat, divider: !projection.flip },
        ]
      : []),
    ...(parts?.onJoin ? [{ name: "Make one structure", keys: "", run: parts.onJoin, divider: true }] : []),
    ...(oneStructure && parts?.onSeparate ? [{ name: "Separate", keys: "", run: parts.onSeparate, divider: !parts.onJoin }] : []),
    ...pageMapItems,
    ...(oneStructure && figure ? [{ name: figure.from, keys: "", run: () => {}, disabled: true, divider: true }, ...(figure.run ? [{ name: "Checked against the figure", keys: "", run: figure.run }] : [])] : []),
    ...(oneStructure ? stackItem : []),
  ];
  // (a ring's own: its colour, and drawn as a chair - or why not)
  const chairItems: Item[] = asChair
    ? "run" in asChair
      ? [{ name: "Draw as chair", keys: "", run: asChair.run }]
      : [
          { name: "Draw as chair", keys: "", run: () => {}, disabled: true },
          { name: asChair.why, keys: "", run: () => {}, disabled: true },
        ]
    : [];
  const items: Item[] =
    target.kind === "measure3d"
      ? [del("Delete measurement"), ...(measure3d ? [{ name: SET_NAME[measure3d.atoms], keys: "", run: measure3d.onSet }] : [])]
      : target.kind === "molecule3d" && molecule3d && target.parts3d
      ? [
          // an atom or a bond of it right-clicked: what acts on the atoms and bonds selected in it first, then the molecule's
          // own - named as its where a name could be taken for theirs - acting on it alone (the maintainer, 2026-12-02)
          { name: "Cut molecule", keys: "", run: molecule3d.onCut, icon: MENU_ICONS.cut },
          { name: "Copy molecule", keys: "", run: molecule3d.onCopy, icon: MENU_ICONS.copy },
          ...moleculeRow,
          del("Delete molecule", false),
          ...measureItems,
          ...stereoItem,
          { name: "Select this molecule", keys: "", run: molecule3d.onSelectWhole, divider: true },
          ...(onAddText ? [{ name: "Add text", keys: "", run: onAddText }] : []),
          ...moleculeOwn,
          ...(onRender ? [{ name: "Render…", keys: "", run: onRender, divider: true }] : []),
          ...magnifyItems,
        ]
      : target.kind === "molecule3d" && molecule3d
      ? [
          { name: "Cut", keys: keys ? shortcut("X") : "", run: molecule3d.onCut, icon: MENU_ICONS.cut },
          { name: "Copy", keys: keys ? shortcut("C") : "", run: molecule3d.onCopy, icon: MENU_ICONS.copy },
          ...moleculeRow,
          del("Delete molecule", keys),
          ...(onAddText ? [{ name: "Add text", keys: "", run: onAddText }] : []),
          ...stereoItem,
          ...moleculeList,
          // (rendered, by a plugin added that renders)
          ...(onRender ? [{ name: "Render…", keys: "", run: onRender, divider: moleculeList.length > 0 }] : []),
          ...magnifyItems,
        ]
      : target.kind === "arrow"
      ? [
          ...colour,
          del("Delete arrow"),
          // (what it is, ticked as it is: its kind; its heads; dashed or not; straight again; its line's weight)
          ...(arrow
            ? [
                ...(
                  [
                    [null, "Reaction arrow"],
                    ["equilibrium", "Equilibrium"],
                    ["retrosynthetic", "Retrosynthetic"],
                    ["noReaction", "No reaction"],
                  ] as const
                ).map(([k, name]) => ({ name, keys: "", run: () => arrow.setKind(k), checked: arrow.kind === k })),
                ...(arrow.kind === "equilibrium"
                  ? [
                      { name: "Half heads", keys: "", run: () => arrow.setFull(false), checked: !arrow.full, divider: true },
                      { name: "Full heads", keys: "", run: () => arrow.setFull(true), checked: arrow.full },
                    ]
                  : arrow.kind === "retrosynthetic"
                    ? []
                    : [
                        { name: "Head at the end", keys: "", run: () => arrow.setHeads(1), checked: arrow.heads === 1, divider: true },
                        { name: "Heads at both ends", keys: "", run: () => arrow.setHeads(2), checked: arrow.heads === 2 },
                      ]),
                { name: "Dashed line", keys: "", run: () => arrow.setDash(!arrow.dash), checked: arrow.dash, divider: true },
                ...(arrow.onStraighten ? [{ name: "Straighten", keys: "", run: arrow.onStraighten }] : []),
                ...(
                  [
                    ["thin", "Thin line"],
                    ["regular", "Regular line"],
                    ["thick", "Thick line"],
                  ] as const
                ).map(([w, name], i) => ({ name, keys: "", run: () => arrow.setWeight(w), checked: arrow.weight === w, divider: i === 0 })),
              ]
            : []),
          // (its reaction's atom map: made; shown or hidden, another taken, written in 3D - or said to be incomplete)
          ...(arrow?.atomMap
            ? arrow.atomMap.standing === "refused"
              ? [
                  // (made while the arrow meant a reaction: kept, said not to be one now, never shown - taken off by the chemist)
                  { name: "Not a reaction now", keys: "", run: () => {}, disabled: true, divider: true },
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
          // (its scheme's compounds numbered in reading order: where one is drawn by it - from the number in a field under it, as it
          //  is pressed, given with Enter, as a size typed in the words' menu is)
          ...(arrow?.numberCompounds
            ? [
                {
                  name: "Number compounds",
                  keys: "",
                  run: () => setNumbering((m) => !m),
                  keep: true,
                  divider: true,
                  after: (
                    <AnimatePresence initial={false}>
                      {numbering && (
                        <motion.div
                          key="numbered-from"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: ROW2 + 4, opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
                          className="flex items-center gap-2 px-3 overflow-hidden"
                        >
                          <StartAt
                            from={arrow.numberCompounds.from}
                            onNumber={(from) => {
                              onClose();
                              arrow.numberCompounds!.run(from);
                            }}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  ),
                },
              ]
            : []),
          { name: "Arrow style…", keys: "", run: onArrowStyle, divider: true },
        ]
      : target.kind === "plus"
      ? [del("Delete plus")]
      : target.kind === "caption"
      ? [
          { name: "Edit text", keys: "", run: onEditText, icon: MENU_ICONS.edit },
          ...(onFreeText ? [{ name: "Free from its structure", keys: "", run: onFreeText }] : []),
          ...(words
            ? [
                { name: "Bold", keys: shortcut("B"), run: words.onBold, icon: MENU_ICONS.bold, checked: words.bold },
                { name: "Italic", keys: shortcut("I"), run: words.onItalic, icon: MENU_ICONS.italic, checked: words.italic },
                { name: "Bullets", keys: "", run: words.onList, icon: MENU_ICONS.bullets, checked: words.list },
              ]
            : []),
          ...colour,
          del("Delete text"),
          // (how its lines lie: listed, ticked as they lie now)
          ...(captionAlign
            ? (
                [
                  ["left", "Align left"],
                  ["center", "Align centre"],
                  ["right", "Align right"],
                  ["justify", "Justify"],
                ] as const
              ).map(([align, name]) => ({ name, keys: "", run: () => captionAlign.set(align), checked: captionAlign.now === align }))
            : []),
          ...(words
            ? [
                // (named by what the keys give, + and =, not where they lie: Shift and = on most keyboards, Shift and ; and Shift and - on a Japanese one)
                { name: "Superscript", keys: shortcut("+"), run: words.onSup, divider: true },
                { name: "Subscript", keys: shortcut("="), run: words.onSub },
              ]
            : []),
          ...(onFitWords ? [{ name: "As wide as its words", keys: "", run: onFitWords, divider: true }] : []),
          ...(onShowSource ? [{ name: "Show in the PDF", keys: "", run: onShowSource, divider: !onFitWords }] : []),
        ]
      : target.kind === "pdf"
      ? [
          ...(pdf
            ? [
                { name: "Read", keys: "", run: pdf.onRead, icon: MENU_ICONS.read },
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
          ...(pdf?.onCopy ? [{ name: "Copy", keys: shortcut("C"), run: pdf.onCopy }] : []),
          ...(pdf?.onPutStructures ? [{ name: "Put on the page", keys: "", run: pdf.onPutStructures }] : []),
          ...(pdf?.onCopyStructures ? [{ name: "Copy", keys: shortcut("C"), run: pdf.onCopyStructures }] : []),
          ...(pdf?.onPutBox ? [{ name: "Put on the page", keys: "", run: pdf.onPutBox }] : []),
          ...(pdf?.onCopyBox ? [{ name: "Copy picture", keys: "", run: pdf.onCopyBox }] : []),
          ...(pdf && onReadStructure ? [{ name: "Read as structure", keys: "", run: onReadStructure }] : []),
          ...(pdf?.onStructures ? [{ name: "3D structures", keys: "", run: pdf.onStructures }] : []),
          ...(pdf && !pdf.icon ? [{ name: pdf.spread ? "Gather pages" : "Spread pages", keys: "", run: pdf.onSpread, divider: !!(pdf.onCopy || pdf.onPutBox || pdf.onPutStructures) }] : []),
          ...(pdf?.onRows ? [{ name: "Put pages in rows", keys: "", run: pdf.onRows }] : []),
          ...(pdf?.onWrite && !pdf.icon ? [{ name: "Write on it", keys: "", run: pdf.onWrite, divider: true }] : []),
          ...(pdf?.onCompounds ? [{ name: "Compounds as a set", keys: "", run: pdf.onCompounds, divider: !(pdf.onWrite && !pdf.icon) }] : []),
          // (a new PDF from it, and it written to a file)
          ...(pdf
            ? [
                { name: "Page numbers…", keys: "", run: pdf.onNumbers, divider: true },
                { name: "Pages…", keys: "", run: pdf.onPages },
                ...(onCombinePdfs ? [{ name: "Combine into one PDF", keys: "", run: onCombinePdfs }] : []),
                { name: "Save as PDF…", keys: "", run: pdf.onSave },
                ...(pdf.onPrint ? [{ name: pdf.printNot ? `Print… (${NOT_ALLOWED.toLowerCase()})` : "Print…", keys: "", run: pdf.onPrint, disabled: pdf.printNot }] : []),
              ]
            : []),
        ]
      : target.kind === "text"
      ? [
          ...(text
            ? [
                { name: "Read", keys: "", run: text.onRead, icon: MENU_ICONS.read },
                { name: text.icon ? "Show full size" : "Minimize to an icon", keys: "", run: text.onIcon, icon: text.icon ? MENU_ICONS.fullSize : MENU_ICONS.toIcon },
                ...(text.onStructures ? [{ name: "3D structures", keys: "", run: text.onStructures }] : []),
                // (a text that reads as a table - a CSV, a TSV - put on the page as a set holding it, for the steps that take tables)
                ...(text.onTable ? [{ name: "Put on the page as a table", keys: "", run: text.onTable }] : []),
              ]
            : []),
          del("Delete text"),
        ]
      : target.kind === "picture"
      ? [
          ...(onCopyPicture ? [{ name: "Copy picture", keys: "", run: onCopyPicture, icon: MENU_ICONS.picture }] : []),
          del("Delete picture"),
          ...(onShowSource ? [{ name: "Show in the PDF", keys: "", run: onShowSource }] : []),
          ...(onReadStructure ? [{ name: "Read as structure", keys: "", run: onReadStructure }] : []),
          // (saved as a file; a film, played or paused where it lies)
          ...(picture?.film && picture.playing != null ? [{ name: picture.playing ? "Pause" : "Play", keys: "", run: () => picture.onPlay(!picture.playing) }] : []),
          ...(picture ? [{ name: picture.film ? "Save film…" : "Save picture…", keys: "", run: picture.onSave }] : []),
        ]
      : target.kind === "slide" && slide
      ? [
          { name: "Present from here", keys: "", run: slide.onPresent, icon: MENU_ICONS.present },
          { name: "Earlier in the talk", keys: "", run: slide.onEarlier ?? (() => {}), icon: MENU_ICONS.earlier, disabled: !slide.onEarlier },
          { name: "Later in the talk", keys: "", run: slide.onLater ?? (() => {}), icon: MENU_ICONS.later, disabled: !slide.onLater },
          { name: "Show the page around it", keys: "", run: slide.onAround, icon: MENU_ICONS.around, checked: slide.around },
          del("Delete slide"),
          { name: slide.standard ? "Make it 16:9" : "Make it 4:3", keys: "", run: slide.onShape },
          { name: "Select what is on it", keys: "", run: slide.onSelectOn },
        ]
      : target.kind === "shape" && shape
      ? [
          ...colour,
          del("Delete shape"),
          // (a rectangle's corners; its line's width - as the bonds', as one is made, or its own - ticked as it is; dashed or not)
          ...(shape.onCorners ? [{ name: "Corners…", keys: "", run: shape.onCorners }] : []),
          { name: "Line as bonds", keys: "", run: () => shape.onWidth(null), checked: shape.width == null },
          ...SHAPE_WIDTHS_PT.map((w) => ({ name: `${w} pt line`, keys: "", run: () => shape.onWidth(w), checked: shape.width === w })),
          { name: "Dashed line", keys: "", run: shape.onDash, checked: shape.dash },
          { name: "Bring to front", keys: "", run: shape.onFront, divider: true },
          { name: "Send to back", keys: "", run: shape.onBack },
        ]
      : target.kind === "ink"
      ? [...colour, del("Delete writing")]
      : target.kind === "cycle" && cycle
      ? [
          ...colour,
          // (one of that way there already: not put there again - the other way, yes)
          cycle.inHere ? { name: "Arrow coming in (one is here)", keys: "", run: () => {}, disabled: true } : { name: "Arrow coming in", keys: "", run: cycle.onIn },
          cycle.outHere ? { name: "Arrow going out (one is here)", keys: "", run: () => {}, disabled: true } : { name: "Arrow going out", keys: "", run: cycle.onOut },
          ...(cycle.onRemoveArrow ? [{ name: "Remove this arrow", keys: "", run: cycle.onRemoveArrow }] : []),
          { name: cycle.ccw ? "Turn clockwise" : "Turn anticlockwise", keys: "", run: cycle.onTurn, divider: true },
          // (how far its arrows stop short of what is on it, ticked as it is)
          ...CYCLE_GAPS.map(([gap, name], i) => ({ name, keys: "", run: () => cycle.setGap(gap), checked: Math.abs(cycle.gap - gap) < 1e-6, ...(i === 0 ? { divider: true } : {}) })),
          // (ends set by hand given back the cycle's gap: the arrow's right-clicked, or all)
          ...(cycle.onResetEnd ? [{ name: "Reset this arrow's gap", keys: "", run: cycle.onResetEnd, divider: true }] : []),
          ...(cycle.onResetAll ? [{ name: "Reset all arrow gaps", keys: "", run: cycle.onResetAll, ...(cycle.onResetEnd ? {} : { divider: true }) }] : []),
          del("Delete cycle"),
        ]
      : target.kind === "set"
      ? [
          ...(shownOnPage ? [{ name: "Show on the page", keys: "", run: () => shownOnPage.set(!shownOnPage.shown), checked: shownOnPage.shown }] : []),
          ...(onOpenAsTable ? [{ name: "Open as a table", keys: "", run: onOpenAsTable }] : []),
          ...(setHoldsOwn ? [] : [{ ...del("Delete set"), divider: !!onOpenAsTable }]),
          ...(onSaveProcedure ? [{ name: "Save as procedure…", keys: "", run: onSaveProcedure }] : []),
          ...(keepInFile ? [{ name: "Don't keep in the file", keys: "", run: () => keepInFile.set(!keepInFile.kept), checked: !keepInFile.kept, divider: true }] : []),
          // (a set that holds its molecules itself, on no page: they go with it - said in words, listed last, not as an icon alone, before it is deleted)
          ...(setHoldsOwn ? [{ name: `Delete set and the ${setHoldsOwn} it holds`, keys: deleteKey, run: onDelete, del: true, divider: true }] : []),
        ]
      : target.kind === "step"
      ? [
          ...(step?.onStop
            ? [{ name: "Stop", keys: "", run: step.onStop, icon: MENU_ICONS.stop }]
            : [{ name: "Run", keys: "", run: onRunStep, icon: MENU_ICONS.run }, ...(step?.onRunFrom ? [{ name: "Run from here", keys: "", run: step.onRunFrom, icon: MENU_ICONS.runFrom }] : [])]),
          { name: "Options…", keys: "", run: onStepOptions, icon: MENU_ICONS.options },
          del("Delete step"),
          ...(step?.onShowLog ? [{ name: "Show log", keys: "", run: step.onShowLog }] : []),
          // (what its card says that a chemist copies: no words on the page are selected)
          ...(target.lines ?? []).map((l, i) => ({ name: l.name, keys: "", run: () => void copyText(l.text), ...(i === 0 ? { divider: true } : {}) })),
          ...(step?.adopt ?? []).map((a, i) => ({ name: `Adopt ${a.job}`, keys: "", run: a.run, ...(i === 0 ? { divider: true } : {}) })),
          ...(step?.onShowFiles ? [{ name: "Show files", keys: "", run: step.onShowFiles }] : []),
          ...(onSaveProcedure ? [{ name: "Save as procedure…", keys: "", run: onSaveProcedure, divider: !!step?.onShowLog }] : []),
          ...(onRepeatSteps ? [{ name: "Repeat these steps", keys: "", run: onRepeatSteps }] : []),
          ...(step?.keepRaw
            ? [{ name: "Don't keep raw outputs", keys: "", run: () => step.keepRaw!.set(!step.keepRaw!.kept), checked: !step.keepRaw.kept, divider: true }]
            : []),
        ]
      : target.kind === "wire"
      ? [...(shownOnPage ? [{ name: "Show its results on the page", keys: "", run: () => shownOnPage.set(!shownOnPage.shown), checked: shownOnPage.shown }] : []), { ...del("Delete wire"), divider: !!shownOnPage }]
      : target.kind === "chip"
      ? [
          // (what it says, as text - its results, why it failed - and its energies as a table: copied from here, as no words on the page are selected)
          ...(target.copy ? [{ name: "Copy", keys: "", run: () => void copyText(target.copy!.all) }] : []),
          ...(target.copy?.energies ? [{ name: "Copy energies", keys: "", run: () => void copyText(target.copy!.energies!) }] : []),
        ]
      : target.kind === "push" && link
        ? [
            { name: "Heads at both ends", keys: "", run: () => link.setHeads([true, true]), checked: link.heads[0] && link.heads[1] },
            { name: "Head at the first end", keys: "", run: () => link.setHeads([true, false]), checked: link.heads[0] && !link.heads[1] },
            { name: "Head at the second end", keys: "", run: () => link.setHeads([false, true]), checked: !link.heads[0] && link.heads[1] },
            { name: "No heads", keys: "", run: () => link.setHeads([false, false]), checked: !link.heads[0] && !link.heads[1] },
            { name: "Open heads", keys: "", run: () => link.setFilled(false), checked: !link.filled, divider: true },
            { name: "Filled heads", keys: "", run: () => link.setFilled(true), checked: link.filled },
            { name: "Dashed", keys: "", run: () => link.setDash(!link.dash), checked: link.dash, divider: true },
            ...colour,
            del("Delete arrow", keys),
            ...(link.onUnside ? [{ name: "Lay as Meno does", keys: "", run: link.onUnside, divider: true }] : []),
          ]
      : target.kind === "push" && push
        ? [
            { name: "Full head", keys: "", run: () => push.setHalf(false), icon: MENU_ICONS.pushArrow, checked: !push.half },
            { name: "Fishhook (half head)", keys: "", run: () => push.setHalf(true), icon: MENU_ICONS.fishhook, checked: push.half },
            ...colour,
            del("Delete arrow", keys),
            ...(push.source
              ? [
                  { name: "From the charge", keys: "", run: () => push.source!.set(false), checked: !push.source.fromPair, divider: true },
                  { name: "From a lone pair", keys: "", run: () => push.source!.set(true), checked: push.source.fromPair },
                ]
              : []),
            ...(push.pair ? [{ name: "Lone pair", keys: "", run: () => push.pair!.set(!push.pair!.shown), checked: push.pair.shown }] : []),
            ...(push.onUnbend ? [{ name: "Bend as Meno does", keys: "", run: push.onUnbend }] : []),
          ]
      : target.kind === "ring"
        ? [...colour, ...chairItems]
      : structures
        ? structureOwn
      : pageSelection
        ? [paste]
      : target.kind == null
        ? [paste, { name: "Select all", keys: shortcut("A"), run: clipboard.onSelectAll, icon: MENU_ICONS.selectAll }, ...canvas]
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
                ...OTHER_BOND_KINDS.map((k): Item => ({ name: BOND_KIND_NAMES[k], keys: "", run: () => bondKind.choose(k), icon: BOND_ICONS[k], checked: bondKind.current === k, compact: true })),
              ]
            : []),
          ...[
            { name: "Clean up this structure", keys: keys && !onCleanUpPart && !keyCleansPart ? cleanUpKey : "", run: onCleanUp, icon: MENU_ICONS.cleanUp },
            ...(onCleanUpPart ? [{ name: "Clean up this part", keys: keys ? cleanUpKey : "", run: onCleanUpPart, icon: MENU_ICONS.cleanUp }] : []),
            { name: "3D structure", keys: "", run: onMake3d, icon: MENU_ICONS.make3d },
            ...pushFrom,
            ...linkFrom,
            ...colour,
          ].map((i): Item => (target.kind === "bond" && bondKind && !wholeSel ? { ...i, icon: undefined } : i)),
          del(target.kind === "atom" ? "Delete atom" : "Delete bond", keys),
          ...(target.kind === "bond" && crossing && !wholeSel
            ? [
                { name: "In front", keys: "", run: crossing.onFront, checked: crossing.front, divider: true },
                { name: "Behind", keys: "", run: crossing.onBehind, checked: crossing.behind },
              ]
            : []),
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
          ...(figure ? [{ name: figure.from, keys: "", run: () => {}, disabled: true, divider: true }, ...(figure.run ? [{ name: "Checked against the figure", keys: "", run: figure.run }] : [])] : []),
          ...stackItem,
          ...magnifyItems,
        ];
  // (a thing's own items reach every selected thing of its kind - an atom's charge, a bond's kind, a shape's line, words' bold -
  //  and what is about the one thing stays its own; clean up, 3D, colour and Delete reach the whole selection: each said for what
  //  it reaches where the selection holds more - "Charge one up on 3 atoms", "Delete selection" - docs/EDITOR-2D.md, *Selecting*)
  const own: Item[] = items.map((i): Item => {
    // (and an atom's or a bond's of a molecule in 3D: its own rows the molecule's, acting on it alone)
    if (!scope?.more || target.kind == null || target.parts3d) return i;
    // (several of one kind: the first line counts them, and each row keeps its plain name - Delete is just that)
    if (ownRule) return menuOf === "kind" && i.del ? { ...i, name: "Delete" } : i;
    if (i.del) return { ...i, name: "Delete selection" };
    if (i.name === "Clean up this structure") return { ...i, name: "Clean up these structures" };
    if (i.name === "3D structure") return { ...i, name: "3D structures" };
    if (target.kind === "atom" && (i.name === "Charge one up" || i.name === "Charge one down" || i.name === "Unpaired electron" || i.name === "No unpaired electron")) return { ...i, name: `${i.name} on ${scope.ofKind}` };
    return i;
  });
  // (the selection's own: cut and copy, after the thing's icons - on empty space, its clean up, 3D, colour and Delete beside them -
  //  and its listed items under a line; none twice)
  // (by the rule: cut and copy beside what stands alone on the page - an arrow, a plus sign, words, structures - and not beside an
  //  atom or a bond, parts of a structure, whose keys still cut and copy; the selection's listed rows only on whole structures'
  //  menu and the selection's)
  const here = target.selection === "here" && (!ownRule || structures || pageSelection || target.kind === "arrow" || target.kind === "plus" || target.kind === "caption");
  const listsSelection = here && (!ownRule || structures || pageSelection);
  const ownNames = new Set(own.map((i) => i.name));
  const selIcons: Item[] = (here
    ? [
        { name: "Cut", keys: keys ? shortcut("X") : "", run: clipboard.onCut, icon: MENU_ICONS.cut },
        { name: "Copy", keys: keys ? shortcut("C") : "", run: clipboard.onCopy, icon: MENU_ICONS.copy },
        // (on empty space: the selection's own clean up, 3D and colour - whole structures' are their own, before these)
        ...(fromPage && !structures && drawing
          ? [
              { name: "Clean up these structures", keys: keyCleansPart ? "" : cleanUpKey, run: onCleanUp, icon: MENU_ICONS.cleanUp },
              { name: "3D structures", keys: "", run: onMake3d, icon: MENU_ICONS.make3d },
            ]
          : []),
        ...(fromPage && !structures ? colour : []),
        ...(fromPage && !structures ? [{ ...del("Delete selection"), keys: deleteKey }] : []),
      ]
    : []
  ).filter((i) => !ownNames.has(i.name));
  const selList: Item[] = listsSelection
    ? [
        ...(structures ? [] : partsItems),
        ...(structures ? [] : pageMapItems),
        ...(drawing ? [{ name: "Copy as SMILES", keys: "", run: clipboard.onCopySmiles }] : []),
        ...(onExport ? [{ name: "Export…", keys: "", run: onExport }] : []),
        ...(onRender ? [{ name: "Render…", keys: "", run: onRender }] : []),
        ...(drawing
          ? [
              { name: "Turn over left to right", keys: "", run: () => onTurnOver("vertical"), divider: true },
              { name: "Turn over top to bottom", keys: "", run: () => onTurnOver("horizontal") },
            ]
          : []),
        ...(onSlideAround ? [{ name: `Slide around ${these}`, keys: "", run: onSlideAround, divider: true }] : []),
        ...(onBoxAround ? [{ name: `Box around ${these}`, keys: "", run: onBoxAround, divider: !onSlideAround }] : []),
        ...(onCombinePdfs ? [{ name: "Combine into one PDF", keys: "", run: onCombinePdfs, divider: true }] : []),
        ...(onJoinConformers && target.kind == null ? [{ ...joinItem(onJoinConformers), divider: true }] : []),
        ...(onUseAsInput ? [{ name: "Use as input", keys: "", run: onUseAsInput, divider: true }] : []),
        ...(drawing ? [{ name: "Save as abbreviation…", keys: "", run: onSaveAbbreviation, divider: !onUseAsInput }] : []),
      ].filter((i) => !ownNames.has(i.name))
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
  const font = target.kind === "caption" ? words?.font : undefined;
  const run = (item: Item) => () => {
    if (!item.keep) onClose();
    item.run();
  };
  return (
    <motion.div
      ref={ref}
      {...RISE}
      {...held}
      role="menu"
      data-guide="menu"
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
                    ? "Frames"
                    : target.kind === "measure3d"
                      ? "Measurement"
                    : target.kind === "push"
                      ? link
                        ? "Arrow between atoms"
                        : "Electron-pushing arrow"
                    : target.kind === "ring"
                      ? "Ring"
                    : target.kind === "slide"
                      ? "Slide"
                    : target.kind === "shape"
                      ? "Shape"
                    : target.kind === "ink"
                      ? "Writing"
                    : target.kind === "cycle"
                      ? "Catalytic cycle"
                      : "Canvas"
      }
      tabIndex={-1}
      className="absolute z-50 rounded-md border border-gh-line bg-white py-1 shadow-lg text-sm text-gh-black outline-none"
      style={{
        left: target.x + MENU_OFF,
        top: target.y - MENU_OFF,
        // (taller than the canvas: it scrolls inside)
        maxHeight: target.within.height - 2 * MENU_MARGIN,
        overflowY: "auto",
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
        // (over the items after it: the typefaces' list opens across them)
        <div role="group" aria-label="Font" className="relative z-10 pb-1 mb-1 border-b border-gh-line">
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
          className="flex items-center gap-0.5 px-1 overflow-hidden"
        >
          {row2.map((item) => (
            <button
              key={item.name}
              role="menuitem"
              aria-label={item.name}
              aria-pressed={item.checked}
              data-tip={item.name}
              onClick={run(item)}
              className={`meno-press shrink-0 rounded-md flex items-center justify-center outline-none transition-colors duration-150 ease-meno ${item.checked ? "bg-gh-base text-gh-black" : "text-gh-black hover:bg-gh-base focus:bg-gh-base"}`}
              style={{ width: ROW, height: ROW }}
            >
              {item.icon}
            </button>
          ))}
        </motion.div>
      )}
      </AnimatePresence>
      {list.map((item) => [
        item.divider && <div key={`${item.name}-divider`} role="separator" className="my-1 border-t border-gh-line" />,
        <button
          key={item.name}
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
          className="w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none disabled:text-gh-gray disabled:hover:bg-transparent"
        >
          <span>{item.name}</span>
          {item.checked ? <CheckIcon aria-label="Chosen" className="h-4 w-4 text-gh-gray" /> : <kbd className="font-sans text-xs text-gh-gray">{item.keys}</kbd>}
        </button>,
        item.note && (
          <div key={`${item.name}-note`} className="px-3 pb-1.5 -mt-1 text-[11px] leading-4 text-gh-gray whitespace-normal" style={{ width: 0, minWidth: "100%" }}>
            {item.note}
          </div>
        ),
        item.after && <Fragment key={`${item.name}-after`}>{item.after}</Fragment>,
      ])}
      {/* the selection's listed items, after a rule */}
      {selRules.map((item, k) => [
        (item.divider || (k === 0 && list.length > 0)) && <div key={`${item.name}-sel-divider`} role="separator" className="my-1 border-t border-gh-line" />,
        <button
          key={`sel-${item.name}`}
          role="menuitem"
          onClick={run(item)}
          disabled={item.disabled}
          className="w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none disabled:text-gh-gray disabled:hover:bg-transparent"
        >
          <span>{item.name}</span>
          <kbd className="font-sans text-xs text-gh-gray">{item.keys}</kbd>
        </button>,
      ])}
    </motion.div>
  );
}
