/**
 * How wide a table read in full in the column is (./ColumnTable), told to
 * the column that shows it (../TextColumn), which opens as wide.
 */
import { createContext } from "react";

/** Told how wide a table's columns are, all of them, in CSS pixels, before it is first painted. */
export const ColumnsNeed = createContext<((px: number) => void) | null>(null);

/** The room right of a row's last cell, in px (its `pr-3`). */
const ROW_END_PX = 12;
/** How wide a table's columns are together, from its row of names as it is laid out: each is as wide as it is made, whatever room there is. */
export const columnsWide = (names: { children: ArrayLike<unknown> }) => Array.from(names.children).reduce<number>((w, c) => w + (c as HTMLElement).offsetWidth, ROW_END_PX);
