import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import type { WorkspaceDocument } from "../document";
import { selectionMoves } from "../store/slices/selectionSlice";
import { isTextTarget } from "../../../../lib/doc/shortcuts";
import { setMovedByKeys } from "../components/buttonHeld";
import { selectionMover } from "./dragSelection";

type Pt = { x: number; y: number };

/**
 * How far an arrow key moves what is selected, in pixels of the screen - the
 * same on the screen at any zoom: alone, and with Shift (docs/EDITOR-2D.md,
 * *Moving by the arrow keys*).
 */
export const ARROW_STEP_PX = { alone: 1, shift: 10 } as const;

/** Each arrow key's way on the screen, y down. */
const WAYS = new Map<string, Pt>([
  ["ArrowUp", { x: 0, y: -1 }],
  ["ArrowDown", { x: 0, y: 1 }],
  ["ArrowLeft", { x: -1, y: 0 }],
  ["ArrowRight", { x: 1, y: 0 }],
]);

/** Whether `key` is one of the four arrow keys. */
export const isArrowKey = (key: string): boolean => WAYS.has(key);

/** What else on the page may have the arrow keys now, as the workspace knows it. */
export type ArrowOwners = {
  /** Anything on the page selected (store/slices/selectionSlice `selectedOf`). */
  selected: boolean;
  /** A label being written, an atom dragged, a stroke drawn, or a pointer button held: a gesture under way. */
  busy: boolean;
  /** A menu open on the page, or anywhere in the window. */
  menuOpen: boolean;
  /** A talk being given from the slides, whose pages the arrows turn. */
  presenting: boolean;
  /** A PDF under the pointer, whose pages Left and Right turn (docs/PDF.md). */
  pdfUnderPointer: boolean;
  /** That PDF selected: the arrows move it, Left and Right too, as they move anything selected. */
  pdfSelected: boolean;
};

/**
 * Whether anything is selected for the arrows to move: anything on the page
 * with a place of its own (`selectionMoves`: not the arrows on the atoms nor
 * the wires, which follow what they join - selected alone, the arrow keys do
 * what they do with nothing selected), or atoms chosen inside a 3D view -
 * which move that view whole on the page, as if it were selected, its 3D
 * coordinates never changed.
 */
export const arrowsSelected = (st: EditorState): boolean => selectionMoves(st) || st.chosen3d != null;

type KeyLike = {
  key: string;
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  target?: unknown;
};

/** The roles whose own keys the arrows are: a list, a menu, a set of choices, tabs, a grid, a slider - where one has the keys. */
const LISTS = '[role="menu"], [role="menubar"], [role="listbox"], [role="radiogroup"], [role="tablist"], [role="grid"], [role="tree"], [role="slider"], [role="spinbutton"], select';

/** Whether the keys are in a list, a menu or the like (`LISTS`), whose own the arrows are. */
function inList(target: unknown): boolean {
  const el = target as { closest?: (s: string) => unknown } | null;
  return typeof el?.closest === "function" && el.closest(LISTS) != null;
}

/**
 * The way an arrow key moves the selection, in pixels of the screen (y down) -
 * one pixel, ten with Shift - or none: not an arrow key; Alt, Ctrl or Cmd held
 * (a conversation's card scrolls by Alt and the arrows, Alt and Left is Back);
 * or the keys another's - a field typed in, a list or a menu, a gesture under
 * way, a talk, a PDF under the pointer and not selected for Left and Right,
 * which turn its pages - or nothing selected, the key then doing what it did.
 */
export function arrowMoveOf(e: KeyLike, owners: ArrowOwners): Pt | null {
  const way = WAYS.get(e.key);
  if (!way || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented) return null;
  if (isTextTarget(e.target) || inList(e.target)) return null;
  if (!owners.selected || owners.busy || owners.menuOpen || owners.presenting) return null;
  if (owners.pdfUnderPointer && !owners.pdfSelected && way.y === 0) return null;
  const px = e.shiftKey ? ARROW_STEP_PX.shift : ARROW_STEP_PX.alone;
  return { x: way.x * px, y: way.y * px };
}

/** The keys that change no move by the arrows: Shift makes the next step ten pixels; the rest end it. */
const KEPT_BY = new Set(["Shift"]);

