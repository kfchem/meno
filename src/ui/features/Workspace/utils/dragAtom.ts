import type { EditorStore } from "../store";
import { FREE_MS } from "../constants";
import { copiesOnDrag, IS_MAC } from "../../../../lib/doc/shortcuts";
import { holdsGuidesOff, type Held } from "./guiding";
import { dropOutcome } from "./dropOutcome";
import { sayDropRefused } from "./dropSaid";
import { newmanTurnable, newmanTurnGesture } from "./newmanTurn";
import { hostOf } from "../../../../lib/page/host";

type Pt = { x: number; y: number };

/**
 * An atom dragged by itself, from the press at `from` (on the screen) and the move that began it (`first`) to the release (docs/EDITOR-2D.md,
 * *Guides*). It is not moved until it is let go: MovePreview2D works out where it snaps to as the pointer goes, and the drawing lays it out
 * there (components/DrawnLayout), with the rest of a projection's group where it is the first atom of one (projections/extend `carriedWith`).
 * What the release does is utils/dropOutcome's: it becomes the atom the pointer is on, where it may (as the preview showed), else goes where
 * it snaps to - and merges nothing otherwise - as one undo step.
 * - After a pause of `FREE_MS` it goes where the pointer is, for good; and while the key that holds the guides off is held, from the moment it
 *   is pressed until it is let go, the pointer moving or not - as a bond's drag (./dragBond).
 * - Escape lets it go: nothing moved, no step.
 * `group`: it is the first atom of a group selected whole, dragged from whichever of it was pressed (`dragSelectedGroup`): it goes from where
 * it is by as much as the pointer does; `copy`, asked as the copy key is held, takes the drag over (true) with nothing moved.
 * `done` is told when the button comes up.
 */
export function dragAtom(
  store: EditorStore,
  toWorld: (cx: number, cy: number) => Pt,
  atomId: number,
  from: Pt,
  first: PointerEvent,
  done: (ev: PointerEvent) => void,
  group?: { copy: (now: { clientX: number; clientY: number } & Held) => void },
  mac = IS_MAC,
): void {
  const host = hostOf(store);
  const atom = store.getState().model.atoms.find((a) => a.id === atomId);
  if (!atom) return done(first);
  const p0 = toWorld(from.x, from.y);
  // (how far the atom lay from the pointer as it was taken)
  const grab = { x: atom.x - p0.x, y: atom.y - p0.y };
  const pointer = (ev: { clientX: number; clientY: number }): Pt => {
    const p = toWorld(ev.clientX, ev.clientY);
    return group ? { x: p.x + grab.x, y: p.y + grab.y } : p;
  };
  let last = { clientX: first.clientX, clientY: first.clientY };
  let free = false;
  let hold: ReturnType<typeof setTimeout> | undefined;
  let letGo = false;
  /** The keys held now: whether the drag goes on as this one. */
  const keysOf = (k: Held): boolean => {
    if (group && copiesOnDrag(k, mac)) {
      stop();
      window.removeEventListener("pointerup", onUp, true);
      store.getState().endMoveDrag();
      group.copy({ clientX: last.clientX, clientY: last.clientY, shiftKey: k.shiftKey, ctrlKey: k.ctrlKey, metaKey: k.metaKey, altKey: k.altKey });
      return false;
    }
    store.getState().setMoveKeys(!!k.shiftKey, !!holdsGuidesOff(k, mac));
    return true;
  };
  const pause = () => {
    window.clearTimeout(hold);
    hold = window.setTimeout(() => {
      free = true;
      store.getState().setMoveMode("free");
    }, FREE_MS) as unknown as ReturnType<typeof setTimeout>;
  };
  const onMove = (ev: PointerEvent) => {
    last = { clientX: ev.clientX, clientY: ev.clientY };
    const p = pointer(ev);
    store.getState().updateMovePointer(p.x, p.y);
    if (keysOf(ev)) pause();
  };
  const stop = () => {
    window.clearTimeout(hold);
    window.removeEventListener("pointermove", onMove);
    host.removeEventListener("keydown", onKey, true);
    host.removeEventListener("keyup", onKey, true);
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") return void keysOf(ev);
    if (ev.type !== "keydown") return;
    ev.preventDefault();
    ev.stopPropagation();
    // (as it was; the button's release still ends the press)
    letGo = true;
    stop();
    store.getState().endMoveDrag();
  };
  const onUp = (ev: PointerEvent) => {
    window.removeEventListener("pointerup", onUp, true);
    stop();
    const now = store.getState();
    // (let go of - by Escape, or as a gesture lost is let go (store/gesture `letLostGesturesGo`): nothing moved)
    if (letGo || !now.moveDrag.active || now.moveDrag.atomId !== atomId) return done(ev);
    try {
      const out = dropOutcome(now.model, atomId, pointer(ev), group ? { x: 0, y: 0 } : grab, free || holdsGuidesOff(ev, mac));
      if ("merge" in out) now.replaceDraggedAtomWith(atomId, out.merge);
      else if ("move" in out) now.moveAtom(atomId, out.move.x, out.move.y, out.along);
      // (a projection's two groups changing places: one step)
      else if ("swap" in out) now.placeSolid(out.swap, "swap groups");
      // (a pair of chairs' ring junction changed: one step, eased as any change of places; refused, said and nothing moved)
      else if ("junction" in out) now.placeSolid(out.junction, "change ring junction");
      else if ("refused" in out) sayDropRefused(store, out.refused);
    } catch {
      // (a drawing it cannot be asked of: nothing moved)
    }
    store.getState().endMoveDrag();
    done(ev);
  };
  const p = pointer(first);
  store.getState().beginMoveDrag(atomId, group ? { x: atom.x, y: atom.y } : p);
  store.getState().updateMovePointer(p.x, p.y);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, true);
  host.addEventListener("keydown", onKey, true);
  host.addEventListener("keyup", onKey, true);
  if (keysOf(first)) pause();
}

/**
 * A projection's group selected whole, `atomId` its first atom, dragged from the press at `from` on any of it: as it goes dragged by that atom,
 * from where it is by as much as the pointer goes - round its ring atom from place to place (`dragAtom`), or a Newman pair's, its atom's three
 * groups turned round their circle (./newmanTurn).
 */
export function dragSelectedGroup(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, atomId: number, from: Pt, first: PointerEvent, done: (ev: PointerEvent) => void, copy: (now: { clientX: number; clientY: number } & Held) => void, mac = IS_MAC): void {
  const { model } = store.getState();
  if (!newmanTurnable(model, atomId)) return dragAtom(store, toWorld, atomId, from, first, done, { copy }, mac);
  const atom = model.atoms.find((a) => a.id === atomId)!;
  const p0 = toWorld(from.x, from.y);
  newmanTurnGesture(
    store,
    (cx, cy) => {
      const p = toWorld(cx, cy);
      return { x: p.x + atom.x - p0.x, y: p.y + atom.y - p0.y };
    },
    atomId,
    (ev) => ev && done(ev),
    { asked: (k) => copiesOnDrag(k, mac), from: first, over: copy },
  );
}
