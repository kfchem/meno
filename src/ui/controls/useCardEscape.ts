import { useIsPresent } from "motion/react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useInFront } from "../layouts/inFront";
import { escapeLeft } from "./keys";
import { useHost } from "../../lib/page/host";

/**
 * A card over the canvas answering Escape (`answer`) while its tab is in
 * front: not one a control in it has had, closing a list of its own; and
 * taken, so that nothing behind the card answers it too.
 *
 * It listens once, for as long as it is there. The same key also has the
 * canvas let go of what is chosen, which draws the card anew before the key
 * comes to it: a listener put on anew then, for an `answer` made anew,
 * would come after the key had gone by, and the card would stay.
 */
export function useCardEscape(answer: () => void): void {
  const host = useHost();
  const inFront = useInFront();
  // (one going out of view is answered: Escape is no longer its)
  const there = useIsPresent();
  const now = useRef(answer);
  useLayoutEffect(() => {
    now.current = answer;
  });
  useEffect(() => {
    if (!inFront || !there) return;
    const onKey = (e: KeyboardEvent) => {
      if (!escapeLeft(e)) return;
      e.preventDefault();
      now.current();
    };
    host.addEventListener("keydown", onKey);
    return () => host.removeEventListener("keydown", onKey);
  }, [inFront, there, host]);
}
