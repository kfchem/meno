import { useCallback, useSyncExternalStore } from "react";

/**
 * The page's one clock for what says how long it has gone on (Elapsed, a
 * running step's card - Workspace/pageGl/RunningClocks): each told as its own
 * whole second passes, all by one timer, which stands only while anything is
 * told.
 */
const told = new Map<object, { since: number; tell: () => void }>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** Whole seconds gone since `since` (ms), none before it. */
export const secondsFrom = (since: number, now = Date.now()) => Math.max(0, Math.floor((now - since) / 1000));

/** The timer set for the next whole second of any that are told; none, where none is. */
function wait(): void {
  clearTimeout(timer);
  timer = undefined;
  if (!told.size) return;
  const now = Date.now();
  const left = Math.min(...[...told.values()].map(({ since }) => 1000 - ((((now - since) % 1000) + 1000) % 1000)));
  timer = setTimeout(() => {
    for (const t of [...told.values()]) t.tell();
    wait();
  }, left);
}

/** `tell` called as each whole second since `since` passes, until what it gives back is called. */
export function everySecond(since: number, tell: () => void): () => void {
  const own = {};
  told.set(own, { since, tell });
  wait();
  return () => {
    told.delete(own);
    wait();
  };
}

/** The whole seconds gone since each of `sinces`, said again only as one of them passes its next. */
export function useSeconds(sinces: readonly number[]): number[] {
  const key = sinces.join(" ");
  const from = (k: string) => (k ? k.split(" ").map(Number) : []);
  const subscribe = useCallback(
    (tell: () => void) => {
      const stops = from(key).map((since) => everySecond(since, tell));
      return () => stops.forEach((stop) => stop());
    },
    [key],
  );
  const now = () => from(key).map((since) => secondsFrom(since)).join(" ");
  return from(useSyncExternalStore(subscribe, now, now));
}
