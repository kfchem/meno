import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { labelBegunOn, labelBegunOnSelection } from "../utils/labelTyping";

// A letter typed goes to the atom under the pointer when it is not among those selected, and to a whole structure's atom
// alone; several atoms picked take it together, the pointer on one of them or on the page; whole structures selected and the
// pointer on no atom take none (docs/EDITOR-2D.md, *Labels typed in place*).

const at = (id: number, x: number, y = 0) => ({ id, x, y });

describe("where a letter typed begins a label", () => {
  it("on the atom under the pointer when it is not among those selected - one selected or several", () => {
    expect(labelBegunOn([at(1, 0)], 7, { x: 9, y: 9 }, 1, false)).toEqual({ id: 7 });
    expect(labelBegunOn([at(1, 0), at(2, 3)], 9, { x: 9, y: 9 }, 1, false)).toEqual({ id: 9 });
    expect(labelBegunOn([at(1, 0), at(2, 3)], 9, { x: 9, y: 9 }, 1, true)).toEqual({ id: 9 });
  });
  it("on the one atom selected with the pointer on no atom", () => {
    expect(labelBegunOn([at(1, 0)], null, { x: 9, y: 9 }, 1, false)).toEqual({ id: 1 });
  });
  it("on every atom picked, the pointer on one of them or on the page - the caret on the one nearest the pointer", () => {
    expect(labelBegunOn([at(1, 0), at(2, 3), at(3, 6)], 2, { x: 3, y: 0 }, 1, false)).toEqual({ id: 2, atoms: [1, 2, 3] });
    expect(labelBegunOn([at(1, 0), at(2, 3), at(3, 6)], null, { x: 5.6, y: 0 }, 1)).toEqual({ id: 3, atoms: [1, 2, 3] });
    // (the pointer's place not known: the one chosen first)
    expect(labelBegunOn([at(1, 0), at(2, 3)], null, null, 2)).toEqual({ id: 2, atoms: [1, 2] });
  });
  it("with whole structures selected, on the atom under the pointer alone - on nobody with the pointer on none", () => {
    expect(labelBegunOn([at(1, 0), at(2, 3), at(3, 6)], 2, { x: 3, y: 0 }, 1, true)).toEqual({ id: 2 });
    expect(labelBegunOn([at(1, 0), at(2, 3), at(3, 6)], null, { x: 3, y: 0 }, 1, true)).toBeNull();
  });
  it("with no atom selected, on the atom under the pointer, as before - and nowhere with none", () => {
    expect(labelBegunOn([], 4, { x: 0, y: 0 }, null)).toEqual({ id: 4 });
    expect(labelBegunOn([], null, { x: 0, y: 0 }, null)).toBeNull();
  });
});

