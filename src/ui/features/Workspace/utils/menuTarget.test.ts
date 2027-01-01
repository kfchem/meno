import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { aboutDrawing, colourTargetGone, drawingChanged, menuTargetGone, pushFromMenu } from "./menuTarget";
import { ringKeyOf } from "./rings";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { MenuTarget } from "../PartMenu";

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, state: () => store.getState() };
}

const on = (kind: MenuTarget["kind"], id: number | null): MenuTarget => ({
  kind,
  id,
  selection: "none",
  at: { x: 0, y: 0 },
  x: 0,
  y: 0,
  within: { width: 800, height: 600 },
});

describe("a right-click menu over a part gone (Workspace closes it)", () => {
  it("knows a frames chip's molecule gone - and a stack of drawings' chip, which is no molecule's, never gone for it", () => {
    const { state } = editor();
    const parts = { ...state(), molecules3d: [{ id: 7 }] } as unknown as Parameters<typeof menuTargetGone>[1];
    expect(menuTargetGone(on("chip", 7), parts)).toBe(false);
    expect(menuTargetGone(on("chip", 8), parts)).toBe(true);
    expect(menuTargetGone(on("chip", null), parts)).toBe(false);
  });

  it("knows words, an arrow, a plus undone away while their menu is open - Cmd+Z reaches the document with it open", () => {
    const { doc, store, state } = editor();
    const words = state().addCaption("K2CO3, DMF", 1, 2);
    const arrow = state().addArrow(4, 0);
    const plus = state().addPlus(8, 0);
    for (const t of [on("caption", words), on("arrow", arrow), on("plus", plus)]) expect(menuTargetGone(t, store.getState())).toBe(false);
    // (the plus undone: its menu's part gone, the others' still there)
    doc.undo();
    expect(menuTargetGone(on("plus", plus), state())).toBe(true);
    expect(menuTargetGone(on("arrow", arrow), state())).toBe(false);
    doc.undo();
    doc.undo();
    expect(menuTargetGone(on("caption", words), state())).toBe(true);
    expect(menuTargetGone(on("arrow", arrow), state())).toBe(true);
    // (back again with redo: there)
    doc.redo();
    expect(menuTargetGone(on("caption", words), state())).toBe(false);
  });

  it("knows writing by hand rubbed out or undone away", () => {
    const { doc, state } = editor();
    const k = state().writeStroke({ pen: "pen", width: 1 }, { points: [0, 0, 0.5, 1, 1, 0.5] })!;
    expect(menuTargetGone(on("ink", k), state())).toBe(false);
    doc.undo();
    expect(menuTargetGone(on("ink", k), state())).toBe(true);
  });

  it("knows a conversation deleted - its frame's menu with it", () => {
    const { state } = editor();
    const c = state().addConversation({ x0: 0, y0: 0, x1: 10, y1: 10 })!;
    expect(menuTargetGone(on("conversation", c), state())).toBe(false);
    state().removeConversation(c);
    expect(menuTargetGone(on("conversation", c), state())).toBe(true);
  });

  it("knows an atom deleted, and leaves a menu on empty space be", () => {
    const { state } = editor();
    const c = state().addAtom(0, 0, "C");
    expect(menuTargetGone(on("atom", c), state())).toBe(false);
    state().deleteAtom(c);
    expect(menuTargetGone(on("atom", c), state())).toBe(true);
    expect(menuTargetGone(on(null, null), state())).toBe(false);
  });
});

describe("a colour card over what an undo took away (it closes; a ring is filled only while drawn)", () => {
  it("knows a ring undone away, fills it with nothing, and a ring drawn again - on ids of its own - comes up plain", () => {
    const { doc, store, state } = editor();
    // a ring, drawn as one step as Quick Add's is
    const ring = (ox: number) => {
      doc.edit("add ring", (d) => {
        let x = d;
        const ids: number[] = [];
        for (let k = 0; k < 6; k++) {
          ids.push(x.nextId);
          const at = { x: ox + L * Math.cos((k * Math.PI) / 3), y: L * Math.sin((k * Math.PI) / 3) };
          x = { ...x, nextId: x.nextId + 1, model: { atoms: [...x.model.atoms, { id: x.nextId, ...at, r: 0.9, el: "C" }], bonds: x.model.bonds } };
        }
        for (let k = 0; k < 6; k++) {
          const id = x.nextId;
          x = { ...x, nextId: id + 1, model: { atoms: x.model.atoms, bonds: [...x.model.bonds, { id, a: ids[k], b: ids[(k + 1) % 6], order: 1, stereo: "none" }] } };
        }
        return x;
      });
      return state().model.atoms.slice(-6).map((a) => a.id);
    };
    const ids = ring(0);
    const key = ringKeyOf(ids);
    const target = { atoms: [], bonds: [], rings: [key] };
    expect(colourTargetGone(target, store.getState())).toBe(false);
    // Cmd+Z with the card open
    doc.undo();
    expect(colourTargetGone(target, store.getState())).toBe(true);
    // a swatch pressed all the same: no step, nothing filled
    const depth = doc.history().undoDepth;
    state().fillRings([key], "#ff0000");
    expect(doc.history().undoDepth).toBe(depth);
    expect(state().ringFills[key]).toBeUndefined();
    // the next ring is given ids of its own - an undone step's are never given again (docs/REFERENCES.md, *Ids*) - and is drawn plain
    const again = ring(20);
    expect(again.some((id) => ids.includes(id))).toBe(false);
    expect(state().ringFills[ringKeyOf(again)]).toBeUndefined();
    expect(state().ringFills[key]).toBeUndefined();
    // and an atom or a bond of a card's target, likewise
    const bond = state().model.bonds[0].id;
    expect(colourTargetGone({ atoms: [again[0]], bonds: [bond], rings: [] }, store.getState())).toBe(false);
    doc.undo();
    expect(colourTargetGone({ atoms: [again[0]], bonds: [], rings: [] }, store.getState())).toBe(true);
    expect(colourTargetGone({ atoms: [], bonds: [bond], rings: [] }, store.getState())).toBe(true);
    // and the PDB entry of a card for its chains
    doc.edit("add", (d) => addMolecule3d(d, { atoms: [{ el: "C", x: 0, y: 0, z: 0 }], bonds: [], at: { x: 0, y: 0 } }));
    const entry = state().molecules3d[0].id;
    const ribbons = { atoms: [], bonds: [], rings: [], ribbons: { molecule: entry, chains: ["A"] } };
    expect(colourTargetGone(ribbons, store.getState())).toBe(false);
    state().removeMolecule3d(entry);
    expect(colourTargetGone(ribbons, store.getState())).toBe(true);
  });
});

