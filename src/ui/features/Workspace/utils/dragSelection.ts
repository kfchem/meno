import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { setMembers } from "../workflow/entries";
import { arrowsAlone, selectionScheme, wordsLeft } from "./selectionScheme";
import { guideMove, type Held } from "./guiding";
import { shapePlace, type MarkPlaces } from "../document";
import { arrowDrop } from "./arrowDrop";
import { spreadSheets } from "../../../../lib/pdf/layout";
import { strokeMoved } from "../../../../lib/chem/ink";
import { styleOf } from "../../../../lib/chem/style";
import { carriedByCycle, cycleThings, snapToCycles } from "./cycles";
import { atomsTaken } from "./selection";
import { dragSelectedGroup } from "./dragAtom";
import { newmanTurnable } from "./newmanTurn";
import { carriedWith, wholeGroup } from "../projections/extend";
import { selectedOf } from "../store/slices/selectionSlice";
import { withDoubleHydrogens } from "../configuration/doubleHydrogens";
import { partTaken } from "./partTaken";
import { freeSelected } from "./orbitals";
import { MOV_PX } from "../constants";
import { marksMoved, marksShown } from "./markPlaces";
import { wholesOf } from "./superposition3d";
import { copiesOnDrag, IS_MAC } from "../../../../lib/doc/shortcuts";
import { DURATION, easeOut } from "../../../theme/motion";
import { hostOf } from "../../../../lib/page/host";

type Pt = { x: number; y: number };

/**
 * Whether the selection is being moved by hand now - dragged, or turned by
 * its handle: what moves with it follows the pointer, gliding nowhere (a
 * PDF moved by an undo glides; one dragged does not). `apart`: a copy is
 * being dragged while what it is of goes back where it began, or comes on
 * under the pointer (`dragSelection`, below) - the two moving apart, each
 * drawn where it is at once: the going back is itself eased, a frame at a time.
 */
export const selectionMoving = { active: false, apart: false };

/** What is selected, every kind of it: to be put back as it was, should a copy dragged be let go of. */
const SELECTION = ["sel", "selAnchor", "sel3d", "chosen3d", "selFlow", "pdfSel", "pdfBox", "selPictures", "selTexts", "selCaptions", "selPdfs", "selPdfPage", "selSlides", "selShapes", "selArrows", "selPluses", "selInks", "selCycles", "selConversations", "selPushes", "selMarks"] as const;
export type Selection = Pick<EditorState, (typeof SELECTION)[number]>;
export const selectionOf = (st: EditorState): Selection => Object.fromEntries(SELECTION.map((k) => [k, st[k]])) as Selection;

/** How long what goes back where it began, or comes on under the pointer, takes, in ms: as long as the drawing takes to go anywhere (components/DrawnLayout `GLIDE_MS`). */
export const PUT_BACK_MS = DURATION.move * 1000;

/** The first atom of the group of a chair, a Haworth ring or a Newman pair that is all there is selected, and can go to a place of its own there; else none. */
function groupHeld(st: EditorState): number | null {
  if (selectedOf({ ...st, sel: { atoms: new Set(), bonds: new Set() } }).any) return null;
  const first = wholeGroup(st.model, atomsTaken(st.model, st.sel));
  return first != null && (carriedWith(st.model, first) || newmanTurnable(st.model, first)) ? first : null;
}

