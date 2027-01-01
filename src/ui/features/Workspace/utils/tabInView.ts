/**
 * The column's row of tabs moved until the chosen tab is wholly in view, clear of the row's faded ends (docs/LOOK.md "## Motion").
 */
import { DURATION, TAU, follow, frameStep } from "../../../theme/motion";

type Box = { left: number; width: number };
type Row = {
  scrollLeft: number;
  clientLeft: number;
  clientWidth: number;
  scrollWidth: number;
  getBoundingClientRect(): Box;
  addEventListener(type: string, heard: () => void, options?: { passive: boolean }): void;
  removeEventListener(type: string, heard: () => void): void;
};
type Tab = { getBoundingClientRect(): Box };

/** What says the person's own hand is on the row. */
const HAND = ["wheel", "pointerdown", "touchstart"];
const moving = new WeakMap<Row, () => void>();

/** Where the row should be scrolled to: as it is, where the tab is already clear of both ends. A tab wider than the room shows its start. */
export function tabScroll(row: Row, tab: Tab, clear: number): number {
  const at = tab.getBoundingClientRect();
  const left = at.left - row.getBoundingClientRect().left - row.clientLeft + row.scrollLeft;
  const most = Math.max(0, row.scrollWidth - row.clientWidth);
  const to = Math.min(left - clear, Math.max(row.scrollLeft, left + at.width + clear - row.clientWidth));
  return Math.min(Math.max(to, 0), most);
}

/**
 * The row moved to show `tab`: eased, or `atOnce` (the column opening, less motion asked for, no frames to ease by). Where it should be is
 * looked at in every frame, as a tab closing beside it moves it; a hand on the row takes it over. Returns what stops it.
 */
export function bringTab(row: Row, tab: Tab, clear: number, atOnce: boolean): () => void {
  moving.get(row)?.();
  if (atOnce || typeof requestAnimationFrame === "undefined") {
    row.scrollLeft = tabScroll(row, tab, clear);
    return () => {};
  }
  let frame = 0;
  let now = row.scrollLeft;
  let last = performance.now();
  let ran = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const type of HAND) row.removeEventListener(type, stop);
    moving.delete(row);
  };
  const step = (t: number) => {
    const dt = frameStep((t - last) / 1000, ran === 0);
    last = t;
    ran += dt;
    const to = tabScroll(row, tab, clear);
    // (its own place, not the row's, which is held to whole pixels on some screens)
    const next = follow(now, to, dt, TAU.move);
    now = Math.abs(next - to) < 0.5 ? to : next;
    row.scrollLeft = now;
    // (on while the row may still change: a tab closed gives its room up over `base`)
    if (now === to && ran > DURATION.base) stop();
    else frame = requestAnimationFrame(step);
  };
  for (const type of HAND) row.addEventListener(type, stop, { passive: true });
  moving.set(row, stop);
  frame = requestAnimationFrame(step);
  return stop;
}
