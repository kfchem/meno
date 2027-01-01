import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { carrying } from "../store/gesture";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { GUIDE_HOLD_PX, GUIDE_PX, guided, nearOf, sidesLike, sizedLike, widthLike, type Box, type GuideMarks } from "../presenting/guides";
import { arrowBoxOf, besidesBoxes, selectedBox } from "./extent";
import { frameAlone, framesBesides, framesSelected, type FrameAlone } from "./frameAlone";
import { wholesSelected } from "./superposition3d";
import { hostOf } from "../../../../lib/page/host";

type Pt = { x: number; y: number };
/** The keys held at a step of a move: Alt (⌘ on a Mac) holds the guides off; Shift keeps the move across or up and down. */
export type Held = { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean };

/** How many boxes' sides round what moves the guides look as far as, and a little more, in pixels. */
const NEAR_SIDES = 3;
const NEAR_PX = 200;

const NONE = new Set<number>();

/**
 * The page `st` as if nothing on it were selected: what an arrow moved by itself lines up with. It moves alone - the selection stays
 * where it is - so all else on the page is there to line up with, selected or not: the structures, the other arrows, the "+" signs,
 * the words (its own too: an arrow and its words are two things), the molecules in 3D, the pictures and the rest.
 */
export function noneSelected(st: EditorState): EditorState {
  return { ...st, sel: { atoms: NONE, bonds: NONE }, sel3d: NONE, selCaptions: NONE, selArrows: NONE, selPluses: NONE, selPictures: NONE, selPdfs: NONE, selPdfPage: null, selTexts: NONE, selSlides: NONE, selShapes: NONE, selInks: NONE, selCycles: NONE, selConversations: NONE, selPushes: NONE };
}

/** One thing moved by itself (`guideMove`): an arrow, a "+", a PDF or an orbital free on the page; or a step, a set or a conversation (./frameAlone); or what is not on the page yet, coming along from Quick Add: its box as it began (`box`). */
export type Alone = { box: Box } | { arrow: number } | { plus: number } | { pdf: number } | { orbital: number } | FrameAlone;

/**
 * A step, a set or a conversation moved by itself (./frameAlone): its own
 * box, and all else on the page to line up with - what is selected too, as
 * the selection stays where it is - but what moves with it: the other
 * steps, sets and conversations, and the rest of the page as `besidesBoxes`
 * has it. None where it has no box.
 */
function framedMove(st: EditorState, style: DrawingStyle, alone: FrameAlone): { moving: Box; besides: Box[] } | null {
  const f = frameAlone(st, alone);
  if (!f) return null;
  const page = { ...noneSelected(st), sel: { atoms: f.carried.atoms, bonds: NONE }, sel3d: f.carried.molecules, selPictures: f.carried.pictures };
  return { moving: f.box, besides: [...besidesBoxes(page, style), ...f.frames] };
}

/** The box round all of `boxes`, or null where there are none. */
export function around(boxes: readonly Box[]): Box | null {
  if (!boxes.length) return null;
  return { x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) };
}

/** The box of what is selected as the guides line it up: as it is drawn, with each step, set and conversation selected as it is moved by itself (./frameAlone `framesSelected`). */
export function movedBox(st: EditorState, style: DrawingStyle, zoom = 1): Box | null {
  const drawn = selectedBox(st, style, zoom, undefined, true);
  const { boxes } = framesSelected(st);
  return around(drawn ? [drawn, ...boxes] : boxes);
}

/**
 * The selection moved (utils/dragSelection `selectionMover`): its box - what
 * is selected as it is drawn, with each step, set and conversation selected
 * as it is moved by itself (./frameAlone `framesSelected`): a mixed selection
 * lines up as a whole - and all else on the page to line up with: what the
 * sets selected hold, moving with them, left out; and the steps, sets and
 * conversations that do not move, a frame round it left out.
 */
function selectionMove(seen: EditorState, style: DrawingStyle, px: number): { moving: Box | null; besides: Box[] } {
  const st = wholesSelected(seen);
  const { moving: m } = framesSelected(st);
  const moving = movedBox(st, style, 1 / px);
  const c = m.carried;
  const page = c.atoms.size || c.molecules.size || c.pictures.size ? { ...st, sel: { atoms: new Set([...st.sel.atoms, ...c.atoms]), bonds: st.sel.bonds }, sel3d: new Set([...st.sel3d, ...c.molecules]), selPictures: new Set([...st.selPictures, ...c.pictures]) } : st;
  return { moving, besides: [...besidesBoxes(page, style), ...framesBesides(st, moving, m)] };
}

