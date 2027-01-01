import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { changesByStructure, notesShown } from "../utils/configurationNotes";
import { unwedgedMark } from "../utils/layoutMarks";
import { structureNoteSays, structureNotesOf } from "../utils/layoutNotes";
import { noticeOf } from "../utils/molecule3d";
import { NOTES_KEPT, watchConfiguration } from "./watch";

// A change of configuration an edit made is said by its structure's one mark at its top right (the warning sign), its words in the
// mark's tip - never a pill over the drawing - and the mark stays while the structure is as the edit left it: an undo takes it away, a
// redo brings it back, another edit of the structure lets it go, an edit elsewhere leaves it be.

/** (R)-butan-2-ol drawn flat, its OH on a wedge toward the viewer: C2 (id 1) with its methyl (2), its ethyl's CH2 (3) and CH3 (5), and its OH (4). */
function butanol(dx = 0, id0 = 0): Model {
  const p = (deg: number, r = L) => ({ x: dx + r * Math.cos((deg * Math.PI) / 180), y: r * Math.sin((deg * Math.PI) / 180) });
  const at = (id: number, q: { x: number; y: number }, el = "C") => ({ id: id0 + id, ...q, r: 0.9, el });
  const c3 = p(330);
  return {
    atoms: [at(1, p(0, 0)), at(2, p(210)), at(3, c3), at(4, p(90), "O"), at(5, { x: c3.x + L * Math.cos(Math.PI / 6), y: c3.y + L * Math.sin(Math.PI / 6) })],
    bonds: [
      { id: id0 + 10, a: id0 + 1, b: id0 + 2, order: 1 },
      { id: id0 + 11, a: id0 + 1, b: id0 + 3, order: 1 },
      { id: id0 + 12, a: id0 + 1, b: id0 + 4, order: 1, stereo: "up", narrow: id0 + 1 },
      { id: id0 + 13, a: id0 + 3, b: id0 + 5, order: 1 },
    ],
  };
}

/** The methyl of the butanol at `dx` (atom `id0 + 2`) dragged over to the other side of its C2-C3 bond: R to S. */
const across = (dx = 0, id0 = 0) => [{ id: id0 + 2, x: dx + L * 0.9, y: L * 0.5 }];

