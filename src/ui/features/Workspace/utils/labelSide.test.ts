// The side an atom's label runs to, set from the atom's menu (docs/EDITOR-2D.md, *Labels*): offered where the label has something
// to place; set on every atom picked as one step; kept through a copy, a save and its opening, Clean-up and a Haworth ring's labels.
import { describe, expect, it } from "vitest";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument, relayout } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "../chem/cleanUp";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { seenPlaces } from "../projections/chair";
import { haworthDrawing } from "../projections/haworth";
import { haworthLabelsStepped } from "../projections/haworthLabels";
import { readDrawn } from "./copyPaste";
import { labelSidesOf } from "./labelSide";
import { marksAtOf, middleOf, turned, turnedBy } from "./selection";
import { buildTextLabels } from "../../../../lib/chem/layout2d";
import { layoutAtomOf, layoutBonds } from "../layoutOptions";
import { labelBoxes } from "./freePlace";
import { drawnStructureBox } from "./tiedCaptions";
import { labelsDrawn } from "../chem/engineLayout";

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const L = 1.5;
const atom = (id: number, el: string, x: number, y: number, more: Partial<Model["atoms"][number]> = {}) =>
  ({ id, el, x, y, r: 0.9, ...more }) as Model["atoms"][number];
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 }) as Model["bonds"][number];

/** A propane chain with a label on each end and one on its middle: OH (1), a group (3), and Cl on the middle carbon's side. */
function chain(end = "OMe"): Model {
  return {
    atoms: [
      atom(1, "O", 0, 0),
      atom(2, "C", L * 0.866, L / 2),
      atom(3, "C", 2 * L * 0.866, 0),
      atom(4, end, 3 * L * 0.866, L / 2),
      atom(5, "Cl", L * 0.866, L * 1.5),
    ],
    bonds: [bond(101, 1, 2), bond(102, 2, 3), bond(103, 3, 4), bond(104, 2, 5)],
  };
}

function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

describe("the sides an atom's label is offered", () => {
  it("an OH: every side but the one its bond goes to; an OMe: the side away from its bond; Cl and a bare carbon: none", () => {
    const m = chain();
    expect(labelSidesOf(m, 1, opts)).toEqual(["left", "above", "below"]);
    expect(labelSidesOf(m, 4, opts)).toEqual(["right"]);
    expect(labelSidesOf(m, 5, opts)).toBeNull();
    expect(labelSidesOf(m, 2, opts)).toBeNull();
  });

  it("offered the same whichever side is set", () => {
    const m = chain();
    const set = { ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, labelSide: "above" as const } : a)) };
    expect(labelSidesOf(set, 1, opts)).toEqual(labelSidesOf(m, 1, opts));
  });
});