/** The page `st` as if only this "+", PDF or orbital were selected. */
function onlySelected(st: EditorState, alone: { plus: number } | { pdf: number } | { orbital: number }): EditorState {
  const none = noneSelected(st);
  if ("orbital" in alone) return { ...none, selPushes: new Set([alone.orbital]) };
  return "plus" in alone ? { ...none, selPluses: new Set([alone.plus]) } : { ...none, selPdfs: new Set([alone.pdf]) };
}

/**
 * What a move lines up, and with what: the selection's box and all else on
 * the page (`selectionMove`); or, of one thing moved by itself, its own box
 * and all else - an arrow's with its words; a "+" or a PDF as the selection
 * would be with it alone selected; a step, a set or a conversation with what
 * moves with it left out (`framedMove`). All else is the steps', sets' and
 * conversations' boxes too (./frameAlone `framesBesides`). Nothing moves,
 * lined up, where there is no box.
 */
function movedAndBesides(st: EditorState, style: DrawingStyle, px: number, alone?: Alone): { moving: Box | null; besides: Box[] } {
  if (!alone) return selectionMove(st, style, px);
  if ("box" in alone) return { moving: alone.box, besides: [...besidesBoxes(noneSelected(st), style), ...framesBesides(st, alone.box)] };
  if ("arrow" in alone) {
    const moving = arrowBoxOf(st, alone.arrow);
    return { moving, besides: [...besidesBoxes(noneSelected(st), style, undefined, alone), ...framesBesides(st, moving)] };
  }
  // (a "+", a PDF or an orbital alone: the page as if it alone were selected - its box as the selection's, all else to line up with)
  if ("plus" in alone || "pdf" in alone || "orbital" in alone) {
    const only = onlySelected(st, alone);
    const moving = selectedBox(only, style, 1 / px, undefined, true);
    return { moving, besides: [...besidesBoxes(only, style), ...framesBesides(st, moving)] };
  }
  return framedMove(st, style, alone) ?? { moving: null, besides: [] };
}

/** The style the canvas is drawn in: the document's own, or the app's. */
function styleNow(store: EditorStore): DrawingStyle {
  return styleOf(store.getState().docStyle);
}

/** How long a pixel of the screen is on the page, about `at`. */
function pixelOn(toWorld: (cx: number, cy: number) => Pt, at: Pt): number {
  const a = toWorld(at.x, at.y);
  const b = toWorld(at.x + 1, at.y);
  return Math.hypot(b.x - a.x, b.y - a.y) || 1;
}

/**
 * Whether the keys held keep the guides off: Alt, or ⌘ on a Mac. (Ctrl
 * elsewhere, as Option on a Mac, makes a drag a copy's: `copiesOnDrag`.)
 */
export function holdsGuidesOff(k: Held, mac = IS_MAC): boolean {
  return mac ? k.metaKey : k.altKey;
}
const off = (k: Held) => holdsGuidesOff(k);

/** The guides shown, or none: none again is no change (the move's steps come at every frame). */
function showGuides(store: EditorStore, guides: GuideMarks | null): void {
  if (guides || store.getState().guides) store.getState().setGuides(guides);
}

/**
 * The guides of one drag, and the one rule of when they go: as the button comes up, the press is lost or Escape is pressed, whatever then
 * takes what was dragged - an arrow, a frame, a set, a slide, a table, or nothing - and by the drag's own `end`. None is shown after: a
 * frame of the drag still under way (an arrow making room for what is over it) shows no more of them. `button` false: what comes along
 * under the pointer with no button held goes by its `end` alone.
 */
function guidesOfDrag(store: EditorStore, button = true): { show: (guides: GuideMarks | null) => void; end: () => void } {
  const host = hostOf(store);
  let over = false;
  const listens = button && typeof window !== "undefined";
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") end();
  };
  const end = () => {
    if (over) return;
    over = true;
    if (listens) {
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
      host.removeEventListener("keydown", onKey, true);
    }
    showGuides(store, null);
  };
  if (listens) {
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
    host.addEventListener("keydown", onKey, true);
  }
  return { show: (guides) => void (over || showGuides(store, guides)), end };
}

/**
 * A move of what is selected, guided by what is near (presenting/guides,
 * docs/PRESENTING.md, *Guides*): begun as the move begins - `from`, the
 * press, on the screen - it says, at each step, how far it goes for a move
 * of (`dx`, `dy`), and shows what lines up; `end` takes the guides away.
 * Shift keeps the move to the way it goes most; Alt (⌘) holds them off.
 * `alone` names one thing moved by itself, selected or not: its own box is
 * what moves, and it is no other's to line up with - all else on the page
 * is, what is selected too, as the selection does not move with it. An
 * arrow; or a "+" or a PDF, lined up as the selection would be with it
 * alone selected; or a step, a set or a conversation, with what moves with
 * it (./frameAlone) - and the other steps, sets and conversations besides.
 */
