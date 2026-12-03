import type { Frame } from "../workflow/entries";
import { NAME_DOWN } from "../workflow/look";

/** A frame as the pointer is told against: its key, its shown outline in the page's units, and how far past it its own ports reach. */
export type PointedFrame = { key: string; box: Frame; pad?: number };

/** A tab's band along a frame's top, as `frameParts` has it. */
const BAND = 2 * NAME_DOWN;

/**
 * Which frame is pointed at: the one whose shown outline - its tab, its inside, its edges, and as far past them as its own ports
 * reach (`pad`) - holds the page point `at`, wherever in it the pointer is, over what lies in it or not, so that its look is
 * changed once as the pointer comes in and once as it goes out. Where outlines overlap, the frame whose tab's band holds the
 * point (the tab a press there would choose, the one laid last of them), else the smallest. Null where none holds it.
 * It decides the look only: what takes a press is the page's regions' (`pageGl/hits`).
 */
export function framePointed(at: { x: number; y: number }, frames: readonly PointedFrame[]): string | null {
  let tab: string | null = null;
  let best: { key: string; area: number } | null = null;
  for (const { key, box, pad = 0 } of frames) {
    const { x0, y0, x1, y1 } = box;
    if (at.x < x0 - pad || at.x > x1 + pad || at.y < y0 - pad || at.y > y1 + pad) continue;
    if (at.y >= y1 - BAND && at.y <= y1 && at.x >= x0 && at.x <= x1) tab = key;
    const area = (x1 - x0) * (y1 - y0);
    if (!best || area <= best.area) best = { key, area };
  }
  return tab ?? best?.key ?? null;
}
