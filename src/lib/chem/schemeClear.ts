import type { RoomBox } from "./schemeRoom";

/**
 * What a scheme's row runs into as it grows (docs/EDITOR-2D.md, *A step put
 * in*, *What it runs into*): what may give way goes across the row, away from
 * its line, by the least that clears it and a gap; what it then runs into
 * goes on in turn, the same way. Worked out from boxes alone; what may give
 * way, and what goes as one, is the caller's to say.
 */

const EPS = 1e-6;
/** Whether two boxes lie over each other, more than along an edge. */
export const over = (p: RoomBox, q: RoomBox) => p.x0 < q.x1 - EPS && q.x0 < p.x1 - EPS && p.y0 < q.y1 - EPS && q.y0 < p.y1 - EPS;
/** Whether any of `some` lies over any of `others`. */
export const anyOver = (some: readonly RoomBox[], others: readonly RoomBox[]) => some.some((p) => others.some((q) => over(p, q)));

/**
 * How far each of `groups` - the boxes of what goes as one - goes for the
 * row, put where `put` says, to lie over none of them, nor one of them over
 * another that has gone: up or down the page, or, of a row that is itself
 * `upright`, to a side of it. A group goes to the side of the row's `line`
 * its middle is on; one that another runs into, the way that went. `gap` is
 * left to what it cleared, and to nothing it did not run into.
 */
export function givenWay(put: readonly RoomBox[], groups: readonly (readonly RoomBox[])[], { upright, line, gap }: { upright: boolean; line: number; gap: number }): number[] {
  const low = (b: RoomBox) => (upright ? b.x0 : b.y0);
  const high = (b: RoomBox) => (upright ? b.x1 : b.y1);
  const off = groups.map(() => 0);
  const at = (k: number): RoomBox[] => groups[k].map((b) => (upright ? { ...b, x0: b.x0 + off[k], x1: b.x1 + off[k] } : { ...b, y0: b.y0 + off[k], y1: b.y1 + off[k] }));
  const side = groups.map((g) => (Math.min(...g.map(low)) + Math.max(...g.map(high)) < 2 * line ? -1 : 1));
  const next: (number | null)[] = [null];
  // (each goes but one way, so that it ends; a page of many is stopped all the same)
  for (let i = 0; i < next.length && i < 20 * groups.length; i++) {
    const by = next[i];
    for (let k = 0; k < groups.length; k++) {
      if (k === by || !anyOver(by == null ? put : at(by), at(k))) continue;
      const way = Math.sign(off[k]) || (by == null ? side[k] : Math.sign(off[by]));
      const clears = by == null ? put : [...put, ...at(by)];
      for (;;) {
        const more = Math.max(0, ...at(k).flatMap((q) => clears.flatMap((p) => (over(p, q) ? [(way < 0 ? high(q) - low(p) : high(p) - low(q)) + gap] : []))));
        if (!more) break;
        off[k] += way * more;
      }
      next.push(k);
    }
  }
  return off;
}
