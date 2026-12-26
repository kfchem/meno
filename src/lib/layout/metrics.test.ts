import { describe, expect, it } from "vitest";
import { bisectorMisses, HYDROGEN_COUNT, hydrogensMeet, hydrogenSpot, hydrogenWritten, labelsCrowding, labelsOnVertices, layoutMetrics, readingsChosen, readingsOpen, ringIrregularity, ringMisshapen, scoreParts, trigonalBends } from "./metrics";

/** A regular polygon's atoms and bonds, bond length 1. */
function polygon(k: number, cx = 0, cy = 0, turn = 0) {
  const r = 1 / (2 * Math.sin(Math.PI / k));
  const x = Array.from({ length: k }, (_, i) => cx + r * Math.cos(turn + (i * 2 * Math.PI) / k));
  const y = Array.from({ length: k }, (_, i) => cy + r * Math.sin(turn + (i * 2 * Math.PI) / k));
  const edges = Array.from({ length: k }, (_, i) => [i, (i + 1) % k] as [number, number]);
  return { x, y, edges };
}

describe("layoutMetrics", () => {
  it("measures a ring fusion's H before it is drawn, by where it will go", () => {
    // a hexahydronaphthalene - a double bond in each ring of its own, as
    // lovastatin's - its fusion atom 0 a stereocentre with an H: in a row,
    // the fusion bond upright, the H stands straight up outside the rings;
    // turned a quarter, it can only lie level
    const at = (deg: number, o = { x: 0, y: 0 }) => ({
      x: o.x + Math.cos((deg * Math.PI) / 180),
      y: o.y + Math.sin((deg * Math.PI) / 180),
    });
    const left = { x: -Math.sqrt(3) / 2, y: 0 };
    const right = { x: Math.sqrt(3) / 2, y: 0 };
    const row = [
      at(30, left), at(-30, left), at(-90, left), at(-150, left), at(150, left), at(90, left),
      at(30, right), at(-30, right), at(-90, right), at(90, right),
    ];
    // 0 the top of the fusion bond, 1 its foot; 2-5 round the left ring, 6-9 the right,
    // C2=C3 and C6=C7
    const edges: [number, number][] = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
      [1, 8], [8, 7], [7, 6], [6, 9], [9, 0],
    ];
    const orders = [1, 1, 2, 1, 1, 1, 1, 1, 2, 1, 1];
    const tetra = [{ neighbours: [1, 5, 9, -1], volume: 1 }];
    const measure = (turn: number) => {
      const t = (turn * Math.PI) / 180;
      return layoutMetrics({
        x: row.map((p) => p.x * Math.cos(t) - p.y * Math.sin(t)),
        y: row.map((p) => p.x * Math.sin(t) + p.y * Math.cos(t)),
        edges,
        orders,
        tetra,
      }).substituentError;
    };
    expect(measure(0)).toBeCloseTo(0, 6);
    expect(measure(90)).toBeGreaterThan(30);
  });

  it("finds nothing wrong with a regular hexagon", () => {
    const m = layoutMetrics(polygon(6));
    expect(m.bondSpread).toBeCloseTo(0, 9);
    expect(m.ringError).toBeCloseTo(0, 9);
    expect(m.overlaps + m.crossings + m.clashes).toBe(0);
  });

  it("measures a squashed ring, and bonds that vary", () => {
    const h = polygon(6);
    const squashed = { ...h, y: h.y.map((v) => v * 0.6) };
    const m = layoutMetrics(squashed);
    expect(m.ringError).toBeGreaterThan(0.1);
    expect(m.bondSpread).toBeGreaterThan(0.05);
  });

  it("counts atoms on top of each other, and crossing bonds", () => {
    // two bonds crossing in an X, and a fifth atom right by the first
    const m = layoutMetrics({
      x: [0, 1, 0, 1, 0.05],
      y: [0, 1, 1, 0, 0.02],
      edges: [[0, 1], [2, 3]],
    });
    expect(m.crossings).toBe(1);
    expect(m.overlaps).toBeGreaterThanOrEqual(1);
  });

  it("counts an atom laid on a bond of the atom it is bonded to as crossing it, whichever side a last bit puts it; a pi system's star on its own C=C not", () => {
    // a metal 0 with a bond to 1 two bonds long, and a donor 2 laid half way along it, a last bit above or below its line, its own
    // bond 2-3 going up: the two bonds of the metal along one line, as a ligand laid on the ray of a donor is
    for (const off of [1e-16, -1e-16, 0]) {
      const m = layoutMetrics({ x: [0, 2, 1, 1], y: [0, 0, off, 1], edges: [[0, 1], [0, 2], [2, 3]] });
      expect(m.crossings, `${off}`).toBe(1);
    }
    // a star 2 on the middle of the C=C 0-1 that it stands for, bonded to both, its bond to the metal 3 going up: on that bond by design
    for (const off of [1e-16, -1e-16, 0]) {
      const star = { x: [0, 1, 0.5, 0.5], y: [0, 0, off, 1], edges: [[0, 1], [0, 2], [1, 2], [2, 3]] as [number, number][] };
      expect(layoutMetrics({ ...star, elements: ["C", "C", "*", "Pd"] }).crossings, `${off}`).toBe(0);
    }
  });

  it("counts a label on a bare vertex, half as much on the sheet, more the nearer", () => {
    // an O 0.55 of a bond from the end of another bond, and 0.8 from it
    const near = { x: [0, 1, 1.55, 2.55], y: [0, 0, 0, 0], edges: [[0, 1], [2, 3]] as [number, number][], labelled: [false, false, true, false] };
    expect(layoutMetrics({ ...near, labelRoom: 0 }).crowdedLabels).toBe(0);
    expect(layoutMetrics(near).crowdedLabels).toBeCloseTo(0.25, 6);
    expect(layoutMetrics({ ...near, labelRoom: 1 }).crowdedLabels).toBeCloseTo(0.5, 6);
    expect(layoutMetrics({ ...near, x: [0, 1, 1.8, 2.8], labelRoom: 1 }).crowdedLabels).toBe(0);
    const found = labelsOnVertices(near.x, near.y, 1, near.labelled, () => false);
    expect([...found.entries()]).toEqual([[2, { vertex: 1, by: expect.closeTo(0.5, 6) }]]);
  });

  it("counts two labels whose ink comes near, symbol on symbol or H on H, more the nearer", () => {
    // two OH's on the ends of two bonds side by side, HO over HO, apart by
    // `d` straight up: each H before its O (the bonds leave to the right)
    const at = (d: number, inkRoom?: number) =>
      layoutMetrics({
        x: [0, 0.866, 0, 0.866],
        y: [0, -0.5, d, d - 0.5],
        edges: [
          [0, 1],
          [2, 3],
        ],
        elements: ["O", "C", "O", "C"],
        hydrogens: [1, 3, 1, 3],
        labelled: [true, false, true, false],
        hydrogenRoom: 0,
        inkRoom,
      }).crowdedLabels;
    // (half a bond of paper between their letters, or more, is clear)
    expect(at(1.1)).toBe(0);
    expect(at(0.85, 0)).toBe(0);
    expect(at(0.85)).toBeGreaterThan(at(0.95));
    expect(at(0.95)).toBeGreaterThan(0);
    expect(at(0.85, 1)).toBeCloseTo(2 * at(0.85), 6);
    // (under 0.8 of a bond apart they crowd by their atoms: counted once)
    expect(at(0.7)).toBe(1);
    const found = labelsCrowding([0, 0], [0, 0.85], 1, ["O", "O"], [1, 1], [true, true], [[], []], () => false);
    expect(found).toEqual([{ a: 0, b: 1, by: expect.closeTo(0.5, 6) }]);
  });

  it("counts the H of an H2N written before its N running into a label beside it", () => {
    // a C=O's O, and a bond and a quarter to its right an NH2 whose bond
    // leaves up and a little to the right: written H2N, the 2 between the
    // H and the N, so the H a count's width further out than beside the N
    const at = (nx: number) =>
      layoutMetrics({
        x: [-0.96, 0, nx, nx + 0.26],
        y: [-0.26, 0, 0.17, 1.14],
        edges: [
          [0, 1],
          [2, 3],
        ],
        orders: [2, 1],
        elements: ["C", "O", "N", "C"],
        hydrogens: [0, 0, 2, 1],
        labelled: [false, true, true, false],
        labelRoom: 0,
        inkRoom: 0,
      }).crowdedLabels;
    expect(at(1.26)).toBeCloseTo(0.25, 6);
    expect(at(1.7)).toBe(0);
    expect(hydrogenWritten({ x: -0.5, y: 0 }, 2)).toEqual({ x: -0.5 - HYDROGEN_COUNT, y: 0, count: true });
    expect(hydrogenWritten({ x: 0.5, y: 0 }, 2)).toEqual({ x: 0.5, y: 0, count: true });
    expect(hydrogenWritten({ x: -0.5, y: 0 }, 1)).toEqual({ x: -0.5, y: 0, count: false });
  });

  it("counts an OH's H beside another label's letter, short of a word's space, as running into it", () => {
    // an OH with its bond to the left, and an N on the H's row to its right
    // (tacrolimus's hemiketal OH and its piperidine N): the H 0.69 of a bond
    // from the N's middle reads OHN; 0.85, two labels
    const at = (nx: number) =>
      layoutMetrics({
        x: [-0.92, 0, nx, nx + 0.5, nx + 0.5],
        y: [0.4, 0, 0.16, 1.03, -0.71],
        edges: [
          [0, 1],
          [2, 3],
          [2, 4],
        ],
        elements: ["C", "O", "N", "C", "C"],
        hydrogens: [1, 1, 0, 2, 2],
        labelled: [false, true, true, false, false],
        labelRoom: 0,
        inkRoom: 0,
      }).crowdedLabels;
    expect(at(1.19)).toBeCloseTo(0.25, 6);
    expect(at(1.35)).toBe(0);
  });

  it("counts a label near a bare vertex and on one of its bonds once, as a clash", () => {
    // a bare vertex at (0, 0) with a bond to the right, and an O 0.55 from
    // it - 30 degrees up, over the bond, or 120 degrees round, clear of it
    const at = (deg: number) => {
      const r = (deg * Math.PI) / 180;
      const ox = 0.55 * Math.cos(r);
      const oy = 0.55 * Math.sin(r);
      return layoutMetrics({ x: [0, 1, ox, ox], y: [0, 0, oy, oy + 1], edges: [[0, 1], [2, 3]], labelled: [false, false, true, false], elements: ["C", "C", "O", "C"] });
    };
    expect(at(30).clashes).toBe(1);
    expect(at(30).crowdedLabels).toBe(0);
    expect(at(120).clashes).toBe(0);
    expect(at(120).crowdedLabels).toBeCloseTo(0.25, 6);
  });

  it("counts a label on a bond from a little further off than a bare vertex", () => {
    // a bond from (0, 0) to (1, 0), and an atom 0.35 of a bond above its middle, bonded to one above it
    const at = (labelled: boolean) =>
      layoutMetrics({
        x: [0, 1, 0.5, 0.5],
        y: [0, 0, 0.35, 1.35],
        edges: [[0, 1], [2, 3]],
        labelled: [false, false, labelled, false],
        elements: ["C", "C", labelled ? "H" : "C", "C"],
      }).clashes;
    expect(at(false)).toBe(0);
    expect(at(true)).toBe(1);
  });

  it("takes a zigzag chain's angles as right, and a straight one's as wrong", () => {
    const h = Math.sqrt(3) / 2;
    const zig = {
      x: [0, h, 2 * h, 3 * h],
      y: [0, 0.5, 0, 0.5],
      edges: [[0, 1], [1, 2], [2, 3]] as [number, number][],
    };
    expect(layoutMetrics(zig).angleError).toBeCloseTo(0, 6);
    const straight = { ...zig, y: [0, 0, 0, 0] };
    expect(layoutMetrics(straight).angleError).toBeCloseTo(60, 6);
    // unless it is a triple bond, which is straight
    expect(layoutMetrics({ ...straight, orders: [1, 3, 1] }).angleError).toBeCloseTo(0, 6);
  });

  it("takes a tert-butyl's or a CF3's fan as right and a cross as wrong, but a cross for neopentane", () => {
    // CH3-O-C(CH3)3: the O to the left of the middle carbon, going on to
    // its methyl, the methyls fanned 60 degrees apart about the O's line,
    // or set as a cross
    const at = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
    const tBu = (degs: number[]) => {
      const ps = [{ x: 0, y: 0 }, at(180), ...degs.map(at), { x: -1.5, y: Math.sqrt(3) / 2 }];
      return {
        x: ps.map((p) => p.x),
        y: ps.map((p) => p.y),
        edges: [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5]] as [number, number][],
        elements: ["C", "O", "C", "C", "C", "C"],
      };
    };
    // (the error averaged over the middle carbon and the O, the O's 120 degrees right: a cross's 30 comes to 15)
    expect(layoutMetrics(tBu([-60, 0, 60])).angleError).toBeCloseTo(0, 6);
    expect(layoutMetrics(tBu([-90, 0, 90])).angleError).toBeCloseTo(15, 6);
    const neopentane = { ...tBu([-90, 0, 90]), edges: [[0, 1], [0, 2], [0, 3], [0, 4]] as [number, number][], elements: ["C", "C", "C", "C", "C", "C"] };
    expect(layoutMetrics(neopentane).angleError).toBeCloseTo(0, 6);
    // (a CF3 likewise)
    const cf3 = (degs: number[]) => ({ ...tBu(degs), elements: ["C", "C", "F", "F", "F", "C"] });
    expect(layoutMetrics(cf3([-60, 0, 60])).angleError).toBeCloseTo(0, 6);
    expect(layoutMetrics(cf3([-90, 0, 90])).angleError).toBeCloseTo(15, 6);
  });

  it("takes a molecule of four ends as an upright cross, not a trident - tert-butanol - and a group on a stub that goes on as a trident - a CF3, a tert-butyl laid out alone", () => {
    const at = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
    const g = (degs: number[], elements: string[], onward?: boolean[]) => {
      const ps = [{ x: 0, y: 0 }, ...degs.map(at)];
      return { x: ps.map((p) => p.x), y: ps.map((p) => p.y), edges: [[0, 1], [0, 2], [0, 3], [0, 4]] as [number, number][], elements, ...(onward ? { onward } : {}) };
    };
    // (tert-butanol drawn upright: four ends, its right angles right)
    expect(layoutMetrics(g([180, -90, 0, 90], ["C", "O", "C", "C", "C"])).angleError).toBeCloseTo(0, 6);
    // (a CF3 fanned on the carbon for its bond out, which goes on: on the 30-degree lattice, no grid error; read as four ends, an upright cross's
    // 90-degree lattice, it would have one)
    const cf3 = g([180, -60, 0, 60], ["C", "C", "F", "F", "F"], [false, true, false, false, false]);
    expect(layoutMetrics(cf3).gridError).toBeCloseTo(0, 6);
    expect(layoutMetrics(cf3).angleError).toBeCloseTo(0, 6);
    // (a tert-butyl likewise, its ends carbons as the carbon for its bond out is: that carbon no fourth end - read as one, an upright
    // cross's right angles, its fan would be 30 degrees off at each of two bonds)
    const tBu = g([180, -60, 0, 60], ["C", "C", "C", "C", "C"], [false, true, false, false, false]);
    expect(layoutMetrics(tBu).gridError).toBeCloseTo(0, 6);
    expect(layoutMetrics(tBu).angleError).toBeCloseTo(0, 6);
  });

  it("reads a cage's substituents the same whichever of its alike rings its smallest set holds", () => {
    // 3-vinylquinuclidine with a methyl on C2, its cage drawn in perspective
    // as quinine's is: N1 0, C2 1, C3 2, C4 3, C5 4, C6 5, C7 6, C8 7; the
    // vinyl 8=9 on C3, the methyl 10 on C8. Its three six-membered cycles
    // are each a ring as small as the rest; any two are a smallest set, and
    // which two `smallestRings` keeps goes by the order of the atoms
    const x = [4.43, 3.46, 2.96, 3.93, 4.9, 5.4, 4.43, 3.93, 3.06, 2.2, 3.46];
    const y = [0.44, 0.18, 1.05, 1.31, 1.05, 0.18, 1.53, 2.33, 2.82, 2.31, -0.82];
    const edges: [number, number][] = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
      [0, 6], [6, 7], [7, 3], [7, 8], [8, 9], [1, 10],
    ];
    const orders = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1];
    const cycles = [
      [0, 1, 2, 3, 4, 5],
      [0, 6, 7, 3, 4, 5],
      [0, 1, 2, 3, 7, 6],
    ];
    const elements = ["N", "C", "C", "C", "C", "C", "C", "C", "C", "C", "C"];
    const perspective = x.map((_, a) => a < 8);
    const measure = (rings: number[][]) =>
      layoutMetrics({ x, y, edges, orders, elements, perspective, rings }).substituentError;
    const each = [measure([cycles[0], cycles[1]]), measure([cycles[0], cycles[2]]), measure([cycles[1], cycles[2]])];
    expect(each[1]).toBeCloseTo(each[0], 6);
    expect(each[2]).toBeCloseTo(each[0], 6);
  });

  it("counts a ring bent in at an atom, opened more than 30 degrees, or with a bond squeezed short, as out of shape; a regular one, an eased one, a pentagon set on a lattice corner or a chelate, not", () => {
    const h = polygon(6);
    expect(layoutMetrics(h).misshapenRings).toBe(0);
    // (atom 0 pushed through the ring's middle: the ring bent in there, its angle inside 240 - 120 off)
    const dent = { ...h, x: h.x.map((v, i) => (i === 0 ? 0 : v)) };
    expect(ringMisshapen(dent.x, dent.y, [0, 1, 2, 3, 4, 5], 1)).toBe(true);
    expect(layoutMetrics(dent).misshapenRings).toBe(1);
    // (nor a chelate's, its angle at the metal the metal's own)
    expect(layoutMetrics({ ...dent, elements: ["Pd", "C", "C", "C", "C", "C"] }).misshapenRings).toBe(0);
    // (atom 0 moved in a little: angles off by under 30, bonds within a quarter - eased, not lost)
    const eased = { ...h, x: h.x.map((v, i) => (i === 0 ? 0.85 * v : v)) };
    expect(ringMisshapen(eased.x, eased.y, [0, 1, 2, 3, 4, 5], 1)).toBe(false);
    // (atoms 1 and 2 drawn a third of a bond apart)
    const short = { ...h, x: h.x.map((v, i) => (i === 1 ? h.x[2] + (v - h.x[2]) / 3 : v)), y: h.y.map((v, i) => (i === 1 ? h.y[2] + (v - h.y[2]) / 3 : v)) };
    expect(ringMisshapen(short.x, short.y, [0, 1, 2, 3, 4, 5], 1)).toBe(true);
    // (a pentagon with atom 0 moved in so that its angle is a lattice corner's, about 120: 12 off the pentagon's 108)
    const p = polygon(5);
    const corner = { ...p, x: p.x.map((v, i) => (i === 0 ? 0.85 * v : v)) };
    expect(ringMisshapen(corner.x, corner.y, [0, 1, 2, 3, 4], 1)).toBe(false);
    expect(layoutMetrics(corner).misshapenRings).toBe(0);
    // (and moved further, past 138: lost)
    const far = { ...p, x: p.x.map((v, i) => (i === 0 ? 0.65 * v : v)) };
    expect(ringMisshapen(far.x, far.y, [0, 1, 2, 3, 4], 1)).toBe(true);
  });

  it("sees a ring's shape whatever it is turned to", () => {
    const h = polygon(6, 3, 4, 0.7);
    expect(ringIrregularity(h.x, h.y, [0, 1, 2, 3, 4, 5], 1)).toBeCloseTo(0, 9);
    expect(ringIrregularity(h.x, h.y, [5, 4, 3, 2, 1, 0], 1)).toBeCloseTo(0, 9);
  });
});

