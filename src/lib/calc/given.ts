/** What promises (./results `Ask`) came to, kept for the session: where a drawing looks one up. Asking for one is ./asks's. */
import type { CalcSource } from "./output";

const given = new Map<string, unknown>();

/** What a promise is known by, among every molecule's: its output, the reader that gave it - by id - and its key. */
export const askKey = (source: CalcSource | undefined, from: string | undefined, key: string) => `${source?.sha256 ?? "-"}\u0000${from ?? ""}\u0000${key}`;

/** What a promise came to, where it has been given. */
export function givenValue(source: CalcSource | undefined, from: string | undefined, key: string): unknown {
  return given.get(askKey(source, from, key));
}

/** Whether a promise has been given, by what it is known by (`askKey`). */
export const isGiven = (k: string): boolean => given.has(k);
/** What the promise known by `k` came to. */
export const givenAs = (k: string): unknown => given.get(k);
/** Keeps what the promise known by `k` came to. */
export const keepGiven = (k: string, value: unknown): void => void given.set(k, value);
