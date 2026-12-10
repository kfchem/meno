/**
 * The order of a PDF's compounds in their table (CompoundSetTableBody,
 * docs/PDF.md, *A PDF's compounds as a set*): by a column, up or down, as
 * the structures table sorts (`sortedRows`) - by number in natural order (2
 * before 10, 4a before 4b before 5), by SMILES as a reader sorts text, by
 * source by page and then by place on the page; rows with nothing in the
 * column after the rest, either way, and rows alike in the set's order.
 * Pure.
 */
import type { CompoundSource } from "../store/types";
import { rowNumberKey, rowPlaceKey } from "../utils/compoundSet";
import { sortedRows } from "./structuresTable";

/** The columns the table can be put in order by: the structure's own column, a picture, is not one. */
export const COMPOUND_COLUMNS = ["number", "smiles", "source"] as const;
export type CompoundColumn = (typeof COMPOUND_COLUMNS)[number];
export type CompoundOrder = { by: CompoundColumn; down: boolean };

/** The order the table opens in: by number, up - the rows as the PDF numbers them. One place to change it. */
export const COMPOUND_ORDER: CompoundOrder = { by: "number", down: false };

/** `rows` (each with its sources and its SMILES) in `order`: their places in `rows`. */
export function compoundOrder(rows: readonly { sources: readonly CompoundSource[]; smiles: string }[], order: CompoundOrder): number[] {
  const cells = rows.map((r) => [rowNumberKey(r.sources), r.smiles || null, rowPlaceKey(r.sources)]);
  return sortedRows({ rows: cells }, COMPOUND_COLUMNS.indexOf(order.by), order.down);
}

/** The order after a column's name is pressed: by it, up - or, already by it, the other way. */
export function orderPressed(was: CompoundOrder, by: CompoundColumn): CompoundOrder {
  return was.by === by ? { by, down: !was.down } : { by, down: false };
}
