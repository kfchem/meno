/**
 * Long work on the page's own thread done in turns that let the page go on
 * between them: Duplicates over thousands of conformers (workflow/meno), an
 * entry's hydrogens (chem/chainProtonation).
 */
import { breath } from "./breath";

/**
 * How work done in turns goes: each turn as long as `slice` by the clock
 * `now` (milliseconds), and never longer than `most`; the turns let go
 * between (`pause`); told how much has been gone through at most every
 * `tell` (`onDone`); and given up where it is `stopped`.
 */
export type Turns = { onDone?: (done: number) => void; pause?: () => Promise<void>; slice?: number; most?: number; tell?: number; now?: () => number; stopped?: () => boolean };

/** How long a turn is before it lets the page go on, at least and at most, and how often at most it says how far it is, in milliseconds. */
export const TURN_MS = 11;
export const TURN_MOST_MS = 50;
export const TELL_MS = 100;

/**
 * Work done in turns that let the page go on between them (`make`, told
 * when its turn is up: `due`), saying after each how much it has been
 * through, and given up between two where it is stopped: null.
 *
 * The next turn is the page's own next task (./breath), what waits to be
 * drawn, or pointed at, done first: a timer of nought, set again and again,
 * is held to four milliseconds at the least, and the turns cost more than
 * the work.
 */
export async function inTurns<T>(make: (due: () => boolean) => Generator<number, T>, how: Turns = {}): Promise<T | null> {
  const now = how.now ?? (() => performance.now());
  const least = how.slice ?? TURN_MS;
  let slice = least;
  let began = now();
  let told = began;
  const turns = make(() => now() - began >= slice);
  for (;;) {
    const turn = turns.next();
    if (turn.done) return turn.value;
    // (said at most so often: each saying draws the card again)
    if (now() - told >= (how.tell ?? TELL_MS)) {
      how.onDone?.(turn.value);
      told = now();
    }
    const left = now();
    await (how.pause ?? breath)();
    if (how.stopped?.()) return null;
    began = now();
    // (the page's own turn taken into account - a frame drawn, say: each slice at least four times as long as it took, so that the work has four fifths of the time, up to `most`, the page still answering within a frame or three)
    slice = Math.min(how.most ?? TURN_MOST_MS, Math.max(least, 4 * (began - left)));
  }
}

/**
 * Work written once as steps - a generator that gives way after each small one - and done either way: at once, where the caller is not
 * the page's own thread or cannot wait (`atOnce`), or in turns (`stepsInTurns`), a turn ending at the first step after it is up. The same
 * steps in the same order, so the same answer to the digit.
 */
export type Steps<T> = Generator<void, T>;

/** `steps` gone through at once. */
export function atOnce<T>(steps: Steps<T>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** `steps` gone through in turns that let the page go on between them (`inTurns`); null where it is stopped. */
export function stepsInTurns<T>(steps: Steps<T>, how: Turns = {}): Promise<T | null> {
  return inTurns(function* (due) {
    for (;;) {
      const step = steps.next();
      if (step.done) return step.value;
      if (due()) yield 0;
    }
  }, how);
}
