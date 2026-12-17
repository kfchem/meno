import { describe, expect, it } from "vitest";
import { AXIS_REACH, BOTH_ENDS_REACH, bondMoveSnap, computeMoveSnap, heldFromOneSide, onOneAxis } from "./moveSnap";
import { DROP_REACH } from "./dropMerge";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Model } from "../store/types";

// A bond dragged by itself (docs/EDITOR-2D.md, *A bond dragged*): where `bondMoveSnap` puts it - the shift its two atoms go by - known
// answers worked out by hand on drawings of the drawing's own bond length L, at the drawing's angles.

const L = NOMINAL_BOND_LENGTH;
const H = Math.sqrt(3) / 2; // 0.8660254
const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 as const, stereo: "none" as const });
const snap = { free: false, shift: false };
const way = (x: number, y: number) => ({ x: x * L, y: y * L });
const at = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;
const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
/** The direction from `p` to `q`, in degrees. */
const deg = (p: { x: number; y: number }, q: { x: number; y: number }) => (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
/** The drawing with the bond's two atoms shifted by `s`. */
const shifted = (m: Model, bondId: number, s: { x: number; y: number }): Model => {
  const b = m.bonds.find((x) => x.id === bondId)!;
  return { ...m, atoms: m.atoms.map((a) => (a.id === b.a || a.id === b.b ? { ...a, x: a.x + s.x, y: a.y + s.y } : a)) };
};
/** Whether no atom of the bond `bondId` is on another atom (within `DROP_REACH` bond lengths). */
const offAtoms = (m: Model, bondId: number) => {
  const b = m.bonds.find((x) => x.id === bondId)!;
  return [b.a, b.b].every((e) => m.atoms.every((o) => o.id === b.a || o.id === b.b || dist(o, at(m, e)) > DROP_REACH * L));
};

/** A zigzag chain of four: 1, 2, 3, 4; bonds 11 (1-2), 12 (2-3, the middle one), 13 (3-4). */
const chain = (): Model => ({
  atoms: [atom(1, 0, 0), atom(2, H * L, 0.5 * L), atom(3, 2 * H * L, 0), atom(4, 3 * H * L, 0.5 * L)],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4)],
});
/** A regular ring of six about (0, 0): atoms 1 to 6 at 30, 90, 150, 210, 270 and 330 degrees; bond 100 + i from atom i + 1 to the next, 105 the upright one at the right (6-1). */
const hexagon = (): Model => {
  const atoms = [30, 90, 150, 210, 270, 330].map((d, i) => atom(i + 1, L * Math.cos((d * Math.PI) / 180), L * Math.sin((d * Math.PI) / 180)));
  return { atoms, bonds: atoms.map((a, i) => bond(100 + i, a.id, atoms[(i + 1) % 6].id)) };
};
/** Two rings of six fused at the hexagon's bond 105 (atoms 6 and 1): the second ring's atoms 7 to 10 to the right. */
const fused = (): Model => {
  const h = hexagon();
  const c = 2 * H * L;
  return {
    atoms: [...h.atoms, atom(7, c + H * L, 0.5 * L), atom(8, c, L), atom(9, c, -L), atom(10, c + H * L, -0.5 * L)],
    bonds: [...h.bonds, bond(201, 1, 8), bond(202, 8, 7), bond(203, 7, 10), bond(204, 10, 9), bond(205, 9, 6)],
  };
};
/** Acetone: the carbonyl carbon 1 at (0, 0) with its methyls 2 and 3 below, its O (4) above; bond 13 the C=O. */
const acetone = (): Model => ({
  atoms: [atom(1, 0, 0), atom(2, -H * L, -0.5 * L), atom(3, H * L, -0.5 * L), atom(4, 0, L, "O")],
  bonds: [bond(11, 1, 2), bond(12, 1, 3), bond(13, 1, 4)],
});