/**
 * The selection dragged, from the press at `from` (on the screen): moved by
 * as much as the pointer goes, off the grid, with the arrows, "+" signs and
 * words among it, the molecules in 3D, pictures, texts' sheets, PDFs, slides and shapes selected with it, and a
 * workflow's sets - with what they hold - catalytic cycles with what lies on them, and steps selected, as one undo step - one
 * move a frame, as every move lays the drawing out again. Escape lets it go:
 * all of it back where it was, as if it had not been dragged (the
 * maintainer, 2026-10-12). `toWorld` takes a point of the screen to the
 * page; `done` is told when the button comes up, and whether it moved (one
 * let go of by Escape did: it was no click). Nothing moves until the pointer
 * has gone a click's wobble (`MOV_PX`) from the press: a hand that shook as
 * it held still, or clicked, leaves all of it where it was, and no undo step.
 *
 * The keys count all the while (docs/EDITOR-2D.md, *Selecting*). The copy
 * key - Option, Ctrl elsewhere - pressed once the pointer has gone a click's
 * wobble (`MOV_PX`) turns the move into a copy dragged: a copy of what Copy
 * takes of the selection (utils/partTaken) is put down, selected, under the
 * pointer, as one dragged from the press would be, and what it is of glides
 * back where it began; let go, the copy's original glides on from where it
 * has come to until it is under the pointer, and the copy, which it then
 * covers, is gone - a move again. A glide is taken up from where it is, the
 * key pressed again; what follows the pointer follows it at once. Each turn
 * lets go of what went before (`dropMoveAtoms`), so the drag's end leaves one
 * undo step - the copy put down, or the move - and Escape none, the
 * selection as the drag began. Shift, and the key that holds the guides off,
 * count from the moment they are pressed or let go, the pointer moving or not.
 *
 * `step`: the step the first move is made in (`gesture`); what is told of
 * an Escape (`letGo`); a copy from the press (`copy`: utils/dragCopy), with
 * the selection to put back should it be let go of; and the move that began
 * it (`first`), gone with at once. A drag of a thing by a way of its own
 * taken over by the copy key (utils/dragCopy `copyTakesOver`): how far it had
 * gone (`at`), from where this drag goes on, and the selection before it
 * (`was`), put back should it be let go of.
 *
 * A group of a projection selected whole, and nothing else - an ethyl on a
 * chair - is dragged as by its first atom, from place to place of its ring
 * atom (`groupHeld`; ./dragAtom), whichever of it is pressed.
 */