function page(model: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 200 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const stop = watchConfiguration(store, doc);
  /** Each structure's mark as the page draws it now (components/FigureNotes2D): its sign and the words of its tip; none where it says nothing. */
  const marks = () => {
    const m = store.getState().model;
    return structureNotesOf(m, changesByStructure(notesShown(store.getState().configurationNotes))).map((n) => {
      const says = structureNoteSays(n, "scheme.pdf");
      return { atoms: [...n.atoms].sort((p, q) => p - q), ...noticeOf(says.warnings, says.info)! };
    });
  };
  return { doc, store, stop, marks };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("a change of configuration, said by its structure's mark", () => {
  it("says a real inversion - the methyl dragged across: C2: R, now S - by the one warning sign of its structure, its words in the tip", async () => {
    const { store, marks, stop } = page(butanol());
    expect(marks()).toEqual([]);
    store.getState().moveAtoms(across(), "drag-1");
    await vi.runAllTimersAsync();
    expect(marks()).toEqual([{ atoms: [1, 2, 3, 4, 5], sign: "warning", words: "C2: R, now S" }]);
    stop();
  });

  it("goes with an undo, which gives the configuration back, and comes back with the redo", async () => {
    const { store, doc, marks, stop } = page(butanol());
    store.getState().moveAtoms(across(), "drag-1");
    await vi.runAllTimersAsync();
    expect(marks()).toHaveLength(1);
    doc.undo();
    await vi.runAllTimersAsync();
    expect(marks()).toEqual([]);
    doc.redo();
    await vi.runAllTimersAsync();
    expect(marks()).toEqual([{ atoms: [1, 2, 3, 4, 5], sign: "warning", words: "C2: R, now S" }]);
    stop();
  });

  it("goes once the structure is edited again, and stays through an edit of another structure and its undo", async () => {
    const { store, doc, marks, stop } = page({ atoms: [...butanol().atoms, ...butanol(6 * L, 20).atoms], bonds: [...butanol().bonds, ...butanol(6 * L, 20).bonds] });
    store.getState().moveAtoms(across(), "drag-1");
    await vi.runAllTimersAsync();
    expect(marks().map((m) => m.words)).toEqual(["C2: R, now S"]);
    // (the other butanol's ethyl end moved: an edit elsewhere, and its undo)
    store.getState().moveAtoms([{ id: 25, x: 6 * L + 2 * L, y: -L }], "drag-2");
    await vi.runAllTimersAsync();
    expect(marks().map((m) => m.atoms)).toEqual([[1, 2, 3, 4, 5]]);
    doc.undo();
    await vi.runAllTimersAsync();
    expect(marks().map((m) => m.atoms)).toEqual([[1, 2, 3, 4, 5]]);
    // (the first butanol's own ethyl end moved: edited again - its configuration as it is now, nothing more said of it)
    store.getState().moveAtoms([{ id: 5, x: 2 * L, y: -L }], "drag-3");
    await vi.runAllTimersAsync();
    expect(marks()).toEqual([]);
    // (that edit undone: the structure as the drag across left it, and its mark back)
    doc.undo();
    await vi.runAllTimersAsync();
    expect(marks().map((m) => m.words)).toEqual(["C2: R, now S"]);
    stop();
  });

  it("is tied to the structure as its own step left it: a later step of the same look that edits the structure again lets it go", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { store, doc, marks, stop } = page(butanol());
    // (two steps before the page is idle: Meno's move turns the wedge to a hash, then the ethyl's end is moved)
    doc.edit("clean up", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((b) => (b.id === 12 ? { ...b, stereo: "down" as const } : b)) } }));
    store.getState().moveAtoms([{ id: 5, x: 2 * L, y: -L }], "drag-2");
    await vi.runAllTimersAsync();
    expect(store.getState().configurationNotes.map((n) => n.text)).toEqual(["changed by Clean-up: C2: R, now S"]);
    expect(marks()).toEqual([]);
    // (the move undone: the structure as the move of Meno's left it, and its mark)
    doc.undo();
    await vi.runAllTimersAsync();
    expect(marks().map((m) => m.words)).toEqual(["changed by Clean-up: C2: R, now S"]);
    warn.mockRestore();
    stop();
  });

  it("is one mark with what the layout left marked: the change first, then the layout's line", async () => {
    const m = butanol();
    // (the ethyl's CH2 left with its wedges taken off by a layout: its mark, standing while the atom is as it was left)
    m.atoms = m.atoms.map((a) => (a.id === 3 ? { ...a, unsure: unwedgedMark(a, m.bonds, "two of its bonds in line") } : a));
    const { store, marks, stop } = page(m);
    const layout = "1 atom's wedges taken off: they said no configuration (ringed)";
    expect(marks()).toEqual([{ atoms: [1, 2, 3, 4, 5], sign: "warning", words: layout }]);
    store.getState().moveAtoms(across(), "drag-1");
    await vi.runAllTimersAsync();
    expect(marks()).toEqual([{ atoms: [1, 2, 3, 4, 5], sign: "warning", words: `C2: R, now S\n${layout}` }]);
    stop();
  });

  it("turns a structure read from a figure's grey ring into the warning sign, saying the change first and where it came from in grey", async () => {
    const m = butanol();
    m.atoms = m.atoms.map((a) => ({ ...a, seen: { sha256: "f".repeat(64), page: 1, x: 0, y: 0, bond: 1 } }));
    const { store, doc, marks, stop } = page(m);
    expect(marks()).toEqual([{ atoms: [1, 2, 3, 4, 5], sign: "info-ring", words: "From scheme.pdf, p. 2" }]);
    store.getState().moveAtoms(across(), "drag-1");
    await vi.runAllTimersAsync();
    expect(marks()).toEqual([{ atoms: [1, 2, 3, 4, 5], sign: "warning", words: "C2: R, now S\nFrom scheme.pdf, p. 2" }]);
    doc.undo();
    await vi.runAllTimersAsync();
    expect(marks()).toEqual([{ atoms: [1, 2, 3, 4, 5], sign: "info-ring", words: "From scheme.pdf, p. 2" }]);
    stop();
  });

  it("says a change one of Meno's moves made as that move's, by each structure it turned, and logs the move", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { doc, marks, stop } = page({ atoms: [...butanol().atoms, ...butanol(6 * L, 20).atoms], bonds: [...butanol().bonds, ...butanol(6 * L, 20).bonds] });
    // (a Clean-up that made the one wedge a hash and the other plain: what it must never do)
    const to = { 12: "down", 32: "none" } as Record<number, "down" | "none">;
    doc.edit("clean up", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((b) => (to[b.id] ? { ...b, stereo: to[b.id] } : b)) } }));
    await vi.runAllTimersAsync();
    expect(marks()).toEqual([
      { atoms: [1, 2, 3, 4, 5], sign: "warning", words: "changed by Clean-up: C2: R, now S" },
      { atoms: [21, 22, 23, 24, 25], sign: "warning", words: "changed by Clean-up: C2: R, now unspecified" },
    ]);
    expect(warn).toHaveBeenCalledWith("Meno: Clean-up changed a configuration");
    warn.mockRestore();
    stop();
  });

  it("says every change one edit made in a structure by its one mark, a line to each", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // (two butanols joined by their ethyls' ends: one structure, its centres 1 and 21)
    const two = { atoms: [...butanol().atoms, ...butanol(6 * L, 20).atoms], bonds: [...butanol().bonds, ...butanol(6 * L, 20).bonds, { id: 40, a: 5, b: 25, order: 1 as const }] };
    const { doc, marks, stop } = page(two);
    const to = { 12: "down", 32: "none" } as Record<number, "down" | "none">;
    doc.edit("clean up", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((b) => (to[b.id] ? { ...b, stereo: to[b.id] } : b)) } }));
    await vi.runAllTimersAsync();
    const said = marks();
    expect(said).toHaveLength(1);
    expect(said[0].atoms).toEqual([1, 2, 3, 4, 5, 21, 22, 23, 24, 25]);
    expect(said[0].sign).toBe("warning");
    expect(said[0].words.split("\n")).toHaveLength(2);
    expect(said[0].words.split("\n").every((w) => w.startsWith("changed by Clean-up: C"))).toBe(true);
    expect(said[0].words).toMatch(/R, now S/);
    expect(said[0].words).toMatch(/R, now unspecified/);
    warn.mockRestore();
    stop();
  });

  it("lets every note go for a drawing put in anew - a file opened - and keeps the latest only", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { store, doc, marks, stop } = page(butanol());
    // (the wedge turned to a hash and back by Meno's move, NOTES_KEPT + 1 times: each a change)
    const first: number[] = [];
    for (let k = 0; k <= NOTES_KEPT; k++) {
      const to = k % 2 ? ("up" as const) : ("down" as const);
      doc.edit("clean up", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((b) => (b.id === 12 ? { ...b, stereo: to } : b)) } }));
      await vi.runAllTimersAsync();
      if (k < 2) first.push(store.getState().configurationNotes[k].id);
    }
    const notes = store.getState().configurationNotes;
    expect(notes).toHaveLength(NOTES_KEPT);
    // (the latest kept: the last turn, back to the hash, S - the first let go, the second the oldest kept)
    expect(notes[notes.length - 1].text).toBe("changed by Clean-up: C2: R, now S");
    expect(notes.map((n) => n.id)).not.toContain(first[0]);
    expect(notes[0].id).toBe(first[1]);
    expect(marks().map((m) => m.words)).toEqual(["changed by Clean-up: C2: R, now S"]);
    doc.reset({ ...doc.getState(), model: butanol() });
    await vi.runAllTimersAsync();
    expect(store.getState().configurationNotes).toEqual([]);
    expect(marks()).toEqual([]);
    warn.mockRestore();
    stop();
  });
});