export function guideMove(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, from: Pt, alone?: Alone): { step: (dx: number, dy: number, keys: Held) => Pt; end: () => void } {
  const st = store.getState();
  const style = styleNow(store);
  const px = pixelOn(toWorld, from);
  const { moving, besides } = movedAndBesides(st, style, px, alone);
  const near = (m: Box) => nearOf(m, besides, NEAR_SIDES * Math.max(m.x1 - m.x0, m.y1 - m.y0) + NEAR_PX * px);
  // (what comes along from Quick Add goes anywhere on the page: what is near it is looked for where it is)
  const comes = !!alone && "box" in alone;
  const shown = guidesOfDrag(store, !comes);
  let others = moving ? near(moving) : [];
  // (an axis it is snapped on is held to a longer distance than takes it: no flicker as it passes the edge)
  let heldX = false;
  let heldY = false;
  // (carried from its first move till it is let go: a paste laid out meanwhile waits for it - store/gesture `onceFree`. An arrow, a "+" or a
  //  PDF moved by itself holds the view, which it waits for already)
  const holdsNoView = !alone || "set" in alone || "step" in alone || "conversation" in alone;
  let letGo: (() => void) | null = null;
  let ended = false;
  const step = (dx: number, dy: number, keys: Held): Pt => {
    if (holdsNoView && !ended) letGo ??= carrying();
    // (Shift: across, or up and down, the way it has gone most)
    const axis = keys.shiftKey ? (Math.abs(dx) >= Math.abs(dy) ? "x" : "y") : undefined;
    const kx = axis === "y" ? 0 : dx;
    const ky = axis === "x" ? 0 : dy;
    if (comes && moving) others = near({ x0: moving.x0 + kx, y0: moving.y0 + ky, x1: moving.x1 + kx, y1: moving.y1 + ky });
    if (!moving || !others.length || off(keys)) {
      heldX = heldY = false;
      shown.show(null);
      return { x: kx, y: ky };
    }
    const hold = GUIDE_HOLD_PX * px;
    const g = guided(moving, kx, ky, others, GUIDE_PX * px, axis, { ...(heldX ? { x: hold } : {}), ...(heldY ? { y: hold } : {}) });
    heldX = g.dx !== kx;
    heldY = g.dy !== ky;
    shown.show(g.lines.length || g.marks.length ? { lines: g.lines, marks: g.marks } : null);
    return { x: g.dx, y: g.dy };
  };
  const end = () => {
    ended = true;
    shown.end();
    letGo?.();
  };
  return { step, end };
}

/** How near two places it is put at must be to be the same, in the page's units: where they differ only as sums of the same numbers taken in another order do. */
const SAME_PLACE = 1e-9;

/**
 * One thing dragged by itself by a way of its own - a step by its card, a
 * Repeat, a set or a conversation by its tab - lined up with what is near as
 * it goes (`guideMove`'s `alone`; docs/PRESENTING.md, *Guides*), from the
 * press at `from` on the screen. `move` at each move of the pointer that
 * moves it - past a click's wobble; `put` is told how far it goes from where
 * it was at the press (`by`), and how far it had gone (`was`) - only where
 * that changes: a move held on a guide puts nothing. Shift and the key that
 * holds the guides off count from the moment they are pressed or let go, the
 * pointer still or not, as for the selection (utils/dragSelection). `end` as
 * the button comes up, or the press is lost: the guides gone.
 */
export function guidedAlone(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, from: Pt, alone: Alone, put: (by: Pt, was: Pt) => void): { move: (ev: PointerEvent) => void; end: () => void } {
  const host = hostOf(store);
  const p0 = toWorld(from.x, from.y);
  // (begun as it first moves: a click lines nothing up)
  let guide: ReturnType<typeof guideMove> | null = null;
  let last: { clientX: number; clientY: number } | null = null;
  let at: Pt = { x: 0, y: 0 };
  let ended = false;
  const go = (p: { clientX: number; clientY: number }, keys: Held) => {
    if (ended) return;
    if (!guide) {
      guide = guideMove(store, toWorld, from, alone);
      host.addEventListener("keydown", onKey, true);
      host.addEventListener("keyup", onKey, true);
    }
    const q = toWorld(p.clientX, p.clientY);
    const by = guide.step(q.x - p0.x, q.y - p0.y, keys);
    if (Math.abs(by.x - at.x) < SAME_PLACE && Math.abs(by.y - at.y) < SAME_PLACE) return;
    const was = at;
    at = by;
    put(by, was);
  };
  // (Shift and the guides held off from the moment they are pressed or let go, the pointer still or not)
  const onKey = (k: KeyboardEvent) => {
    if (last) go(last, k);
  };
  return {
    move: (ev: PointerEvent) => {
      last = { clientX: ev.clientX, clientY: ev.clientY };
      go(last, ev);
    },
    end: () => {
      ended = true;
      host.removeEventListener("keydown", onKey, true);
      host.removeEventListener("keyup", onKey, true);
      guide?.end();
    },
  };
}

