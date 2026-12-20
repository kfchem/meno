import { afterEach, describe, expect, it } from "vitest";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore, type EditorStore } from "./index";
import type { Bond, Model } from "./types";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { cleanUp } from "../chem/cleanUp";
import { selectedParts } from "../components/selectionParts";
import { selectionExtent } from "../components/selectionExtent";
import { selectionHandlesBox } from "../components/selectionHandles";
import { partToCopy } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { dragCopy, pressedSelected } from "../utils/dragCopy";
import { dragSelection } from "../utils/dragSelection";
import { besidesBoxes, selectedBox } from "../utils/extent";
import { labelBegunOnSelection } from "../utils/labelTyping";
import { menuScope, oneAtomOrBond } from "../utils/menuScope";
import { atomsTaken, inBox } from "../utils/selection";
import { dragsSelection } from "./slices/selectionSlice";
import { drawnOf } from "../fileActions";

// A bond chosen by itself - Cmd/Ctrl and a click, a right-click - is selected alone, without its atoms (docs/EDITOR-2D.md,
// *Selecting*); what is done to it in space takes its two atoms, Delete takes the bond alone. Known answers worked out by hand on
// butane, propane and propan-1-ol drawn as zigzags.

const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });
const bond = (id: number, a: number, b: number): Bond => ({ id, a, b, order: 1 });

/** Butane C1-C2-C3-C4, a zigzag: bonds 11 (C1-C2), 12 (C2-C3), 13 (C3-C4). */
const BUTANE: Model = {
  atoms: [atom(1, 0, 0), atom(2, 1.3, 0.75), atom(3, 2.6, 0), atom(4, 3.9, 0.75)],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4)],
};
/** Propane C1-C2-C3: bonds 11 (C1-C2), 12 (C2-C3). */
const PROPANE: Model = { atoms: BUTANE.atoms.slice(0, 3), bonds: BUTANE.bonds.slice(0, 2) };
/** Propan-1-ol C1-C2-C3-O4: bond 13 is C3-O. */
const PROPANOL: Model = { atoms: [...BUTANE.atoms.slice(0, 3), atom(4, 3.9, 0.75, "O")], bonds: BUTANE.bonds };
/** Ethane far off to the right, atoms 21 and 22, bond 31: another structure on the page. */
const ETHANE_BESIDE: Model = { atoms: [atom(21, 10, 0), atom(22, 11.3, 0.75)], bonds: [bond(31, 21, 22)] };

function page(...models: Model[]) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: { atoms: models.flatMap((m) => m.atoms), bonds: models.flatMap((m) => m.bonds) }, nextId: 100 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}

const ids = (xs: readonly { id: number }[]) => xs.map((x) => x.id).sort((p, q) => p - q);
const placeOf = (store: EditorStore, id: number) => {
  const a = store.getState().model.atoms.find((x) => x.id === id)!;
  return { x: +a.x.toFixed(6), y: +a.y.toFixed(6) };
};

// (a window to drag on: pointer events and frames as the page has them - as utils/dragCopy.test)
let gone: (() => void) | null = null;
afterEach(() => {
  gone?.();
  gone = null;
});
function withWindow() {
  const w = new EventTarget() as EventTarget & { requestAnimationFrame: (f: () => void) => number; cancelAnimationFrame: (n: number) => void };
  const frames = new Map<number, () => void>();
  let n = 0;
  w.requestAnimationFrame = (f) => (frames.set(++n, f), n);
  w.cancelAnimationFrame = (k) => void frames.delete(k);
  const add = w.addEventListener.bind(w);
  const take = w.removeEventListener.bind(w);
  const opts = (o: unknown) => (typeof o === "boolean" ? { capture: o } : (o as AddEventListenerOptions | undefined));
  w.addEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => add(type, f, opts(o));
  w.removeEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => take(type, f, opts(o));
  (globalThis as { window?: unknown }).window = w;
  gone = () => delete (globalThis as { window?: unknown }).window;
  return (type: string, x: number, y: number) => {
    w.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: y, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, button: 0, pointerId: 1 }));
    for (const [k, f] of [...frames]) {
      frames.delete(k);
      f();
    }
  };
}
// (a hundred pixels of the screen to a unit of the page)
const toWorld = (cx: number, cy: number) => ({ x: cx / 100, y: cy / 100 });

