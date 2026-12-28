import type { StoreApi } from "zustand";
import { cornerRight, usePageCorner } from "../../pageCorner";

/** A box's left and right edges on the screen, in CSS pixels. */
type Edges = { left: number; right: number };

/**
 * Where what is seen of the page ends on the right, in CSS pixels from the
 * window's left: the canvas's right edge less the column `cover` wide over
 * it - never past the canvas's left edge, the column as wide as the canvas
 * or wider.
 */
export function pageSeenRight(canvas: Edges, cover: number): number {
  return Math.max(canvas.left, canvas.right - (cover > 0 ? cover : 0));
}

/**
 * While the tab `tabId` is in front, what keeps to the page's corner
 * (../../pageCorner) told how much of the window's right side lies past
 * what is seen of the page: told at once, and again as the canvas's box
 * `canvas` changes size - a panel beside it sliding open or shut, the
 * window resized - and as the column's width over it changes (`cover`: as
 * it slides open or shut, as its edge is dragged). Returns what lets go.
 *
 * Only the canvas's own box is watched for its size, never one the
 * column's width sizes: that width is told while the browser tells what
 * changed size (TextColumn), and a box resized by it then, as deep in the
 * page as the column, would be told a frame late - the browser's notice
 * of a layout loop. The column's width is read from the store as it is
 * told instead.
 */
export function followPageEdge(tabId: string, canvas: Element, store: Pick<StoreApi<{ cover: number }>, "getState" | "subscribe">): () => void {
  const { say, letGo } = usePageCorner.on(store).getState();
  const tell = () => {
    const across = window.innerWidth;
    say(tabId, cornerRight(across - pageSeenRight(canvas.getBoundingClientRect(), store.getState().cover), across));
  };
  const seen = new ResizeObserver(tell);
  seen.observe(canvas);
  const offCover = store.subscribe((s, was) => {
    if (s.cover !== was.cover) tell();
  });
  tell();
  return () => {
    seen.disconnect();
    offCover();
    letGo(tabId);
  };
}
