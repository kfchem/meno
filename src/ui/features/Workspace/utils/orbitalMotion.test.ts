import { describe, expect, it } from "vitest";
import { DURATION } from "../../../theme/motion";
import { FREE_BLEND_S } from "./angleSpring";
import { AT_REST, laidShown, lyingOf, orbitalFrame, orbitalMoved, type Lying, type OrbitalMotion } from "./orbitalMotion";
import type { OrbitalLaid } from "./orbitals";

// An orbital on its way to where it has come to lie (docs/EDITOR-2D.md, *Orbital lobes*): it is shown first where it was, whatever has
// caught it, and comes to rest where it lies.

const at = (more: Partial<Lying> = {}): Lying => ({ x: 0, y: 0, way: 0, long: 1.5, bond: 1.5, size: 1, ...more });
const laid = (l: Lying): OrbitalLaid => ({ about: { x: l.x, y: l.y }, way: l.way, long: l.long, bond: l.bond, size: l.size });
/** The frames of a motion at 60 a second, till it rests: what is shown at each of them. */
const frames = (m: OrbitalMotion, to: Lying) => {
  const seen: Lying[] = [lyingOf(laidShown(laid(to), m))];
  let last = m;
  while (last !== AT_REST && seen.length < 400) {
    last = orbitalFrame(last, 1 / 60);
    seen.push(lyingOf(laidShown(laid(to), last)));
  }
  return seen;
};

describe("caught, and let go", () => {
  const from = at({ x: 3, y: 4, way: 90 });
  const to = at({ x: 3.5, y: 3.6, way: 120 });
  it("is shown where it was, then springs there past it a little, and rests exactly there", () => {
    const { motion, turnedAbout } = orbitalMoved(AT_REST, "p", from, to, "spring");
    expect(turnedAbout).toBe(false);
    const seen = frames(motion, to);
    for (const k of ["x", "y", "way", "size", "long"] as const) expect(seen[0][k]).toBeCloseTo(from[k], 9);
    expect(Math.max(...seen.map((s) => s.x))).toBeGreaterThan(to.x);
    expect(Math.max(...seen.map((s) => s.way))).toBeGreaterThan(to.way);
    expect(seen[seen.length - 1]).toEqual(to);
    // (no jump: never as much as two fifths of the way in a frame; at rest within a second)
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i].x - seen[i - 1].x)).toBeLessThan(0.5 * 0.4);
    expect(seen.length).toBeLessThan(60);
  });
  it("let go again on the way, it goes on from where it is shown", () => {
    let { motion } = orbitalMoved(AT_REST, "p", from, to, "spring");
    motion = orbitalFrame(orbitalFrame(motion, 1 / 60), 1 / 60);
    const shown = lyingOf(laidShown(laid(to), motion));
    const back = orbitalMoved(motion, "p", to, from, "spring").motion;
    const seen = frames(back, from);
    expect(seen[0].x).toBeCloseTo(shown.x, 9);
    expect(seen[0].way).toBeCloseTo(shown.way, 9);
    expect(back.speed).toEqual(motion.speed);
    expect(seen[seen.length - 1]).toEqual(from);
  });
  it("turns by the shorter way round", () => {
    const { motion } = orbitalMoved(AT_REST, "sp3", at({ way: 350 }), at({ way: 20 }), "spring");
    expect(motion.off.way).toBeCloseTo(-30, 9);
  });
});

describe("a bond's orbital, the same either way along its bond", () => {
  it("is never turned more than a quarter: taken the other way round, its phases changing places", () => {
    const over = orbitalMoved(AT_REST, "pi", at({ way: 0 }), at({ way: 150 }), "spring");
    expect(over.turnedAbout).toBe(true);
    expect(over.motion.off.way).toBeCloseTo(30, 9);
    const under = orbitalMoved(AT_REST, "sigma", at({ way: 0 }), at({ way: 60 }), "spring");
    expect(under.turnedAbout).toBe(false);
    expect(under.motion.off.way).toBeCloseTo(-60, 9);
    expect(orbitalMoved(AT_REST, "p", at({ way: 0 }), at({ way: 150 }), "spring").turnedAbout).toBe(false);
  });
});

describe("eased, and moved with what moves it", () => {
  it("eases there in as long as the drawing goes anywhere, never past it", () => {
    const { motion } = orbitalMoved(AT_REST, "p", at({ size: 1 }), at({ size: 1.35 }), "glide");
    const seen = frames(motion, at({ size: 1.35 }));
    expect(seen[0].size).toBeCloseTo(1, 9);
    for (let i = 1; i < seen.length; i++) expect(seen[i].size).toBeGreaterThanOrEqual(seen[i - 1].size - 1e-9);
    expect(Math.max(...seen.map((s) => s.size))).toBeLessThanOrEqual(1.35 + 1e-9);
    expect((seen.length - 1) / 60).toBeGreaterThanOrEqual(DURATION.move);
    expect((seen.length - 2) / 60).toBeLessThan(DURATION.move + 1 / 60);
  });
  it("let go of its steps, eases to the pointer as a bond does", () => {
    const { motion } = orbitalMoved(AT_REST, "p", at({ way: 45 }), at({ way: 47 }), "freed");
    expect(motion.ease!.lasts).toBe(FREE_BLEND_S);
  });
  it("with the pointer: there at once, and what was on its way goes on", () => {
    expect(orbitalMoved(AT_REST, "p", at(), at({ x: 2, way: 40 }), "with").motion).toBe(AT_REST);
    const { motion } = orbitalMoved(AT_REST, "p", at(), at({ x: 1 }), "spring");
    expect(orbitalMoved(motion, "p", at({ x: 1 }), at({ x: 2 }), "with").motion).toBe(motion);
  });
  it("at rest, nothing is made anew", () => {
    const l = laid(at());
    expect(laidShown(l, AT_REST)).toBe(l);
    expect(orbitalFrame(AT_REST, 1 / 60)).toBe(AT_REST);
  });
});
