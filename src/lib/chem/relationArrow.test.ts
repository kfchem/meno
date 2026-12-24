import { describe, expect, it } from "vitest";
import { ACS_LABEL_SET, type LabelSet, type TextItem } from "./layout2d";
import { registerCut, registerGlyphs, type GlyphSource } from "./labelFonts";
import { linkOutlines, linkParts, linkStrokes, pointAt, type PushShape } from "./pushArrow";
import {
  arcsApart,
  arcsCross,
  boxClear,
  crossingsOf,
  enclosedBy,
  fromOutside,
  labelsEntered,
  laidOf,
  linkMeasures,
  linkShape,
  riseOf,
  tipRoom,
  tipWay,
  writtenH,
  HEAD_ROOM,
  TIP_BARE_CLEAR,
  TIP_LABEL_CLEAR,
  type LinkEndAt,
  type LinkLook,
  type LinkScene,
} from "./relationArrow";
import { ACS_1996 } from "./style";

type P = { x: number; y: number };
const L = 1;
const m = linkMeasures(ACS_1996, L);
/** The labels' size against the bond, as ACS 1996 sets them: 10 pt on a 14.4 pt bond. */
const em = 10 / 14.4;
const both: LinkLook = { m, em, heads: [true, true] };
const one: LinkLook = { m, em, heads: [false, true] };
const DEG = Math.PI / 180;

/** An H's label: how far its ink reaches from its atom, near enough to Arial's H. */
const H_BOX = { left: 0.36 * em, right: 0.36 * em, top: 0.36 * em, bottom: 0.36 * em };

/**
 * A drawing to lay arrows on: its atoms by name and where they are (in bonds), its bonds, and which atoms are drawn
 * as an H's label - the rest bare vertices.
 */
function drawing(atoms: Record<string, [number, number]>, bonds: [string, string][], labelled: string[] = []) {
  const at = (k: string): P => ({ x: atoms[k][0], y: atoms[k][1] });
  const ids = Object.keys(atoms);
  const scene: LinkScene = {
    segments: bonds.map(([a, b]) => [at(a), at(b)] as const),
    boxes: labelled.map((k) => ({ min: { x: at(k).x - H_BOX.left, y: at(k).y - H_BOX.bottom }, max: { x: at(k).x + H_BOX.right, y: at(k).y + H_BOX.top }, at: at(k) })),
    atoms: ids.map(at),
  };
  const end = (k: string): LinkEndAt => ({
    id: ids.indexOf(k) + 1,
    at: at(k),
    atom: at(k),
    clear: labelled.includes(k) ? boxClear(H_BOX, TIP_LABEL_CLEAR * em) : () => TIP_BARE_CLEAR * L,
    away: bonds.flatMap(([a, b]) => (a === k ? [at(b)] : b === k ? [at(a)] : [])).map((p) => ({ x: p.x - at(k).x, y: p.y - at(k).y })),
  });
  return { scene, end, at };
}

const pts = (s: PushShape, n = 64) => Array.from({ length: n + 1 }, (_, i) => pointAt(s, i / n));

/** What every laid arc must be (R1, R2): its tips where its ends keep clear, reached from outside, its heads clear of every bond and other label. */
function holdsR1R2(shape: PushShape, a: LinkEndAt, b: LinkEndAt, scene: LinkScene, look: LinkLook) {
  const room = tipRoom(shape, [a, b], scene, look);
  expect(room.tips[0]).toBeCloseTo(0, 6);
  expect(room.tips[1]).toBeCloseTo(0, 6);
  expect(room.head).toBeGreaterThanOrEqual(HEAD_ROOM * em - 1e-9);
  expect(fromOutside(shape, a, 0)).toBe(true);
  expect(fromOutside(shape, b, 1)).toBe(true);
}

