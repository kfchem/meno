/**
 * The row of a set's colours as one comes or goes: each colour its room, opening or shutting, so that what follows - the plus - slides
 * (docs/LOOK.md "## Motion").
 */
import { DURATION, EASE, LEAVE } from "../../theme/motion";

/** A swatch of the set in use, and the room between two (the row's `gap-2`), in px. */
export const SWATCH = 24;
export const SWATCH_GAP = 8;

/** No room at all: no width, and the gap before the next given back. */
const NONE = { width: 0, marginRight: -SWATCH_GAP, opacity: 0, scale: 0.5 };
const FULL = { width: SWATCH, marginRight: 0, opacity: 1, scale: 1 };

/** A colour's coming and going; `still` (less motion asked for): there or gone at once. */
export function swatchMotion(still: boolean) {
  return {
    initial: NONE,
    animate: FULL,
    exit: { ...NONE, transition: still ? { duration: 0 } : LEAVE },
    transition: still ? { duration: 0 } : { duration: DURATION.base, ease: EASE, opacity: { duration: DURATION.base, ease: "linear" as const } },
  };
}

export type Keyed = { colour: string; key: number };

/**
 * Each colour's key, carried over from the list before: a colour moved along keeps its own, one changed where it was keeps that place's,
 * so that only a colour added comes and only one taken out goes.
 */
export function carried(before: readonly Keyed[], colours: readonly string[]): Keyed[] {
  const free = [...before];
  const same = colours.map((colour) => {
    const i = free.findIndex((k) => k.colour === colour);
    return i < 0 ? undefined : free.splice(i, 1)[0].key;
  });
  let next = before.reduce((most, k) => Math.max(most, k.key + 1), 0);
  return colours.map((colour, i) => ({ colour, key: same[i] ?? free.shift()?.key ?? next++ }));
}
