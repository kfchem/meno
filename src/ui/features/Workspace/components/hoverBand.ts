/**
 * The highlight round a bond under the pointer, as an outline: drawn behind
 * the bond, so it has to reach past whatever the bond draws (HoverOverlay2D).
 * A bond selected without its atoms is shaded in the same shape
 * (SelectionShade2D).
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { lineHalfOf, type BondReach } from "../../../../lib/chem/layout2d";
import { allylCurveOf } from "../chem/eta";
import type { Bond } from "../store/types";
import type { DrawnLayout } from "./drawnLayoutContext";

type P = { x: number; y: number };

/** The highlight's width where its bond is plain, as a share of a bond's length; once it has come in, `BAND_SETTLED` times that. */
export const BAND_THICKNESS = 0.16;
export const BAND_SETTLED = 1.35;

export const easeOutCubic = (u: number) => 1 - Math.pow(1 - u, 3);
/** How wide a band is at `u` of its way in, over `BAND_THICKNESS`'s: from three quarters, past its size, to settle at `BAND_SETTLED`. */
export function bandWidthAt(u: number): number {
  if (u < 0.5) return 0.75 + 0.25 * easeOutCubic(u / 0.5);
  const k = (u - 0.5) / 0.5;
  return 1 + (BAND_SETTLED - 1) * (1 - Math.pow(1 - k, 2));
}
/** How wide a band is where its bond is plain, `u` of its way in and `pulse` into a click's pulse (narrower, and back); at rest, `bandWidth(1)`. */
export function bandWidth(u: number, pulse = 0): number {
  return BAND_THICKNESS * NOMINAL_BOND_LENGTH * bandWidthAt(u) * (1 - 0.25 * Math.sin(Math.PI * pulse));
}

/** The convex hull of `pts`, anticlockwise (monotone chain). */
export function hull(pts: P[]): P[] {
  const s = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: P, a: P, b: P) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: P[]) => {
    const out: P[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(s), ...half([...s].reverse())];
}

/**
 * The highlight round a bond from `p` to `q`: a band whose ends are rounded,
 * each end as wide as the drawing reaches there (`reach`) and `margin` more,
 * all of it `scale` of that - so a wedge's band widens with the wedge, and a
 * double bond's takes in its second line. Each end's round sits where a plain
 * bond's does, `ext` past the atom at its far side, so a plain bond's band is
 * as it always was. Points in the drawing's coordinates.
 */
export function bandAround(p: P, q: P, reach: BondReach, margin: number, plainHalf: number, ext: number, scale: number): P[] {
  const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const u = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
  const n = { x: -u.y, y: u.x };
  const ends = [
    { at: p, out: { x: -u.x, y: -u.y }, left: reach.left1, right: reach.right1 },
    { at: q, out: u, left: reach.left2, right: reach.right2 },
  ];
  const pts: P[] = [];
  for (const e of ends) {
    const r = scale * ((e.left + e.right) / 2 + margin);
    const across = (scale * (e.left - e.right)) / 2;
    const back = ext - plainHalf;
    const c = {
      x: e.at.x + e.out.x * back + n.x * across,
      y: e.at.y + e.out.y * back + n.y * across,
    };
    for (let i = 0; i < 32; i++) {
      const t = (i / 32) * Math.PI * 2;
      pts.push({ x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) });
    }
  }
  return hull(pts);
}

/** The longest step one frame takes a band's motion, in seconds: a frame held up mid-way (the canvas busy) takes it no further. */
export const BAND_STEP_MOST = 1 / 20;

/**
 * A band's own clock, in milliseconds of the page's time: when it last moved, or null where it is at rest. Its motion is counted in the
 * time between its own frames - never from a frame drawn long before it began, which after a zoom, a pause or a pinch would bring it in
 * all at once, faster or slower each time (no abrupt changes: the maintainer, 2026-11-16).
 */
export type BandClock = { last: number | null };

/**
 * How far a band moves this frame, in seconds: none at the first frame of a motion (it starts where it was), then the time since its last
 * frame, at most `BAND_STEP_MOST`. Its clock is left at rest - null - where `moving` is false, so the next motion starts afresh.
 */
export function bandStep(clock: BandClock, now: number, moving: boolean): number {
  if (!moving) {
    clock.last = null;
    return 0;
  }
  const dt = clock.last == null ? 0 : Math.min(Math.max(0, (now - clock.last) / 1000), BAND_STEP_MOST);
  clock.last = now;
  return dt;
}

