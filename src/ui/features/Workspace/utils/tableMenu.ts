/**
 * What a table's menu does to its rows and columns (docs/EDITOR-2D.md, *A table*): each beside the cell that was right-clicked, as one step,
 * the table's top left corner where it was.
 */
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { styleOf } from "../../../../lib/chem/style";
import { captionPlaceAt, wordsFontPx, wordsLabelSet } from "../../../../lib/chem/captions";
import { cellsOf, DEFAULT_TABLE_LINES, headOf, tableChanged, tableLaid, tablePlaces, type TableChange, type TableLaid, type WordsGrid } from "../../../../lib/chem/tableWords";
import type { EditorStore } from "../store";
import type { Caption } from "../store/types";
import { editorLayoutOptions } from "../layoutOptions";

type At = { row: number; column: number };
export type Table = Caption & { grid: WordsGrid };

/** Each, as the menu says it, in order. */
const CHANGES: readonly (readonly [TableChange, string])[] = [
  ["rowAbove", "Row above"],
  ["rowBelow", "Row below"],
  ["columnLeft", "Column left"],
  ["columnRight", "Column right"],
  ["deleteRow", "Delete row"],
  ["deleteColumn", "Delete column"],
];

/** The table `id`, and how its letters are set as the page is drawn now. */
export function tableNow(store: EditorStore, id: number): { c: Table; fs: number; laid: (t: Table) => TableLaid; places: () => ReturnType<typeof tablePlaces> } | null {
  const st = store.getState();
  const c = st.captions.find((x) => x.id === id);
  if (!c?.grid) return null;
  const t = c as Table;
  const opts = editorLayoutOptions(styleOf(st.docStyle));
  const [fs, set] = [wordsFontPx(c, opts), wordsLabelSet(c, labelSetOf(opts))];
  const laid = (x: Table) => tableLaid(x, fs, set);
  return { c: t, fs, laid, places: () => tablePlaces(t, fs, set, { x: c.x - laid(t).w / 2, y: c.y + laid(t).h / 2 }) };
}

/** The cell of the table `id` a point of the page is in, or nearest. */
export function tableCellAt(store: EditorStore, id: number, p: { x: number; y: number }): At | null {
  const t = tableNow(store, id);
  if (!t) return null;
  const place = captionPlaceAt(t.places(), p);
  const cell = cellsOf(t.c.text).flat().find((s) => place <= s.to);
  return cell ? { row: cell.row, column: cell.column } : null;
}

/** Where the table's middle is once it is `now`, its top left corner staying. */
export function cornerKept({ c, laid }: { c: Table; laid: (t: Table) => TableLaid }, now: Table): { x: number; y: number } {
  const [a, b] = [laid(c), laid(now)];
  return { x: c.x + (b.w - a.w) / 2, y: c.y - (b.h - a.h) / 2 };
}

/** The table `id` changed so at its cell `at`, one step; where that cell is then. */
export function changeTable(store: EditorStore, id: number, what: TableChange, at: At): At {
  const t = tableNow(store, id);
  const next = t && tableChanged(t.c, what, at);
  if (!t || !next) return at;
  const { text, marks, grid } = next;
  store.getState().updateCaption(id, { text, marks, grid, ...cornerKept(t, { ...t.c, text, marks, grid }) });
  return next.at;
}

/**
 * What the menu offers of the table `id`'s head, by its name there: its first row made one, or, where it has one, that taken back to be a
 * row as any - none where no line would tell: one row alone, or lines round every cell or none.
 */
export function tableHeading(store: EditorStore, id: number): { name: string; run: () => void } | null {
  const c = store.getState().captions.find((x) => x.id === id);
  const rows = cellsOf(c?.text ?? "").length;
  if (!c?.grid || rows < 2 || (c.grid.lines ?? DEFAULT_TABLE_LINES) !== "three") return null;
  const { head: _was, ...rest } = c.grid;
  const has = headOf(c.grid, rows) > 0;
  return { name: has ? "No heading" : "First row as heading", run: () => store.getState().updateCaption(id, { grid: has ? { ...rest, head: 0 } : rest }) };
}

/** What the menu offers for the table `id`: its only row, and its only column, are not deleted. */
export function tableRowsAndColumns(store: EditorStore, id: number): { change: TableChange; name: string }[] {
  const text = store.getState().captions.find((c) => c.id === id)?.text ?? "";
  const rows = cellsOf(text);
  return CHANGES.filter(([w]) => (w === "deleteRow" ? rows.length > 1 : w === "deleteColumn" ? rows.some((r) => r.length > 1) : true)).map(([change, name]) => ({ change, name }));
}