describe("a bond dragged by itself", () => {
  it("of a chain: one end's other bond comes to the drawing's length and to a 30-degree step, the bond keeping its length and direction", () => {
    const m = chain();
    // (pulled down: atom 2 to straight right of atom 1, one bond length; the bond 2-3 as it was)
    const down = bondMoveSnap(m, 12, way(0, -0.6), snap);
    expect(down.follows).toBe(false);
    expect(down.shift.x).toBeCloseTo((1 - H) * L, 9); // 0.2411543
    expect(down.shift.y).toBeCloseTo(-0.5 * L, 9); // -0.9
    const d = shifted(m, 12, down.shift);
    expect(dist(at(d, 1), at(d, 2))).toBeCloseTo(L, 9);
    expect(deg(at(d, 1), at(d, 2))).toBeCloseTo(0, 9);
    expect(dist(at(d, 2), at(d, 3))).toBeCloseTo(L, 9);
    expect(deg(at(d, 2), at(d, 3))).toBeCloseTo(-30, 9);
    // (pulled up: atom 3 straight left of atom 4)
    const up = bondMoveSnap(m, 12, way(0, 0.6), snap);
    expect(up.shift.x).toBeCloseTo(-(1 - H) * L, 9);
    expect(up.shift.y).toBeCloseTo(0.5 * L, 9);
    const u = shifted(m, 12, up.shift);
    expect(dist(at(u, 4), at(u, 3))).toBeCloseTo(L, 9);
    expect(deg(at(u, 4), at(u, 3))).toBeCloseTo(180, 9);
  });

  it("of a ring: stays in the ring - regular at both ends - until pulled past BOTH_ENDS_REACH, then goes to a place regular at one end", () => {
    const m = hexagon();
    // (0.32 bond lengths from the ring's place, 0.20 from the nearest place of one end: the ring's taken)
    const near = way(0.1, 0.3);
    expect(Math.hypot(near.x, near.y)).toBeLessThan(BOTH_ENDS_REACH * L);
    expect(bondMoveSnap(m, 105, near, snap)).toEqual({ shift: { x: 0, y: 0 }, follows: false });
    // (further: atom 1 straight right of atom 2, one bond length; atom 6 at (L, 0), its bond to atom 5 stretched to root 2 bond lengths)
    const far = bondMoveSnap(m, 105, way(0.1, 0.6), snap);
    expect(far.shift.x).toBeCloseTo((1 - H) * L, 9);
    expect(far.shift.y).toBeCloseTo(0.5 * L, 9);
    const f = shifted(m, 105, far.shift);
    expect(dist(at(f, 2), at(f, 1))).toBeCloseTo(L, 9);
    expect(deg(at(f, 2), at(f, 1))).toBeCloseTo(0, 9);
    expect(dist(at(f, 5), at(f, 6))).toBeCloseTo(Math.SQRT2 * L, 9);
    // (pulled straight out of the ring past halfway to a bond length: out by one, the ring's own place out - below)
    const out = bondMoveSnap(m, 105, way(0.6, 0), snap);
    expect(out.shift.x).toBeCloseTo(L, 9);
    expect(out.shift.y).toBeCloseTo(0, 9);
  });

  it("of two fused rings: stays where both rings are regular, pulled a little", () => {
    const m = fused();
    for (const w of [way(0.2, 0), way(0.6, 0), way(-0.3, 0.1)]) expect(bondMoveSnap(m, 105, w, snap).shift).toEqual({ x: 0, y: 0 });
  });

  it("with one end bonded to nothing else: goes where that end, dragged alone, snaps to (computeMoveSnap), the other carried", () => {
    const m = acetone();
    const alone: Model = { atoms: m.atoms.filter((a) => a.id !== 4), bonds: m.bonds.filter((b) => b.id !== 13) };
    for (const w of [way(0, 0.5), way(0.6, 0.6), way(0.4, 0.2), way(-0.7, 0.3)]) {
      const s = bondMoveSnap(m, 13, w, snap).shift;
      const p = computeMoveSnap(alone, 1, w);
      expect(s.x).toBeCloseTo(p.px, 9);
      expect(s.y).toBeCloseTo(p.py, 9);
    }
    // (known: pulled up by half a bond length, the carbon half a bond length up, its two bonds alike)
    const s = bondMoveSnap(m, 13, way(0, 0.5), snap).shift;
    expect(s.x).toBeCloseTo(0, 9);
    expect(s.y).toBeCloseTo(0.5 * L, 9);
  });

  it("with no other bond at either end - a whole structure - goes as the pointer goes, up against an atom in its way", () => {
    const m: Model = { atoms: [atom(1, 0, 0), atom(2, L, 0), atom(3, 3 * L, 0, "N")], bonds: [bond(11, 1, 2)] };
    expect(bondMoveSnap(m, 11, way(1.3, -0.6), snap)).toEqual({ shift: way(1.3, -0.6), follows: true });
    // (toward the N: atom 2 stops short of it, off it by DROP_REACH, within a twentieth of a bond length more)
    const s = bondMoveSnap(m, 11, way(2, 0.1), snap);
    expect(s.follows).toBe(true);
    const end = { x: L + s.shift.x, y: s.shift.y };
    expect(dist(end, at(m, 3))).toBeGreaterThan(DROP_REACH * L);
    expect(dist(end, at(m, 3))).toBeLessThanOrEqual((DROP_REACH + 0.05 * Math.hypot(2, 0.1)) * L);
    expect(s.shift.y / s.shift.x).toBeCloseTo(0.05, 9);
  });

  it("is never put with an end on another atom", () => {
    for (const [m, id] of [
      [chain(), 12],
      [hexagon(), 105],
      [fused(), 105],
      [acetone(), 13],
      [acetone(), 11],
    ] as const) {
      for (let i = -12; i <= 12; i++) {
        for (let j = -12; j <= 12; j++) {
          for (const how of [snap, { free: true, shift: false }, { free: false, shift: true }]) {
            const s = bondMoveSnap(m, id, way(i / 4, j / 4), how).shift;
            if (s.x || s.y) expect(offAtoms(shifted(m, id, s), id), `bond ${id}, way (${i / 4}, ${j / 4}) L, ${JSON.stringify(how)}`).toBe(true);
          }
        }
      }
    }
  });

  it("freed - a pause, or the key that holds the guides off - goes as the pointer goes; onto an atom, it keeps to the drawing's places", () => {
    const m = chain();
    expect(bondMoveSnap(m, 12, way(0.37, 0.81), { free: true, shift: false })).toEqual({ shift: way(0.37, 0.81), follows: true });
    // (atom 3 onto atom 1: a place of the drawing's instead, no end on an atom)
    const onto = { x: -2 * H * L + 0.1 * L, y: 0.05 * L };
    const s = bondMoveSnap(m, 12, onto, { free: true, shift: false });
    expect(s.follows).toBe(false);
    expect(offAtoms(shifted(m, 12, s.shift), 12)).toBe(true);
    expect(s.shift).toEqual(bondMoveSnap(m, 12, onto, snap).shift);
  });

  it("with Shift: across or up and down, the way it has gone most - to the drawing's places on that line, else along it", () => {
    expect(onOneAxis({ x: 3, y: -2 }, true)).toEqual({ x: 3, y: 0 });
    expect(onOneAxis({ x: 1, y: -2 }, true)).toEqual({ x: 0, y: -2 });
    expect(onOneAxis({ x: 1, y: -2 }, false)).toEqual({ x: 1, y: -2 });
    const shift = { free: false, shift: true };
    const m = chain();
    // (along the line, no place near: as the pointer goes, across only)
    expect(bondMoveSnap(m, 12, way(0.5, 0.2), shift)).toEqual({ shift: way(0.5, 0), follows: true });
    // (near where it was, regular at both ends: kept there)
    expect(bondMoveSnap(m, 12, way(0.2, 0.1), shift).shift).toEqual({ x: 0, y: 0 });
    // (the ring's bond pulled up: atom 1 to its place one step round atom 2, within AXIS_REACH of the line's point - a place across from it
    //  without Shift)
    const h = hexagon();
    const up = bondMoveSnap(h, 105, way(0.3, 0.9), shift);
    expect(Math.abs(up.shift.y - L)).toBeLessThan(AXIS_REACH * L + 0.1 * L);
    expect(up.follows).toBe(false);
    expect(up.shift.x).toBeCloseTo(0, 9);
    expect(up.shift.y).toBeCloseTo(L, 9);
    const u = shifted(h, 105, up.shift);
    expect(dist(at(u, 2), at(u, 1))).toBeCloseTo(L, 9);
    expect(deg(at(u, 2), at(u, 1))).toBeCloseTo(30, 9);
    expect(bondMoveSnap(h, 105, way(0.3, 0.6), shift)).toEqual({ shift: way(0, 0.6), follows: true });
    const free = bondMoveSnap(h, 105, way(0.3, 0.6), snap);
    expect(free.shift.x).toBeCloseTo((1 - H) * L, 9);
    // (along the line onto an atom - atom 2 onto atom 4 - it stops short of it: across only, off it by DROP_REACH)
    const s = bondMoveSnap(m, 12, way(1.6, 0.3), shift);
    expect(s.shift.y).toBe(0);
    expect(s.shift.x).toBeCloseTo(1.3 * L, 9);
    expect(offAtoms(shifted(m, 12, s.shift), 12)).toBe(true);
  });
});