describe("what a chemist sees in a macrocycle, wedges and labels", () => {
  it("takes a zigzag macrocycle as right and a round one as wrong", () => {
    const round = polygon(14);
    expect(layoutMetrics(round).macroAngleError).toBeGreaterThan(30);
    // naphthalene's outline as a ten-membered ring: every angle 120° or 240°
    const h = Math.sqrt(3) / 2;
    const x = [0, -h, -h, 0, h, 2 * h, 3 * h, 3 * h, 2 * h, h];
    const y = [1, 0.5, -0.5, -1, -0.5, -1, -0.5, 0.5, 1, 0.5];
    const edges = x.map((_, i) => [i, (i + 1) % x.length] as [number, number]);
    expect(layoutMetrics({ x, y, edges }).macroAngleError).toBeCloseTo(0, 6);
  });

  it("counts wedges on ring bonds, and labels that crowd", () => {
    const h = polygon(6);
    // a seventh atom off the ring, its bond wedged; one on the ring too
    const x = [...h.x, h.x[0] + 1];
    const y = [...h.y, h.y[0]];
    const edges = [...h.edges, [0, 6] as [number, number]];
    // (atom 0 a centre: its H, with its three bonds)
    const hydrogens = [1, 2, 2, 2, 2, 2, 3];
    const m = layoutMetrics({ x, y, edges, wedged: [0, 6], hydrogens });
    expect(m.ringWedges).toBe(1);
    // an axis of chirality's wedge, on a ring bond as it must be: neither end a centre
    expect(layoutMetrics({ x, y, edges, wedged: [0], hydrogens: [0, 1, 2, 2, 2, 2, 3] }).ringWedges).toBe(0);
    const labels = layoutMetrics({
      x: [0, 0.6],
      y: [0, 0],
      edges: [],
      labelled: [true, true],
    });
    expect(labels.crowdedLabels).toBe(1);
  });
});

