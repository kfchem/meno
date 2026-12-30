/**
 * *Print…* on a print frame's menu, and *Slides as PDF…* on a slide's and on the save icon's, as the page has them: what does each is of
 * the part that has slides (../parts/presenting). One at a time of each: asked for again while one is being made, it does nothing.
 */
import { useCallback, useRef } from "react";
import { doorFor } from "../parts/asked";
import { part, type Doors } from "../parts/registry";
import type { EditorStore } from "../store";

/** `act` done with the part - in the same turn where it is there -, and not again till it is. */
function useOneAtATime<A extends unknown[]>(store: EditorStore, act: (door: Doors["presenting"], ...a: A) => Promise<void>): (...a: A) => Promise<void> {
  const busy = useRef(false);
  return useCallback(
    async (...a: A) => {
      if (busy.current) return;
      busy.current = true;
      try {
        const door = part("presenting") ?? (await doorFor("presenting", store));
        if (door) await act(door, ...a);
      } finally {
        busy.current = false;
      }
    },
    [store, act],
  );
}

/** Prints a print frame, by its id (./printFrame). */
export const usePrintFrame = (store: EditorStore, tab: string, say: (words: string) => void, works?: () => void): ((id: number) => Promise<void>) =>
  useOneAtATime(store, useCallback((door: Doors["presenting"], id: number) => door.printFrame(store, tab, id, say, works), [store, tab, say, works]));

/** Writes the slides to a PDF the chemist names (./writeSlides). */
export const useSlidesPdf = (store: EditorStore, say: (words: string) => void, working: (words: string | null) => void, sayFailed?: (at: string, words: string) => void, works?: (at: string) => void): (() => Promise<void>) =>
  useOneAtATime(store, useCallback((door: Doors["presenting"]) => door.writeSlides(store, say, working, sayFailed, works), [store, say, working, sayFailed, works]));
