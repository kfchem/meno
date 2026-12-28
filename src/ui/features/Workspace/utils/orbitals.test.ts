import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { ORBITAL_SHADE } from "../../../../lib/chem/orbitals";
import { orbitalsOf } from "../../../../lib/chem/relation";
import { ACS_1996 } from "../../../../lib/chem/style";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { EditorState } from "../store/types";
import { emfRecords, layoutEmf } from "../../../../lib/chem/emf";
import { drawingLayout, drawingSvg, drawnOf } from "../fileActions";
import { enterDoes, fieldReadings, fieldRows, readingSaid } from "../quickAddSmiles";
import { readRecord, recordText, partToCopy } from "./copyPaste";
import type { FieldAim } from "./fieldAim";
import { groupTyped } from "./quickAddSmiles";
import { lobeFill, orbitalNamed } from "./orbitals";
import { orbitalsIn, orbitalsShown, showOrbitals } from "./pushesShown";
import { readWorkspace, workspaceText } from "./workspace";

const L = NOMINAL_BOND_LENGTH;
const COS30 = Math.cos(Math.PI / 6);

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}

/** Ethene, its double bond level: its two carbons and its bond, by id. */
function ethene(st: () => EditorState) {
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtomBonded(a, L, 0);
  const bond = st().model.bonds[0].id;
  st().setBondOrder(bond, 2);
  return { a, b, bond };
}

/** Butadiene, s-trans, its middle bond falling: its four carbons in order. */
function butadiene(st: () => EditorState): number[] {
  const c = [st().addAtom(0, 0, "C")];
  for (let i = 1; i < 4; i++) c.push(st().addAtomBonded(c[i - 1], i * COS30 * L, i % 2 ? L / 2 : 0));
  const bonds = st().model.bonds;
  st().setBondOrder(bonds[0].id, 2);
  st().setBondOrder(bonds[2].id, 2);
  return c;
}

const orbitals = (st: () => EditorState) => orbitalsOf(st().relations);
const shapes = (st: () => EditorState) => orbitals(st).map((r) => r.shape);

/** `text` typed in the field opened over `aim`, Enter pressed: what it offered, what Enter did, and why not. */
function typed(store: { getState(): EditorState }, text: string, aim?: FieldAim) {
  store.getState().setQuickAdd({ at: { x: 9, y: 9 }, x: 10, y: 10, within: { width: 800, height: 600 }, typed: true, ...(aim ? { aim } : {}) });
  const onGroup = groupTyped(store, store.getState().quickAdd!);
  const read = fieldReadings(text, true, onGroup);
  const does = enterDoes(fieldRows(read.readings, false, read.group), 0, false, read.group);
  if (!read.refused && does === "group") onGroup.draw(read.group!);
  return { said: read.readings.map(readingSaid), does, why: read.refused?.why ?? null };
}

