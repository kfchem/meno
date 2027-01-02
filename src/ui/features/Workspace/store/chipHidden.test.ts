/**
 * The chip under a molecule in 3D hidden from its menu and shown again from
 * its molecule's (docs/WORKSPACE.md, *Hidden chips*): kept in the document - one
 * step of Undo each way, in the saved file and with a copy - and no room
 * made for it where things are put, while what stands stays.
 */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import * as ops from "../document";
import { createWorkspaceDocument } from "../document";
import { readCarried3D } from "../utils/copyPaste";
import { copiedMolecules } from "../utils/partTaken";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { chipsHiddenWith } from "../utils/menuOn3d";
import { framesChipRoom } from "../utils/tiedCaptions";
import { chipsUnder } from "../workflow/selectionSet";
import type { Molecule3D } from "./types";

const FRAME = [0, 0, 0, 0.96, 0, 0, -0.24, 0.93, 0];
const water = (x: number, more: Partial<Molecule3D> = {}): Omit<Molecule3D, "id"> => ({
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.96, y: 0, z: 0 },
    { el: "H", x: -0.24, y: 0.93, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  at: { x, y: 20 },
  frames: [FRAME, FRAME],
  ...more,
});

function editor(...given: Omit<Molecule3D, "id">[]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("add", (d) => given.reduce((x, m) => ops.addMolecule3d(x, m), d));
  const state = () => store.getState();
  return { doc, state, ids: state().molecules3d.map((m) => m.id), hidden: () => state().molecules3d.map((m) => !!m.chipHidden) };
}

describe("the chip under a molecule in 3D, hidden", () => {
  it("is hidden and shown again, one step of Undo each, its molecule else as it was", () => {
    const e = editor(water(0), water(20));
    const before = e.state().molecules3d[0];
    e.state().setChipHidden3d([e.ids[0]], true);
    expect(e.hidden()).toEqual([true, false]);
    const { chipHidden, ...rest } = e.state().molecules3d[0];
    expect([chipHidden, rest]).toEqual([true, before]);
    e.state().setChipHidden3d([e.ids[0]], false);
    expect("chipHidden" in e.state().molecules3d[0]).toBe(false);
    e.doc.undo();
    expect(e.hidden()).toEqual([true, false]);
    e.doc.undo();
    expect(e.hidden()).toEqual([false, false]);
    e.doc.redo();
    expect(e.hidden()).toEqual([true, false]);
  });

  it("is shown again for every molecule selected with the one the menu is on, in one step; of one not selected, for it alone", () => {
    const e = editor(water(0), water(20), water(40));
    const [a, b, c] = e.ids;
    e.state().setChipHidden3d([a, c], true);
    expect(chipsHiddenWith({ ...e.state(), sel3d: new Set([a, b, c]) }, b)).toEqual([a, c]);
    const two = { ...e.state(), sel3d: new Set([a, b]) };
    expect([a, b, c].map((id) => chipsHiddenWith(two, id))).toEqual([[a], [a], [c]]);
    e.state().setChipHidden3d([a, c], false);
    expect(e.hidden()).toEqual([false, false, false]);
    e.doc.undo();
    expect(e.hidden()).toEqual([true, false, true]);
  });

  it("of a stack is the stack's: hidden whichever of it is shown; laid out as a grid, each its own", () => {
    const stack = (n: number, spread?: true) => ({ stack: { id: 7, ...(spread ? { spread } : {}) } as Molecule3D["stack"], title: `m${n}` });
    const e = editor(water(0, stack(1)), water(0, stack(2)), water(40));
    e.state().setChipHidden3d([e.ids[1]], true);
    expect(e.hidden()).toEqual([true, true, false]);
    const grid = editor(water(0, stack(1, true)), water(20, stack(2, true)));
    grid.state().setChipHidden3d([grid.ids[1]], true);
    expect(grid.hidden()).toEqual([false, true]);
  });

  it("is kept as a molecule is read, from a file or a copy; anything but true is a chip shown", () => {
    expect(readCarried3D({ ...water(0), chipHidden: true })?.chipHidden).toBe(true);
    for (const v of [undefined, false, "yes", 1]) expect("chipHidden" in readCarried3D({ ...water(0), chipHidden: v })!).toBe(false);
  });

  it("is kept by a save and an opening of it, and by a copy; a file with none hidden says nothing of it", () => {
    const e = editor(water(0), water(20));
    expect(workspaceText(e.state())).not.toContain("chipHidden");
    e.state().setChipHidden3d([e.ids[1]], true);
    const opened = editor();
    opened.state().openWorkspace(readWorkspace(workspaceText(e.state()))!, true);
    expect(opened.hidden()).toEqual([false, true]);
    expect(copiedMolecules(e.state(), e.ids).map((m) => !!readCarried3D(JSON.parse(JSON.stringify(m)))!.chipHidden)).toEqual([false, true]);
  });

  it("is kept as its frames change, and as it is made again", () => {
    const e = editor(water(0), water(20));
    const [a, b] = e.ids;
    e.state().setChipHidden3d([a], true);
    e.state().changeMolecule3d("frames", a, (m) => ({ ...m, frames: [FRAME, FRAME, FRAME] }));
    expect(e.hidden()).toEqual([true, false]);
    const made = { m: water(0), turn: [0, 0, 0, 1], from: [] } as never;
    const [again] = e.state().riseMolecules3d([made], [a]);
    const [other] = e.state().riseMolecules3d([made], [b]);
    const of = (id: number) => !!e.state().molecules3d.find((m) => m.id === id)!.chipHidden;
    expect([of(again), of(other)]).toEqual([true, false]);
  });

  it("has no room kept for it, and words under its molecule stay as it goes and comes", () => {
    const e = editor(water(20));
    const [m] = e.ids;
    const under = e.state().addCaption("solvent W", 20, 14, undefined, undefined, undefined, undefined, { of: { molecule: m } });
    const at = () => e.state().captions.find((c) => c.id === under)!.y;
    const room = () => [framesChipRoom(e.state().molecules3d[0]), chipsUnder(e.state().molecules3d[0], e.state().molecules3d, {}).high, chipsUnder(e.state().molecules3d[0], e.state().molecules3d, {}).wide];
    expect(room().every((r) => r > 0)).toBe(true);
    e.state().setChipHidden3d([m], true);
    expect([at(), ...room()]).toEqual([14, 0, 0, 0]);
    e.state().setChipHidden3d([m], false);
    expect(at()).toBe(14);
  });
});
