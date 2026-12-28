// Every way of putting a structure on the page marks the atoms it brought as coming into view (utils/appear), so that the drawing grows them
// from their middle as a molecule in 3D is: a SMILES or a name from Quick Add, a file dropped or opened, several files, a record, a paste,
// a structure read from a figure. What a copy in hand is, a copy dragged, is not.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from "./store";
import { createWorkspaceDocument } from "./document";
import { putDownFound, putDownSmiles } from "./utils/quickAddSmiles";
import { putSeveral, putStructure, readOne } from "./utils/readEach";
import { processFileContent } from "./utils/io";
import { APPEAR_MS, stillAppearing } from "./utils/appear";
import type { Drawn, EditorState, Model } from "./store/types";

/** Three atoms in a row, made up. */
const drawn = (): Model => ({
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: 1.3, y: 0.75, r: 0.9, el: "C" },
    { id: 3, x: 2.6, y: 0, r: 0.9, el: "O" },
  ],
  bonds: [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1 },
  ],
});
/** An invented 2D molfile: ethanol's heavy atoms, flat. */
const flat = `ethanol, made up\n  Invented01012612002D\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0\n    0.8660    0.5000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0\n    1.7320    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0\n  1  2  1  0  0  0  0\n  2  3  1  0  0  0  0\nM  END\n`;

/**
 * The time these tests run at: it stands still but where a test moves it, so that a runner that stalls between two lines - for longer than
 * a structure takes to come into view - finds the same as one that does not.
 */
let now = 0;
beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  /** The ids of the atoms on the page, and whether every one of them is marked as coming into view. */
  const allMarked = () => st().model.atoms.length > 0 && st().model.atoms.every((a) => st().appeared[a.id] != null);
  const open = (at = { x: 0, y: 0 }) => {
    st().setQuickAdd({ at, x: 100, y: 100, within: { width: 800, height: 600 } });
    return st().quickAdd as NonNullable<EditorState["quickAdd"]>;
  };
  return { doc, store, st, allMarked, open };
}

describe("every path that puts a structure on the page marks it as coming into view", () => {
  it("a SMILES typed in Quick Add", () => {
    const { store, st, allMarked, open } = editor();
    expect(putDownSmiles(store, open(), drawn())).toBe(true);
    expect(st().model.atoms).toHaveLength(3);
    expect(allMarked()).toBe(true);
    expect(stillAppearing(st().appeared, now + APPEAR_MS - 1)).toBe(true);
  });

  it("a name looked up, with Quick Add still open and with it gone", () => {
    const a = editor();
    const asked = a.open();
    expect(putDownFound(a.store, asked, drawn(), "add compound", () => false)).toBe(true);
    expect(a.allMarked()).toBe(true);
    const b = editor();
    const gone = b.open({ x: 40, y: 40 });
    b.st().setQuickAdd(null);
    expect(putDownFound(b.store, gone, drawn(), "add compound", () => false)).toBe(true);
    expect(b.st().model.atoms).toHaveLength(3);
    expect(b.allMarked()).toBe(true);
  });

  it("a file dropped or opened (a structure's file read)", async () => {
    const { st, allMarked } = editor();
    putStructure(st(), await processFileContent("a.mol", flat), { x: 0, y: 0 }, false);
    expect(st().model.atoms).toHaveLength(3);
    expect(allMarked()).toBe(true);
    // (opened: in free space near the middle)
    const b = editor();
    putStructure(b.st(), await processFileContent("a.mol", flat), { x: 0, y: 0 }, "opened");
    expect(b.allMarked()).toBe(true);
  });

  it("several files together: a structure's file each, and a record", async () => {
    const { st, allMarked } = editor();
    const reads = await Promise.all([new File([flat], "a.mol"), new File([flat], "b.mol")].map((f) => readOne(f)));
    await putSeveral(st as never, reads, { x: 0, y: 0 }, { texts: () => {}, failed: () => {}, ask: async () => null });
    expect(st().model.atoms).toHaveLength(6);
    expect(allMarked()).toBe(true);
  });

  it("a paste, a record dropped, a conversation's drawing (the store's one call)", () => {
    const { st, allMarked } = editor();
    st().pasteModel({ ...drawn(), arrows: [], pluses: [] } as Drawn);
    expect(allMarked()).toBe(true);
  });

  it("a molecule in 3D drawn as a formula beside it", () => {
    const { st, allMarked } = editor();
    st().drawFormula3d(1, { atoms: [{ id: 7, x: -5, y: 0, r: 0.9, el: "O" }], bonds: [] }, [7, null, null, null, null]);
    expect(st().model.atoms).toHaveLength(1);
    expect(allMarked()).toBe(true);
  });

  it("a structure read from a figure (placeRead, putRead)", () => {
    const a = editor();
    expect(a.st().placeRead(drawn())).toBe(true);
    expect(a.allMarked()).toBe(true);
    const b = editor();
    b.st().putRead(drawn());
    expect(b.allMarked()).toBe(true);
  });
});