describe("a bond chosen by itself", () => {
  it("is selected alone by Cmd/Ctrl and a click, and let go alone by another", () => {
    const { st } = page(BUTANE);
    st().toggleBondSel(12);
    expect([[...st().sel.atoms], [...st().sel.bonds]]).toEqual([[], [12]]);
    st().toggleBondSel(13);
    expect([[...st().sel.atoms], [...st().sel.bonds].sort()]).toEqual([[], [12, 13]]);
    st().toggleBondSel(12);
    st().toggleBondSel(13);
    expect([st().sel.atoms.size, st().sel.bonds.size]).toEqual([0, 0]);
  });

  it("is selected alone by a right-click, its first atom where a Shift+click's path starts", () => {
    const { st } = page(BUTANE);
    st().selectAlone("bond", 12);
    expect([[...st().sel.atoms], [...st().sel.bonds], st().selAnchor]).toEqual([[], [12], 2]);
    // (Shift and a click on C4: the path from C2 - atoms and bonds both)
    st().selectPathTo(4);
    expect([[...st().sel.atoms].sort(), [...st().sel.bonds].sort()]).toEqual([[2, 3, 4], [12, 13]]);
  });

  it("is shaded alone: its band, round at its ends (components/selectionParts.test), no disc at either atom", () => {
    const { st } = page(BUTANE);
    st().toggleBondSel(12);
    expect([...selectedParts(st().model, st().sel.atoms, st().sel.bonds).keys()]).toEqual(["b12", "e2", "e3"]);
  });

  it("comes with its atoms only where they are chosen too: by a box, or Cmd/Ctrl-clicks on each", () => {
    const { st } = page(BUTANE);
    // (a box round C2 and C3 alone)
    expect(inBox(st().model, { x: 1.2, y: -0.1 }, { x: 2.7, y: 0.8 })).toEqual({ atoms: new Set([2, 3]), bonds: new Set([12]) });
    st().toggleAtomSel(2);
    st().toggleAtomSel(3);
    st().toggleBondSel(12);
    expect([[...st().sel.atoms].sort(), [...st().sel.bonds]]).toEqual([[2, 3], [12]]);
    // (an atom taken out takes its bonds with it: the bond needs both its ends to be moved without them)
    st().toggleAtomSel(3);
    expect([[...st().sel.atoms], [...st().sel.bonds]]).toEqual([[2], []]);
  });
});

