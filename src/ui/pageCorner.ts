/**
 * The page's bottom-right corner, which the notices keep to (./network/NetworkToasts):
 * left of any panel standing at the window's right side - the column of a
 * conversation, a text or a PDF, a style panel beside the canvas - at the
 * distance they keep from the window's edges with none.
 *
 * The workspace in front says how much of the window's right side its panels
 * take (features/Workspace/PageEdge); as they slide or are dragged, it says
 * so again, so what keeps to the corner moves with them. What stands there
 * stands in one stack (./CornerStack).
 */
import { perPage } from "./page";
import { DURATION, EASE } from "./theme/motion";

/** How far the notices sit from the window's right and bottom edges, in CSS pixels (Tailwind's `3`). */
export const CORNER_GAP = 12;

/** How wide the notices are, in CSS pixels (Tailwind's `w-80`). */
export const NOTICES_WIDTH = 320;

/**
 * Where the notices' right edge lies, as a distance from the window's right
 * edge: `CORNER_GAP` with nothing there; left of panels `side` wide by the
 * same `CORNER_GAP` - but where a window `window` wide has no room for them
 * there (a column filling the workspace, a narrow window), they stand in the
 * window's own corner, over the panel's end.
 */
export function cornerRight(side: number, window = Number.POSITIVE_INFINITY): number {
  const beside = CORNER_GAP + (Number.isFinite(side) && side > 0 ? side : 0);
  return beside + NOTICES_WIDTH + CORNER_GAP <= window ? beside : CORNER_GAP;
}

/**
 * The stack `el`, its right edge `by` further from the window's than it was, taken there over a move's time from where it is seen - where
 * it changed sides, a panel come to have no room beside it or to have it again. Going along with a panel as that slides, a frame's step at
 * a time, it is at its place at once. Told apart by how far it is: more than its own width, or, in a window `within` wide that leaves it
 * less to go, more than half of that.
 */
export function cornerEased(el: HTMLElement, by: number, within: number): void {
  const step = Math.min(NOTICES_WIDTH, (within - NOTICES_WIDTH - 2 * CORNER_GAP) / 2);
  if (!by || !el.animate || Math.abs(by) <= step) return;
  // (on its way still from the last time: on from where it is seen)
  const seen = by + (Number.parseFloat(getComputedStyle(el).translate) || 0);
  const way = el.animate([{ translate: `${seen}px 0` }, { translate: "0 0" }], { duration: DURATION.move * 1000, easing: `cubic-bezier(${EASE.join(",")})` });
  way.id = "corner";
  for (const a of el.getAnimations()) if (a !== way && a.id === "corner") a.cancel();
}

type PageCorner = {
  /** How far the notices' right edge lies from the window's right edge, in CSS pixels (`cornerRight`). */
  right: number;
  /** The tab whose panels those are. */
  of: string | null;
  /** Where in the stack what is under way stands, at its bottom (./CornerStack `InCorner`); none till the stack is on the page. */
  under: HTMLElement | null;
  stands: (under: HTMLElement | null) => void;
  /** The tab in front says where, by how much of the window its panels take. */
  say: (of: string, right: number) => void;
  /** A tab no longer in front lets go, unless another has spoken since. */
  letGo: (of: string) => void;
};

export const usePageCorner = perPage<PageCorner>((set, get) => ({
  right: CORNER_GAP,
  of: null,
  under: null,
  stands: (under) => set({ under }),
  say: (of, right) => {
    const s = get();
    if (s.of !== of || s.right !== right) set({ of, right });
  },
  letGo: (of) => {
    if (get().of === of) set({ of: null, right: CORNER_GAP });
  },
}));
