/**
 * The words typed in a conversation's boxes and not sent (docs/CONVERSATIONS.md, *The Conversation object*): its card's on the page, and
 * the column's. They are the view's, never the document's - in no file -, and each stays in its box while it is looked away from, or the
 * column is closed. Closing the tab or the window while there are any asks first, as they go with it (ui/views/leaving).
 *
 * Kept by the page's store, so that they last as long as the page does.
 */
import { useCallback, useMemo, useSyncExternalStore } from "react";

/** Which of a conversation's boxes. */
export type Box = "card" | "column";

const held = new WeakMap<object, Map<string, string>>();
const told = new Set<() => void>();
const watch = (tell: () => void) => {
  told.add(tell);
  return () => void told.delete(tell);
};
const keyOf = (id: number, box: Box) => `${id} ${box}`;

/** What stands in a box of conversation `id` of the page `store`. */
export const unsentAt = (store: object, id: number, box: Box): string => held.get(store)?.get(keyOf(id, box)) ?? "";

/** Sets what stands in it. */
export function setUnsent(store: object, id: number, box: Box, words: string): void {
  if (unsentAt(store, id, box) === words) return;
  let of = held.get(store);
  if (!of) held.set(store, (of = new Map()));
  if (words) of.set(keyOf(id, box), words);
  else of.delete(keyOf(id, box));
  for (const tell of [...told]) tell();
}

/** The messages typed and not sent in the page's `conversations`, one a box: none of blanks alone, nor of a conversation gone. */
export const unsentOf = (store: object, conversations: readonly { id: number }[] | undefined): string[] =>
  (conversations ?? []).flatMap((c) => (["card", "column"] as const).flatMap((box) => (unsentAt(store, c.id, box).trim() ? [unsentAt(store, c.id, box)] : [])));

/** What stands in a box, as it is typed, and what sets it. */
export function useUnsent(store: object, id: number, box: Box): [string, (words: string) => void] {
  const read = () => unsentAt(store, id, box);
  return [useSyncExternalStore(watch, read, read), useCallback((words: string) => setUnsent(store, id, box, words), [store, id, box])];
}

/** What stands in the card of each of the page's `conversations`, as it is typed. */
export function useCardsUnsent(store: object, conversations: readonly { id: number }[] | undefined): Readonly<Record<number, string>> {
  const said = () => JSON.stringify((conversations ?? []).flatMap((c) => (unsentAt(store, c.id, "card") ? [[c.id, unsentAt(store, c.id, "card")]] : [])));
  const now = useSyncExternalStore(watch, said, said);
  return useMemo(() => Object.fromEntries(JSON.parse(now) as [number, string][]), [now]);
}

/** Whether `any` message is typed and not sent, as that changes. */
export const useAnyUnsent = (any: () => boolean): boolean => useSyncExternalStore(watch, any, any);
