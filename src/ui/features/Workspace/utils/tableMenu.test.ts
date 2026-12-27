import { describe, expect, it } from "vitest";
import { wordsFontPx, wordsLabelSet, wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { styleOf } from "../../../../lib/chem/style";
import { tableLaid, tablePlaces, type WordsGrid } from "../../../../lib/chem/tableWords";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { tableChoice } from "../menuChoices";
import { connectStoreToDocument, createEditorStore } from "../store";
import { changeTable, tableCellAt, tableHeading, tableRowsAndColumns } from "./tableMenu";

// A table's rows and columns from its menu, at the cell right-clicked (docs/EDITOR-2D.md, *A table*).

function page(text = "a\tb\nc\td") {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addCaption(text, 5, -3, undefined, undefined, undefined, undefined, { grid: {} });
  const opts = editorLayoutOptions(styleOf(store.getState().docStyle));
  const table = () => store.getState().captions.find((c) => c.id === id)!;
  const reach = () => wordsSet(table(), opts, labelSetOf(opts));
  const corner = () => [table().x - reach().halfW, table().y + reach().halfH];
  const cells = () => tablePlaces({ ...table(), grid: table().grid! }, wordsFontPx(table(), opts), wordsLabelSet(table(), labelSetOf(opts)), { x: corner()[0], y: corner()[1] }).cells!;
  return { doc, store, id, table, corner, cells };
}

/** Which lines a table is drawn with. */
const tablePlacesRules = (c: { text: string; grid?: WordsGrid }) => tableLaid({ text: c.text, grid: c.grid! }, 10).rules.map((r) => r.key);

describe("a table's menu", () => {
  it("knows the cell right-clicked", () => {
    const p = page();
    for (const c of p.cells()) expect(tableCellAt(p.store, p.id, { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 })).toEqual({ row: c.row, column: c.column });
  });

  it("puts in and takes away, each one step, the top left corner where it was; undone, the table is as it was", () => {
    const p = page();
    const [was, corner, steps] = [p.table(), p.corner(), p.doc.history().undoDepth];
    const at = changeTable(p.store, p.id, "rowBelow", { row: 1, column: 1 });
    expect(at).toEqual({ row: 1, column: 1 });
    changeTable(p.store, p.id, "columnRight", at);
    expect(p.table().text).toBe("a\tb\t\nc\td\t\n\t\t");
    expect(p.doc.history().undoDepth - steps).toBe(2);
    p.corner().forEach((v, i) => expect(v).toBeCloseTo(corner[i], 9));
    p.doc.undo();
    p.doc.undo();
    expect(p.table()).toEqual(was);
  });

  it("makes the first row a heading, a line under it, and takes that back, each one step, nothing moved", () => {
    const p = page("10\t20\n1\t2\n3\t4");
    const rules = () => tablePlacesRules(p.table());
    const [corner, steps] = [p.corner(), p.doc.history().undoDepth];
    expect([tableHeading(p.store, p.id)!.name, rules()]).toEqual(["No heading", ["row-0", "row-1", "foot"]]);
    tableHeading(p.store, p.id)!.run();
    expect([tableHeading(p.store, p.id)!.name, rules()]).toEqual(["First row as heading", ["row-0", "foot"]]);
    tableHeading(p.store, p.id)!.run();
    expect([p.table().grid, rules()]).toEqual([{}, ["row-0", "row-1", "foot"]]);
    expect(p.doc.history().undoDepth - steps).toBe(2);
    p.corner().forEach((v, i) => expect(v).toBeCloseTo(corner[i], 9));
    p.doc.undo();
    expect(p.table().grid).toEqual({ head: 0 });
    // (two rows of heading, a row put in above the first: both taken back)
    p.store.getState().updateCaption(p.id, { grid: { head: 2 } });
    tableHeading(p.store, p.id)!.run();
    expect(p.table().grid).toEqual({ head: 0 });
  });

  it("offers no heading where none would be seen: one row alone, lines round every cell, none", () => {
    expect(tableHeading(page("a\tb").store, 1)).toBeNull();
    const p = page();
    for (const lines of ["all", "none"] as const) {
      p.store.getState().updateCaption(p.id, { grid: { lines } });
      expect(tableHeading(p.store, p.id)).toBeNull();
    }
    p.store.getState().updateCaption(p.id, { grid: { lines: "three", head: 0 } });
    expect(tableHeading(p.store, p.id)!.name).toBe("First row as heading");
  });

  it("offers all six in one row, but not the only row's going, nor the only column's", () => {
    const names = (text: string) => tableRowsAndColumns(page(text).store, 1).map((c) => c.name);
    expect(names("a\tb\nc\td")).toEqual(["Row above", "Row below", "Column left", "Column right", "Delete row", "Delete column"]);
    expect(names("a\tb")).not.toContain("Delete row");
    expect(names("a\nb")).not.toContain("Delete column");
    expect(tableChoice([{ name: "Row above", run: () => undefined }])).toMatchObject({ name: "Table", now: "", options: [{ name: "Row above", on: false }] });
  });
});
