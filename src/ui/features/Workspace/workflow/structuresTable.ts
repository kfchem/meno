/**
 * Structures drawn seen as a table (docs/WORKFLOWS.md, *A structures set
 * as a table*): one row for each structure a set holds - those on the page
 * and those it holds off it, all of them, in the step's order - each read
 * by its record (entries `drawnAsEntry`), as a Filter reads it. It takes
 * in neither flow nor run, so that both can take it in (Chart); a set's
 * structures, as a step after it takes them, are run's (`setStructures`,
 * `setStructuresTable`).
 */
import { moleculesAsTable, WHAT_COLUMN, type Cell, type ConstitutionOf, type Table, type TableColumn } from "../../../../lib/table";
import { drawnWritten } from "../chem/drawnSmiles";
import { BEFORE_THE_EDIT, drawnAsEntry, FINISHED, recordNumber, recordWhy, STATE_FINISHED, type DrawnEntry } from "./entries";
import type { Property } from "../../../../lib/entry";

/** The column of each structure's SMILES as the step that made it gave it, its stereo with it - none where none did. */
export const SMILES_RECORD_COLUMN = "SMILES (record)";
/** The column of each structure's SMILES as Meno writes it from the drawing (`drawnSmiles`): its centres' and double bonds' configurations with it, as the drawing says them. */
export const SMILES_DRAWING_COLUMN = "SMILES (drawing)";
/** The column that says where a structure's drawing carries stereo that its SMILES from the drawing does not write, where any does. */
export const STEREO_COLUMN = "stereo in the drawing";
/** The column of why a structure has no SMILES from its drawing, where one has none: a repeat unit whose count is not stated, or that cannot be written out (chem/repeatUnits). */
export const NO_SMILES_COLUMN = "why no SMILES";
/** What the stereo column says there: so that two enantiomers never read the same without it. */
export const STEREO_NOT_WRITTEN = "stereo drawn, not written here";
/** The column of why a structure was set aside, where any was. */
export const ASIDE_COLUMN = "set aside";
/** Meno's own column of each structure's state: "finished", "failed: <why>", or edited since its properties were given. */
export const STATE_COLUMN = "state";
/** What a structure edited since its record's properties were given is, in its state: they were not of it as it is. */
export const EDITED_SINCE = `edited since: ${BEFORE_THE_EDIT}`;
/** The property a step gives a structure's SMILES under, as it gave it (*Generate*, *Stereoisomers*). */
const SMILES_PROPERTY = "smiles";

/** Whether a cell holds no value: none at all, or a value not worked out or not applicable (`notGiven`) - last in a sort, either way. */
export const noValue = (c: Cell) => c == null || (typeof c === "string" && /^not (worked out|applicable): /.test(c));

/**
 * The rows of a table in the order a column sorts them: the values in
 * order, up or `down` - numbers as numbers, text as a reader sorts it -
 * and those with no value (`noValue`) after them, either way, in the
 * table's order; rows alike in the table's order too.
 */
export function sortedRows(table: Pick<Table, "rows">, column: number, down: boolean): number[] {
  const order = (a: Cell, b: Cell) => (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "en", { numeric: true }));
  return table.rows
    .map((r, k) => ({ v: r[column], k }))
    .sort((x, y) => {
      const nx = noValue(x.v), ny = noValue(y.v);
      if (nx || ny) return nx === ny ? x.k - y.k : nx ? 1 : -1;
      return (down ? -1 : 1) * order(x.v, y.v) || x.k - y.k;
    })
    .map((x) => x.k);
}

/** A value a step was to give and did not, as its cell says it: "not worked out: <why>" - never blank, never a number. */
function notGiven(p: Property | undefined): string | null {
  const st = p?.status;
  if (!st || st === "computed") return null;
  return "failed" in st ? `not worked out: ${st.failed}` : `not applicable: ${st.notApplicable}`;
}

/** The column that says which structure a row is, as a number (`structuresAsTable`): what a chart takes across, by default, to plot a value for each structure. */
export const STRUCTURE_COLUMN = "structure";

