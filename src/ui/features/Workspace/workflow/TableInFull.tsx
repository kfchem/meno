import { useMemo } from "react";
import type { Table, TableColumn } from "../../../../lib/table";
import { howOf } from "../../../../lib/chart";
import ColumnTable, { type ShownColumn } from "./ColumnTable";
import { noValue } from "./structuresTable";
import { cellText, decimalsInFull, headOf, headTitle, numbersWidth, textWidth } from "./tableText";


/**
 * A table (lib/table) read in full in the column: every row and every
 * column, each under its name with its unit; what did not read, or was left,
 * counted over it and said where the pointer rests there (./ColumnTable:
 * sorted, chosen, copied).
 */
export default function TableInFull(p: {
  name: string;
  table: Table;
  /** What its rows are, for how many: "structure" for "12 structures". */
  row: string;
  /** What a row's number is. */
  place: string;
  /** What its rows are of: once it changes, none is chosen of what it was. */
  of: unknown;
  /** Columns not shown, though the table has them. */
  hidden?: (c: TableColumn) => boolean;
  width?: (c: TableColumn) => string | undefined;
}) {
  const { table, hidden, width } = p;
  const rows = useMemo(() => table.rows.map((cells, at) => ({ at, cells })), [table]);
  const columns = useMemo(
    () =>
      table.columns.flatMap((c, i): ShownColumn<(typeof rows)[number]>[] => {
        if (hidden?.(c)) return [];
        const decimals = decimalsInFull(c, table.rows.map((r) => r[i]));
        const how = c.kind === "number" ? howOf(c) : "";
        return [
          {
            key: `${i} ${c.name}`,
            name: headOf(c),
            title: [headTitle(c), how].filter(Boolean).join(" \u00b7 "),
            width: width?.(c) ?? (c.kind === "number" ? numbersWidth(headOf(c)) : textWidth(headOf(c), table.rows.map((r) => cellText(r[i])))),
            numeric: c.kind === "number",
            // (one not worked out says so, and is last whichever way it is sorted, as one with none is - and is copied as it says)
            value: (r) => (noValue(r.cells[i]) ? null : r.cells[i]),
            text: (r) => cellText(r.cells[i], decimals),
            ...(c.kind === "number" ? {} : { copied: (r) => cellText(r.cells[i]) }),
          },
        ];
      }),
    [table, hidden, width],
  );
  const n = rows.length;
  const many = (k: number, one: string) => `${k.toLocaleString("en-US")} ${one}${k === 1 ? "" : "s"}`;
  return (
    <ColumnTable
      name={p.name}
      rows={rows}
      columns={columns}
      place={p.place}
      said={`${many(n, p.row)} \u00b7 ${many(columns.length, "column")}`}
      note={[table.unread.length ? `${table.unread.length} not read` : "", table.left.length ? `${table.left.length} not a column` : ""].filter(Boolean).join(" \u00b7 ")}
      tip={[...table.unread.map((u) => `${u.column ? `${u.column}, ` : ""}row ${u.row}: ${u.why}`), ...table.left.map((l) => `${l.column}: ${l.why}`)].join("\n")}
      of={p.of}
    />
  );
}