/** Turns a drawing through `deg` degrees about the origin. */
function turned<T extends { x: number[]; y: number[] }>(g: T, deg: number): T {
  const t = (deg * Math.PI) / 180;
  return {
    ...g,
    x: g.x.map((v, i) => v * Math.cos(t) - g.y[i] * Math.sin(t)),
    y: g.x.map((v, i) => v * Math.sin(t) + g.y[i] * Math.cos(t)),
  };
}

/** A zigzag of `k` bonds, bond length 1, running level to the right. */
function zigzag(k: number) {
  const h = Math.sqrt(3) / 2;
  const x = Array.from({ length: k + 1 }, (_, i) => i * h);
  const y = Array.from({ length: k + 1 }, (_, i) => (i % 2 ? 0.5 : 0));
  const edges = Array.from({ length: k }, (_, i) => [i, i + 1] as [number, number]);
  return { x, y, edges };
}

describe("how a drawing sits", () => {
  it("measures how far it is turned off the lattice", () => {
    // pointed at the top, two sides upright: square
    const h = polygon(6, 0, 0, Math.PI / 2);
    expect(layoutMetrics(h).tilt).toBeCloseTo(0, 6);
    expect(layoutMetrics(turned(h, 10)).tilt).toBeCloseTo(10, 1);
    // turned a whole step of the lattice, it is square again
    expect(layoutMetrics(turned(h, 30)).tilt).toBeCloseTo(0, 1);
  });

  it("takes the largest ring system as the frame, and a ring hung off it askew as askew", () => {
    // naphthalene, square, with a benzene ring hung off it turned 13 degrees
    const s3 = Math.sqrt(3) / 2;
    const nx = [0, s3, s3, 0, -s3, -s3, 2 * s3, 2 * s3, 3 * s3, 3 * s3];
    const ny = [1, 0.5, -0.5, -1, -0.5, 0.5, 1, -1, 0.5, -0.5];
    const nEdges: [number, number][] = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
      [1, 6], [6, 8], [8, 9], [9, 7], [7, 2],
    ];
    const ring = turned(polygon(6, 0, 0, Math.PI / 2), 13);
    // hung from atom 0 of naphthalene, straight up, by one bond
    const top = ring.y.indexOf(Math.min(...ring.y));
    const dx = -ring.x[top];
    const dy = 2 - ring.y[top];
    const x = [...nx, ...ring.x.map((v) => v + dx)];
    const y = [...ny, ...ring.y.map((v) => v + dy)];
    const edges = [
      ...nEdges,
      ...ring.edges.map(([a, b]) => [a + 10, b + 10] as [number, number]),
      [0, 10 + top] as [number, number],
    ];
    const m = layoutMetrics({ x, y, edges });
    expect(m.tilt).toBeCloseTo(0, 6);
    expect(m.gridError).toBeGreaterThan(3);
  });

  it("takes a chain running level as right, and one running up the page as wrong", () => {
    const z = zigzag(8);
    expect(layoutMetrics(z).chainTilt).toBeCloseTo(0, 6);
    // turned a lattice step, still on the lattice, but running up at 60 degrees
    const up = turned(z, 60);
    expect(layoutMetrics(up).tilt).toBeCloseTo(0, 1);
    expect(layoutMetrics(up).chainTilt).toBeCloseTo(60, 1);
  });

  it("reads a lipid's acyl chains from their carbonyl carbons, each stepped chain as the straight chain it would be without its step", () => {
    // ethylene glycol's diester of a nonanoyl, level to the left on top, and a non-4-enoyl (cis) below it, level, stepping down at its
    // C=C as the engine draws a step - the C=C on the zigzag, the bond after it straight down - and level again; the glycol between them
    // at the right, upright. CA 0, its chain 1..8, its =O 9, O 10, the glycol's carbons 11 and 12, O 13, CB 14, its =O 15, its chain
    // 16..23, the C=C 18=19
    const h = Math.sqrt(3) / 2;
    const at: [number, number][] = [
      [0, 2], ...Array.from({ length: 8 }, (_, i) => [-(i + 1) * h, i % 2 ? 2 : 2.5] as [number, number]),
      [0, 3], [h, 1.5], [h, 0.5], [h, -0.5], [h, -1.5], [0, -2], [0, -3],
      [-h, -1.5], [-2 * h, -2], [-3 * h, -1.5], [-4 * h, -2], [-4 * h, -3], [-5 * h, -3.5], [-6 * h, -3], [-7 * h, -3.5],
    ];
    const edges: [number, number][] = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [0, 9], [0, 10], [10, 11], [11, 12],
      [12, 13], [13, 14], [14, 15], [14, 16], [16, 17], [17, 18], [18, 19], [19, 20], [20, 21], [21, 22], [22, 23],
    ];
    const doubles = ["0,9", "14,15", "18,19"];
    const g = {
      x: at.map((p) => p[0]),
      y: at.map((p) => p[1]),
      edges,
      orders: edges.map(([a, b]) => (doubles.includes(`${a},${b}`) ? 2 : 1)),
      elements: at.map((_, i) => ([9, 10, 13, 15].includes(i) ? "O" : "C")),
      hydrogens: at.map((_, i) => ([0, 9, 10, 13, 14, 15].includes(i) ? 0 : [8, 23].includes(i) ? 3 : [18, 19].includes(i) ? 1 : 2)),
    };
    const deg = (r: number) => (r * 180) / Math.PI;
    const m = layoutMetrics(g);
    // tilt: each chain from its carbonyl carbon on its own, the glycol left out - the nonanoyl and the enoyl's first piece level, its
    // piece past the step (4 bonds, its middles 2.5h across and 0.75 down) 19.1 degrees off, by bonds over the 15 bonds measured
    expect(m.chainTilt).toBeCloseTo((4 * deg(Math.atan2(0.75, 2.5 * h))) / 15, 6);
    // splay: the nonanoyl level; the enoyl read by its two pieces' axes summed (2h and 2.5h across, 0.75 down), 10.9 degrees off it
    expect(m.chainSplay).toBeCloseTo(deg(Math.atan2(0.75, 4.5 * h)), 6);
    // (read with no elements, no acyl known: one strand through the glycol, 38.0 degrees; the enoyl by its ends, 7h across and 1.5
    //  down, 13.9 degrees off)
    const bare = layoutMetrics({ x: g.x, y: g.y, edges: g.edges, orders: g.orders });
    expect(bare.chainTilt).toBeCloseTo((16 * deg(Math.atan2(4, 5 * h)) + 4 * deg(Math.atan2(0.75, 2.5 * h))) / 20, 6);
    expect(bare.chainSplay).toBeCloseTo(deg(Math.atan2(1.5, 7 * h)), 6);
  });

  it("lets a short chain hung on a ring run straight out from it", () => {
    // a propyl group on the top of an upright hexagon, running up
    const h = polygon(6, 0, 0, Math.PI / 2);
    const s3 = Math.sqrt(3) / 2;
    const top = h.y.indexOf(Math.max(...h.y));
    const x = [...h.x, 0, s3, s3];
    const y = [...h.y, 2, 2.5, 3.5];
    const edges = [...h.edges, [top, 6], [6, 7], [7, 8]] as [number, number][];
    expect(layoutMetrics({ x, y, edges }).chainTilt).toBeCloseTo(0, 6);
  });

  it("reads a peptide's N end on its level main chain as its left end, not as an NH2 to hang; an amino acid's alone still hangs", () => {
    // Ala-Ala laid as a level zigzag from its N end, its first alpha carbon low: N0 Ca1(C2) C3(=O4) N5 Ca6(C7) C8(=O9) O10, each bond
    // 30 degrees above or below level in turn, the methyls and the C=O's on their atoms' bisectors
    const [h, d] = [Math.sqrt(3) / 2, 0.5];
    const alaAla = {
      x: [0, h, h, 2 * h, 2 * h, 3 * h, 4 * h, 4 * h, 5 * h, 5 * h, 6 * h],
      y: [d, 0, -1, d, d + 1, 0, d, d + 1, 0, -1, d],
      edges: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5], [5, 6], [6, 7], [6, 8], [8, 9], [8, 10]] as [number, number][],
      orders: [1, 1, 1, 2, 1, 1, 1, 1, 2, 1],
      elements: ["N", "C", "C", "C", "O", "N", "C", "C", "C", "O", "O"],
      hydrogens: [2, 1, 3, 0, 0, 1, 1, 3, 0, 0, 1],
    };
    expect(layoutMetrics(alaAla).readingOrder).toBe(0);
    // (alanine alone, its NH2 laid so, level to the left of its alpha carbon: half a fault, as ever - it hangs below)
    const alanine = {
      x: [0, h, h, 2 * h, 2 * h, 3 * h],
      y: [d, 0, -1, d, d + 1, 0],
      edges: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5]] as [number, number][],
      orders: [1, 1, 1, 2, 1],
      elements: ["N", "C", "C", "C", "O", "O"],
      hydrogens: [2, 1, 3, 0, 0, 1],
    };
    expect(layoutMetrics(alanine).readingOrder).toBe(0.5);
  });

  it("reads an acid at the end of a chain on the right, and leaves one on a ring alone", () => {
    // a zigzag with a carboxylic acid on its left end, its C=O up
    const z = zigzag(6);
    const elements = z.x.map(() => "C");
    const x = [...z.x, -Math.sqrt(3) / 2, 0];
    const y = [...z.y, 0.5, -1];
    const edges = [...z.edges, [0, 7], [0, 8]] as [number, number][];
    const orders = [...z.edges.map(() => 1), 2, 1];
    const acid = {
      x,
      y,
      edges,
      orders,
      elements: [...elements, "O", "O"],
      hydrogens: [...elements.map(() => 2), 0, 1],
    };
    expect(layoutMetrics(acid).readingOrder).toBe(1);
    // mirrored, the acid is on the right, its C=O still up
    const mirrored = { ...acid, x: acid.x.map((v) => -v) };
    expect(layoutMetrics(mirrored).readingOrder).toBe(0);
    // turned half round, it is on the right but its C=O is down
    expect(layoutMetrics(turned(acid, 180)).readingOrder).toBe(1);
  });

  it("counts a label's H that runs into another label", () => {
    // C-OH, the H on the right of the O, and another O a little way off
    const base = {
      edges: [[0, 1]] as [number, number][],
      elements: ["C", "O", "O"],
      hydrogens: [3, 1, 0],
      labelled: [false, true, true],
    };
    const clear = layoutMetrics({ ...base, x: [0, 1, 3], y: [0, 0, 0] });
    const onIt = layoutMetrics({ ...base, x: [0, 1, 1.9], y: [0, 0, 0.3] });
    expect(onIt.crowdedLabels).toBeGreaterThan(clear.crowdedLabels);
  });

  it("counts a bond between two labels that their letters all but cover", () => {
    // Pd-NH, the N a bond off at 30 degrees (a chelate's ring bond, drawn
    // as long as the rest): the d reaches along the bond nearly to the N;
    // straight down, the two clear each other
    const at = (nx: number, ny: number) =>
      layoutMetrics({
        x: [-2, -1, 0, nx, nx, nx],
        y: [0, 0, 0, ny, ny + 1, ny + 2],
        edges: [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [4, 5],
        ],
        elements: ["C", "C", "Pd", "N", "C", "C"],
        hydrogens: [3, 2, 0, 1, 2, 3],
        labelled: [false, false, true, true, false, false],
        hydrogenRoom: 0,
        labelRoom: 0,
      }).crowdedLabels;
    expect(at(Math.cos(Math.PI / 6), Math.sin(Math.PI / 6))).toBe(1);
    expect(at(0, -1)).toBe(0);
  });

  it("counts an H's count that runs into a label below it", () => {
    // an NH2 between two bonds rising either side, its H under it and the 2
    // after that, an O a little further down
    const at = (hs: number) =>
      layoutMetrics({
        x: [0, -0.866, 0.866, 0.1],
        y: [0, 0.5, 0.5, -1.22],
        edges: [
          [0, 1],
          [0, 2],
        ],
        elements: ["N", "C", "C", "O"],
        hydrogens: [hs, 3, 3, 0],
        labelled: [true, false, false, true],
      }).crowdedLabels;
    expect(at(1)).toBe(0);
    expect(at(2)).toBeGreaterThan(0);
  });

  it("counts an atom of something else inside a small ring drawn flat, in a complex, as an overlap", () => {
    // a cyclohexyl (0-5) on a palladium (6) with a chlorine (7) on it:
    // outside, then dropped inside the ring
    const h = polygon(6, 0, 0, Math.PI / 2);
    const at = (cx: number, cy: number, metal = "Pd") =>
      layoutMetrics({
        x: [...h.x, 3, cx],
        y: [...h.y, 0, cy],
        edges: [...h.edges, [0, 6], [6, 7]] as [number, number][],
        elements: ["C", "C", "C", "C", "C", "C", metal, "Cl"],
        labelled: [false, false, false, false, false, false, true, true],
      }).overlaps;
    expect(at(4, 0)).toBe(0);
    expect(at(0, 0)).toBe(1);
    // (not in a molecule with no metal, which is drawn well without it)
    expect(at(0, 0, "Si")).toBe(0);
  });

  it("counts a ligand of a metal drawn inside its chelate's ring, of any size up to eight, as an overlap", () => {
    // a seven-membered chelate (0-6, the palladium at 0) with a chlorine (7)
    // on the palladium: outside, then inside the ring
    const h = polygon(7, 0, 0, Math.PI);
    const at = (cx: number, cy: number) =>
      layoutMetrics({
        x: [...h.x, cx],
        y: [...h.y, cy],
        edges: [...h.edges, [0, 7]] as [number, number][],
        elements: ["Pd", "P", "C", "C", "C", "C", "P", "Cl"],
        labelled: [true, true, false, false, false, false, true, true],
      }).overlaps;
    expect(at(h.x[0] - 1.4, h.y[0])).toBe(0);
    expect(at(0, 0)).toBe(1);
  });

  it("counts a name's letters running into an atom, read outward from a bond coming in from the right", () => {
    // OTBS (0) on a carbon (1), and a carbon (2) 1.2 bonds from it on the
    // side its letters run to, or the other side
    const crowding = (from: number, other: number, nameRoom?: number) =>
      layoutMetrics({
        x: [0, from, other],
        y: [0, -0.8, 0],
        edges: [[0, 1]],
        elements: ["OTBS", "C", "C"],
        labelled: [true, false, false],
        hydrogens: [0, 0, 0],
        ...(nameRoom != null ? { nameRoom } : {}),
      }).crowdedLabels;
    // its bond from the left: OTBS, rightward
    expect(crowding(-0.6, 1.2)).toBe(1);
    expect(crowding(-0.6, -1.2)).toBe(0);
    // from the right: TBSO, leftward
    expect(crowding(0.6, -1.2)).toBe(1);
    expect(crowding(0.6, 1.2)).toBe(0);
    // (not counted while a layout sets its parts)
    expect(crowding(-0.6, 1.2, 0)).toBe(0);
  });

  it("adds up its parts to the score", () => {
    const m = layoutMetrics(turned(zigzag(8), 20));
    const sum = Object.values(scoreParts(m)).reduce((a, b) => a + b, 0);
    expect(m.score).toBeCloseTo(sum, 9);
    expect(m.score).toBeGreaterThan(0);
  });
});