describe("an arrow between atoms, as Meno lays it", () => {
  it("R5: two H's 2 L apart with nothing between rise 0.4 L to 1.0 L, on the open side", () => {
    const d = drawing({ C1: [0, -1], H1: [0, 0], C2: [2, -1], H2: [2, 0] }, [["C1", "H1"], ["C2", "H2"]], ["H1", "H2"]);
    const laid = linkShape(d.end("H1"), d.end("H2"), d.scene, both)!;
    const { rise, side } = riseOf(pts(laid.shape), d.at("H1"), d.at("H2"));
    expect(side).toBe(1);
    expect(laid.side).toBe(1);
    expect(rise).toBeGreaterThanOrEqual(0.4);
    expect(rise).toBeLessThanOrEqual(1.0);
    expect(crossingsOf(pts(laid.shape), d.scene.segments)).toHaveLength(0);
    holdsR1R2(laid.shape, d.end("H1"), d.end("H2"), d.scene, both);
  });

  it("R4: a side by hand where no arc can come - below two H's drawn up - gives way, and the arrow is laid as Meno lays it, not lost", () => {
    const d = drawing({ C1: [0, -1], H1: [0, 0], C2: [2, -1], H2: [2, 0] }, [["C1", "H1"], ["C2", "H2"]], ["H1", "H2"]);
    const free = linkShape(d.end("H1"), d.end("H2"), d.scene, both)!;
    const below = linkShape(d.end("H1"), d.end("H2"), d.scene, both, -1);
    expect(below).not.toBeNull();
    expect(below!.side).toBe(1);
    expect(below!.shape).toEqual(free.shape);
  });

  it("R3: two H's drawn up from C1 and C3 of a zigzag chain - the arc passes above, crossing nothing", () => {
    const d = drawing(
      { C1: [0, 0], C2: [0.866, -0.5], C3: [1.732, 0], C4: [2.598, -0.5], H1: [0, 1], H3: [1.732, 1] },
      [["C1", "C2"], ["C2", "C3"], ["C3", "C4"], ["C1", "H1"], ["C3", "H3"]],
      ["H1", "H3"],
    );
    const laid = linkShape(d.end("H1"), d.end("H3"), d.scene, both)!;
    expect(crossingsOf(pts(laid.shape), d.scene.segments)).toHaveLength(0);
    expect(labelsEntered(pts(laid.shape), d.scene.boxes)).toHaveLength(0);
    expect(Math.min(...pts(laid.shape).map((p) => p.y))).toBeGreaterThan(1);
    holdsR1R2(laid.shape, d.end("H1"), d.end("H3"), d.scene, both);
  });

  it("R3: H up on C1 and H down on C4 of butane - the arc goes round a chain end, crossing nothing", () => {
    const d = drawing(
      { C1: [0, 0], C2: [0.866, 0.5], C3: [1.732, 0], C4: [2.598, 0.5], H1: [0, 1], H4: [2.598, -0.5] },
      [["C1", "C2"], ["C2", "C3"], ["C3", "C4"], ["C1", "H1"], ["C4", "H4"]],
      ["H1", "H4"],
    );
    const laid = linkShape(d.end("H1"), d.end("H4"), d.scene, both)!;
    const p = pts(laid.shape);
    expect(crossingsOf(p, d.scene.segments)).toHaveLength(0);
    expect(labelsEntered(p, d.scene.boxes)).toHaveLength(0);
    // (round an end: past C1's left or C4's right)
    expect(Math.min(...p.map((q) => q.x)) < 0 || Math.max(...p.map((q) => q.x)) > 2.598).toBe(true);
    holdsR1R2(laid.shape, d.end("H1"), d.end("H4"), d.scene, both);
  });

  it("R3: two axial H's on the same face of a chair - the arc lies on that face's side", () => {
    const d = drawing(
      { C1: [0, 0], C2: [0.8, -0.35], C3: [1.8, -0.2], C4: [2.5, 0.25], C5: [1.7, 0.6], C6: [0.7, 0.45], H4: [2.5, 1.25], H6: [0.7, 1.45] },
      [["C1", "C2"], ["C2", "C3"], ["C3", "C4"], ["C4", "C5"], ["C5", "C6"], ["C6", "C1"], ["C4", "H4"], ["C6", "H6"]],
      ["H4", "H6"],
    );
    const laid = linkShape(d.end("H6"), d.end("H4"), d.scene, both)!;
    const p = pts(laid.shape);
    expect(crossingsOf(p, d.scene.segments)).toHaveLength(0);
    // (above the line between the two H's: the face they stand on)
    expect(riseOf(p, d.at("H6"), d.at("H4")).side).toBe(1);
    expect(Math.min(...p.map((q) => q.y))).toBeGreaterThan(1.25);
    holdsR1R2(laid.shape, d.end("H6"), d.end("H4"), d.scene, both);
  });

  it("R4: propane with C2 at the top, an H outward from C1 and from C3 - the arc passes below, enclosing no atom", () => {
    const d = drawing(
      { C1: [0, 0], C2: [0.866, 0.5], C3: [1.732, 0], H1: [-0.5, -0.866], H3: [2.232, -0.866] },
      [["C1", "C2"], ["C2", "C3"], ["C1", "H1"], ["C3", "H3"]],
      ["H1", "H3"],
    );
    const laid = linkShape(d.end("H1"), d.end("H3"), d.scene, both)!;
    const p = pts(laid.shape);
    expect(laid.side).toBe(-1);
    expect(enclosedBy(p, d.at("H1"), d.at("H3"), d.scene.atoms)).toBe(0);
    expect(crossingsOf(p, d.scene.segments)).toHaveLength(0);
    // (chosen by hand, the other side is kept)
    const above = linkShape(d.end("H1"), d.end("H3"), d.scene, both, 1)!;
    expect(above.side).toBe(1);
    expect(riseOf(pts(above.shape), d.at("H1"), d.at("H3")).side).toBe(1);
  });

  it("R4: alike either way, anticlockwise from the lower id", () => {
    const d = drawing({ A: [0, 0], B: [2, 0] }, []);
    const ab = linkShape(d.end("A"), d.end("B"), d.scene, both)!;
    const ba = linkShape(d.end("B"), d.end("A"), d.scene, both)!;
    // (from A, the lower: the arc on the right of the way from A to B - below - either way it is laid)
    expect(riseOf(pts(ab.shape), d.at("A"), d.at("B")).side).toBe(-1);
    expect(riseOf(pts(ba.shape), d.at("A"), d.at("B")).side).toBe(-1);
  });

  it("a carbon end: a bare vertex inside a chain is reached from outside its two bonds, its tip 0.18 L off", () => {
    const d = drawing(
      { C1: [0, 0], C2: [0.866, 0.5], C3: [1.732, 0], C4: [2.598, 0.5], C5: [3.464, 0] },
      [["C1", "C2"], ["C2", "C3"], ["C3", "C4"], ["C4", "C5"]],
    );
    const laid = linkShape(d.end("C2"), d.end("C4"), d.scene, one)!;
    const p = pts(laid.shape);
    expect(Math.hypot(laid.shape.start.x - 0.866, laid.shape.start.y - 0.5)).toBeCloseTo(TIP_BARE_CLEAR, 9);
    expect(Math.hypot(laid.shape.end.x - 2.598, laid.shape.end.y - 0.5)).toBeCloseTo(TIP_BARE_CLEAR, 9);
    // (above: the side both vertices face)
    expect(Math.min(...p.map((q) => q.y))).toBeGreaterThan(0.5);
    expect(crossingsOf(p, d.scene.segments)).toHaveLength(0);
    holdsR1R2(laid.shape, d.end("C2"), d.end("C4"), d.scene, one);
  });

  it("a methyl end at a chain's tip: reached from beyond the tip, round under the chain to a vertex facing down", () => {
    const d = drawing(
      { C1: [0, 0], C2: [0.866, 0.5], C3: [1.732, 0], C4: [2.598, 0.5], C5: [3.464, 0] },
      [["C1", "C2"], ["C2", "C3"], ["C3", "C4"], ["C4", "C5"]],
    );
    const laid = linkShape(d.end("C1"), d.end("C3"), d.scene, one)!;
    const p = pts(laid.shape);
    expect(Math.hypot(laid.shape.start.x, laid.shape.start.y)).toBeCloseTo(TIP_BARE_CLEAR, 9);
    expect(crossingsOf(p, d.scene.segments)).toHaveLength(0);
    // (below the chain: C3 faces down, C1 away from C2)
    expect(Math.max(...p.map((q) => q.y))).toBeLessThan(0.05);
    expect(enclosedBy(p, d.at("C1"), d.at("C3"), d.scene.atoms)).toBe(0);
    holdsR1R2(laid.shape, d.end("C1"), d.end("C3"), d.scene, one);
  });

  it("R6: an H inside a macrocycle to one outside crosses exactly one bond, near its middle and steeply", () => {
    const n = 14;
    const R = 1 / (2 * Math.sin(Math.PI / n));
    const ring: Record<string, [number, number]> = {};
    for (let i = 0; i < n; i++) ring[`C${i}`] = [R * Math.cos((2 * Math.PI * i) / n), R * Math.sin((2 * Math.PI * i) / n)];
    const bonds: [string, string][] = Array.from({ length: n }, (_, i) => [`C${i}`, `C${(i + 1) % n}`]);
    // (an H in from C0, an H out from C2)
    const c0 = ring.C0;
    const c2 = ring.C2;
    const k2 = Math.hypot(c2[0], c2[1]);
    const d = drawing(
      { ...ring, Hi: [c0[0] - 1, c0[1]], Ho: [c2[0] + c2[0] / k2, c2[1] + c2[1] / k2] },
      [...bonds, ["C0", "Hi"], ["C2", "Ho"]],
      ["Hi", "Ho"],
    );
    const laid = linkShape(d.end("Hi"), d.end("Ho"), d.scene, both)!;
    const p = pts(laid.shape);
    const crossed = crossingsOf(p, d.scene.segments);
    expect(crossed).toHaveLength(1);
    expect(crossed[0].along).toBeGreaterThanOrEqual(0.3);
    expect(crossed[0].along).toBeLessThanOrEqual(0.7);
    expect(crossed[0].angle).toBeGreaterThanOrEqual(60 * DEG);
    expect(labelsEntered(p, d.scene.boxes)).toHaveLength(0);
  });

  it("R3: a bond is crossed where a point of the arc lies exactly on it, once; through its very end too; not where the arc only touches it, starts on it or passes beyond its end", () => {
    const bond: [P, P][] = [[{ x: 0, y: 0 }, { x: 0, y: 1 }]];
    const over = (...p: [number, number][]) => crossingsOf(p.map(([x, y]) => ({ x, y })), bond);
    expect(over([-1, 0.5], [0, 0.5], [1, 0.5])).toEqual([{ bond: 0, along: 0.5, angle: Math.PI / 2 }]);
    // (the same arc, its points a little to one side)
    expect(over([-1.1, 0.5], [-0.1, 0.5], [0.9, 0.5])).toEqual([{ bond: 0, along: 0.5, angle: Math.PI / 2 }]);
    expect(over([-1, 0.25], [0, 0.25], [1, 0.25], [0, 0.75], [-1, 0.75]).map((c) => c.along)).toEqual([0.25, 0.75]);
    expect(over([-1, 0], [0, 0.5], [-1, 1])).toEqual([]);
    expect(over([0, 0.5], [1, 0.5])).toEqual([]);
    expect(over([-1, 1], [0, 1], [1, 1]).map((c) => c.along)).toEqual([1]);
    expect(over([-1, 1.5], [0, 1.5], [1, 1.5])).toEqual([]);
  });

  it("R3: an arrow between two atoms of a ring that one lies between goes round it: not through its own two atoms, nor across the bond of what stands on the one between", () => {
    const h = Math.sqrt(3) / 2;
    const ring: Record<string, [number, number]> = { C1: [0, 1], C2: [h, 0.5], C3: [h, -0.5], C4: [0, -1], C5: [-h, -0.5], C6: [-h, 0.5] };
    const bonds: [string, string][] = [["C1", "C2"], ["C2", "C3"], ["C3", "C4"], ["C4", "C5"], ["C5", "C6"], ["C6", "C1"]];
    for (const [d, a, b] of [
      [drawing(ring, bonds), "C2", "C4"],
      // (1,2-dimethyl: C-2's methyl stands between C-1 and C-3, and the middle of an even arc over it is on its bond)
      [drawing({ ...ring, M1: [0, 2], M2: [2 * h, 1] }, [...bonds, ["C1", "M1"], ["C2", "M2"]]), "C1", "C3"],
    ] as const) {
      const { shape } = linkShape(d.end(a), d.end(b), d.scene, both)!;
      const p = pts(shape);
      expect(crossingsOf(p, d.scene.segments)).toHaveLength(0);
      for (const k of [a, b]) expect(Math.min(...p.map((q) => Math.hypot(q.x - d.at(k).x, q.y - d.at(k).y)))).toBeGreaterThan(TIP_BARE_CLEAR * L - 1e-6);
    }
  });

  it("R7: H-a to H-b and H-a to H-c on one side are nested, the second crossing nothing of the first", () => {
    const d = drawing(
      { C1: [0, 0], C2: [0.866, -0.5], C3: [1.732, 0], C4: [2.598, -0.5], C5: [3.464, 0], Ha: [0, 1], Hb: [1.732, 1], Hc: [3.464, 1] },
      [["C1", "C2"], ["C2", "C3"], ["C3", "C4"], ["C4", "C5"], ["C1", "Ha"], ["C3", "Hb"], ["C5", "Hc"]],
      ["Ha", "Hb", "Hc"],
    );
    const first = linkShape(d.end("Ha"), d.end("Hb"), d.scene, both)!;
    const laid = laidOf(first.shape, [d.at("Ha"), d.at("Hb")]);
    const second = linkShape(d.end("Ha"), d.end("Hc"), { ...d.scene, links: [laid] }, both)!;
    const p = pts(second.shape);
    expect(arcsCross(p, pts(first.shape))).toBe(false);
    expect(arcsApart(p, pts(first.shape), [d.at("Ha")], 0.6)).toBeGreaterThanOrEqual(0.3);
    // (the two tips at H-a meet it 25 degrees apart or more)
    const a1 = tipWay(first.shape, 0);
    const a2 = tipWay(second.shape, 0);
    expect(Math.acos(a1.x * a2.x + a1.y * a2.y)).toBeGreaterThanOrEqual(25 * DEG);
    // (and the first is the inner: the second stands higher)
    expect(Math.max(...p.map((q) => q.y))).toBeGreaterThan(Math.max(...pts(first.shape).map((q) => q.y)));
  });

  it("R1: an H on a wedge with a methyl beside it - the heads' outlines keep clear of both labels' boxes", () => {
    const methyl = { left: 0.36 * em, right: 1.3 * em, top: 0.36 * em, bottom: 0.5 * em };
    const at = (x: number, y: number): P => ({ x, y });
    const C = at(0, 0);
    const H = at(-0.5, 0.866);
    const Me = at(0.5, 0.866);
    const H2 = at(-2, 0.5);
    const scene: LinkScene = {
      segments: [
        [C, H],
        [C, Me],
        [C, at(0, -1)],
        [at(-2, -0.5), H2],
      ],
      boxes: [
        { min: { x: H.x - H_BOX.left, y: H.y - H_BOX.bottom }, max: { x: H.x + H_BOX.right, y: H.y + H_BOX.top }, at: H },
        { min: { x: Me.x - methyl.left, y: Me.y - methyl.bottom }, max: { x: Me.x + methyl.right, y: Me.y + methyl.top }, at: Me },
        { min: { x: H2.x - H_BOX.left, y: H2.y - H_BOX.bottom }, max: { x: H2.x + H_BOX.right, y: H2.y + H_BOX.top }, at: H2 },
      ],
      atoms: [C, H, Me, at(0, -1), H2, at(-2, -0.5)],
    };
    const end = (id: number, p: P, other: P): LinkEndAt => ({ id, at: p, atom: p, clear: boxClear(H_BOX, TIP_LABEL_CLEAR * em), away: [{ x: other.x - p.x, y: other.y - p.y }] });
    const a = end(1, H, C);
    const b = end(2, H2, at(-2, -0.5));
    const laid = linkShape(a, b, scene, both)!;
    holdsR1R2(laid.shape, a, b, scene, both);
    expect(labelsEntered(pts(laid.shape), scene.boxes)).toHaveLength(0);
  });

  it("R8: the H written in a label - to its left end on HO, its right on OH", () => {
    const fontSize = em;
    const oh: TextItem = { x: 0, y: 0, text: "OH", fontPx: fontSize, runs: [{ text: "O" }, { text: "H" }], anchorRun: 0 };
    const ho: TextItem = { x: 0, y: 0, text: "HO", fontPx: fontSize, runs: [{ text: "H" }, { text: "O" }], anchorRun: 1 };
    const right = writtenH(oh, fontSize, ACS_LABEL_SET)!;
    const leftH = writtenH(ho, fontSize, ACS_LABEL_SET)!;
    expect(right.at.x).toBeGreaterThan(0.3 * fontSize);
    expect(leftH.at.x).toBeLessThan(-0.3 * fontSize);
    // (the rest of the label lies toward the O)
    expect(right.away[0].x).toBeLessThan(0);
    expect(leftH.away[0].x).toBeGreaterThan(0);
    // (an arc to it comes to its right end, from outside the O)
    const target: LinkEndAt = { id: 2, at: right.at, atom: { x: 0, y: 0 }, clear: boxClear(right.box, TIP_LABEL_CLEAR * em), away: right.away };
    const from: LinkEndAt = { id: 1, at: { x: 2.5, y: 0 }, atom: { x: 2.5, y: 0 }, clear: () => TIP_BARE_CLEAR, away: [] };
    const laid = linkShape(from, target, { segments: [], boxes: [], atoms: [] }, both)!;
    expect(laid.shape.end.x).toBeGreaterThan(right.at.x);
    expect(fromOutside(laid.shape, target, 1)).toBe(true);
    // (a label with no H written in it has none)
    expect(writtenH({ x: 0, y: 0, text: "O", fontPx: fontSize, runs: [{ text: "O" }], anchorRun: 0 }, fontSize, ACS_LABEL_SET)).toBeNull();
  });

  it("R8: the H of a bold label is the typeface's own bold's, where the label is drawn in it", () => {
    const fontSize = em;
    const oh: TextItem = { x: 0, y: 0, text: "OH", fontPx: fontSize, runs: [{ text: "O", bold: true }, { text: "H", bold: true }], anchorRun: 0 };
    const set = { ...ACS_LABEL_SET, fontFamily: "Wide H" };
    const box = (w: number) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: 0.7 }, { x: 0, y: 0.7 }];
    const letters = (w: number): GlyphSource => ({ capHeight: 0.7, has: () => true, advance: () => w, hull: () => box(w), kern: () => 0 });
    registerGlyphs("Wide H", letters(0.6));
    registerCut("Wide H", { bold: true }, letters(0.8));
    const wide = (as: LabelSet) => {
      const { box: b } = writtenH(oh, fontSize, as)!;
      return (b.left + b.right) / fontSize;
    };
    expect(wide(set)).toBeCloseTo(0.6, 9);
    expect(wide({ ...set, ownCuts: true })).toBeCloseTo(0.8, 9);
  });

  it("R10: the same drawing lays the same arc, and a drawing scaled lays the arc scaled", () => {
    const d = drawing(
      { C1: [0, 0], C2: [0.866, -0.5], C3: [1.732, 0], H1: [0, 1], H3: [1.732, 1] },
      [["C1", "C2"], ["C2", "C3"], ["C1", "H1"], ["C3", "H3"]],
      ["H1", "H3"],
    );
    const a = linkShape(d.end("H1"), d.end("H3"), d.scene, both)!;
    const again = linkShape(d.end("H1"), d.end("H3"), d.scene, both)!;
    expect(again).toEqual(a);
    const k = 3;
    const s = (p: P): P => ({ x: p.x * k, y: p.y * k });
    const scaledEnd = (e: LinkEndAt): LinkEndAt => ({ ...e, at: s(e.at), atom: s(e.atom), clear: (u) => k * e.clear(u), away: e.away });
    const scene: LinkScene = {
      segments: d.scene.segments.map(([u, v]) => [s(u), s(v)] as const),
      boxes: d.scene.boxes.map((b) => ({ min: s(b.min), max: s(b.max), at: s(b.at!) })),
      atoms: d.scene.atoms.map(s),
    };
    const look: LinkLook = { m: linkMeasures(ACS_1996, k), em: k * em, heads: [true, true] };
    const big = linkShape(scaledEnd(d.end("H1")), scaledEnd(d.end("H3")), scene, look)!;
    for (const key of ["start", "c1", "c2", "end"] as const) {
      expect(big.shape[key].x).toBeCloseTo(k * a.shape[key].x, 6);
      expect(big.shape[key].y).toBeCloseTo(k * a.shape[key].y, 6);
    }
  });
});

