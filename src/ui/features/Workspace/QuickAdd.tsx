import RoleOffer from "./RoleOffer";
import type { RoleId } from "../../../lib/plugins/roles";
import { motion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePage } from "../../page";
import { RISE } from "../../theme/motion";
import { useLeaving } from "../../theme/leaving";
import { CalculationsGlyph } from "./workflow/icons";
import { MENU_MARGIN, MENU_OFF } from "./menuAt";
import { useMenuAt, type MenuAnchor } from "./useMenuAt";
import { listWidth } from "./quickAddLabel";
import QuickAddCalculations from "./QuickAddCalculations";
import { useChem } from "../../../lib/roles/worker";
import { useFirstSetUp } from "../../../lib/plugins/setUpCard";
import type { StepKind } from "./workflow/kinds";
import type { QuickGroup } from "./workflow/offered";
import { SHAPE_KINDS, SHAPE_NAMES, type ShapeKind } from "../../../lib/chem/shapes";
import { togglesOn } from "./utils/press";
import { readingsWide } from "./utils/readingsWide";
import { quickAddLeaves, typedIntoQuickAdd } from "./quickAddLeave";
import type { CoordinateStructure } from "../../../lib/io/coordinates";
import { pastedAs } from "./quickAddPaste";
import { useSinceAMoment } from "./layingOut";
import { answersSaid, chemistryLine, faultInField, offerDone, enterDoes, fieldReadings, withNames, fieldRows, notDrawnSaid, quickAddAsk, quickAddClosed, readingParts, readingSaid, readSmiles, sendLookUp, type FieldReading, type GroupTyped, type LookUpUnderWay, type NameReading, type QuickAddAsk, type Refused, type PartTyped, type TemplateTyped, type WordsTyped } from "./quickAddSmiles";
import { withPattern, type PatternTyped } from "./quickAddPattern";
import { usePatternFound } from "./usePatternFound";
import { useNameRead } from "./useNameRead";
import NamePicture, { type Pictured } from "./components/NamePicture";
import { useDownloads, useFetched } from "../../../lib/pyEnv";
import { calcMadeWith, panelShows, toggledPanel, type QuickPanel } from "./quickAddPanel";
import { ATOM_ORBITALS, BOND_ORBITALS, type OrbitalForm } from "../../../lib/chem/orbitals";
import { orbitalName } from "./utils/orbitals";
import { ORBITAL_ICONS, ORBITALS_ICON } from "./orbitalIcons";
import { FormulaText } from "../../abbreviations/FormulaText";
import { useChargesCircled } from "./useDrawingStyle";
import { filledByMeno, rolePlugin } from "../../../lib/roles/worker";
import { useNetwork } from "../../../lib/net/network";
import { fitting, foundIn, foundNotes, listSaid, lookUpAsked, onlyFound, unaskedSaid, type Answer, type FoundBy, type NamedStructure } from "./chem/nameLookup";
import { lookUpNames, lookUpRow, nameFinders, readyToLookUp } from "./chem/nameLookupRun";
import { useReaders } from "../../../lib/calc/workers";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { Elapsed } from "../../controls/Elapsed";
import { useHost } from "../../../lib/page/host";
import { useOffered, type OfPart } from "./pageParts";
import { ahead } from "./parts/registry";

/** What Quick Add puts down where it was opened. */
export type QuickAddChoice = "bond" | "text" | "arrow" | "plus" | "push" | "link" | "cycle" | "slide" | "print" | "column" | "pen" | "conversation" | "chair" | "haworth" | "newman";

/** Each icon's size, in px; and the gap between two in a row (gap-0.5). */
const SIZE = 36;
const GAP = 2;
/** How high the card is with its field alone (`typed`), in px: the field, 32, the room under it, 2, the card's padding and its border (the field's clip reaches over that padding, taking no room of its own). */
const TYPED_HIGH = 32 + 2 + 8 + 2;
/** How long words it was opened with are being drawn before it is seen, in ms, with its Stop: one seen sooner would come and go at once. */
const WORDS_SEEN_AFTER_MS = 600;

/** Each shape's icon, drawn as Quick Add's are, on a 20-unit square (lib/chem/shapes). An arrow is not one: the row's own *Arrow* draws it. */
const SHAPE_ICONS: Record<ShapeKind, ReactNode> = {
  rect: <rect x="3" y="5" width="14" height="10" />,
  ellipse: <ellipse cx="10" cy="10" rx="7.5" ry="5.2" />,
  line: <path d="M3.5 15.5 L16.5 4.5" />,
  brackets: <path d="M6.5 3.5 H3.5 V16.5 H6.5 M13.5 3.5 H16.5 V16.5 H13.5" />,
};

/**
 * The row's icons, in order: what draws a structure - a bond, a chain, a
 * SMILES - then a scheme's words and its arrow; then two that open a row of
 * their own below it (the maintainer, 2026-10-29, layout A): *Scheme* - a
 * "+", an electron-pushing arrow, begun at the first atom or bond pressed,
 * a catalytic cycle, an orbital, whose kinds are a row of their own, and a
 * slide of what is seen (docs/PRESENTING.md) - and *Marks on the page* - the
 * shapes and the pen, which draw on the page and say nothing chemical.
 */
const ROW: (OfPart & { id: QuickAddChoice | "chain" | "smiles" | "scheme" | "marks" | "projections"; name: string; icon: ReactNode; tip?: string })[] = [
  {
    id: "bond",
    part: "drawing",
    changes: true,
    name: "Bond",
    icon: <path d="M3.5 14 L16.5 6.5" />,
  },
  {
    id: "chain",
    part: "drawing",
    changes: true,
    name: "Chain",
    icon: <path d="M2 13.5 L6 7.5 L10 13.5 L14 7.5 L18 13.5" />,
  },
  {
    id: "smiles",
    part: "drawing",
    changes: true,
    name: "SMILES",
    // (a ring, and the caret it is typed at)
    icon: (
      <>
        <path d="M7.5 4.5 L12.26 7.25 V12.75 L7.5 15.5 L2.74 12.75 V7.25 Z" />
        <path d="M16.5 5.5 V14.5 M15.2 5.5 H17.8 M15.2 14.5 H17.8" />
      </>
    ),
  },
  {
    id: "text",
    part: "drawing",
    changes: true,
    name: "Text",
    icon: <path d="M5 4.5 H15 M10 4.5 V16" />,
  },
  {
    id: "arrow",
    part: "drawing",
    changes: true,
    name: "Arrow",
    icon: (
      <>
        <path d="M2.5 10 H14" />
        <path d="M13 6.2 L18 10 L13 13.8 Z" fill="currentColor" />
      </>
    ),
  },
  {
    id: "scheme",
    part: "drawing",
    changes: true,
    name: "Scheme",
    // (a "+" and a curved arrow: what a scheme has besides its structures and words)
    icon: (
      <>
        <path d="M5 3 V9 M2 6 H8" />
        <path d="M7.5 16.5 C8 11.5, 13 10, 15.6 13.2" />
        <path d="M12.9 12.1 L16.4 15.3 L17.2 10.9 Z" fill="currentColor" />
      </>
    ),
  },
  {
    id: "marks",
    part: "drawing",
    changes: true,
    name: "Marks on the page",
    // (a square and a circle, one over the other)
    icon: (
      <>
        <rect x="2.5" y="7.5" width="9" height="9" rx="1" />
        <circle cx="13" cy="7.5" r="4.5" />
      </>
    ),
  },
  {
    id: "projections",
    part: "drawing",
    changes: true,
    name: "Projections",
    // (a chair seen from its other side, at the size of the row's other icons: the chair's own icon, below, is its mirror)
    icon: <path d="M17.5 6.5 L13.8 13.5 L8.2 11.9 L2.5 13.5 L6.2 6.5 L11.8 8.1 Z" />,
  },
  {
    id: "conversation",
    part: "conversations",
    changes: true,
    name: "Conversation",
    // (a word balloon: what is said, in a frame of its own)
    icon: <path d="M3.5 5 H16.5 V13 H9.5 L6 16 V13 H3.5 Z" />,
  },
];