describe("conventions the rules give", () => {
  it("wants a sugar's ring oxygen at the top", () => {
    // a pyranose ring, oxygen at the apex, with OH on three ring carbons -
    // the anomeric one, next to the oxygen, upper right
    const h = polygon(6, 0, 0, Math.PI / 2);
    const x = [...h.x];
    const y = [...h.y];
    const edges = [...h.edges];
    const elements = ["O", "C", "C", "C", "C", "C"];
    for (const i of [5, 4, 3]) {
      x.push(h.x[i] * 2);
      y.push(h.y[i] * 2);
      edges.push([i, x.length - 1]);
      elements.push("O");
    }
    const sugar = { x, y, edges, elements, hydrogens: elements.map(() => 1) };
    expect(layoutMetrics(sugar).readingOrder).toBe(0);
    // upside down, the oxygen is at the bottom and the anomeric carbon on the left
    expect(layoutMetrics(turned(sugar, 180)).readingOrder).toBe(2);
  });

  it("tells a lactone from a sugar", () => {
    // the same ring, its oxygen at the top, with a C=O on the carbon next
    // to the oxygen: turned upside down, it is no sugar upside down
    const h = polygon(6, 0, 0, Math.PI / 2);
    const x = [...h.x];
    const y = [...h.y];
    const edges = [...h.edges];
    const orders = h.edges.map(() => 1);
    const elements = ["O", "C", "C", "C", "C", "C"];
    for (const [i, order] of [[5, 2], [4, 1], [3, 1]]) {
      x.push(h.x[i] * 2);
      y.push(h.y[i] * 2);
      edges.push([i, x.length - 1]);
      orders.push(order);
      elements.push("O");
    }
    const lactone = { x, y, edges, orders, elements, hydrogens: elements.map((e) => (e === "O" ? 1 : 1)) };
    expect(layoutMetrics(turned(lactone, 180)).readingOrder).toBe(0);
  });

  it("reads a chain folded back on itself from its carboxyl, above its tail", () => {
    // a hairpin: an acid's chain running left along the top, turning, and
    // its tail running right along the bottom; the acid's C=O level
    const s3 = Math.sqrt(3) / 2;
    const x: number[] = [];
    const y: number[] = [];
    for (let i = 0; i < 7; i++) {
      x.push(6 * s3 - i * s3);
      y.push(2 + (i % 2) * 0.5);
    }
    for (let i = 0; i < 7; i++) {
      x.push(i * s3);
      y.push(-(i % 2) * 0.5);
    }
    const edges = [...Array(13).keys()].map((i) => [i, i + 1] as [number, number]);
    // the carboxyl on the chain's first carbon (0): =O and OH either side
    x.push(7 * s3, 6 * s3 + 0.5);
    y.push(2.5, 1.2);
    edges.push([0, 14], [0, 15]);
    const hairpin = {
      x,
      y,
      edges,
      orders: [...Array<number>(13).fill(1), 2, 1],
      elements: [...x.slice(0, 14).map(() => "C"), "O", "O"],
      hydrogens: [...x.slice(0, 14).map(() => 2), 0, 1],
    };
    const upsideDown = { ...hairpin, y: hairpin.y.map((v) => -v) };
    expect(layoutMetrics(upsideDown).readingOrder).toBeGreaterThan(layoutMetrics(hairpin).readingOrder);
  });

  it("wants a sugar hung on a macrolide seen from its face, wherever its ring O falls", () => {
    // a ring of twelve carbons, and on its first atom, by an O (12), a
    // pyranose (13-18, its ring O 18) with two OHs (19, 20), its anomeric
    // carbon (13) on the left, facing the ring
    const sugar = (clockwise: boolean) => {
      const R = 1 / (2 * Math.sin(Math.PI / 12));
      const x: number[] = [];
      const y: number[] = [];
      for (let i = 0; i < 12; i++) {
        x.push(R * Math.cos((i * 2 * Math.PI) / 12) - R);
        y.push(R * Math.sin((i * 2 * Math.PI) / 12));
      }
      x.push(1);
      y.push(0);
      // round the ring from the anomeric carbon, on the left
      const at = (k: number) => Math.PI - ((clockwise ? 1 : -1) * k * Math.PI) / 3;
      for (let k = 0; k < 6; k++) {
        x.push(3 + Math.cos(at(k)));
        y.push(Math.sin(at(k)));
      }
      for (const k of [1, 2]) {
        x.push(3 + 2 * Math.cos(at(k)));
        y.push(2 * Math.sin(at(k)));
      }
      const edges: [number, number][] = [];
      for (let i = 0; i < 12; i++) edges.push([i, (i + 1) % 12]);
      edges.push([0, 12], [12, 13]);
      for (let k = 0; k < 6; k++) edges.push([13 + k, 13 + ((k + 1) % 6)]);
      edges.push([14, 19], [15, 20]);
      const elements = [...Array(12).fill("C"), "O", "C", "C", "C", "C", "C", "O", "O", "O"];
      const hydrogens = elements.map((e, i) => (i >= 19 ? 1 : e === "C" ? 1 : 0));
      return { x, y, edges, elements, hydrogens };
    };
    // the face counts, and only the face: set without it, nothing counts
    const face = (g: ReturnType<typeof sugar>) =>
      layoutMetrics(g).readingOrder - layoutMetrics({ ...g, sugarFaces: false }).readingOrder;
    expect(face(sugar(true))).toBe(0);
    expect(face(sugar(false))).toBe(1);
  });

  it("wants fused rings in a row, the rest above and to the right", () => {
    // phenanthrene: two rings in a row, the third up and to the right
    const s3 = Math.sqrt(3) / 2;
    const hex = (cx: number, cy: number) => polygon(6, cx, cy, Math.PI / 2);
    const parts = [hex(0, 0), hex(2 * s3, 0), hex(3 * s3, 1.5)];
    const x: number[] = [];
    const y: number[] = [];
    const edges: [number, number][] = [];
    const at = (px: number, py: number) => {
      const i = x.findIndex((v, k) => Math.abs(v - px) < 1e-6 && Math.abs(y[k] - py) < 1e-6);
      if (i >= 0) return i;
      x.push(px);
      y.push(py);
      return x.length - 1;
    };
    for (const p of parts) {
      const ids = p.x.map((v, i) => at(v, p.y[i]));
      for (const [a, b] of p.edges) {
        const e: [number, number] = [ids[a], ids[b]];
        if (!edges.some(([c, d]) => (c === e[0] && d === e[1]) || (c === e[1] && d === e[0]))) edges.push(e);
      }
    }
    const g = { x, y, edges };
    expect(layoutMetrics(g).ringOrder).toBe(0);
    // turned half round, the third ring is down and to the left
    expect(layoutMetrics(turned(g, 180)).ringOrder).toBeGreaterThan(0);
  });
});