describe("a letter typed with a selection on the page", () => {
  const drawn = () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    return { doc, store, st: () => store.getState() };
  };
  const ethanol = (st: () => ReturnType<ReturnType<typeof createEditorStore>["getState"]>) => {
    const a = st().addAtom(0, 0, "C");
    const b = st().addAtom(1.5, 0.9, "C");
    const c = st().addAtom(3, 0, "O");
    st().addBond(a, b);
    st().addBond(b, c);
    return [a, b, c] as const;
  };

  it("all of a molecule selected and the pointer on no atom: no label begun, nothing changed", () => {
    const { doc, st } = drawn();
    const [a, b, c] = ethanol(st);
    st().selectAll();
    expect([...st().sel.atoms].sort()).toEqual([a, b, c].sort());
    const was = doc.getState().model;
    expect(labelBegunOnSelection(st(), null, { x: 9, y: 9 })).toBeNull();
    expect(doc.getState().model).toBe(was);
    expect(st().labelEdit.active).toBe(false);
  });

  it("all of a molecule selected and the pointer on one of its atoms: that atom alone", () => {
    const { st } = drawn();
    const [, b] = ethanol(st);
    st().selectAll();
    expect(labelBegunOnSelection(st(), b, { x: 1.5, y: 0.9 })).toEqual({ id: b });
  });

  it("all of a molecule selected but the H on a wedge of it: the molecule is whole, and no label begun", () => {
    const { doc, st } = drawn();
    const [a, b, c] = ethanol(st);
    const h = st().addAtom(1.5, 2.4, "H");
    st().addBond(b, h);
    const wedge = doc.getState().model.bonds.find((x) => x.b === h)!;
    doc.edit("wedge", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((x) => (x.id === wedge.id ? { ...x, stereo: "up" as const } : x)) } }));
    st().setSel({ atoms: new Set([a, b, c]), bonds: new Set(st().model.bonds.filter((x) => x.id !== wedge.id).map((x) => x.id)) });
    expect(st().model.bonds).toHaveLength(3);
    expect(labelBegunOnSelection(st(), null, { x: 9, y: 9 })).toBeNull();
  });

  it("part of a molecule selected and the pointer on no atom: every atom selected", () => {
    const { st } = drawn();
    const [a, b] = ethanol(st);
    st().setSel({ atoms: new Set([a, b]), bonds: new Set() });
    expect(labelBegunOnSelection(st(), null, { x: 0, y: 0 })).toEqual({ id: a, atoms: [a, b] });
  });

  it("one atom selected and the pointer on another: that other takes it, kept as one undo step, the selection kept", () => {
    const { doc, st } = drawn();
    const [a, , c] = ethanol(st);
    st().setSel({ atoms: new Set([a]), bonds: new Set() });
    const on = labelBegunOnSelection(st(), c, { x: 3, y: 0 });
    expect(on).toEqual({ id: c });
    const depth = doc.history().undoDepth;
    st().beginLabelEdit(on!.id, "N");
    st().setLabelEditValue("N");
    st().commitLabelEdit("N", true);
    expect(st().model.atoms.map((x) => x.el)).toEqual(["C", "C", "N"]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect([...st().sel.atoms]).toEqual([a]);
  });

  it("two lone atoms both selected - each a whole structure - and the pointer on no atom: nobody", () => {
    const { st } = drawn();
    const a = st().addAtom(0, 0, "C");
    const b = st().addAtom(5, 0, "C");
    st().setSel({ atoms: new Set([a, b]), bonds: new Set() });
    expect(labelBegunOnSelection(st(), null, { x: 0, y: 0 })).toBeNull();
  });

  it("a lone atom selected by itself is one atom: it takes the letter", () => {
    const { st } = drawn();
    const a = st().addAtom(0, 0, "C");
    st().setSel({ atoms: new Set([a]), bonds: new Set() });
    expect(labelBegunOnSelection(st(), null, { x: 9, y: 9 })).toEqual({ id: a });
  });
});

