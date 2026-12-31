import { useState } from "react";
import { usePresence } from "../../../theme/presence";
import { OPENING } from "../choicesOpen";

/** How long a card just shut stays over the others: as long as its options take to shut, and two frames for them to set off in. */
export const SHUTS_MS = OPENING.duration * 1000 + 2000 / 60;

const NONE: readonly number[] = [];

/**
 * The steps' cards that lie over the others: the one open (`open`), and each
 * just shut while it shrinks back - known in the very drawing that shuts it,
 * so that it is the same card from its opening to its end, one opened again
 * meanwhile going on from where it is. And whether a card came only now, to
 * open (`comes`), its options easing open, or was open as the page was first
 * shown, and is simply there.
 */
export function useOverCards(open: number | null): { over: readonly number[]; comes: (step: number) => boolean } {
  const over = usePresence(open == null ? NONE : [open], String, SHUTS_MS).map((c) => c.item);
  const [there, setThere] = useState(open);
  if (there != null && open !== there) setThere(null);
  return { over, comes: (step) => step !== there };
}