describe("a right-click menu as the drawing changes (Workspace closes only those about it)", () => {
  it("closes a menu on an atom, a bond, a ring or a selection with the drawing in it", () => {
    for (const kind of ["atom", "bond", "ring"] as const) expect(aboutDrawing(on(kind, 1))).toBe(true);
    expect(aboutDrawing({ ...on(null, null), selection: "elsewhere" })).toBe(true);
    expect(aboutDrawing({ ...on(null, null), selection: "here", drawing: true })).toBe(true);
  });

  it("keeps a step's, a set's, a wire's, a molecule in 3D's and a page object's menu, and one on empty space - a change elsewhere in the drawing is not theirs", () => {
    for (const kind of ["step", "set", "wire", "molecule3d", "measure3d", "caption", "arrow", "plus", "picture", "pdf", "text", "slide", "shape", "ink", "push"] as const)
      expect(aboutDrawing(on(kind, 1))).toBe(false);
    expect(aboutDrawing(on(null, null))).toBe(false);
    // (a selection of molecules in 3D alone is not the drawing's)
    expect(aboutDrawing({ ...on("molecule3d", 1), selection: "here", drawing: false })).toBe(false);
  });
});

describe("an electron-pushing arrow begun from a right-click menu", () => {
  // (a right-click selects the thing under the pointer - alone, where it was not selected - so its menu is the selection's:
  //  docs/EDITOR-2D.md, *Selecting*)
  const rightClicked = (kind: MenuTarget["kind"], id: number | null): MenuTarget => ({ ...on(kind, id), selection: "here", drawing: true });

  it("leaves the atom or the bond right-clicked, which the right-click selected", () => {
    expect(pushFromMenu(rightClicked("atom", 4))).toEqual({ atom: 4 });
    expect(pushFromMenu(rightClicked("bond", 9))).toEqual({ bond: 9 });
  });

  it("is begun from no other menu", () => {
    for (const kind of ["ring", "push", "arrow", "caption", "molecule3d", null] as const) expect(pushFromMenu(rightClicked(kind, 1))).toBeNull();
    expect(pushFromMenu(rightClicked("atom", null))).toBeNull();
  });
});

describe("a repeat unit's brackets right-clicked", () => {
  it("are gone from the menu with the brackets, the atoms still there", () => {
    const { doc, state } = editor();
    const ids = [0, 1, 2, 3].map((i) => state().addAtom(i, 0, "C"));
    for (let i = 1; i < 4; i++) state().addBond(ids[i - 1], ids[i]);
    const unit = state().bracketUnit(ids.slice(1, 3))!;
    expect(menuTargetGone(on("unit", unit), state())).toBe(false);
    doc.undo();
    expect(menuTargetGone(on("unit", unit), state())).toBe(true);
    expect(state().model.atoms).toHaveLength(4);
  });
});

describe("a change of the drawing, which closes a menu about it", () => {
  it("is told once for each change and its Undo, and for nothing else; and no more once ended", () => {
    const { doc, state, store } = editor();
    let told = 0;
    const end = drawingChanged(store, () => void told++);
    const a = state().addAtom(0, 0, "C");
    expect(told).toBe(1);
    state().selectAll();
    state().clearSel();
    expect(told).toBe(1);
    doc.undo();
    expect(told).toBe(2);
    end();
    state().addAtom(L, 0, "C");
    expect([told, a > 0]).toEqual([2, true]);
  });

  it("sets nothing of the page's own by an effect of the drawing alone: that rendered the whole page twice for each change", () => {
    const page = readFileSync(new URL("../Workspace.tsx", import.meta.url), "utf8");
    expect(page).toContain("useEffect(() => drawingChanged(store, () => setMenu((m) => (m && aboutDrawing(m) ? null : m))), [store]);");
    expect(page).not.toMatch(/\}?, \[model\]\);/);
  });
});
