import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { addMolecule3d, createWorkspaceDocument, withImportedScheme } from "../document";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { clipItems, readRecord, recordText } from "../utils/copyPaste";
import { copiedMolecules } from "../clipboardActions";
import { hiddenInStacks } from "../utils/stacks";
import { partTaken } from "../utils/partTaken";
import { setMembers } from "../workflow/entries";
import "../../../../testing/runsThere";

const water = (x = 0) => ({
  atoms: [
    { el: "O", x: 0 + x / 100, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
    { el: "H", x: -0.76, y: 0.59, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
});
const half: [number, number, number, number] = [0, 1, 0, 0];

/** A canvas's store over a document holding a stack of three molecules from one file, as opening it makes them, and one of its own. */
function editor() {
  const doc = createWorkspaceDocument();
  doc.edit("open", (d) =>
    addMolecule3d(
      withImportedScheme(d, { molecules3d: [1, 2, 3].map((k) => ({ ...water(k), at: { x: 0, y: 0 }, stack: { id: 1 } })) }),
      { ...water(), at: { x: 9, y: 0 } },
    ),
  );
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, state: () => store.getState() };
}

describe("a stack of molecules in 3D", () => {
  it("is made of a file's molecules, numbered as the document's own stacks - one alone in it is none", () => {
    const { doc, state } = editor();
    expect(state().molecules3d.map((m) => m.stack?.id ?? null)).toEqual([1, 1, 1, null]);
    doc.edit("open again", (d) => withImportedScheme(d, { molecules3d: [1, 2].map((k) => ({ ...water(k), at: { x: 0, y: 9 }, stack: { id: 1 } })) }));
    expect(state().molecules3d.slice(4).map((m) => m.stack?.id)).toEqual([2, 2]);
    doc.edit("paste one", (d) => withImportedScheme(d, { molecules3d: [{ ...water(), at: { x: 0, y: 9 }, stack: { id: 1 } }] }));
    expect(state().molecules3d[6].stack).toBeUndefined();
  });

  it("shows one at a time, the next turned as the one it showed - and selected in its place, where that was", () => {
    const { state } = editor();
    expect([...hiddenInStacks(state().molecules3d, state().stacksShown)]).toEqual([2, 3]);
    state().setTurn3d(1, half);
    state().selectMolecules3d([1]);
    state().showInStack(1, 3);
    expect(state().stacksShown).toEqual({ 1: 3 });
    expect(state().turns3d[3]).toEqual(half);
    expect([...state().sel3d]).toEqual([3]);
    expect([...hiddenInStacks(state().molecules3d, state().stacksShown)]).toEqual([1, 2]);
    // (not one of its own)
    state().showInStack(1, 4);
    expect(state().stacksShown).toEqual({ 1: 3 });
  });

  it("is selected all by the one it shows, and moved whole by it", () => {
    const { state } = editor();
    state().selectAll();
    expect([...state().sel3d]).toEqual([1, 4]);
    state().moveMolecules3d([{ id: 1, at: { x: 2, y: 1 } }]);
    expect(state().molecules3d.map((m) => m.at)).toEqual([
      { x: 2, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 1 },
      { x: 9, y: 0 },
    ]);
  });

  it("is laid out as a grid in one undo step, every one shown, and stacked again in its middle in another", () => {
    const { doc, state } = editor();
    state().spreadStack(1);
    expect(doc.history().undoLabel).toBe("lay out as a grid");
    const places = state().molecules3d.slice(0, 3).map((m) => m.at);
    expect(new Set(places.map((p) => `${p.x},${p.y}`)).size).toBe(3);
    expect(hiddenInStacks(state().molecules3d, state().stacksShown).size).toBe(0);
    state().selectAll();
    expect([...state().sel3d]).toEqual([1, 2, 3, 4]);
    state().gatherStack(1, 2);
    expect(doc.history().undoLabel).toBe("gather into a stack");
    expect(state().stacksShown).toEqual({ 1: 2 });
    // (where it stood as it was laid out)
    for (const m of state().molecules3d.slice(0, 3)) {
      expect(m.at.x).toBeCloseTo(0, 9);
      expect(m.at.y).toBeCloseTo(0, 9);
    }
    doc.undo();
    expect(state().molecules3d.slice(0, 3).map((m) => m.at)).toEqual(places);
    doc.undo();
    expect(state().molecules3d.slice(0, 3).every((m) => !m.stack?.spread && m.at.x === 0 && m.at.y === 0)).toBe(true);
  });

  it("left with one, is that one alone; and shows its first again where the one it showed is deleted", () => {
    const { state } = editor();
    state().showInStack(1, 2);
    state().selectMolecules3d([2]);
    state().deleteSelection();
    expect(state().stacksShown).toEqual({});
    expect([...hiddenInStacks(state().molecules3d, state().stacksShown)]).toEqual([3]);
    state().selectMolecules3d([1]);
    state().deleteSelection();
    expect(state().molecules3d.map((m) => [m.id, m.stack ?? null])).toEqual([
      [3, null],
      [4, null],
    ]);
  });

  it("is saved as it is - its molecules, whether laid out, and the one it shows - and opened so", () => {
    const { doc, state } = editor();
    // (each record's title too, which its chip says)
    doc.edit("titled", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m, i) => (i === 1 ? { ...m, title: "aspirin" } : m)) }));
    state().showInStack(1, 2);
    const text = workspaceText(state());
    const other = editor();
    other.state().openWorkspace(readWorkspace(text)!, true);
    expect(other.state().molecules3d.map((m) => m.stack?.id ?? null)).toEqual([1, 1, 1, null]);
    expect(other.state().stacksShown).toEqual({ 1: 2 });
    expect(other.state().molecules3d[1].title).toBe("aspirin");
    state().spreadStack(1);
    other.state().openWorkspace(readWorkspace(workspaceText(state()))!, true);
    expect(other.state().molecules3d.slice(0, 3).every((m) => m.stack?.spread)).toBe(true);
  });

  it("is copied by the one it shows, pasted as a molecule of its own", () => {
    const { state } = editor();
    state().showInStack(1, 2);
    const carried = copiedMolecules(state(), [2]);
    expect(carried).toHaveLength(1);
    const part = readRecord(recordText({ atoms: [], bonds: [], molecules3d: carried }))!;
    expect(clipItems(part).length).toBeGreaterThan(0);
    state().pasteModel(part);
    const pasted = state().molecules3d[state().molecules3d.length - 1];
    expect(pasted.stack).toBeUndefined();
  });
});

