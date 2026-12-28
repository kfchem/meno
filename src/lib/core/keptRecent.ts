/**
 * What is worked out of a thing and kept beside it - a drawing's atoms by their ids - for the things last asked about, and let go of for
 * the others.
 *
 * A WeakMap alone keeps it for as long as the thing itself is held; and each step of the undo history, up to a thousand, holds the
 * page's drawing as it was. What is worked out of each would stay with it, many times its size: a large page's index weighs some twenty
 * times the lists the step itself keeps. So here only what was asked for last is held, as much as `most` in all, in what `sizeOf`
 * counts - and always that of the last two, a drawing and the one before it. What was let go of is worked out again when it is asked for.
 */
export type KeptRecent<K extends object, V> = {
  /** What is kept beside `key`, now the last to be let go of; none, where it never was or has been let go of. */
  get(key: K): V | undefined;
  /** Keeps `value` beside `key`, letting go of what was asked for longest ago; gives `value`. */
  keep(key: K, value: V): V;
  /** How many are kept, and what they come to. */
  held(): { count: number; size: number };
};

/** What each one kept counts besides its own size: so many small ones are not without a limit either. */
const EACH = 50;
/** How many are kept however large they are: what an edit made, and what it was made from. */
const LEAST = 2;

export function keptRecent<K extends object, V>(most: number, sizeOf: (key: K) => number): KeptRecent<K, V> {
  type Box = { value: V | undefined; size: number };
  // (the key held weakly: a page closed is not kept by what was worked out of it)
  const boxes = new WeakMap<K, Box>();
  const recent = new Set<Box>();
  let last: Box | undefined;
  let size = 0;
  const letGo = (box: Box) => {
    if (!recent.delete(box)) return;
    size -= box.size;
    box.value = undefined;
  };
  return {
    get(key) {
      const box = boxes.get(key);
      if (!box || box.value === undefined) return undefined;
      if (box !== last) {
        recent.delete(box);
        recent.add(box);
        last = box;
      }
      return box.value;
    },
    keep(key, value) {
      const had = boxes.get(key);
      if (had) letGo(had);
      const box: Box = { value, size: sizeOf(key) + EACH };
      boxes.set(key, box);
      recent.add(box);
      last = box;
      size += box.size;
      for (const old of recent) {
        if (size <= most || recent.size <= LEAST) break;
        letGo(old);
      }
      return value;
    },
    held: () => ({ count: recent.size, size }),
  };
}