describe("a letter typed and kept: written on exactly the atoms it was begun on", () => {
  type Keep = "enter" | "press" | "escape";
  const page = () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    // (a chain of `n` carbons, from x0 along the page)
    const chain = (n: number, x0 = 0) => {
      const ids = Array.from({ length: n }, (_, i) => st().addAtom(x0 + i * 1.3, i % 2 ? 0.75 : 0, "C"));
      for (let i = 1; i < n; i++) st().addBond(ids[i - 1], ids[i]);
      return ids;
    };
    // (the letter typed with the pointer on `hovered` - or on no atom - typed on to `label`, then kept or let go)
    const typed = (hovered: number | null, letter: string, label: string, keep: Keep) => {
      const on = labelBegunOnSelection(st(), hovered, null);
      if (!on) return null;
      st().beginLabelEdit(on.id, letter, on.atoms ? { atoms: on.atoms } : undefined);
      st().setLabelEditValue(label);
      if (keep === "enter") st().commitLabelEdit(label, true);
      else if (keep === "press") st().commitLabelEdit();
      else st().cancelLabelEdit();
      return on;
    };
    const els = () => st().model.atoms.map((x) => x.el);
    return { doc, st, chain, typed, els };
  };

  for (const keep of ["enter", "press"] as const) {
    it(`a whole hexane selected, the pointer on its third atom: that atom alone, one undo step (kept by ${keep === "enter" ? "Enter" : "a press elsewhere"})`, () => {
      const { doc, st, chain, typed, els } = page();
      const h = chain(6);
      st().selectStructure(h[2]);
      expect(st().sel.atoms.size).toBe(6);
      const depth = doc.history().undoDepth;
      typed(h[2], "n", "N", keep);
      expect(els()).toEqual(["C", "C", "N", "C", "C", "C"]);
      expect(doc.history().undoDepth).toBe(depth + 1);
      expect(st().sel.atoms.size).toBe(6);
      doc.undo();
      expect(els()).toEqual(["C", "C", "C", "C", "C", "C"]);
    });
  }

  it("two atoms picked and the pointer on the page: both", () => {
    const { st, chain, typed, els } = page();
    const h = chain(6);
    st().setSel({ atoms: new Set([h[1], h[4]]), bonds: new Set() });
    typed(null, "o", "O", "enter");
    expect(els()).toEqual(["C", "O", "C", "C", "O", "C"]);
  });

  it("two atoms picked and the pointer on one of them: both", () => {
    const { st, chain, typed, els } = page();
    const h = chain(6);
    st().setSel({ atoms: new Set([h[1], h[4]]), bonds: new Set() });
    typed(h[4], "o", "O", "press");
    expect(els()).toEqual(["C", "O", "C", "C", "O", "C"]);
  });

  it("two atoms picked and the pointer on a third not picked: the third alone, the two untouched and still selected", () => {
    const { st, chain, typed, els } = page();
    const h = chain(6);
    st().setSel({ atoms: new Set([h[1], h[4]]), bonds: new Set() });
    typed(h[2], "o", "O", "enter");
    expect(els()).toEqual(["C", "C", "O", "C", "C", "C"]);
    expect([...st().sel.atoms].sort()).toEqual([h[1], h[4]].sort());
  });

  it("several whole structures selected and the pointer on an atom of one: that atom alone", () => {
    const { st, chain, typed, els } = page();
    chain(3);
    const b = chain(3, 10);
    st().selectAll();
    typed(b[1], "n", "N", "enter");
    expect(els()).toEqual(["C", "C", "C", "C", "N", "C"]);
  });

  it("let go by Escape, changes nothing - in each of these", () => {
    const cases: [(h: number[]) => Set<number>, (h: number[]) => number | null][] = [
      [(h) => new Set(h), (h) => h[2]],
      [(h) => new Set([h[1], h[4]]), () => null],
      [(h) => new Set([h[1], h[4]]), (h) => h[4]],
      [(h) => new Set([h[1], h[4]]), (h) => h[2]],
    ];
    for (const [sel, hovered] of cases) {
      const { doc, st, chain, typed } = page();
      const h = chain(6);
      st().setSel({ atoms: sel(h), bonds: new Set() });
      const was = doc.getState().model;
      const depth = doc.history().undoDepth;
      typed(hovered(h), "n", "N", "escape");
      expect(doc.getState().model).toBe(was);
      expect(doc.history().undoDepth).toBe(depth);
    }
  });
});

describe("a label typed on the selection's atoms", () => {
  it("is written on every one when kept, as one undo step named for it - the selection kept", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const a = st().addAtom(0, 0, "C");
    const b = st().addAtom(1.5, 0.9, "C");
    const c = st().addAtom(3, 0, "C");
    const d = st().addAtom(4.5, 0.9, "C");
    st().addBond(a, b);
    st().addBond(b, c);
    st().addBond(c, d);
    st().setSel({ atoms: new Set([a, c, d]), bonds: new Set() });
    const depth = doc.history().undoDepth;
    st().beginLabelEdit(c, "O", { atoms: [a, c, d] });
    st().setLabelEditValue("OMe");
    st().commitLabelEdit("OMe", true);
    const els = () => st().model.atoms.map((x) => x.el);
    expect(els()).toEqual(["OMe", "C", "OMe", "OMe"]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(doc.history().undoLabel).toBe("change 3 atoms to OMe");
    expect([...st().sel.atoms].sort()).toEqual([a, c, d].sort());
    doc.undo();
    expect(els()).toEqual(["C", "C", "C", "C"]);
  });

  it("let go, changes nothing", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const a = st().addAtom(0, 0, "C");
    const b = st().addAtom(1.5, 0.9, "C");
    st().addBond(a, b);
    const was = doc.getState().model;
    st().beginLabelEdit(a, "F", { atoms: [a, b] });
    st().cancelLabelEdit();
    expect(doc.getState().model).toBe(was);
  });
});