/** An equilateral triangle: its corner 1 at (0, 0), 2 and 3 above it; bond 12 the top one (2-3). */
const triangle = (): Model => ({
  atoms: [atom(1, 0, 0), atom(2, -0.5 * L, H * L), atom(3, 0.5 * L, H * L)],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 1)],
});
/** A square: 1 (0, 0), 2 (L, 0), 3 (L, L), 4 (0, L); bond 13 the top one (3-4). */
const square = (): Model => ({
  atoms: [atom(1, 0, 0), atom(2, L, 0), atom(3, L, L), atom(4, 0, L)],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4), bond(14, 4, 1)],
});
/** A regular ring of five with its top bond across: atoms 1 to 5 at 54, 126, 198, 270 and 342 degrees about (0, 0); bond 11 the top one (1-2). */
const pentagon = (): Model => {
  const R = L / (2 * Math.sin(Math.PI / 5));
  const atoms = [54, 126, 198, 270, 342].map((d, i) => atom(i + 1, R * Math.cos((d * Math.PI) / 180), R * Math.sin((d * Math.PI) / 180)));
  return { atoms, bonds: atoms.map((a, i) => bond(11 + i, a.id, atoms[(i + 1) % 5].id)) };
};
/** A chain of four turned cis, a U: 1 and 4 below 2 and 3; bond 12 the middle one (2-3). */
const cisChain = (): Model => ({
  atoms: [atom(1, 0, 0), atom(2, 0.5 * L, H * L), atom(3, 1.5 * L, H * L), atom(4, 2 * L, 0)],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4)],
});
/** The hexagon with a methyl (7) on atom 1, straight out from the ring's middle. */
const toluene = (): Model => {
  const h = hexagon();
  const a1 = at(h, 1);
  return { atoms: [...h.atoms, atom(7, 2 * a1.x, 2 * a1.y)], bonds: [...h.bonds, bond(200, 1, 7)] };
};
/** The way a bond is pulled straight out, as `heldFromOneSide` has it, for the bond `id`. */
const outOf = (m: Model, id: number) => {
  const b = m.bonds.find((x) => x.id === id)!;
  return heldFromOneSide(m, at(m, b.a), at(m, b.b), L);
};

