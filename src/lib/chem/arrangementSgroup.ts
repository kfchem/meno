/**
 * "Which donors are next to each other is not given", in a MOL, SD or RXN file. A drawing has to put a metal's donors somewhere, and where
 * nobody gave their arrangement Meno marks it so; a file has no field for that ("CTfile Formats", the atom block), and read back its lines
 * alone would state the isomer they happen to show. So it is written as a data Sgroup on the centre - its field named
 * `ARRANGEMENT_FIELD`, its data the words "not given" - and read back as the mark. A reader that knows nothing of the field keeps the
 * words as data on that atom.
 *
 * Pure: no DOM, no Tauri, no network.
 */
import type { SgroupMark } from "./molecule";

/** The data field what is known of a centre's arrangement is written under. */
export const ARRANGEMENT_FIELD = "MENO_ARRANGEMENT";
const NOT_GIVEN = "not given";

/** What the data Sgroup of a centre whose arrangement is not given holds. */
export const NOT_GIVEN_FIELD: NonNullable<SgroupMark["field"]> = { name: ARRANGEMENT_FIELD, data: [NOT_GIVEN] };

/** Whether a data Sgroup, or the mark of one on an atom, is the words "not given" under `ARRANGEMENT_FIELD`. */
export const saysNotGiven = (g: { type: string; field?: { name: string; data: readonly string[] } }): boolean =>
  g.type === "DAT" && g.field?.name.trim() === ARRANGEMENT_FIELD && g.field.data.join("").trim() === NOT_GIVEN;