/**
 * Structures drawn as a table - Chart's too, where it takes them: a row
 * for each, in their order. Its columns: the row's id (`idOf`); what it is
 * ("structure 3 of 120"); its SMILES as the step that made it gave it,
 * where any did (`SMILES (record)`), and as Meno writes it from the
 * drawing, its stereo with it (`drawnSmiles`) - the two never mixed in
 * one column - and, where its drawing carries stereo that it does not
 * write (`drawnStereo`), that it does, so that two isomers never read
 * alike unsaid;
 * its state - "finished", "failed: <why>", or edited since its properties
 * were given (`EDITED_SINCE`), or read otherwise since they were (entries
 * `readSinceSaid`), never finished then; why it was set aside, where any
 * was; then each property its record holds, under its own name,
 * a number's with its unit - the values of the one it was made from as
 * named (`made_from.nll`). A value worked out on the structure is shown as
 * it is, whatever its state; one a step was to give and did not says so in
 * its cell ("not worked out: <why>"), a column of its own where no row has
 * it worked out - never blank, never a number (a chart takes a failed row
 * as no result). A property no column can hold, or one with no value, is
 * said in `left`, as for molecules (lib/table `moleculesAsTable`).
 */
export function structuresAsTable(entries: readonly DrawnEntry[], idOf: (k: number) => string = (k) => `structure:${k + 1}`, constitutionOf?: ConstitutionOf): Table {
  const n = entries.length;
  const read = entries.map((e, k) => drawnAsEntry(e, idOf(k)));
  const seen = moleculesAsTable(
    read.map((entry) => {
      // (its SMILES and state columns of their own: not again among the record's)
      const { [SMILES_PROPERTY]: _smiles, [STATE_COLUMN]: _state, ...properties } = entry.properties;
      return { ...entry, properties };
    }),
    constitutionOf,
  );
  // (moleculesAsTable's own first three - id, constitution, configuration - are of a molecule's atoms, which an entry read
  //  by its record has none of: its id kept, its SMILES and state in their place)
  // (a value its record holds by the name of Meno's own column, `structure`, said apart: "structure (record)", as the SMILES are)
  const own = seen.columns.slice(3).map((c) => (c.name === STRUCTURE_COLUMN ? { ...c, name: `${STRUCTURE_COLUMN} (record)` } : c));
  const ownRows = seen.rows.map((r) => r.slice(3));
  // (a value not worked out, in its cell: in its column, the first of its ways where it has several, or one of its own)
  const notWorked = new Map<string, (string | null)[]>();
  read.forEach((entry, k) => {
    for (const [name, p] of Object.entries(entry.properties)) {
      const said = name === SMILES_PROPERTY || name === STATE_COLUMN ? null : notGiven(p);
      if (said == null) continue;
      const cells = notWorked.get(name) ?? Array<string | null>(n).fill(null);
      cells[k] = said;
      notWorked.set(name, cells);
    }
  });
  const extra: TableColumn[] = [];
  for (const [name, cells] of notWorked) {
    const at = own.findIndex((c) => c.name === name || c.name.startsWith(`${name} \u00b7 `));
    if (at >= 0) cells.forEach((c, k) => c != null && (ownRows[k][at] = c));
    else {
      extra.push({ name, kind: "text" });
      ownRows.forEach((r, k) => r.push(cells[k]));
    }
  }
  const left = seen.left.filter((l) => !notWorked.has(l.column) || !/not worked out/.test(l.why));
  const recorded = entries.map((e) => {
    const v = e.record?.properties?.[SMILES_PROPERTY]?.value;
    return typeof v === "string" && v ? v : null;
  });
  const aside = entries.map((e) => recordWhy(e.record));
  const fromDrawing = entries.map((e) => drawnWritten(e.drawn));
  const stereo = fromDrawing.map((w) => w.left);
  const anyStereo = stereo.some(Boolean);
  const anyWithout = fromDrawing.some((w) => w.why);
  const anyRecorded = recorded.some((s) => s != null);
  const anyAside = aside.some((w) => w != null);
  // (which structure each row is, as a number a chart can take across: the number its record carries where every one
  //  carries one - an Enumerate's - else its place from 1; never a place beside numbers)
  const numbered = entries.length > 0 && entries.every((e) => recordNumber(e.record) != null);
  const columns: TableColumn[] = [
    seen.columns[0],
    { name: STRUCTURE_COLUMN, kind: "number", unit: "none" },
    { name: WHAT_COLUMN, kind: "text" },
    ...(anyRecorded ? [{ name: SMILES_RECORD_COLUMN, kind: "text" } as const] : []),
    { name: SMILES_DRAWING_COLUMN, kind: "text" },
    ...(anyWithout ? [{ name: NO_SMILES_COLUMN, kind: "text" } as const] : []),
    ...(anyStereo ? [{ name: STEREO_COLUMN, kind: "text" } as const] : []),
    { name: STATE_COLUMN, kind: "text" },
    ...(anyAside ? [{ name: ASIDE_COLUMN, kind: "text" } as const] : []),
    ...own,
    ...extra,
  ];
  const rows = entries.map((e, k): Cell[] => [
    seen.rows[k][0],
    numbered ? recordNumber(e.record)! : k + 1,
    `structure ${k + 1} of ${n}`,
    ...(anyRecorded ? [recorded[k]] : []),
    fromDrawing[k].why ? null : fromDrawing[k].smiles,
    ...(anyWithout ? [fromDrawing[k].why ?? null] : []),
    ...(anyStereo ? [stereo[k] ? STEREO_NOT_WRITTEN : null] : []),
    e.record?.stale === BEFORE_THE_EDIT ? EDITED_SINCE : String(read[k].properties[STATE_COLUMN]?.value ?? ""),
    ...(anyAside ? [aside[k] ?? null] : []),
    ...ownRows[k],
  ]);
  return { ...seen, columns, rows, left };
}

