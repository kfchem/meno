/**
 * What runs only to be tried (`tried`): made on a copy, looked at, and let go of - a conversation's change made first on a copy of
 * the page, to see what it would take with it (conversation/reach). While it runs, nothing of it is seen: a notice it asks for is not
 * shown (./notices), and what only the model would read of it - a change's answer, the R and S it reads - is not worked out
 * (conversation/deleteMoveTurn `readsOf`, conversation/change `readHolding`). What it changes never comes of those: made in earnest
 * after, it says and reads what it does then.
 */

/** How deep in what is only tried the running is now. */
let depth = 0;

/** `run`, only tried. */
export function tried<T>(run: () => T): T {
  depth++;
  try {
    return run();
  } finally {
    depth--;
  }
}

/** Whether what runs now is only tried. */
export const triedNow = (): boolean => depth > 0;