describe("a label's side set", () => {
  it("on two atoms picked, in one pass, as one step named for it; undone, as it was; Automatic gives it back", () => {
    const { doc, store } = canvas(chain("N"));
    store.getState().setLabelSides([1, 4], "above");
    const sides = () => store.getState().model.atoms.filter((a) => a.id === 1 || a.id === 4).map((a) => a.labelSide);
    expect(sides()).toEqual(["above", "above"]);
    expect(doc.history().undoLabel).toBe("label side");
    doc.undo();
    expect(sides()).toEqual([undefined, undefined]);
    doc.redo();
    expect(sides()).toEqual(["above", "above"]);
    store.getState().setLabelSides([1], null);
    expect(sides()).toEqual([undefined, "above"]);
  });

  it("refused on an atom whose bond lies on that side - the others picked with it set", () => {
    const { doc, store } = canvas(chain());
    const depth = doc.history().undoDepth;
    store.getState().setLabelSides([4], "left");
    expect(store.getState().model.atoms.find((a) => a.id === 4)!.labelSide).toBeUndefined();
    expect(doc.history().undoDepth).toBe(depth);
    store.getState().setLabelSides([1, 4], "left");
    expect(store.getState().model.atoms.filter((a) => a.id === 1 || a.id === 4).map((a) => a.labelSide)).toEqual(["left", undefined]);
  });

  it("is kept through a copy, and a save and its opening; a side that is none is left out", () => {
    const m = chain();
    const set = { ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, labelSide: "below" as const } : a.id === 4 ? { ...a, labelSide: "sideways" as never } : a)) };
    const read = readDrawn(JSON.parse(JSON.stringify(set)))!;
    expect(read.atoms.find((a) => a.id === 1)?.labelSide).toBe("below");
    expect(read.atoms.find((a) => a.id === 4)).not.toHaveProperty("labelSide");
  });

  it("is kept by a new layout of the structure, where the way it was put to read is not", () => {
    const doc = createWorkspaceDocument();
    const m = chain();
    const d = { ...doc.getState(), model: { ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, labelSide: "right" as const, reads: "left" as const } : a)) } };
    const next = relayout(d, { atoms: [{ id: 1, x: 0.1, y: 0 }], bonds: [] });
    const o = next.model.atoms.find((a) => a.id === 1)!;
    expect(o.labelSide).toBe("right");
    expect(o.reads).toBeUndefined();
  });

  it("is kept by Clean-up where its new drawing leaves the side free, else let go in Clean-up's step", async () => {
    const m = chain();
    const { store } = canvas({ ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, labelSide: "above" as const } : a.id === 4 ? { ...a, labelSide: "right" as const } : a)) });
    await cleanUp(store);
    const after = store.getState().model;
    const by = new Map(after.atoms.map((a) => [a.id, a.labelSide]));
    expect(by.get(1)).toBe(labelSidesOf(after, 1, opts)?.includes("above") ? "above" : undefined);
    expect(by.get(4)).toBe(labelSidesOf(after, 4, opts)?.includes("right") ? "right" : undefined);
  });

  it("is left as set by a Haworth ring's labels: none read for it", () => {
    const d = haworthDrawing({ at: { x: 0, y: 0 }, size: 6, firstId: 1, firstBondId: 1 });
    const atoms = [...d.atoms];
    const bonds = [...d.bonds];
    ([[2, 50], [3, 51]] as const).forEach(([k, id]) => {
      const p = seenPlaces(d, k).find((q) => q.free.kind === "up")!;
      atoms.push(atom(id, "O", p.place.x, p.place.y));
      bonds.push(bond(200 + id, d.atoms[k].id, id));
    });
    const plain = { atoms, bonds } as Model;
    const set = { ...plain, atoms: plain.atoms.map((a) => (a.id === 50 ? { ...a, labelSide: "right" as const } : a)) };
    const steps = haworthLabelsStepped(set, opts);
    expect(steps.find((s) => s.id === 50)?.reads ?? null).toBeNull();
  });
});