describe("a structure is marked before it is on the page", () => {
  const check = (name: string, put: (e: ReturnType<typeof editor>) => void | Promise<void>) =>
    it(name, async () => {
      const e = editor();
      const unmarked: number[] = [];
      e.store.subscribe((st) => {
        for (const a of st.model.atoms) if (st.appeared[a.id] == null) unmarked.push(a.id);
      });
      await put(e);
      expect(e.st().model.atoms.length).toBeGreaterThan(0);
      expect(unmarked).toEqual([]);
    });
  check("pasted", (e) => e.st().pasteModel({ ...drawn(), arrows: [], pluses: [] } as Drawn));
  check("opened from a file", async (e) => putStructure(e.st(), await processFileContent("a.mol", flat), { x: 0, y: 0 }, false));
  check("read from a figure", (e) => void e.st().placeRead(drawn()));
  check("drawn as a formula", (e) => e.st().drawFormula3d(1, { atoms: [{ id: 7, x: -5, y: 0, r: 0.9, el: "O" }], bonds: [] }, [7, null, null, null, null]));
  check("typed in Quick Add", (e) => void putDownSmiles(e.store, e.open(), drawn()));
});

describe("what is not a put-down is not marked", () => {
  it("a copy dragged, which is in hand where the pointer has it", () => {
    const { st } = editor();
    st().pasteModel({ ...drawn(), arrows: [], pluses: [] } as Drawn, undefined, "g1");
    expect(st().model.atoms).toHaveLength(3);
    expect(st().appeared).toEqual({});
  });

  it("an undo and a redo of a put-down: the redo brings it back growing in, as a put-down does (utils/appear `returnedNow`)", () => {
    const { doc, st, allMarked } = editor();
    st().pasteModel({ ...drawn(), arrows: [], pluses: [] } as Drawn);
    doc.undo();
    expect(st().model.atoms).toHaveLength(0);
    const marked = st().appeared;
    doc.redo();
    expect(st().model.atoms).toHaveLength(3);
    expect(allMarked()).toBe(true);
    expect(st().appeared).not.toBe(marked);
  });

  it("an undo of a delete brings the structure back growing in", () => {
    const { doc, st, allMarked } = editor();
    st().pasteModel({ ...drawn(), arrows: [], pluses: [] } as Drawn);
    st().deleteSelection();
    expect(st().model.atoms).toHaveLength(0);
    doc.undo();
    expect(st().model.atoms).toHaveLength(3);
    expect(allMarked()).toBe(true);
    expect(stillAppearing(st().appeared, now + APPEAR_MS - 1)).toBe(true);
  });

  it("an undo of a bond or an atom, which brings back part of a structure, and a file opened, mark nothing", () => {
    const { doc, st } = editor();
    st().pasteModel({ ...drawn(), arrows: [], pluses: [] } as Drawn);
    const marked = st().appeared;
    st().deleteAtom(3);
    doc.undo();
    expect(st().model.atoms).toHaveLength(3);
    expect(st().appeared).toBe(marked);
    doc.reset(createWorkspaceDocument().getState());
    expect(st().appeared).toBe(marked);
  });
});
