import type { EditorStore } from "../store";
import { setMembers } from "../workflow/entries";
import { selectionScheme, wordsLeft } from "./selectionScheme";
import { guideMove, type Held } from "./guiding";
import { shapePlace } from "../document";
import { strokeMoved } from "../../../../lib/chem/ink";
import { styleOf } from "../../../../lib/chem/style";
import { carriedByCycle, cycleThings, snapToCycles } from "./cycles";
import { atomsTaken } from "./selection";

type Pt = { x: number; y: number };

/**
 * Whether the selection is being moved by hand now - dragged, or turned by
 * its handle: what moves with it follows the pointer, gliding nowhere (a
 * PDF moved by an undo glides; one dragged does not).
 */
export const selectionMoving = { active: false };

/**
 * The selection dragged, from the press at `from` (on the screen): moved by
 * as much as the pointer goes, off the grid, with the arrows, "+" signs and
 * words among it, the molecules in 3D, pictures, texts' sheets, PDFs, slides and shapes selected with it, and a
 * workflow's sets - with what they hold - catalytic cycles with what lies on them, and steps selected, as one undo step - one
 * move a frame, as every move lays the drawing out again. Escape lets it go:
 * all of it back where it was, as if it had not been dragged (the
 * maintainer, 2026-10-12). `toWorld` takes a point of the screen to the
 * page; `done` is told when the button comes up, and whether it moved (one
 * let go of by Escape did: it was no click). `step`: the step it is made in
 * where it began already - a copy put down to be dragged (`pasteModel` with
 * its `gesture`), which Escape takes back with it - and what is told of the
 * Escape (`letGo`); the arrows, "+" signs and words it does not carry though
 * they lie among what it moves (`leave`: a copy's first, under the copy as it
 * is put down); and the move that began it (`first`), gone with at once.
 */
export function dragSelection(
  store: EditorStore,
  toWorld: (cx: number, cy: number) => Pt,
  from: Pt,
  done: (ev: PointerEvent, moved: boolean) => void,
  step?: { gesture: string; letGo?: () => void; leave?: { arrows: Set<number>; pluses: Set<number>; captions: Set<number> }; first?: PointerEvent },
) {
  const gesture = step?.gesture ?? `drag-${performance.now()}`;
  const mover = selectionMover(store, gesture, step?.leave);
  const p0 = toWorld(from.x, from.y);
  // (lined up with what is near as it goes: docs/PRESENTING.md, *Guides*)
  const guide = guideMove(store, toWorld, from);
  let keys: Held = { shiftKey: false, metaKey: false, ctrlKey: false, altKey: false };
  selectionMoving.active = true;
  let frame: number | null = null;
  let last = p0;
  // (the shift last put: a frame that would put the same - held on a guide - puts nothing, the drawing as it is)
  let put = { x: 0, y: 0 };
  const apply = () => {
    frame = null;
    const d = guide.step(last.x - p0.x, last.y - p0.y, keys);
    if (d.x === put.x && d.y === put.y) return;
    put = d;
    mover.to(d.x, d.y);
  };
  const onMove = (ev: PointerEvent) => {
    last = toWorld(ev.clientX, ev.clientY);
    keys = ev;
    if (frame == null) frame = window.requestAnimationFrame(apply);
  };
  let letGo = false;
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopPropagation();
    // (back where it was; the button's release still ends the press)
    letGo = true;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("keydown", onKey, true);
    if (frame != null) window.cancelAnimationFrame(frame);
    frame = null;
    guide.end();
    selectionMoving.active = false;
    store.getState().dropMoveAtoms(gesture);
    step?.letGo?.();
  };
  const onUp = (ev: PointerEvent) => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("keydown", onKey, true);
    if (letGo) return done(ev, true);
    if (frame != null) {
      window.cancelAnimationFrame(frame);
      last = toWorld(ev.clientX, ev.clientY);
      keys = ev;
      apply();
    }
    guide.end();
    selectionMoving.active = false;
    if (last.x !== p0.x || last.y !== p0.y) {
      mover.ontoCycle();
      // (and its end: a mark between two bonds it has left apart taken away, in its own step - chem/crossings)
      mover.settle();
    }
    done(ev, last.x !== p0.x || last.y !== p0.y);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("keydown", onKey, true);
  if (step?.first) onMove(step.first);
}

/**
 * What a move of the selection carries, taken as the move begins - the atoms
 * selected (a bond's two with it), the arrows, "+" signs and words among them,
 * the molecules in 3D, pictures, texts' sheets, PDFs, slides, shapes, writing
 * by hand, catalytic cycles with what lies on them, a workflow's sets with
 * what they hold, and steps, and conversations by their cards (their frames,
 * not what lies inside) - and how it is put: `to` puts all of it (dx, dy)
 * from where it was then, each put an edit of the one undo step `gesture`
 * names; `ontoCycle` puts one structure alone, or words alone, let go near a
 * catalytic cycle's line, on it; `settle` ends it (`settleMove`). A drag
 * (`dragSelection`) and the arrow keys (./arrowMove) move the selection by it
 * alike. `leave`: the arrows, "+" signs and words it does not carry though they
 * lie among what it moves; `views3d`: 3D views it carries whole besides those
 * selected (the one atoms are chosen in, for the arrow keys).
 */
