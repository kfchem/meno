/** Which of a molecule's frames are drawn with the one shown, how strongly, and where each one's balls and sticks are (together3d): against answers worked out by hand. */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { bondRadiusOf, STYLE_3D, type Style3D } from "../../../../lib/chem/style3d";
import type { Molecule3D } from "../store/types";
import { bentLinesOf, linesOf, solidOf, WORLD_PER_ANGSTROM } from "./molecule3d";
import { domeGeometry } from "./paleMaterial";
import { ALIKE, FAINTEST, frameKey, framesDrawn, framesMost, laidFrame, LARGEST_SHARE, partsOf, roundnessOf, STRONGEST, strengthsOf, thinned, trianglesPerFrame, TRIANGLES_MOST, type Parts } from "./together3d";

/** Methanal and a methyl group's hydrogens left out: C=O with an O-H's hydrogen shown and a C-H's hidden where a look hides them. Two frames: the second's oxygen side turned a quarter about z. */
const m: Molecule3D = {
  id: 1,
  at: { x: 0, y: 0 },
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "O", x: 1.4, y: 0, z: 0 },
    { el: "H", x: -1, y: 0, z: 0 },
    { el: "H", x: 1.4, y: 1, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
    { a1: 1, a2: 3, order: 1 },
  ],
  frames: [[0, 0, 0, 0, 1.4, 0, 0, -1, 0, -1, 1.4, 0]],
};
const withLook = (o: Partial<Style3D["primary"]>, both = false): Style3D => ({ ...STYLE_3D, primary: { ...STYLE_3D.primary, ...o }, ...(both ? { secondary: { ...STYLE_3D.secondary, ...o } } : {}) });
const laidOf = (m: Molecule3D, style: Style3D, frame: number, look: "primary" | "secondary" = "primary") => {
  const solid = solidOf(m, style);
  const lineBond = m.bonds.flatMap((b, i) => Array.from({ length: linesOf(b.order) }, () => i));
  const parts = partsOf(solid, m.bonds, lineBond, bentLinesOf(m, solid), look);
  return { solid, parts, laid: laidFrame({ drawn: m, solid, style, look, fb: null, lineBond, parts }, frame) };
};
/** An instance's place, and how long its three axes are. */
const read = (a: Float32Array, k: number) => {
  const c = Array.from(a.subarray(16 * k, 16 * k + 16));
  return { at: c.slice(12, 15), long: [0, 4, 8].map((i) => Math.hypot(c[i], c[i + 1], c[i + 2])), up: c.slice(4, 7) };
};

describe("how strongly each conformer is drawn", () => {
  it("the likeliest strongest, a tenth as likely halfway, a hundredth or less faintest; none as strong as the one shown", () => {
    const s = strengthsOf(5, [0.8, 0.08, 0.008, 0.0001, 0]);
    expect(s[0]).toBeCloseTo(STRONGEST, 6);
    expect(s[1]).toBeCloseTo((STRONGEST + FAINTEST) / 2, 6);
    for (const i of [2, 3, 4]) expect(s[i]).toBeCloseTo(FAINTEST, 6);
    expect(STRONGEST).toBeLessThan(0.6);
    expect(FAINTEST).toBeGreaterThan(0.15);
  });
  it("all alike where nothing says which is likelier", () => {
    expect(Array.from(strengthsOf(3))).toEqual([ALIKE, ALIKE, ALIKE].map(Math.fround));
    expect(Array.from(strengthsOf(3, undefined, true))).toEqual([ALIKE, ALIKE, ALIKE].map(Math.fround));
  });
  it("by its share: in proportion to it, half as likely half as strong - 50, 25 and 25%; 90, 9 and 1%", () => {
    const of = (...shares: number[]) => Array.from(strengthsOf(shares.length, shares, true), (s) => s / LARGEST_SHARE);
    const is = (got: number[], want: number[]) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 6));
    is(of(0.5, 0.25, 0.25), [1, 1 / 2, 1 / 2]);
    is(of(0.9, 0.09, 0.01), [1, 1 / 10, 1 / 90]);
    // (whatever they add up to, and in whatever order; no least strength: of no share, not there)
    is(of(0.01, 0.02, 0), [1 / 2, 1, 0]);
    is(of(0, 0), [0, 0]);
    // the likeliest stronger than it is as is usual, and still clearly paler than the one shown
    expect(LARGEST_SHARE).toBeGreaterThan(STRONGEST);
    expect(LARGEST_SHARE).toBeLessThan(0.7);
  });
});