describe("an orbital typed in the field", () => {
  it("is known by its name, a hybrid's and a bond's among them, and by nothing else", () => {
    expect(["p orbital", "P orbitals", "s orbital", "sp3 orbital", "sp\u00b2 orbital", "sp lobe", "sigma orbital", "\u03c0 orbital", " pi-orbital "].map(orbitalNamed)).toEqual(["p", "p", "s", "sp3", "sp2", "sp", "sigma", "pi", "pi"]);
    // (P phosphorus, S sulfur, "pi" and "d orbital" are not one)
    expect(["p", "s", "P", "pi", "d orbital", "orbital", "sp4 orbital", "p orbital energy"].map(orbitalNamed)).toEqual(Array(8).fill(null));
  });

  it("with a double bond under the pointer: a p on each of its atoms, side by side, one step, the molecule as it was", () => {
    const { doc, store, st } = editor();
    const { a, b, bond } = ethene(st);
    const model = st().model;
    const undo = doc.history().undoDepth;
    expect(typed(store, "p orbital", { bond })).toEqual({ said: ["p orbital"], does: "group", why: null });
    expect(orbitals(st).map((r) => r.ends)).toEqual([[{ atom: a }], [{ atom: b }]]);
    expect(shapes(st)).toEqual([{ form: "p", way: 90 }, { form: "p", way: 90 }]);
    expect(st().quickAdd).toBeNull();
    // (the drawing itself: the same object, nothing of it touched)
    expect(st().model).toBe(model);
    expect(doc.history().undoDepth).toBe(undo + 1);
    doc.undo();
    expect(st().relations).toEqual([]);
    doc.redo();
    expect(orbitals(st)).toHaveLength(2);
  });

  it("goes on the atom under the pointer, or on every atom selected; a bond's on the bond", () => {
    const { store, st } = editor();
    const c = butadiene(st);
    typed(store, "sp2 orbital", { atom: c[0] });
    expect(orbitals(st).map((r) => r.ends[0])).toEqual([{ atom: c[0] }]);
    st().setSel({ atoms: new Set(c), bonds: new Set() });
    typed(store, "p orbital");
    expect(orbitals(st).slice(1).map((r) => r.ends[0])).toEqual(c.map((atom) => ({ atom })));
    // (side by side across the chain)
    expect(orbitals(st).slice(1).map((r) => r.shape!.way)).toEqual([90, 90, 90, 90]);
    const bond = st().model.bonds[0].id;
    st().setSel({ atoms: new Set(), bonds: new Set() });
    typed(store, "pi orbital", { bond });
    expect(orbitals(st)[5].ends).toEqual([{ bond }]);
  });

  it("a pi's filled lobe is the one up the page, whichever way its bond was drawn", () => {
    for (const to of [L, -L]) {
      const { store, st } = editor();
      const a = st().addAtom(0, 0, "C");
      st().addAtomBonded(a, to, 0);
      const bond = st().model.bonds[0].id;
      st().setBondOrder(bond, 2);
      typed(store, "pi orbital", { bond });
      const { layout } = drawingLayout(drawnOf(st()), { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
      const middle = (s: { curve?: { points: readonly { y: number }[] } }) => s.curve!.points.reduce((t, q) => t + q.y, 0) / s.curve!.points.length;
      const lobes = (layout.shapes ?? []).map((s) => ({ filled: !!s.fill, y: middle(s) }));
      expect(lobes).toHaveLength(2);
      expect(lobes.find((l) => l.filled)!.y).toBeGreaterThan(lobes.find((l) => !l.filled)!.y);
    }
  });

  it("at an empty point, with nothing selected, stands there free, selected; a bond's goes on no atom, and says so", () => {
    const { store, st } = editor();
    const { a } = ethene(st);
    expect(typed(store, "sigma orbital", { atom: a }).why).toBe("goes on a bond: point at one, or select it");
    expect(st().relations).toEqual([]);
    st().clearSel();
    expect(typed(store, "p orbital")).toMatchObject({ said: ["p orbital"], does: "group", why: null });
    expect(orbitals(st)).toMatchObject([{ ends: [], at: { x: 9, y: 9 }, shape: { form: "p", way: 90 } }]);
    expect([...st().selPushes]).toEqual([orbitals(st)[0].id]);
    typed(store, "pi orbital", { at: { x: -4, y: 2 } });
    expect(orbitals(st)[1]).toMatchObject({ ends: [], at: { x: -4, y: 2 }, shape: { form: "pi" } });
  });
});

describe("an orbital on the page", () => {
  const put = () => {
    const e = editor();
    const at = ethene(e.st);
    const [p, q] = e.st().addOrbitals("p", [{ atom: at.a }, { atom: at.b }]);
    return { ...e, ...at, p, q };
  };

  it("is turned, sized, swapped, coloured and made another kind, each one step undone alone", () => {
    const { doc, st, p } = put();
    const undo = doc.history().undoDepth;
    const now = () => orbitals(st).find((r) => r.id === p)!;
    st().updateOrbitals([p], { swapped: true });
    expect(now().shape).toEqual({ form: "p", way: 90, swapped: true });
    st().updateOrbitals([p], { size: 1.35 });
    st().updateOrbitals([p], { way: 45 });
    st().updateOrbitals([p], { color: "#317689", other: "#aa3344" });
    expect(now()).toMatchObject({ color: "#317689", shape: { form: "p", way: 45, size: 1.35, swapped: true, other: "#aa3344" } });
    st().updateOrbitals([p], { form: "sp3" });
    // (another kind: laid as Meno lays it, its size, phases and colours kept)
    expect(now().shape).toMatchObject({ form: "sp3", size: 1.35, swapped: true, other: "#aa3344" });
    expect(now().shape!.way).not.toBe(45);
    st().updateOrbitals([p], { form: "pi" });
    expect(now().shape!.form).toBe("sp3");
    expect(doc.history().undoDepth).toBe(undo + 5);
    for (let i = 0; i < 5; i++) doc.undo();
    expect(now()).toMatchObject({ shape: { form: "p", way: 90 } });
    expect(now().color).toBeUndefined();
    st().updateOrbitals([p], { way: 45 });
    st().updateOrbitals([p], { way: null });
    expect(now().shape).toEqual({ form: "p", way: 90 });
  });

  it("changed through one drag is one step, and let go by Escape as it was", () => {
    const { doc, st, p } = put();
    const undo = doc.history().undoDepth;
    for (const way of [80, 70, 60]) st().updateOrbitals([p], { way }, "g");
    expect(doc.history().undoDepth).toBe(undo + 1);
    st().dropOrbitalChange("g");
    expect(doc.history().undoDepth).toBe(undo);
    expect(shapes(st)[0]).toEqual({ form: "p", way: 90 });
  });

  it("goes with its atom deleted, and comes back with it; deleted alone, leaves the drawing as it was", () => {
    const { doc, st } = editor();
    const c = butadiene(st);
    const [p, q] = st().addOrbitals("p", [{ atom: c[0] }, { atom: c[1] }]);
    const model = st().model;
    st().removePush(p);
    expect(orbitals(st).map((r) => r.id)).toEqual([q]);
    expect(st().model).toBe(model);
    doc.undo();
    st().setSel({ atoms: new Set([c[0]]), bonds: new Set() });
    st().deleteSelection();
    expect(orbitals(st).map((r) => r.id)).toEqual([q]);
    doc.undo();
    expect(orbitals(st).map((r) => r.id)).toEqual([p, q]);
    st().removePush(p, q);
    expect(orbitals(st)).toEqual([]);
    doc.undo();
    expect(orbitals(st)).toHaveLength(2);
  });

  it("turns over with its drawing: side to side it stands as it stood, top to bottom its first phase is down", () => {
    const { st, a, b } = put();
    st().setSel({ atoms: new Set([a, b]), bonds: new Set() });
    st().turnSelectionOver("vertical");
    expect(shapes(st).map((s) => s!.way)).toEqual([90, 90]);
    st().turnSelectionOver("horizontal");
    expect(shapes(st).map((s) => s!.way)).toEqual([270, 270]);
  });

  it("is copied with its atoms, and is in the file saved, whole", () => {
    const { st, a, b, bond, p } = put();
    st().updateOrbitals([p], { swapped: true, size: 0.65, color: "#317689", other: "#aa3344" });
    st().addOrbitals("pi", [{ bond }]);
    const was = orbitals(st);
    const saved = readWorkspace(workspaceText(st()))!;
    expect(saved.drawn.relations).toEqual(was);
    const part = partToCopy(drawnOf(st()), { atoms: new Set([a]), bonds: new Set() }, null)!;
    expect(part.relations).toEqual([was[0]]);
    const whole = partToCopy(drawnOf(st()), { atoms: new Set([a, b]), bonds: new Set([bond]) }, null)!;
    expect(readRecord(recordText(whole))!.relations).toEqual(was);
  });

  it("is taken by a box that has all its lobes, by their middles", () => {
    const { store } = put();
    showOrbitals(store, [
      { id: 7, points: [{ x: 0, y: 1 }, { x: 0, y: -1 }] },
      { id: 8, points: [{ x: 5, y: 1 }, { x: 5, y: -1 }] },
    ]);
    const box = (x0: number, y0: number, x1: number, y1: number) => orbitalsIn(orbitalsShown(store), "box", [{ x: x0, y: y0 }, { x: x1, y: y1 }]);
    expect(box(-2, -2, 3, 2)).toEqual([7]);
    expect(box(-2, -2, 6, 2)).toEqual([7, 8]);
    expect(box(-2, 0, 6, 2)).toEqual([]);
  });
});

describe("a lone pair beside an H written in its atom's label", () => {
  /** The ways of `n` sp3 put on atom `on`, in order round it. */
  const pairs = (st: () => EditorState, on: number, n: number) => {
    for (let i = 0; i < n; i++) st().addOrbitals("sp3", [{ atom: on }]);
    return ways(st);
  };
  const ways = (st: () => EditorState) => shapes(st).map((s) => Math.round(s!.way!)).sort((p, q) => p - q);

  it("keeps off the H as off a bond: an alcohol's two over the OH, on the side its bond and its H leave free", () => {
    const { st } = editor();
    const c = st().addAtom(0, 0, "C");
    // (the bond comes in from lower left, at 210 degrees; OH reads on to the right: 0; between them, 210 degrees of room)
    const o = st().addAtomBonded(c, COS30 * L, L / 2);
    st().writeLabel([o], "O");
    expect(pairs(st, o, 2)).toEqual([70, 140]);
  });

  it("a secondary amine's one beside the H over its N, not on it", () => {
    const { st } = editor();
    const c = st().addAtom(0, 0, "C");
    const n = st().addAtomBonded(c, COS30 * L, L / 2);
    st().addAtomBonded(n, 2 * COS30 * L, 0);
    st().writeLabel([n], "N");
    // (its bonds at 210 and 330, its H straight up)
    expect(pairs(st, n, 1)).toEqual([30]);
  });

  it("is laid again where a turn over writes the H on the side the pair is turned to; one turned by hand is not", () => {
    const { st } = editor();
    const c = st().addAtom(0, 0, "C");
    // (OH under its carbon: read to the right before and after)
    const o = st().addAtomBonded(c, 0, -L);
    st().writeLabel([o], "O");
    expect(pairs(st, o, 2)).toEqual([180, 270]);
    st().turnOver(new Set([c, o]), "vertical");
    expect(ways(st)).toEqual([180, 270]);
    const left = orbitals(st).find((r) => Math.round(r.shape!.way!) === 180)!;
    st().updateOrbitals([left.id], { way: 200 });
    st().turnOver(new Set([c, o]), "vertical");
    expect(ways(st)).toEqual([270, 340]);
  });
});

describe("an orbital's colours", () => {
  it("fill its two phases, whichever is filled now; its lines stay the bonds'", () => {
    const { st } = editor();
    const { a } = ethene(st);
    const [p] = st().addOrbitals("p", [{ atom: a }]);
    const fills = () => {
      const r = orbitals(st).find((x) => x.id === p)!;
      return [lobeFill(r, { first: true }), lobeFill(r, { first: false })];
    };
    expect(fills()).toEqual([ORBITAL_SHADE, null]);
    st().updateOrbitals([p], { color: "#b2d9e4" });
    expect(fills()).toEqual(["#b2d9e4", null]);
    st().updateOrbitals([p], { other: "#f0e442" });
    expect(fills()).toEqual(["#b2d9e4", "#f0e442"]);
    st().updateOrbitals([p], { swapped: true });
    expect(fills()).toEqual(["#f0e442", "#b2d9e4"]);
    const { layout } = drawingLayout(drawnOf(st()), { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    expect((layout.shapes ?? []).map((s) => s.curve!.color)).toEqual(["#000000", "#000000"]);
  });
});

describe("orbitals in a picture", () => {
  const plain = { aromaticEnabled: false, aromaticRings: {} };
  const phase = (st: () => EditorState) => {
    const { layout } = drawingLayout(drawnOf(st()), plain, ACS_1996);
    // (each lobe: how high its middle stands, and what it is filled with)
    return (layout.shapes ?? []).map((s) => {
      const ys = s.curve!.points.map((p) => p.y);
      return { up: (Math.min(...ys) + Math.max(...ys)) / 2 > L / 4, x: Math.round(s.curve!.points[0].x / (COS30 * L)), fill: s.fill?.color ?? null, tall: Math.max(...ys) - Math.min(...ys) };
    });
  };

  // Butadiene's frontier orbitals as every textbook draws them: the HOMO's four p's + + - -, the LUMO's + - - +, both largest at the ends.
  it.each([
    ["the HOMO", [false, false, true, true]],
    ["the LUMO", [false, true, true, false]],
  ])("butadiene, %s: which lobes are filled above the chain, the end ones larger", (_, swapped) => {
    const { st } = editor();
    const c = butadiene(st);
    const ids = st().addOrbitals("p", c.map((atom) => ({ atom })));
    st().updateOrbitals(ids.filter((_id, i) => swapped[i]), { swapped: true });
    st().updateOrbitals([ids[1], ids[2]], { size: 0.65 });
    const lobes = phase(st);
    expect(lobes).toHaveLength(8);
    const above = lobes.filter((l) => l.up).sort((a, b) => a.x - b.x);
    const below = lobes.filter((l) => !l.up).sort((a, b) => a.x - b.x);
    expect(above.map((l) => l.x)).toEqual([0, 1, 2, 3]);
    expect(above.map((l) => l.fill === ORBITAL_SHADE)).toEqual(swapped.map((s) => !s));
    expect(below.map((l) => l.fill === ORBITAL_SHADE)).toEqual(swapped);
    // (every lobe not filled is open, not white)
    expect(lobes.filter((l) => l.fill === null)).toHaveLength(4);
    expect(above[1].tall / above[0].tall).toBeCloseTo(0.65, 6);
  });

  it("are written in it as curves, in the drawing's ink, inside its edges, under the drawing", () => {
    const { st } = editor();
    const { a, b } = ethene(st);
    st().addOrbitals("p", [{ atom: a }, { atom: b }]);
    const without = drawingSvg({ ...drawnOf(st()), relations: [] }, plain, ACS_1996);
    const svg = drawingSvg(drawnOf(st()), plain, ACS_1996);
    const height = (s: string) => Number(/viewBox="[-\d.e]+ [-\d.e]+ [-\d.e]+ ([-\d.e]+)"/.exec(s)![1]);
    // (each lobe 0.86 of a bond either way)
    expect(height(svg) - height(without)).toBeGreaterThan(1.4 * L);
    expect(svg.split(ORBITAL_SHADE)).toHaveLength(3);
    expect(svg.indexOf(ORBITAL_SHADE)).toBeGreaterThan(0);
    // (each lobe's line one closed curve, before the bonds)
    const lines = [...svg.matchAll(/<path d="M[^"]*C[^"]*Z" fill="none" stroke="#000000"/g)];
    expect(lines).toHaveLength(4);
    expect(lines[3].index).toBeLessThan(svg.indexOf("<line"));
    // (and the metafile Office takes: a Bezier curve for each lobe's line, a filled shape for each filled one)
    const records = (relations: EditorState["relations"]) => {
      const { layout, opts } = drawingLayout({ ...drawnOf(st()), relations: [...relations] }, plain, ACS_1996);
      const types = emfRecords(layoutEmf(layout, opts).emf)!.map((r) => r.type);
      return { curves: types.filter((t) => t === 2).length, filled: types.filter((t) => t === 3).length };
    };
    const bare = records([]);
    expect(records(st().relations)).toEqual({ curves: bare.curves + 4, filled: bare.filled + 2 });
  });
});