/**
 * The selection moved by the arrow keys, as a drag moves it - one code with
 * it (./dragSelection `selectionMover`): each press, and each the key gives
 * again as it is held, puts it a step further at once; a press, or arrows held
 * until the last of them comes up, is one undo step. `toWorld` takes a point
 * of the screen to the page, so a step is as many pixels of the screen at any
 * zoom. A drag's guides line nothing up here, nor does a structure let go near
 * a catalytic cycle's line go onto it: either would take a pixel's step back to
 * where it was, and the key would do nothing.
 *
 * Atoms chosen inside a 3D view move that view whole (`arrowsSelected`).
 *
 * The move ended, the frames are settled as a drag's are on its release
 * (store `settleFrames`, from the page as the move began), whatever was
 * moved, in the move's one undo step: what was moved onto a set's frame
 * eased out of it, onto a conversation's card eased off it, a set's frame
 * fitted to what it holds, a frame grown over another pushing it clear - and
 * a conversation's card among it moving its frame, what lies inside left where
 * it is, what the card comes to cover eased off it, as after its tab's drag
 * (docs/CONVERSATIONS.md). As after a drag, what the settle moves goes over
 * to its place: it is made once the last step is drawn, as what moves stops
 * following at once - or at once where the move is ended by something else
 * (another key, a press, the window left, a fresh press of an arrow), which
 * acts on the page as settled.
 *
 * `press` moves by a step (`arrowMoveOf`); `up` hears a key come up; `end`
 * ends the move, whatever is held - another key, a press, the window left.
 */
export function arrowMoves(store: EditorStore, toWorld: (cx: number, cy: number) => Pt | null) {
  // (`framed`: the page as the move began - its frames settled from it as it ends)
  let going: { mover: ReturnType<typeof selectionMover>; by: Pt; keys: Set<string>; framed: WorkspaceDocument } | null = null;
  // (the page as a move that has ended began, its frames still to settle - once its last step is drawn, or before anything else acts)
  let unsettled: WorkspaceDocument | null = null;
  const settle = () => {
    const from = unsettled;
    unsettled = null;
    if (from) store.getState().settleFrames(from);
  };
  // (what follows at once goes on doing so for two frames after the last step: the step is drawn first; then the frames are settled, and
  //  what that moves goes over to its place, as after a drag's release)
  let ending = 0;
  const end = (now: boolean) => {
    if (going) {
      const was = going;
      going = null;
      if (was.by.x || was.by.y) {
        was.mover.settle();
        unsettled = was.framed;
      }
      const at = ++ending;
      const later = (f: () => void) => (typeof window !== "undefined" && window.requestAnimationFrame ? window.requestAnimationFrame(f) : f());
      later(() =>
        later(() => {
          if (at !== ending || going) return;
          setMovedByKeys(false);
          settle();
        }),
      );
    }
    if (now) settle();
  };
  const keeps = (key: string) => isArrowKey(key) || KEPT_BY.has(key);
  return {
    press: (key: string, screen: Pt, repeat = false): boolean => {
      const a = toWorld(0, 0);
      const b = toWorld(screen.x, screen.y);
      if (!a || !b) return false;
      // (a key pressed afresh that is held already: its coming up was never heard - Cmd held, the window left - and this is a new press)
      if (going && !repeat && going.keys.has(key)) end(true);
      if (!going) {
        // (a move just ended, its frames not yet settled: settled first, in its own step - this one begins from the page settled)
        settle();
        const { chosen3d: chosen, writing } = store.getState();
        // (`writing`: the document as it is)
        going = { mover: selectionMover(store, `keys-${performance.now()}`, undefined, chosen ? [chosen.id] : []), by: { x: 0, y: 0 }, keys: new Set(), framed: writing() };
        ending += 1;
        setMovedByKeys(true);
      }
      going.keys.add(key);
      going.by = { x: going.by.x + (b.x - a.x), y: going.by.y + (b.y - a.y) };
      going.mover.to(going.by.x, going.by.y);
      return true;
    },
    up: (key: string) => {
      if (!going) return;
      going.keys.delete(key);
      if (!going.keys.size) end(false);
    },
    /** Whether a key pressed while arrows are held leaves their move going: Shift, and the arrows themselves. */
    keeps,
    /**
     * Hears a key go down, before it acts: one that does not keep the move (`keeps`) ends it, its frames settled - a move let go a
     * moment ago too, its settle still waiting for its last step to be drawn.
     */
    keyDown: (key: string) => {
      if (!keeps(key)) end(true);
    },
    /** Ends the move, its frames settled now: something else is about to act on the page. */
    end: () => end(true),
    moving: () => going != null,
  };
}
