/**
 * Whether a pointer button is held down anywhere in the window: what moves
 * then is being dragged, and is followed at once rather than gone over to.
 */
let held = 0;
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", () => (held += 1), true);
  const up = () => (held = Math.max(0, held - 1));
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", up, true);
  window.addEventListener("blur", () => (held = 0));
}
export const buttonHeld = () => held > 0;

/**
 * Whether the arrow keys are moving the selection now (../utils/arrowMove):
 * what moves is followed at once, as a drag's is - never gone over to.
 */
let keyed = false;
export const setMovedByKeys = (on: boolean): void => void (keyed = on);
export const movedByKeys = (): boolean => keyed;
