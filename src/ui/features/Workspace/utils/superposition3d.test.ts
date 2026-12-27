// Structures laid on each other, through the document and the store a canvas has (docs/WORKSPACE.md, *Superposition*).
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecules3d, changeMolecule3d, createWorkspaceDocument, schemeOf } from "../document";
import { WORLD_PER_ANGSTROM, lookOf, magnifiedOf, poseOf, seenBounds, solidOf } from "./molecule3d";
import { pageBoxes } from "./freePlace";
import type { Box } from "./extent";
import { chipsUnder, seenFrame, selectionFrame } from "../workflow/selectionSet";
import { BETWEEN, CHIP, CHIP_CHAR, CHIP_ROW, SET_PAD } from "../workflow/look";
import { LAID_COLOURS, asSuperposed, ballsUnder, ballsUnderAmong, laidSays, laidWith, pointsShown, superpositionsIn, turnsThrough } from "./superposition3d";
import { notLaidWords } from "./superposedSaid";
import { superposedRead } from "./superposedRead";
import { CHAIN_COLOURS } from "./ribbon";
import { inDocument } from "./shownAs";
import { clipItems, readRecord, recordText } from "./copyPaste";
import { writtenOf } from "./written";
import { pdbFileText } from "../fileActions";
import { carriedOf, readWorkspace, workspaceText } from "./workspace";
import { selectionCarried } from "./dragSelection";
import { thingsSelected } from "./lineUp";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { STYLE_3D, atomColour } from "../../../../lib/chem/style3d";
import { apart, turnOf, type Point } from "../../../../lib/chem/rigidFit";
import { entry, molecule, moved, onHelix } from "../../../../lib/chem/superpose.fixtures";
import type { Superposed } from "../../../../lib/chem/superpose";
import type { EditorState, Molecule3D, SuperposedFit, Turn3D } from "../store/types";

/** 2-Aminoethanol's heavy atoms and one more carbon, bent out of any plane: five unlike places. */
const bent = molecule(
  [["O", [1.4, 0.2, -0.4]], ["C", [0, 0, 0]], ["C", [-0.5, 0.3, 1.42]], ["N", [-0.1, -0.8, 2.3]], ["C", [-0.7, 1.0, -0.95]]],
  [[0, 1, 1], [1, 2, 1], [2, 3, 1], [1, 4, 1]],
);
const elsewhere = moved(bent);
const third = moved(moved(bent));

function editor(structures: readonly Superposed[] = [bent, elsewhere, third]) {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecules3d(d, structures.map((s, i) => ({ atoms: s.atoms, bonds: s.bonds, ...(s.biopolymer ? { biopolymer: s.biopolymer } : {}), at: { x: 8 * i, y: i } }) as Omit<Molecule3D, "id">)));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, state: () => store.getState() };
}

/** Where a molecule's atoms are drawn, on the page, in ångströms: as components/Molecule3DView places them - about the middle of the frame shown, turned, at its place and height. */
function drawn(st: EditorState, id: number): Point[] {
  const m = st.molecules3d.find((x) => x.id === id)!;
  const ps = pointsShown(m, st.frames3d[id]);
  const mean = (k: "x" | "y" | "z") => ps.reduce((s, p) => s + p[k], 0) / ps.length;
  const c = { x: mean("x"), y: mean("y"), z: mean("z") };
  const [x, y, z, w] = st.turns3d[id] ?? [0, 0, 0, 1];
  const r = turnOf([w, x, y, z]);
  const k = magnifiedOf(m);
  return ps.map((p) => {
    const d = [p.x - c.x, p.y - c.y, p.z - c.z].map((v) => v * k);
    const at = (row: readonly number[], o: number) => row[0] * d[0] + row[1] * d[1] + row[2] * d[2] + o / WORLD_PER_ANGSTROM;
    return { x: at(r[0], m.at.x), y: at(r[1], m.at.y), z: at(r[2], m.at.z ?? 0) };
  });
}
const furthest = (st: EditorState, a: number, b: number) => {
  const [p, q] = [drawn(st, a), drawn(st, b)];
  return Math.max(...p.map((x, i) => apart(x, q[i])));
};
const view = (st: EditorState) => ({ at: st.molecules3d.map((m) => m.at), turns: st.turns3d, laid: st.molecules3d.map((m) => m.superposed) });
const said = (st: EditorState, id: number) => {
  const m = st.molecules3d.find((x) => x.id === id)!;
  return laidSays(laidWith(st.molecules3d, m), m, st.frames3d);
};
const skew: Turn3D = [0.5, -0.5, 0.5, 0.5];