describe("a bond held from one side only, pulled straight out to the other - a ring's bond out of its ring", () => {
  it("of a benzene's ring: out by one bond length, the bonds to its neighbours stretched alike on the drawing's 15-degree half steps", () => {
    const m = hexagon();
    // (the upright bond at the right, its ring to the left: out is to the right)
    const o = outOf(m, 105)!;
    expect(o.x).toBeCloseTo(1, 12);
    expect(o.y).toBeCloseTo(0, 12);
    const s = bondMoveSnap(m, 105, way(0.6, 0.05), snap);
    expect(s.follows).toBe(false);
    expect(s.shift.x).toBeCloseTo(L, 9);
    expect(s.shift.y).toBeCloseTo(0, 9);
    const d = shifted(m, 105, s.shift);
    // (the bond as it was: upright, one bond length)
    expect(dist(at(d, 6), at(d, 1))).toBeCloseTo(L, 9);
    expect(deg(at(d, 6), at(d, 1))).toBeCloseTo(90, 9);
    // (its neighbours' bonds: root (2 + root 3) bond lengths, 1.9318517, at -15 and 15 degrees)
    expect(dist(at(d, 2), at(d, 1))).toBeCloseTo(Math.sqrt(2 + Math.sqrt(3)) * L, 9);
    expect(dist(at(d, 5), at(d, 6))).toBeCloseTo(Math.sqrt(2 + Math.sqrt(3)) * L, 9);
    expect(deg(at(d, 2), at(d, 1))).toBeCloseTo(-15, 9);
    expect(deg(at(d, 5), at(d, 6))).toBeCloseTo(15, 9);
  });

  it("every bond length out, as far as the pointer goes; nearer home than one out, it stays", () => {
    const m = hexagon();
    for (const [w, k] of [
      [way(0.3, 0), 0], // (within BOTH_ENDS_REACH of home: home)
      [way(0.45, 0), 0], // (nearer home than one bond length out)
      [way(0.55, 0), 1],
      [way(1.7, 0.2), 2],
      [way(3.6, -0.3), 4],
    ] as const) {
      const s = bondMoveSnap(m, 105, w, snap).shift;
      expect(s.x, `way (${w.x / L}, ${w.y / L}) L`).toBeCloseTo(k * L, 9);
      expect(s.y, `way (${w.x / L}, ${w.y / L}) L`).toBeCloseTo(0, 9);
    }
  });

  it("of a cyclopropane, a cyclobutane and a cyclopentane: straight out, the bonds to its neighbours alike", () => {
    // (the triangle's top bond out by one: its corner's angle 30 degrees, the two at 75 and 105)
    const t = shifted(triangle(), 12, bondMoveSnap(triangle(), 12, way(0.05, 0.6), snap).shift);
    expect(at(t, 2).y).toBeCloseTo((H + 1) * L, 9);
    expect(at(t, 2).x).toBeCloseTo(-0.5 * L, 9);
    expect(deg(at(t, 1), at(t, 2))).toBeCloseTo(105, 9);
    expect(deg(at(t, 1), at(t, 3))).toBeCloseTo(75, 9);
    // (the square's top bond out by two: its sides upright, three bond lengths)
    const sq = bondMoveSnap(square(), 13, way(0.1, 1.6), snap).shift;
    expect(sq.x).toBeCloseTo(0, 9);
    expect(sq.y).toBeCloseTo(2 * L, 9);
    const q = shifted(square(), 13, sq);
    expect(deg(at(q, 2), at(q, 3))).toBeCloseTo(90, 9);
    expect(deg(at(q, 1), at(q, 4))).toBeCloseTo(90, 9);
    expect(dist(at(q, 2), at(q, 3))).toBeCloseTo(3 * L, 9);
    // (the ring of five's top bond out by one: its neighbours' bonds root (2 + 2 sin 72) bond lengths, 1.9753767, alike)
    const p = bondMoveSnap(pentagon(), 11, way(-0.05, 0.6), snap).shift;
    expect(p.x).toBeCloseTo(0, 9);
    expect(p.y).toBeCloseTo(L, 9);
    const f = shifted(pentagon(), 11, p);
    expect(dist(at(f, 5), at(f, 1))).toBeCloseTo(Math.sqrt(2 + 2 * Math.sin((72 * Math.PI) / 180)) * L, 9);
    expect(dist(at(f, 3), at(f, 2))).toBeCloseTo(dist(at(f, 5), at(f, 1)), 9);
  });

  it("of a cis chain, a U, as of a ring; never a zigzag's, a shared bond's, or one with an end bonded to nothing else", () => {
    const u = bondMoveSnap(cisChain(), 12, way(0, 0.7), snap).shift;
    expect(u.x).toBeCloseTo(0, 9);
    expect(u.y).toBeCloseTo(L, 9);
    expect(outOf(chain(), 12)).toBeNull();
    expect(outOf(fused(), 105)).toBeNull();
    expect(outOf(acetone(), 13)).toBeNull();
    // (the chain's end bond: its end atom bonded to nothing else goes round as an atom does, its other end's bond to one side)
    expect(outOf(chain(), 13)).toBeNull();
    // (along a straight chain: no side)
    const straight: Model = { atoms: [atom(1, 0, 0), atom(2, L, 0), atom(3, 2 * L, 0), atom(4, 3 * L, 0)], bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4)] };
    expect(outOf(straight, 12)).toBeNull();
  });

  it("with an end bearing a bond out of the ring - a substituent, a ring fused there - none: it would fold that bond back", () => {
    const m = toluene();
    expect(outOf(m, 105)).toBeNull();
    expect(outOf(m, 100)).toBeNull();
    expect(bondMoveSnap(m, 105, way(0.6, 0), snap).shift).toEqual({ x: 0, y: 0 });
    // (the ring's bond on the far side, between two atoms with nothing else on them: out to the left by one)
    const s = bondMoveSnap(m, 102, way(-0.6, 0), snap).shift;
    expect(s.x).toBeCloseTo(-L, 9);
    expect(s.y).toBeCloseTo(0, 9);
    // (two rings fused: a bond at the fused atom none; an outer bond of either ring out)
    const n = fused();
    expect(outOf(n, 100)).toBeNull();
    const right = bondMoveSnap(n, 203, way(0.7, 0), snap).shift;
    expect(right.x).toBeCloseTo(L, 9);
    expect(right.y).toBeCloseTo(0, 9);
  });

  it("with Shift: to its place out on the line, else along it; freed, as the pointer goes - as any bond", () => {
    const m = hexagon();
    const shift = { free: false, shift: true };
    expect(bondMoveSnap(m, 105, way(1.1, 0.2), shift)).toEqual({ shift: { x: expect.closeTo(L, 9), y: expect.closeTo(0, 9) }, follows: false });
    expect(bondMoveSnap(m, 105, way(1.4, 0.2), shift)).toEqual({ shift: way(1.4, 0), follows: true });
    expect(bondMoveSnap(m, 105, way(0.6, 0.1), { free: true, shift: false })).toEqual({ shift: way(0.6, 0.1), follows: true });
  });

  it("is never put with an end on another atom", () => {
    for (const [m, id] of [
      [triangle(), 12],
      [square(), 13],
      [pentagon(), 11],
      [cisChain(), 12],
      [toluene(), 102],
      [fused(), 203],
    ] as const) {
      for (let i = -12; i <= 12; i++) {
        for (let j = -12; j <= 12; j++) {
          for (const how of [snap, { free: true, shift: false }, { free: false, shift: true }]) {
            const s = bondMoveSnap(m, id, way(i / 4, j / 4), how).shift;
            if (s.x || s.y) expect(offAtoms(shifted(m, id, s), id), `bond ${id}, way (${i / 4}, ${j / 4}) L, ${JSON.stringify(how)}`).toBe(true);
          }
        }
      }
    }
  });
});