export function dragSelection(
  store: EditorStore,
  toWorld: (cx: number, cy: number) => Pt,
  from: Pt,
  done: (ev: PointerEvent, moved: boolean) => void,
  step?: { gesture?: string; letGo?: () => void; copy?: Selection; first?: PointerEvent; at?: Pt; was?: Selection },
  mac = IS_MAC,
) {
  const host = hostOf(store);
  const group = step?.first && !step.copy && !step.at ? groupHeld(store.getState()) : null;
  if (group != null)
    return dragSelectedGroup(store, toWorld, group, from, step!.first!, (ev) => done(ev, true), (now) => dragSelection(store, toWorld, from, done, { ...step, first: now as PointerEvent, at: { x: 0, y: 0 } }, mac), mac);
  // (the selection as the drag began: what a move moves and a copy is of; and what is put back, a copy let go of)
  const own = selectionOf(store.getState());
  const was = step?.copy ?? step?.was ?? own;
  const p0 = toWorld(from.x, from.y);
  // (lined up with what is near as it goes: docs/PRESENTING.md, *Guides*)
  const guide = guideMove(store, toWorld, from);
  // (a structure carried over a reaction arrow: a step put in there - ./arrowDrop)
  const onArrow = arrowDrop(store);
  let keys: Held = { shiftKey: false, metaKey: false, ctrlKey: false, altKey: false };
  selectionMoving.active = true;
  let frame: number | null = null;
  let last = p0;
  // (a press already known to be a drag - a copy from it, or one past a click's wobble - is turned by the keys at once; else once it is)
  const past = (ev: { clientX: number; clientY: number }) => Math.hypot(ev.clientX - from.x, ev.clientY - from.y) >= MOV_PX;
  let wobbled = !!step?.copy || !!step?.at || (!!step?.first && past(step.first));
  // (nothing to copy - a step alone, say: a move it stays)
  let copies = true;
  let ended = false;
  /**
   * What is under way, in the one step `gesture` names: the selection moved
   * by `mover`; or a copy of it, moved by `mover`, while what it is of
   * (`home`) glides from where it was (`at`, since `since`) back where it
   * began - or, the copy key let go, on to under the pointer (`on`) - `now`
   * where it has come to.
   */
  type Going = { gesture: string; mover: Mover; copy?: { home: Mover; at: Pt; now: Pt; since: number; on: boolean } };
  let going: Going;
  // (the shift last put: a frame that would put the same - held on a guide - puts nothing, the drawing as it is)
  let put = step?.at ?? { x: 0, y: 0 };
  const moveOf = (gesture: string, d: Pt): Going => {
    const mover = selectionMover(store, gesture);
    if (d.x || d.y) mover.to(d.x, d.y);
    return { gesture, mover };
  };
  /** A copy of the selection put down where it stands, in a step of its own, what it is of first put `at` (as far as it had gone); none where there is nothing to copy. */
  const copyOf = (at: Pt): Going | null => {
    // (what is selected alone - not a structure the pointer happens to be over besides)
    const taken = partTaken({ ...store.getState(), hovered: { atomId: null, bondId: null } });
    if (!taken) return null;
    const gesture = `copy-${performance.now()}`;
    const home = selectionMover(store, gesture);
    // (what was there before the copy - the first scheme's arrows, "+" signs and words under the copy, and the structures and words
    //  on a cycle copied, lying under the copy's - stays, the copy's own go)
    const st0 = store.getState();
    const leave = { arrows: new Set(st0.arrows.map((a) => a.id)), pluses: new Set(st0.pluses.map((x) => x.id)), captions: new Set(st0.captions.map((c) => c.id)), atoms: new Set(st0.model.atoms.map((a) => a.id)) };
    store.getState().pasteModel(taken.part, undefined, gesture);
    const mover = selectionMover(store, gesture, leave);
    if (at.x || at.y) home.to(at.x, at.y);
    if (put.x || put.y) mover.to(put.x, put.y);
    return { gesture, mover, copy: { home, at, now: at, since: performance.now(), on: false } };
  };
  /** What the copy is of, put as far as its way from `at` to `goal` has come; how far that is, 0 to 1. */
  const glide = (c: NonNullable<Going["copy"]>, goal: Pt) => {
    const e = easeOut(Math.min(1, (performance.now() - c.since) / PUT_BACK_MS));
    const h = { x: c.at.x + (goal.x - c.at.x) * e, y: c.at.y + (goal.y - c.at.y) * e };
    if (h.x !== c.now.x || h.y !== c.now.y) c.home.to(h.x, h.y);
    c.now = h;
    return e;
  };
  const apply = () => {
    frame = null;
    const d = guide.step(last.x - p0.x, last.y - p0.y, keys);
    const c = going.copy;
    if (d.x !== put.x || d.y !== put.y) {
      put = d;
      going.mover.to(d.x, d.y);
    }
    if (onArrow.step(going.gesture, last, going.mover.atoms) && !ended) frame = window.requestAnimationFrame(apply);
    if (!c) return;
    // (what the copy is of, on its way: back where it began, or on to under the pointer)
    const e = glide(c, c.on ? d : { x: 0, y: 0 });
    // (come under the pointer: the copy, which it covers, gone - a move)
    if (e >= 1 && c.on) return intoMove(d);
    if (e < 1 && !ended && frame == null) frame = window.requestAnimationFrame(apply);
  };
  /** The copy let go of, what it is of moved `at` the pointer, in a step of its own: a move. */
  const intoMove = (at: Pt) => {
    store.getState().dropMoveAtoms(going.gesture);
    store.setState(own);
    going = moveOf(`drag-${performance.now()}`, at);
    selectionMoving.apart = false;
  };
  /** The copy key pressed (`copy`) or let go: into a copy dragged, or back into the move - what is under way taken up from where it is. */
  const turn = (copy: boolean) => {
    const c = going.copy;
    if (c) {
      // (already a copy: what it is of turns back, or on, from where it has come to)
      going.copy = { ...c, at: c.now, since: performance.now(), on: !copy };
    } else if (copy) {
      // (a move: let go of, all of it back where it began - a copy put down there instead, what it is of as far as it had gone)
      const at = put;
      store.getState().dropMoveAtoms(going.gesture);
      store.setState(own);
      going = copyOf(at) ?? moveOf(`drag-${performance.now()}`, at);
      copies = !!going.copy;
      selectionMoving.apart = copies;
    }
    if (frame != null) window.cancelAnimationFrame(frame);
    apply();
  };
  const copying = () => !!going.copy && !going.copy.on;
  /** Whether the keys `k` turn it - into a copy, or back into the move. */
  const turns = (k: Held) => copies && copiesOnDrag(k, mac) !== copying();
  const onMove = (ev: PointerEvent) => {
    keys = ev;
    // (a hand held all but still - after a long press, say - drags nothing: no move, and no step, until it goes as far as a drag begins)
    if (!wobbled && !past(ev)) return;
    last = toWorld(ev.clientX, ev.clientY);
    // (the copy key held as the pointer first goes past the wobble: turned there; after, by the key itself)
    if (!wobbled) {
      wobbled = true;
      if (turns(ev)) return turn(!copying());
    }
    if (frame == null) frame = window.requestAnimationFrame(apply);
  };
  let letGo = false;
  const stop = () => {
    window.removeEventListener("pointermove", onMove);
    host.removeEventListener("keydown", onKey, true);
    host.removeEventListener("keyup", onKey, true);
    if (frame != null) window.cancelAnimationFrame(frame);
    frame = null;
    ended = true;
    guide.end();
    selectionMoving.active = false;
    selectionMoving.apart = false;
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") {
      // (the copy key, Shift, the guides held off: from this moment, the pointer still or not)
      keys = ev;
      if (wobbled && turns(ev)) return turn(!copying());
      if (frame != null) window.cancelAnimationFrame(frame);
      return apply();
    }
    if (ev.type !== "keydown") return;
    ev.preventDefault();
    ev.stopPropagation();
    // (back where it was; the button's release still ends the press)
    letGo = true;
    stop();
    onArrow.end();
    store.getState().dropMoveAtoms(going.gesture);
    if (going.copy) store.setState(was);
    step?.letGo?.();
  };
  const onUp = (ev: PointerEvent) => {
    window.removeEventListener("pointerup", onUp, true);
    if (letGo) return done(ev, true);
    const pending = frame != null;
    stop();
    if (pending) {
      last = toWorld(ev.clientX, ev.clientY);
      keys = ev;
      apply();
    }
    // (let go of on its way: what the copy is of goes the rest of its way as it was going, and then it ends)
    const c = going.copy;
    const goal = c?.on ? put : { x: 0, y: 0 };
    if (c && (c.now.x !== goal.x || c.now.y !== goal.y)) {
      selectionMoving.apart = true;
      const rest = () => {
        frame = null;
        if (glide(c, goal) >= 1) return end(ev);
        frame = window.requestAnimationFrame(rest);
      };
      return rest();
    }
    end(ev);
  };
  /** The drag ended: what the copy is of where it began - or, the copy key let go, the move where the pointer is. */
  const end = (ev: PointerEvent) => {
    selectionMoving.apart = false;
    const c = going.copy;
    if (c?.on) intoMove(put);
    else if (c && (c.now.x || c.now.y)) c.home.to(0, 0);
    const moved = last.x !== p0.x || last.y !== p0.y;
    if (moved) {
      if (!onArrow.drop(going.gesture, going.mover.atoms)) going.mover.ontoCycle();
      // (and its end: a mark between two bonds it has left apart taken away, in its own step - chem/crossings)
      going.mover.settle();
    } else if (going.copy) {
      // (a copy brought back to where it began: taken back, as if not made)
      store.getState().dropMoveAtoms(going.gesture);
      store.setState(was);
    }
    done(ev, moved);
  };
  going = (step?.copy && copyOf({ x: 0, y: 0 })) || moveOf(step?.gesture ?? `drag-${performance.now()}`, put);
  selectionMoving.apart = !!going.copy;
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, true);
  host.addEventListener("keydown", onKey, true);
  host.addEventListener("keyup", onKey, true);
  if (step?.first) {
    onMove(step.first);
    // (the keys as it goes on: the copy key held - a drag of its own taken over by it, say - turns it at once)
    if (wobbled && turns(step.first)) turn(!copying());
  }
}