describe("structures superposed", () => {
  it("each atom on its partner within a thousandth of an angstrom, the one that stays where and how it was", async () => {
    const { state } = editor();
    state().setTurn3d(1, skew);
    state().setTurn3d(2, [0, 1, 0, 0]);
    const was = state().molecules3d[0];
    expect(await state().superpose3d(1, [1, 2, 3])).toBeNull();
    expect(furthest(state(), 1, 2)).toBeLessThan(1e-3);
    expect(furthest(state(), 1, 3)).toBeLessThan(1e-3);
    expect(state().turns3d[1]).toEqual(skew);
    expect([state().molecules3d[0].at.x, state().molecules3d[0].at.y]).toEqual([was.at.x, was.at.y]);
    expect(said(state(), 2)).toMatchObject({ basis: "same", n: 5, searched: true, mirror: false, opposite: [], doubles: [], axes: [], metals: [] });
    expect(said(state(), 2)!.rmsd).toBeLessThan(1e-9);
    expect(said(state(), 1)).toBeNull();
    // (their own coordinates never rewritten)
    expect(state().molecules3d[1].atoms).toEqual(elsewhere.atoms);
  });

  it("the first colours are taken for no other element's: a carbon in one is told from every atom beside it", () => {
    expect(new Set(LAID_COLOURS)).toEqual(new Set(CHAIN_COLOURS));
    // (how far apart two hues are seen to be: the angle between them in CIELAB, in degrees)
    const hue = (hex: string) => {
      const c = new THREE.Color(hex);
      const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      const [x, y, z] = [(0.4124 * c.r + 0.3576 * c.g + 0.1805 * c.b) / 0.9505, 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, (0.0193 * c.r + 0.1192 * c.g + 0.9505 * c.b) / 1.0888].map(f);
      return (Math.atan2(200 * (y - z), 500 * (x - y)) * 180) / Math.PI;
    };
    const between = (a: string, b: string) => Math.abs(((hue(a) - hue(b) + 540) % 360) - 180);
    const elements = ["N", "O", "S", "F", "Cl"].map((el) => atomColour(el, STYLE_3D.primary));
    const nearest = (c: string) => Math.min(...elements.map((e) => between(c, e)));
    // (the chains' first, their blue, lies by nitrogen's: each of these is further from every element's than that)
    for (const c of LAID_COLOURS.slice(0, 3)) expect(nearest(c), c).toBeGreaterThan(nearest(CHAIN_COLOURS[0]) + 1);
  });

  it("orange is passed over where one of them has an iron, a copper, a phosphorus or a selenium, which are drawn in nearly that", async () => {
    const colours = async (of: readonly Superposed[]) => {
      const { state } = editor(of);
      await state().superpose3d(1, [2, 3]);
      return state().molecules3d.map((m) => m.superposed!.colour);
    };
    const [teal, orange, purple, green] = LAID_COLOURS;
    expect(await colours([bent, elsewhere, third])).toEqual([teal, orange, purple]);
    for (const el of ["Fe", "Cu", "P", "Se"]) {
      // (an atom of it in the third alone, apart from what is laid)
      const has: Superposed = { ...third, atoms: [...third.atoms, { ...third.atoms[0], el, x: 30, y: 30, z: 30 }] };
      expect(await colours([bent, elsewhere, has]), el).toEqual([teal, purple, green]);
    }
  });

  it("told apart: each of a colour of its own, and by strength instead where asked", async () => {
    const { doc, state } = editor();
    await state().superpose3d(1, [2, 3]);
    expect(new Set(state().molecules3d.map((m) => m.superposed!.colour)).size).toBe(3);
    state().tellApart3d(2, true);
    expect(state().molecules3d.map((m) => m.superposed!.pale)).toEqual([true, true, true]);
    doc.undo();
    expect(state().molecules3d.map((m) => m.superposed!.pale)).toEqual([undefined, undefined, undefined]);
  });

  it("move and turn as one, by whichever of them is taken", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2, 3]);
    const was = drawn(state(), 1);
    state().moveMolecules3d([{ id: 3, at: { x: state().molecules3d[2].at.x + 4, y: state().molecules3d[2].at.y - 2 } }]);
    const by = drawn(state(), 1).map((p, i) => ({ x: p.x - was[i].x, y: p.y - was[i].y, z: p.z - was[i].z }));
    for (const d of by) {
      expect(d.x).toBeCloseTo(4 / WORLD_PER_ANGSTROM, 9);
      expect(d.y).toBeCloseTo(-2 / WORLD_PER_ANGSTROM, 9);
      expect(d.z).toBeCloseTo(0, 9);
    }
    for (const id of [1, 2, 3]) {
      state().setTurn3d(id, skew);
      state().turns3d[id].forEach((v, k) => expect(Math.abs(v)).toBeCloseTo(Math.abs(skew[k]), 9));
      expect(furthest(state(), 1, 2)).toBeLessThan(1e-9);
      expect(furthest(state(), 1, 3)).toBeLessThan(1e-9);
    }
  });

  it("undone and redone: superposing, a turn, a move and separating, each as it was", async () => {
    const { doc, state } = editor();
    state().setTurn3d(2, skew);
    const steps = [view(state())];
    const step = () => steps.push(view(state()));
    await state().superpose3d(1, [2, 3]);
    step();
    const before = state().turns3d;
    state().setTurn3d(3, [0, 0, 1, 0]);
    state().keepTurns3d({ 3: before[3] }, { 3: [0, 0, 1, 0] });
    step();
    state().moveMolecules3d([{ id: 2, at: { x: 20, y: 5 } }]);
    step();
    state().separate3d(3);
    step();
    expect(state().molecules3d.some((m) => m.superposed)).toBe(false);
    const near = (a: ReturnType<typeof view>, b: ReturnType<typeof view>) => {
      expect(a.laid).toEqual(b.laid);
      a.at.forEach((p, i) => (["x", "y", "z"] as const).forEach((k) => (b.at[i][k] == null ? expect(p[k]).toBeUndefined() : expect(p[k]).toBeCloseTo(b.at[i][k]!, 9))));
      for (const id of [1, 2, 3]) (a.turns[id] ?? [0, 0, 0, 1]).forEach((v, k) => expect(v).toBeCloseTo((b.turns[id] ?? [0, 0, 0, 1])[k], 9));
    };
    for (let i = steps.length - 2; i >= 0; i--) {
      doc.undo();
      near(view(state()), steps[i]);
    }
    for (let i = 1; i < steps.length; i++) {
      doc.redo();
      near(view(state()), steps[i]);
    }
  });

  it("separated: side by side, none on another, each turned as it was", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2, 3]);
    const { turns3d } = state();
    const first = state().molecules3d[0].at;
    state().separate3d(2);
    const [a, b, c] = state().molecules3d.map((m) => m.at);
    expect([a.x, a.y]).toEqual([first.x, first.y]);
    expect(b.x).toBeGreaterThan(a.x + 2);
    expect(c.x).toBeGreaterThan(b.x + 2);
    expect(state().turns3d).toEqual(turns3d);
  });

  it("separated in a catalytic cycle: in it still, where they go with none there", async () => {
    const places = [];
    for (const r of [0, 60]) {
      const { state } = editor();
      const { x, y } = state().molecules3d[0].at;
      if (r) state().addCycle({ x, y, r });
      await state().superpose3d(1, [2, 3]);
      state().separate3d(1);
      places.push(state().molecules3d.map((m) => m.at));
    }
    expect(places[1]).toEqual(places[0]);
  });

  it("separated on a crowded page: none over what stands beside the first, nor over another", async () => {
    // (where the second goes with nothing there)
    const empty = editor();
    await empty.state().superpose3d(1, [2, 3]);
    empty.state().separate3d(1);
    const wanted = empty.state().molecules3d[1].at;
    const { state } = editor([bent, elsewhere, third, third]);
    state().moveMolecules3d([{ id: 4, at: { x: wanted.x, y: wanted.y } }]);
    await state().superpose3d(1, [2, 3]);
    const first = state().molecules3d[0].at;
    state().separate3d(1);
    const boxes = state().molecules3d.map((m) => {
      const b = seenBounds(poseOf(m, solidOf(m, STYLE_3D), lookOf(m), state().turns3d[m.id], 0));
      return { x0: b.minX, x1: b.maxX, y0: b.minY, y1: b.maxY };
    });
    expect([state().molecules3d[0].at.x, state().molecules3d[0].at.y]).toEqual([first.x, first.y]);
    const over = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(over(a, b)).toBe(false);
  });

  it("their chips' room is kept clear by what is put down: one for them all, and one more for each with frames", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2, 3]);
    const laid = state().molecules3d;
    expect(chipsUnder(laid[1], laid, {}).high).toBeCloseTo(CHIP, 9);
    const framed = laid.map((m, i) => (i === 2 ? { ...m, frames: [0, 1].map(() => m.atoms.flatMap((a) => [a.x, a.y, a.z])) } : m));
    for (const m of framed) expect(chipsUnder(m, framed, {}).high).toBeCloseTo(CHIP + CHIP_ROW, 9);
    // (as wide as what it says, though none has a chip of its own)
    expect(chipsUnder(laid[0], laid, {}).wide).toBeGreaterThan(20 * CHIP_CHAR);
    const low = (st: EditorState) => Math.min(...pageBoxes(st, styleOf(DEFAULT_STYLE_CHOICE)).map((b) => b.y0));
    expect(low({ ...state(), molecules3d: framed }) - low(state())).toBeCloseTo(-CHIP_ROW, 9);
  });

  it("their chips stand beside them where a drawing lies under them: for what is put down, and for the frame round them selected", async () => {
    const { doc, state } = editor();
    await state().superpose3d(1, [2, 3]);
    const laid = state().molecules3d;
    const { x, high, wide } = chipsUnder(laid[0], laid, {});
    const seen = laid.map((m) => seenFrame(m, STYLE_3D, state().turns3d[m.id], 0));
    const [low, side, top] = [Math.min(...seen.map((b) => b.y0)), Math.max(...seen.map((b) => b.x1)), Math.max(...seen.map((b) => b.y1))];
    const chips = (st: EditorState) => pageBoxes(st, styleOf(DEFAULT_STYLE_CHOICE)).filter((b) => Math.abs(b.x1 - b.x0 - wide) < 1e-9 && Math.abs(b.y1 - b.y0 - high) < 1e-9);
    expect(chips(state())).toEqual([{ x0: x - wide / 2, x1: x + wide / 2, y0: low - high, y1: low }]);
    const frame = () => selectionFrame(state().model, new Set(), laid, new Set(laid.map((m) => m.id)), STYLE_3D, state().turns3d, {})!;
    expect(frame().y0).toBeCloseTo(low - high - SET_PAD, 9);
    doc.edit("draw", (d) => ({ ...d, model: { atoms: [{ id: 900, x, y: low - high / 2, el: "C" }, { id: 901, x: x + 1, y: low - high / 2, el: "C" }], bonds: [{ id: 902, a: 900, b: 901, order: 1 }] } }) as never);
    const mid = (low + top) / 2;
    expect(chips(state())).toEqual([{ x0: expect.closeTo(side + BETWEEN, 9), x1: expect.closeTo(side + BETWEEN + wide, 9), y0: expect.closeTo(mid - high / 2, 9), y1: expect.closeTo(mid + high / 2, 9) }]);
    // (the frame round them no longer down to where the chips were, and out round where they are)
    expect(frame().y0).toBeCloseTo(Math.min(low, mid - high / 2) - SET_PAD, 9);
    expect(frame().x1).toBeCloseTo(side + BETWEEN + wide + SET_PAD, 9);
  });

  it("one of three deleted: the other two as they lay - the first deleted too, with nothing said of what is gone", async () => {
    for (const gone of [1, 2, 3]) {
      const { doc, state } = editor();
      await state().superpose3d(1, [2, 3]);
      state().setTurn3d(2, skew);
      const left = [1, 2, 3].filter((id) => id !== gone);
      const were = left.map((id) => drawn(state(), id));
      state().removeMolecule3d(gone);
      expect(superpositionsIn(state().molecules3d).size).toBe(1);
      left.forEach((id, i) => drawn(state(), id).forEach((p, k) => expect(apart(p, were[i][k])).toBeLessThan(1e-9)));
      expect(left.map((id) => said(state(), id)?.n)).toEqual(gone === 1 ? [undefined, undefined] : [undefined, 5]);
      doc.undo();
      expect(furthest(state(), 1, 2)).toBeLessThan(1e-9);
      expect(furthest(state(), 1, 3)).toBeLessThan(1e-9);
      // (two of them gone: the last by itself)
      state().removeMolecule3d(left[0]);
      state().removeMolecule3d(gone);
      expect(state().molecules3d.map((m) => m.superposed)).toEqual([undefined]);
    }
  });

  it("an atom deleted: over the pairs left, their number said; too few left, no RMSD and where it was", async () => {
    const { doc, state } = editor();
    await state().superpose3d(1, [2]);
    const cut = (id: number, keep: (i: number) => boolean) =>
      state().changeMolecule3d("delete atoms", id, (m) => {
        const place = m.atoms.map((_, i) => m.atoms.slice(0, i).filter((_x, j) => keep(j)).length);
        return { ...m, atoms: m.atoms.filter((_, i) => keep(i)), bonds: m.bonds.filter((b) => keep(b.a1) && keep(b.a2)).map((b) => ({ ...b, a1: place[b.a1], a2: place[b.a2] })) };
      });
    cut(2, (i) => i !== 0);
    expect(said(state(), 2)).toMatchObject({ n: 4, basis: "shared" });
    expect(said(state(), 2)!.rmsd).toBeLessThan(1e-9);
    expect(state().molecules3d[1].superposed!.fit!.pairs).toEqual([[0, 1], [1, 2], [2, 3], [3, 4]]);
    // (how high both stand above the page follows from how far they reach: where it is against the first)
    const against = () => drawn(state(), 2).map((p) => { const o = drawn(state(), 1)[0]; return { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }; });
    const was = against();
    cut(2, (i) => i < 2);
    expect(said(state(), 2)).toBeNull();
    expect(state().molecules3d[1].superposed!.fit).toBeUndefined();
    against().forEach((p, i) => expect(apart(p, was[i])).toBeLessThan(1e-9));
    doc.undo();
    expect(said(state(), 2)).toMatchObject({ n: 4 });
  });

  it("an atom put on one of them: over the same pairs, no longer said to be the same structure", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2]);
    const add = (el: string) => state().changeMolecule3d("add atom", 2, (m) => ({ ...m, atoms: [...m.atoms, { ...m.atoms[0], el, x: m.atoms[0].x + 1 }], bonds: [...m.bonds, { a1: 0, a2: m.atoms.length, order: 1 }] }));
    add("H");
    expect(said(state(), 2)).toMatchObject({ n: 5, basis: "same" });
    // (nor to have one skeleton, of two tautomers)
    state().changeMolecule3d("as tautomers", 2, (m) => ({ ...m, superposed: { ...m.superposed!, fit: { ...m.superposed!.fit!, basis: "skeleton" } } }));
    expect(said(state(), 2)).toMatchObject({ n: 5, basis: "skeleton" });
    add("C");
    expect(said(state(), 2)).toMatchObject({ n: 5, basis: "shared" });
  });

  it("a bond of another order set on one of them: no longer said to be the same atoms and bonds, till that is undone", async () => {
    const { doc, state } = editor();
    await state().superpose3d(1, [2]);
    const order = (id: number, by: number) => state().changeMolecule3d("bond order", id, (m) => ({ ...m, bonds: m.bonds.map((b, i) => (i === 0 ? { ...b, order: by } : b)) }));
    order(2, 2);
    expect(said(state(), 2)).toMatchObject({ n: 5, basis: "shared" });
    doc.undo();
    expect(said(state(), 2)).toMatchObject({ n: 5, basis: "same" });
    order(1, 2);
    expect(said(state(), 2)).toMatchObject({ basis: "shared" });
  });

  it("frames that change places: mirror images are said of the frames they were, and of no other", async () => {
    const { doc, state } = editor();
    const flat = (s: Superposed) => s.atoms.flatMap((p) => [p.x, p.y, p.z]);
    const frames = (by: (frames: number[][]) => number[][]) => doc.edit("frames", (d) => changeMolecule3d(d, 2, (m) => ({ ...m, frames: by(m.frames ?? []) })));
    frames(() => [flat(third), flat(moved(third))]);
    expect(await state().superpose3d(1, [2])).toBeNull();
    // (as laid where the second frame of the one is the mirror image of the other)
    state().changeMolecule3d("as mirror images", 2, (m) => ({ ...m, superposed: { ...m.superposed!, fit: { ...m.superposed!.fit!, mirror: [1, 0] } } }));
    const mirror = (frame: number) => {
      state().setFrame3d(2, frame);
      return said(state(), 2)!.mirror;
    };
    expect([0, 1, 2].map(mirror)).toEqual([false, true, false]);
    frames(([a, b]) => [b, a]);
    expect([0, 1, 2].map(mirror)).toEqual([false, false, true]);
    // (that frame gone: said of none)
    frames(([b]) => [b]);
    expect([0, 1].map(mirror)).toEqual([false, false]);
  });

  it("one whose bonds' orders are not known, on itself with them: the same, all of it", async () => {
    const drawnSo = { ...bent, bonds: bent.bonds.map((b, k) => (k === 0 ? { ...b, order: 2 } : b)) };
    const { doc, state } = editor([drawnSo, elsewhere]);
    doc.edit("orders", (d) => changeMolecule3d(d, 2, (m) => ({ ...m, bondOrders: "unknown" as const })));
    await state().superpose3d(1, [2]);
    expect(said(state(), 2)).toMatchObject({ n: 5, basis: "same" });
    // (an entry's: some of its ligands' not known, its chains' found)
    const [m] = state().molecules3d;
    expect(asSuperposed(m).bondOrders).toBeUndefined();
    expect(asSuperposed({ ...m, unknownOrders: [1], chainOrders: "dictionary" })).toMatchObject({ bondOrders: "unknown", chainOrders: "dictionary" });
  });

  it("an atom moved, or another frame shown: fitted over its pairs again", async () => {
    const { doc, state } = editor();
    await state().superpose3d(1, [2]);
    doc.edit("move", (d) => changeMolecule3d(d, 2, (m) => ({ ...m, atoms: m.atoms.map((a, i) => (i === 0 ? { ...a, x: a.x + 1 } : a)) })));
    const off = said(state(), 2)!;
    expect(off.n).toBe(5);
    expect(off.rmsd).toBeGreaterThan(0.1);
    const [p, q] = [drawn(state(), 1), drawn(state(), 2)];
    expect(Math.sqrt(p.reduce((s, x, i) => s + apart(x, q[i]) ** 2, 0) / 5)).toBeCloseTo(off.rmsd, 9);
    doc.undo();
    doc.edit("frames", (d) => changeMolecule3d(d, 2, (m) => ({ ...m, frames: [third.atoms.flatMap((a, i) => [a.x, a.y, a.z + (i === 3 ? 2 : 0)])] })));
    state().setFrame3d(2, 1);
    expect(said(state(), 2)!.rmsd).toBeGreaterThan(0.1);
    state().setFrame3d(2, 0);
    expect(said(state(), 2)!.rmsd).toBeLessThan(1e-9);
  });

  describe("a frame in which the atoms it was laid by are in a line, or on one point", () => {
    const flat = (ps: readonly Point[]) => ps.flatMap((p) => [p.x, p.y, p.z]);
    /** Three atoms it is laid by, bent by `angle` at the middle one, and two more off to a side that tell how it is turned about them. */
    const bentBy = (angle: number): Point[] => [
      { x: -1.2, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: -1.2 * Math.cos(angle), y: 1.2 * Math.sin(angle), z: 0 }, { x: 0.3, y: -1.1, z: 0.9 }, { x: 0.3, y: -1.1, z: -0.4 },
    ];
    /** As a file has it, turned as it likes. */
    const inFile = (ps: readonly Point[], q: [number, number, number, number]) => {
      const r = turnOf(q);
      return ps.map((p) => { const [x, y, z] = r.map((row) => row[0] * p.x + row[1] * p.y + row[2] * p.z); return { x: x + 7, y: y - 2, z: z + 1 }; });
    };
    const HALF = Math.SQRT1_2;
    const [asItIs, over, round]: [number, number, number, number][] = [[1, 0, 0, 0], [HALF, HALF, 0, 0], [0.5, -0.5, 0.5, 0.5]];
    const straight = Math.PI;
    const both = (frames: { mine: Point[][]; theirs: Point[][] }) => {
      const structure = (ps: Point[][]) => ({ atoms: ps[0].map((p, i) => ({ el: ["O", "C", "C", "N", "F"][i], ...p })), bonds: [], frames: ps.slice(1).map(flat), at: { x: 0, y: 0 } }) as unknown as Omit<Molecule3D, "id">;
      const doc = createWorkspaceDocument();
      doc.edit("add", (d) => addMolecules3d(d, [structure(frames.theirs), structure(frames.mine)]));
      const laid: Molecule3D["superposed"][] = [{ id: 1, n: 1, colour: "#111111" }, { id: 1, n: 2, colour: "#222222", fit: { onto: 1, basis: "picked", pairs: [[0, 0], [1, 1], [2, 2]] } }];
      doc.edit("lay", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m, i) => ({ ...m, superposed: laid[i] })) }));
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      store.getState().setTurn3d(1, skew);
      return () => store.getState();
    };
    const off = (p: Point[], q: Point[]) => Math.max(...p.map((x, i) => apart(x, q[i])));

    it("it is turned as in the frame before, brought on by the least - however the file turns that frame", () => {
      for (const q of [asItIs, over, round]) {
        const state = both({ theirs: [bentBy(2.6)], mine: [inFile(bentBy(2.6), over), inFile(bentBy(straight), q), inFile(bentBy(2.6), round)] });
        const was = drawn(state(), 2);
        expect(off(was, drawn(state(), 1))).toBeLessThan(1e-9);
        state().setFrame3d(2, 1);
        // (opened from 149 degrees to 180: its atoms go no further than that takes them)
        expect(off(drawn(state(), 2), was), `turned ${q}`).toBeLessThan(0.65);
        const [a, b, c] = drawn(state(), 2);
        expect(apart(a, c)).toBeCloseTo(apart(a, b) + apart(b, c), 9);
        // (and the number is said as in any frame, with that any turn about the line would do)
        expect(said(state(), 2)).toMatchObject({ n: 3, inLine: true });
        state().setFrame3d(2, 2);
        expect(off(drawn(state(), 2), was)).toBeLessThan(1e-9);
        expect(said(state(), 2)).toMatchObject({ n: 3, inLine: false });
      }
    });

    it("so too where those of the one it is laid on are; and where they all come to one point", () => {
      const theirs = both({ theirs: [bentBy(2.6), inFile(bentBy(straight), over)], mine: [inFile(bentBy(2.6), round)] });
      expect(off(drawn(theirs(), 2), drawn(theirs(), 1))).toBeLessThan(1e-9);
      theirs().setFrame3d(1, 1);
      expect(off(drawn(theirs(), 2), drawn(theirs(), 1))).toBeLessThan(0.65);
      const point = bentBy(2.6).map((p, i) => (i < 3 ? { x: 0, y: 0, z: 0 } : p));
      const state = both({ theirs: [bentBy(2.6)], mine: [inFile(bentBy(2.6), over), inFile(point, over)] });
      const turn = state().turns3d[2];
      state().setFrame3d(2, 1);
      // (its other atoms with the three that went to one place, laid on themselves as they were: a turn of a few degrees at most)
      const [x, y] = [turn, state().turns3d[2]];
      expect(2 * Math.acos(Math.min(1, Math.abs(x.reduce((s, v, i) => s + v * y[i], 0))))).toBeLessThan(0.5);
    });
  });

  it("magnified as one, and still on each other", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2, 3]);
    state().setMagnified3d([3], 2);
    expect(state().molecules3d.map(magnifiedOf)).toEqual([2, 2, 2]);
    expect(furthest(state(), 1, 3)).toBeLessThan(1e-9);
  });

  it("laid on one already superposed: that one's others stay as they lay", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2]);
    await state().superpose3d(2, [3]);
    expect(superpositionsIn(state().molecules3d).size).toBe(1);
    expect(laidWith(state().molecules3d, state().molecules3d[0]).map((m) => m.id)).toEqual([2, 1, 3]);
    expect(furthest(state(), 1, 2)).toBeLessThan(1e-9);
    expect(furthest(state(), 1, 3)).toBeLessThan(1e-9);
  });

  it("laid on one that was itself laid on the first: that first says how it lies on it, by the same atoms", async () => {
    const off = { ...third, atoms: third.atoms.map((a, i) => (i === 4 ? { ...a, x: a.x + 1 } : a)) };
    const { doc, state } = editor([bent, elsewhere, off]);
    await state().superpose3d(1, [2, 3]);
    const [was, rmsd] = [[1, 3].map((id) => drawn(state(), id)), said(state(), 3)!.rmsd];
    expect(rmsd).toBeGreaterThan(0.1);
    await state().superpose3d(3, [2]);
    expect(laidWith(state().molecules3d, state().molecules3d[0]).map((m) => m.id)).toEqual([3, 1, 2]);
    expect(said(state(), 1)).toMatchObject({ onto: 1, n: 5, basis: "same" });
    expect(said(state(), 1)!.rmsd).toBeCloseTo(rmsd, 9);
    // (as they lay, and laid by it from now on: in another frame of the first, anew)
    const against = (a: Point[], b: Point[]) => a.map((p, i) => apart(p, b[i]));
    against(drawn(state(), 1), drawn(state(), 3)).forEach((d, i) => expect(d).toBeCloseTo(against(was[0], was[1])[i], 9));
    doc.edit("frames", (d) => changeMolecule3d(d, 1, (m) => ({ ...m, frames: [off.atoms.flatMap((a) => [a.x, a.y, a.z])] })));
    state().setFrame3d(1, 1);
    expect(said(state(), 1)!.rmsd).toBeLessThan(1e-9);
    expect(furthest(state(), 1, 3)).toBeLessThan(1e-9);
  });

  it("three deep, and the one between laid anew: that one alone goes, the one under it is kept as it lay", async () => {
    const { state } = editor([bent, elsewhere, third, moved(third)]);
    await state().superpose3d(1, [2]);
    await state().superpose3d(2, [3]);
    await state().superpose3d(3, [4]);
    const fitsOf = () => Object.fromEntries(laidWith(state().molecules3d, state().molecules3d[0]).map((m) => [m.id, laidWith(state().molecules3d, m).find((x) => x.superposed!.n === m.superposed!.fit?.onto)?.id]));
    expect(fitsOf()).toEqual({ 3: undefined, 2: 3, 1: 2, 4: 3 });
    // (2 on 4: 3 is on 4 by the atoms 4 was laid on it by, and 1, laid on 2, is kept as it lay)
    await state().superpose3d(4, [2]);
    expect(fitsOf()).toEqual({ 4: undefined, 3: 4, 1: undefined, 2: 4 });
    for (const id of [1, 2, 3]) expect(furthest(state(), id, 4)).toBeLessThan(1e-9);
    // (and 1 on 2 on 3: 2 laid on 1, the one that 2 was on is by nothing of theirs any more, and 4 is on it still)
    const deep = editor([bent, elsewhere, third, moved(third)]);
    for (const [stays, goes] of [[1, 2], [2, 3], [3, 4], [1, 2]]) await deep.state().superpose3d(stays, [goes]);
    expect(laidWith(deep.state().molecules3d, deep.state().molecules3d[0]).map((m) => [m.id, m.superposed!.n, m.superposed!.fit?.onto])).toEqual([[1, 1, undefined], [3, 2, undefined], [4, 3, 2], [2, 4, 1]]);
    for (const id of [2, 3, 4]) expect(furthest(deep.state(), id, 1)).toBeLessThan(1e-9);
  });

  it("not laid where they cannot be, with the reason; the others laid", async () => {
    const water = molecule([["O", [0, 0, 0]], ["H", [0.76, 0.59, 0]], ["H", [-0.76, 0.59, 0]]], [[0, 1, 1], [0, 2, 1]]);
    const { doc, state } = editor([bent, water]);
    const { undoDepth } = doc.history() as { undoDepth: number };
    expect(await state().superpose3d(1, [2])).toBe("Not superposed. Too little in common to lay one on the other, hydrogens and water aside.");
    expect(doc.history()).toMatchObject({ undoDepth });
    const more = editor([bent, water, elsewhere]);
    expect(await more.state().superpose3d(1, [2, 3])).toBe("1 of 2 not superposed. Too little in common to lay one on the other, hydrogens and water aside.");
    expect(more.state().molecules3d.map((m) => !!m.superposed)).toEqual([true, false, true]);
    // (more reasons than one: whose each is, by their titles, or how many they are)
    const asked = [{ title: "water", none: "too few in common" }, { title: "L-alanine", none: "mirror images" }] as const;
    expect(notLaidWords(asked, 3)).toBe("2 of 3 not superposed. water: too little in common to lay one on the other, hydrogens and water aside. L-alanine: mirror images, and no turn lays one on the other.");
    expect(notLaidWords([asked[1], { none: "in a line" }, { title: "ethyne", none: "in a line" }], 3)).toBe("Not superposed. L-alanine: mirror images, and no turn lays one on the other. 2 of them: the atoms to go by are in a line, and any turn about it would fit as well.");
    const line = molecule([["O", [-1.16, 0, 0]], ["C", [0, 0, 0]], ["O", [1.16, 0, 0]]], [[0, 1, 2], [1, 2, 2]]);
    const both = editor([line, moved(line), water]);
    both.state().changeMolecule3d("rename", 2, (m) => ({ ...m, title: "carbon dioxide" }));
    both.state().changeMolecule3d("rename", 3, (m) => ({ ...m, title: "water" }));
    expect(await both.state().superpose3d(1, [2, 3])).toBe("Not superposed. carbon dioxide: the atoms to go by are in a line, and any turn about it would fit as well. water: too little in common to lay one on the other, hydrogens and water aside.");
  });

  it("of chains: both numbers said; a residue's atom deleted, neither, and it stays where it was", async () => {
    const letters = "MKTAYIAKQRQISFVKSHFSRQ";
    // (the last four residues further out: aligned, and too far apart to count)
    const places = [...letters].map((_, k) => onHelix(k));
    const bentAway = places.map((p, k): [number, number, number] => (k < 18 ? p : [p[0] + 6, p[1], p[2]]));
    const { state } = editor([entry([["A", letters, places]]), moved(entry([["B", letters, bentAway]]))]);
    expect(await state().superpose3d(1, [2])).toBeNull();
    const by = said(state(), 2)!;
    expect(by.basis).toBe("sequence");
    expect(by.n).toBe(18);
    expect(by.all!.n).toBe(22);
    expect(by.all!.rmsd).toBeGreaterThan(by.rmsd);
    expect(by.chains).toMatchObject({ ids: ["B", "A"], aligned: 22, identical: 22 });
    const against = () => apart(drawn(state(), 2)[5], drawn(state(), 1)[5]);
    const was = against();
    state().changeMolecule3d("delete atom", 2, (m) => {
      const bio = m.biopolymer!;
      const kept = m.atoms.map((_, i) => i).slice(0, -1);
      return { ...m, atoms: kept.map((i) => m.atoms[i]), bonds: m.bonds.filter((b) => kept.includes(b.a1) && kept.includes(b.a2)), biopolymer: { ...bio, names: kept.map((i) => bio.names[i]), residueOf: kept.map((i) => bio.residueOf[i]) } };
    });
    expect(state().molecules3d[1].superposed).toBeDefined();
    expect(said(state(), 2)).toBeNull();
    expect(against()).toBeCloseTo(was, 9);
  });

  it("the double bond that differs is said, of two that are the same but for it", async () => {
    const alkene = (b1: string, b2: string) =>
      molecule(
        [["C", [0, 0, 0]], ["C", [0, 0, 1.34]], ["Br", [1.3, 0, -0.75]], ["C", [-1.3, 0, -0.75]], [b1, [1.3, 0, 2.09]], [b2, [-1.3, 0, 2.09]]],
        [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]],
      );
    const { state } = editor([alkene("Cl", "C"), moved(alkene("C", "Cl"))]);
    await state().superpose3d(1, [2]);
    expect(said(state(), 2)).toMatchObject({ basis: "same", doubles: [[0, 1]], opposite: [] });
  });

  it("one of them selected: a drag takes all, and lining up has them as one thing", async () => {
    const { store, state } = editor([bent, elsewhere, third, bent]);
    await state().superpose3d(1, [2, 3]);
    store.setState({ sel3d: new Set([2, 4]) });
    expect([...selectionCarried(state()).molecules3d].sort()).toEqual([1, 2, 3, 4]);
    expect(thingsSelected(state(), styleOf(DEFAULT_STYLE_CHOICE))).toHaveLength(2);
    store.setState({ sel3d: new Set([1, 2, 3]) });
    expect(thingsSelected(state(), styleOf(DEFAULT_STYLE_CHOICE))).toHaveLength(1);
  });

  it("lined up by the room of them all, whichever of them is selected", async () => {
    const longer = molecule([...bent.atoms.map((a): [string, [number, number, number]] => [a.el, [a.x, a.y, a.z]]), ["C", [-2.1, 1.4, -0.5]], ["C", [-3.4, 1.9, -1.1]]], [[0, 1, 1], [1, 2, 1], [2, 3, 1], [1, 4, 1], [4, 5, 1], [5, 6, 1]]);
    const { store, state } = editor([bent, moved(longer), bent]);
    await state().superpose3d(1, [2]);
    const room = (id: number) => {
      store.setState({ sel3d: new Set([id]) });
      return thingsSelected(state(), styleOf(DEFAULT_STYLE_CHOICE)).map((t) => t.box);
    };
    expect(room(1)).toEqual(room(2));
    const [all, one] = [room(1)[0], room(3)[0]];
    expect(all.x1 - all.x0 + all.y1 - all.y0).toBeGreaterThan(one.x1 - one.x0 + one.y1 - one.y0 + 1);
  });

  it("one that stood in a stack: out of it, and the stack as it was", async () => {
    const { doc, state } = editor([bent, elsewhere, third, bent]);
    doc.edit("stack", (d) => [2, 3, 4].reduce((on, id) => changeMolecule3d(on, id, (m) => ({ ...m, stack: { id: 1, spread: true as const } })), d));
    await state().superpose3d(1, [2]);
    expect(state().molecules3d.map((m) => m.stack?.id)).toEqual([undefined, undefined, 1, 1]);
    doc.undo();
    expect(state().molecules3d.map((m) => m.stack?.id)).toEqual([undefined, 1, 1, 1]);
  });

  it("the worker that works it out failing, or not starting: nothing done, and that said", async () => {
    const { state } = editor();
    const failing = (how: (w: { onerror?: (e: unknown) => void; onmessage?: (e: unknown) => void }, id: number) => void) =>
      class {
        onerror?: (e: unknown) => void;
        onmessage?: (e: unknown) => void;
        postMessage({ id }: { id: number }) {
          queueMicrotask(() => how(this, id));
        }
      };
    const said = "Not superposed. How they lie on each other could not be worked out.";
    try {
      // (the first that fails to run is let go of; the next one answers with an error; and then none can be made)
      vi.stubGlobal("Worker", failing((w) => w.onerror?.({ message: "out of memory" })));
      expect(await state().superpose3d(1, [2])).toBe(said);
      vi.stubGlobal("Worker", failing((w, id) => (id % 2 ? w.onmessage?.({ data: { id, error: "no" } }) : w.onerror?.({ message: "no" }))));
      expect(await state().superpose3d(1, [2])).toBe(said);
      expect(await state().superpose3d(1, [2])).toBe(said);
      expect(state().molecules3d.some((m) => m.superposed)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("changed while it was worked out: nothing done", async () => {
    const { state } = editor();
    const going = state().superpose3d(1, [2]);
    state().changeMolecule3d("delete atom", 2, (m) => ({ ...m, atoms: m.atoms.slice(1), bonds: m.bonds.slice(1).map((b) => ({ ...b, a1: b.a1 - 1, a2: b.a2 - 1 })) }));
    expect(await going).toBeNull();
    expect(state().molecules3d.some((m) => m.superposed)).toBe(false);
  });

  it("an edit elsewhere on the page: the very molecules shown before", async () => {
    const { doc, state } = editor();
    await state().superpose3d(1, [2, 3]);
    state().setTurn3d(1, skew);
    doc.edit("other", (d) => ({ ...d }));
    const were = state().molecules3d;
    doc.edit("other", (d) => ({ ...d }));
    expect(state().molecules3d.every((m, i) => m === were[i])).toBe(true);
    expect(state().molecules3d.map(inDocument)).toEqual(doc.getState().molecules3d);
  });
});

describe("superposed, written in one set of coordinates", () => {
  type Placed = { x: number; y: number; z: number };
  /** How far each atom of the first of two like molecules, written one after the other, is from its partner. */
  const apartIn = (atoms: readonly Placed[]) => atoms.slice(0, atoms.length / 2).map((p, i) => apart(p, atoms[atoms.length / 2 + i]));
  const ofMolfile = (text: string) => text.split("\n").filter((l) => /^( *-?\d+\.\d{4}){3} [A-Z]/.test(l)).map((l) => ({ x: +l.slice(0, 10), y: +l.slice(10, 20), z: +l.slice(20, 30) }));
  const ofPdb = (text: string) => text.split("\n").filter((l) => l.startsWith("HETATM")).map((l) => ({ x: +l.slice(30, 38), y: +l.slice(38, 46), z: +l.slice(46, 54) }));
  /** The two as each writer has them: another program's clipboard, a PDB file, a plugin's writer. */
  const written = (st: EditorState) => {
    const molecules3d = carriedOf(st);
    return {
      molfile: ofMolfile(clipItems({ atoms: [], bonds: [], molecules3d }).find((x) => x.flavor === "mol")!.text!),
      pdb: ofPdb(pdbFileText(molecules3d)),
      plugin: writtenOf(molecules3d).atoms,
    };
  };

  it("on each other in every one of them, however large they are shown", async () => {
    // (one whose middle is not its partner's: the other has an atom more, far out)
    const longer: Superposed = { atoms: [...elsewhere.atoms, { el: "C", x: elsewhere.atoms[4].x + 1.5, y: elsewhere.atoms[4].y, z: elsewhere.atoms[4].z }], bonds: [...elsewhere.bonds, { a1: 4, a2: 5, order: 1 }] };
    const { state } = editor([bent, longer]);
    await state().superpose3d(1, [2]);
    state().setTurn3d(1, skew);
    for (const large of [1, 2, 0.5]) {
      state().setMagnified3d([1], large);
      expect(magnifiedOf(state().molecules3d[1])).toBe(large);
      for (const [how, atoms] of Object.entries(written(state()))) {
        expect(atoms, how).toHaveLength(11);
        for (let i = 0; i < 5; i++) expect(apart(atoms[i], atoms[5 + i]), `${how}, shown ${large} times`).toBeLessThan(2e-3);
      }
    }
  });

  it("two that are not superposed: as far apart as they stand on the page, magnified too", () => {
    const { state } = editor([bent, elsewhere]);
    state().setMagnified3d([1, 2], 2);
    const middle = (atoms: readonly Placed[]) => atoms.reduce((s, p) => s + p.x / atoms.length, 0);
    const [a, b] = state().molecules3d;
    for (const [how, atoms] of Object.entries(written(state()))) expect(middle(atoms.slice(5)) - middle(atoms.slice(0, 5)), how).toBeCloseTo((b.at.x - a.at.x) / WORLD_PER_ANGSTROM, 2);
  });

  it("every frame a model of a PDB file: on each other in each, as in each frame shown", async () => {
    const { doc, state } = editor([bent, elsewhere]);
    doc.edit("frames", (d) => changeMolecule3d(d, 2, (m) => ({ ...m, frames: [third.atoms.flatMap((p) => [p.x, p.y, p.z])] })));
    await state().superpose3d(1, [2]);
    const models = pdbFileText(carriedOf(state()), { frames: "all" }).split("MODEL ").slice(1).map(ofPdb);
    expect(models.map((m) => m.length)).toEqual([10, 10]);
    for (const atoms of models) for (const d of apartIn(atoms)) expect(d).toBeLessThan(2e-3);
  });
});

describe("superposed structures saved and copied", () => {
  const opened = (text: string) => {
    const { store, state } = editor([]);
    const ws = readWorkspace(text)!;
    store.getState().openWorkspace(ws);
    return { ws, state };
  };

  it("saved and opened: as they stood, and what is said of them", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2, 3]);
    state().setTurn3d(3, skew);
    const { state: again } = opened(workspaceText(state()));
    expect(view(again()).laid).toEqual(view(state()).laid);
    for (const id of [1, 2, 3]) drawn(again(), id).forEach((p, i) => expect(apart(p, drawn(state(), id)[i])).toBeLessThan(1e-9));
    expect(said(again(), 3)).toEqual(said(state(), 3));
  });

  it("every kind of fit read back as it was written", () => {
    const pairs = [0, 1, 2].map((i): [number, number] => [i, i]);
    const chains = { kind: "protein" as const, ids: ["A, B", "A, B"] as [string, string], aligned: 5, identical: 4, over: "backbone" as const };
    const fits: SuperposedFit[] = [
      ...(["same", "skeleton", "shared", "picked"] as const).map((basis) => ({ onto: 1, basis, pairs })),
      { onto: 1, basis: "skeleton", pairs, searched: false, mirror: [0, 0] },
      { onto: 1, basis: "sequence", pairs, rest: [[3, 3]], chains },
      { onto: 1, basis: "sequence", pairs, chains: { ...chains, numbered: true, fold: 0.6, along: 2, far: 5 } },
      { onto: 1, basis: "sequence", pairs, chains: { ...chains, fold: 0.6, foldOf: [1] } },
      ...(["repeats", "ends", "short"] as const).map((doubt) => ({ onto: 1, basis: "sequence" as const, pairs, chains: { ...chains, doubt } })),
    ];
    const foldOf = (which: unknown) => superposedRead({ id: 1, n: 2, colour: LAID_COLOURS[1], fit: { onto: 1, basis: "sequence", pairs, chains: { ...chains, fold: 0.6, foldOf: which } } }, 4)!.fit!.chains!.foldOf;
    // (places of pairs of chains that are not there, or twice: which they are is not known)
    expect([[0, 1], [2], [1, 1], [], ["A"], 1].map(foldOf)).toEqual([[0, 1], undefined, undefined, undefined, undefined, undefined]);
    for (const fit of fits) {
      const held = { id: 1, n: 2, colour: LAID_COLOURS[1], fit };
      expect(superposedRead(JSON.parse(JSON.stringify(held)), 4)).toEqual(held);
    }
  });

  it("a file from before there were any opens as it did, and is written again the same", () => {
    const { state } = editor();
    const text = workspaceText(state());
    expect(text).not.toContain("superposed");
    const { state: again } = opened(text);
    expect(workspaceText(again())).toBe(text);
  });

  /** What a copy of the page's molecules `ids` pasted twice in a page of its own puts there. */
  const pasted = (st: EditorState, ids: readonly number[], change: (m: Record<string, unknown>, i: number) => void = () => {}) => {
    const molecules3d = JSON.parse(JSON.stringify(carriedOf(st, ids))) as Record<string, unknown>[];
    molecules3d.forEach(change);
    const record = readRecord(recordText({ atoms: [], bonds: [], molecules3d } as never))!;
    const { store, state } = editor([]);
    store.getState().openModel(record, schemeOf(record));
    return { record, state };
  };

  it("all of them copied: superposed on the page they are pasted in; one alone: that structure alone", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2, 3]);
    const all = pasted(state(), [1, 2, 3]);
    expect(furthest(all.state(), 1, 3)).toBeLessThan(1e-9);
    expect(said(all.state(), 2)).toEqual(said(state(), 2));
    const one = pasted(state(), [2]);
    expect(one.state().molecules3d).toHaveLength(1);
    expect(one.state().molecules3d[0].superposed).toBeUndefined();
    expect(one.record.leftOut).toBeUndefined();
  });

  it("two of three copied, without the one they were laid on: superposed still, as they lay, and nothing said to be left out", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2, 3]);
    state().setTurn3d(1, skew);
    const between = (st: EditorState, a: number, b: number) => drawn(st, a).map((p, i) => apart(p, drawn(st, b)[i]));
    const two = pasted(state(), [2, 3]);
    expect(two.record.leftOut).toBeUndefined();
    expect([...superpositionsIn(two.state().molecules3d).values()].map((of) => of.map((m) => m.id))).toEqual([[1, 2]]);
    between(two.state(), 1, 2).forEach((d, i) => expect(d).toBeCloseTo(between(state(), 2, 3)[i], 9));
    expect(two.state().turns3d[1]).toEqual(state().turns3d[2]);
    // (no RMSD: what they were laid by did not come along)
    expect([1, 2].map((id) => said(two.state(), id))).toEqual([null, null]);
    // (they go on as one)
    two.state().setTurn3d(2, [0, 1, 0, 0]);
    expect(furthest(two.state(), 1, 2)).toBeLessThan(1e-3);
    // (with the one they were laid on among those copied, the fit comes along as it is)
    const { record } = pasted(state(), [1, 3]);
    expect(record.molecules3d!.map((m) => m.superposed!.fit?.onto)).toEqual([undefined, 1]);
  });

  it("a file that leaves out the one the others are on, of a result set not kept: the others superposed still", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2, 3]);
    const set = { id: 50, name: "Result", at: { x: 0, y: 0 }, keep: false, made: { by: 60, from: [] }, members: [{ molecule: 1 }] };
    const back = readWorkspace(workspaceText({ ...state(), sets: [set] } as never))!;
    expect(back.leftOut?.superposition).toBeUndefined();
    expect([...superpositionsIn(back.drawn.molecules3d!.map((m, id) => ({ ...m, id }))).values()].map((of) => of.length)).toEqual([2]);
  });

  it("pasted beside the ones copied: a superposition of its own", async () => {
    const { doc, state } = editor();
    await state().superpose3d(1, [2, 3]);
    const { record } = pasted(state(), [1, 2, 3]);
    const { withImportedScheme } = await import("../document");
    doc.edit("paste", (d) => withImportedScheme(d, schemeOf(record)));
    expect([...superpositionsIn(state().molecules3d).values()].map((of) => of.map((m) => m.id))).toEqual([[1, 2, 3], [4, 5, 6]]);
  });

  it("what a file says that does not read: said, and each where the file has it", async () => {
    const { state } = editor();
    await state().superpose3d(1, [2, 3]);
    type Said = { superposed: { n: number; move?: unknown; fit?: { pairs: number[][]; onto: number } } };
    const bad: [string, (m: Said, i: number) => void][] = [
      ["a pair past the atoms", (m, i) => void (i === 1 && (m.superposed.fit!.pairs[0] = [0, 5]))],
      ["laid on one not there", (m, i) => void (i === 1 && (m.superposed.fit!.onto = 7))],
      ["two of one number", (m, i) => void (i === 1 && (m.superposed.n = 3))],
      ["a turn that is none", (m, i) => void (i === 0 && (m.superposed.move = { q: [1, 0.01, 0, 0], from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 } }))],
      ["laid on each other", (m, i) => void (i === 1 ? (m.superposed.fit!.onto = 3) : i === 2 && (m.superposed.fit!.onto = 2))],
    ];
    for (const [what, change] of bad) {
      const { record, state: page } = pasted(state(), [1, 2, 3], change as never);
      expect(page().molecules3d.map((m) => m.superposed), what).toEqual([undefined, undefined, undefined]);
      expect(record.leftOut, what).toMatchObject({ superposition: 1 });
      expect(page().molecules3d[1].at.x, what).toBeCloseTo(state().molecules3d[1].at.x, 9);
    }
  });
});


