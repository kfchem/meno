/**
 * What a table's menu does to its rows and columns (docs/EDITOR-2D.md, *A table*): each beside the cell that was right-clicked, as one step,
 * the table's top left corner where it was.
 */
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { styleOf } from "../../../../lib/chem/style";
import { captionPlaceAt, wordsFontPx, wordsLabelSet } from "../../../../lib/chem/captions";
import { cellsOf, tableChanged, tableLaid, tablePlaces, type TableChange, type WordsGrid } from "../../../../lib/chem/tableWords";
import type { EditorStore } from "../store";
import type { Caption } from "../store/types";
import { editorLayoutOptions } from "../layoutOptions";

type At = { row: number; column: number };
type Table = Caption & { grid: WordsGrid };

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
function tableNow(store: EditorStore, id: number): { c: Table; laid: (t: Table) => { w: number; h: number }; places: () => ReturnType<typeof tablePlaces> } | null {
  const st = store.getState();
  const c = st.captions.find((x) => x.id === id);
  if (!c?.grid) return null;
  const t = c as Table;
  const opts = editorLayoutOptions(styleOf(st.docStyle));
  const [fs, set] = [wordsFontPx(c, opts), wordsLabelSet(c, labelSetOf(opts))];
  const laid = (x: Table) => tableLaid(x, fs, set);
  return { c: t, laid, places: () => tablePlaces(t, fs, set, { x: c.x - laid(t).w / 2, y: c.y + laid(t).h / 2 }) };
}

/** The cell of the table `id` a point of the page is in, or nearest. */
export function tableCellAt(store: EditorStore, id: number, p: { x: number; y: number }): At | null {
  const t = tableNow(store, id);
  if (!t) return null;
  const place = captionPlaceAt(t.places(), p);
  const cell = cellsOf(t.c.text).flat().find((s) => place <= s.to);
  return cell ? { row: cell.row, column: cell.column } : null;
}

/** The table `id` changed so at its cell `at`, one step; where that cell is then. */
export function changeTable(store: EditorStore, id: number, what: TableChange, at: At): At {
  const t = tableNow(store, id);
  const next = t && tableChanged(t.c, what, at);
  if (!t || !next) return at;
  const [was, now] = [t.laid(t.c), t.laid({ ...t.c, text: next.text, marks: next.marks, grid: next.grid })];
  store.getState().updateCaption(id, { text: next.text, marks: next.marks, grid: next.grid, x: t.c.x + (now.w - was.w) / 2, y: t.c.y - (now.h - was.h) / 2 });
  return next.at;
}

/** What the menu offers for the table `id`: its only row, and its only column, are not deleted. */
export function tableRowsAndColumns(store: EditorStore, id: number): { change: TableChange; name: string }[] {
  const text = store.getState().captions.find((c) => c.id === id)?.text ?? "";
  const rows = cellsOf(text);
  return CHANGES.filter(([w]) => (w === "deleteRow" ? rows.length > 1 : w === "deleteColumn" ? rows.some((r) => r.length > 1) : true)).map(([change, name]) => ({ change, name }));
}
