import { describe, expect, it } from "vitest";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from ".";
import type { Molecule3D, Turn3D } from "./types";
import { reachOverFrames } from "../utils/molecule3d";
import { extentIn, style3dOf } from "../style3dOf";
import { SET_PAD } from "../workflow/look";

/** A workspace with an ethanol drawn, its atoms selected; and its document. */
function drawn() {
  const doc = createWorkspaceDocument(undefined, undefined, undefined, extentIn);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const c1 = st().addAtom(0, 0, "C");
  const c2 = st().addAtom(1.5, 0, "C");
  const o = st().addAtom(2.25, 1.3, "O");
  st().addBond(c1, c2);
  st().addBond(c2, o);
  return { store, doc, st, atoms: [c1, c2, o] };
}

describe("a set made from a selection", () => {
  it("is one step to undo: its frame fitted to what it holds as the press that made it is let go is in that step - one undo takes the set away whole", () => {
    const { doc, st } = drawn();
    const before = doc.getState();
    const depth = doc.history().undoDepth;
    // (pressed on the menu's row, or the selection's port: the document as it was at the press - then the set made, then the press let go)
    const id = st().addSet({ x0: -0.93, y0: -0.71, x1: 3.11, y1: 2.07 });
    st().settleFrames(before);
    const made = doc.getState().sets?.find((b) => b.id === id);
    expect(made).toBeDefined();
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(doc.getState().sets ?? []).toEqual(before.sets ?? []);
    // (and a redo brings it back as it was settled)
    doc.redo();
    expect(doc.getState().sets?.find((b) => b.id === id)).toEqual(made);
  });
});

/** Eight carbons in a line across the page. */
const long = (x: number, y: number): Omit<Molecule3D, "id"> => ({
  at: { x, y },
  atoms: Array.from({ length: 8 }, (_, i) => ({ el: "C", x: (i - 3.5) * 1.5, y: 0, z: 0 })),
  bonds: Array.from({ length: 7 }, (_, i) => ({ a1: i, a2: i + 1, order: 1 })),
});
/** A quarter turn in the page's plane: a line across it stands upright. */
const UPRIGHT: Turn3D = [0, 0, Math.SQRT1_2, Math.SQRT1_2];

describe("a set made by hand round molecules in 3D", () => {
  /** A page with a line of carbons stood upright by hand, and what sets made and moves do there, each a press let go. */
  const page = () => {
    const { doc, st } = drawn();
    const id = doc.getState().nextMolecule3dId ?? 1;
    doc.edit("place", (d) => addMolecule3d(d, long(20, 0)));
    st().setTurn3d(id, UPRIGHT);
    const reach = (turn?: Turn3D) => reachOverFrames({ ...doc.getState().molecules3d!.find((m) => m.id === id)! }, style3dOf(st()), turn);
    const press = <R,>(does: () => R): R => {
      const before = doc.getState();
      const out = does();
      st().settleFrames(before);
      return out;
    };
    const frame = (set: number) => doc.getState().sets!.find((b) => b.id === set)!;
    return { doc, st, id, reach, press, frame };
  };

  it("is fitted to them turned as they are seen, and turned on by hand after they move nothing", () => {
    const { st, id, reach, press, frame } = page();
    const seen = reach(UPRIGHT);
    expect(seen.y1 - seen.y0).toBeGreaterThan(2 * (seen.x1 - seen.x0));
    const set = press(() => st().addSet({ x0: 20 + seen.x0 - 1, y0: seen.y0 - 1, x1: 20 + seen.x1 + 1, y1: seen.y1 + 1 }));
    expect(frame(set).y1).toBeGreaterThan(seen.y1);
    expect(frame(set).y0).toBeCloseTo(seen.y0 - SET_PAD, 6);
    const made = frame(set);
    st().setTurn3d(id, [0, 0, 0, 1]);
    press(() => st().moveMolecule3d(id, { x: 21, y: 0 }));
    expect(frame(set).y1 - frame(set).y0).toBeCloseTo(made.y1 - made.y0, 6);
  });

  it("and to one brought into it after, as it is seen then - in one step to undo", () => {
    const { doc, st, id, reach, press, frame } = page();
    const seen = reach(UPRIGHT);
    const set = press(() => st().addSet({ x0: 40, y0: -20, x1: 60, y1: 20 }));
    const depth = doc.history().undoDepth;
    press(() => st().moveMolecule3d(id, { x: 50, y: 0 }, "drag"));
    expect(frame(set).members).toEqual([{ molecule: id }]);
    expect(frame(set).y0).toBeCloseTo(seen.y0 - SET_PAD, 6);
    expect(frame(set).y1).toBeGreaterThan(seen.y1);
    expect(doc.history().undoDepth).toBe(depth + 1);
    // (saved with it, as a step's set's are)
    expect(frame(set).turned).toEqual({ [id]: UPRIGHT });
  });
});