describe("one that others are laid on, going from frame to frame", () => {
  it("atoms in a line go over by the least turn: halfway between x and y they lie halfway between the two", () => {
    // (three atoms along x, then along y and 2 to z, drawn out by a tenth)
    const goes = turnsThrough([
      [-1, 0, 0, 0, 0, 0, 1, 0, 0],
      [0, -1.1, 2, 0, 0, 2, 0, 1.1, 2],
    ]);
    const r = 1.05 * Math.SQRT1_2;
    [-r, -r, 1, 0, 0, 1, r, r, 1].forEach((v, i) => expect(goes({ from: 0, to: 1, w: 0.5 })[i]).toBeCloseTo(v, 9));
    expect(goes({ from: 1, to: 1, w: 0 })).toEqual([0, -1.1, 2, 0, 0, 2, 0, 1.1, 2]);
  });
});

describe("balls of superposed structures that lie on each other", () => {
  const radii = (m: { atoms: readonly unknown[] }) => (m.atoms === bent.atoms ? ones : m.atoms.map(() => 1));
  const ones = bent.atoms.map(() => 1);
  /** `bent` with atoms put elsewhere, or of another element. */
  const like = (change: (a: (typeof bent.atoms)[number], i: number) => object) => ({ ...bent, atoms: bent.atoms.map((a, i) => ({ ...a, ...change(a, i) })) });
  const laid = (...of: Superposed[]) =>
    of.map((s, i) => ({ id: i + 1, name: "m", atoms: s.atoms, bonds: s.bonds, at: { x: 0, y: 0, z: 0 }, superposed: { id: 7, n: i + 1, colour: "#4b8bd9" } }) as unknown as Molecule3D);
  const under = (of: Molecule3D[], r: (m: Molecule3D) => ArrayLike<number> = radii) => [...ballsUnder(of, {}, r)].map(([id, s]) => [id, [...s]]);
  const all = bent.atoms.map((_, i) => i);

  it("are drawn once, the first structure's: within a tenth of an angstrom, of one element", () => {
    expect(under(laid(bent, like((a) => ({ x: a.x + 0.09 })), like((a) => ({ x: a.x - 0.09 }))))).toEqual([[2, all], [3, all]]);
    // (the third on the second alone, whose ball is not drawn: it is seen)
    expect(under(laid(bent, like((a) => ({ x: a.x + 0.09 })), like((a) => ({ x: a.x + 0.18 }))))).toEqual([[2, all]]);
    // (the third lies on the second alone, whose ball is drawn)
    expect(under(laid(bent, like((a) => ({ x: a.x + 0.15 })), like((a) => ({ x: a.x + 0.2 }))))).toEqual([[3, all]]);
    expect(under(laid(bent, like((a, i) => (i === 0 ? { x: a.x + 0.11 } : {}))))).toEqual([[2, all.slice(1)]]);
    // (an atom of another element on it is seen: that they differ is what is looked for)
    expect(under(laid(bent, like((_, i) => (i === 0 ? { el: "S" } : {}))))).toEqual([[2, all.slice(1)]]);
  });

  it("stay both where the first's is not drawn, or smaller: nothing is left out that nothing stands for", () => {
    const of = laid(bent, like(() => ({})));
    expect(under(of, (m) => (m.id === 1 ? [0, 1, 1, 1] : [1, 1, 1, 1]))).toEqual([[2, [1, 2, 3]]]);
    expect(under(of, (m) => (m.id === 1 ? [0.5, 1, 1, 1] : [1, 1, 1, 1]))).toEqual([[2, [1, 2, 3]]]);
  });

  it("are the same ones however they are turned or moved, and told by where they stand in a picture", () => {
    const of = laid(bent, like(() => ({})));
    const first = ballsUnder(of, {}, radii);
    const r = new Map(of.map((m) => [m.atoms, radii(m)]));
    expect([...ballsUnder(of, {}, (m) => r.get(m.atoms)!)]).toEqual([...first]);
    expect(ballsUnder(of.map((m) => ({ ...m, at: { x: 9, y: 9, z: 0 } })), {}, (m) => r.get(m.atoms)!)).toBe(ballsUnder(of, {}, (m) => r.get(m.atoms)!));
    const turn: Turn3D = [0.5, 0.5, 0.5, 0.5];
    const seen = (b: object) => { const [m, n] = of.map((x) => ({ ...x, turn })); const second = { ...n, ...b }; return [...(ballsUnderAmong([m, second], radii).get(second) ?? [])]; };
    expect(seen({})).toEqual(all);
    expect(seen({ at: { x: 3, y: 0, z: 0 } })).toEqual([]);
    expect(seen({ turn: [0, 0, 0, 1] })).toEqual([]);
  });
});