describe("an atom asked to sit in a line (`straight`)", () => {
  // C=C-C, its middle atom 1 at 180 degrees or at 120
  const chain = (deg: number, straight?: boolean[]) => {
    const t = (deg * Math.PI) / 180;
    return layoutMetrics({ x: [-1, 0, -Math.cos(t)], y: [0, 0, Math.sin(t)], edges: [[0, 1], [1, 2]], orders: [2, 1], ...(straight ? { straight } : {}) });
  };

  it("measures it against a straight line: no worse straight than bent, and the other way without", () => {
    const asked = [false, true, false];
    expect(chain(180, asked).angleError).toBeLessThan(chain(120, asked).angleError);
    expect(chain(180, asked).score).toBeLessThan(chain(120, asked).score);
    expect(chain(120).angleError).toBeLessThan(chain(180).angleError);
  });
});

describe("an atom between two double bonds", () => {
  // X=M=X, its middle atom 1 at 180 degrees or at 120
  const three = (deg: number, middle: string, charge = 0) => {
    const t = (deg * Math.PI) / 180;
    return layoutMetrics({ x: [-1, 0, -Math.cos(t)], y: [0, 0, Math.sin(t)], edges: [[0, 1], [1, 2]], orders: [2, 2], elements: ["O", middle, "O"], charges: [0, charge, 0] });
  };

  it("measures one left with no lone pair against a straight line - C, N+, Si, B- - and a sulfur's or a selenium's against 120 degrees", () => {
    // (CO2, nitronium O=N+=O, O=Si=O and metaborate O=B-=O are linear, no electron left over at the middle; SO2 and SeO2 are bent by
    //  the lone pair their S and Se keep)
    expect(three(180, "C").angleError).toBeCloseTo(0, 6);
    expect(three(120, "C").angleError).toBeCloseTo(60, 6);
    expect(three(180, "N", 1).angleError).toBeCloseTo(0, 6);
    expect(three(180, "Si").angleError).toBeCloseTo(0, 6);
    expect(three(180, "B", -1).angleError).toBeCloseTo(0, 6);
    expect(three(120, "S").angleError).toBeCloseTo(0, 6);
    expect(three(180, "S").angleError).toBeCloseTo(60, 6);
    expect(three(120, "Se").angleError).toBeCloseTo(0, 6);
  });

  it("takes an atom with no element given for a carbon, as the core's runs do", () => {
    const t = (120 * Math.PI) / 180;
    const bent = layoutMetrics({ x: [-1, 0, -Math.cos(t)], y: [0, 0, Math.sin(t)], edges: [[0, 1], [1, 2]], orders: [2, 2] });
    expect(bent.angleError).toBeCloseTo(60, 6);
  });
});

