/**
 * Which plugins are added on this computer, as last looked at: kept by
 * lib/calc/workers, which adds them and takes them away, and read here by
 * what only asks.
 */
import { create } from "zustand";

export type ReaderState = "absent" | "waiting" | "adding" | "added" | "removing";

export const useReaders = create<{
  /** Each reader's, by id; unknown until looked at. */
  state: Record<string, ReaderState>;
  /** What went wrong last, for a reader, in words. */
  problem: Record<string, string>;
}>(() => ({ state: {}, problem: {} }));

/** The plugins added now, by id. */
export function addedNow(): Set<string> {
  const now = useReaders.getState().state;
  return new Set(Object.keys(now).filter((id) => now[id] === "added"));
}
