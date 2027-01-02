import { useAppSettings } from "../../../lib/settings/appSettings";
import { LONG_PRESSES, LONG_PRESS_SHOW_MS, LONG_PRESS_SPREAD_MS } from "./constants";

/** How long a press held still takes to be a long press now, in ms: as Settings says (*General*, *A long press*), read as each press is held. */
export const longPressMs = (): number => LONG_PRESSES[useAppSettings.getState().pointer.longPress ?? "normal"];

/** How long a press held still shows nothing now, in ms; from then its light spreads till it is a long press. */
export const holdShowsAfterMs = (): number => Math.min(LONG_PRESS_SHOW_MS, longPressMs() - LONG_PRESS_SPREAD_MS);

/**
 * How far a press held still has come, 0 to 1, at `now`: nothing for its
 * first part (`holdShowsAfterMs`), then on to the long press - and no further once
 * it is let go (`letAt`). Its light fades from there: a click, let go
 * before anything shows, shows nothing as it fades (it glowed on every
 * click, the time running on in the fade).
 */
export function holdProgress(start: number, now: number, letAt?: number): number {
  const t = Math.min(now, letAt ?? now) - start;
  const after = holdShowsAfterMs();
  return Math.min(1, Math.max(0, (t - after) / (longPressMs() - after)));
}

/**
 * How long a press on an atom held still takes to be a long press, in ms -
 * none with Option or Alt held: that press is the one-click bond's, and a
 * press made slowly with it never selects the structure instead (the
 * maintainer's ruling).
 */
export const atomLongPressMs = (press: { altKey?: boolean } | null | undefined): number | null => (press?.altKey ? null : longPressMs());

/**
 * Whether a press may be a long press that takes a thing with what belongs
 * to it (utils/holdPress): none with Ctrl or ⌘, Shift, or Option or Alt
 * held - those presses are a click with the key, or a drag with it.
 */
export const holdsWith = (press: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): boolean =>
  !press.ctrlKey && !press.metaKey && !press.shiftKey && !press.altKey;
