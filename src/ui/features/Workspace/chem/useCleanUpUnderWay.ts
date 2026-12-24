import { useCallback, useEffect, useRef, useState } from "react";

/** How long a Clean-up goes on before the page says so, with *Stop* beside it. */
export const CLEANING_SHOWN_AFTER_MS = 1000;

/**
 * A Clean-up under way: `begin`, as one begins, gives what stops it (`CleanUpAsked.stop`); `end`, once it has ended, however it did.
 * `shown`, since when, once it has gone on for a second (`CLEANING_SHOWN_AFTER_MS`); `stop`, the chemist's.
 */
export function useCleanUpUnderWay() {
  const under = useRef<{ stop: AbortController; timer: ReturnType<typeof setTimeout> } | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  const begin = useCallback((): AbortSignal => {
    const [stop, since] = [new AbortController(), Date.now()];
    under.current = { stop, timer: setTimeout(() => setShown(since), CLEANING_SHOWN_AFTER_MS) };
    return stop.signal;
  }, []);
  const end = useCallback(() => {
    if (under.current) clearTimeout(under.current.timer);
    under.current = null;
    setShown(null);
  }, []);
  const stop = useCallback(() => under.current?.stop.abort(), []);
  useEffect(() => () => clearTimeout(under.current?.timer), []);
  return { shown, begin, end, stop };
}
