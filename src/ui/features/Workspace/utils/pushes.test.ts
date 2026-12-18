import { describe, expect, it } from "vitest";
import { addPush, appendModel, deleteParts, emptyWorkspaceDocument, relayout, removePush, replaceModel, turnPushesOver, updatePush, type WorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { partToCopy, readRecord, recordText } from "./copyPaste";
import { carriedShapes, endPlaces, lonePairsOn, partAt, pushShapes, pushTargetAt, tailOf } from "./pushes";
import { layoutMolecule } from "../../../../lib/chem/layout2d";
import { pointAt, pushMeasures, pushStroke } from "../../../../lib/chem/pushArrow";
import { styleOf, DEFAULT_STYLE_CHOICE } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import type { Relation, RelationShape } from "../../../../lib/chem/relation";
import type { Ref } from "../../../../lib/chem/reference";

// hydroxide and bromomethane, for an SN2: O(1)  C(2)-Br(3), C-H(4)
const L = 1.5;
const model: Model = {
  atoms: [
    { id: 1, el: "O", x: -2 * L, y: 0, r: 0.9, charge: -1 },
    { id: 2, el: "C", x: 0, y: 0, r: 0.9 },
    { id: 3, el: "Br", x: L, y: 0, r: 0.9 },
    { id: 4, el: "H", x: -0.5 * L, y: 0.87 * L, r: 0.9 },
  ],
  bonds: [
    { id: 10, a: 2, b: 3, order: 1 },
    { id: 11, a: 2, b: 4, order: 1 },
  ],
};
const start = (): WorkspaceDocument => ({ ...emptyWorkspaceDocument(), model, nextId: 20 });
/** An electron-pushing arrow as the page holds it: a relation from one end to the other, and what the chemist chose of it. */
const arrow = (id: number, from: Ref, to: Ref, shape?: RelationShape): Relation => ({ id, kind: "electrons", ends: [from, to], ...(shape ? { shape } : {}) });

describe("electron-pushing arrows in the document", () => {
  it("are added between atoms, bonds and gaps that are there, and not from a place to itself", () => {
    const d = addPush(addPush(start(), { atom: 1 }, { atom: 2 }, false), { bond: 10 }, { atom: 3 }, true);
    expect(d.relations).toEqual([arrow(1, { atom: 1 }, { atom: 2 }), arrow(2, { bond: 10 }, { atom: 3 }, { half: true })]);
    expect(addPush(start(), { atom: 1 }, { atom: 99 }, false)).toEqual(start());
    expect(addPush(start(), { atom: 1 }, { atom: 1 }, false)).toEqual(start());
    expect(addPush(start(), { atom: 1 }, { gap: [1, 2] }, false).relations).toHaveLength(1);
  });

  it("change their head, their bend and their ends, and go", () => {
    let d = addPush(start(), { atom: 1 }, { atom: 2 }, false);
    d = updatePush(d, 1, { half: true, bend: { along: 0.5, out: 0.8 } });
    expect(d.relations![0]).toMatchObject({ shape: { half: true, bend: { along: 0.5, out: 0.8 } } });
    d = updatePush(d, 1, { bend: null, to: { bond: 11 }, noPair: true });
    expect(d.relations![0]).toEqual(arrow(1, { atom: 1 }, { bond: 11 }, { half: true, noPair: true }));
    // (a change that changes nothing is no step)
    expect(updatePush(d, 1, { half: true, to: { bond: 11 } })).toBe(d);
    expect(removePush(d, 1).relations).toEqual([]);
  });

  it("go with the atom or the bond they stand on", () => {
    const d = addPush(addPush(start(), { atom: 1 }, { atom: 2 }, false), { bond: 10 }, { atom: 3 }, false);
    expect(deleteParts(d, [3], []).relations).toEqual([arrow(1, { atom: 1 }, { atom: 2 })]);
    expect(deleteParts(d, [], [10]).relations).toEqual([arrow(1, { atom: 1 }, { atom: 2 })]);
  });

  it("are bent as Meno bends them again by a Clean-up of what they stand on, and to their other side by a turn over", () => {
    const d = updatePush(addPush(start(), { atom: 1 }, { atom: 2 }, false), 1, { bend: { along: 0.4, out: 0.6 } });
    expect(turnPushesOver(d, new Set([1, 2])).relations![0].shape?.bend).toEqual({ along: 0.4, out: -0.6 });
    expect(turnPushesOver(d, new Set([2])).relations![0].shape?.bend).toEqual({ along: 0.4, out: 0.6 });
    const cleaned = relayout(d, { atoms: [{ id: 1, x: -3, y: 0 }, { id: 2, x: 0, y: 0.1 }], bonds: [] });
    expect(cleaned.relations![0].shape?.bend).toBeUndefined();
  });

  it("are pasted with their atoms and bonds, on their new ids", () => {
    const withArrows = { ...model, relations: [arrow(7, { atom: 1 }, { gap: [1, 2] }), arrow(8, { bond: 10 }, { atom: 3 }, { half: true })] };
    const d = appendModel({ ...start(), nextId: 100, nextRelationId: 5 }, withArrows);
    const ids = d.model.atoms.slice(4).map((a) => a.id);
    const bondId = d.model.bonds[2].id;
    expect(d.relations).toEqual([arrow(5, { atom: ids[0] }, { gap: [ids[0], ids[1]] }), arrow(6, { bond: bondId }, { atom: ids[2] }, { half: true })]);
    // (and opened as they were, numbered from one)
    expect(replaceModel(emptyWorkspaceDocument(), withArrows).relations!.map((p) => p.id)).toEqual([1, 2]);
  });
});

describe("electron-pushing arrows on the clipboard", () => {
  const drawn = { ...model, relations: [arrow(1, { atom: 1 }, { atom: 2 }), arrow(2, { bond: 10 }, { atom: 3 })] };

  it("go with a copy when it holds both their ends", () => {
    const part = partToCopy(drawn, { atoms: new Set([2, 3, 4]), bonds: new Set([10, 11]) }, null)!;
    expect(part.relations).toEqual([arrow(2, { bond: 10 }, { atom: 3 })]);
    expect(readRecord(recordText(part))!.relations).toEqual(part.relations);
  });

  it("are read only where their ends are in the record, and as they should be", () => {
    const text = recordText({ ...model, relations: [arrow(1, { atom: 1 }, { atom: 99 }), arrow(2, { atom: 1 }, { atom: 2 }, { bend: { along: 0.5, out: Infinity } })] });
    expect(readRecord(text)!.relations).toEqual([arrow(2, { atom: 1 }, { atom: 2 })]);
  });
});

describe("where an arrow being drawn goes", () => {
  const atoms = model.atoms;

  it("is the atom or bond lit, else the one at the pointer, else a gap between atoms not bonded", () => {
    expect(pushTargetAt({ x: 0, y: 0 }, { atomId: 3, bondId: null }, atoms, model.bonds, L)).toEqual({ atom: 3 });
    expect(pushTargetAt({ x: 0.05, y: 0 }, { atomId: null, bondId: null }, atoms, model.bonds, L)).toEqual({ atom: 2 });
    expect(pushTargetAt({ x: 0.5 * L, y: 0.1 }, { atomId: null, bondId: null }, atoms, model.bonds, L)).toEqual({ bond: 10 });
    expect(partAt({ x: 9, y: 9 }, atoms, model.bonds, L)).toBeNull();
    expect(pushTargetAt({ x: -L, y: 0 }, { atomId: null, bondId: null }, atoms, model.bonds, L)).toEqual({ gap: [1, 2] });
  });

  // (one drawing of many structures, each its atom of interest first: NH4+ 1, BH4- 2, H3O+ 3, AsPh3 4, TeMe2 25, chloride 28,
  //  water 29, an ethyl anion's CH2- 31, PdCl2's Pd 32, an amide's N 37 - acetamide - and Me3N->O's N 39 and O 43, its bond an arrow)
  const at = (id: number, el: string, charge?: number) => ({ id, el, x: id, y: id % 3, ...(charge ? { charge } : {}) });
  const bond = (id: number, a: number, b: number, order: 1 | 2 | 3 = 1, dative?: true) => ({ id, a, b, order, ...(dative ? { dative } : {}) });
  /** A phenyl from atom `from`, by its first carbon, its six carbons and bonds numbered from `id`, as Kekulé draws it. */
  const phenyl = (id: number, from: number) => ({
    atoms: [0, 1, 2, 3, 4, 5].map((k) => at(id + k, "C")),
    bonds: [bond(id, from, id), ...[0, 1, 2, 3, 4, 5].map((k) => bond(id + 1 + k, id + k, id + ((k + 1) % 6), k % 2 ? 1 : 2))],
  });
  const ph = [phenyl(5, 4), phenyl(12, 4), phenyl(19, 4)];
  const many = {
    atoms: [
      ...[at(1, "N", 1), at(2, "B", -1), at(3, "O", 1), at(4, "As")],
      ...ph.flatMap((p) => p.atoms),
      ...[at(25, "Te"), at(26, "C"), at(27, "C"), at(28, "Cl", -1), at(29, "O"), at(30, "C"), at(31, "C", -1), at(32, "Pd"), at(33, "Cl"), at(34, "Cl")],
      ...[at(35, "C"), at(36, "C"), at(37, "N"), at(38, "O"), at(39, "N"), at(40, "C"), at(41, "C"), at(42, "C"), at(43, "O")],
    ],
    bonds: [
      ...ph.flatMap((p) => p.bonds),
      ...[bond(50, 25, 26), bond(51, 25, 27), bond(52, 30, 31), bond(53, 32, 33), bond(54, 32, 34)],
      ...[bond(55, 35, 36), bond(56, 36, 37), bond(57, 36, 38, 2), bond(58, 39, 40), bond(59, 39, 41), bond(60, 39, 42), bond(61, 39, 43, 1, true)],
    ],
  };

  it("starts at a lone pair only where the atom has one: none at NH4+, BH4- or a metal, one at AsPh3, two at TeMe2", () => {
    const pairs = (atoms: typeof many.atoms, id: number) => lonePairsOn(atoms.find((a) => a.id === id)!, atoms, many.bonds);
    expect([1, 2, 3, 4, 25, 28, 29, 31, 32, 37, 39, 43].map((id) => pairs(many.atoms, id))).toEqual([0, 0, 1, 1, 2, 4, 2, 1, 0, 1, 0, 3]);
    // (counted once for the drawing's bonds, and kept while its atoms only move; an atom's charge changed, counted again: NH3 one)
    expect(pairs(many.atoms.map((a) => ({ ...a, x: a.x + 1 })), 1)).toBe(0);
    expect(pairs([at(1, "N"), ...many.atoms.slice(1)], 1)).toBe(1);
    expect(pairs(many.atoms, 1)).toBe(0);
  });

  it("draws a lone pair's dots where the atom has one, and none where it has none", () => {
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    const B = NOMINAL_BOND_LENGTH;
    const atoms = many.atoms.map((a) => ({ ...a, x: a.x * B, y: a.y * B }));
    const index = new Map(atoms.map((a, i) => [a.id, i]));
    const opts = editorLayoutOptions(style, { minLinePx: 0, paddingPx: 4 });
    const layout = layoutMolecule(atoms, layoutBonds(many.bonds, index), opts, (style.bondLengthPt * 96) / 72 / B);
    const m = pushMeasures(style, B);
    const dots = (from: number, to: number) => pushShapes([arrow(1, { atom: from }, { atom: to })], atoms, many.bonds, layout, opts, opts.fontPx, m)[0].shape.dots.length;
    // (NH4+'s N and PdCl2's Pd: none; TeMe2's Te and water's O: a pair's two)
    expect([dots(1, 2), dots(32, 33), dots(25, 26), dots(29, 30)]).toEqual([0, 0, 2, 2]);
  });

  it("leaves an anion from its charge, unless set to leave from a lone pair; a fishhook leaves a radical from its dot", () => {
    expect(tailOf({ el: "O", charge: -1 }, {})).toBe("charge");
    expect(tailOf({ el: "O", charge: -1 }, { shape: { fromPair: true } })).toBe("pair");
    expect(tailOf({ el: "N" }, {})).toBe("pair");
    expect(tailOf({ el: "C", charge: -1, radical: "doublet" }, { shape: { half: true } })).toBe("radical");
    expect(tailOf({ el: "C", charge: -1, radical: "doublet" }, {})).toBe("charge");
  });

  it("carries arrows with their atoms while a gesture turns them, and lays them out again where only one end moved", () => {
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    const B = NOMINAL_BOND_LENGTH;
    const atoms = model.atoms.map((a) => ({ id: a.id, el: a.el, x: (a.x / L) * B, y: (a.y / L) * B, ...(a.charge ? { charge: a.charge } : {}) }));
    const index = new Map(model.atoms.map((a, i) => [a.id, i]));
    const opts = editorLayoutOptions(style, { minLinePx: 0, paddingPx: 4 });
    const layout = layoutMolecule(atoms, layoutBonds(model.bonds, index), opts, (style.bondLengthPt * 96) / 72 / B);
    const m = pushMeasures(style, B);
    const pushes = [arrow(1, { atom: 1 }, { atom: 2 })];
    const laid = pushShapes(pushes, atoms, model.bonds, layout, opts, opts.fontPx, m);
    const was = endPlaces(pushes, atoms, model.bonds);
    // (all of it turned a quarter round and moved)
    const turned = atoms.map((a) => ({ ...a, x: -a.y + 5, y: a.x + 1 }));
    const carried = carriedShapes(laid, was, turned, model.bonds)!;
    const q = (p: { x: number; y: number }) => ({ x: -p.y + 5, y: p.x + 1 });
    for (const k of ["start", "c1", "c2", "end"] as const) {
      expect(carried[0].shape[k].x).toBeCloseTo(q(laid[0].shape[k]).x, 9);
      expect(carried[0].shape[k].y).toBeCloseTo(q(laid[0].shape[k]).y, 9);
    }
    // (one end's atom moved, the other not: not carried)
    expect(carriedShapes(laid, was, atoms.map((a) => (a.id === 2 ? { ...a, x: a.x + 1 } : a)), model.bonds)).toBeNull();
  });

  it("draws an anion's arrow from beside its charge's mark, with no lone pair's dots", () => {
    // HO- to the carbon: drawn as a picture lays it out
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    const B = NOMINAL_BOND_LENGTH;
    const atoms = model.atoms.map((a) => ({ id: a.id, el: a.el, x: (a.x / L) * B, y: (a.y / L) * B, ...(a.charge ? { charge: a.charge } : {}) }));
    const index = new Map(model.atoms.map((a, i) => [a.id, i]));
    const opts = editorLayoutOptions(style, { minLinePx: 0, paddingPx: 4 });
    const layout = layoutMolecule(atoms, layoutBonds(model.bonds, index), opts, (style.bondLengthPt * 96) / 72 / B);
    const m = pushMeasures(style, B);
    const shape = (fromPair: boolean) =>
      pushShapes([arrow(1, { atom: 1 }, { atom: 2 }, fromPair ? { fromPair: true } : undefined)], atoms, model.bonds, layout, opts, opts.fontPx, m)[0].shape;
    const fromCharge = shape(false);
    expect(fromCharge.dots).toHaveLength(0);
    // (its start near the mark: up and to the right of the O, where the charge is written)
    expect(fromCharge.start.x).toBeGreaterThan(atoms[0].x);
    expect(fromCharge.start.y).toBeGreaterThan(atoms[0].y);
    expect(shape(true).dots).toHaveLength(2);
  });

  it("brings a nucleophile onto a carbonyl's carbon from its own side, crossing no bond: the C=O gives up a pair and stays, no bond lost", () => {
    // acetone, its O up, and a cyanide up and to the left: the cyanide's C onto the carbonyl C, the C=O's pair onto the O
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    const B = NOMINAL_BOND_LENGTH;
    const atoms = [
      { id: 1, el: "C", x: 0, y: 0 },
      { id: 2, el: "O", x: 0, y: B },
      { id: 3, el: "C", x: -0.866 * B, y: -0.5 * B },
      { id: 4, el: "C", x: 0.866 * B, y: -0.5 * B },
      { id: 5, el: "C", x: -1.8 * B, y: 1.1 * B, charge: -1 },
      { id: 6, el: "N", x: -2.8 * B, y: 1.1 * B },
    ];
    const bonds: Model["bonds"] = [
      { id: 10, a: 1, b: 2, order: 2 },
      { id: 11, a: 1, b: 3, order: 1 },
      { id: 12, a: 1, b: 4, order: 1 },
      { id: 13, a: 5, b: 6, order: 3 },
    ];
    const index = new Map(atoms.map((a, i) => [a.id, i]));
    const opts = editorLayoutOptions(style, { minLinePx: 0, paddingPx: 4 });
    const layout = layoutMolecule(atoms, layoutBonds(bonds, index), opts, (style.bondLengthPt * 96) / 72 / B);
    const m = pushMeasures(style, B);
    const [attack] = pushShapes([arrow(1, { atom: 5 }, { atom: 1 }), arrow(2, { bond: 10 }, { atom: 2 })], atoms, bonds, layout, opts, opts.fontPx, m);
    type P = { x: number; y: number };
    const crosses = (a: P, b: P, c: P, d: P) => {
      const o = (p: P, q: P, r: P) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
      return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
    };
    const at = (id: number) => atoms.find((a) => a.id === id)!;
    const q = Array.from({ length: 201 }, (_, i) => pointAt(attack.shape, i / 200));
    expect(bonds.filter((b) => q.slice(1).some((p, i) => crosses(q[i], p, at(b.a), at(b.b)))).map((b) => b.id)).toEqual([]);
    // (onto the carbon from above it, the side the cyanide stands - not round under it between its methyls, from behind the C=O)
    expect(attack.shape.end.y).toBeGreaterThan(0);
  });

  it("draws a C=O's arrow onto its O running into its head: no gap, no corner, bent the one way the curve is, where it was laid", () => {
    // acetone: the C=O's two electrons onto the O, as the canvas lays them
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    const B = NOMINAL_BOND_LENGTH;
    const atoms = [
      { id: 1, el: "C", x: 0, y: 0 },
      { id: 2, el: "O", x: 0, y: B },
      { id: 3, el: "C", x: -0.866 * B, y: -0.5 * B },
      { id: 4, el: "C", x: 0.866 * B, y: -0.5 * B },
    ];
    const bonds: Model["bonds"] = [
      { id: 10, a: 1, b: 2, order: 2 },
      { id: 11, a: 1, b: 3, order: 1 },
      { id: 12, a: 1, b: 4, order: 1 },
    ];
    const index = new Map(atoms.map((a, i) => [a.id, i]));
    const opts = editorLayoutOptions(style, { minLinePx: 0, paddingPx: 4 });
    const layout = layoutMolecule(atoms, layoutBonds(bonds, index), opts, (style.bondLengthPt * 96) / 72 / B);
    const m = pushMeasures(style, B);
    const [{ shape }] = pushShapes([arrow(1, { bond: 10 }, { atom: 2 })], atoms, bonds, layout, opts, opts.fontPx, m);
    const { curve, head } = pushStroke(shape, false, m);
    type P = { x: number; y: number };
    const sub = (a: P, b: P) => ({ x: a.x - b.x, y: a.y - b.y });
    const cross = (a: P, b: P) => a.x * b.y - a.y * b.x;
    const bend = (c: readonly P[], t: number) => {
      const u = 1 - t;
      const d1 = { x: 3 * u * u * (c[1].x - c[0].x) + 6 * u * t * (c[2].x - c[1].x) + 3 * t * t * (c[3].x - c[2].x), y: 3 * u * u * (c[1].y - c[0].y) + 6 * u * t * (c[2].y - c[1].y) + 3 * t * t * (c[3].y - c[2].y) };
      const d2 = { x: 6 * u * (c[2].x - 2 * c[1].x + c[0].x) + 6 * t * (c[3].x - 2 * c[2].x + c[1].x), y: 6 * u * (c[2].y - 2 * c[1].y + c[0].y) + 6 * t * (c[3].y - 2 * c[2].y + c[1].y) };
      return cross(d1, d2) / Math.hypot(d1.x, d1.y) ** 3;
    };
    // (its ends where they were laid: the head's point on the arrow's end, the line from its start)
    expect(head[0]).toEqual(shape.end);
    expect(curve[0]).toEqual(shape.start);
    // (the line ends on the middle of the head's back - 0.01 px at 400%, a bond 19.2 px at 100% - going the way the head points, within half a degree)
    expect(Math.hypot(curve[3].x - head[2].x, curve[3].y - head[2].y)).toBeLessThan(0.01 / ((19.2 / B) * 4));
    const way = sub(curve[3], curve[2]);
    const axis = sub(head[0], { x: (head[1].x + head[3].x) / 2, y: (head[1].y + head[3].y) / 2 });
    expect((Math.abs(Math.atan2(cross(way, axis), way.x * axis.x + way.y * axis.y)) * 180) / Math.PI).toBeLessThan(0.5);
    // (bent the one way the laid curve is, right up to the head, and not much more sharply: no corner in its last stretch)
    const own = [shape.start, shape.c1, shape.c2, shape.end];
    const bends = Array.from({ length: 201 }, (_, i) => bend(curve, i / 200));
    const ownBends = Array.from({ length: 201 }, (_, i) => bend(own, i / 200));
    expect(new Set(bends.map(Math.sign)).size).toBe(1);
    expect(Math.sign(bends[0])).toBe(Math.sign(ownBends[0]));
    expect(Math.max(...bends.map(Math.abs))).toBeLessThan(1.5 * Math.max(...ownBends.map(Math.abs)));
    // (and where it was laid: within a twentieth of a bond of the laid curve all along)
    const laid = Array.from({ length: 801 }, (_, i) => pointAt(shape, i / 800));
    for (let i = 0; i <= 100; i++) {
      const p = pointAt({ start: curve[0], c1: curve[1], c2: curve[2], end: curve[3] }, i / 100);
      expect(Math.min(...laid.map((q) => Math.hypot(q.x - p.x, q.y - p.y)))).toBeLessThan(0.05 * B);
    }
  });
});