describe("which frames are drawn", () => {
  it("all of them, the likeliest first; as they come, where none is likelier", () => {
    expect(framesDrawn(4, 10, [0.1, 0.5, 0.1, 0.3])).toEqual([1, 3, 0, 2]);
    expect(framesDrawn(4, 4)).toEqual([0, 1, 2, 3]);
  });
  it("of more than there is room for, the likeliest - or as many, evenly from the first to the last", () => {
    expect(framesDrawn(4, 2, [0.1, 0.5, 0.1, 0.3])).toEqual([1, 3]);
    expect(framesDrawn(9, 3)).toEqual([0, 4, 8]);
    expect(framesDrawn(9, 1)).toEqual([0]);
  });
  it("a hundred conformers of a drug's size are all drawn, and as many as ever come to no more triangles than a card draws well", () => {
    // (63 atoms, 66 bonds of which 18 are drawn as two lines: 84 sticks)
    const drug: Parts = { atoms: new Int32Array(63), straight: new Int32Array(84), bent: new Int32Array(0) };
    expect(framesMost(drug, false)).toBeGreaterThan(100);
    expect(roundnessOf(drug, 100, false)).toBeGreaterThanOrEqual(12);
    expect(roundnessOf(drug, 5, false)).toBe(32);
    for (const outlined of [false, true]) {
      const n = framesMost(drug, outlined);
      expect(n * trianglesPerFrame(drug, roundnessOf(drug, n, outlined), outlined)).toBeLessThanOrEqual(TRIANGLES_MOST);
    }
    expect(framesMost(drug, true)).toBeLessThan(framesMost(drug, false));
    // (a stick 8 round, its ends open: 16 triangles; its line as many again)
    const stick: Parts = { atoms: new Int32Array(0), straight: new Int32Array(1), bent: new Int32Array(0) };
    expect([trianglesPerFrame(stick, 8, false), trianglesPerFrame(stick, 8, true), trianglesPerFrame(stick, 12, false)]).toEqual([16, 32, 48]);
    // (a frame of ribbons counts theirs)
    expect(framesMost({ ...drug, atoms: new Int32Array(0), straight: new Int32Array(0) }, false, 15_000)).toBe(100);
  });
  it("a ball counts the triangles its dome has: half a ball about z, its rim as wide as the ball", () => {
    for (const s of [8, 12, 16, 24, 32]) {
      const g = domeGeometry(s);
      expect(trianglesPerFrame({ atoms: new Int32Array(1), straight: new Int32Array(0), bent: new Int32Array(0) }, s, false)).toBe(g.index!.count / 3);
      const p = g.getAttribute("position");
      let least = 1;
      let wide = 0;
      for (let i = 0; i < p.count; i++) {
        expect(Math.hypot(p.getX(i), p.getY(i), p.getZ(i))).toBeCloseTo(1, 5);
        least = Math.min(least, p.getZ(i));
        wide = Math.max(wide, Math.hypot(p.getX(i), p.getY(i)));
      }
      expect(least).toBeCloseTo(0, 5);
      expect(wide).toBeCloseTo(1, 5);
      // (every triangle outward: seen from the viewer's side)
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, g.index!.getX(k)));
      expect(new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).dot(a)).toBeGreaterThan(0);
    }
  });
});

