/**
 * Why a SMILES is not read, as one fault: what it is (`code`, which tests and callers match on, never the words), where it is in the
 * text as given (`at`, zero-based, and `length`, the characters at fault), the atom it names where it names one, and the why in plain
 * words (`message`), without the opening the field adds once (`smilesWhy` `notReadSaid`: "This SMILES could not be read: <why>.").
 * Positions in words are counted from 1, as a person counts characters: "the = at character 2". The first fault in the text is the
 * one given - the person fixes one thing at a time.
 */
import { endedOnce } from "./smilesWhy";

/** Every fault a SMILES is refused for, one code each (Meno's own names; the why of each is in its sentence). */
export const SMILES_ERROR_CODES = [
  "empty",
  "formula",
  "bracket-open",
  "bracket-close",
  "bracket-empty",
  "bracket-inside",
  "not-element",
  "needs-brackets",
  "bare-H",
  "D-or-T",
  "branch-open",
  "branch-close",
  "branch-empty",
  "branch-first",
  "bond-before-branch",
  "bond-twice",
  "bond-nothing",
  "dot-nothing",
  "ring-open",
  "ring-first",
  "ring-after-branch",
  "ring-self",
  "ring-twice",
  "ring-bonds-differ",
  "ring-percent",
  "directions-conflict",
  "faces-conflict",
  "mark-unknown",
  "centre-count",
  "mark-count",
  "space",
  "block",
  "too-many-bonds",
  "ring-cannot-alternate",
  "aromatic-no-ring",
  "charge-range",
  "too-long",
  "reaction",
] as const;

export type SmilesErrorCode = (typeof SMILES_ERROR_CODES)[number];

/** A place in the text as given: its first character, zero-based, and how many characters. */
export type Place = { at: number; length: number };

/** A SMILES not read: one fault, its code, its place, and why in words (`message`, with no opening). */
export class SmilesError extends Error {
  readonly code: SmilesErrorCode;
  readonly at: number;
  readonly length: number;
  /** The atom the fault is at, by its place among the SMILES's atoms (0 the first), where it is at one. */
  readonly atom?: number;
  constructor(code: SmilesErrorCode, why: string, place: Place, atom?: number) {
    super(why);
    this.name = "SmilesError";
    this.code = code;
    this.at = place.at;
    this.length = place.length;
    if (atom != null) this.atom = atom;
  }
}

/** The longest SMILES read, in characters (OpenSMILES, *Programming Practices*: at least this many). */
export const MOST_CHARACTERS = 100_000;

/** "at character 2": a place in words, counted from 1. */
export const character = (at: number): string => `character ${at + 1}`;

/**
 * A SMILES not read, said to an AI: the sentence a person is given, and where, as a number - "This SMILES could not be read: the = at
 * character 2 joins no atom. (character 2)" - and nothing else; an empty one has no place to say. Any other error: its words.
 */
export function smilesErrorSaid(e: unknown): string {
  if (e instanceof SmilesError) return `This SMILES could not be read: ${endedOnce(e.message)}${e.code === "empty" ? "" : ` (${character(e.at)})`}`;
  return e instanceof Error ? e.message : String(e);
}