/** What moves the selection (`selectionMover`). */
type Mover = ReturnType<typeof selectionMover>;

/** What a move of the selection leaves though it lies among what it moves: a copy's, put down over what it is of (`selectionCarried`). */
type Leave = { arrows: Set<number>; pluses: Set<number>; captions: Set<number>; atoms?: Set<number> };

/**
 * What a move of the selection of `st` carries - the atoms
 * selected (a bond's two with it), the arrows, "+" signs and words among them,
 * the molecules in 3D, pictures, texts' sheets, PDFs - or a page of one spread, alone - slides, shapes, writing
 * by hand, orbitals free on the page, catalytic cycles with what lies on them, a workflow's sets with
 * what they hold, and steps, and conversations by their cards (their frames,
 * not what lies inside) - and where all of it is, (dx, dy) from where it was
 * then (`at`): the atoms, and the rest (document `placeMarks`). `leave`: the
 * arrows, "+" signs and words it does not carry though they
 * lie among what it moves, nor the atoms (`atoms`) and words though they lie
 * on a catalytic cycle it moves; `views3d`: 3D views it carries whole besides
 * those selected.
 */
export function selectionCarried(st: EditorState, leave?: Leave, views3d: readonly number[] = []) {
  // (a set selected takes what it holds along, selected or not)
  const sets = st.sets.filter((b) => st.selFlow.sets.has(b.id));
  const held = sets.map((b) => setMembers(st, b));
  // (a catalytic cycle selected takes what lies on it along, and the words of its arrows coming in and going out)
  const cycles = st.cycles.filter((c) => st.selCycles.has(c.id));
  const things = cycles.length ? cycleThings(st.model, st.captions, styleOf(st.docStyle), cycles) : [];
  // (a copy of a cycle put down over it carries the copies of what lies on it, not what lay there before: `leave`)
  const onCycles = cycles
    .map((c) => carriedByCycle(c, things))
    .map((o) => (leave ? { atoms: o.atoms.filter((id) => !leave.atoms?.has(id)), captions: o.captions.filter((id) => !leave.captions.has(id)) } : o));
  // (a bond selected takes its two atoms: utils/selection `atomsTaken`)
  const takenAtoms = new Set([...atomsTaken(st.model, st.sel), ...held.flatMap((h) => h.structures.flat()), ...onCycles.flatMap((o) => o.atoms)]);
  // (one of a superposition selected takes the others along: ./superposition3d)
  const takenSolids = new Set(wholesOf(st.molecules3d, [...st.sel3d, ...views3d, ...held.flatMap((h) => h.molecules)]));
  const atoms = st.model.atoms.filter((a) => takenAtoms.has(a.id)).map((a) => ({ id: a.id, x: a.x, y: a.y }));
  // (the arrows, "+" signs and words among them, and those selected for themselves - each once)
  const carried = selectionScheme(st, takenAtoms);
  const among = leave
    ? { arrows: carried.arrows.filter((a) => !leave.arrows.has(a.id)), pluses: carried.pluses.filter((p) => !leave.pluses.has(p.id)), captions: carried.captions.filter((c) => !leave.captions.has(c.id)) }
    : carried;
  const words = [...among.captions, ...st.captions.filter((c) => onCycles.some((o) => o.captions.includes(c.id)) && !among.captions.some((w) => w.id === c.id)).map((c) => ({ id: c.id, x: c.x, y: c.y }))];
  // (the words over an arrow it carries that are not in it themselves: left where they stand - an arrow and its words are two things)
  const left = wordsLeft(st.captions, among.arrows, words);
  const arrows = left.length ? arrowsAlone(st, among.arrows, among.captions) : among.arrows;
  const solids = st.molecules3d.filter((m) => takenSolids.has(m.id)).map((m) => ({ id: m.id, at: m.at }));
  const steps = st.steps.filter((s) => st.selFlow.steps.has(s.id)).map((s) => ({ id: s.id, x: s.x, y: s.y }));
  // (a set's pictures - a Render step's - with it)
  const heldPictures = new Set(held.flatMap((h) => h.pictures));
  const pictures = st.pictures.filter((p) => st.selPictures.has(p.id) || heldPictures.has(p.id)).map((p) => ({ id: p.id, x: p.x, y: p.y }));
  const texts = st.texts.flatMap((t) => (t.at && st.selTexts.has(t.id) ? [{ id: t.id, x: t.at.x, y: t.at.y }] : []));
  const pdfs = st.pdfs.filter((p) => st.selPdfs.has(p.id)).map((p) => ({ id: p.id, x: p.x, y: p.y }));
  // (a page of a PDF spread selected: it alone, from where its middle lies - into a place of its own)
  const pageOf = st.selPdfPage ? st.pdfs.find((p) => p.id === st.selPdfPage!.id) : undefined;
  const sheet = pageOf && st.selPdfPage ? spreadSheets(pageOf)[st.selPdfPage.page] : undefined;
  const pdfPages = sheet && st.selPdfPage ? [{ ...st.selPdfPage, x: sheet.x, y: sheet.y }] : [];
  const slides = st.slides.filter((s) => st.selSlides.has(s.id)).map((s) => ({ id: s.id, x: s.x, y: s.y, h: s.h }));
  const shapes = st.shapes.filter((s) => st.selShapes.has(s.id));
  const inks = st.inks.filter((k) => st.selInks.has(k.id));
  const orbitals = freeSelected(st);
  // (conversations selected by their cards: each frame with its card, what lies inside left where it is - as its tab drags it)
  const conversations = st.conversations.filter((c) => st.selConversations.has(c.id) && !c.wholePage);
  const at = (dx: number, dy: number): { atoms: { id: number; x: number; y: number }[]; marks: MarkPlaces } => {
    const by = (p: { id: number; x: number; y: number }) => ({ id: p.id, x: p.x + dx, y: p.y + dy });
    return {
      atoms: atoms.map(by),
      marks: {
        arrows: arrows.map(by),
        pluses: among.pluses.map(by),
        captions: words.map(by),
        wordsLeft: left,
        molecules3d: solids.map((m) => ({ id: m.id, at: { x: m.at.x + dx, y: m.at.y + dy } })),
        sets: sets.map((b) => ({ id: b.id, x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy })),
        steps: steps.map(by),
        pictures: pictures.map(by),
        texts: texts.map(by),
        pdfs: pdfs.map(by),
        pdfPages: pdfPages.map((q) => ({ ...q, x: q.x + dx, y: q.y + dy })),
        slides: slides.map((s) => ({ ...by(s), h: s.h })),
        shapes: shapes.map((s) => shapePlace(s, { x: dx, y: dy })),
        orbitals: orbitals.map((r) => ({ id: r.id, x: r.at.x + dx, y: r.at.y + dy })),
        inks: inks.map((k) => ({ id: k.id, strokes: k.strokes.map((s) => strokeMoved(s, { x: dx, y: dy })) })),
        cycles: cycles.map((c) => ({ id: c.id, x: c.x + dx, y: c.y + dy })),
        conversations: conversations.map((c) => ({ id: c.id, x0: c.x0 + dx, y0: c.y0 + dy, x1: c.x1 + dx, y1: c.y1 + dy })),
      },
    };
  };
  return { atoms: takenAtoms, molecules3d: takenSolids, pictures: new Set(pictures.map((p) => p.id)), arrows: among.arrows, pluses: among.pluses, words, cycles, at };
}

