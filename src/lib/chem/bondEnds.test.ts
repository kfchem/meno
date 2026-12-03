import { describe, expect, it } from "vitest";
import { buildAllPrimitives, createSVG, labelHulls, labelSetOf, layoutMolecule, type Atom, type Bond, type LayoutOptions, type LineSeg, type Poly, type Vec2 } from "./layout2d";
import { emfRecords, layoutEmf } from "./emf";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "./acs";

// A drawn bond's ends: of a piece of a bond not drawn where it passes behind another, nothing is drawn - its round end with it; and a bond
// ending at a labelled atom stops short of every letter, index and charge of the label by the same clearance. The style is the ACS one in
// world units: a line 0.075 wide (a half width 0.0375), letters 1.25 high, the label margin 0.16 of them, 0.2. A round end reaches half
// the line's width back past where the line stops, so the clearance the drawing keeps head on to the letter a bond ends at is
// 0.2 - 0.0375 = 0.1625 from the line's ink.

const ZOOM = 40;
const HALF = 0.075 / 2;
const MARGIN = 1.25 * 0.16;
const CLEARANCE = MARGIN - HALF;
const style = (over: Partial<LayoutOptions> = {}): LayoutOptions => acsWorldOptions([], [], { units: "world", minLinePx: 0, joinStyle: "round", ...over });

