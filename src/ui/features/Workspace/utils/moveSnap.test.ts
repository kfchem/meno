import { describe, expect, it } from "vitest";
import { computeMoveSnap } from "./moveSnap";
import { dropOutcome } from "./dropOutcome";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Model } from "../store/types";

const L = NOMINAL_BOND_LENGTH;
const H = Math.sqrt(3) / 2; // 0.8660254
const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 as const, stereo: "none" as const });
const none = { x: 0, y: 0 };
const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);

/** A three-membered ring: 1 and 2 bonded, 3 (the atom dragged, element `el`) bonded to both, held at `at`. */
const threeRing = (at: { x: number; y: number }, el = "C"): Model => ({
  atoms: [atom(1, 0, 0), atom(2, L, 0), atom(3, at.x, at.y, el)],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 1)],
});

/** Where the preview springs to: about the snap's centre, one bond length away, toward the snap. */
const previewTarget = (model: Model, id: number, pointer: { x: number; y: number }) => {
  const snap = computeMoveSnap(model, id, pointer);
  const C = snap.center!;
  const a = Math.atan2(snap.py - C.y, snap.px - C.x);
  return { x: C.x + L * Math.cos(a), y: C.y + L * Math.sin(a) };
};

describe("an atom of a ring dragged alone", () => {
  it("comes back to the equilateral place in a three-membered ring, on either side", () => {
    for (const el of ["C", "O", "N"]) {
      const model = threeRing({ x: 0.5 * L, y: 1.1 * L }, el);
      const up = computeMoveSnap(model, 3, { x: 0.5 * L, y: 0.8 * L });
      expect(up.px).toBeCloseTo(0.5 * L, 6);
      expect(up.py).toBeCloseTo(H * L, 6);
      expect(dist({ x: up.px, y: up.py }, { x: 0, y: 0 })).toBeCloseTo(L, 6);
      expect(dist({ x: up.px, y: up.py }, { x: L, y: 0 })).toBeCloseTo(L, 6);
      const down = computeMoveSnap(model, 3, { x: 0.5 * L, y: -0.9 * L });
      expect(down.px).toBeCloseTo(0.5 * L, 6);
      expect(down.py).toBeCloseTo(-H * L, 6);
    }
  });

  it("is dropped where the preview springs to", () => {
    const model = threeRing({ x: 0.5 * L, y: 1.1 * L });
    for (const p of [
      { x: 0.5 * L, y: 0.8 * L },
      { x: 0.45 * L, y: 0.9 * L },
      { x: 0.5 * L, y: -0.9 * L },
    ]) {
      const out = dropOutcome(model, 3, p, none, false);
      expect("move" in out).toBe(true);
      if (!("move" in out)) continue;
      const t = previewTarget(model, 3, p);
      expect(t.x).toBeCloseTo(out.move.x, 6);
      expect(t.y).toBeCloseTo(out.move.y, 6);
    }
  });

  it("comes back to the square's corner in a four-membered ring", () => {
    const model: Model = {
      atoms: [atom(1, 0, 0), atom(2, L, L), atom(3, 0, L), atom(4, 1.2 * L, -0.2 * L)],
      bonds: [bond(11, 1, 3), bond(12, 3, 2), bond(13, 2, 4), bond(14, 4, 1)],
    };
    const p = { x: 1.02 * L, y: 0.03 * L };
    const snap = computeMoveSnap(model, 4, p);
    expect(snap.px).toBeCloseTo(L, 9);
    expect(snap.py).toBeCloseTo(0, 9);
    const out = dropOutcome(model, 4, p, none, false);
    expect(out).toEqual({ move: { x: snap.px, y: snap.py } });
    const t = previewTarget(model, 4, p);
    expect(t.x).toBeCloseTo(L, 9);
    expect(t.y).toBeCloseTo(0, 9);
  });

  it("comes back equilateral in the three-membered ring of a spiro compound", () => {
    // spiro[2.5]octane: the spiro carbon 1 at the origin, its six-membered ring to the left, its three-membered ring (1, 2, 3) to the right
    const c = Math.cos(Math.PI / 6);
    const s = Math.sin(Math.PI / 6);
    // (a regular hexagon of side L centred at (-L, 0): its corner at the origin is the spiro carbon)
    const hexAt = [0, 1, 2, 3, 4, 5].map((k) => ({ x: -L + L * Math.cos((k * Math.PI) / 3), y: L * Math.sin((k * Math.PI) / 3) }));
    const model: Model = {
      atoms: [
        atom(1, 0, 0),
        atom(2, 1.1 * c * L, 0.7 * L),
        atom(3, c * L, -s * L),
        ...hexAt.slice(1).map((p, k) => atom(4 + k, p.x, p.y)),
      ],
      bonds: [
        bond(11, 1, 2),
        bond(12, 2, 3),
        bond(13, 3, 1),
        bond(14, 1, 4),
        bond(15, 4, 5),
        bond(16, 5, 6),
        bond(17, 6, 7),
        bond(18, 7, 8),
        bond(19, 8, 1),
      ],
    };
    const snap = computeMoveSnap(model, 2, { x: 0.85 * L, y: 0.45 * L });
    expect(snap.px).toBeCloseTo(c * L, 6);
    expect(snap.py).toBeCloseTo(s * L, 6);
    expect(dist({ x: snap.px, y: snap.py }, { x: 0, y: 0 })).toBeCloseTo(L, 6);
    expect(dist({ x: snap.px, y: snap.py }, { x: c * L, y: -s * L })).toBeCloseTo(L, 6);
  });

  it("still lands a six-membered ring's corner at 120 degrees", () => {
    // a regular hexagon of side L, corner 1 at (0, L) dragged; its neighbours at (-c L, L/2) and (c L, L/2)
    const c = Math.cos(Math.PI / 6);
    const ring = [0, 1, 2, 3, 4, 5].map((k) => {
      const a = Math.PI / 2 + (k * Math.PI) / 3;
      return { x: L * Math.cos(a), y: L * Math.sin(a) };
    });
    const model: Model = {
      atoms: ring.map((p, k) => atom(k + 1, p.x, p.y)),
      bonds: ring.map((_, k) => bond(11 + k, k + 1, ((k + 1) % 6) + 1)),
    };
    expect(ring[1].x).toBeCloseTo(-c * L, 9);
    for (const dx of [-0.2, -0.1, 0, 0.1, 0.2]) {
      for (const dy of [-0.15, 0, 0.15, 0.25]) {
        const p = { x: dx * L, y: (1 + dy) * L };
        const snap = computeMoveSnap(model, 1, p);
        expect(snap.px).toBeCloseTo(0, 6);
        expect(snap.py).toBeCloseTo(L, 6);
        // (about the centre of the circle on which the neighbours subtend 120 degrees, one bond length away)
        const t = previewTarget(model, 1, p);
        expect(t.x).toBeCloseTo(0, 6);
        expect(t.y).toBeCloseTo(L, 6);
      }
    }
  });
});
