/** The most of a typed text the look-up's words keep room for where the row is made wider, in px: a long one is shortened in its quotes, as before. */
export const TYPED_KEPT = 48;

/**
 * How wide the row of readings under Quick Add's field (../QuickAdd `DrawAs`) has to be for each to be read whole, in px: every chip as
 * wide as its words, however it is shortened now; of the text typed in the look-up's quotes, `TYPED_KEPT` at most. None (0) for the
 * residues of one number, which may be many: that row is moved along instead.
 */
export function readingsWide(row: HTMLElement): number {
  const chips = [...row.children] as HTMLElement[];
  if (!chips.length || chips.some((c) => c.dataset.part !== undefined)) return 0;
  const typed = (c: HTMLElement) => c.querySelector<HTMLElement>("[data-typed]");
  // (a chip's own width is its words' and its two edges, which its scroll width leaves out, and rounds down)
  const own = (c: HTMLElement) => {
    const t = typed(c);
    if (!t) return c.scrollWidth + 3;
    const about = [...c.children].filter((x) => x !== t).reduce((sum, x) => sum + (x as HTMLElement).offsetWidth, 0);
    return about + Math.min(t.scrollWidth, TYPED_KEPT) + CHIP_EDGE;
  };
  return Math.ceil(chips.reduce((sum, c) => sum + own(c), 0) + (chips.length - 1) * CHIP_GAP);
}

/** Between two chips (`gap-1`), and a chip's padding and border, both sides (`px-2`, `border`), px. */
const CHIP_GAP = 4;
const CHIP_EDGE = 18;