describe("the two angles read and not scored", () => {
  /** A point a bond (or `len`) from `o`, at `deg` degrees. */
  const at = (deg: number, o = { x: 0, y: 0 }, len = 1) => ({
    x: o.x + len * Math.cos((deg * Math.PI) / 180),
    y: o.y + len * Math.sin((deg * Math.PI) / 180),
  });
  /** A drawing of the atoms at `points`, bonded by `edges` with `orders`. */
  const drawing = (points: { x: number; y: number }[], edges: [number, number][], orders: number[], more: object = {}) => ({
    x: points.map((p) => p.x),
    y: points.map((p) => p.y),
    edges,
    orders,
    ...more,
  });
  /** Acetic acid, its carbonyl carbon 1 at the middle: the methyl 0, the double-bonded O 2 and the OH 3 at these directions. */
  const acid = (methyl: number, oxo: number, hydroxy: number) =>
    drawing([at(methyl), { x: 0, y: 0 }, at(oxo), at(hydroxy)], [[0, 1], [1, 2], [1, 3]], [1, 2, 1]);
  /** A regular ring of `k`, bond length 1, its atom 0 at (r, 0), and the atoms `out` bonded to atom 0, by `orders` (Kekulé ones for the ring first). */
  const ringWith = (k: number, out: { x: number; y: number }[], ringOrders: number[] = [], outOrders: number[] = [], more: object = {}) => {
    const r = polygon(k);
    const points = r.x.map((x, i) => ({ x, y: r.y[i] }));
    const edges: [number, number][] = [...r.edges, ...out.map((_, i) => [0, k + i] as [number, number])];
    const orders = [...r.edges.map((_, i) => ringOrders[i] ?? 1), ...out.map((_, i) => outOrders[i] ?? 1)];
    return { atom0: points[0], geometry: drawing([...points, ...out], edges, orders, more) };
  };
  const toluene = (turn: number) => {
    const ipso = { x: 1, y: 0 };
    return ringWith(6, [at(turn, ipso)], [2, 1, 2, 1, 2, 1]).geometry;
  };

  it("reads a trigonal atom's three angles against 120 degrees: acetic acid", () => {
    // 120 / 120 / 120
    expect(trigonalBends(acid(210, 90, 330)).largest).toBeCloseTo(0, 9);
    // the double-bonded O turned 30 towards the OH: 150 / 120 / 90
    expect(trigonalBends(acid(210, 60, 330)).largest).toBeCloseTo(30, 9);
    // a T: 90 / 90 / 180
    expect(trigonalBends(acid(180, 90, 0)).largest).toBeCloseTo(60, 9);
    // only the carbonyl carbon is read, and nothing of a ring's bisector
    expect(trigonalBends(acid(210, 60, 330)).atoms.map((t) => t.atom)).toEqual([1]);
    expect(bisectorMisses(acid(210, 60, 330)).atoms).toEqual([]);
  });

  it("reads a ring atom's one bond out against the bisector of the larger angle: toluene", () => {
    expect(bisectorMisses(toluene(0)).largest).toBeCloseTo(0, 9);
    expect(bisectorMisses(toluene(30)).largest).toBeCloseTo(30, 9);
    expect(bisectorMisses(toluene(-30)).largest).toBeCloseTo(30, 9);
    // the ipso carbon alone: the other ring atoms have no bond out drawn
    expect(bisectorMisses(toluene(30)).atoms.map((t) => t.atom)).toEqual([0]);
    // no trigonal atom outside a small ring
    expect(trigonalBends(toluene(30)).atoms).toEqual([]);
  });

  it("reads the bisector, not 120 degrees, on a five-membered ring: methylcyclopentane", () => {
    // the ring's angle 108, the two outside it 126 and 126
    const { atom0, geometry } = ringWith(5, []);
    const methyl = at(0, atom0);
    const g = ringWith(5, [methyl]).geometry;
    expect(bisectorMisses(g).largest).toBeCloseTo(0, 9);
    expect(bisectorMisses(ringWith(5, [at(10, atom0)]).geometry).largest).toBeCloseTo(10, 9);
    expect(bisectorMisses(geometry).atoms).toEqual([]);
  });

  it("reads a pair of bonds out by their mean direction: 1,1-dimethylcyclohexane", () => {
    const ipso = { x: 1, y: 0 };
    // 60 degrees apart, symmetric about the bisector
    expect(bisectorMisses(ringWith(6, [at(30, ipso), at(-30, ipso)]).geometry).largest).toBeCloseTo(0, 9);
    // both turned 20 the same way: their mean 20 off
    expect(bisectorMisses(ringWith(6, [at(50, ipso), at(-10, ipso)]).geometry).largest).toBeCloseTo(20, 9);
  });

  it("leaves an H drawn on a ring atom out, and reads the bond beside it alone", () => {
    // a methyl turned 30 off the bisector, and the H of the stereocentre drawn 60 off it the other way: read as the methyl alone, 30
    // (the pair's mean would be 15)
    const ipso = { x: 1, y: 0 };
    const elements = ["C", "C", "C", "C", "C", "C", "C", "H"];
    const g = ringWith(6, [at(30, ipso), at(-60, ipso)], [], [], { elements }).geometry;
    expect(bisectorMisses(g).largest).toBeCloseTo(30, 9);
    // (an H not known as one, its element not given, is a bond out as any other)
    expect(bisectorMisses(ringWith(6, [at(30, ipso), at(-60, ipso)]).geometry).largest).toBeCloseTo(15, 9);
  });

  it("reads a ring C=O as a bond out: cyclohexanone", () => {
    const ipso = { x: 1, y: 0 };
    const ketone = (turn: number) => ringWith(6, [at(turn, ipso)], [], [2]).geometry;
    expect(bisectorMisses(ketone(0)).largest).toBeCloseTo(0, 9);
    expect(bisectorMisses(ketone(10)).largest).toBeCloseTo(10, 9);
    // its carbon is in a six-membered ring: no trigonal atom read
    expect(trigonalBends(ketone(10)).atoms).toEqual([]);
  });

  it("reads a C=O in a ring of nine or more as a trigonal atom too", () => {
    // a regular nonagon, its C=O on the bisector: the ring's angle 140, the two outside 110 and 110
    const r = 1 / (2 * Math.sin(Math.PI / 9));
    const g = ringWith(9, [at(0, { x: r, y: 0 })], [], [2]).geometry;
    expect(bisectorMisses(g).largest).toBeCloseTo(0, 9);
    expect(trigonalBends(g).largest).toBeCloseTo(20, 9);
  });

  it("reads a ring atom whose ring bonds lie in one line against the line square to them, on the side of its bond out", () => {
    // a four-membered ring drawn with a straight angle at atom 1, its bond out down from it
    const points = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1.5 }];
    const ring: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0]];
    const out = (deg: number) => drawing([...points, at(deg, points[1])], [...ring, [1, 4]], [1, 1, 1, 1, 1]);
    expect(bisectorMisses(out(-90)).largest).toBeCloseTo(0, 9);
    expect(bisectorMisses(out(-70)).largest).toBeCloseTo(20, 9);
  });

  it("does not read a ring drawn in perspective: a chair", () => {
    // a six-membered ring drawn as a solid, a C=O and an OH on it turned well off its bisector, and an acetyl on the OH's O
    const ipso = { x: 1, y: 0 };
    const o = at(40, ipso);
    const hydroxy = at(200, { x: -1, y: 0 });
    const ring = polygon(6);
    const points = [...ring.x.map((x, i) => ({ x, y: ring.y[i] })), o, hydroxy, at(120, hydroxy), at(180, at(120, hydroxy)), at(60, at(120, hydroxy))];
    const edges: [number, number][] = [...ring.edges, [0, 6], [3, 7], [7, 8], [8, 9], [8, 10]];
    const orders = [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 2];
    const flat = drawing(points, edges, orders);
    expect(bisectorMisses(flat).atoms.map((t) => t.atom).sort()).toEqual([0, 3]);
    const solid = drawing(points, edges, orders, { perspective: points.map((_, i) => i < 6) });
    expect(bisectorMisses(solid).atoms).toEqual([]);
    // (nor one drawn with depth, as a bridge across a ring makes it)
    const deep = drawing(points, edges, orders, { depth: points.map((_, i) => (i === 1 ? 1 : 0)) });
    expect(bisectorMisses(deep).atoms).toEqual([]);
    // the acetyl's carbonyl carbon, in no ring, is read: 120 / 120 / 120 here
    expect(trigonalBends(solid).atoms.map((t) => t.atom)).toEqual([8]);
    expect(trigonalBends(solid).largest).toBeCloseTo(0, 9);
  });

  it("reports them with the measures, weighing nothing, and not where they are not read", () => {
    const bent = toluene(30);
    const m = layoutMetrics(bent);
    expect(m.bisectorMiss).toBeCloseTo(30, 9);
    expect(m.trigonalBend).toBe(0);
    expect(layoutMetrics(acid(210, 60, 330)).trigonalBend).toBeCloseTo(30, 9);
    const unread = layoutMetrics({ ...bent, bends: false });
    expect(unread.bisectorMiss).toBe(0);
    expect(unread.score).toBe(m.score);
    expect(scoreParts(m).bisectorMiss).toBe(0);
    expect(scoreParts(m).trigonalBend).toBe(0);
  });
});

