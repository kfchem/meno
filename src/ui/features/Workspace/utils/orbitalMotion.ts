/**
 * How an orbital on its way is shown (docs/EDITOR-2D.md, *Orbital lobes*): how far from where it lies - its middle, its way, its size -
 * and how that goes to nothing. Caught by an atom or a bond, let go of it, turned a step or sized one, it springs there, as a bond that
 * is dragged does (./angleSpring); let go of the steps, and changed by a menu, an undo or a Clean-up, it eases there. What it is
 * measured from is where it lies now, so that it goes with its atom, or with the pointer, all the while. Pure: the frame's time is
 * passed in.
 */
import { onBond, turnWithin, type OrbitalForm } from "../../../../lib/chem/orbitals";
import { DURATION, easeOut } from "../../../theme/motion";
import { FREE_BLEND_S, MOVE_SPRING, SNAP_SPRING, springPoint } from "./angleSpring";
import type { OrbitalLaid } from "./orbitals";

/** What of how an orbital lies is on its way: its middle, its way in degrees, how long its bond is, a bond's length there, and its size. */
export type Lying = { x: number; y: number; way: number; long: number; bond: number; size: number };

/** An orbital on its way: how far what is shown is from where it lies, how fast that goes (per s), and - eased there rather than sprung - from where, how far along (s) and for how long. */
export type OrbitalMotion = { off: Lying; speed: Lying; ease: { from: Lying; t: number; lasts: number } | null };

/** How it goes to where it has come to lie: sprung; eased, as the drawing goes anywhere; eased as a bond let go of its steps is; or at once, with what moves it. */
export type OrbitalGoes = "spring" | "glide" | "freed" | "with";

const NONE: Lying = { x: 0, y: 0, way: 0, long: 0, bond: 0, size: 0 };

/** An orbital shown where it lies. */
export const AT_REST: OrbitalMotion = { off: NONE, speed: NONE, ease: null };

/** How an orbital laid so lies. */
export const lyingOf = (l: OrbitalLaid): Lying => ({ x: l.about.x, y: l.about.y, way: l.way, long: l.long, bond: l.bond, size: l.size });

/** A turn as the shorter way round, in degrees: over -180, to 180. */
const shorter = (d: number) => {
  const t = turnWithin(d);
  return t > 180 ? t - 360 : t;
};

/**
 * `m` as an orbital shown so is to be shown once it lies at `to`, not at `from`: where it is shown now, and going there as `goes` says.
 * `turnedAbout`: a bond's orbital, the same either way along its bond, is never turned more than a quarter - it is taken the other way
 * round, a pi's two phases changing places with it.
 */
export function orbitalMoved(m: OrbitalMotion, form: OrbitalForm, from: Lying, to: Lying, goes: OrbitalGoes): { motion: OrbitalMotion; turnedAbout: boolean } {
  if (goes === "with") return { motion: m, turnedAbout: false };
  const off: Lying = {
    x: m.off.x + from.x - to.x,
    y: m.off.y + from.y - to.y,
    way: shorter(m.off.way + from.way - to.way),
    long: m.off.long + from.long - to.long,
    bond: m.off.bond + from.bond - to.bond,
    size: m.off.size + from.size - to.size,
  };
  const turnedAbout = onBond(form) && Math.abs(off.way) > 90 + 1e-6;
  if (turnedAbout) off.way -= Math.sign(off.way) * 180;
  if (goes === "spring") return { motion: { off, speed: m.ease ? NONE : m.speed, ease: null }, turnedAbout };
  return { motion: { off, speed: NONE, ease: { from: off, t: 0, lasts: goes === "freed" ? FREE_BLEND_S : DURATION.move } }, turnedAbout };
}

/** One frame of it, `dt` s after the last. */
export function orbitalFrame(m: OrbitalMotion, dt: number): OrbitalMotion {
  if (m === AT_REST) return m;
  if (m.ease) {
    const t = m.ease.t + dt;
    if (t >= m.ease.lasts) return AT_REST;
    const left = 1 - easeOut(t / m.ease.lasts);
    const f = m.ease.from;
    return { off: { x: f.x * left, y: f.y * left, way: f.way * left, long: f.long * left, bond: f.bond * left, size: f.size * left }, speed: NONE, ease: { ...m.ease, t } };
  }
  const { off, speed } = m;
  const O = { x: 0, y: 0 };
  const place = springPoint({ x: off.x, y: off.y }, { x: speed.x, y: speed.y }, O, dt, MOVE_SPRING);
  // (the turn and the size each by itself: a spring for two of them at a time)
  const turn = springPoint({ x: off.way, y: off.size }, { x: speed.way, y: speed.size }, O, dt, SNAP_SPRING);
  const scale = springPoint({ x: off.long, y: off.bond }, { x: speed.long, y: speed.bond }, O, dt, SNAP_SPRING);
  const next: OrbitalMotion = {
    off: { x: place.at.x, y: place.at.y, way: turn.at.x, size: turn.at.y, long: scale.at.x, bond: scale.at.y },
    speed: { x: place.velocity.x, y: place.velocity.y, way: turn.velocity.x, size: turn.velocity.y, long: scale.velocity.x, bond: scale.velocity.y },
    ease: null,
  };
  return settled(next) ? AT_REST : next;
}

/** Whether a spring has come to rest: nothing left that shows, in the page's units and in degrees, and no speed. */
const settled = ({ off, speed }: OrbitalMotion) =>
  Math.abs(off.way) < 0.02 &&
  Math.abs(speed.way) < 0.5 &&
  [off.x, off.y, off.long, off.bond, off.size].every((v) => Math.abs(v) < 1e-4) &&
  [speed.x, speed.y, speed.long, speed.bond, speed.size].every((v) => Math.abs(v) < 5e-3);

/** How an orbital laid so is shown on its way: `clear`, the room a label takes from its lobes as it is shown. */
export function laidShown(l: OrbitalLaid, m: OrbitalMotion, clear = l.clear): OrbitalLaid {
  if (m === AT_REST && clear === l.clear) return l;
  const { off } = m;
  return {
    about: { x: l.about.x + off.x, y: l.about.y + off.y },
    way: l.way + off.way,
    long: Math.max(l.long + off.long, 0),
    bond: Math.max(l.bond + off.bond, 1e-3),
    size: Math.max(l.size + off.size, 1e-3),
    ...(clear ? { clear } : {}),
  };
}