/**
 * The selection moved, what it carries (`selectionCarried`) taken as the move
 * begins: `to` puts all of it (dx, dy)
 * from where it was then, each put an edit of the one undo step `gesture`
 * names; `ontoCycle` puts one structure alone, or words alone, let go near a
 * catalytic cycle's line, on it; `settle` ends it (`settleMove`). A drag
 * (`dragSelection`) and the arrow keys (./arrowMove) move the selection by it
 * alike. `views3d`: the one atoms are chosen in, for the arrow keys.
 */
export function selectionMover(store: EditorStore, gesture: string, leave?: Leave, views3d: readonly number[] = []) {
  const st = store.getState();
  const { atoms: takenAtoms, words, cycles, at: placesAt } = selectionCarried(st, leave, views3d);
  // (the marks selected - a charge, an R or S, an E or Z - whose atoms it does not move: each where it was shown, moved by as much)
  const marksAt = marksMoved(st.selMarks, marksShown(store), takenAtoms, st.model);
  /** All of it put (`dx`, `dy`) from where it was as the move began: an edit of the move's one step. */
  const to = (dx: number, dy: number) => {
    const { atoms, marks } = placesAt(dx, dy);
    // (from where the drag began, so that a place it only passed, a group in line with its double bond there, leaves nothing behind)
    store.getState().moveAtoms(withDoubleHydrogens(st.model, atoms), gesture, { ...marks, ...(marksAt ? { markAts: marksAt(dx, dy) } : {}) });
  };
  /**
   * A structure alone, or words alone, let go near a catalytic cycle's line -
   * one not moving with it: put on the line, in the same step (lib/chem/cycle).
   */
  const ontoCycle = () => {
    const s = store.getState();
    if (cycles.length || !s.cycles.length) return;
    const now = cycleThings(s.model, s.captions, styleOf(s.docStyle), s.cycles);
    const moved = now.filter((t) => (t.atoms ? t.atoms.some((id) => takenAtoms.has(id)) : words.some((w) => w.id === t.caption)));
    // (one thing alone moved, all of it: one structure, or words)
    const whole = moved.length === 1 && (moved[0].atoms ? moved[0].atoms.length === takenAtoms.size && !words.length : !takenAtoms.size && words.length === 1);
    if (!whole) return;
    const by = snapToCycles(s.cycles, moved[0].box);
    if (!by) return;
    const t = moved[0];
    const at = new Map(s.model.atoms.map((a) => [a.id, a]));
    s.moveAtoms(
      (t.atoms ?? []).flatMap((id) => (at.has(id) ? [{ id, x: at.get(id)!.x + by.x, y: at.get(id)!.y + by.y }] : [])),
      gesture,
      t.caption != null ? { captions: s.captions.filter((c) => c.id === t.caption).map((c) => ({ id: c.id, x: c.x + by.x, y: c.y + by.y })) } : {},
    );
  };
  return { atoms: takenAtoms as ReadonlySet<number>, to, ontoCycle, settle: () => store.getState().settleMove(gesture, takenAtoms) };
}
