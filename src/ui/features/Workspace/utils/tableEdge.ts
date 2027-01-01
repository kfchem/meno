/**
 * A column of a table made wider or narrower by its edge (docs/EDITOR-2D.md, *A table*): the words in it broken into lines as wide, the
 * table's top left corner where it was.
 */
import { CELL_BREAK, cellsOf, columnGap, columnWidened } from "../../../../lib/chem/tableWords";
import type { EditorStore } from "../store";
import type { Held } from "./guiding";
import { guideWidth } from "./guiding";
import { cornerKept, tableNow, type Table } from "./tableMenu";

type Pt = { x: number; y: number };

/** The column `k` of the table `id` as wide as its cells again, one step; none where it was given no width. */
export function columnFits(store: EditorStore, id: number, k: number): void {
  const t = tableNow(store, id);
  if (t?.c.grid.widths?.[k] == null) return;
  const grid = columnWidened(t.c.grid, k, t.laid(t.c).anchors.length, null, t.fs);
  store.getState().updateCaption(id, { grid, ...cornerKept(t, { ...t.c, grid }) });
}

/** How wide the longest word in the column `k` of `c` is, its cells laid by `laid`: as wide as the column would be with each of its words on a line of its own. */
function longestWord({ c, laid }: Pick<NonNullable<ReturnType<typeof tableNow>>, "laid"> & { c: Table }, k: number): number {
  const said = [...c.text];
  for (const cell of cellsOf(c.text).flatMap((r) => r.slice(k, k + 1))) for (let i = cell.from; i < cell.to; i++) if (c.text[i] === " ") said[i] = CELL_BREAK;
  const { xs } = laid({ ...c, text: said.join(""), grid: { ...c.grid, widths: c.grid.widths?.map((w, i) => (i === k ? null : w)) } });
  return xs[k + 1] - xs[k];
}

/**
 * The edge of the column `k` of the table `id` in the hand, from the press at `from` in the window: as the pointer goes (`step`), the
 * column as wide as to there - or as another column of the table, or something near, where it comes near that width and that is no narrower than its longest word - all of it one step. `typed`: its words as they are being written, where they are, its corner where it was.
 */
export function columnDrag(store: EditorStore, id: number, k: number, toWorld: (cx: number, cy: number) => Pt, from: Pt, typed?: Pick<Table, "text" | "marks">): { step: (ev: { clientX: number; clientY: number } & Held) => void; end: () => void } | null {
  const t = tableNow(store, id);
  if (!t) return null;
  const { c, fs } = t;
  const was = t.laid({ ...c, ...typed });
  const kept = t.laid(c);
  const [left, top] = [c.x - kept.w / 2, c.y + kept.h / 2];
  const columns = was.anchors.map((_, i) => ({ x0: left + was.xs[i], x1: left + was.xs[i + 1], y0: top - was.h, y1: top }));
  // (those after it go along with its edge)
  const others = ({ x1 }: { x1: number }) =>
    columns.flatMap((o, i) => {
      const by = i > k ? x1 - columns[k].x1 : 0;
      return i === k ? [] : [{ ...o, x0: o.x0 + by, x1: o.x1 + by }];
    });
  const guide = guideWidth(store, toWorld, from, id, others, longestWord({ ...t, c: { ...c, ...typed } }, k) - 1e-6 * fs);
  // (the edge as far from the pointer as it was pressed)
  const off = columns[k].x1 - toWorld(from.x, from.y).x;
  const gesture = `column-${performance.now()}`;
  return {
    step: (ev) => {
      const wide = Math.max(columnGap(fs), toWorld(ev.clientX, ev.clientY).x + off - columns[k].x0);
      const like = guide.step({ ...columns[k], x1: columns[k].x0 + wide }, ev);
      const grid = columnWidened(c.grid, k, columns.length, (like ?? wide) - columnGap(fs), fs);
      store.getState().updateCaption(id, { grid, ...cornerKept(t, { ...c, grid }) }, gesture);
    },
    end: guide.end,
  };
}
