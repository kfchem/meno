import { describe, expect, it } from "vitest";
import { addPush, appendModel, deleteParts, emptyWorkspaceDocument, relayout, removePush, replaceModel, turnPushesOver, updatePush, type WorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { partToCopy, readRecord, recordText } from "./copyPaste";
import { partAt, pushTargetAt } from "../../../../lib/chem/relationEnds";
import { carriedShapes, endPlaces, givesFrom, lonePairsOn, pushShapes, tailOf } from "./pushes";
import { abbreviationStructure, customAbbreviations, setCustomAbbreviations } from "../../../../lib/chem/abbreviations";
import { labelBox, labelHulls, labelSetOf, layoutMolecule } from "../../../../lib/chem/layout2d";
import { pointAt, pushMeasures, pushStroke } from "../../../../lib/chem/pushArrow";
import { styleOf, DEFAULT_STYLE_CHOICE, STYLE_PRESETS } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import type { Relation, RelationShape } from "../../../../lib/chem/relation";
import type { Ref } from "../../../../lib/chem/reference";
import { measured } from "../../../../testing/timeouts";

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

describe("an anion's arrow to an atom near it", () => {
  const B = NOMINAL_BOND_LENGTH;
  // (an F- on its way onto a silyl ether's silicon, from every side: from its charge the short way there, never a loop round the F)
  it("goes the short way, on whichever side the atom is: an F- to a silicon", () => {
    const around: string[] = [];
    for (const { id, style } of STYLE_PRESETS) {
      const opts = editorLayoutOptions(style, { minLinePx: 0, paddingPx: 4 });
      const m = pushMeasures(style, B);
      for (const far of [1.6, 2, 2.6]) {
        for (let deg = 0; deg < 360; deg += 15) {
          const si = { x: far * B * Math.cos((deg * Math.PI) / 180), y: far * B * Math.sin((deg * Math.PI) / 180) };
          const atoms = [
            { id: 1, el: "F", x: 0, y: 0, charge: -1 },
            { id: 2, el: "Si", ...si },
            ...["O", "C", "C", "C"].map((el, i) => ({ id: 3 + i, el, x: si.x + B * Math.cos(((45 + 90 * i) * Math.PI) / 180), y: si.y + B * Math.sin(((45 + 90 * i) * Math.PI) / 180) })),
          ];
          const bonds: Model["bonds"] = [3, 4, 5, 6].map((b) => ({ id: 10 + b, a: 2, b, order: 1 }));
          const layout = layoutMolecule(atoms, layoutBonds(bonds, new Map(atoms.map((a, i) => [a.id, i]))), opts, (style.bondLengthPt * 96) / 72 / B);
          const { shape } = pushShapes([arrow(1, { atom: 1 }, { atom: 2 })], atoms, bonds, layout, opts, opts.fontPx, m)[0];
          const pts = Array.from({ length: 41 }, (_, i) => pointAt(shape, i / 40));
          const ways = pts.slice(1).map((p, i) => Math.atan2(p.y - pts[i].y, p.x - pts[i].x));
          const turned = ways.slice(1).reduce((sum, w, i) => sum + Math.abs(Math.atan2(Math.sin(w - ways[i]), Math.cos(w - ways[i]))), 0);
          if (turned > Math.PI) around.push(`${id} ${far} ${deg}`);
        }
      }
    }
    expect(around).toEqual([]);
  }, measured(4_000));
});

describe("a lone pair of a label's atom", () => {
  const B = NOMINAL_BOND_LENGTH;
  const style = styleOf(DEFAULT_STYLE_CHOICE);
  const opts = editorLayoutOptions(style, { minLinePx: 0, paddingPx: 4 });
  const m = pushMeasures(style, B);
  type Labelled = { id: number; el: string; x: number; y: number; charge?: number; abbrev?: Model["atoms"][number]["abbrev"] };
  /** Label `el` on the carbon of an ethyl, its bond leaving it at `deg`: 180 a label at its bond's right end, 0 at its left. */
  const on = (el: string, deg = 180, more: Partial<Labelled> = {}) => {
    const u = { x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) };
    const atoms: Labelled[] = [
      { id: 1, el, x: 0, y: 0, ...more },
      { id: 2, el: "C", x: u.x * B, y: u.y * B },
      { id: 3, el: "C", x: u.x * 2 * B, y: u.y * 2 * B + 0.5 * B },
    ];
    const bonds: Model["bonds"] = [
      { id: 10, a: 2, b: 1, order: 1 },
      { id: 11, a: 2, b: 3, order: 1 },
    ];
    return { atoms, bonds };
  };
  const pairs = (d: ReturnType<typeof on>) => lonePairsOn(d.atoms[0], d.atoms, d.bonds);
  /** The arrow from the label to its bond as it is laid, and the drawing it is laid on. */
  const laid = (d: ReturnType<typeof on>, relations = [arrow(1, { atom: 1 }, { bond: 10 })]) => {
    const layout = layoutMolecule(d.atoms, layoutBonds(d.bonds, new Map(d.atoms.map((a, i) => [a.id, i]))), opts, (style.bondLengthPt * 96) / 72 / B);
    return { shapes: pushShapes(relations, d.atoms, d.bonds, layout, opts, opts.fontPx, m), layout };
  };

  it("is counted of the atom at the bond, the group drawn out: OEt two, NMe2 one, a nitro group's N none", () => {
    const known: Record<string, number> = {
      ...{ OEt: 2, OMe: 2, OTs: 2, OAc: 2, OTBS: 2, SPh: 2, SMe: 2 },
      ...{ NMe2: 1, NHBoc: 1, NPhth: 1, PPh2: 1, N3: 1, NCS: 1, SCN: 2, SOMe: 1 },
      ...{ NO2: 0, SO2Ph: 0, CN: 0, Ph: 0, Et: 0, Bn: 0, CO2Me: 0, CF3: 0, Bpin: 0 },
    };
    expect(Object.fromEntries(Object.keys(known).map((el) => [el, pairs(on(el))]))).toEqual(known);
    // (the same label at its bond's left end, drawn turned round: EtO, Me2N)
    expect(Object.fromEntries(Object.keys(known).map((el) => [el, pairs(on(el, 0))]))).toEqual(known);
  });

  it("is the same of a label written the other way round, where its bond comes in from its right - and only there", () => {
    const written: Record<string, number> = { EtO: 2, MeO: 2, TsO: 2, AcO: 2, PhS: 2, Me2N: 1, BocHN: 1, Ph2P: 1, O2N: 0, PhO2S: 0 };
    expect(Object.fromEntries(Object.keys(written).map((el) => [el, pairs(on(el, 0))]))).toEqual(written);
    // (at its bond's right end, EtO has its Et at the bond)
    expect(pairs(on("EtO", 180))).toBe(0);
    // (one drawing, its atoms moved and its bonds the same: counted again as the label comes to the bond's other side)
    const d = on("EtO", 180);
    expect(lonePairsOn(d.atoms[0], d.atoms, d.bonds)).toBe(0);
    const over = d.atoms.map((a) => ({ ...a, x: -a.x }));
    expect(lonePairsOn(over[0], over, d.bonds)).toBe(2);
  });

  it("is none for a label of no known group, a reagent bonded by no atom of its own, and a name that writes no such atom", () => {
    expect(["xyz", "R", "X", "OR", "THF", "DMSO", "DMAP", "NEt3"].map((el) => pairs(on(el)))).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    // (alone: NCS is N-chlorosuccinimide there, whose two C=O are alike)
    expect(lonePairsOn({ id: 1 }, [{ id: 1, el: "NCS", x: 0, y: 0 }], [])).toBe(0);
  });

  describe("of a reagent standing alone", () => {
    /** A label with no bonds, by a methyl iodide drawn out: its carbon is atom 2. */
    const alone = (el: string, more: Partial<Labelled> = {}): ReturnType<typeof on> => ({
      atoms: [{ id: 1, el, x: 0, y: 0, ...more }, { id: 2, el: "C", x: 3 * B, y: 0.4 * B }, { id: 3, el: "I", x: 4 * B, y: 0.4 * B }],
      bonds: [{ id: 11, a: 2, b: 3, order: 1 }],
    });
    /** Where the pair of `el`'s arrow to the methyl's carbon is, its two dots' middle, with the label's box and the arrow. */
    const pairAt = (el: string) => {
      const d = alone(el);
      const { shapes, layout } = laid(d, [arrow(1, { atom: 1 }, { atom: 2 })]);
      const { dots } = shapes[0].shape;
      expect(dots, el).toHaveLength(2);
      return { x: (dots[0].c.x + dots[1].c.x) / 2, y: (dots[0].c.y + dots[1].c.y) / 2, dots, from: (shapes[0].from as { atom: { x: number } }).atom.x, box: labelBox(layout.texts.find((t) => t.atom === 0)!, opts.fontPx, labelSetOf(opts)) };
    };

    it("is that of the N, the P, the O or the S its name stands for: one at NEt3, DMAP and pyridine, two at THF and DMF", () => {
      const known: Record<string, number> = {
        ...{ NEt3: 1, Et3N: 1, DMAP: 1, pyridine: 1, py: 1, "2,6-lutidine": 1, DIPEA: 1, "i-Pr2NEt": 1, DBU: 1, DABCO: 1, imidazole: 1, PPh3: 1, PBu3: 1, BnNH2: 1, PhNH2: 1, MeCN: 1 },
        ...{ THF: 2, Et2O: 2, MeOH: 2, EtOH: 2, H2O: 2, Me2S: 2, PhSH: 2, PhOH: 2, DMF: 2, DMSO: 2, acetone: 2, AcOH: 2 },
        // (none: a salt, a group with a charge in it, one of several C=O alike, and no such atom)
        ...{ KOtBu: 0, LDA: 0, TBAF: 0, NMO: 0, NCS: 0, NBS: 0, Ac2O: 0, MeI: 0, xyz: 0 },
      };
      const counted = (el: string, more: Partial<Labelled> = {}) => pairs(alone(el, more));
      expect(Object.fromEntries(Object.keys(known).map((el) => [el, counted(el)]))).toEqual(known);
      // (one with a plus given to it has lent its pair)
      expect(counted("NEt3", { charge: 1 })).toBe(0);
    });

    it("is of the atom a chemist draws the arrow from where a group holds more than one", () => {
      const gives = (label: string) => givesFrom(abbreviationStructure(label)!);
      expect(["DMAP", "DBU", "NMM", "DMF", "DMSO", "AcOH", "EtOAc", "PhNH2", "NCS"].map(gives)).toEqual(["N", "N", "N", "O", "O", "O", "O", "N", undefined]);
    });

    it("stands by the letter the formula writes for it, at whichever end of the label, and by the middle of a name that writes none", () => {
      const [first, last] = [pairAt("NEt3"), pairAt("Et3N")];
      // (NEt3's N is at the left of its label, Et3N's at the right)
      expect(first.x).toBeLessThan((first.box.right - first.box.left) / 2 - 0.2 * B);
      expect(last.x).toBeGreaterThan((last.box.right - last.box.left) / 2 + 0.1 * B);
      for (const el of ["THF", "DMAP", "pyridine"]) {
        const { from, box } = pairAt(el);
        expect(from, el).toBeCloseTo((box.right - box.left) / 2, 9);
      }
      // (clear of the label's ink, and near it)
      for (const el of ["NEt3", "Et3N", "THF", "DMAP", "pyridine", "MeOH", "DMSO"]) {
        const { dots, box } = pairAt(el);
        for (const { c, r } of dots) {
          const off = Math.hypot(Math.max(-box.left - c.x, 0, c.x - box.right), Math.max(-box.bottom - c.y, 0, c.y - box.top));
          expect(off, el).toBeGreaterThan(r);
          expect(off, el).toBeLessThan(0.5 * B);
        }
      }
    });
  });

  it("follows the user's own abbreviations as they are given and taken away, the drawing the same", () => {
    const d = on("OQx");
    const own = customAbbreviations();
    try {
      expect(pairs(d)).toBe(0);
      setCustomAbbreviations([{ label: "OQx", smiles: "*OCC", name: "made up" }]);
      expect(pairs(d)).toBe(2);
    } finally {
      setCustomAbbreviations(own);
    }
    expect(pairs(d)).toBe(0);
  });

  it("counts all the label's bonds, a pair lent to a metal, a charge given to the label, and a group a file gave it", () => {
    // (an N-Boc in a chain: two bonds of the drawing's, one of its own)
    const chain = on("NBoc");
    chain.atoms.push({ id: 4, el: "C", x: B, y: B });
    expect(lonePairsOn(chain.atoms[0], chain.atoms, [...chain.bonds, { id: 12, a: 1, b: 4, order: 1 }])).toBe(1);
    // (a phosphine on a palladium lends its pair)
    const bound = on("PPh3");
    bound.atoms[1].el = "Pd";
    expect(pairs(bound)).toBe(0);
    // (NMe2 with a plus is an ammonium's N, its H counted)
    expect(pairs(on("NMe2", 180, { charge: 1 }))).toBe(0);
    const abbrev = { atoms: [{ el: "O", x: 0, y: 0 }, { el: "C", x: B, y: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 as const }], attach: [0], toward: { x: -B, y: 0 } };
    expect([pairs(on("OQx", 180, { abbrev })), pairs(on("QxO", 0, { abbrev }))]).toEqual([2, 2]);
  });

  it("stands by the letter of that atom, clear of the label's letters and of its bonds, whichever way the bond comes in", () => {
    /** How far the pair's middle is from the atom, its dots clear of everything they are to be clear of. */
    const far = (el: string, deg: number) => {
      const d = on(el, deg);
      const { shapes, layout } = laid(d);
      const { dots } = shapes[0].shape;
      expect(dots, `${el} ${deg}`).toHaveLength(2);
      const item = layout.texts.find((t) => t.atom === 0)!;
      const hulls = labelHulls(item, opts.fontPx, labelSetOf(opts));
      for (const { c, r } of dots) {
        // (off every letter's box, and off the bond's line as drawn)
        for (const hull of hulls) {
          const [xs, ys] = [hull.map((p) => p.x), hull.map((p) => p.y)];
          const dx = Math.max(Math.min(...xs) - c.x, 0, c.x - Math.max(...xs));
          const dy = Math.max(Math.min(...ys) - c.y, 0, c.y - Math.max(...ys));
          expect(Math.hypot(dx, dy), `${el} ${deg}`).toBeGreaterThan(r);
        }
        for (const l of layout.lines) {
          const [ax, ay, bx, by] = [l.x1, l.y1, l.x2 - l.x1, l.y2 - l.y1];
          const t = Math.max(0, Math.min(1, ((c.x - ax) * bx + (c.y - ay) * by) / (bx * bx + by * by)));
          expect(Math.hypot(ax + t * bx - c.x, ay + t * by - c.y), `${el} ${deg}`).toBeGreaterThan(r + m.thickness / 2);
        }
      }
      // (nearer the letter on the atom than a long label's own middle)
      const middle = { x: (dots[0].c.x + dots[1].c.x) / 2, y: (dots[0].c.y + dots[1].c.y) / 2 };
      const box = labelBox(item, opts.fontPx, labelSetOf(opts));
      if (el.length > 3) expect(Math.hypot(middle.x, middle.y), `${el} ${deg}`).toBeLessThan(Math.hypot((box.right - box.left) / 2 - middle.x, middle.y));
      return Math.hypot(middle.x, middle.y);
    };
    // (all round, every 15 degrees: the pair's middle 0.7 of a bond from the letter on the atom at most - an OH's 0.57)
    for (const el of ["O", "OEt", "OTBS", "OAc", "NMe2", "NHBoc", "N3", "PPh2", "SPh", "N(SO2Ph)2"]) for (let deg = 0; deg < 360; deg += 15) expect(far(el, deg), `${el} ${deg}`).toBeLessThan(0.7 * B);
  }, measured(1_700));

  it("goes when the label is changed to one with none, its arrow kept, as an O changed to a carbon keeps it; and comes back", () => {
    const d = on("OEt");
    const dots = (el: string) => laid({ ...d, atoms: d.atoms.map((a) => (a.id === 1 ? { ...a, el } : a)) }).shapes.map((x) => x.shape.dots.length);
    expect([dots("OEt"), dots("Et"), dots("NO2"), dots("OEt")]).toEqual([[2], [0], [0], [2]]);
    expect([dots("O"), dots("C")]).toEqual([[2], [0]]);
  });

  it("is there again on what is copied and pasted, on its new atoms", () => {
    const d = on("OEt");
    const part = { ...d, atoms: d.atoms.map((a) => ({ ...a, r: 0.9 })), relations: [arrow(1, { atom: 1 }, { bond: 10 })] };
    const copied = readRecord(recordText(partToCopy(part, { atoms: new Set([1, 2, 3]), bonds: new Set([10, 11]) }, null)!))!;
    const pasted = appendModel({ ...emptyWorkspaceDocument(), nextId: 50 }, copied);
    expect(pasted.relations).toHaveLength(1);
    expect(laid(pasted.model, pasted.relations as Relation[]).shapes.map((x) => x.shape.dots.length)).toEqual([2]);
    // (left off from its menu, it stays off)
    expect(laid(d, [arrow(1, { atom: 1 }, { bond: 10 }, { noPair: true })]).shapes[0].shape.dots).toHaveLength(0);
  });
});