/** The least distance from `p` to the segment from `a` to `b`. */
function toSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const len2 = d.x * d.x + d.y * d.y;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / len2)) : 0;
  return Math.hypot(p.x - a.x - t * d.x, p.y - a.y - t * d.y);
}
/** Whether segments a-b and c-d cross. */
function crosses(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const side = (p: Vec2, q: Vec2, r: Vec2) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
/** The least distance from the segment a-b to a closed outline: 0 where they meet. */
function toOutline(a: Vec2, b: Vec2, outline: readonly Vec2[]): number {
  let least = Infinity;
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length];
    if (crosses(a, b, p, q)) least = 0;
    least = Math.min(least, toSegment(a, p, q), toSegment(b, p, q), toSegment(p, a, b), toSegment(q, a, b));
  });
  return least;
}
/** Whether a convex outline holds the point. */
function holds(outline: readonly Vec2[], p: Vec2): boolean {
  let sign = 0;
  for (let i = 0; i < outline.length; i++) {
    const [a, b] = [outline[i], outline[(i + 1) % outline.length]];
    const s = Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
    if (!s) continue;
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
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

describe("a bond's end at a labelled atom", () => {
  /** A bond from a carbon at the origin to an atom `el` (with `charge`) at `deg` degrees round it, one bond long, laid out as the page lays it out. */
  const bond = (el: string, deg: number, charge?: number, over: Partial<LayoutOptions> = {}) => {
    const t = (deg * Math.PI) / 180;
    const atoms: Atom[] = [
      { id: 0, x: 0, y: 0, el: "C" },
      { id: 1, x: L * Math.cos(t), y: L * Math.sin(t), el, ...(charge ? { charge } : {}) },
    ];
    const bonds: Bond[] = [{ a1: 0, a2: 1, order: 1 }];
    const o = style(over);
    return { atoms, bonds, o, layout: layoutMolecule(atoms, bonds, o, ZOOM) };
  };
  /** Each glyph of the atom's label - its letters, indices and charge - as its outline on the page, and whether it is the one on the atom. */
  const glyphs = (made: ReturnType<typeof bond>) => {
    const { layout, o, atoms } = made;
    const t = layout.texts.find((x) => x.atom === 1)!;
    const tail = layout.texts.filter((x) => x.atom == null);
    const out = [t, ...tail].flatMap((x) => labelHulls(x, o.fontPx, labelSetOf(o)).map((h) => h.map((p) => ({ x: p.x + x.x, y: p.y + x.y }))));
    return out.map((outline) => ({ outline, own: holds(outline, atoms[1]) }));
  };
  const LABELS: [string, number | undefined][] = [["Cl", undefined], ["OMe", undefined], ["N", undefined], ["CO2H", undefined], ["N", 1], ["O", -1]];

  it("keeps every letter, index and charge of the label the clearance from the bond's ink at every 15 degrees: Cl, OMe, NH2, CO2H, NH3+, O-", () => {
    for (const [el, charge] of LABELS) {
      for (let deg = 0; deg < 360; deg += 15) {
        const made = bond(el, deg, charge);
        const [line] = made.layout.lines;
        const [a, b] = [{ x: line.x1, y: line.y1 }, { x: line.x2, y: line.y2 }];
        for (const g of glyphs(made)) expect(toOutline(a, b, g.outline) - HALF, `${el}${charge ?? ""} ${deg}`).toBeGreaterThanOrEqual(CLEARANCE - 1e-9);
      }
    }
  });

  it("stops where the nearest of its other letters, indices and charge is the clearance from it, when one of them stops it before the letter it ends at", () => {
    let stoppedByOthers = 0;
    for (const [el, charge] of LABELS) {
      for (let deg = 0; deg < 360; deg += 15) {
        const made = bond(el, deg, charge);
        const [line] = made.layout.lines;
        const atom = made.atoms[1];
        const towards = { x: -atom.x / L, y: -atom.y / L };
        const gs = glyphs(made);
        // (how far out the letter on the atom stops it: the margin past the furthest that letter reaches along the bond)
        const own = Math.max(...gs.filter((g) => g.own).flatMap((g) => g.outline.map((p) => (p.x - atom.x) * towards.x + (p.y - atom.y) * towards.y))) + MARGIN;
        const end = Math.hypot(line.x2 - atom.x, line.y2 - atom.y);
        if (end <= own + 1e-9) {
          expect(end, `${el}${charge ?? ""} ${deg}`).toBeCloseTo(own, 9);
          continue;
        }
        stoppedByOthers++;
        const [a, b] = [{ x: line.x1, y: line.y1 }, { x: line.x2, y: line.y2 }];
        const nearest = Math.min(...gs.filter((g) => !g.own).map((g) => toOutline(a, b, g.outline))) - HALF;
        expect(nearest, `${el}${charge ?? ""} ${deg}`).toBeCloseTo(CLEARANCE, 6);
      }
    }
    expect(stoppedByOthers).toBeGreaterThanOrEqual(5);
  });

  it("keeps a Cl's l the clearance from a bond rising or falling past it, as close as the C is kept head on", () => {
    // (a Cl set at 135 to 225 degrees round its carbon: the bond leaves the C rightward past the l, which is what stops it, the clearance from it)
    for (const deg of [135, 150, 165, 180, 195, 210, 225]) {
      const made = bond("Cl", deg);
      const [line] = made.layout.lines;
      const l = glyphs(made).filter((g) => !g.own);
      expect(l).toHaveLength(1);
      expect(toOutline({ x: line.x1, y: line.y1 }, { x: line.x2, y: line.y2 }, l[0].outline) - HALF, `${deg}`).toBeCloseTo(CLEARANCE, 6);
    }
  });

  it("keeps the clearance with flat ends too: the margin from the line's flat end, square or slantwise", () => {
    for (const deg of [-45, -30, -15, 15, 30, 45]) {
      const made = bond("Cl", 180 + deg, undefined, { joinStyle: "sharp" });
      const [line] = made.layout.lines;
      const ink = (() => {
        // (the flat-ended line as the shape it fills)
        const d = { x: line.x2 - line.x1, y: line.y2 - line.y1 };
        const k = Math.hypot(d.x, d.y);
        const n = { x: (-d.y / k) * HALF, y: (d.x / k) * HALF };
        return [
          { x: line.x1 + n.x, y: line.y1 + n.y },
          { x: line.x2 + n.x, y: line.y2 + n.y },
          { x: line.x2 - n.x, y: line.y2 - n.y },
          { x: line.x1 - n.x, y: line.y1 - n.y },
        ];
      })();
      for (const g of glyphs(made)) {
        let least = Infinity;
        ink.forEach((p, i) => (least = Math.min(least, toOutline(p, ink[(i + 1) % 4], g.outline))));
        expect(least, `${deg}`).toBeGreaterThanOrEqual(MARGIN - 1e-9);
      }
    }
  });

  it("draws a bond to an unlabelled carbon and a bond along the label's own line where it always did", () => {
    const end = (el: string, deg: number) => {
      const [line] = bond(el, deg).layout.lines;
      return [line.x1, line.y1, line.x2, line.y2];
    };
    const pin = (got: number[], want: number[]) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 12));
    pin(end("C", 30), [0, 0, 1.5588457268119897, 0.9]);
    pin(end("Cl", 0), [0, 0, 1.21273193359375, 0]);
    pin(end("Cl", 180), [0, 0, -0.9545532226562496, 0]);
    pin(end("O", 0), [0, 0, 1.17366943359375, 0]);
    pin(end("OMe", 180), [0, 0, -1.1742797851562499, 0]);
    pin(end("N", 0), [0, 0, 1.25118408203125, 0]);
    pin(end("N", 180), [0, 0, -1.2505737304687496, 0]);
    pin(end("CO2H", 0), [0, 0, 1.21273193359375, 0]);
    pin(end("CO2H", 180), [0, 0, -1.1962524414062496, 0]);
  });

  it("draws the same end on the page, in the SVG a copy or a saved picture writes, and in the EMF a copy carries", () => {
    // (all three from the one layout: the page draws its lines, the SVG writes them, the EMF draws them in its own units, 20 to a pixel)
    const made = bond("Cl", 150);
    const [line] = made.layout.lines;
    expect(toOutline({ x: line.x1, y: line.y1 }, { x: line.x2, y: line.y2 }, glyphs(made).find((g) => !g.own)!.outline) - HALF).toBeCloseTo(CLEARANCE, 6);
    const svg = createSVG(made.layout, made.o);
    expect(svg).toContain(`x1="${line.x1}" y1="${-line.y1}" x2="${line.x2}" y2="${-line.y2}"`);
    const records = emfRecords(layoutEmf(made.layout, made.o).emf)!;
    const polylines = records
      .filter((r) => r.type === 4)
      .map((r) => {
        const v = new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength);
        return Array.from({ length: v.getUint32(16, true) }, (_, i) => [v.getInt32(20 + 8 * i, true), v.getInt32(24 + 8 * i, true)]);
      });
    expect(polylines).toHaveLength(1);
    const [[x1, y1], [x2, y2]] = polylines[0];
    expect(Math.abs(x2 - x1 - (line.x2 - line.x1) * ZOOM * 20)).toBeLessThanOrEqual(1);
    expect(Math.abs(-(y2 - y1) - (line.y2 - line.y1) * ZOOM * 20)).toBeLessThanOrEqual(1);
  });
});
