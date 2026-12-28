import type { EditorStore } from "../store";
import { FREE_MS } from "../constants";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { holdsGuidesOff, type Held } from "./guiding";
import { bondMoveSnap } from "./moveSnap";
import { withDoubleHydrogens } from "../configuration/doubleHydrogens";
import { hostOf } from "../../../../lib/page/host";

type Pt = { x: number; y: number };

/**
 * A bond dragged by itself, from the press at `from` (on the screen) - not selected, as the drag began (docs/EDITOR-2D.md, *A bond
 * dragged*): its two atoms go by the same amount, so that the bond keeps its length and its direction and the bonds to its neighbours
 * stretch and turn, to where it snaps (utils/moveSnap `bondMoveSnap`). Nothing is moved until the button comes up: MovePreview2D springs
 * the bond to its place as the pointer goes, and the drawing lays its atoms out there (components/DrawnLayout); let go, the two are put
 * there as one undo step, with what the move leaves apart settled in it (`settleMove`).
 * - Shift held keeps it across, or up and down, the way it has gone most; the key that holds the guides off - ⌘, Alt elsewhere - frees it,
 *   to go as the pointer goes, as a pause of `FREE_MS` does (for good, as an atom's). Each counts from the moment it is pressed or let go,
 *   the pointer moving or not.
 * - Escape lets it go: nothing moved, no step.
 * `first`: the move that began it, gone with at once; `done` is told when the button comes up.
 */
export function dragBond(
  store: EditorStore,
  toWorld: (cx: number, cy: number) => Pt,
  bondId: number,
  from: Pt,
  first: PointerEvent,
  done: (ev: PointerEvent) => void,
  mac = IS_MAC,
): void {
  const host = hostOf(store);
  const st = store.getState();
  const p0 = toWorld(from.x, from.y);
  st.beginBondDrag(bondId, p0);
  if (!store.getState().moveDrag.bond) return done(first);
  let free = false;
  let hold: number | null = null;
  let letGo = false;
  const keysOf = (k: Held) => store.getState().setMoveKeys(!!k.shiftKey, !!holdsGuidesOff(k, mac));
  const pause = () => {
    if (hold != null) window.clearTimeout(hold);
    hold = window.setTimeout(() => {
      hold = null;
      free = true;
      store.getState().setMoveMode("free");
    }, FREE_MS);
  };
  const onMove = (ev: PointerEvent) => {
    if (letGo) return;
    const p = toWorld(ev.clientX, ev.clientY);
    store.getState().updateMovePointer(p.x, p.y);
    keysOf(ev);
    pause();
  };
  const stop = () => {
    if (hold != null) window.clearTimeout(hold);
    hold = null;
    window.removeEventListener("pointermove", onMove);
    host.removeEventListener("keydown", onKey, true);
    host.removeEventListener("keyup", onKey, true);
  };
  const onKey = (ev: KeyboardEvent) => {
    if (letGo) return;
    if (ev.key !== "Escape") return keysOf(ev);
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
    if (letGo || !now.moveDrag.active || !now.moveDrag.bond) {
      if (now.moveDrag.active) now.endMoveDrag();
      return done(ev);
    }
    const p = toWorld(ev.clientX, ev.clientY);
    const bond = now.model.bonds.find((b) => b.id === bondId);
    const a = bond && now.model.atoms.find((x) => x.id === bond.a);
    const b = bond && now.model.atoms.find((x) => x.id === bond.b);
    if (a && b) {
      const way = { x: p.x - p0.x, y: p.y - p0.y };
      const { shift } = bondMoveSnap(now.model, bondId, way, { free: free || !!holdsGuidesOff(ev, mac), shift: !!ev.shiftKey });
      if (shift.x || shift.y) {
        // (one step: the two put where they go, and what the move leaves apart settled with it)
        const gesture = `bond-${bondId}-${performance.now()}`;
        now.moveAtoms(
          withDoubleHydrogens(now.model, [
            { id: a.id, x: a.x + shift.x, y: a.y + shift.y },
            { id: b.id, x: b.x + shift.x, y: b.y + shift.y },
          ]),
          gesture,
        );
        store.getState().settleMove(gesture, [a.id, b.id]);
      }
    }
    store.getState().endMoveDrag();
    done(ev);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, true);
  host.addEventListener("keydown", onKey, true);
  host.addEventListener("keyup", onKey, true);
  onMove(first);
}
