/** The one reader of the tables (./text): each is read when it is first asked for, and once. */
import { AROMATIC } from "./text/aromatic";
import { HYDROGENS } from "./text/hydrogens";
import { INCREMENTS } from "./text/increments";
import { LEVELS } from "./text/levels";
import { PARTIAL_INCREMENTS } from "./text/partialIncrements";
import { PROPERTIES } from "./text/properties";
import { SYMBOLS } from "./text/symbols";

/** A table's rows, each its words. */
export const rows = (text: string): string[][] => text.split(",").map((r) => r.split(" "));
/** A table's rows, each its numbers. */
export const numbers = (text: string): number[][] => rows(text).map((r) => r.map(Number));

export function once<T>(make: () => T): () => T {
  let made: { of: T } | undefined;
  return () => (made ??= { of: make() }).of;
}

/** The numeric type of each symbolic one. */
export const numericTypes = once(() => new Map(rows(SYMBOLS).map(([name, n]) => [name, Number(n)])));

/** The type of a hydrogen on an atom of each symbolic type. */
export const hydrogenTypes = once(() => new Map(rows(HYDROGENS).map(([on, h]) => [on, h])));

/** What a type becomes in an aromatic ring: of `size`, at `place` in a ring of five (0 in one of six). Two more columns, for a ring that is an imidazolium's or an anion's, say what `was` says already. */
export type AromaticRow = { was: string; is: string; number: number; size: number; place: number };
export const aromaticTypes = once(() =>
  rows(AROMATIC).map(([was, is, number, size, place]): AromaticRow => ({ was, is, number: +number, size: +size, place: +place })),
);

/** What a numeric type is: its element's number, neighbours, valence (34: three or four), whether it has a pi lone pair, 2 or 3 for a multiple bond and 1 for a part of one, and three yes or no. */
export type Properties = { element: number; neighbours: number; valence: number; piPair: boolean; multiple: number; aromatic: boolean; linear: boolean; betweenMultiple: boolean };
export const properties = once(
  () =>
    new Map(
      numbers(PROPERTIES).map(([type, element, neighbours, valence, pair, multiple, aromatic, linear, between]): [number, Properties] => [
        type,
        { element, neighbours, valence, piPair: !!pair, multiple, aromatic: !!aromatic, linear: !!linear, betweenMultiple: !!between },
      ]),
    ),
);

/** A numeric type and what stands for it at each further level of a look-up that has not found it: levels 1 to 5. */
export const levels = once(() => new Map(numbers(LEVELS).map((r) => [r[0], r])));

/** What a bond of `kind` between types `from` and `to` gives the atom of type `to` (e); undefined where none is listed. */
export const increment = (kind: number, from: number, to: number): number | undefined => {
  const listed = increments().get(`${kind} ${Math.min(from, to)} ${Math.max(from, to)}`);
  return listed === undefined ? undefined : from <= to ? listed : -listed;
};
const increments = once(() => new Map(numbers(INCREMENTS).map(([kind, a, b, by]) => [`${kind} ${a} ${b}`, by])));

/** A type's part of an increment that is not listed, and how much of its formal charge it gives each neighbour. */
export const partialIncrements = once(() => new Map(numbers(PARTIAL_INCREMENTS).map(([type, part, given]) => [type, { part, given }])));
