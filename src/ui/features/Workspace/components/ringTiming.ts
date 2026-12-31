import { DURATION, TAU, follow } from "../../../theme/motion";

/**
 * How the pointer's blue comes in and goes out - the ring behind the atom
 * under it (AtomsHoverRings2D), the band behind the bond (HoverOverlay2D),
 * the lines and dots of a drag (dragLines), an arrow being drawn
 * (PushDraw2D), a stroke's start (StrokeStart2D) - so that all of them
 * move as one (`lightStep`).
 */

/** How long a ring takes to come in, and to go, in seconds. */
export const RING_IN: number = DURATION.quick;
export const RING_OUT: number = DURATION.quick;
/** How far the ring overshoots as it comes in, bouncing to its size. */
const BACK = 1.25;
/** A ring's size as it comes in: past its size and back (0 out, 1 in). */
export const easeOutBack = (u: number) => {
  const c3 = BACK + 1;
  const x = u - 1;
  return 1 + c3 * x * x * x + BACK * x * x;
};
/** A ring's strength as it comes in (0 out, 1 in). */
export const easeOutCubic = (u: number) => 1 - Math.pow(1 - u, 3);

/**
 * A light on its way: `u`, how far in it is (0 out, 1 in), by which it is as
 * large as it is; `s`, how strong (0 to 1); `from`, while it goes, what it
 * set off from and how much of its time is over.
 */
export type Light = { u: number; s: number; from: { u: number; s: number; t: number } | null };
export const unlit = (): Light => ({ u: 0, s: 0, from: null });
export const lit = (): Light => ({ u: 1, s: 1, from: null });

/**
 * A light `dt` seconds on, coming or going. It comes on the ring's curve
 * (`easeOutCubic`), quick, for it answers the hand. It goes out evenly over
 * its time, by the same share of the strength it has in each frame, however
 * little of it has come: taken back along the curve it came by, one barely
 * come was gone in a frame, and a pointer drawn across a structure left a
 * flicker. Its size holds at first and goes at the end: going evenly too, or
 * the whole of it on `EASE_LEAVE`, an atom's ring barely come lost a third of
 * its light in a frame. Turned round, either way, it goes on from as it is
 * drawn: coming, along the curve from the strength it has.
 */
export function lightStep(l: Light, inward: boolean, dt: number, comes = RING_IN, goes = RING_OUT): Light {
  if (inward) {
    l.from = null;
    // (how far along the curve it is by its strength, and the same share of what its size wants: from nothing, the two are one)
    const had = 1 - Math.cbrt(1 - l.s);
    const now = had + dt / comes;
    if (now >= 1) return Object.assign(l, lit());
    l.u = 1 - ((1 - l.u) * (1 - now)) / (1 - had);
    l.s = easeOutCubic(now);
    return l;
  }
  if (l.u === 0) return l;
  l.from ??= { u: l.u, s: l.s, t: 0 };
  l.from.t = Math.min(1, l.from.t + dt / goes);
  l.u = l.from.u * (1 - l.from.t ** 2);
  l.s = l.from.s * (1 - l.from.t);
  if (l.u === 0) Object.assign(l, unlit());
  return l;
}

/** An arrow's handles, or the light round words being written, `dt` seconds on: they follow the pointer in (`TAU.quick`), and go out as its lights do (`lightStep`). */
export function gripStep(l: Light, inward: boolean, dt: number): Light {
  if (!inward) return lightStep(l, false, dt);
  const s = follow(l.s, 1, dt, TAU.quick);
  return Object.assign(l, s > 0.99 ? lit() : { u: s, s, from: null });
}
