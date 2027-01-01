/**
 * Whether the page is seen (docs/ARCHITECTURE.md, *A structure on the app's page*), which its shell says: the app's always is; one a
 * shell keeps out of sight till it is whole (Workspace's `wholeDrawn`) is from the moment that was told, till it is put by.
 *
 * What comes on a page that is seen eases in. What a page not yet seen is given stands there at once: nobody would see it come, and
 * who waits for the page would wait for that. Each thing that eases as it comes asks here as it sets out.
 */
import { createContext, useCallback, useContext, useMemo, useRef } from "react";

const ALWAYS = () => true;

export const PageSeenContext = createContext<() => boolean>(ALWAYS);

/** Whether the page it is on is seen, asked at any time. */
export const usePageSeen = () => useContext(PageSeenContext);

/** A page whose shell is told once it is whole (`wholeDrawn`), or that has none who asks: whether it is seen; and what tells its shell, from when on it is. `shown`: it is in front, or seen beside the one that is. */
export function usePageShown(wholeDrawn: (() => void) | undefined, shown: boolean): { seen: () => boolean; drawn: (() => void) | undefined } {
  const told = useRef(false);
  if (!shown) told.current = false;
  // (one and the same, whoever is told: what is on the page asks it)
  const seen = useCallback(() => told.current, []);
  return useMemo(() => {
    if (!wholeDrawn) return { seen: ALWAYS, drawn: undefined };
    const drawn = () => {
      told.current = true;
      wholeDrawn();
    };
    return { seen, drawn };
  }, [wholeDrawn, seen]);
}
