/**
 * What stands before a natural parent that is given by its places (an inositol, a sphingoid): each prefix with its places, how often it is said, what
 * it is on, and the lines of its group. Groups are read as a sugar's are (./sugars).
 */
import { MOST_PIECES } from "./build";
import { fault, group, split, type Of } from "./sugars";
import * as say from "./refusals";
import { TIMES } from "./table/sugars";

/** `on`: the letter before the group, "O", "N" or "C"; "" where none is; `onN`, how often it is on N. `at` is empty where no place is said. */
export type Prefix = { at: string[]; on: string; word: string; onN: number };

const oneOf = (words: readonly string[]) => [...words].sort((a, b) => b.length - a.length).join("|");
const PREFIX = /^(?:((?:\d+|N)(?:,(?:\d+|N))*)-)?(?:([OC])-)?(.+)$/;
const OFTEN = new RegExp(`^(${oneOf(Object.keys(TIMES))})-?(?:([OC])-)?(.+)$`);

/** A word said so often, or once where its places are one: null where the two do not agree. */
export function asOften(word: string, places: number): string | null {
  const m = OFTEN.exec(word);
  if (m && TIMES[m[1]] === places) return m[3];
  return places <= 1 ? word : null;
}

export function prefixes(front: string, name: string): Prefix[] {
  return split(front).filter(Boolean).map((text) => {
    const m = PREFIX.exec(text)!;
    const at = m[1] ? m[1].split(",") : [];
    const word = asOften(m[3], at.length);
    if (word === null) return fault(say.sugarPlaces(text, name));
    const letter = at.length > 1 ? OFTEN.exec(m[3])?.[2] : undefined;
    return { at: at.filter((x) => x !== "N"), on: at.includes("N") ? "N" : (m[2] ?? letter ?? ""), word, onN: at.filter((x) => x === "N").length };
  });
}

/** The lines of a prefix's group, or a fault that says which is not read. */
export const linesOf = (word: string, of: Of, name: string): string[] => group(word, 1, of) ?? fault(say.groupOn(word, name));

/** Every choice of one from each; a name that leaves more of them open than the reader tries elsewhere is refused. */
export function choices<T>(sets: readonly (readonly T[])[]): T[][] {
  if (sets.reduce((n, set) => n * set.length, 1) > MOST_PIECES) return fault(say.overBudget);
  return sets.reduce<T[][]>((all, set) => all.flatMap((a) => set.map((x) => [...a, x])), [[]]);
}

/** A table's line with the acids' OH as they are in the compound, or in its anion. */
export const acidic = (line: string, anion: boolean): string => line.replace(/~/g, anion ? "[O-]" : "O");
