/**
 * How things move in Meno. Nothing on screen changes at a jump: a highlight
 * eases in and out, a menu or a card comes and goes, the drawing and the view
 * go where they are sent rather than appear there. Short and understated, and
 * what belongs together moves together, in the same time and the same way.
 */

import type { CSSProperties } from "react";

/** How long things take, in seconds. */
export const DURATION = {
  /** A colour, a highlight, a hover. */
  quick: 0.12,
  /** Something coming into view or going: a menu, a card, a mark. */
  base: 0.16,
  /** The drawing or the view going somewhere: a Clean-up, an undo, a fit. */
  move: 0.22,
} as const;

/** How long the pointer rests on something before its tip shows, in ms: a default chosen here, so that crossing a thing shows no tip. */
export const TIP_WAIT_MS = 400;

/** The easing of all of it: quick out of the start, settling gently (CSS's `--ease-meno`). */
export const EASE: [number, number, number, number] = [0.2, 0.8, 0.2, 1];

/**
 * A CSS transition's time and curve for what opens and shuts in place - a
 * card's width, its rows' height, a chevron's turn: `DURATION.base` on
 * `EASE`, so that what grows together grows together.
 */
export const EASED: CSSProperties = { transitionDuration: `${DURATION.base * 1000}ms`, transitionTimingFunction: "var(--ease-meno)" };

/**
 * The easing of something going out of view - a menu closing, a card or a
 * mark going - as gentle out of its start as into its end (CSS's
 * `--ease-meno-leave`). Quick out of the start, as `EASE` is, a menu fading
 * out had lost half of itself in its first frame and most of it in the
 * next, and read as gone at once (found on Windows, 2026-10-05); this way
 * its first frames still show it going.
 */
export const EASE_LEAVE: [number, number, number, number] = [0.4, 0, 0.6, 1];

/**
 * The easing of a panel sliding open or shut beside the canvas, which moves
 * the drawing with it: as gentle out of the start as into the end, so that
 * neither way does the drawing set off at a jump.
 */
export const EASE_SLIDE: [number, number, number, number] = [0.45, 0, 0.55, 1];

/** Time constants for following a moving target, in seconds. */
export const TAU = {
  quick: 0.05,
  /** Something coming into view or going - a button on the page - as much slower than `quick` as `DURATION.base` is than `DURATION.quick`. */
  base: 0.05 * (DURATION.base / DURATION.quick),
  move: 0.07,
  /** A molecule in 3D going to its place, and a workflow's set with it. */
  place: 0.08,
} as const;

/** The spring of things that swell and settle: the 3D viewer's. */
export const SPRING = { stiffness: 150, damping: 15 } as const;

/** The spring of a button on the page coming into view: quicker than `SPRING`, one small swell past its size before it settles. */
export const SPRING_POP = { stiffness: 380, damping: 18 } as const;

/**
 * A value on a spring (unit mass) towards `target`, and its speed, `dt`
 * seconds on - in steps of at most a 240th of a second, so that a slow frame
 * takes it no differently from several quick ones.
 */
export function sprung(value: number, velocity: number, target: number, dt: number, spring: { stiffness: number; damping: number }): { value: number; velocity: number } {
  const steps = Math.max(1, Math.ceil(dt * 240));
  const h = dt / steps;
  let x = value;
  let v = velocity;
  for (let i = 0; i < steps; i++) {
    v += (-spring.stiffness * (x - target) - spring.damping * v) * h;
    x += v * h;
  }
  return { value: x, velocity: v };
}

/** `current` one step `dt` (seconds) nearer `target`, following with time constant `tau`. */
export function follow(current: number, target: number, dt: number, tau: number): number {
  return target + (current - target) * Math.exp(-dt / tau);
}

/** A cubic Bézier easing curve - EASE, EASE_LEAVE, as CSS's cubic-bezier() - at `u` of its time: how far along it is. */
export function eased(curve: readonly [number, number, number, number], u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const t = u;
  const [x1, y1, x2, y2] = curve;
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  // (the curve's parameter whose x is t: by halving, as CSS finds it, to well within a pixel)
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    if (at(x1, x2, mid) < t) lo = mid;
    else hi = mid;
  }
  return at(y1, y2, (lo + hi) / 2);
}

