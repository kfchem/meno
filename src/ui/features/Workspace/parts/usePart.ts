import { useCallback, useSyncExternalStore } from "react";
import { onGiven, part, type Doors, type PartName } from "./registry";

/** A part's door as the page drawn has it, or null till it is there: drawn anew as it comes, and never in the app, which has all from the start. It is not asked for by this. */
export function usePart<N extends PartName>(name: N): Doors[N] | null {
  const heard = useCallback((hear: () => void) => onGiven(name, hear), [name]);
  const now = useCallback(() => part(name), [name]);
  return useSyncExternalStore(heard, now, now);
}
