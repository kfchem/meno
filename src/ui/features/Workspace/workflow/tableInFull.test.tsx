import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { readTable, type Table } from "../../../../lib/table";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { readAsTable } from "./entries";
import { cellCopied, cellText, decimalsInFull, headOf, tableCopied } from "./tableText";
import ValueTableBody from "./ValueTableBody";

// Vitest runs in Node, with no page to mount on: the server's renderer draws
// the table, and what it shows is read off that.

/** A table of `rows` rows and `columns` columns, each cell its row and its column: "r3c5" is 3.5. */
const grid = (rows: number, columns: number) =>
  readTable([Array.from({ length: columns }, (_, j) => `c${j + 1}`), ...Array.from({ length: rows }, (_, i) => Array.from({ length: columns }, (_, j) => String(i + 1 + (j + 1) / 10)))].map((r) => r.join(",")).join("\n"));

/** A workspace whose set holds `table`, and the set's table drawn in full. */
function placed(table: Table) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().placeTable(table, { x: 0, y: 0 }, "numbers.csv");
  const set = store.getState().sets.find((b) => b.id === id)!;
  const html = renderToString(
    <EditorProvider tabId="t" document={doc}>
      <ValueTableBody set={set} table={set.table!} />
    </EditorProvider>,
  );
  const heads = [...html.matchAll(/role="columnheader"[^>]*><button[^>]*>(?:<svg.*?<\/svg>)?<span[^>]*>([^<]*)</g)].map((m) => m[1]);
  const rows = html.split(/<div role="row" aria-rowindex/).slice(1).map((r) => [...r.matchAll(/role="gridcell"[^>]*><span[^>]*>([^<]*)</g)].map((m) => m[1]));
  return { store, set, html, heads, rows };
}

describe("a table a set holds, read in full in the column", () => {
  it("has every column under its name, and every row counted", () => {
    const { html, heads, rows, store, set } = placed(grid(12, 8));
    expect(heads).toEqual(["#", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"]);
    expect(html).toContain("12 rows · 8 columns");
    expect(html).toContain(`aria-rowcount="13"`);
    // (with no room measured, those a little beyond its top are drawn: each whole, its last column with it)
    expect(rows[0]).toEqual(["1", "1.1", "1.2", "1.3", "1.4", "1.5", "1.6", "1.7", "1.8"]);
    expect(rows[7]).toEqual(["8", "8.1", "8.2", "8.3", "8.4", "8.5", "8.6", "8.7", "8.8"]);
    // (and the set's menu offers it, and the column keeps it)
    expect(readAsTable(store.getState(), set)).toBe(true);
    store.getState().readSetTable(set.id);
    expect([store.getState().setTableShown, store.getState().textsOpen]).toEqual([set.id, true]);
  });

  it("says what did not read and what was left, and leaves an empty cell where there is no value", () => {
    const table: Table = { ...readTable("name,energy (kcal/mol)\na,1.5\nb,n/a\nc,2\n"), left: [{ column: "charges", why: "a list, not a column" }] };
    const { html, rows } = placed(table);
    expect(html).toContain("1 not read · 1 not a column");
    expect(html).toContain("charges: a list, not a column");
    expect(rows).toEqual([
      ["1", "a", "1.50"],
      ["2", "b", ""],
      ["3", "c", "2.00"],
    ]);
  });
});

describe("how a table's cells are written", () => {
  it("writes a number as Meno does - one count of decimals for a column, an energy in hartrees with six - and a head with its unit as chemists write it", () => {
    const eh = { name: "E", kind: "number", unit: "Eh" } as const;
    const plain = { name: "x", kind: "number", unit: "none" } as const;
    expect([decimalsInFull(eh, [-76.4]), decimalsInFull(plain, [1, 2.25, 0.5]), decimalsInFull({ ...plain, unit: "kcal/mol" }, [1])]).toEqual([6, 2, 2]);
    expect([cellText(-76.4, 6), cellText(null), cellText(true), cellText("a")]).toEqual(["−76.400000", "", "true", "a"]);
    expect([headOf({ ...plain, unit: "cm-1", label: "Frequency" }), headOf(plain), headOf(eh)]).toEqual(["Frequency (cm⁻¹)", "x", "E (Eh)"]);
  });

  it("copies its heads and its rows a tab apart - a number in full, its minus a hyphen, a text's own tabs and lines no break of a cell", () => {
    expect([cellCopied(-76.12345678), cellCopied(0.1 + 0.2), cellCopied(0.00001234), cellCopied(null), cellCopied(false)]).toEqual(["-76.12345678", "0.3", "0.00001234", "", "false"]);
    expect(tableCopied(["#", "Name"], [["1", "two\tparts\nof it"], ["2", ""]])).toBe("#\tName\n1\ttwo parts of it\n2\t");
  });
});
