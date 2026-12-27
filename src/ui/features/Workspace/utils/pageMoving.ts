/**
 * Whether what is drawn on a page is on its way somewhere - a Clean-up's move, an undo's -, told by the drawing (components/DrawnLayout) by
 * the page's store: work that can wait waits for the move to end (configuration/watch), so that no frame of it is held up.
 */
const moving = new WeakSet<object>();
const waiting = new WeakMap<object, Set<() => void>>();

/** The longest anything waits for a move, in milliseconds: a page out of sight draws no frame, and its move does not end. */
export const MOVE_WAIT_MS = 2000;

/** Told of `owner`'s page: whether anything on it is on its way now. */
export function tellPageMoving(owner: object, on: boolean): void {
  if (on === moving.has(owner)) return;
  if (on) return void moving.add(owner);
  moving.delete(owner);
  const told = waiting.get(owner);
  waiting.delete(owner);
  // (each in a task of its own: the last frame of the move is drawn first)
  for (const f of told ?? []) setTimeout(f, 0);
}

export const pageMoving = (owner: object): boolean => moving.has(owner);

/** `then` called once nothing on `owner`'s page is on its way - at once, where nothing is - or after `MOVE_WAIT_MS`; what stops it. */
export function onceStill(owner: object, then: () => void): () => void {
  let done = false;
  const go = () => {
    if (done) return;
    stop();
    then();
  };
  const timer = moving.has(owner) ? setTimeout(go, MOVE_WAIT_MS) : undefined;
  const stop = () => {
    done = true;
    clearTimeout(timer);
    waiting.get(owner)?.delete(go);
  };
  if (timer === undefined) go();
  else (waiting.get(owner) ?? waiting.set(owner, new Set()).get(owner)!).add(go);
  return stop;
}