/**
 * A box made larger or smaller, its proportions kept, guided by what is
 * near: at each step, the share of its size it was (`f`) - that of a
 * width or a height near it, where one is - and what shows it. `keep`
 * says where the box is at a share.
 */
export function guideScale(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, at: Pt, was: Box): { step: (f: number, keys: Held, keep: (f: number) => Box) => number; end: () => void } {
  const style = styleNow(store);
  const px = pixelOn(toWorld, at);
  const shown = guidesOfDrag(store);
  const others = besidesBoxes(store.getState(), style);
  // (taken at one distance, held to a longer: no flicker as it passes the edge)
  let held = false;
  const step = (f: number, keys: Held, keep: (f: number) => Box): number => {
    if (off(keys)) {
      held = false;
      shown.show(null);
      return f;
    }
    const s = sizedLike(was, f, nearOf(keep(f), others, NEAR_SIDES * Math.max(was.x1 - was.x0, was.y1 - was.y0) * f + NEAR_PX * px), (held ? GUIDE_HOLD_PX : GUIDE_PX) * px, keep);
    held = s.marks.length > 0;
    shown.show(s.marks.length ? { lines: s.lines, marks: s.marks } : null);
    return s.f;
  };
  return { step, end: shown.end };
}

/** Words (`caption`) made wider or narrower - or a column of theirs, its table's other columns being `beside` it, as it is then -, guided by what is near: at each step, the width they come to - another's, near it, of those no narrower than `least` - and what shows it. */
export function guideWidth(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, at: Pt, caption: number, beside: (now: Box) => readonly Box[] = () => [], least = 0): { step: (now: Box, keys: Held) => number | null; end: () => void } {
  const style = styleNow(store);
  const px = pixelOn(toWorld, at);
  const shown = guidesOfDrag(store);
  const others = besidesBoxes(store.getState(), style, undefined, { caption });
  let held = false;
  const step = (now: Box, keys: Held): number | null => {
    if (off(keys)) {
      held = false;
      shown.show(null);
      return null;
    }
    const near = nearOf(now, others, NEAR_SIDES * (now.x1 - now.x0) + NEAR_PX * px);
    const like = (to: Box) => widthLike(to, [...beside(to), ...near].filter((b) => b.x1 - b.x0 >= least), (held ? GUIDE_HOLD_PX : GUIDE_PX) * px);
    let w = like(now);
    // (what shows it, where that column is once this one has come to its width)
    if (w.size != null) w = like({ ...now, x1: now.x0 + w.size });
    held = w.size != null;
    shown.show(w.marks.length ? { lines: [], marks: w.marks } : null);
    return w.size;
  };
  return { step, end: shown.end };
}

/**
 * A box made larger or smaller by a side or a corner, its proportions free
 * - a shape's - guided by what is near: at each step, where it comes to as
 * each side moved takes the width or height of something near it, and
 * what shows it.
 */
export function guideSides(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, at: Pt): { step: (now: Box, moving: { x?: "x0" | "x1"; y?: "y0" | "y1" }, keys: Held) => Box; end: () => void } {
  const style = styleNow(store);
  const px = pixelOn(toWorld, at);
  const shown = guidesOfDrag(store);
  const others = besidesBoxes(store.getState(), style);
  let held = false;
  const step = (now: Box, moving: { x?: "x0" | "x1"; y?: "y0" | "y1" }, keys: Held): Box => {
    if (off(keys)) {
      held = false;
      shown.show(null);
      return now;
    }
    const s = sidesLike(now, moving, nearOf(now, others, NEAR_SIDES * Math.max(now.x1 - now.x0, now.y1 - now.y0) + NEAR_PX * px), (held ? GUIDE_HOLD_PX : GUIDE_PX) * px);
    held = s.marks.length > 0;
    shown.show(s.marks.length ? { lines: [], marks: s.marks } : null);
    return s.box;
  };
  return { step, end: shown.end };
}