describe("what is done to a bond selected alone in space takes its two atoms", () => {
  it("names them: the atoms selected and the ends of each bond selected", () => {
    expect([...atomsTaken(BUTANE, { atoms: new Set(), bonds: new Set([12]) })].sort()).toEqual([2, 3]);
    expect([...atomsTaken(BUTANE, { atoms: new Set([1]), bonds: new Set([13]) })].sort()).toEqual([1, 3, 4]);
    expect(atomsTaken(BUTANE, { atoms: new Set(), bonds: new Set() }).size).toBe(0);
  });

  it("is dragged with them: C2 and C3 go 0.3 to the right together, C1 and C4 stay, one step", () => {
    const fire = withWindow();
    const { doc, store, st } = page(BUTANE);
    st().toggleBondSel(12);
    const depth = doc.history().undoDepth;
    dragSelection(store, toWorld, { x: 0, y: 0 }, () => {});
    fire("pointermove", 30, 0);
    fire("pointerup", 30, 0);
    // (by the pointer's 0.3 across, and as far up as a guide took them - both alike)
    const by = (id: number, x: number, y: number) => ({ x: +(placeOf(store, id).x - x).toFixed(6), y: +(placeOf(store, id).y - y).toFixed(6) });
    expect(by(2, 1.3, 0.75)).toEqual(by(3, 2.6, 0));
    expect(by(2, 1.3, 0.75).x).toBe(0.3);
    expect([placeOf(store, 1), placeOf(store, 4)]).toEqual([{ x: 0, y: 0 }, { x: 3.9, y: 0.75 }]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect([[...st().sel.atoms], [...st().sel.bonds]]).toEqual([[], [12]]);
  });

  it("is moved by a press on it, or on one of its atoms - not on an atom off it", () => {
    const { st } = page(BUTANE);
    st().toggleBondSel(12);
    expect(pressedSelected(st(), { kind: "bond", id: 12 })).toBe(true);
    expect(pressedSelected(st(), { kind: "bond", id: 13 })).toBe(false);
    expect([1, 2, 3, 4].map((id) => dragsSelection(st(), id))).toEqual([false, true, true, false]);
  });

  it("is copied with them: two atoms and the bond, whatever structure the pointer is over", () => {
    const { st } = page(BUTANE, ETHANE_BESIDE);
    st().toggleBondSel(12);
    const part = partToCopy(drawnOf(st()), st().sel, 21)!;
    expect([ids(part.atoms), ids(part.bonds)]).toEqual([[2, 3], [12]]);
    const taken = partTaken({ ...st(), hovered: { atomId: 21, bondId: null } })!;
    expect([ids(taken.part.atoms), ids(taken.part.bonds)]).toEqual([[2, 3], [12]]);
  });

  it("is dragged as a copy with them: an ethane put down and moved, butane as it was", () => {
    const fire = withWindow();
    const { store, st } = page(BUTANE);
    st().toggleBondSel(12);
    expect(dragCopy(store, toWorld, { x: 0, y: 0 }, { kind: "bond", id: 12 }, () => {})).toBe(true);
    fire("pointermove", 0, 500);
    fire("pointerup", 0, 500);
    const copies = st().model.atoms.filter((a) => a.id > 4);
    expect(copies.map((a) => ({ x: +a.x.toFixed(6), y: +(a.y - 5).toFixed(6) }))).toEqual([{ x: 1.3, y: 0.75 }, { x: 2.6, y: 0 }]);
    expect(st().model.bonds.length).toBe(4);
    expect([1, 2, 3, 4].map((id) => placeOf(store, id))).toEqual(BUTANE.atoms.map((a) => ({ x: a.x, y: a.y })));
  });

  it("is turned over with its whole structure, about its middle: x to 3.9 - x, as one bond with its atoms is", () => {
    for (const sel of [{ atoms: new Set<number>(), bonds: new Set([12]) }, { atoms: new Set([2, 3]), bonds: new Set([12]) }]) {
      const { store, st } = page(BUTANE);
      st().setSel(sel);
      expect(oneAtomOrBond(st())).toBe(2);
      st().turnSelectionOver("vertical");
      expect([1, 2, 3, 4].map((id) => placeOf(store, id))).toEqual([
        { x: 3.9, y: 0 },
        { x: 2.6, y: 0.75 },
        { x: 1.3, y: 0 },
        { x: 0, y: 0.75 },
      ]);
      // (the selection kept as it was)
      expect([[...st().sel.atoms].sort(), [...st().sel.bonds]]).toEqual([[...sel.atoms].sort(), [12]]);
    }
  });

  it("turns two bonds alone over about their four atoms' middle, the rest staying", () => {
    const { store, st } = page(BUTANE);
    st().setSel({ atoms: new Set(), bonds: new Set([11, 12]) });
    expect(oneAtomOrBond(st())).toBeNull();
    st().turnSelectionOver("vertical");
    // (C1, C2, C3 about x = 1.3; C4 not taken)
    expect([1, 2, 3, 4].map((id) => placeOf(store, id).x)).toEqual([2.6, 1.3, 0, 3.9]);
  });

  it("keeps a turn handle, standing over its two atoms' middle", () => {
    const sel = { atoms: new Set<number>(), bonds: new Set([12]) };
    const taken = atomsTaken(BUTANE, sel);
    const extent = selectionExtent(BUTANE, taken, [], new Set(), {}, {}, STYLE_3D)!;
    expect([extent.mid.x, extent.mid.y].map((v) => +v.toFixed(9))).toEqual([1.95, 0.375]);
    const none = { molecules: [], sel3d: new Set<number>(), style: STYLE_3D, turns: {}, frames: {} };
    expect(selectionHandlesBox(BUTANE, sel.atoms, 0, none, taken)).not.toBeNull();
    expect(selectionHandlesBox(BUTANE, sel.atoms, 0, none)).toBeNull();
  });

  it("is the box guides and Fit read: round its two atoms, which are not among what it lines up with", () => {
    const { st } = page(BUTANE, ETHANE_BESIDE);
    st().toggleBondSel(12);
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    const box = selectedBox(st(), style)!;
    // (round C2 and C3, a bond's ends drawn with their width: not out to C1 or C4)
    expect(box.x0 <= 1.3 && box.x0 > 1.2 && box.x1 >= 2.6 && box.x1 < 2.7).toBe(true);
    // (the boxes beside it: C1, C4 and the ethane - butane's two ends one structure no longer joined, each its own box)
    const beside = besidesBoxes(st(), style);
    expect(beside.some((b) => b.x0 <= 1.3 && b.x1 >= 1.3 && b.y0 <= 0.75 && b.y1 >= 0.75)).toBe(false);
    expect(beside.length).toBe(3);
  });

  it("gives its two atoms no letter typed: the atom under the pointer takes it, and with none under it nobody", () => {
    const { st } = page(BUTANE);
    st().toggleBondSel(12);
    expect(labelBegunOnSelection(st(), null, { x: 2.5, y: 0 })).toBeNull();
    expect(labelBegunOnSelection(st(), 3, { x: 2.5, y: 0 })).toEqual({ id: 3 });
    expect(labelBegunOnSelection(st(), 4, { x: 2.5, y: 0 })).toEqual({ id: 4 });
    // (atoms selected with it: those alone, not its ends)
    st().setSel({ atoms: new Set([1, 4]), bonds: new Set([12]) });
    expect(labelBegunOnSelection(st(), null, { x: 0, y: 0 })).toEqual({ id: 1, atoms: [1, 4] });
  });

  it("is cleaned up as its whole structure, as with its atoms: a bent C4 put back, the rest as Clean-up draws it", async () => {
    const bent: Model = { ...BUTANE, atoms: BUTANE.atoms.map((a) => (a.id === 4 ? { ...a, x: 3.0, y: 1.9 } : a)) };
    const done: Model[] = [];
    for (const sel of [{ atoms: new Set<number>(), bonds: new Set([12]) }, { atoms: new Set([2, 3]), bonds: new Set([12]) }]) {
      const { st, store } = page(bent);
      st().setSel(sel);
      // (the key's: the atoms the selection takes, its part asked by the selection - Workspace `runCleanUp`)
      await cleanUp(store, atomsTaken(st().model, st().sel), CLEAN_UP_DEFAULTS, { part: st().sel });
      done.push(st().model);
    }
    expect(done[0]).toEqual(done[1]);
    expect(done[0]).not.toEqual(bent);
  });
});

describe("Delete with bonds alone selected", () => {
  it("takes the middle bond of butane alone: two ethanes left", () => {
    const { st } = page(BUTANE);
    st().toggleBondSel(12);
    st().deleteSelection();
    expect([ids(st().model.atoms), ids(st().model.bonds)]).toEqual([[1, 2, 3, 4], [11, 13]]);
  });

  it("takes the end bond of butane and the carbon it leaves with no bond: propane left", () => {
    const { st } = page(BUTANE);
    st().toggleBondSel(13);
    st().deleteSelection();
    expect([ids(st().model.atoms), ids(st().model.bonds)]).toEqual([[1, 2, 3], [11, 12]]);
  });

  it("takes propane's C2-C3 bond and C3: ethane left (until now the whole molecule went)", () => {
    const { st } = page(PROPANE);
    st().toggleBondSel(12);
    st().deleteSelection();
    expect([ids(st().model.atoms), ids(st().model.bonds)]).toEqual([[1, 2], [11]]);
  });

  it("leaves an O end where it was: propan-1-ol's C-O bond taken, the O and propane left", () => {
    const { st } = page(PROPANOL);
    st().toggleBondSel(13);
    st().deleteSelection();
    expect([ids(st().model.atoms), ids(st().model.bonds)]).toEqual([[1, 2, 3, 4], [11, 12]]);
  });

  it("is the menu's Delete for a lone bond and for several, one step; undone, the bond back and nothing selected", () => {
    const { doc, st } = page(BUTANE);
    st().toggleBondSel(11);
    st().toggleBondSel(13);
    // (several bonds alone: the bond menu for all - its Delete the selection's)
    expect(menuScope(st(), "bond", 11)).toMatchObject({ count: "2 bonds", more: true });
    const depth = doc.history().undoDepth;
    st().deleteSelection();
    // (C1 and C4 left with no bond: gone too)
    expect([ids(st().model.atoms), ids(st().model.bonds)]).toEqual([[2, 3], [12]]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect([st().sel.atoms.size, st().sel.bonds.size]).toEqual([0, 0]);
    doc.undo();
    expect([ids(st().model.atoms), ids(st().model.bonds)]).toEqual([[1, 2, 3, 4], [11, 12, 13]]);
    expect([st().sel.atoms.size, st().sel.bonds.size]).toEqual([0, 0]);
  });

  it("is Cut's taking away too: the bond goes alone, the copy holds it with its two atoms", () => {
    const { st } = page(BUTANE);
    st().toggleBondSel(12);
    const taken = partTaken(st())!;
    expect([ids(taken.part.atoms), ids(taken.part.bonds)]).toEqual([[2, 3], [12]]);
    // (what clipboardActions `cut` takes away)
    st().deleteDrawn(taken.cut ?? taken.part, taken.ids3d);
    expect([ids(st().model.atoms), ids(st().model.bonds)]).toEqual([[1, 2, 3, 4], [11, 13]]);
    // (an end bond: it and the carbon it leaves with no bond, as Delete - propane left)
    const end = page(BUTANE);
    end.st().toggleBondSel(13);
    const endTaken = partTaken(end.st())!;
    end.st().deleteDrawn(endTaken.cut ?? endTaken.part, endTaken.ids3d);
    expect([ids(end.st().model.atoms), ids(end.st().model.bonds)]).toEqual([[1, 2, 3], [11, 12]]);
  });

  it("is not a bond and its two atoms chosen: those go with the bonds on them", () => {
    const { st } = page(BUTANE);
    st().setSel({ atoms: new Set([2, 3]), bonds: new Set([12]) });
    const taken = partTaken(st())!;
    expect(taken.cut).toBeUndefined();
    st().deleteSelection();
    // (C1 and C4 left with no bond go too: nothing is left)
    expect(st().model.atoms.length).toBe(0);
  });
});

describe("a colour given to a bond selected alone", () => {
  it("goes to the bond, not its atoms", () => {
    const { st } = page(BUTANE);
    st().toggleBondSel(12);
    st().colourTogether({ atoms: [...st().sel.atoms], bonds: [...st().sel.bonds] }, "#cc0000");
    expect(st().model.bonds.find((b) => b.id === 12)!.color).toBe("#cc0000");
    expect(st().model.atoms.filter((a) => a.color).map((a) => a.id)).toEqual([]);
  });
});
