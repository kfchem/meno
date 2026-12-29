import { useCallback, useEffect, useSyncExternalStore } from "react";
import { ahead, onGiven, part, type Doors, type PartName } from "./registry";

/** A part's door as the page drawn has it, or null till it is there: drawn anew as it comes, and never in the app, which has all from the start. It is not asked for by this. */
export function usePart<N extends PartName>(name: N): Doors[N] | null {
  const heard = useCallback((hear: () => void) => onGiven(name, hear), [name]);
  const now = useCallback(() => part(name), [name]);
  return useSyncExternalStore(heard, now, now);
}

/** A part fetched ahead (./registry `ahead`) once `likely`: what is drawn offers something that needs it. Nothing in the app, which has it. */
export function useAhead(name: PartName, likely: boolean): void {
  useEffect(() => {
    if (likely) ahead(name);
  }, [name, likely]);
}