describe("a label's side set, with its structure turned or turned over", () => {
  /** Methanol drawn at a right end: the C, then the O to its right, its label set as asked; every atom selected. */
  function methanol(side?: Model["atoms"][number]["labelSide"], el = "O") {
    const { doc, store } = canvas({ atoms: [atom(1, "C", 0, 0), atom(2, el, L, 0, side ? { labelSide: side } : {})], bonds: [bond(101, 1, 2)] });
    store.getState().setSel({ atoms: new Set([1, 2]), bonds: new Set([101]) });
    return { doc, store };
  }
  type Store = ReturnType<typeof canvas>["store"];
  const label = (store: Store) => {
    const m = store.getState().model;
    const index = new Map(m.atoms.map((a, i) => [a.id, i]));
    const t = buildTextLabels(m.atoms.map((a) => layoutAtomOf(a)), opts, layoutBonds(m.bonds, index)).find((x) => x.atom === index.get(2) && !x.beside)!;
    return { side: m.atoms.find((a) => a.id === 2)!.labelSide, text: t.text, stack: t.stack };
  };
  /** The selection turned as its handle turns it: frame by frame to `degrees` (anticlockwise), one gesture. */
  const turn = (store: Store, degrees: number) => {
    const st = store.getState();
    const about = middleOf(st.model, st.sel.atoms)!;
    const from = st.model.atoms.filter((a) => st.sel.atoms.has(a.id)).map((a) => ({ id: a.id, x: a.x, y: a.y }));
    const model0 = st.model;
    for (const k of [0.5, 1]) {
      const angle = (k * degrees * Math.PI) / 180;
      const markAts = marksAtOf(model0, st.sel.atoms, turnedBy(angle));
      store.getState().moveAtoms(turned(from, about, angle), "turn-test", markAts ? { markAts } : undefined);
    }
  };

  it("an OH set right, turned over left to right: left, HO; turned by 180 degrees: the same", () => {
    const a = methanol("right");
    expect(label(a.store)).toMatchObject({ side: "right", text: "OH" });
    a.store.getState().turnSelectionOver("vertical");
    expect(label(a.store)).toMatchObject({ side: "left", text: "HO" });
    const b = methanol("right");
    turn(b.store, 180);
    expect(label(b.store)).toMatchObject({ side: "left", text: "HO" });
  });

  it("turned a quarter clockwise: below, the H under the O; turned 30 degrees: as it was; 45: as it was", () => {
    const a = methanol("right");
    turn(a.store, -90);
    expect(label(a.store)).toMatchObject({ side: "below", stack: "below" });
    const b = methanol("right");
    turn(b.store, 30);
    expect(label(b.store).side).toBe("right");
    const c = methanol("right");
    turn(c.store, 45);
    expect(label(c.store).side).toBe("right");
  });

  it("set above, turned over top to bottom: below", () => {
    const { store } = methanol("above");
    store.getState().turnSelectionOver("horizontal");
    expect(label(store)).toMatchObject({ side: "below", stack: "below" });
  });

  it("an OMe set right, turned over left to right: left, MeO; a quarter turned: right as it was, its group with no line of its own", () => {
    const a = methanol("right", "OMe");
    expect(label(a.store)).toMatchObject({ side: "right", text: "OMe" });
    a.store.getState().turnSelectionOver("vertical");
    expect(label(a.store)).toMatchObject({ side: "left", text: "MeO" });
    const b = methanol("right", "OMe");
    turn(b.store, 90);
    expect(label(b.store).side).toBe("right");
  });

  /** An N at the origin, its label `el`, on two carbons at `ways` (degrees, y up): a ring's atom, its side set; all of it selected. */
  function between(el: string, side: Model["atoms"][number]["labelSide"], ways: readonly [number, number]) {
    const at = ways.map((d) => ({ x: L * Math.cos((d * Math.PI) / 180), y: L * Math.sin((d * Math.PI) / 180) }));
    const { doc, store } = canvas({ atoms: [atom(1, "C", at[0].x, at[0].y), atom(2, el, 0, 0, { labelSide: side }), atom(3, "C", at[1].x, at[1].y)], bonds: [bond(101, 1, 2), bond(102, 2, 3)] });
    store.getState().setSel({ atoms: new Set([1, 2, 3]), bonds: new Set([101, 102]) });
    return { doc, store };
  }

  it("an NBoc set above, its bonds at 216 and 324 degrees, turned a quarter clockwise: right, NBoc; anticlockwise: left, BocN; back again: above", () => {
    // (above, 90 degrees, goes to 0: right. The bonds to 126 and 234, 54 from left, 126 from right: right free. Anticlockwise its mirror image)
    const a = between("NBoc", "above", [216, 324]);
    expect(label(a.store)).toMatchObject({ side: "above", text: "NBoc", stack: "above" });
    turn(a.store, -90);
    expect(label(a.store)).toEqual({ side: "right", text: "NBoc", stack: undefined });
    turn(a.store, 90);
    expect(label(a.store)).toMatchObject({ side: "above", stack: "above" });
    const b = between("NBoc", "above", [216, 324]);
    turn(b.store, 90);
    expect(label(b.store)).toEqual({ side: "left", text: "BocN", stack: undefined });
  });

  it("an NMe set above, turned over top to bottom: below, one step; left to right: above still", () => {
    const { doc, store } = between("NMe", "above", [216, 324]);
    store.getState().turnSelectionOver("horizontal");
    expect(label(store)).toMatchObject({ side: "below", text: "NMe", stack: "below" });
    doc.undo();
    expect(label(store)).toMatchObject({ side: "above", stack: "above" });
    store.getState().turnSelectionOver("vertical");
    expect(label(store)).toMatchObject({ side: "above", stack: "above" });
  });

  it("undone, its places and its side as they were, the turn one step; a label with no side set gets none", () => {
    const { doc, store } = methanol("right");
    const before = store.getState().model.atoms.map((a) => ({ ...a }));
    turn(store, 180);
    doc.undo();
    expect(store.getState().model.atoms).toEqual(before);
    const plain = methanol();
    plain.store.getState().turnSelectionOver("vertical");
    turn(plain.store, 90);
    expect(plain.store.getState().model.atoms.some((a) => "labelSide" in a)).toBe(false);
  });
});

