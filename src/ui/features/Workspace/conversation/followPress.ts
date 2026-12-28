import { MOV_PX } from "../constants";
import { holdCursor, type CursorName } from "../../../theme/cursors";
import { windowHost, type Hears } from "../../../../lib/page/host";

type Pt = { x: number; y: number };

/** What a press followed is told of. */
export type Followed = {
  /** Each move, once the pointer has gone past a click's reach (`MOV_PX`): where it is on the page, and the move itself. */
  move: (at: Pt, e: PointerEvent) => void;
  /** Its button come up: whether it moved past a click's reach. */
  end: (moved: boolean) => void;
  /** Told instead of `end`, the press lost before then - the window left, the pointer taken away. */
  lost?: () => void;
  /** Meno's pointer kept over the whole page till it is over (theme/cursors). */
  held?: CursorName;
};

/**
 * A press on a conversation's card, tab or edge, from where it came down
 * (`from`, on the screen), followed till its button comes up - or till it is
 * lost: what it followed is left where it had come to then, no move after it
 * is its own, and no button coming up later is its click. `pageOf`: where a
 * pointer is on the page; `host`, where the page's window is heard left.
 */
export function followPress(from: Pt, pageOf: (e: { clientX: number; clientY: number }) => Pt, on: Followed, host: Hears = windowHost): void {
  let moved = false;
  const letCursorGo = on.held ? holdCursor(on.held) : null;
  const onMove = (e: PointerEvent) => {
    if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < MOV_PX) return;
    moved = true;
    on.move(pageOf(e), e);
  };
  const quit = () => {
    letCursorGo?.();
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onLost);
    host.removeEventListener("blur", onLost);
  };
  const onLost = () => {
    quit();
    on.lost?.();
  };
  const onUp = () => {
    quit();
    on.end(moved);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onLost);
  host.addEventListener("blur", onLost);
}