describe("a label's H in the way, counted", () => {
  // ethanol's C-O drawn level, the O on the right: its H written beside it, further right (hydrogenSpot)
  const h = hydrogenWritten(hydrogenSpot([{ x: -1, y: 0 }]), 1);
  const ethanol = (more: { x: number; y: number }[] = [], moreEdges: [number, number][] = []) => ({
    x: [-0.87, 0, 1, ...more.map((p) => p.x)],
    y: [0.5, 0, 0, ...more.map((p) => p.y)],
    edges: [[0, 1], [1, 2], ...moreEdges] as [number, number][],
    orders: [1, 1, ...moreEdges.map(() => 1)],
    elements: ["C", "C", "O", ...more.map(() => "C")],
    hydrogens: [3, 2, 1, ...more.map(() => 3)],
    labelled: [false, false, true, ...more.map(() => false)],
  });

  it("counts none where the H is clear", () => {
    expect(layoutMetrics(ethanol()).hydrogensInTheWay).toBe(0);
  });

  it("counts one for an H on another bond, and one for an H on another atom", () => {
    // a bond across where the H is written, its ends well off it
    const across = ethanol([{ x: 1 + h.x, y: 0.9 }, { x: 1 + h.x, y: -0.9 }], [[3, 4]]);
    expect(layoutMetrics(across).hydrogensInTheWay).toBe(1);
    // a methyl's carbon on the H
    const onAtom = ethanol([{ x: 1 + h.x, y: 0 }], [[1, 3]]);
    expect(layoutMetrics(onAtom).hydrogensInTheWay).toBe(1);
  });

  it("counts two labels' H's side by side a word's space apart as meeting: NH HN, 0.65 of a bond apart, reads as one word", () => {
    // (two NH's level with each other, their N's 1.65 apart, each H written on the side facing the other: NH HN)
    const nh = { x: 0.5, y: 0, count: false };
    const hn = (gap: number) => ({ x: 0.5 + gap, y: 0, count: false });
    expect(hydrogensMeet(nh, hn(0.65))).toBe(true);
    expect(hydrogensMeet(hn(0.65), nh)).toBe(true);
    // (0.8 of a bond apart, a word's space, as between an H and another label's symbol: clear)
    expect(hydrogensMeet(nh, hn(0.8))).toBe(false);
    // (one over the other, a line apart: clear; half a bond: met)
    expect(hydrogensMeet(nh, { x: 0.5, y: 0.6, count: false })).toBe(false);
    expect(hydrogensMeet(nh, { x: 0.5, y: 0.5, count: false })).toBe(true);
    // (an NH2's count after its H reaches 0.3 further: the next H that far on meets it)
    expect(hydrogensMeet({ ...nh, count: true }, hn(1))).toBe(true);
    expect(hydrogensMeet(nh, hn(1))).toBe(false);
    // and so counted where the drawing is read: two N's, each with its H toward the other, 1.65 of a bond apart
    const two = {
      x: [-1, 0, 1.65, 2.65],
      y: [0, 0, 0, 0],
      edges: [[0, 1], [2, 3]] as [number, number][],
      orders: [1, 1],
      elements: ["C", "N", "N", "C"],
      hydrogens: [3, 1, 1, 3],
      labelled: [false, true, true, false],
    };
    // (the pair counted once, as two H's in each other's way always were)
    expect(layoutMetrics(two).hydrogensInTheWay).toBe(1);
    expect(layoutMetrics({ ...two, x: [-1, 0, 1.85, 2.85] }).hydrogensInTheWay).toBe(0);
  });

  it("weighs nothing more than the crowding already did, and is not read where the angles are not", () => {
    const across = ethanol([{ x: 1 + h.x, y: 0.9 }, { x: 1 + h.x, y: -0.9 }], [[3, 4]]);
    const m = layoutMetrics(across);
    expect(scoreParts(m).hydrogensInTheWay).toBe(0);
    const unread = layoutMetrics({ ...across, bends: false });
    expect(unread.hydrogensInTheWay).toBe(0);
    expect(unread.score).toBe(m.score);
    // (and counted where the crowding weighs nothing: the count is of the drawing, not of the weight)
    expect(layoutMetrics({ ...across, hydrogenRoom: 0 }).hydrogensInTheWay).toBe(1);
  });
});

