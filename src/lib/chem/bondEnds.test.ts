import { describe, expect, it } from "vitest";
import { buildAllPrimitives, type Atom, type Bond, type LayoutOptions, type LineSeg, type Poly, type Vec2 } from "./layout2d";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "./acs";

// A drawn bond's ends where it passes behind another: of a piece of a bond not drawn, nothing is drawn - its round end with it. The style
// is the ACS one in world units: a line 0.075 wide.

const ZOOM = 40;
const style = (over: Partial<LayoutOptions> = {}): LayoutOptions => acsWorldOptions([], [], { units: "world", minLinePx: 0, joinStyle: "round", ...over });

/** The least distance from `p` to the segment from `a` to `b`. */
function toSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const len2 = d.x * d.x + d.y * d.y;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / len2)) : 0;
  return Math.hypot(p.x - a.x - t * d.x, p.y - a.y - t * d.y);
}
/** Whether the drawn ink - lines as wide as they are, and shapes - holds `p`, within or on its edge. */
function onInk(lines: readonly LineSeg[], polys: readonly Poly[], p: Vec2): boolean {
  if (lines.some((l) => toSegment(p, { x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }) <= l.widthPx / ZOOM / 2 + 1e-7)) return true;
  return polys.some((poly) => {
    const pts = poly.points;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [a, b] = [pts[i], pts[j]];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
      if (toSegment(p, a, b) <= 1e-7) return true;
    }
    return inside;
  });
}

describe("a bond's ends where it passes behind another", () => {
  // Norbornene (C1=CC2CCC1C2) as a cage: the bridgeheads left and right, the double bond the bridge behind, the CH2CH2 bridge in front, the
  // CH2 above and between, its two bonds passing in front of the double bond near its ends. The double bond's second line runs inside the
  // ring, below its first.
  const norbornene = (): { atoms: Atom[]; bonds: Bond[] } => {
    const at: [number, number, number][] = [[0.8, 0.7, -1], [-0.8, 0.7, -1], [-1.4, 0, 0], [-0.8, -1, 1], [0.8, -1, 1], [1.4, 0, 0], [0, 1, 0.5]];
    const atoms: Atom[] = at.map(([x, y, z], id) => ({ id, x, y, z, el: "C" }));
    const bonds: Bond[] = [[0, 1, 2], [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1], [5, 0, 1], [2, 6, 1], [6, 5, 1]].map(([a1, a2, order]) => ({ a1, a2, order }) as Bond);
    return { atoms, bonds };
  };

  it("draws no round end of a piece not drawn: norbornene's second line, its pieces past the breaks too short to keep, leaves no dot there", () => {
    const { atoms, bonds } = norbornene();
    const { lines, polys, fills } = buildAllPrimitives(atoms, bonds, style(), ZOOM);
    // (the double bond's pieces: its first line along y 0.7 in three - the middle and one at each atom - its second, below it inside the
    // ring, in one, cut at both its ends; nothing of it as a line)
    const of = (lo: number, hi: number) => polys.filter((p) => p.points.every((q) => q.y > lo && q.y < hi));
    expect(of(0.6, 0.8)).toHaveLength(3);
    const second = of(0.3, 0.5);
    expect(second).toHaveLength(1);
    expect(lines.filter((l) => l.y1 > 0.2 && l.y2 > 0.2 && Math.abs(l.y1 - l.y2) < 1e-9)).toHaveLength(0);
    // (every round thing drawn lies on what is drawn: no dot left on its own)
    for (const f of fills) expect(onInk(lines, polys, f.c), `${f.c.x}, ${f.c.y}`).toBe(true);
    // (the second line's own ends, either side of the piece kept, have no round end; the joins at the seven atoms are all drawn)
    const xs = second[0].points.map((q) => q.x);
    for (const f of fills) expect(f.c.y > 0.3 && f.c.y < 0.5 && Math.abs(f.c.x) > Math.max(...xs), `${f.c.x}, ${f.c.y}`).toBe(false);
    expect(fills).toHaveLength(7);
    for (const a of atoms) expect(fills.some((f) => Math.hypot(f.c.x - a.x, f.c.y - a.y) < 1e-9)).toBe(true);
  });

  it("keeps the round end of a piece kept: a double bond's second line cut near one end keeps its end at the other", () => {
    // (the double bond behind runs up x = 0 from (0, -1) to (0, top), a bond on from each end to the right: its second line on the right,
    // from y -0.8 to top - 0.2; a plain bond in front along y = 0 takes 0.1875 either side of it)
    const at = (top: number) => {
      const atoms: Atom[] = [
        { id: 0, x: 0, y: -1, el: "C", z: -1 },
        { id: 1, x: 0, y: top, el: "C", z: -1 },
        { id: 2, x: 1, y: -1.5, el: "C", z: -1 },
        { id: 3, x: 1, y: top + 0.5, el: "C", z: -1 },
        { id: 4, x: -L, y: 0, el: "C", z: 1 },
        { id: 5, x: L, y: 0, el: "C", z: 1 },
      ];
      const bonds: Bond[] = [{ a1: 0, a2: 1, order: 2 }, { a1: 0, a2: 2, order: 1 }, { a1: 1, a2: 3, order: 1 }, { a1: 4, a2: 5, order: 1 }];
      return buildAllPrimitives(atoms, bonds, style(), ZOOM);
    };
    for (const top of [0.2, 0.25, 0.3, 0.35]) {
      const { lines, polys, fills } = at(top);
      // (the second line's top end, top - 0.2, lies within the break or in a piece past it shorter than the clear space: not drawn, nor
      // its round end; its bottom end, near -0.8, is kept and keeps its round end)
      const second = fills.filter((f) => f.c.x > 0.2 && f.c.x < 0.5);
      expect(second.map((f) => f.c.y), `${top}`).toEqual([expect.closeTo(-0.8, 2)]);
      for (const f of fills) expect(onInk(lines, polys, f.c), `${top}: ${f.c.x}, ${f.c.y}`).toBe(true);
    }
  });

  it("draws no join at an atom whose only bond's piece there is not drawn, and keeps it where the piece is kept", () => {
    // (a bond behind from (0, -1) up to a free end at (0, top), a bond on at (0, -1); a plain bond in front along y = 0: the break reaches
    // 0.1875 up, and a piece at the end is kept down to the clear space, 0.15)
    const at = (top: number) => {
      const atoms: Atom[] = [
        { id: 0, x: 0, y: -1, el: "C", z: -1 },
        { id: 1, x: 0, y: top, el: "C", z: -1 },
        { id: 2, x: -1, y: -1.5, el: "C", z: -1 },
        { id: 3, x: -L, y: 0, el: "C", z: 1 },
        { id: 4, x: L, y: 0, el: "C", z: 1 },
      ];
      const bonds: Bond[] = [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }, { a1: 3, a2: 4, order: 1 }];
      return buildAllPrimitives(atoms, bonds, style(), ZOOM).fills.filter((f) => Math.abs(f.c.x) < 1e-9 && Math.abs(f.c.y - top) < 1e-9);
    };
    expect(at(0.3)).toHaveLength(0);
    expect(at(0.5)).toHaveLength(1);
  });
});