describe("a group's label set to a line over its atom, NMOM", () => {
  // (a five-ring, regular, its N at the top: the angle inside 108 degrees, so the N's bonds at 216 and 324)
  const R = L / (2 * Math.sin(Math.PI / 5));
  const ring = (el: string, more: Partial<Model["atoms"][number]> = {}): Model => ({
    atoms: Array.from({ length: 5 }, (_, k) => atom(k + 1, k ? "C" : el, R * Math.cos(Math.PI / 2 - (2 * Math.PI * k) / 5), R * Math.sin(Math.PI / 2 - (2 * Math.PI * k) / 5), k ? {} : more)),
    bonds: Array.from({ length: 5 }, (_, k) => bond(101 + k, k + 1, ((k + 1) % 5) + 1)),
  });
  const sideOf = (m: Model) => m.atoms.find((a) => a.id === 1)?.labelSide;

  it("offered above and below, set in one step, and let go with the bond that comes to stand there, in that bond's step", () => {
    const { doc, store } = canvas(ring("NMOM"));
    expect(labelSidesOf(store.getState().model, 1, opts)).toEqual(["above", "below"]);
    store.getState().setLabelSides([1], "above");
    expect(sideOf(store.getState().model)).toBe("above");
    store.getState().addAtomBonded(1, 0, R + L, "C", 1);
    expect(sideOf(store.getState().model)).toBeUndefined();
    doc.undo();
    expect(sideOf(store.getState().model)).toBe("above");
  });

  it("kept through a save and its opening", () => {
    expect(sideOf(readDrawn(JSON.parse(JSON.stringify(ring("NMOM", { labelSide: "above" }))))!)).toBe("above");
  });

  it("kept by Clean-up with the labels kept, where its drawing leaves that side free; the side its drawing closes let go; as an NH's is", async () => {
    // (Clean-up by itself writes an N-MOM as an N and its MOM: no such label is left to have a side)
    for (const el of ["N", "NMOM"]) {
      for (const side of ["above", "below"] as const) {
        const { store } = canvas(ring(el, { labelSide: side }));
        await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, labels: "kept" });
        const after = store.getState().model;
        expect(after.atoms.find((a) => a.id === 1)?.el).toBe(el);
        expect([el, side, sideOf(after)]).toEqual([el, side, labelSidesOf(after, 1, opts)?.includes(side) ? side : undefined]);
        // (at least one of the two is kept: the ring's two bonds, 108 degrees apart, never close both)
        if (side === "above") expect([el, sideOf(after)]).toEqual([el, "above"]);
      }
    }
  });

  it("measured as drawn: its box a line over the N or a line under it", () => {
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    const [up, down] = (["above", "below"] as const).map((side) => labelBoxes(ring("NMOM", { labelSide: side }), style)[0]);
    // (the N is at the ring's top, at R: as far over it as under it)
    expect(up.y1 - R).toBeGreaterThan(R - up.y0 + 0.5);
    expect(R - down.y0).toBeGreaterThan(down.y1 - R + 0.5);
  });
});