describe("a stack of molecules in 3D selected whole", () => {
  type State = ReturnType<typeof editor>["state"];
  const ids = (state: State) => state().molecules3d.map((m) => m.id);
  /** Selected whole each way there is, by the one it shows: Select all; a box round it; a box round it added to what is selected. */
  const WHOLE: [string, (state: State) => void][] = [
    ["Select all", (state) => state().selectAll()],
    ["a box", (state) => state().selectMolecules3d([2, 4], false, true)],
    ["a box added", (state) => (state().selectMolecules3d([4]), state().selectMolecules3d([2], true, true))],
  ];

  it.each(WHOLE)("is deleted whole, one undo bringing it back a stack: %s", (_how, select) => {
    const { doc, state } = editor();
    state().showInStack(1, 2);
    select(state);
    expect([...state().sel3d].sort()).toEqual([2, 4]);
    state().deleteSelection();
    expect(ids(state)).toEqual([]);
    doc.undo();
    expect(state().molecules3d.map((m) => [m.id, m.stack?.id ?? null])).toEqual([[1, 1], [2, 1], [3, 1], [4, null]]);
  });

  it.each(WHOLE)("is copied and cut whole, and pasted a stack showing what it showed; one undo brings the cut back: %s", (_how, select) => {
    const { doc, state } = editor();
    state().showInStack(1, 2);
    select(state);
    const taken = partTaken(state())!;
    expect([taken.ids3d, taken.part.molecules3d!.map((m) => !!m.shown)]).toEqual([[1, 2, 3, 4], [false, true, false, false]]);
    state().deleteDrawn(taken.cut ?? taken.part, taken.ids3d);
    expect(ids(state)).toEqual([]);
    doc.undo();
    expect(ids(state)).toEqual([1, 2, 3, 4]);
    // (as a paste, and as a drag with the copy key held puts it down)
    state().pasteModel(readRecord(recordText(taken.part))!);
    const pasted = state().molecules3d.slice(4);
    expect(pasted.map((m) => m.stack?.id ?? null)).toEqual([2, 2, 2, null]);
    expect(state().stacksShown[2]).toBe(pasted[1].id);
    // (selected as it is pasted: deleted whole again, gone over to its next or not)
    state().showInStack(2, pasted[2].id);
    state().deleteSelection();
    expect(ids(state)).toEqual([1, 2, 3, 4]);
  });

  it("goes by one of its molecules alone where that is selected by itself, after it all was too", () => {
    for (const select of [(st: State) => st().selectMolecules3d([1]), (st: State) => st().selectAlone("molecule3d", 1), (st: State) => (st().clearSel(), st().toggleMolecule3dSel(1)), (st: State) => (st().clearSel(), st().selectMolecules3d([1], true))]) {
      const { state } = editor();
      state().selectAll();
      select(state);
      expect(partTaken(state())!.ids3d).toEqual([1]);
      state().deleteSelection();
      expect(ids(state)).toEqual([2, 3, 4]);
    }
  });

  it("stays whole as another is added or let go, and as it goes over to its next; let go itself, none of it goes", () => {
    const { doc, state } = editor();
    const all = () => partTaken(state())?.ids3d ?? [];
    state().selectMolecules3d([1], false, true);
    state().toggleMolecule3dSel(4);
    expect(all()).toEqual([1, 2, 3, 4]);
    state().toggleMolecule3dSel(4);
    expect(all()).toEqual([1, 2, 3]);
    state().showInStack(1, 3);
    expect([[...state().sel3d], all()]).toEqual([[3], [1, 2, 3]]);
    state().selectMolecules3d([4], true);
    expect(all()).toEqual([1, 2, 3, 4]);
    // (one of the others gone from the page meanwhile)
    doc.edit("away", (d) => ({ ...d, molecules3d: d.molecules3d!.filter((m) => m.id !== 4) }));
    expect(all()).toEqual([1, 2, 3]);
    state().toggleMolecule3dSel(3);
    expect(all()).toEqual([]);
  });

  it("on a page of two workflow inputs of three each: Select all and one Delete leave nothing", () => {
    const doc = createWorkspaceDocument();
    for (const [k, x] of [0, 40].entries())
      doc.edit("open", (d) => withImportedScheme(d, { molecules3d: [1, 2, 3].map((n) => ({ ...water(n + 3 * k), at: { x, y: 0 }, stack: { id: 1 } })) }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    for (const x of [0, 40]) st().addSet({ x0: x - 5, y0: -5, x1: x + 5, y1: 5 });
    expect(st().sets.map((b) => setMembers(st(), b).molecules.length)).toEqual([3, 3]);
    st().selectAll();
    st().deleteSelection();
    expect([st().molecules3d.length, st().sets.length]).toEqual([0, 0]);
    doc.undo();
    expect(st().sets.map((b) => setMembers(st(), b).molecules.length)).toEqual([3, 3]);
  });

  it("among what is asked about first, goes whole once that is said", () => {
    const { state } = editor();
    const step = state().addStep("filter", "meno", 20, 0);
    state().connect({ set: state().addSet({ x0: -5, y0: -5, x1: 5, y1: 5 }) }, step);
    void state().runStep(step);
    state().keepRunOf(step, -1, true);
    state().selectAll();
    state().deleteSelection();
    expect([state().askDelete?.steps, ids(state)]).toEqual([[step], [1, 2, 3, 4]]);
    state().deleteSelection(state().askDelete!.selected);
    expect([ids(state), state().steps]).toEqual([[], []]);
  });
});
