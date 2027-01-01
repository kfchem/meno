import { heardAt } from "../../../../lib/page/heardAt";

/**
 * Whether a pointer button is held down anywhere in the window: what moves
 * then is being dragged, and is followed at once rather than gone over to.
 * As the event says which are; none, once the window has lost the front: a
 * button let go elsewhere is not heard here.
 */
let held = 0;
export const buttonsNow = (e: { type: string; buttons?: number }): void => {
  if (e.type === "blur" || e.type === "pointercancel") held = 0;
  else if (e.type.startsWith("pointer")) held = e.buttons ?? held;
};
if (typeof window !== "undefined") {
  for (const type of ["pointerdown", "pointerup", "pointercancel"]) window.addEventListener(type, (e) => buttonsNow(e as PointerEvent), true);
  window.addEventListener("blur", buttonsNow);
}
export const buttonHeld = () => held !== 0;

/**
 * Whether a colour is being chosen in the system's own chooser: a window of
 * its own, where a button held is not heard here. Each colour it gives as
 * the pointer goes over it is followed at once, as a drag's place is: from
 * the moment the window hears it till the page has been drawn with it - two
 * frames, as what hears of it late draws in the second.
 */
let choosing = 0;
export const colourGiven = (e: Event): void => {
  const el = heardAt(e) as Partial<HTMLInputElement> | null;
  if (el?.type !== "color") return;
  const now = ++choosing;
  requestAnimationFrame(() => requestAnimationFrame(() => void (choosing = choosing === now ? 0 : choosing)));
};
if (typeof window !== "undefined") window.addEventListener("input", colourGiven, true);
export const colourFollowed = (): boolean => choosing !== 0;

/**
 * Whether the arrow keys are moving the selection now (../utils/arrowMove):
 * what moves is followed at once, as a drag's is - never gone over to.
 */
let keyed = false;
export const setMovedByKeys = (on: boolean): void => void (keyed = on);
export const movedByKeys = (): boolean => keyed;
