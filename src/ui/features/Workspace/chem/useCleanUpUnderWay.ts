import { useCallback, useRef } from "react";
import { begunIn, type Begun } from "../../../../lib/doc/begun";
import type { DocumentStore } from "../../../../lib/doc/document";
import type { WorkspaceDocument } from "../document";
import type { Laying, useLayingOut } from "../layingOut";

/** How long a Clean-up goes on before the page says so, with *Stop* beside it: longer than for a structure to come (../layingOut), as the drawing stands on the page meanwhile. */
export const CLEANING_SHOWN_AFTER_MS = 1000;

/**
 * A Clean-up under way, or a drawing being made flat, said with the rest of what the page lays out for the chemist (`begun`: ../layingOut):
 * `begin`, as one begins, gives what stops it (`CleanUpAsked.stop`); `end`, once it has ended, however it did. `undone(n)`, as `n` steps
 * back (n below 0) are asked of the page's document, `doc`: one that goes back to before it was asked for ends it as *Stop* does - or it
 * would come after all, and the step just taken back could not be put back. An undo of what was done since is an edit as any other.
 */
export function useCleanUpUnderWay(begun: ReturnType<typeof useLayingOut>["begun"], doc?: DocumentStore<WorkspaceDocument>) {
  const done = useRef<(() => void) | null>(null);
  const since = useRef<{ stop: AbortController; begun: Begun } | null>(null);
  const begin = useCallback(
    (what: Exclude<Laying["what"], "arriving"> = "clean-up"): AbortSignal => {
      const stop = new AbortController();
      done.current = begun({ what, stop: () => stop.abort() }, CLEANING_SHOWN_AFTER_MS);
      since.current = doc ? { stop, begun: begunIn(doc) } : null;
      return stop.signal;
    },
    [begun, doc],
  );
  const end = useCallback(() => {
    done.current?.();
    done.current = null;
    since.current?.begun.end();
    since.current = null;
  }, []);
  const undone = useCallback((n: number) => {
    if (since.current?.begun.passedBy(n)) since.current.stop.abort();
  }, []);
  return { begin, end, undone };
}
