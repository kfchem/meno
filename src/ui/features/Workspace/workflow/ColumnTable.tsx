import { memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { writeClipboard } from "../../../../lib/clipboard";
import type { Cell } from "../../../../lib/table";
import { DURATION } from "../../../theme/motion";
import { chooseRows, sortedBy } from "./setTable";
import SortChevron from "./SortChevron";
import { ColumnsNeed, columnsWide } from "./columnsNeed";
import { cellCopied, tableCopied } from "./tableText";
import { useRowsGo } from "./rowsGo";

/** How tall a row is, in px: the column's text, one line. */
export const ROW_PX = 24;
/** How many rows are drawn beyond those in view, each way: none blank as it scrolls. */
const BEYOND = 8;

/** A column of a table read in full: what it is called, how wide it is, and its value and words in a row. */
export type ShownColumn<R> = {
  /** Its own among the table's columns. */
  key: string;
  /** Its head: its name, with its unit. */
  name: string;
  /** Said where the pointer rests on its name. */
  title: string;
  /** The same in every row, each a grid of its own. */
  width: string;
  /** A number, set to the right. */
  numeric?: boolean;
  /** What is said about a row rather than of it - why it failed, what worked its energy out: in grey. */
  quiet?: boolean;
  /** Its value, by which it is sorted: none, last either way. */
  value: (row: R) => Cell;
  /** As the row shows it. */
  text: (row: R) => string;
  /** As it is copied, where that is not its value in full (`cellCopied`). */
  copied?: (row: R) => string;
};

/** The first column of every table: a row's place, which it opens sorted by. */
const PLACE = "#";

/** A cell as it is copied: as its column says, else its value in full. */
const copiedOf = <R,>(c: ShownColumn<R>, row: R) => (c.copied ? c.copied(row) : cellCopied(c.value(row)));

/** What a cell says where the pointer rests on it: a text whole, which its room may cut; a number in full, where it is shown with fewer decimals than it has. */
function tipOf<R>(c: ShownColumn<R>, row: R): string | undefined {
  const shown = c.text(row);
  if (!c.numeric || !shown) return shown || undefined;
  const full = copiedOf(c, row);
  return Number(full) === Number(shown.replace("\u2212", "-")) ? undefined : full;
}

/** A row's cells: drawn again only for another row or other columns, not as the row moves or is chosen. */
const Cells = memo(function Cells<R>({ columns, row }: { columns: readonly ShownColumn<R>[]; row: R }) {
  return columns.map((c) => (
    <div key={c.key} role="gridcell" className={clsx("min-w-0 px-2 flex items-center", c.numeric && "justify-end", c.quiet && "text-gh-gray")}>
      <span className="truncate" title={tipOf(c, row)}>
        {c.text(row)}
      </span>
    </div>
  ));
}) as <R>(p: { columns: readonly ShownColumn<R>[]; row: R }) => ReactNode;

/**
 * A table read in full in the column (docs/WORKFLOWS.md, *Tables*): every
 * row and every column - as many rows as there are, drawn only where they
 * are seen; more columns than its width to its right, a fade at its edge
 * saying so. Sorted by any column, its name pressed, once up and again
 * down. Rows are chosen as in a list - a click, ⌘ or Ctrl with it to add
 * or take one, Shift to take those between - and *Copy* puts those chosen,
 * or all, on the clipboard as a table with its heads, in the order shown.
 */
export default function ColumnTable<R extends { at: number }>(p: {
  /** What it is called: its set's name. */
  name: string;
  rows: readonly R[];
  columns: readonly ShownColumn<R>[];
  /** What it holds, said over it while no row is chosen: "12 rows · 8 columns" - and more of it on hover, where there is. */
  said: string;
  tip?: string;
  /** What a row's number is, said where the pointer rests on "#". */
  place: string;
  /** Said after it, rows chosen or not. */
  note?: string;
  /** What its rows are of: once it changes, none is chosen of what it was. */
  of: unknown;
  /** What can be done with the rows chosen besides copying them. */
  actions?: (chosen: ReadonlySet<number>) => ReactNode;
}) {
  const { rows } = p;
  const columns = useMemo(
    (): ShownColumn<R>[] => [{ key: PLACE, name: PLACE, title: p.place, width: "48px", numeric: true, quiet: true, value: (r) => r.at + 1, text: (r) => String(r.at + 1) }, ...p.columns],
    [p.columns, p.place],
  );
  const [sort, setSort] = useState({ key: PLACE, down: false });
  const by = columns.find((c) => c.key === sort.key) ?? columns[0];
  const sorted = useMemo(() => (by.key === PLACE && !sort.down ? rows : sortedBy(rows, by.value, sort.down)), [rows, by, sort.down]);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const anchor = useRef<number | null>(null);
  useEffect(() => {
    setChosen(new Set());
    anchor.current = null;
  }, [p.of]);
  // (why a copy failed; one made says nothing)
  const [failed, setFailed] = useState<string | null>(null);
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  const [view, setView] = useState({ top: 0, height: 0, more: false });
  // (where it is now, and whether more columns lie to its right than are seen: a fade there says so)
  const look = (el: HTMLDivElement) => setView({ top: el.scrollTop, height: el.clientHeight, more: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 });
  useEffect(() => {
    if (!body) return;
    const seen = new ResizeObserver(() => look(body));
    seen.observe(body);
    if (body.firstElementChild) seen.observe(body.firstElementChild);
    look(body);
    return () => seen.disconnect();
  }, [body]);
  // (the rows in view, under the row of names)
  const first = Math.max(0, Math.floor(view.top / ROW_PX) - 1 - BEYOND);
  const last = Math.min(sorted.length, Math.ceil((view.top + view.height) / ROW_PX) + BEYOND);
  // (sorted anew, they go to their places: workflow/rowsGo - seen under the row of names, which is as high as one of them)
  const list = useRef<HTMLDivElement | null>(null);
  const { drawn, setOff } = useRowsGo({ list, rows, sorted, first, last, seen: { top: view.top, height: view.height - ROW_PX }, high: ROW_PX });
  const grid = columns.map((c) => c.width).join(" ");
  const names = useRef<HTMLDivElement | null>(null);
  const need = useContext(ColumnsNeed);
  useLayoutEffect(() => {
    if (names.current) need?.(columnsWide(names.current));
  }, [need, grid]);
  const n = rows.length;

  const choose = (row: R, e: React.MouseEvent) => {
    const next = chooseRows(sorted, chosen, anchor.current, row.at, { add: e.metaKey || e.ctrlKey, range: e.shiftKey });
    anchor.current = next.anchor;
    setChosen(next.chosen);
  };

  const copy = () => {
    const of = chosen.size ? sorted.filter((r) => chosen.has(r.at)) : sorted;
    const text = tableCopied(
      columns.map((c) => c.name),
      of.map((r) => columns.map((c) => copiedOf(c, r))),
    );
    void writeClipboard([{ flavor: "text", text }]).then(
      () => setFailed(null),
      (e: unknown) => setFailed(`Copy failed: ${e instanceof Error ? e.message : String(e)}`),
    );
  };

  return (
    <div className="absolute inset-0 flex flex-col bg-white text-xs text-gh-black">
      <div className="h-9 shrink-0 flex items-center gap-2 px-3 border-b border-gh-line">
        <span className="flex-1 min-w-0 truncate text-gh-gray" title={p.tip || p.name}>
          {chosen.size ? `${chosen.size.toLocaleString("en-US")} of ${n.toLocaleString("en-US")} chosen` : p.said}
          {p.note ? ` · ${p.note}` : ""}
        </span>
        {failed && <span className="shrink-0 text-gh-gray">{failed}</span>}
        <button onClick={copy} disabled={!n} title="The rows chosen - or all - with the columns' names, as text" className="h-7 shrink-0 rounded-md px-2 transition-colors duration-150 ease-meno enabled:hover:bg-gh-base disabled:text-gh-gray">
          {chosen.size ? "Copy" : "Copy all"}
        </button>
        {p.actions?.(chosen)}
      </div>
      <div className="relative flex-1 min-h-0">
        {/* (one scroll for its names and its rows: they stay in line as it goes sideways, its names at the top as it goes down) */}
        <div ref={setBody} onScroll={(e) => look(e.currentTarget)} className="absolute inset-0 overflow-auto">
          <div role="grid" aria-label={p.name} aria-rowcount={n + 1} className="w-max min-w-full">
            <div ref={names} role="row" className="sticky top-0 z-10 grid pr-3 bg-white border-b border-gh-line text-gh-gray" style={{ gridTemplateColumns: grid, height: ROW_PX }}>
              {columns.map((c) => {
                const on = c.key === by.key;
                return (
                  <div key={c.key} role="columnheader" aria-sort={on ? (sort.down ? "descending" : "ascending") : "none"} className="min-w-0">
                    <button
                      title={c.title}
                      onClick={() => {
                        setOff();
                        setSort({ key: c.key, down: on && !sort.down });
                      }}
                      className={clsx("w-full h-full px-2 flex items-center gap-0.5 whitespace-nowrap hover:text-gh-black transition-colors duration-150 ease-meno", c.numeric && "justify-end", on && "text-gh-black")}
                    >
                      {/* (its room kept whether or not it is sorted by, so that its name does not move as the sort comes and goes - left
                          of a name set to the right, which then ends where its numbers do) */}
                      {c.numeric && <SortChevron sorted={on} down={sort.down} />}
                      <span className="truncate">{c.name}</span>
                      {!c.numeric && <SortChevron sorted={on} down={sort.down} />}
                    </button>
                  </div>
                );
              })}
            </div>
            <div ref={list} className="relative" style={{ height: sorted.length * ROW_PX }}>
              {drawn.map(({ row: r, index }) => (
                <div
                  key={r.at}
                  role="row"
                  aria-rowindex={index + 2}
                  aria-selected={chosen.has(r.at)}
                  onClick={(e) => choose(r, e)}
                  // (on the table's white, so that one going over another covers it; its colour comes and goes as a highlight does)
                  // (rows chosen one under another are one area: its outer corners round, none between them)
                  className={clsx(
                    "absolute inset-x-0 grid pr-3 tabular-nums cursor-default select-none transition-[background-color,border-radius] motion-reduce:transition-none",
                    chosen.has(r.at) ? "bg-gh-base ease-meno" : "bg-white ease-meno-leave hover:bg-gh-base/60 hover:ease-meno",
                    !(chosen.has(r.at) && index > 0 && chosen.has(sorted[index - 1].at)) && "rounded-t-md",
                    !(chosen.has(r.at) && index + 1 < sorted.length && chosen.has(sorted[index + 1].at)) && "rounded-b-md",
                  )}
                  style={{ gridTemplateColumns: grid, height: ROW_PX, top: index * ROW_PX, transitionDuration: `${DURATION.quick * 1000}ms` }}
                >
                  <Cells columns={columns} row={r} />
                </div>
              ))}
            </div>
          </div>
        </div>
        {/* (more columns to its right than are seen: a fade at its edge, gone once it is scrolled to the end) */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-white to-transparent transition-opacity ease-meno"
          style={{ opacity: view.more ? 1 : 0, transitionDuration: `${DURATION.quick * 1000}ms` }}
        />
      </div>
    </div>
  );
}
