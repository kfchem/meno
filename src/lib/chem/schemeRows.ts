import type { RoomBox } from "./schemeRoom";

/**
 * A scheme's rows filled anew as one of them has grown (docs/EDITOR-2D.md,
 * *A step put in*, *A full row*): what no longer fits before the edge it is
 * to keep goes on to the next row, each step whole and its arrow first, as a
 * scheme is broken in print; that row, if it went on from this one already,
 * moves on by the same rule, and so on down; past the last, a row is opened.
 * Worked out from boxes alone; which steps may be broken so is the caller's
 * to say.
 */

/** A step of a row: its arrow with its words, and all up to the next arrow, in the box round them. `before`: the gap its arrow keeps from what stands before it in a row it is joined to. */
export type RowStep = { box: RoomBox; before: number };
/**
 * A row as it lies: the height of its line (`y`); where it starts (`x`); its
 * steps in order; how high and how low it reaches - before there was any more
 * in it than there was - and how low what stands at its start does, which no
 * step here has.
 */
export type SchemeRow = { y: number; x: number; steps: readonly RowStep[]; top: number; bottom: number; start: number };
/** How far each step of each row goes, and how far down what lies under each row does. */
export type RowsFilled = { steps: { x: number; y: number }[][]; down: number[] };

const EPS = 1e-6;

/**
 * The rows `rows`, each going on from the one before it, filled up to
 * `right`: null where the first holds all it has. `first`, the first of its
 * steps that may begin a row: a row keeps one arrow at least, which the next
 * is read from. A row opened stands `gap` under the one above it, and starts
 * where the first does; a row there is keeps its gap to the row above it,
 * going down by what it grows.
 */
export function rowsFilled(rows: readonly SchemeRow[], right: number, gap: number, first: number): RowsFilled | null {
  const steps = rows.map((r) => r.steps.map(() => ({ x: 0, y: 0 })));
  const down = rows.map(() => 0);
  let carried: [row: number, step: number][] = [];
  /** How low the row before reaches now, and how far down what lies under it goes. */
  let [bottom, fallen] = [0, 0];
  const at = ([q, i]: [number, number]) => rows[q].steps[i];
  for (let r = 0; r === 0 || carried.length; r++) {
    const row = rows[r] as SchemeRow | undefined;
    const all = [...carried, ...(row?.steps.map((_, i): [number, number] => [r, i]) ?? [])];
    const by: number[] = [];
    let held = all.length;
    for (let k = 0; k < all.length; k++) {
      const [q, i] = all[k];
      const { box, before } = at(all[k]);
      const beside = k > 0 && all[k - 1][0] === q && all[k - 1][1] === i - 1;
      by[k] = k === 0 ? (r === 0 ? 0 : (row ?? rows[0]).x - box.x0) : beside ? by[k - 1] : at(all[k - 1]).box.x1 + by[k - 1] + before - box.x0;
      if (k < (r === 0 ? first : 1) || box.x1 + by[k] <= right + EPS) continue;
      held = k;
      break;
    }
    const here = all.slice(0, held);
    carried = all.slice(held);
    if (r === 0 && !carried.length) return null;
    const high = Math.max(...here.map(([q, i]) => rows[q].steps[i].box.y1 - rows[q].y));
    const low = Math.min(...here.map(([q, i]) => rows[q].steps[i].box.y0 - rows[q].y));
    let y: number;
    if (r === 0) {
      y = rows[0].y;
      bottom = Math.min(rows[0].start, y + low);
      fallen = Math.max(0, rows[0].bottom - bottom);
    } else if (row) {
      y = row.y - fallen - Math.max(0, high - (row.top - row.y));
      bottom = y + low;
      fallen = Math.max(row.y - y, row.bottom - bottom);
    } else {
      y = bottom - gap - high;
      bottom = y + low;
      fallen = rows[rows.length - 1].bottom - bottom;
    }
    down[Math.min(r, rows.length - 1)] = fallen;
    here.forEach(([q, i], k) => (steps[q][i] = { x: by[k], y: y - rows[q].y }));
    // (the rows under the last one filled: as they are, as far down)
    if (row && !carried.length)
      for (let q = r + 1; q < rows.length; q++) {
        down[q] = fallen;
        steps[q] = steps[q].map(() => ({ x: 0, y: -fallen }));
      }
  }
  return { steps, down };
}