describe("a label's side set, let go where it can no longer be drawn", () => {
  /** An NH2 on a carbon to its left, set right; and a methyl's carbon straight below the N, to be moved. */
  function amine(more: Model["atoms"] = [], bonds: Model["bonds"] = []) {
    return canvas({ atoms: [atom(1, "C", 0, 0), atom(2, "N", L, 0, { labelSide: "right" }), ...more], bonds: [bond(101, 1, 2), ...bonds] });
  }
  const sideOf = (store: ReturnType<typeof canvas>["store"], id = 2) => store.getState().model.atoms.find((a) => a.id === id)!.labelSide;

  it("retyped to a label that cannot take it - OH set above to OMe - let go in the label's own step, undone back; OMe set right typed C: a CH3 written out, its side kept", () => {
    const { doc, store } = canvas({ atoms: [atom(1, "C", 0, 0), atom(2, "O", L, 0, { labelSide: "above" })], bonds: [bond(101, 1, 2)] });
    store.getState().beginLabelEdit(2);
    store.getState().setLabelEditValue("OMe");
    store.getState().commitLabelEdit();
    expect(store.getState().model.atoms.find((a) => a.id === 2)!.el).toBe("OMe");
    expect(sideOf(store)).toBeUndefined();
    doc.undo();
    expect(store.getState().model.atoms.find((a) => a.id === 2)).toMatchObject({ el: "O", labelSide: "above" });
    const g = canvas({ atoms: [atom(1, "C", 0, 0), atom(2, "OMe", L, 0, { labelSide: "right" })], bonds: [bond(101, 1, 2)] });
    g.store.getState().beginLabelEdit(2);
    g.store.getState().setLabelEditValue("C");
    g.store.getState().commitLabelEdit();
    expect(g.store.getState().model.atoms.find((a) => a.id === 2)).toMatchObject({ el: "C", shown: true, labelSide: "right" });
  });

  it("a bond added on its side lets it go, in that bond's step", () => {
    const { doc, store } = amine();
    store.getState().addAtomBonded(2, 2 * L, 0, "C", 1);
    expect(sideOf(store)).toBeUndefined();
    doc.undo();
    expect(sideOf(store)).toBe("right");
  });

  it("an atom dragged so that its bond comes onto the side: kept while the drag goes on, let go at the drop, one step with it", () => {
    const { doc, store } = amine([atom(3, "C", L, -L)], [bond(102, 2, 3)]);
    expect(sideOf(store)).toBe("right");
    store.getState().moveAtoms([{ id: 3, x: 1.5 * L, y: -0.5 * L }], "drag-test");
    store.getState().moveAtoms([{ id: 3, x: 2 * L, y: 0 }], "drag-test");
    expect(sideOf(store)).toBe("right");
    store.getState().settleMove("drag-test", [3]);
    expect(sideOf(store)).toBeUndefined();
    doc.undo();
    expect(sideOf(store)).toBe("right");
    expect(store.getState().model.atoms.find((a) => a.id === 3)).toMatchObject({ x: L, y: -L });
    // (turned together with a molecule in 3D: the same)
    store.getState().turnMolecules3d([], "turn-test", [{ id: 3, x: 2 * L, y: 0 }]);
    expect(sideOf(store)).toBe("right");
    store.getState().settleTurn3d("turn-test", [3]);
    expect(sideOf(store)).toBeUndefined();
    doc.undo();
    expect(sideOf(store)).toBe("right");
    // (a lone atom's drag: one move at the drop)
    store.getState().moveAtom(3, 2 * L, 0);
    expect(sideOf(store)).toBeUndefined();
  });
});

describe("what measures a label, by its side set", () => {
  /** An O on a bond straight down, set left (HO) or not (OH). */
  const upright = (side?: "left"): Model => ({ atoms: [atom(1, "O", 0, 0, side ? { labelSide: side } : {}), atom(2, "C", 0, -L)], bonds: [bond(101, 1, 2)] });
  const style = styleOf(DEFAULT_STYLE_CHOICE);

  it("the boxes things are placed clear of, the box words tied to it are kept against, and Clean-up's label boxes: reaching left for HO", () => {
    const leftOf = (boxes: { x0: number }[]) => Math.min(...boxes.map((b) => b.x0));
    expect(leftOf(labelBoxes(upright("left"), style))).toBeLessThan(leftOf(labelBoxes(upright(), style)) - 0.1);
    expect(drawnStructureBox(upright("left"), new Set([1, 2]))!.x0).toBeLessThan(drawnStructureBox(upright(), new Set([1, 2]))!.x0 - 0.1);
    const drawn = (m: Model) => labelsDrawn(m, [1, 2], style)([0, 0], [0, -1]).get(0)!;
    expect(drawn(upright("left")).x0).toBeLessThan(drawn(upright()).x0 - 0.05);
  });
});
