/**
 * Two small parts of making a 3D structure from a drawing (Workspace `make3d`),
 * kept apart so that each can be tried without a page.
 */

/**
 * Resolves once the page has had a frame to paint what was set before the
 * call - the first sign of work begun - so that work on the page's thread
 * after it never holds that sign back. Where there are no frames (a hidden
 * window), a timer lets it through.
 */
export function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      setTimeout(resolve, 0);
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(go);
    setTimeout(go, 100);
  });
}

/**
 * What an undo or redo asked of the document does while a 3D structure is being
 * made and none of it is on the page yet (`ending` is how to end the making,
 * none otherwise): a step back ends the making and takes nothing of the
 * drawing, which is no step of the making's; a step forward is the document's.
 * True where it ended the making and the steps are not to be taken.
 */
export function undoEndsMaking(n: number, ending: (() => void) | null): boolean {
  if (n >= 0 || !ending) return false;
  ending();
  return true;
}