describe("a label on an upright bond, read the way its H runs into less", () => {
  // ethanol's C-O drawn upright, the O above its carbon: its H written beside it - rightward (OH) as its bonds decide, or leftward (HO)
  const up = { x: 0, y: 1 };
  const right = hydrogenWritten(hydrogenSpot([up]), 1);
  const left = hydrogenWritten(hydrogenSpot([up], "left"), 1);
  const ethanol = (more: { x: number; y: number }, lean = 0) => ({
    x: [-0.87, 0, lean, more.x],
    y: [0.5, 0, -1, more.y],
    edges: [[0, 1], [1, 2], [1, 3]] as [number, number][],
    orders: [1, 1, 1],
    elements: ["C", "C", "O", "C"],
    hydrogens: [3, 1, 1, 3],
    labelled: [false, false, true, false],
  });
  // (a methyl's carbon where the H would be written rightward, or leftward)
  const onRight = ethanol({ x: right.x, y: -1 + right.y });
  const onLeft = ethanol({ x: left.x, y: -1 + left.y });

  it("reads HO where its H written rightward would land on an atom, and OH where leftward would", () => {
    expect(readingsChosen(onRight)[2]).toBe("left");
    expect(readingsChosen(onLeft)[2]).toBeUndefined();
  });

  it("is measured as it reads: the H read leftward is no longer in the way", () => {
    expect(layoutMetrics(onRight).hydrogensInTheWay).toBe(1);
    expect(layoutMetrics({ ...onRight, reads: readingsChosen(onRight) }).hydrogensInTheWay).toBe(0);
  });

  it("never reads one whose side the chemist set, nor one whose bond is not upright, drawn in depth itself, or on a cage drawn as a solid", () => {
    const set = { ...onRight, sides: [undefined, undefined, "right" as const, undefined] };
    expect(readingsChosen(set)[2]).toBeUndefined();
    expect(layoutMetrics({ ...set, reads: [undefined, undefined, "left", undefined] }).hydrogensInTheWay).toBe(1);
    expect(readingsChosen(ethanol({ x: right.x, y: -1 + right.y }, 0.5))[2]).toBeUndefined();
    expect(readingsChosen({ ...onRight, depth: [null, 0.5, 0.5, null] })[2]).toBeUndefined();
    expect(readingsChosen({ ...onRight, depth: [null, 0.5, null, null], perspective: [false, true, false, false] })[2]).toBeUndefined();
  });

  it("reads one on a ring atom of a bridge drawn across flat rings as on a flat ring: in depth, not in perspective", () => {
    expect(readingsChosen({ ...onRight, depth: [null, 0.5, null, null] })[2]).toBe("left");
    expect(readingsChosen({ ...onRight, depth: [null, 0.5, null, null], perspective: [false, false, false, false] })[2]).toBe("left");
  });
});

describe("a label put to read on a free side of its row, as the page draws it", () => {
  // a ring NH, its bonds at 80 and 200 degrees: its H stacked under it as they give it - or, on the row, to the right, which
  // its bonds leave free (the left is within 45 degrees of the bond at 200); a bond of two more carbons passing just under it
  const at = (d: number) => ({ x: Math.cos((d * Math.PI) / 180), y: Math.sin((d * Math.PI) / 180) });
  const stacked = hydrogenWritten(hydrogenSpot([at(80), at(200)]), 1);
  const ringNH = {
    x: [0, at(80).x, at(200).x, stacked.x - 0.6, stacked.x + 0.4],
    y: [0, at(80).y, at(200).y, stacked.y - 0.05, stacked.y - 0.05],
    edges: [[0, 1], [0, 2], [3, 4]] as [number, number][],
    orders: [1, 1, 1],
    elements: ["N", "C", "C", "C", "C"],
    hydrogens: [1, 2, 2, 3, 3],
    labelled: [true, false, false, false, false],
  };
  const reading = (r: "left" | "right") => [r, undefined, undefined, undefined, undefined];

  it("may put an NH's H on its row only on a side its bonds leave free; an OH on an upright bond either way; and last each over or under it, away from its bonds", () => {
    expect(stacked.y).toBeLessThan(0);
    expect(readingsOpen(ringNH)[0]).toEqual(["right", "below"]);
    // (one bond up, one down to the right: under it, never up on the bond)
    expect(readingsOpen({ ...ringNH, x: [0, at(90).x, at(-36).x, 3, 4], y: [0, at(90).y, at(-36).y, 3, 3] })[0]).toEqual(["left", "below"]);
    // (both bonds up, 60 degrees each side of straight up: free there, and not offered)
    expect(readingsOpen({ ...ringNH, x: [0, at(30).x, at(150).x, 3, 4], y: [0, at(30).y, at(150).y, 3, 3] })[0]).toEqual(["below"]);
    expect(readingsOpen({ ...ringNH, sides: ["below", undefined, undefined, undefined, undefined] })[0]).toEqual([]);
    expect(readingsOpen({ ...ringNH, depth: [0.5, null, null, null, null] })[0]).toEqual([]);
    expect(readingsOpen({ ...ringNH, perspective: [false, true, false, false, false] })[0]).toEqual([]);
    const upright = { x: [0, 0], y: [0, -1], edges: [[0, 1]] as [number, number][], orders: [1], elements: ["O", "C"], hydrogens: [1, 3], labelled: [true, false] };
    expect(readingsOpen(upright)[0]).toEqual(["left", "right", "above"]);
  });

  it("is measured as it reads: the H stacked onto the bond is in the way, put on the row to the right it is not; to the left, not free, as its bonds give it", () => {
    expect(layoutMetrics(ringNH).hydrogensInTheWay).toBeGreaterThan(0);
    expect(layoutMetrics({ ...ringNH, reads: reading("right") }).hydrogensInTheWay).toBe(0);
    expect(layoutMetrics({ ...ringNH, reads: reading("left") }).hydrogensInTheWay).toBe(layoutMetrics(ringNH).hydrogensInTheWay);
  });
});