export function selectionMover(store: EditorStore, gesture: string, leave?: { arrows: Set<number>; pluses: Set<number>; captions: Set<number> }, views3d: readonly number[] = []) {
  const st = store.getState();
  // (a set selected takes what it holds along, selected or not)
  const sets = st.sets.filter((b) => st.selFlow.sets.has(b.id));
  const held = sets.map((b) => setMembers(st, b));
  // (a catalytic cycle selected takes what lies on it along, and the words of its arrows coming in and going out)
  const cycles = st.cycles.filter((c) => st.selCycles.has(c.id));
  const things = cycles.length ? cycleThings(st.model, st.captions, styleOf(st.docStyle), cycles) : [];
  const onCycles = cycles.map((c) => carriedByCycle(c, things));
  // (a bond selected takes its two atoms: utils/selection `atomsTaken`)
  const takenAtoms = new Set([...atomsTaken(st.model, st.sel), ...held.flatMap((h) => h.structures.flat()), ...onCycles.flatMap((o) => o.atoms)]);
  const takenSolids = new Set([...st.sel3d, ...views3d, ...held.flatMap((h) => h.molecules)]);
  const atoms = st.model.atoms.filter((a) => takenAtoms.has(a.id)).map((a) => ({ id: a.id, x: a.x, y: a.y }));
  // (the arrows, "+" signs and words among them, and those selected for themselves - each once)
  const carried = selectionScheme(st, takenAtoms);
  const among = leave
    ? { arrows: carried.arrows.filter((a) => !leave.arrows.has(a.id)), pluses: carried.pluses.filter((p) => !leave.pluses.has(p.id)), captions: carried.captions.filter((c) => !leave.captions.has(c.id)) }
    : carried;
  const words = [...among.captions, ...st.captions.filter((c) => onCycles.some((o) => o.captions.includes(c.id)) && !among.captions.some((w) => w.id === c.id)).map((c) => ({ id: c.id, x: c.x, y: c.y }))];
  // (the words over an arrow it carries that are not in it themselves: left where they stand - an arrow and its words are two things)
  const left = wordsLeft(st.captions, among.arrows, words);
  const solids = st.molecules3d.filter((m) => takenSolids.has(m.id)).map((m) => ({ id: m.id, at: m.at }));
  const steps = st.steps.filter((s) => st.selFlow.steps.has(s.id)).map((s) => ({ id: s.id, x: s.x, y: s.y }));
  // (a set's pictures - a Render step's - with it)
  const heldPictures = new Set(held.flatMap((h) => h.pictures));
  const pictures = st.pictures.filter((p) => st.selPictures.has(p.id) || heldPictures.has(p.id)).map((p) => ({ id: p.id, x: p.x, y: p.y }));
  const texts = st.texts.flatMap((t) => (t.at && st.selTexts.has(t.id) ? [{ id: t.id, x: t.at.x, y: t.at.y }] : []));
  const pdfs = st.pdfs.filter((p) => st.selPdfs.has(p.id)).map((p) => ({ id: p.id, x: p.x, y: p.y }));
  const slides = st.slides.filter((s) => st.selSlides.has(s.id)).map((s) => ({ id: s.id, x: s.x, y: s.y }));
  const shapes = st.shapes.filter((s) => st.selShapes.has(s.id));
  const inks = st.inks.filter((k) => st.selInks.has(k.id));
  // (conversations selected by their cards: each frame with its card, what lies inside left where it is - as its tab drags it)
  const conversations = st.conversations.filter((c) => st.selConversations.has(c.id) && !c.wholePage);
  /** All of it put (`dx`, `dy`) from where it was as the move began: an edit of the move's one step. */
  const to = (dx: number, dy: number) => {
    const by = (p: { id: number; x: number; y: number }) => ({ id: p.id, x: p.x + dx, y: p.y + dy });
    store.getState().moveAtoms(atoms.map(by), gesture, {
      arrows: among.arrows.map(by),
      pluses: among.pluses.map(by),
      captions: words.map(by),
      wordsLeft: left,
      molecules3d: solids.map((m) => ({ id: m.id, at: { x: m.at.x + dx, y: m.at.y + dy } })),
      sets: sets.map((b) => ({ id: b.id, x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy })),
      steps: steps.map(by),
      pictures: pictures.map(by),
      texts: texts.map(by),
      pdfs: pdfs.map(by),
      slides: slides.map(by),
      shapes: shapes.map((s) => shapePlace(s, { x: dx, y: dy })),
      inks: inks.map((k) => ({ id: k.id, strokes: k.strokes.map((s) => strokeMoved(s, { x: dx, y: dy })) })),
      cycles: cycles.map((c) => ({ id: c.id, x: c.x + dx, y: c.y + dy })),
      conversations: conversations.map((c) => ({ id: c.id, x0: c.x0 + dx, y0: c.y0 + dy, x1: c.x1 + dx, y1: c.y1 + dy })),
    });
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
  return { to, ontoCycle, settle: () => store.getState().settleMove(gesture, takenAtoms) };
}