/** A band `half` wide either side of a line through `pts`, as an outline: along one side, then back along the other. */
export function bandAlong(pts: readonly P[], half: number): P[] {
  const side = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / len, y: (b.x - a.x) / len, p };
  });
  return [...side.map((s) => ({ x: s.p.x + s.x * half, y: s.p.y + s.y * half })), ...side.reverse().map((s) => ({ x: s.p.x - s.x * half, y: s.p.y - s.y * half }))];
}

/** Where the bond `bond` is in `drawn`: its two atoms' places in it, and its own - each -1 where it is not there. */
export function bondIn(drawn: Pick<DrawnLayout, "atoms" | "bonds">, bond: Pick<Bond, "a" | "b"> | undefined): { i1: number; i2: number; k: number } {
  let i1 = -1;
  let i2 = -1;
  if (bond) {
    for (let i = 0; i < drawn.atoms.length && (i1 < 0 || i2 < 0); i++) {
      if (drawn.atoms[i].id === bond.a) i1 = i;
      if (drawn.atoms[i].id === bond.b) i2 = i;
    }
  }
  const k = i1 < 0 || i2 < 0 ? -1 : drawn.bonds.findIndex((b) => b.a1 === i1 && b.a2 === i2);
  return { i1, i2, k };
}

/**
 * The highlight round the bond `bond` (of `bonds`), found at `at` in `drawn`, `w` wide where it is plain: a key that changes as its
 * shape does, and its outlines - the band round the bond as it is drawn (`bandAround`: a wedge's broad end and a double bond's second
 * line inside it) and an η3-allyl's curve with it (chem/eta). The one shape of a bond pointed at (HoverOverlay2D, `w` as it comes in
 * and pulses) and of a bond selected without its atoms (SelectionShade2D, `w` at rest - `BAND_THICKNESS * BAND_SETTLED` of a bond).
 * Null where the drawing does not have the bond.
 */
export function bondBand(drawn: DrawnLayout, bonds: readonly Bond[], bond: Bond, at: { i1: number; i2: number; k: number }, w: number): { key: string; outlines: () => P[][] } | null {
  if (at.i1 < 0 || at.i2 < 0) return null;
  const L = NOMINAL_BOND_LENGTH;
  const full = BAND_THICKNESS * L * BAND_SETTLED;
  // (as wide as the bonds are drawn: at the zoom they were laid out at)
  const lineHalf = lineHalfOf(drawn.opts, drawn.laidAt);
  const margin = Math.max(0, full / 2 - lineHalf);
  const ext = 0.04 * L;
  const a1 = drawn.atoms[at.i1];
  const a2 = drawn.atoms[at.i2];
  // the bond where it is drawn, and how far its drawing reaches off its
  // line at each end: the band follows that, so neither a wedge's broad
  // end nor a double bond's second line stands out past it
  const drawnReach = at.k >= 0 ? drawn.layout.reach[at.k] : undefined;
  const reach: BondReach = drawnReach ?? { left1: lineHalf, right1: lineHalf, left2: lineHalf, right2: lineHalf };
  const arc = bond.endpoints?.length === 3 ? allylCurveOf(bond, new Map(drawn.atoms.map((a) => [a.id, a])), bonds) : null;
  const key = `${a1.x},${a1.y},${a2.x},${a2.y},${w},${drawn.laidAt},${drawnReach ? JSON.stringify(reach) : ""},${arc ? `${arc[0].x},${arc[0].y},${arc[arc.length - 1].x},${arc[arc.length - 1].y}` : ""}`;
  const outlines = () => {
    const out = [bandAround({ x: a1.x, y: a1.y }, { x: a2.x, y: a2.y }, reach, margin, w / 2, ext, w / full)];
    if (arc) out.push(bandAlong(arc, w / 2));
    return out;
  };
  return { key, outlines };
}

/**
 * The shade of a bond selected without its atoms: its highlight under the pointer as it rests, come in and not pulsing (the
 * maintainer, 2026-12-11: as the shape the pointer brings) - only its colour and its coming and going the selection's own
 * (SelectionShade2D).
 */
export function shadeAlone(drawn: DrawnLayout, bonds: readonly Bond[], bond: Bond, at: { i1: number; i2: number; k: number }): ReturnType<typeof bondBand> {
  return bondBand(drawn, bonds, bond, at, bandWidth(1));
}