/** What *Scheme* opens below the row, in order. */
const SCHEME: (Omit<(typeof ROW)[number], "id"> & { id: QuickAddChoice | "orbitals" | "table" })[] = [
  {
    id: "plus",
    part: "drawing",
    changes: true,
    name: "Plus",
    icon: <path d="M10 4 V16 M4 10 H16" />,
  },
  {
    id: "push",
    part: "drawing",
    changes: true,
    name: "Electron-pushing arrow",
    // (a curved arrow, as the menus show one)
    icon: (
      <>
        <path d="M3.5 15 C3.5 6.5, 13 3.5, 15.6 11.4" />
        <path d="M12.6 10.2 L16.3 13.6 L17.6 8.8 Z" fill="currentColor" />
      </>
    ),
  },
  {
    id: "link",
    part: "drawing",
    changes: true,
    name: "Arrow between atoms",
    // (a thin arc from one atom to another, an open head at each end, as the menus show one)
    icon: (
      <g strokeWidth={1.5}>
        <path d="M4.5 14 C6 6.5, 14 6.5, 15.5 14" />
        <path d="M16.2 10.8 L15.5 14 L13.6 11.3" />
        <path d="M3.8 10.8 L4.5 14 L6.4 11.3" />
      </g>
    ),
  },
  {
    id: "orbitals",
    part: "drawing",
    changes: true,
    name: "Orbital",
    icon: ORBITALS_ICON,
  },
  {
    id: "table",
    part: "drawing",
    changes: true,
    name: "Table",
    // (a table as it is first put down: three columns, three rows)
    icon: (
      <g strokeWidth={1.5}>
        <rect x="3" y="4" width="14" height="12" rx="1" />
        <path d="M3 8 H17 M3 12 H17 M7.7 4 V16 M12.3 4 V16" />
      </g>
    ),
  },
  {
    id: "cycle",
    part: "drawing",
    changes: true,
    name: "Catalytic cycle",
    // (a circle of curved arrows, as a cycle is drawn)
    icon: (
      <>
        <path d="M10 3.5 A6.5 6.5 0 0 1 16.2 12" />
        <path d="M14.4 11.2 L16.6 14.1 L17.9 10.7 Z" fill="currentColor" />
        <path d="M14 15.6 A6.5 6.5 0 0 1 4.2 13.2" />
        <path d="M3.8 9.4 A6.5 6.5 0 0 1 7 4.2" />
      </>
    ),
  },
  {
    id: "slide",
    part: "slides",
    changes: true,
    name: "Slide",
    // (a frame, its number at its corner, as the page shows a slide)
    icon: (
      <>
        <rect x="3.5" y="5.5" width="14" height="10" rx="1" />
        <circle cx="3.5" cy="5.5" r="2.4" fill="currentColor" />
      </>
    ),
  },
  {
    id: "print",
    part: "slides",
    changes: true,
    name: "Print frame",
    // (a sheet of paper standing, its corner turned, as a print frame is first put down: docs/PRESENTING.md, *Print frames*)
    icon: (
      <>
        <path d="M5.5 2.5 H12 L15.5 6 V17.5 H5.5 Z" />
        <path d="M12 2.5 V6 H15.5" />
      </>
    ),
  },
  {
    id: "column",
    part: "slides",
    changes: true,
    name: "Column print frame",
    // (a frame as wide as a journal's column, its height going on down with what is in it: docs/PRESENTING.md, *A column*)
    icon: (
      <>
        <path d="M5.5 11.5 V3.5 H15.5 V11.5" />
        <path d="M10.5 9 V17 M8 14.5 L10.5 17 L13 14.5" />
      </>
    ),
  },
];

/** What *Projections* opens below the row (docs/EDITOR-2D.md, *Projections*): the tools that put down a solid seen as a drawing is made of it. */
const PROJECTIONS: typeof ROW = [
  {
    id: "chair",
    part: "drawing",
    changes: true,
    name: "Chair",
    // (what it does a second time, said as the pointer rests on it: the view from the other side)
    tip: "Chair. Chosen again on the chair just put down: the view from the other side",
    // (a chair as it is first put down: its up end at the left, the right end lower, every bond plain)
    icon: <path d="M2.5 6.5 L6.2 13.5 L11.8 11.9 L17.5 13.5 L13.8 6.5 L8.2 8.1 Z" />,
  },
  {
    id: "haworth",
    part: "drawing",
    changes: true,
    name: "Haworth ring",
    // (what it does a second time, said as the pointer rests on it: a ring of five, a furanose's)
    tip: "Haworth ring. Chosen again on the ring just put down: a ring of five",
    // (a Haworth ring of six seen from slightly above, every edge at the icons' one weight)
    icon: <path d="M2.8 9.6 L6.6 6 L13.4 6 L17.2 9.6 L13.2 13.6 L6.8 13.6 Z" />,
  },
  {
    id: "newman",
    part: "drawing",
    changes: true,
    name: "Newman projection",
    // (a circle, three bonds meeting at its centre and three starting at its rim)
    icon: (
      <>
        <circle cx="11" cy="11" r="4.2" />
        <path d="M11 11 L11 3.5 M11 11 L4.5 14.8 M11 11 L17.5 14.8" />
        <path d="M14.6 9 L18 7 M7.4 9 L4 7 M11 15.2 L11 19" />
      </>
    ),
  },
];

/** The pen, among the marks on the page after the shapes: its card opened, to write by hand. */
const PEN = {
  id: "pen" as const,
  name: "Pen",
  // (a pen, writing)
  icon: <path d="M4 16 L5 12 L13.5 3.5 L16.5 6.5 L8 15 Z M11.5 5.5 L14.5 8.5" />,
};

/** Who reads and draws a SMILES, by name: Meno, or the plugin chosen for it. */
const smilesDoer = () => (filledByMeno("smiles") ? "Meno" : (rolePlugin("smiles")?.name ?? "Its plugin"));

/** Each that opens a row below the row (or a field): its id. */
const OPENS = ["smiles", "scheme", "marks", "projections"] as const;
const opens = (id: string): id is (typeof OPENS)[number] => (OPENS as readonly string[]).includes(id);

/** The button that opens who does calculations, after the row: what it puts on the page is a workflow's steps. */
const CALCULATIONS: OfPart = { part: "steps", changes: true };

/**
 * What a double-click on empty space opens there: a bond, a chain, a
 * SMILES, words, a reaction arrow or a "+", each an icon - named as the
 * pointer rests on it - put down where the double-click was (a chain
 * begins there, led by a drag from its icon or traced with the button up;
 * a SMILES is typed in a field that opens below the row); and, after a
 * thin rule, one button for calculations, which opens below them to who does them - each
 * plugin added that fills a kind of step, then Meno - each a row of the
 * kinds it fills (docs/WORKFLOWS.md, *A step: from Quick Add*) - and after
 * them the procedures saved, an icon each, named as the pointer rests on
 * it. A wire let go on empty space opens it at its calculations alone,
 * those that take what the wire carries.
 * It stands up and to the right of that point, inside the canvas, and
 * closes on a choice, on Escape, on a press anywhere else and on a turn of
 * the wheel. A name looked up from it arrives all the same where it was
 * closed by anything but Escape (./quickAddSmiles `sendLookUp`).
 */