/**
 * How far something that comes into view by a fade of its own is at `u` of its time - an atom's number, R and S, E and Z, a word by a bond
 * or a bracket: the same share in every frame (over `DURATION.base`), as the pointer's lights go out. It is seen in its first frame, and
 * no half of it is there at once, as on `EASE`. What comes as a whole structure grows instead (`utils/appear`).
 */
export function evenly(u: number): number {
  return Math.min(Math.max(u, 0), 1);
}

/** The easing curve: cubic, out. */
export function easeOut(u: number): number {
  const t = Math.min(Math.max(u, 0), 1);
  return 1 - (1 - t) ** 3;
}

/**
 * The easing curve as gentle out of the start as into the end: cubic, in
 * and out - for what moves the drawing in place (a label being written, its
 * bonds drawing back), as EASE_SLIDE is for a panel.
 */
export function easeInOut(u: number): number {
  const t = Math.min(Math.max(u, 0), 1);
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
}

/** The longest after the last a frame comes in time, in seconds. */
const IN_TIME = 1 / 20;
/** What a frame after a wait counts as, in seconds: one on time. */
const ONE_FRAME = 1 / 60;

/**
 * The step an ease takes in a frame that came `dt` seconds after the last: the one rule for all of the page, with no cap of a place's own.
 * The page draws only while something changes, so that the first frame after it stood still is told of all that time. A frame that came in
 * time counts as long as it was, so that an ease lasts as long on a slow machine; one after a wait counts the less the longer the wait,
 * down to a single frame's worth, from 0.15 s on, so that an ease is seen from its start. In between, a page that draws steadily slower
 * than 20 frames a second goes on at more than a frame's worth at a time: at 15 a second an ease takes 1.8 times as long, not four times.
 * The frame a way `begins` in is a single frame's worth at most, however soon after the last: the time it is told of was before the way,
 * and is none of it - a page drawing on, the change itself 40 ms at work, had half of a way over in its first frame.
 */
export function frameStep(dt: number, begins = false): number {
  const s = Math.max(dt, 0);
  if (begins) return Math.min(s, ONE_FRAME);
  return s <= IN_TIME ? s : Math.max((IN_TIME * IN_TIME) / s, ONE_FRAME);
}

/**
 * A clock for a short motion that counts frames as they are drawn, each at
 * most `most` seconds: a frame slow to come - the canvas busy as the motion
 * begins - takes it no further than one on time would, so that it is seen
 * all the way rather than mostly gone by the first frame.
 */
export function frameClock(most = 1 / 60) {
  let ms = 0;
  return {
    now: () => ms,
    tick: (dt: number) => void (ms += Math.min(Math.max(dt, 0), most) * 1000),
  };
}

/** How long something takes to go out of view, and how: `DURATION.base`, with `EASE_LEAVE`. */
export const LEAVE = { duration: DURATION.base, ease: EASE_LEAVE } as const;

/** How something fades into view: `DURATION.base`, evenly (`evenly`; CSS's `meno-fade-in`). */
const COME = { duration: DURATION.base, ease: "linear" } as const;

/**
 * For motion's components: a fade, a fade with a small rise, and a fade with
 * a small drop - a card at the top of the canvas, which comes from above -,
 * in `DURATION.base`: coming evenly, its rise or drop with `EASE`, going
 * with `EASE_LEAVE`.
 */
export const FADE = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: LEAVE },
  transition: COME,
} as const;
export const RISE = {
  initial: { opacity: 0, y: 4, scale: 0.985 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 4, scale: 0.985, transition: LEAVE },
  transition: { duration: DURATION.base, ease: EASE, opacity: COME },
} as const;
export const DROP = {
  initial: { opacity: 0, y: -4 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4, transition: LEAVE },
  transition: { duration: DURATION.base, ease: EASE, opacity: COME },
} as const;

/**
 * A canvas follows its box frame by frame as the box changes - beside a panel
 * sliding open, say. (React Three Fiber's own measuring waits for the box to
 * be still for 50 ms, so the canvas kept its old size all the way and then
 * jumped.)
 */
export const CANVAS_RESIZE = { debounce: 0 } as const;