/**
 * `structuresAsTable`'s table as it is read in the column, with what tells something there alone: no state of a structure that has none to
 * tell - finished, though no step says so (`told`) -, no column of states where no row has one, and which structure a row is only where that
 * is not its place, which the first column of the table gives. What takes the table whole - a chart - has both.
 */
export function structuresTableSeen(table: Table, told: (k: number) => boolean): Table {
  const state = table.columns.findIndex((c) => c.name === STATE_COLUMN);
  const which = table.columns.findIndex((c) => c.name === STRUCTURE_COLUMN);
  const rows = table.rows.map((r, k) => r.map((cell, i) => (i === state && cell === FINISHED && !told(k) ? null : cell)));
  const shown = (i: number) => (i === state ? rows.some((r) => r[i] != null) : i !== which || rows.some((r, k) => r[i] !== k + 1));
  return { ...table, columns: table.columns.filter((_, i) => shown(i)), rows: rows.map((r) => r.filter((_, i) => shown(i))) };
}

/** How many unfinished rows a refusal names, before it says how many more (`notFinishedRows`). */
const NAMED = 5;

/**
 * Structures seen as a table (`structuresAsTable`) that are no results to
 * stand on, said as a chart refuses them - as molecules' are (meno
 * `notResults`): each row whose state is not finished - failed, or edited
 * since its values were given (`EDITED_SINCE`) - by what it is ("structure
 * 3 of 120") and its state, the first few by name and how many more; one
 * of those its set holds off the page (from row `shown` on) said to be, and
 * where to see it. Null where every row is finished. One set aside is a
 * result still: its state is finished, and it stands. A table that says no
 * state is refused whole: whether its rows are results cannot be told.
 */
export function notFinishedRows(table: Pick<Table, "columns" | "rows">, shown = Infinity): string | null {
  const state = table.columns.findIndex((c) => c.name === STATE_COLUMN);
  const what = table.columns.findIndex((c) => c.name === WHAT_COLUMN);
  if (state < 0) return "Its structures say no state: whether each is a result to stand on cannot be told";
  const bad = table.rows.flatMap((r, k) =>
    r[state] === FINISHED ? [] : [`${what >= 0 ? r[what] : `row ${k + 1}`}${k >= shown ? " (off the page; open the set as a table to see it)" : ""} ${r[state]}`],
  );
  if (!bad.length) return null;
  const named = bad.slice(0, NAMED).join("; ") + (bad.length > NAMED ? `; and ${bad.length - NAMED} more` : "");
  return `Not every structure is a result to stand on: ${named} - take ${bad.length === 1 ? "it" : "them"} out first (a Filter on "${STATE_FINISHED}")`;
}
