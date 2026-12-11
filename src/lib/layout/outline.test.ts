import { describe, expect, it } from "vitest";
import { bondAngles, closeAtFour, latticeOutlines, oddOutlines, rotationOrder, symmetricOutlines, type Outline, type OutlineCosts, type OutlineTerms } from "./outline";
import { evenedOutline, turnsOutline } from "./outline";
import { dist } from "./geometry";

// A macrocycle's outline found on the 60-degree lattice from what its atoms want (outline.ts): closed walks, one turn at each atom,
// its atoms kept apart; an odd ring closed again bending at four atoms.

const free: OutlineCosts = { atom: () => 0, pair: () => 0 };

/** Whether an outline is a ring of bonds of one, its atoms apart (no two not bonded nearer than 0.75). */
function closedApart(o: Outline): boolean {
  const n = o.pts.length;
  for (let i = 0; i < n; i++) {
    if (Math.abs(dist(o.pts[i], o.pts[(i + 1) % n]) - 1) > 1e-6) return false;
    for (let j = i + 2; j < n; j++) if ((i || j !== n - 1) && dist(o.pts[i], o.pts[j]) < 0.75) return false;
  }
  return true;
}

/** The terms an outline is reread by, for a ring of `n` atoms all alike. */
const alike = (n: number): OutlineTerms => ({ area: 1, aspect: 2, target: 0.55, symmetry: 0.5, classes: new Array<number>(n).fill(0) });

describe("an even ring's outlines on the lattice", () => {
  it("are closed walks of 120-degree angles, their atoms apart, with six more corners pointing out than in", () => {
    for (const n of [12, 18, 24]) {
      const found = latticeOutlines(n, free, 1, 10);
      expect(found.length, `${n}`).toBeGreaterThan(0);
      for (const o of found) {
        expect(closedApart(o), `${n}`).toBe(true);
        bondAngles(o.pts).forEach((a) => expect(a).toBeCloseTo(120, 6));
        const out = o.convex.filter(Boolean).length;
        expect(out - (n - out), `${n}`).toBe(6);
      }
    }
  });

  it("put a corner pointing out where an atom wants its group out, and keep a pair's turns as asked", () => {
    // (a 12-ring whose atoms 0, 4 and 8 each want a corner pointing out, and whose atoms 2 and 3 want to turn alike)
    const costs: OutlineCosts = { atom: (i, convex) => (i % 4 === 0 && !convex ? 10 : 0), pair: (i, here, next) => (i === 2 && here !== next ? 1000 : 0) };
    const [best] = latticeOutlines(12, costs, 1, 1);
    expect([0, 4, 8].map((i) => best.convex[i])).toEqual([true, true, true]);
    expect(best.convex[2]).toBe(best.convex[3]);
  });

  it("keeps the ring's own turn of symmetry where it is asked: three alike, a third of a turn", () => {
    const [o] = symmetricOutlines(18, 3, free, 1, 1);
    expect(closedApart(o)).toBe(true);
    const c = { x: o.pts.reduce((t, p) => t + p.x, 0) / 18, y: o.pts.reduce((t, p) => t + p.y, 0) / 18 };
    const turn = (2 * Math.PI) / 3;
    o.pts.forEach((p, i) => {
      const q = o.pts[(i + 6) % 18];
      const r = { x: c.x + (p.x - c.x) * Math.cos(turn) - (p.y - c.y) * Math.sin(turn), y: c.y + (p.x - c.x) * Math.sin(turn) + (p.y - c.y) * Math.cos(turn) };
      expect(Math.min(dist(r, q), dist(r, o.pts[(i + 12) % 18]))).toBeLessThan(1e-6);
    });
  });

  it("reads the turn a ring's classes repeat under", () => {
    expect(rotationOrder([0, 1, 2, 0, 1, 2, 0, 1, 2])).toBe(3);
    expect(rotationOrder([0, 1, 0, 1, 0, 2])).toBe(1);
    expect(rotationOrder([0, 0, 0, 0])).toBe(4);
  });
});

