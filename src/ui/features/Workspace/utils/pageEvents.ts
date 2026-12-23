import { events as pointerEvents } from "@react-three/fiber";
import { asksForMenu, IS_MAC } from "../../../../lib/doc/shortcuts";

/** A box on the screen, in CSS pixels, as getBoundingClientRect gives one. */
type Box = { left: number; top: number; width: number; height: number };

/**
 * Where a pointer is over the canvas, as the camera takes it (-1 to 1 each
 * way, up positive): from where it is on the screen and where the canvas is
 * - never from the event's offset within its target. A move Meno makes of
 * no distance, to find again what is under a pointer the view moved under
 * (lib/input/stillPointer), is no event the system made, and Chromium gives
 * such an event's offset divided by the screen's device pixel ratio: at
 * 150 % it found what lay two thirds of the way from the canvas's corner to
 * the pointer, and lit another bond after a wheel's zoom. Where the canvas
 * has no size, the middle.
 */
export function pointerOver(clientX: number, clientY: number, canvas: Box): [x: number, y: number] {
  if (!(canvas.width > 0) || !(canvas.height > 0)) return [0, 0];
  return [((clientX - canvas.left) / canvas.width) * 2 - 1, -((clientY - canvas.top) / canvas.height) * 2 + 1];
}

/**
 * The page canvas's pointer events: React Three Fiber's own, but where the
 * pointer is worked out from the screen (`pointerOver`), the same for an
 * event the system made and one Meno did, and whatever element it came to.
 *
 * A press that asks for the menu - a Mac's Ctrl-press, its right-click - is
 * nothing on the page but the menu's: no part of it is pressed, dragged,
 * added to the selection or clicked by it, whatever kind it is and whatever
 * it does with Ctrl elsewhere. The event itself goes on, for the menu.
 */
export const pageEvents: typeof pointerEvents = (store) => {
  const own = pointerEvents(store);
  let menus = false;
  /** `hear`, but for what comes of a press that is the menu's. */
  const clicked = (hear: (event: never) => void) => (event: Event) => {
    if (!menus) hear(event as never);
  };
  const handlers = own.handlers && {
    ...own.handlers,
    onPointerDown: (event: Event) => {
      menus = asksForMenu(event as PointerEvent, IS_MAC);
      if (!menus) own.handlers!.onPointerDown(event as never);
    },
    onClick: clicked(own.handlers.onClick),
    onDoubleClick: clicked(own.handlers.onDoubleClick),
  };
  return {
    ...own,
    handlers,
    compute(event, state) {
      const [x, y] = pointerOver(event.clientX, event.clientY, state.gl.domElement.getBoundingClientRect());
      state.pointer.set(x, y);
      state.raycaster.setFromCamera(state.pointer, state.camera);
    },
  };
};
