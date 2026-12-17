import type { ChoiceSet } from "./MenuChoice";
import { optionsRead, type CleanUpField, type CleanUpOptions, type CleanUpRow } from "../../../lib/chem/cleanUpOptions";

// *Clean up with options*'s rows and what one run of it asks (CleanUpWithOptions), from the one table (lib/chem/cleanUpOptions).

/** What has been picked on the screen while it is open, by option: an option not picked stands at its first choice. */
export type Picks = Partial<Record<CleanUpField, string>>;

/** The record one run of the screen asks for: its picks read as a conversation's options are (lib/chem/cleanUpOptions `optionsRead`). */
export function askedOf(picks: Picks): CleanUpOptions {
  const read = optionsRead(picks);
  // (the screen picks only what the table offers: never refused)
  if (!read.ok) throw new Error(read.why);
  return read.options;
}

/** One option's row on the screen: its name, the choice it stands at, and its choices - one picked, recorded, and nothing moved. */
export function rowSet(row: CleanUpRow, picks: Picks, pick: (field: CleanUpField, value: string) => void): ChoiceSet {
  const now = picks[row.field] ?? row.choices[0].value;
  return {
    name: row.name,
    now: row.choices.find((c) => c.value === now)!.name,
    options: row.choices.map((c) => ({ name: c.name, on: c.value === now, pick: () => pick(row.field, c.value) })),
  };
}
