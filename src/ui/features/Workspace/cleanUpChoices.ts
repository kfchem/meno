import type { ChoiceSet } from "./MenuChoice";
import { bondGiven, optionsRead, type CleanUpChoice, type CleanUpField, type CleanUpOptions, type CleanUpRow } from "../../../lib/chem/cleanUpOptions";

// *Clean up with options*'s rows and what one run of it asks (CleanUpWithOptions), from the one table (lib/chem/cleanUpOptions).

/**
 * What has been picked on the screen while it is open, by option, as a conversation gives it: an option not picked stands at its first
 * choice; a choice said of a bond, the bond by its name and how it is to lie (lib/chem/cleanUpOptions `bondGiven`).
 */
export type Picks = Partial<Record<CleanUpField, unknown>>;

/** The record one run of the screen asks for: its picks read as a conversation's options are (lib/chem/cleanUpOptions `optionsRead`). */
export function askedOf(picks: Picks): CleanUpOptions {
  const read = optionsRead(picks);
  // (the screen picks only what the table offers: never refused)
  if (!read.ok) throw new Error(read.why);
  return read.options;
}

/** A choice as the screen picks it - a bond's, of the bond the screen is about (`bond`) - or none, where it is a bond's and there is no bond. */
function picked(c: CleanUpChoice, bond: number | undefined): unknown {
  if (!c.bond) return c.value;
  return bond == null ? undefined : bondGiven(bond, c.value);
}

/** Whether `now`, an option's pick, is the choice `c`. */
function isPick(c: CleanUpChoice, now: unknown): boolean {
  return c.bond ? typeof now === "object" && now !== null && (now as { lies?: unknown }).lies === c.value : now === c.value;
}

/**
 * One option's row on the screen: its name, the choice it stands at, and its choices - one picked, recorded, and nothing moved. A choice
 * said of a bond is of `bond`, the bond the screen was opened on, and listed only where there is one.
 */
export function rowSet(row: CleanUpRow, picks: Picks, pick: (field: CleanUpField, value: unknown) => void, bond?: number): ChoiceSet {
  const choices = row.choices.filter((c) => picked(c, bond) !== undefined);
  const now = picks[row.field] ?? choices[0].value;
  const on = choices.find((c) => isPick(c, now)) ?? choices[0];
  return {
    name: row.name,
    now: on.name,
    options: choices.map((c) => ({ name: c.name, on: c === on, pick: () => pick(row.field, picked(c, bond)) })),
  };
}
