import { perPage } from "../../../page";
import { gestureUnderWay } from "../store/gesture";
import type { EditorState } from "../store/types";

/**
 * What a drag let go on the page was refused, in words (utils/dropOutcome `refused`), each time counted, with the page's store it was
 * refused on: said on that page's line for the chemistry, as a menu's refusal is (Workspace).
 */
export const useDropSaid = perPage<{ said: string; asked: number; on: unknown }>(() => ({ said: "", asked: 0, on: null }));

/** How long a drop's refusal stays in the line, at most, in milliseconds. */
export const DROP_SAID_STAYS_MS = 2600;

/** Says a drop's refusal on the page of store `on`. */
export function sayDropRefused(on: object, said: string): void {
  useDropSaid.on(on).setState((s) => ({ said, asked: s.asked + 1, on }));
}

/**
 * Lets a drop's refusal go - `goes` called once - when `stays` milliseconds have passed, or at the next gesture on the page of `store`
 * (one that begins after the refusal, as the drag that was refused is already under way when it is said). Gives what stops the waiting.
 */
export function letDropSaidGo(
  store: { getState: () => EditorState; subscribe: (listener: (s: EditorState) => void) => () => void },
  goes: () => void,
  stays: number,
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