describe("an odd ring's outlines", () => {
  it("bend at four atoms only, the rest at 120, its bonds all one", () => {
    for (const n of [13, 23, 25, 31]) {
      const found = oddOutlines(n, free, () => 1, alike(n), 3);
      expect(found.length, `${n}`).toBeGreaterThan(0);
      for (const o of found) {
        expect(o.pts).toHaveLength(n);
        expect(closedApart(o), `${n}`).toBe(true);
        const angles = bondAngles(o.pts);
        const bent = angles.filter((a) => Math.abs(a - 120) > 1e-6);
        // (how far each bends is weighed, not barred: outside 108 to 135 degrees it costs more)
        expect(bent.length, `${n}`).toBeLessThanOrEqual(4);
      }
    }
  });

  it("bends where bending costs least, and never where it is not allowed", () => {
    // (a 15-ring that may bend only at its first eight atoms)
    const found = oddOutlines(15, free, (i) => (i < 8 ? 1 : Infinity), alike(15), 3);
    for (const o of found) bondAngles(o.pts).forEach((a, i) => i >= 8 && expect(a, `atom ${i}`).toBeCloseTo(120, 6));
  });

  it("closes a lattice ring with an atom taken out by its four-bar linkage, or not at all", () => {
    const [ring] = latticeOutlines(14, free, 1, 1);
    // (atom 0 taken out: 13 left, 13 and 1 now bonded)
    const left = ring.pts.slice(1);
    for (const [h3, h4] of [
      [4, 8],
      [3, 9],
    ]) {
      const closed = closeAtFour(left, left.length - 1, 0, h3, h4);
      if (!closed) continue;
      const n = closed.length;
      closed.forEach((p, i) => expect(dist(p, closed[(i + 1) % n])).toBeCloseTo(1, 6));
    }
  });
});

describe("a ring evened round its units", () => {
  it("turns each unit alike, every angle eased off 120 degrees by the same amount, its bonds all one and its atoms apart", () => {
    // (12-crown-4's four units, 15-crown-5's five, 21-crown-7's seven, 24-crown-8's eight: a corner out, a corner out, a corner in)
    for (const [n, k, ease] of [
      [12, 4, 10],
      [15, 5, 4],
      [21, 7, 20 / 7],
      [24, 8, 5],
    ]) {
      const pts = evenedOutline(n, k, [true, true, false])!;
      expect(pts, `${n}`).toHaveLength(n);
      expect(closedApart({ pts } as Outline), `${n}`).toBe(true);
      bondAngles(pts).forEach((a, i) => expect(Math.abs(Math.abs(a - 120) - ease), `${n}: atom ${i}`).toBeLessThan(1e-6));
      // (the same at each unit: turned by one unit about its middle, each atom falls on the atom one unit on)
      const c = { x: pts.reduce((t, p) => t + p.x, 0) / n, y: pts.reduce((t, p) => t + p.y, 0) / n };
      const t = (-2 * Math.PI) / k;
      pts.forEach((p, i) => {
        const q = { x: c.x + (p.x - c.x) * Math.cos(t) - (p.y - c.y) * Math.sin(t), y: c.y + (p.x - c.x) * Math.sin(t) + (p.y - c.y) * Math.cos(t) };
        expect(dist(q, pts[(i + n / k) % n]), `${n}: atom ${i}`).toBeLessThan(1e-6);
      });
    }
  });

  it("is not made where an angle would leave 108 to 135 degrees, or the units do not fit the ring", () => {
    // (9-crown-3: each angle 20 degrees off)
    expect(evenedOutline(9, 3, [true, true, false])).toBeNull();
    expect(evenedOutline(14, 4, [true, true, false])).toBeNull();
  });

  it("draws a ring's turns on the lattice, or nothing where the walk does not close", () => {
    const trefoil = turnsOutline(Array.from({ length: 12 }, (_, i) => i % 4 !== 3))!;
    expect(closedApart({ pts: trefoil } as Outline)).toBe(true);
    bondAngles(trefoil).forEach((a) => expect(a).toBeCloseTo(120, 6));
    expect(turnsOutline(Array.from({ length: 12 }, () => true))).toBeNull();
  });
});
