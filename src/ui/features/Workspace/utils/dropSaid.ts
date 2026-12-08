import { create } from "zustand";
import { gestureUnderWay } from "../store/gesture";
import type { EditorState } from "../store/types";

/**
 * What a drag let go on the page was refused, in words (utils/dropOutcome `refused`), each time counted, with the page's store it was
 * refused on: said on that page's line for the chemistry, as a menu's refusal is (Workspace).
 */
export const useDropSaid = create<{ said: string; asked: number; on: unknown }>(() => ({ said: "", asked: 0, on: null }));

/** Says a drop's refusal on the page of store `on`. */
export function sayDropRefused(on: unknown, said: string): void {
  useDropSaid.setState((s) => ({ said, asked: s.asked + 1, on }));
}

/** How long a drop's refusal stays in the line for the chemistry, in milliseconds: as long as Meno's other short notes stay, and a moment more. */
export const DROP_SAID_STAYS_MS = 3000;

/**
 * Lets a drop's refusal go - `goes` called once - when `DROP_SAID_STAYS_MS` have passed, or at the next gesture on the page of `store`
 * (one that begins after the refusal, as the drag that was refused is already under way when it is said). Gives what stops the waiting.
 */
export function letDropSaidGo(
  store: { getState: () => EditorState; subscribe: (listener: (s: EditorState) => void) => () => void },
  goes: () => void,
  stays = DROP_SAID_STAYS_MS,
): () => void {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    stop();
    goes();
  };
  const timer = setTimeout(go, stays);
  // (the refusal comes while the refused drag is still under way: only a gesture that begins after it counts as the next)
  let under = gestureUnderWay(store.getState());
  const off = store.subscribe((s) => {
    const was = under;
    under = gestureUnderWay(s);
    if (under && !was) go();
  });
  const stop = () => {
    clearTimeout(timer);
    off();
  };
  return stop;
}