describe("a frame laid out", () => {
  it("each atom's ball as large as the look has it, where that frame has it; each bond's stick from one to the other", () => {
    const { solid, parts, laid } = laidOf(m, STYLE_3D, 1);
    expect(Array.from(parts.atoms)).toEqual([0, 1, 2, 3]);
    expect(Array.from(parts.straight)).toEqual([0, 1, 2]);
    // (about the frame's own centre, as the molecule's frames are)
    const p = solid.frames[1];
    parts.atoms.forEach((i, k) => {
      const b = read(laid.balls, k);
      b.at.forEach((v, c) => expect(v).toBeCloseTo(p[3 * i + c], 5));
      b.long.forEach((v) => expect(v).toBeCloseTo(solid.radii.primary[i], 5));
    });
    expect(solid.radii.primary[1]).toBeGreaterThan(solid.radii.primary[2]);
    // the C-O stick: 1.4 angstroms long at the most (its ends within its balls), along y in this frame, as thick as the look's bonds
    const s = read(laid.straight, 0);
    expect(s.long[1]).toBeLessThanOrEqual(1.4 * WORLD_PER_ANGSTROM + 1e-6);
    expect(s.long[1]).toBeGreaterThan(0.9 * WORLD_PER_ANGSTROM);
    expect(s.long[0]).toBeCloseTo(bondRadiusOf(STYLE_3D.primary) * WORLD_PER_ANGSTROM, 5);
    expect(Math.abs(s.up[1]) / s.long[1]).toBeCloseTo(1, 5);
    expect(s.at[0]).toBeCloseTo(p[0], 5);
  });

  it("the hydrogens a look hides are not drawn, nor their bonds; those it shows are", () => {
    const { parts } = laidOf(m, withLook({ hydrogens: "carbonHidden" }, true), 1);
    expect(Array.from(parts.atoms)).toEqual([0, 1, 3]);
    expect(Array.from(parts.straight)).toEqual([0, 2]);
    // hidden in one look alone: there to grow into the other, of no size
    const one = laidOf(m, withLook({ hydrogens: "carbonHidden" }), 1);
    expect(Array.from(one.parts.atoms)).toEqual([0, 1, 2, 3]);
    expect(read(one.laid.balls, 2).long).toEqual([0, 0, 0]);
    expect(read(one.laid.straight, 1).long[0]).toBe(0);
    expect(read(one.laid.balls, 3).long[0]).toBeGreaterThan(0);
  });

  it("in the molecule's look: a space-filling one's balls as large as its atoms, a double bond as two sticks", () => {
    const space = laidOf(m, STYLE_3D, 0, "secondary");
    const balls = laidOf(m, STYLE_3D, 0, "primary");
    expect(read(space.laid.balls, 0).long[0]).toBeGreaterThan(3 * read(balls.laid.balls, 0).long[0]);
    const double = { ...m, bonds: [{ ...m.bonds[0], order: 2 }, m.bonds[1], m.bonds[2]] } as Molecule3D;
    const two = laidOf(double, STYLE_3D, 0);
    expect(two.parts.straight.length + two.parts.bent.length).toBe(4);
  });

  it("a bond a frame has not is no stick there", () => {
    const solid = solidOf(m, STYLE_3D);
    const parts = partsOf(solid, m.bonds, [0, 1, 2], null, "primary");
    const fb = { present: [Uint8Array.of(1, 1, 1), Uint8Array.of(0, 1, 1)] } as never;
    const laid = laidFrame({ drawn: m, solid, style: STYLE_3D, look: "primary", fb, lineBond: [0, 1, 2], parts }, 1);
    expect(read(laid.straight, 0).long[0]).toBe(0);
    expect(read(laid.straight, 1).long[0]).toBeGreaterThan(0);
  });

  it("atoms drawn already are kept, to go out as they came", () => {
    const hiding = withLook({ hydrogens: "carbonHidden" }, true);
    const was = laidOf(m, STYLE_3D, 0).parts;
    expect(Array.from(partsOf(solidOf(m, hiding), m.bonds, [0, 1, 2], null, "primary", was).atoms)).toEqual([0, 1, 2, 3]);
  });

  it("one coming in grows from where it stands; one frame is told from another by where its atoms are", () => {
    const { solid, laid } = laidOf(m, STYLE_3D, 1);
    const none = thinned(laid.balls, false);
    expect(read(none, 1).at).toEqual(read(laid.balls, 1).at);
    expect(read(none, 1).long).toEqual([0, 0, 0]);
    const stick = thinned(laid.straight, true);
    expect(read(stick, 0).long[0]).toBe(0);
    expect(read(stick, 0).long[1]).toBeCloseTo(read(laid.straight, 0).long[1], 6);
    expect(frameKey(solid.frames[0])).not.toBe(frameKey(solid.frames[1]));
    expect(frameKey(solid.frames[1])).toBe(frameKey(Float32Array.from(solid.frames[1])));
  });
});