export default function QuickAdd({
  x,
  y,
  within,
  steps,
  wired = false,
  procedures = [],
  onChoose,
  onChain,
  onArrow,
  onShape,
  onOrbital,
  onTable,
  onSmiles,
  onNamed,
  onFound,
  onSaid,
  onGoesOn,
  onCoordinates,
  onOutput,
  onStep,
  onProcedure,
  onClose,
  anchor,
  typed = false,
  given,
  onGroup,
  onTemplate,
  onPart,
  onWords,
  onPattern,
  pictured,
}: {
  /** Opened by Space pressed twice: its field for a SMILES or a name alone, the caret in it, the card standing about (`x`, `y`) - the middle of the view - rather than up and to the right of it. */
  typed?: boolean;
  /** Words its field opens with, entered once as the chemist's Enter would - but where they read more than one way, or only a look-up reads them: those wait for the choice and for Enter. */
  given?: string;
  /** A group typed in its field - a ring's size, a group the dictionary has, a SMILES with its "*" - offered by its name, and drawn on Enter where the field is aimed (utils/quickAddSmiles `groupTyped`). */
  onGroup?: GroupTyped;
  /** A template of the chemist's own by its name typed in its field, offered with its formula, and put down on Enter exactly as it was laid (utils/quickAddSmiles `templateTyped`). */
  onTemplate?: TemplateTyped;
  /** A part of a PDB entry on the page named in its field - a residue by its number, a chain - offered by its name, and selected on Enter (utils/entryTyped `partTyped`). */
  onPart?: PartTyped;
  /** A text typed in its field set as words: over the arrow it is for, or, plainly no structure, where the field is aimed (utils/wordsTyped `wordsTyped`). */
  onWords?: WordsTyped;
  onPattern?: PatternTyped;
  /** A structure drawn small, for the row of a name read (./components/NamePicture). */
  pictured?: Pictured;
  /** The canvas, for it to stand at its point on the page and the view to ease along for it (useMenuAt). */
  anchor?: MenuAnchor;
  x: number;
  y: number;
  within: { width: number; height: number };
  /** Who does steps, each with the kinds it fills - for a wire, those that take what it carries. */
  steps: readonly QuickGroup[];
  /** Opened by a wire let go: its calculations alone. */
  wired?: boolean;
  /** The procedures saved: each by its id and name, and what it needs that is not added - offered, but not to be put down, where it needs anything. */
  procedures?: readonly { id: string; name: string; needs: readonly string[] }[];
  onChoose: (what: QuickAddChoice) => void;
  /** A chain begun where Quick Add was opened, by a press on its icon. */
  onChain: (press: React.PointerEvent) => void;
  /** An arrow begun where Quick Add was opened, by a press on its icon: drawn to where a drag goes, or - a click - put as one is made. */
  onArrow?: (press: React.PointerEvent) => void;
  /** A shape begun where Quick Add was opened, by a press on its icon (docs/PRESENTING.md, *Shapes*). */
  onShape?: (kind: ShapeKind, press: React.PointerEvent) => void;
  /** An orbital taken from the orbitals' row by a press on its icon: it goes with the pointer to the atom or the bond it is put on (docs/EDITOR-2D.md, *Orbital lobes*). */
  onOrbital?: (form: OrbitalForm, press: React.PointerEvent) => void;
  /** A table's icon pressed: it comes along from there. */
  onTable?: (press: React.PointerEvent) => void;
  /** A SMILES drawn where Quick Add was opened: done, or failing with what to say - or let go of as `drawing` ends, by Stop in the field or by another text typed. */
  onSmiles: (smiles: string, drawing: AbortController) => Promise<void>;
  /** A molecule the dictionary has, typed in the SMILES field and drawn as the dictionary's (chem/resolve): by its label, waited for and let go of as a SMILES is. */
  onNamed?: (label: string, drawing: AbortController) => Promise<void>;
  /**
   * A compound found by its name through a plugin filling the names role (`service`, its name), chosen to be drawn: done, or
   * failing with what to say (chem/nameLookup) - put down where Quick Add was opened, should it have closed meanwhile by anything but
   * Escape (`ask`: utils/quickAddSmiles `putDownFound`), or let go of as `drawing` ends.
   */
  onFound?: (found: NamedStructure, service: string, ask: QuickAddAsk, drawing: AbortController) => Promise<void>;
  /** What a name looked up brought instead of a structure, once Quick Add has closed: said on the page, as what was asked and did not come is. */
  onSaid?: (words: string) => void;
  /** A name still being looked up as Quick Add closes by anything but Escape: said on the page from then on (./lookUpUnderWay). */
  onGoesOn?: (under: LookUpUnderWay) => void;
  /** Coordinates pasted in the SMILES field - a paper's, copied from a PDF: the structures they hold, shown before they are placed (lib/io/coordinates). */
  onCoordinates?: (structures: CoordinateStructure[]) => void;
  /** A calculation's output pasted whole in the SMILES field (lib/calc/probe `outputKindIn`): read as one opened is, put down where Quick Add was opened. */
  onOutput?: (text: string) => void;
  onStep: (kind: StepKind, by: string) => void;
  onProcedure?: (id: string) => void;
  onClose: () => void;
}) {
  const host = useHost();
  const [open, setOpen] = useState<QuickPanel>(wired ? "calculations" : typed ? "smiles" : "none");
  // (the SMILES icon named for names too, once a plugin looks them up)
  const rowName = (c: { id: string; name: string }) => (c.id === "smiles" && onFound && nameFinders().length ? "SMILES or name" : c.name);
  const calcOpen = open === "calculations";
  // (the Calculations rows made the first time they are opened - not as Quick Add opens, where they are shut and would
  //  only add to its first frame - and kept from then on, so that they ease shut whole)
  const [madeBefore, setCalcMade] = useState(calcOpen);
  const calcMade = calcMadeWith(open, madeBefore);
  if (calcMade !== madeBefore) setCalcMade(calcMade);
  const ref = useRef<HTMLDivElement>(null);
  // (going, chosen from or closed: it does nothing more as it fades - theme/leaving)
  const { leaving, held } = useLeaving();
  // (opened with words, it is seen only once it has something to say of them or to choose from, or once drawing them has taken more
  //  than a moment: words drawn at once show the drawing alone)
  const [seen, setSeen] = useState(!given);
  const show = useCallback(() => setSeen(true), []);
  useEffect(() => {
    if (seen || leaving) return;
    const timer = setTimeout(show, WORDS_SEEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [seen, leaving, show]);
  // (what a name looked up from it hears of it: Escape lets the look-up go, any other closing only closes - ./quickAddSmiles)
  const [ask] = useState(quickAddAsk);
  const page = usePage();
  const offers = useOffered();
  const row = ROW.filter(offers);
  const scheme = SCHEME.filter(offers);
  const projections = PROJECTIONS.filter(offers);
  const calculations = offers(CALCULATIONS);
  useEffect(() => {
    if (leaving) quickAddClosed(ask, "elsewhere", onGoesOn);
  }, [leaving, ask, onGoesOn]);
  useEffect(() => {
    if (leaving) return;
    // (a press elsewhere only closes it; a turn of the wheel closes it and zooms; Escape closes it, and lets a look-up it waits for
    //  go - none while a question is asked: ./quickAddLeave)
    const { outside, key: onKey } = quickAddLeaves(
      (t) => !!ref.current?.contains(t as Node),
      (by) => {
        quickAddClosed(ask, by, onGoesOn);
        onClose();
      },
      undefined,
      (e) => page.has(e),
    );
    window.addEventListener("pointerdown", outside, true);
    host.addEventListener("wheel", outside, true);
    host.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      host.removeEventListener("wheel", outside, true);
      host.removeEventListener("keydown", onKey, true);
    };
  }, [onClose, leaving, ask, onGoesOn, page, host]);
  // (a key typed with no icon chosen: the SMILES field opens with it - typing is what a first-time chemist tries - an input
  //  method's composing there: ./quickAddLeave `typedIntoQuickAdd`)
  const [seed, setSeed] = useState<{ text: string; n: number; enter?: true } | null>(given ? { text: given, n: 0, enter: true } : null);
  useEffect(() => {
    if (leaving || wired) return;
    const onType = (e: KeyboardEvent) => {
      const what = typedIntoQuickAdd(e, open !== "none");
      if (!what) return;
      e.stopPropagation();
      if ("seed" in what) {
        e.preventDefault();
        setSeed((s) => ({ text: what.seed, n: (s?.n ?? 0) + 1 }));
      }
      // (the field takes the focus as it opens: SmilesField's own effect - it is inert until then)
      setOpen("smiles");
    };
    host.addEventListener("keydown", onType, true);
    return () => host.removeEventListener("keydown", onType, true);
  }, [leaving, wired, open, host]);
  // (a row for each who does steps, its steps under it - and one for the procedures, after them: as wide as their names need, whatever the row above holds)
  const offered = wired ? [] : procedures;
  // (measured only once its rows are made: a font's measure as Quick Add opens would only add to its first frame)
  const calcWidth = useMemo(
    () => (wired || calcMade ? listWidth([...steps.flatMap((g) => [g.name, ...g.steps.map((k) => k.name)]), ...(wired ? [] : procedures).map((p) => p.name)]) : 0),
    [steps, procedures, wired, calcMade],
  );
  // (its icons, the Calculations one among them, the gaps between them, the divider before Calculations, the card's padding: the rules and the field below span it whole)
  const rowWidth = calculations ? (row.length + 1) * (SIZE + GAP) + 8 + 9 : row.length * (SIZE + GAP) + 8;
  // (a wire's: as wide as its rows, or the words saying there are none)
  const width = wired ? (steps.length ? calcWidth + 8 : 200) : calcOpen ? Math.max(rowWidth, calcWidth + 8) : rowWidth;
  // opened at its point on the page, up and to the right, whatever its size; the view eases along where it would lie past the canvas (useMenuAt) -
  // its field alone about its point, the point given as that up and to the right of which it would stand; opened with words, beside
  // them, the point at their right edge, so that it covers none of them; and nothing eases along for one not seen
  const from = typed ? { x: given ? x : x - width / 2 - MENU_OFF, y: y - TYPED_HIGH / 2 + MENU_OFF } : { x, y };
  useMenuAt(ref, from, seen ? anchor : undefined);
  return (
    <motion.div
      ref={ref}
      {...RISE}
      animate={seen ? RISE.animate : RISE.initial}
      {...held}
      role="toolbar"
      aria-label="Add"
      data-place="quick-add"
      className="absolute z-50 rounded-lg border border-gh-line bg-white p-1 shadow-lg"
      style={{ left: from.x + MENU_OFF, top: from.y - MENU_OFF, transformOrigin: typed ? "center" : "top left", maxHeight: within.height - 2 * MENU_MARGIN, overflowY: "auto", ...(seen ? {} : { pointerEvents: "none" }) }}
    >
      {!wired && !typed && (
        <div className="flex items-center gap-0.5">
          {row.map((c) => (
            <button
              key={c.id}
              aria-label={rowName(c)}
              data-tip={rowName(c)}
              aria-expanded={opens(c.id) ? panelShows(open, c.id) : undefined}
              onPointerDown={c.id === "chain" ? (e) => e.button === 0 && onChain(e) : c.id === "arrow" && onArrow ? (e) => e.button === 0 && onArrow(e) : undefined}
              onClick={
                c.id === "chain" || (c.id === "arrow" && onArrow)
                  ? undefined
                  : opens(c.id)
                    ? (e) => togglesOn(e.detail) && setOpen((o) => toggledPanel(o, c.id as QuickPanel))
                    : () => onChoose(c.id as QuickAddChoice)
              }
              className={`meno-press relative rounded-md flex items-center justify-center text-gh-black transition-colors duration-150 ease-meno ${opens(c.id) && panelShows(open, c.id) ? "bg-gh-base" : "hover:bg-gh-base"}`}
              style={{ width: SIZE, height: SIZE }}
            >
              <svg viewBox="0 0 20 20" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {c.icon}
              </svg>
              {(c.id === "scheme" || c.id === "marks" || c.id === "projections") && <OpensRow />}
            </button>
          ))}
          {calculations && (
            <>
              <div className="mx-1 h-6 border-l border-gh-line" role="separator" />
              <button
                aria-label="Calculations"
                aria-expanded={calcOpen}
                data-tip="Calculations"
                onClick={(e) => togglesOn(e.detail) && setOpen((o) => (o === "calculations" ? "none" : "calculations"))}
                className={`meno-press rounded-md flex items-center justify-center text-gh-black transition-colors duration-150 ease-meno ${calcOpen ? "bg-gh-base" : "hover:bg-gh-base"}`}
                style={{ width: SIZE, height: SIZE }}
              >
                {/* (as heavy as the glyphs beside it, drawn on a 20-unit square) */}
                <CalculationsGlyph stroke={2.1} />
              </button>
            </>
          )}
        </div>
      )}
      {/* (the SMILES field, likewise) */}
      {!wired && (
        <Room open={open === "smiles"}>
          {/* (clipped for the ease - but over the card's padding, so the field's focus ring shows whole: at its sides; alone, with no rule
               over it to leave room, above and below it too) */}
          <div className={typed ? "-m-1 p-1 overflow-hidden" : "-mx-1 px-1 overflow-hidden"} inert={open !== "smiles"}>
            <SmilesField width={width - 8} widest={within.width - 2 * MENU_MARGIN - 8} open={open === "smiles"} alone={typed} seed={seed} onWaits={show} onGroup={onGroup} onTemplate={onTemplate} onPart={onPart} onWords={onWords} onPattern={onPattern} pictured={pictured} onSmiles={onSmiles} onNamed={onNamed} onFound={onFound} onSaid={onSaid} ask={ask} onCoordinates={onCoordinates} onOutput={onOutput} />
          </div>
        </Room>
      )}
      {/* (a scheme's row, likewise: each put down where Quick Add was opened, as the row's own are) */}
      {!wired && !typed && (
        <Room open={panelShows(open, "scheme")}>
          <div className="overflow-hidden" inert={!panelShows(open, "scheme")}>
            <div role="group" aria-label="Scheme" className="mt-1 pt-1 border-t border-gh-line flex items-center gap-0.5" style={{ width: width - 8 }}>
              {scheme.map((c) =>
                c.id === "orbitals" ? (
                  <RowIcon key={c.id} name={c.name} icon={c.icon} shown={open === "orbitals"} onClick={(e) => togglesOn(e.detail) && setOpen((o) => toggledPanel(o, "orbitals"))} />
                ) : c.id === "table" ? (
                  // (the table itself, taken by a press, as a shape is)
                  <RowIcon key={c.id} name={c.name} icon={c.icon} onPointerDown={(e) => e.button === 0 && onTable?.(e)} />
                ) : (
                  // (what draws a slide or a print frame, asked for as the pointer comes onto it)
                  <RowIcon key={c.id} name={c.name} icon={c.icon} onPointerEnter={c.part === "slides" ? () => ahead("presenting") : undefined} onClick={() => onChoose(c.id as QuickAddChoice)} />
                ),
              )}
            </div>
            {/* (the orbitals, in a row under it, each the orbital itself: taken by a press, as a shape is - an atom's, then a bond's) */}
            <Room open={open === "orbitals"}>
              <div className="overflow-hidden" inert={open !== "orbitals"}>
                <div role="group" aria-label="Orbital" className="mt-1 pt-1 border-t border-gh-line flex items-center gap-0.5" style={{ width: width - 8 }}>
                  {[...ATOM_ORBITALS, ...BOND_ORBITALS].map((form) => (
                    <RowIcon key={form} name={orbitalName(form)} icon={ORBITAL_ICONS[form]} onPointerDown={(e) => e.button === 0 && onOrbital?.(form, e)} />
                  ))}
                </div>
              </div>
            </Room>
          </div>
        </Room>
      )}
      {/* (the projections, likewise: each tool puts its solid down where Quick Add was opened) */}
      {!wired && !typed && (
        <Room open={open === "projections"}>
          <div className="overflow-hidden" inert={open !== "projections"}>
            <div role="group" aria-label="Projections" className="mt-1 pt-1 border-t border-gh-line flex items-center gap-0.5" style={{ width: width - 8 }}>
              {projections.map((c) => (
                <RowIcon key={c.id} name={c.name} tip={c.tip} icon={c.icon} onClick={() => onChoose(c.id as QuickAddChoice)} />
              ))}
            </div>
          </div>
        </Room>
      )}
      {/* (the marks on the page, likewise: each shape drawn from where Quick Add was opened, by a drag from its icon or traced with the button up; the pen, its card opened) */}
      {!wired && !typed && (
        <Room open={open === "marks"}>
          <div className="overflow-hidden" inert={open !== "marks"}>
            <div role="group" aria-label="Marks on the page" className="mt-1 pt-1 border-t border-gh-line flex items-center gap-0.5" style={{ width: width - 8 }}>
              {SHAPE_KINDS.map((k) => (
                <RowIcon key={k} name={SHAPE_NAMES[k]} icon={SHAPE_ICONS[k]} onPointerDown={(e) => e.button === 0 && onShape?.(k, e)} />
              ))}
              <RowIcon name={PEN.name} icon={PEN.icon} onClick={() => onChoose(PEN.id)} />
            </div>
          </div>
        </Room>
      )}
      {/* (opening below the row in a short ease, not at once) */}
      {!typed && (
      <Room open={calcOpen}>
        <div className="overflow-hidden">
          <div className={wired ? "" : "mt-1 pt-1 border-t border-gh-line"} style={{ width: width - 8 }}>
            {!calcMade ? null : steps.length || offered.length ? (
              <QuickAddCalculations steps={steps} procedures={offered} width={width - 8} shown={calcOpen} onStep={onStep} onProcedure={onProcedure} />
            ) : (
              <div className="px-2 text-xs leading-9 text-gh-gray whitespace-nowrap">No step added takes this</div>
            )}
          </div>
        </div>
      </Room>
      )}
    </motion.div>
  );
}

/**
 * Where a SMILES is typed, below Quick Add's row: Enter draws it - the
 * first time, once the plugin that reads SMILES is set up - and what went
 * wrong, if anything, is said under it. Coordinates pasted in it are read
 * whole, their lines' ends and all, which the field itself would drop.
 * A molecule the dictionary has - DMF, Et3N, THF - is drawn from the
 * dictionary, its name and formula said under the field as it is typed;
 * where the text is that and a SMILES too (NBS), each is offered there, the
 * SMILES first, and Enter draws the one chosen - by a click, or the up and
 * down arrows (chem/resolve).
 *
 * Where plugins look names up (the names role) and one or more of them
 * takes the text (each says what it takes: lib/plugins/accepts), one more
 * row is offered, last - first only where nothing else reads: the text
 * looked up at every one of them that takes it, together. Nothing goes out
 * while typing: only that row chosen, by Enter or a click, sends it
 * (chem/nameLookup, docs/EDITOR-2D.md *Quick Add*).
 */
function SmilesField({
  width,
  widest,
  open,
  alone = false,
  seed,
  onWaits,
  onSmiles,
  onNamed,
  onFound,
  onSaid,
  ask,
  onCoordinates,
  onOutput,
  onGroup,
  onTemplate,
  onPart,
  onWords,
  onPattern,
  pictured,
}: {
  width: number;
  /** The widest it may be made for the words of what it reads as. */
  widest: number;
  open: boolean;
  /** The card's field alone, no row over it: no rule above it. */
  alone?: boolean;
  /** A key typed in Quick Add with no icon chosen: the field begun with it (each its own `n`) - or words it was opened with, entered once too (`enter`). */
  seed?: { text: string; n: number; enter?: true } | null;
  /** The words it was opened with not drawn as they were entered: something of them is said, or there is a choice to make. */
  onWaits?: () => void;
  onSmiles: (smiles: string, drawing: AbortController) => Promise<void>;
  onNamed?: (label: string, drawing: AbortController) => Promise<void>;
  onFound?: (found: NamedStructure, service: string, ask: QuickAddAsk, drawing: AbortController) => Promise<void>;
  onSaid?: (words: string) => void;
  /** The Quick Add it is in, as a look-up sent from it hears of it: let go by Escape, or closed otherwise and going on. */
  ask: QuickAddAsk;
  onCoordinates?: (structures: CoordinateStructure[]) => void;
  onOutput?: (text: string) => void;
  onGroup?: GroupTyped;
  onTemplate?: TemplateTyped;
  onPart?: PartTyped;
  onWords?: WordsTyped;
  onPattern?: PatternTyped;
  /** A structure drawn small, for the row of a name read (./components/NamePicture). */
  pictured?: Pictured;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  // (a SMILES no plugin here reads: the plugins online that do, each to add - RoleOffer)
  const [needs, setNeeds] = useState<RoleId | null>(null);
  const [busy, setBusy] = useState(false);
  // (what is being laid out for the field - typed as a SMILES or by its name, or found - said under it once it takes longer than a moment, with Stop: a protein's chain takes minutes)
  const layingSince = useSinceAMoment(busy);
  // (where chemistry stands while it is got ready or started: one line under the field - a SMILES typed meanwhile is drawn all the same, Meno reading it itself)
  const chem = useChem();
  // (the first start's card, where it sets chemistry up: said here too, as the card says it)
  const card = useFirstSetUp();
  // (how far what it downloads has come: the worker's set-up's, or the card's plugin's while the card sets it up)
  const comingFor = chem.state === "setting-up" ? chem.id : card.phase === "going" ? card.plugin?.id : undefined;
  const share = useDownloads((d) => (comingFor ? d[comingFor] : undefined));
  const fetched = useFetched((d) => (comingFor ? d[comingFor] : undefined));
  // (what the text reads as - offered only where the dictionary has it: a SMILES alone is drawn as it was - and which is chosen)
  const named = onNamed != null;
  // (a group - a ring's size, a group the dictionary has, a SMILES with its "*" - read by the same reader, named and offered as the
  //  dictionary's molecules are, as it goes where the field is aimed; refused where it cannot go there: its chip says why, and Enter
  //  draws nothing - ./quickAddSmiles `fieldReadings`)
  const read0 = useMemo(() => fieldReadings(text, named, onGroup, onTemplate, onPart, onWords), [text, named, onGroup, onTemplate, onPart, onWords]);
  // (a pattern, a SMARTS: what it matches on the page offered to be selected, once it is found - ./quickAddPattern)
  const pattern = usePatternFound(text, read0, onPattern);
  const read1 = useMemo(() => (onPattern ? withPattern(text, read0, pattern.found) : read0), [text, read0, pattern.found, onPattern]);
  // (a name nothing else here reads, read by Meno itself: a row for each compound it is the name of - ./useNameRead)
  const name = useNameRead(text, read0, named);
  const { readings, group, refused, beside } = useMemo(() => withNames(read1, name.rows), [read1, name.rows]);
  // (the plugins that look names up, and of them those that take the text; the network's state, for a lookup that cannot go out)
  const finders = onFound ? nameFinders() : [];
  const fit = fitting(text, finders);
  const offline = useNetwork((n) => n.offline);
  // (those known not to be added - taken away, or their set-up not done - left out; none else, and the lookup is offered as such: nothing asked of the network for it)
  const readers = useReaders((r) => r.state);
  const away = (id: string) => readers[id] === "absent" || readers[id] === "removing";
  // (what the row says, and who can answer now - offline, a dictionary on this computer all the same: chem/nameLookupRun)
  const row = lookUpRow(text.trim(), fit, away, offline);
  // (a group typed is no name to look up)
  const lookable = fit.length > 0 && text.trim().length > 0 && !group && !refused;
  // (with a lookup offered, every reading is offered beside it - a SMILES alone too - and the lookup last: ./quickAddSmiles)
  const shown = fieldRows(readings, lookable, group);
  const { offered, rows } = shown;
  // (nothing Enter could do: refused, or a peptide's line with a symbol that is not known, and nothing else read or to be looked up)
  const notRead = refused ?? (rows ? undefined : beside);
  // (none chosen: the row the field begins at, ./quickAddSmiles `fieldRows`)
  const [choice, setChoice] = useState<number | null>(null);
  const at = Math.min(choice ?? shown.first, Math.max(0, rows - 1));
  const lookupChosen = lookable && at === offered.length;
  const chosen: FieldReading | undefined = lookupChosen ? undefined : offered[at];
  // (what a lookup came to - going, found several to choose from, or said - for the text it was asked for; and which found is chosen)
  const [looked, setLooked] = useState<{ name: string; going: true; since: number } | { name: string; answers: Answer[] } | null>(null);
  const [pick, setPick] = useState(0);
  const answers = looked && "answers" in looked ? looked.answers : null;
  // (a name typed that only a look-up reads: what looks it up started now, before it is sent - nothing goes out: chem/nameLookupRun)
  const early = lookupChosen && !offered.length && !name.looking ? row.now : null;
  const earlyIds = early?.map((p) => p.id).join(" ") ?? "";
  useEffect(() => {
    if (earlyIds) readyToLookUp(nameFinders().filter((p) => earlyIds.split(" ").includes(p.id)));
  }, [earlyIds]);
  const all = useMemo(() => (answers ? foundIn(answers) : []), [answers]);
  // (offered to choose from: several - or one, where another could not be looked up now: chem/nameLookup `onlyFound`)
  const several = answers && all.length && !onlyFound(answers) ? all : null;
  // (each lookup's own number: one asked again, or the text changed, and an answer that comes after is dropped - not Quick Add
  //  closed, but by Escape: a look-up sent arrives where it was asked for: ./quickAddSmiles `sendLookUp`)
  const asked = useRef(0);
  // (a SMILES being read: a second Enter as quick as the first finds it so, though React has not drawn the first's yet)
  const reading = useRef(false);
  // (a compound found that a plugin missing kept from being drawn: drawn once that plugin is added, not looked up again)
  const foundAgain = useRef<FoundBy | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  // (begun with the key typed in Quick Add: what is there now, as typed, the caret after it)
  useEffect(() => {
    if (!seed) return;
    setText(seed.text);
    setChoice(null);
    setError(null);
    setNeeds(null);
  }, [seed]);
  /** Something begun to be laid out for the field - a SMILES, a name of the dictionary's, a compound found - said and let go of alike, whichever it is. */
  const drawingBegun = (): AbortController => {
    reading.current = true;
    setBusy(true);
    setError(null);
    return (ask.drawing = new AbortController());
  };
  /** It drawn, or not; unless it was let go of since, and another may be under way. */
  const drawingDone = (drawing: AbortController) => {
    if (ask.drawing !== drawing) return;
    ask.drawing = null;
    reading.current = false;
    setBusy(false);
  };
  /** What is being laid out for the field let go of - Stop pressed, or the text changed: nothing of it comes, and the field stays, ready for what stands in it. */
  const letGoDrawing = () => {
    const drawing = ask.drawing;
    if (!drawing) return;
    drawing.abort();
    drawingDone(drawing);
  };
  /** The SMILES read and drawn, or a name of the dictionary's (`by`: `onNamed`); or why not - the characters at fault selected in the field, where Meno's reader says where (./quickAddSmiles). */
  const read = (smiles: string, by = onSmiles) => {
    foundAgain.current = null;
    setNeeds(null);
    const drawing = drawingBegun();
    void readSmiles(smiles, (s) => by(s, drawing), smilesDoer(), by === onSmiles ? "SMILES" : "compound")
      .then((r) => {
        // (let go of: nothing went wrong)
        if (!r || drawing.signal.aborted) return;
        setError(r.error);
        setNeeds(r.needs);
        const field = input.current;
        const fault = r.place && field ? faultInField(field.value, smiles, r.place) : null;
        if (field && fault) {
          field.focus();
          field.setSelectionRange(fault[0], fault[1]);
        }
      })
      .finally(() => drawingDone(drawing));
  };
  /** A compound found (by the name `name`) drawn; or why not, said under the field - or, Quick Add closed since, on the page. */
  const draw = (found: FoundBy, name: string): Promise<void> => {
    if (!onFound) return Promise.resolve();
    foundAgain.current = null;
    const drawing = drawingBegun();
    return onFound(found.f, found.by.name, ask, drawing)
      .catch((e: unknown) => {
        // (let go of: nothing went wrong)
        if (drawing.signal.aborted) return;
        // (said as a SMILES not drawn is - a plugin missing offered as there, and drawn once it is added: `foundAgain`)
        const r = notDrawnSaid(e, "compound", smilesDoer());
        if (ask.closed) {
          if (!ask.cancelled) onSaid?.(`“${name}” was not added: ${r.error}`);
          return;
        }
        foundAgain.current = r.needs ? found : null;
        setError(r.error);
        setNeeds(r.needs);
      })
      .finally(() => drawingDone(drawing));
  };
  /** The text looked up at the plugins that take it, in turn, as the chemist chose: one found among them all drawn at once, several offered, none or errors said - or, Quick Add closed since, said on the page. */
  const lookUp = (name: string) => {
    const { asking, now } = lookUpRow(name, fitting(name, finders), away, offline);
    if (!now.length) return;
    const mine = ++asked.current;
    setError(null);
    setNeeds(null);
    setPick(0);
    setLooked({ name, going: true, since: Date.now() });
    void sendLookUp(
      name,
      // (offline, a service is asked too, after a dictionary that has nothing: its answer says that it needs the network)
      lookUpAsked(now),
      (signal) => lookUpNames(asking, name, undefined, signal),
      ask,
      () => asked.current === mine,
      {
        inField: (answers) => {
          setLooked({ name, answers });
          const only = onlyFound(answers);
          if (only) return draw(only, name);
        },
        draw: (f) => draw(f, name),
        say: (words) => onSaid?.(words),
      },
    );
  };
  /** The look-up under way let go of, at its plugins too - the text changed, or Stop pressed: the field stays as it is. */
  const letGo = () => {
    asked.current += 1;
    setLooked(null);
    ask.under?.stop();
  };
  const going = !!looked && "going" in looked;
  // (the lines under the field, each said once here: the services with none by this name, together; each error)
  const said = answers ? answersSaid(answers) : null;
  /** What Enter does: what the text reads as, drawn or put down, or looked up. */
  const enter = (nameRead = !name.looking) => {
    const smiles = text.trim();
    // (a group refused: nothing drawn - its chip says why)
    if (!smiles || busy || going || reading.current) return;
    // (a pattern chosen, or nothing else, still looked for: what it matches selected as soon as it is found)
    if (pattern.looking && (chosen?.as === "pattern" || (!readings.length && (pattern.plain || !lookable)))) {
      const nth = Math.max(0, offered.filter((r) => r.as === "pattern").findIndex((r) => r === chosen));
      return pattern.whenFound((rows) => onPattern!.draw(rows[nth] ?? rows[0]));
    }
    if (notRead) return;
    // (one name of several compounds: none of them taken till one is chosen)
    if (at < 0) return;
    // (not read as a name yet, and no row chosen: done once it is - one compound drawn, of several none taken; what Meno reads is looked up nowhere)
    if (!nameRead && choice === null && !(chosen?.as === "words" && chosen.over))
      return name.whenRead((rows) => {
        if (rows.length === 1) read(rows[0].smiles);
        else if (!rows.length) enter(true);
      });
    const does = enterDoes(shown, at, !!several, group);
    if (does === "group" && group) onGroup!.draw(group);
    else if (does === "template" && chosen?.as === "template") onTemplate!.draw(chosen);
    else if (does === "part" && chosen?.as === "part") onPart!.draw(chosen);
    else if (does === "words" && chosen?.as === "words") onWords!.draw(chosen);
    else if (does === "pattern" && chosen?.as === "pattern") onPattern!.draw(chosen);
    else if (does === "spiro" && chosen?.as === "ring") onGroup!.draw(chosen);
    else if (does === "beside" && chosen?.as === "label") onGroup!.draw(chosen);
    else if (does === "found") draw(several![Math.min(pick, several!.length - 1)], looked!.name);
    else if (does === "look up") lookUp(smiles);
    else if (does === "named" && chosen?.as === "label") read(chosen.label, onNamed!);
    // (a peptide's line: its SMILES, laid out and put down as one typed is)
    else if ((does === "peptide" || does === "name") && (chosen?.as === "peptide" || chosen?.as === "name")) read(chosen.smiles);
    else read(smiles);
  };
  // (words it was opened with, entered once they stand in the field: read as typed ones are - but nothing goes out on its own, and of
  //  several readings none is taken for the chemist: those wait there for a choice and for Enter. A peptide's one-letter symbols are
  //  no reading beside another - DMAP is the dictionary's - and not taken for the chemist alone: EDTA)
  const entered = useRef(false);
  useEffect(() => {
    if (!seed?.enter || entered.current || text !== seed.text || name.looking) return;
    entered.current = true;
    const sure = offered.filter((r) => !(r.as === "peptide" && r.letters)).length;
    const waits = lookupChosen || sure > 1 || (offered.length > 0 && !sure);
    if (!waits) enter();
    // (nothing entered: there is a choice to make, or what cannot be put there to say)
    if (waits || notRead) onWaits?.();
  });
  // (and what could not be drawn is said)
  useEffect(() => {
    if (error || needs) onWaits?.();
  }, [error, needs, onWaits]);
  // (the row of what it reads as, wider than the card: the field made as wide as its words, eased, as far as the canvas goes)
  const [words, setWords] = useState(0);
  const wide = rows > 0 && !several ? Math.max(width, Math.min(words, widest)) : width;
  const nothingFound = said?.none ?? null;
  const lookupErrors = said?.errors ?? [];
  const standing = !error && !needs ? chemistryLine(chem, share, card, fetched) : null;
  // (nothing here takes it as a name, and nothing reads it: the plugins online that look names up offered)
  const offerName = !!error && !needs && !!onFound && !fit.length && !readings.length;
  /** The field's text is `value` now. */
  const typed = (value: string) => {
    setText(value);
    setChoice(null);
    setError(null);
    setNeeds(null);
    // (another text: what was asked for by the last is let go - a lookup under way, and what it found, and what is being laid out)
    letGo();
    letGoDrawing();
  };
  return (
    <form
      className={`${alone ? "pb-0.5" : "mt-1 pt-1 pb-0.5 border-t border-gh-line"} transition-[width] duration-200 ease-meno motion-reduce:transition-none`}
      style={{ width: wide }}
      onSubmit={(e) => {
        e.preventDefault();
        enter();
      }}
    >
      <input
        ref={input}
        value={text}
        onChange={(e) => typed(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          const step = e.key === "ArrowDown" ? 1 : -1;
          if (several) {
            e.preventDefault();
            const n = several.length;
            setPick((p) => (Math.min(p, n - 1) + step + n) % n);
            return;
          }
          if (rows < 2) return;
          e.preventDefault();
          setChoice(at < 0 ? (step > 0 ? 0 : rows - 1) : (at + step + rows) % rows);
        }}
        onPaste={(e) => {
          const as = pastedAs(e.clipboardData.getData("text/plain"), { output: !!onOutput, coordinates: !!onCoordinates });
          if (!as) return;
          e.preventDefault();
          if ("smiles" in as) {
            // (put in where the caret stands, as the paste itself would have been)
            const field = e.currentTarget;
            field.setRangeText(as.smiles, field.selectionStart ?? 0, field.selectionEnd ?? 0, "end");
            typed(field.value);
          } else if ("output" in as) onOutput!(as.output);
          else onCoordinates!(as.structures);
        }}
        placeholder={named || finders.length ? (onCoordinates ? "SMILES, name or coordinates" : "SMILES or name") : onCoordinates ? "SMILES or coordinates" : "SMILES"}
        aria-label={named || finders.length ? "SMILES or name" : "SMILES"}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        className="w-full h-8 rounded-md border border-gh-line px-2 font-mono text-xs outline-none focus:border-accel-base focus:ring-2 focus:ring-accel-lightbase"
      />
      {/* (each line under the field comes and goes eased, the card growing down from the field: `Under`) */}
      {/* (the compounds a name is of, a row each) */}
      <Under shown={!several && name.seen.rows.length > 0}>
        {name.seen.rows.length > 0 && <NameRows {...name.seen} chosen={chosen} held={name.looking} onChoose={(r) => setChoice(offered.indexOf(r))} pictured={pictured} />}
      </Under>
      <Under shown={offered.some((r) => r.as !== "name") || (rows > 0 && lookable && !several)}>
        <DrawAs
          offered={offered}
          chosen={chosen}
          onChoose={setChoice}
          onWide={setWords}
          lookup={
            lookable
              ? {
                  text: going ? "Looking up…" : row.says,
                  typed: going || !row.now.length ? undefined : text.trim(),
                  chosen: lookupChosen,
                  dim: !row.now.length && !going,
                  since: looked && "going" in looked ? looked.since : undefined,
                  onStop: letGo,
                  onChoose: () => {
                    setChoice(offered.length);
                    if (!busy && !going && !reading.current) lookUp(text.trim());
                  },
                }
              : undefined
          }
        />
      </Under>
      {/* (a group typed that cannot go where the field is aimed: why, in its chip - nothing to choose, and Enter draws nothing; and why a
          ring with the atom in it is not offered beside the one joined to it, which Enter draws) */}
      <Under shown={!!(refused ?? beside) && !several}>{(refused || beside) && <RefusedChip refused={(refused ?? beside)!} />}</Under>
      <Under shown={!!several && !!answers}>
        {several && answers && (
          <FoundRows
            answers={answers}
            chosen={Math.min(pick, several.length - 1)}
            onChoose={(i) => {
              setPick(i);
              // (one drawn at a time: a second chosen while the first is read is not drawn over it)
              if (!reading.current) draw(several[i], looked!.name);
            }}
            onAgain={() => {
              if (!busy && !reading.current) lookUp(looked!.name);
            }}
          />
        )}
      </Under>
      <Under shown={layingSince != null}>
        {layingSince != null && (
          <div role="status" className="flex items-center gap-1.5 pl-0.5 pt-1 text-[11px] leading-snug text-gh-gray">
            <ArrowPathIcon className="h-3 w-3 shrink-0 animate-spin motion-reduce:animate-none [animation-duration:2s]" aria-hidden />
            <span>Laying out the structure…</span>
            <Elapsed since={layingSince} />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={letGoDrawing}
              className="h-6 shrink-0 rounded-full px-2 text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base"
            >
              Stop
            </button>
          </div>
        )}
      </Under>
      {/* (a name read in part and not to its end: where the reading stopped, quietly - it may be half typed) */}
      <Under shown={!!name.stopped && !error && !looked}>{name.stopped && <div className="px-0.5 pt-1 text-[11px] leading-snug text-gh-gray break-words">{name.stopped}</div>}</Under>
      <Under shown={!!nothingFound}>{nothingFound && <div className="px-0.5 pt-1 text-[11px] leading-snug text-gh-gray">{nothingFound}</div>}</Under>
      <Under shown={lookupErrors.length > 0}>
        {lookupErrors.length > 0 && (
          <div className="px-0.5 pt-1 text-[11px] leading-snug text-accel-accent break-words">
            {lookupErrors.map((e, i) => (
              <div key={i}>{e}</div>
            ))}
          </div>
        )}
      </Under>
      {/* (where chemistry stands, while it is got ready or started - many seconds on a first start: said here, where it is typed) */}
      <Under shown={!!standing}>
        {standing && (
          <div role="status" className="px-0.5 pt-1 text-[11px] leading-snug text-gh-gray">
            {standing}
          </div>
        )}
      </Under>
      <Under shown={!!error}>
        {error && (
          <div role="alert" className="px-0.5 pt-1 text-[11px] leading-snug text-accel-accent break-words">
            {error}
          </div>
        )}
      </Under>
      {/* (no plugin looks names up and nothing here reads the text: the role offered, quietly - looked up later only on the chemist's Enter) */}
      <Under shown={offerName}>
        {offerName && (
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setNeeds("names")} className="px-0.5 pt-1 text-[11px] text-gh-gray hover:text-gh-black transition-colors duration-150 ease-meno">
            Look it up as a name…
          </button>
        )}
      </Under>
      <Under shown={!!needs}>
        {needs && (
          <div className="flex flex-wrap items-center gap-1.5 px-0.5 pt-1 text-[11px]">
            <RoleOffer
              role={needs}
              // (added: what was typed is read again, and drawn - not typed again; a name is looked up only on the chemist's Enter)
              done={() => {
                const letGo = () => {
                  setError(null);
                  setNeeds(null);
                };
                offerDone(needs, foundAgain.current, text, reading.current, { read, draw: (f) => draw(f, looked?.name ?? text.trim()), letGo });
              }}
            />
          </div>
        )}
      </Under>
    </form>
  );
}

/**
 * The compounds a name was found as, by each service that found any, in
 * the plugins' order and each in its service's order, none chosen for the
 * chemist: each by its title, formula and id - what a service gave its
 * structure alone for, its formula as Meno reads it, or none where Meno
 * could not - and in words what is not plain about it; how many more each
 * service has, where it has more; and how many could not be looked up now,
 * which ones on hovering it, with the name looked up again (`onAgain`)
 * beside it. Where more than one service found any,
 * each one's are under its name. Enter, or a click, draws the one chosen;
 * the arrows go through them all.
 */
export function FoundRows({ answers, chosen, onChoose, onAgain }: { answers: readonly Answer[]; chosen: number; onChoose: (i: number) => void; onAgain: () => void }) {
  const by = answers.filter((a) => "found" in a.found && a.found.found.length > 0);
  const named = by.length > 1;
  let at = 0;
  return (
    <div className="pt-1">
      <div role="radiogroup" aria-label={`Found at ${listSaid(by.map((a) => a.by.name))}`} className="flex flex-col gap-0.5">
        {by.map((a) => {
          if (!("found" in a.found)) return null;
          const { found, more, unasked = [] } = a.found;
          return (
            <div key={a.by.id} role="group" aria-label={named ? a.by.name : undefined} className="flex flex-col gap-0.5">
              {named && <div className="px-0.5 pt-0.5 text-[11px] font-medium text-gh-gray">{a.by.name}</div>}
              {found.map((f) => {
                const i = at++;
                const notes = foundNotes(f);
                const head = [f.title, ...(f.formula ? [f.formula] : []), f.id].join(" · ");
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={i === chosen}
                    aria-label={[head, ...(notes.length ? [notes.join(", ")] : [])].join(", ")}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onChoose(i)}
                    className={`w-full rounded-md border px-2 py-1 text-left text-[11px] leading-snug transition-colors duration-150 ease-meno ${i === chosen ? "border-accel-base bg-accel-lightbase text-gh-black" : "border-gh-line text-gh-gray hover:bg-gh-base"}`}
                  >
                    <span className="block truncate">
                      {f.title}
                      {f.formula && (
                        <>
                          {" · "}
                          <FormulaText text={f.formula} />
                        </>
                      )}
                      {" · "}
                      {f.id}
                    </span>
                    {notes.length > 0 && <span className="block truncate text-gh-gray">{notes.join(", ")}</span>}
                  </button>
                );
              })}
              {more > 0 && (
                <div className="px-0.5 pt-1 text-[11px] text-gh-gray">
                  and {more} more at {a.by.name}
                </div>
              )}
              {unasked.length > 0 && (
                <div role="status" className="flex items-baseline gap-2 px-0.5 pt-1 text-[11px] text-gh-gray">
                  <span title={unasked.map((u) => `${u.title} \u00b7 ${u.id}`).join("\n")}>{unaskedSaid(unasked.length)}</span>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onAgain} className="shrink-0 rounded-full px-2 text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base">
                    Look up again
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * What the SMILES field's text will be drawn as, under it: each reading -
 * the SMILES, the dictionary's molecule by its name (or its label) - with
 * its formula (once, where the label is the formula), the one chosen in
 * Meno's colour; a click chooses another.
 */
export function DrawAs({
  offered,
  chosen,
  onChoose,
  onWide,
  lookup,
}: {
  offered: readonly FieldReading[];
  chosen: FieldReading | undefined;
  onChoose: (i: number) => void;
  /** How wide the row has to be for its words to be read whole, as they change (utils/readingsWide). */
  onWide?: (px: number) => void;
  /** The text looked up as a name, last: what the row says (`typed`, the text typed, where the row says it), whether it is chosen, dimmed where it cannot go out; being looked up, since when, and what Stop does. */
  lookup?: { text: string; typed?: string; chosen: boolean; dim: boolean; since?: number; onStop?: () => void; onChoose: () => void };
}) {
  // (the typed text inside the lookup's words, where they hold it: shortened first, the words about it kept whole)
  const quoted = lookup?.typed ? lookup.text.indexOf(`“${lookup.typed}”`) : -1;
  const at = quoted < 0 ? -1 : quoted + 1;
  const line = useRef<HTMLDivElement>(null);
  // (a name's compounds have rows of their own: `NameRows`)
  const chips = offered.flatMap((r, i) => (r.as === "name" ? [] : [{ r, i }]));
  const place = chosen ? chips.findIndex(({ r }) => r === chosen) : chips.length;
  useEffect(() => {
    const on = line.current?.children[place];
    if (on instanceof HTMLElement) line.current!.scrollTo?.({ left: on.offsetLeft - line.current!.offsetLeft - (line.current!.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [place]);
  useLayoutEffect(() => {
    if (line.current) onWide?.(readingsWide(line.current));
  }, [offered, lookup?.text, lookup?.typed, onWide]);
  return (
    // (one line, always - the card keeps its height from key to key: where the chips do not fit, the lookup gives way first, then the readings)
    // (and the one the keys choose brought along into it, where the readings are more than fit: the residues of one number)
    <div ref={line} role="radiogroup" aria-label={offered.some((r) => r.as === "part" || r.as === "pattern") ? "Select or draw as" : offered.some((r) => r.as === "words") ? "Set or draw as" : "Draw as"} className="flex flex-nowrap gap-1 pt-1 overflow-hidden">
      {chips.map(({ r, i }) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={r === chosen}
          // (named by the words it shows, its formula's counts among them - not left to how its parts are set)
          aria-label={readingSaid(r)}
          data-part={r.as === "part" ? "" : undefined}
          // (the field keeps the keys: Enter still draws)
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChoose(i)}
          // (a residue's name kept whole: one shortened is another's too)
          className={`h-6 rounded-full max-w-full truncate border px-2 text-[11px] leading-6 transition-colors duration-150 ease-meno ${r.as === "part" ? "shrink-0" : ""} ${r === chosen ? "border-accel-base bg-accel-lightbase text-gh-black" : "border-gh-line text-gh-gray hover:bg-gh-base"}`}
        >
          {/* (what it shows and what it is named by, from one place: ./quickAddSmiles `readingParts`; a label that is its formula, PdCl2, said once) */}
          <ReadingShown r={r} />
        </button>
      ))}
      {lookup && (
        <button
          type="button"
          role="radio"
          aria-checked={lookup.chosen}
          aria-label={lookup.text}
          aria-disabled={lookup.dim || undefined}
          onMouseDown={(e) => e.preventDefault()}
          onClick={lookup.onChoose}
          // (it shrinks so much faster than a reading that a reading is shortened only once it can shrink no more: its words about the typed text whole -
          //  but being looked up, it holds no typed text, and is what is watched: whole)
          className={`h-6 ${lookup.since !== undefined ? "shrink-0" : "shrink-[100000]"} rounded-full border px-2 text-[11px] leading-6 transition-colors duration-150 ease-meno ${at >= 0 ? "grid grid-cols-[auto_minmax(0,max-content)_auto]" : "max-w-full truncate"} ${lookup.dim ? "border-gh-line text-gh-gray opacity-60" : lookup.chosen ? "border-accel-base bg-accel-lightbase text-gh-black" : "border-gh-line text-gh-gray hover:bg-gh-base"}`}
        >
          {at >= 0 ? (
            <>
              <span className="whitespace-pre">{lookup.text.slice(0, at)}</span>
              <span data-typed="" className="truncate">{lookup.typed}</span>
              <span className="whitespace-pre">{lookup.text.slice(at + lookup.typed!.length)}</span>
            </>
          ) : lookup.since !== undefined ? (
            // (being looked up: moving at once, and how long, where the service takes its time)
            <span className="flex items-center gap-1.5">
              <ArrowPathIcon className="h-3 w-3 shrink-0 animate-spin motion-reduce:animate-none [animation-duration:2s]" aria-hidden />
              <span className="truncate">{lookup.text}</span>
              <Elapsed since={lookup.since} />
            </span>
          ) : (
            lookup.text
          )}
        </button>
      )}
      {lookup?.since !== undefined && lookup.onStop && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={lookup.onStop}
          // (come after a moment, so that a quick answer shows none)
          className="meno-in-a-moment h-6 shrink-0 rounded-full px-2 text-[11px] leading-6 text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base"
        >
          Stop
        </button>
      )}
    </div>
  );
}

/**
 * The compounds a name typed is the name of (./useNameRead), a row each over the field's width: its drawing, the name Meno writes for it -
 * whole, in lines where it is long, as it is what tells two apart -, and its formula; how many more there are, which more of the name typed
 * brings down. `held`: the rows of the text before, while the one typed now is read.
 */
export function NameRows({ rows, more, chosen, held, onChoose, pictured }: { rows: readonly NameReading[]; more: number; chosen: FieldReading | undefined; held?: boolean; onChoose: (r: NameReading) => void; pictured?: Pictured }) {
  return (
    <div className="pt-1" inert={held}>
      <div role="radiogroup" aria-label="Draw as" className="flex flex-col gap-0.5">
        {rows.map((r) => (
          <button
            key={r.smiles}
            type="button"
            role="radio"
            aria-checked={r === chosen}
            aria-label={readingSaid(r)}
            title={r.smiles}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onChoose(r)}
            className={`flex w-full items-center gap-2 rounded-md border px-2 py-0.5 text-left text-[11px] leading-snug transition-colors duration-150 ease-meno ${r === chosen ? "border-accel-base bg-accel-lightbase text-gh-black" : "border-gh-line text-gh-gray hover:bg-gh-base"}`}
          >
            {pictured && <NamePicture smiles={r.smiles} pictured={pictured} />}
            <span className="min-w-0 break-words">
              <ReadingShown r={r} />
            </span>
          </button>
        ))}
      </div>
      {more > 0 && <div className="px-0.5 pt-1 text-[11px] text-gh-gray">and {more} more</div>}
    </div>
  );
}

/**
 * A group typed that cannot go where Quick Add's field is aimed, in a chip under the field where its reading would be: what it is
 * and why not, in Meno's words (./quickAddSmiles `fieldReadings`) - not a choice: quieter than one, and nothing to press.
 */
function RefusedChip({ refused }: { refused: Refused }) {
  const circled = useChargesCircled();
  return (
    <div className="flex pt-1">
      <span role="status" title={`${refused.head} \u00b7 ${refused.why}`} className="h-6 max-w-full truncate rounded-full border border-dashed border-gh-line px-2 text-[11px] leading-6 text-gh-gray">
        {refused.headIsFormula ? <FormulaText text={refused.head} circled={circled} /> : refused.head}
        {" \u00b7 "}
        {refused.why}
      </span>
    </div>
  );
}

/** A reading's words as `readingParts` has them, a formula's counts set below the line, a label's charge of one as the page will draw it. */
function ReadingShown({ r }: { r: FieldReading }) {
  const { head, headIsFormula, formula } = readingParts(r);
  const circled = useChargesCircled();
  return (
    <>
      {headIsFormula ? <FormulaText text={head} circled={circled} /> : head}
      {formula && (
        <>
          {" \u00b7 "}
          <FormulaText text={formula} counts />
        </>
      )}
    </>
  );
}

/**
 * A line under the SMILES field: coming and going eased, as the card's own
 * panels open and shut (its rows from nothing to their height, faded in), so
 * that the card grows and shrinks down from the field and never jumps.
 * Going, it keeps what it last showed - out of the keys' reach and unread -
 * until it has shut, and lets it go then. Where the system asks for less
 * motion it comes and goes at once.
 */
export function Under({ shown, children }: { shown: boolean; children: ReactNode }) {
  // (what it last showed: kept while it shuts, so that it shuts from its height rather than from nothing)
  const kept = useRef<ReactNode>(null);
  const [, wake] = useState(0);
  if (shown) kept.current = children;
  return (
    <div
      className="grid transition-[grid-template-rows,opacity] duration-200 ease-meno motion-reduce:transition-none"
      style={{ gridTemplateRows: shown ? "1fr" : "0fr", opacity: shown ? 1 : 0 }}
      onTransitionEnd={(e) => {
        if (shown || e.target !== e.currentTarget || kept.current == null) return;
        kept.current = null;
        wake((n) => n + 1);
      }}
    >
      <div className="min-h-0 overflow-hidden" inert={!shown} aria-hidden={!shown || undefined}>
        {kept.current}
      </div>
    </div>
  );
}

/**
 * The room under Quick Add's row that a group of it opens in - the SMILES field, the scheme's icons, a workflow's steps - as high as
 * what it holds, or none: come and gone as a menu is (`DURATION.base`), evenly both ways, so that of two that change places the one
 * gives what the other takes and Quick Add stays as high as it is (theme/opening `curveOf`).
 */
function Room({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className="grid transition-[grid-template-rows,opacity] duration-160 ease-meno-leave" style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }}>
      {children}
    </div>
  );
}

/** An icon of a row Quick Add opens below its own: as the row's icons are, named as the pointer rests on it. */
function RowIcon({
  name,
  tip,
  icon,
  shown,
  onClick,
  onPointerDown,
  onPointerEnter,
}: {
  name: string;
  tip?: string;
  icon: ReactNode;
  /** It opens a row of its own under this one, and whether that shows. */
  shown?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  onPointerEnter?: () => void;
}) {
  return (
    <button
      aria-label={name}
      data-tip={tip ?? name}
      onPointerEnter={onPointerEnter}
      aria-expanded={shown}
      onClick={onClick}
      onPointerDown={onPointerDown}
      className={`meno-press relative rounded-md flex items-center justify-center text-gh-black transition-colors duration-150 ease-meno ${shown ? "bg-gh-base" : "hover:bg-gh-base"}`}
      style={{ width: SIZE, height: SIZE }}
    >
      <svg viewBox="0 0 20 20" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {icon}
      </svg>
      {shown != null && <OpensRow />}
    </button>
  );
}

/** A group's corner mark: it opens a row of its own. */
function OpensRow() {
  return (
    <svg viewBox="0 0 6 4" width={6} height={4} aria-hidden className="absolute right-1 bottom-1 text-gh-gray">
      <path d="M0 0 H6 L3 4 Z" fill="currentColor" />
    </svg>
  );
}