describe("an arrow between atoms, as it is drawn", () => {
  const shape: PushShape = { start: { x: 0, y: 0 }, c1: { x: 0.4, y: 0.6 }, c2: { x: 1.6, y: 0.6 }, end: { x: 2, y: 0 }, dots: [] };

  it("has a head at each end it is given one, open or filled, its line meeting each with no gap", () => {
    for (const heads of [[true, true], [true, false], [false, true], [false, false]] as const) {
      const { line, heads: drawn } = linkParts(shape, heads, "open", m);
      expect(drawn).toHaveLength(heads.filter(Boolean).length);
      // (an end with no head: the line's own end, where the curve's is)
      if (!heads[0]) expect(line.start).toEqual(shape.start);
      if (!heads[1]) expect(line.end).toEqual(shape.end);
    }
    // open: two strokes in a V, the line running into its point - its end inside the V, on its axis
    const { line, heads } = linkParts(shape, [false, true], "open", m);
    const v = heads[0];
    expect(v).toHaveLength(6);
    expect(v[0]).toEqual(shape.end);
    // (the line ends where the strokes' inner edges meet - the V's fourth point)
    expect(Math.hypot(line.end.x - v[3].x, line.end.y - v[3].y)).toBeLessThan(1e-12);
    // (and goes the way the head points there: no corner)
    const axis = { x: v[0].x - v[3].x, y: v[0].y - v[3].y };
    const way = { x: line.end.x - line.c2.x, y: line.end.y - line.c2.y };
    expect(Math.abs(axis.x * way.y - axis.y * way.x) / (Math.hypot(axis.x, axis.y) * Math.hypot(way.x, way.y))).toBeLessThan(1e-9);
    // filled: an electron-pushing arrow's head
    const filled = linkParts(shape, [false, true], "full", m);
    expect(filled.heads[0]).toHaveLength(4);
  });

  it("in dashes, a dash at each end - meeting the heads there", () => {
    const { curves } = linkStrokes(shape, [true, true], "open", true, m);
    expect(curves.length).toBeGreaterThan(3);
    const { line } = linkParts(shape, [true, true], "open", m);
    expect(curves[0][0].x).toBeCloseTo(line.start.x, 9);
    expect(curves[curves.length - 1][3].x).toBeCloseTo(line.end.x, 9);
    expect(linkOutlines(shape, [true, true], "open", true, m)).toHaveLength(curves.length + 2);
  });

  it("is a little thinner than an electron-pushing arrow, its head with it", () => {
    expect(m.thickness).toBeCloseTo((0.75 * 0.6) / 14.4, 9);
    expect(m.headLength).toBeCloseTo((0.75 * 3.2) / 14.4, 9);
  });
});
