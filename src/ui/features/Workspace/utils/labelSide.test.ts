// The side an atom's label runs to, set from the atom's menu (docs/EDITOR-2D.md, *Labels*): offered where the label has something
// to place; set on every atom picked as one step; kept through a copy, a save and its opening, Clean-up and a Haworth ring's labels.
import { describe, expect, it } from "vitest";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument, relayout } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "../chem/cleanUp";
import { seenPlaces } from "../projections/chair";
import { haworthDrawing } from "../projections/haworth";
import { haworthLabelsStepped } from "../projections/haworthLabels";
import { readDrawn } from "./copyPaste";
import { labelSidesOf } from "./labelSide";
import { marksAtOf, middleOf, turned, turnedBy } from "./selection";
import { buildTextLabels } from "../../../../lib/chem/layout2d";
import { layoutAtomOf, layoutBonds } from "../layoutOptions";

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
  it("an OH: left, right, above and below; a group: left and right; Cl and a bare carbon: none", () => {
    const m = chain();
    expect(labelSidesOf(m, 1, opts)).toEqual(["left", "right", "above", "below"]);
    expect(labelSidesOf(m, 4, opts)).toEqual(["left", "right"]);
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
  it("on two atoms picked, as one step named for it; undone, as it was; Automatic gives it back", () => {
    const { doc, store } = canvas(chain());
    store.getState().setLabelSides([1, 4], "left");
    const sides = () => store.getState().model.atoms.filter((a) => a.id === 1 || a.id === 4).map((a) => a.labelSide);
    expect(sides()).toEqual(["left", "left"]);
    doc.undo();
    expect(sides()).toEqual([undefined, undefined]);
    doc.redo();
    expect(sides()).toEqual(["left", "left"]);
    store.getState().setLabelSides([1], null);
    expect(sides()).toEqual([undefined, "left"]);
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

  it("is kept by Clean-up", async () => {
    const m = chain();
    const { store } = canvas({ ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, labelSide: "above" as const } : a.id === 4 ? { ...a, labelSide: "right" as const } : a)) });
    await cleanUp(store);
    const by = new Map(store.getState().model.atoms.map((a) => [a.id, a.labelSide]));
    expect(by.get(1)).toBe("above");
    expect(by.get(4)).toBe("right");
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

  it("an OMe set right, turned over left to right: left, MeO; a quarter turned: right as it was, a group's label has no H to stack", () => {
    const a = methanol("right", "OMe");
    expect(label(a.store)).toMatchObject({ side: "right", text: "OMe" });
    a.store.getState().turnSelectionOver("vertical");
    expect(label(a.store)).toMatchObject({ side: "left", text: "MeO" });
    const b = methanol("right", "OMe");
    turn(b.store, 90);
    expect(label(b.store).side).toBe("right");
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
