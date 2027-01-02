import { DURATION } from "../../../theme/motion";

/** How quickly the light of a thing let go goes, in ms (HeldLight). */
export const HELD_FADE_MS = 140;

/** How long the light of a long press takes to spread over all it took, from the moment it is one, in ms. */
export const HOLD_SPREAD_MS = DURATION.base * 1000;

/** A thing on the page with a press held on it: since when, when the press was a long press - the thing taken hold of - and when it was let go. */
export type Held = { start: number; done?: number; let?: number };

/** Whether a hold's light is still to be drawn: held, or going. A press let go before it was a long press has none. */
export const heldShows = (held: Held, now: number) => held.let == null || (held.done != null && now - held.let < HELD_FADE_MS + 80);

/**
 * How far the light of a long press has spread at `now`, 0 to 1: nothing
 * until the press is one (`done`), however long it is held - so that a
 * click, a touchpad's slow tap among them, shows nothing - then evenly over
 * `HOLD_SPREAD_MS`, held on or let go.
 */
export function heldSpread(done: number | undefined, now: number): number {
  return done == null ? 0 : Math.min(1, Math.max(0, (now - done) / HOLD_SPREAD_MS));
}
