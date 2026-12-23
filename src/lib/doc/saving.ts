/**
 * Which tabs' saves are being written, for their tabs to say so (ui/layouts/Tabs): "Saving…" from a moment after a save has begun -
 * a save of a moment shows nothing - until it has ended, however it ends: written, failed, or not made after all. While the chemist is
 * asked about it, nothing is being written, and nothing is said (docs/FILE-IO.md, *Save and Export*).
 */
import { useCallback, useSyncExternalStore } from "react";

/** A save is said to be under way once it has gone on for this long, in ms, a default chosen here: most saves are over by then. */
export const SAVING_SAID_AFTER_MS = 400;

/** Once said, it is said for this long at least, in ms, a default chosen here: a word gone as soon as it has come is a flicker. */
export const SAVING_SAID_FOR_MS = 400;

/** A tab's saves being written now, whether that is said, since when, and the change of it that is due. */
type Saves = { going: number; said: boolean; since: number; due?: ReturnType<typeof setTimeout> };

const tabs = new Map<string, Saves>();
const told = new Set<() => void>();

/** One more save of tab `id` being written, or (`by` -1) one fewer: what the tab says of it follows. */
function counted(id: string, by: 1 | -1): void {
  const s: Saves = tabs.get(id) ?? { going: 0, said: false, since: 0 };
  tabs.set(id, s);
  s.going += by;
  const saying = s.going > 0;
  // (one save ended and the next, waiting its turn, begun at once: said on, without a break)
  if (saying === s.said) {
    clearTimeout(s.due);
    s.due = undefined;
    if (!s.going && !s.said) tabs.delete(id);
    return;
  }
  if (s.due !== undefined) return;
  s.due = setTimeout(
    () => {
      s.due = undefined;
      s.said = saying;
      s.since = Date.now();
      if (!s.going) tabs.delete(id);
      for (const tell of [...told]) tell();
    },
    saying ? SAVING_SAID_AFTER_MS : Math.max(0, s.since + SAVING_SAID_FOR_MS - Date.now()),
  );
}

/** What a save being written is given, to hand over what it asks the chemist: until that is answered it is not being written. */
export type Asking = <T>(answered: Promise<T>) => Promise<T>;

/** `save`, a save of tab `id` - of no tab, where there is none -, marked as being written until it has ended, but while it asks. */
export async function savingTab<T>(id: string | undefined, save: (asking: Asking) => Promise<T>): Promise<T> {
  if (id === undefined) return save((answered) => answered);
  counted(id, 1);
  try {
    return await save(async (answered) => {
      counted(id, -1);
      try {
        return await answered;
      } finally {
        counted(id, 1);
      }
    });
  } finally {
    counted(id, -1);
  }
}

/** Whether tab `id` is to say that it is being saved. */
export const savingSaid = (id: string): boolean => tabs.get(id)?.said ?? false;

/** Calls `tell` whenever what a tab is to say changes; the function returned stops it. */
export function watchSaving(tell: () => void): () => void {
  told.add(tell);
  return () => void told.delete(tell);
}

/** `savingSaid`, as it changes. */
export const useSavingSaid = (id: string): boolean => useSyncExternalStore(watchSaving, useCallback(() => savingSaid(id), [id]), () => savingSaid(id));
