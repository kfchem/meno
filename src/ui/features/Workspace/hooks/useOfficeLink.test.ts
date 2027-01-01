import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { readRecord } from "../utils/copyPaste";
import { HOLDS_MORE_SAID, linkToOffice } from "./useOfficeLink";
import "../../../../testing/exportingThere";

// (the molecules in 3D drawn as the canvas draws them - a test has no WebGL: a stand-in canvas where they are, or, `drawn` false, none)
const drawing = vi.hoisted(() => ({ drawn: true }));
vi.mock("../render3d", async (real) => {
  const own = await real<typeof import("../render3d")>();
  const { solidsBounds } = await import("../../../../lib/chem/layout2d");
  const drawn = (_ms: unknown, layout: { solids?: Parameters<typeof solidsBounds>[0] }) => {
    const bounds = drawing.drawn ? solidsBounds(layout.solids ?? []) : null;
    return bounds && { canvas: {} as HTMLCanvasElement, bounds, pxPerWorld: 1 };
  };
  return {
    ...own,
    solidsDrawnInSteps: async (ms: unknown, layout: { solids?: Parameters<typeof solidsBounds>[0] }) => drawn(ms, layout),
    solidsImageOn: async (d: { bounds: { min: { x: number; y: number }; max: { x: number; y: number } } }, layout: { solidsImage?: unknown }) => {
      layout.solidsImage = { href: "data:image/png;base64,AAAA", bounds: d.bounds };
      return new Uint8Array([137, 80, 78, 71]);
    },
    solidsPicture: (d: { bounds: unknown }, png: Uint8Array) => ({ png, rgba: new Uint8Array(4), width: 1, height: 1, bounds: d.bounds }),
  };
});

const water = {
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
    { el: "H", x: -0.76, y: 0.59, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
};

/** A canvas opened from a document holding a molecule in 3D, linked back to it: what it is sent. */
function opened(withDrawing: boolean) {
  const doc = createWorkspaceDocument();
  doc.edit("open", (d) => addMolecule3d(d, { ...water, at: { x: 0, y: 0 } }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  if (withDrawing) store.getState().addAtom(10, 0, "C");
  const sent: string[] = [];
  // (`refuses`: the document takes nothing, as one closed meanwhile)
  // (`slow`: what it is given is on its way till that ends)
  const document = { refuses: false, slow: undefined as Promise<void> | undefined };
  const { stop, sendNow } = linkToOffice(
    store,
    async (record) => {
      await document.slow;
      if (document.refuses) throw new Error("made up: the document is closed");
      sent.push(record);
    },
    doc,
  );
  return { doc, state: () => store.getState(), sent, stop, sendNow, document, changed: () => doc.history().dirty };
}

/** Long enough for the drawing to settle and its picture to be made. */
const settle = () => vi.advanceTimersByTimeAsync(1000);

describe("the link back to a document", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    drawing.drawn = true;
  });

  it("sends nothing for what the document gave the canvas", async () => {
    const { sent, stop } = opened(true);
    await settle();
    expect(sent).toEqual([]);
    stop();
  });

  it("sends the molecules in 3D with the drawing, turned as they are", async () => {
    const { state, sent, stop } = opened(true);
    await settle();
    state().addAtom(12, 0, "N");
    await settle();
    expect(sent).toHaveLength(1);
    const record = readRecord(sent[0])!;
    expect(record.atoms).toHaveLength(2);
    expect(record.molecules3d).toHaveLength(1);
    state().setTurn3d(1, [0, 1, 0, 0]);
    await settle();
    expect(sent).toHaveLength(2);
    expect(readRecord(sent[1])!.molecules3d![0].turn).toEqual([0, 1, 0, 0]);
    stop();
  });

  it("sends a document holding only a molecule in 3D its changes", async () => {
    const { state, sent, stop } = opened(false);
    await settle();
    state().moveMolecule3d(1, { x: 3, y: 1 });
    await settle();
    expect(sent).toHaveLength(1);
    const record = readRecord(sent[0])!;
    expect(record.atoms).toEqual([]);
    expect(record.molecules3d![0].at).toMatchObject({ x: 3, y: 1 });
    stop();
  });

  it("leaves the document its picture where the molecules in 3D could not be drawn, and sends the next change's", async () => {
    const { state, sent, stop } = opened(true);
    await settle();
    drawing.drawn = false;
    state().addAtom(12, 0, "N");
    await settle();
    expect(sent).toEqual([]);
    drawing.drawn = true;
    state().moveMolecule3d(1, { x: 3, y: 1 });
    await settle();
    expect(sent).toHaveLength(1);
    expect(readRecord(sent[0])!.atoms).toHaveLength(2);
    stop();
  });

  it("sends nothing once a change is undone back to what was sent", async () => {
    const { doc, state, sent, stop } = opened(false);
    await settle();
    state().moveMolecule3d(1, { x: 3, y: 1 });
    state().moveMolecule3d(1, { x: 0, y: 0 });
    await settle();
    expect(sent).toEqual([]);
    expect(doc.getState().molecules3d).toHaveLength(1);
    stop();
  });
});

describe("the link back to an Office document, as the canvas changes", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const settle = () => vi.advanceTimersByTimeAsync(1000);

  it("sends words, a shape or writing by hand added alone - all of it what the document shows", async () => {
    for (const add of [
      (st: ReturnType<ReturnType<typeof opened>["state"]>) => st.addCaption("NaH, THF", 5, 5),
      (st: ReturnType<ReturnType<typeof opened>["state"]>) => st.addShape({ kind: "rect", x0: 0, y0: 0, x1: 20, y1: 10 }),
      (st: ReturnType<ReturnType<typeof opened>["state"]>) => st.writeStroke({ pen: "pen", width: 1 }, { points: [0, 0, 0.5, 1, 1, 0.5, 2, 0, 0.5] }),
    ]) {
      const { state, sent, stop } = opened(true);
      await settle();
      const before = sent.length;
      add(state());
      await settle();
      expect(sent.length).toBe(before + 1);
      stop();
    }
  });
});

describe("Save in a canvas opened from an Office document", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const settle = () => vi.advanceTimersByTimeAsync(1000);
  /** What `sending` comes to, no time gone by for the drawing to settle in. */
  const atOnce = async <T>(sending: Promise<T>) => {
    let ended: { value: T } | { error: Error } | undefined;
    sending.then((value) => (ended = { value }), (error: Error) => (ended = { error }));
    await vi.advanceTimersByTimeAsync(100);
    return ended;
  };

  it("sends what is not sent yet at once, and once; the tab is marked as changed only till the document has it", async () => {
    const { state, sent, stop, sendNow, changed } = opened(true);
    await settle();
    expect(changed()).toBe(false);
    state().addAtom(12, 0, "N");
    expect(changed()).toBe(true);
    expect(await atOnce(sendNow())).toEqual({ value: true });
    expect([sent.length, readRecord(sent[0])!.atoms.length, changed()]).toEqual([1, 2, false]);
    await settle();
    expect(await atOnce(sendNow())).toEqual({ value: true });
    expect(sent).toHaveLength(1);
    // (a change sent by itself likewise)
    state().addAtom(14, 0, "O");
    await settle();
    expect([sent.length, changed()]).toEqual([2, false]);
    stop();
  });

  it("says why where the document does not take it, the tab still marked, and sends it again when asked again", async () => {
    const { state, sent, stop, sendNow, document, changed } = opened(true);
    await settle();
    document.refuses = true;
    state().addAtom(12, 0, "N");
    await settle();
    expect([sent.length, changed()]).toEqual([0, true]);
    expect(await atOnce(sendNow())).toEqual({ error: new Error("made up: the document is closed") });
    expect(changed()).toBe(true);
    document.refuses = false;
    expect(await atOnce(sendNow())).toEqual({ value: true });
    expect([sent.length, changed()]).toEqual([1, false]);
    stop();
  });

  it("sends the drawing, and says that the rest is not in it, where there is a text on the canvas", async () => {
    const { state, sent, stop, sendNow, changed } = opened(true);
    await settle();
    state().newText({ x: 40, y: 0 });
    state().addAtom(12, 0, "N");
    expect(await atOnce(sendNow())).toEqual({ error: new Error(HOLDS_MORE_SAID) });
    expect([sent.length, changed()]).toEqual([1, true]);
    stop();
  });
});

describe("a canvas opened from an Office document and saved as a workspace since", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const settle = () => vi.advanceTimersByTimeAsync(1000);
  /** One saved to a file, the document and the file having all of it; `saves`, that file written with what there is. */
  const saved = async () => {
    const got = opened(true);
    await settle();
    const saves = () => got.state().markSavedAs("C:\\w\\run.meno", got.state().writing());
    saves();
    expect(got.changed()).toBe(false);
    return { ...got, saves };
  };

  it("stays marked till its file has the change, though the document has taken it by itself", async () => {
    const { state, sent, stop, changed, saves } = await saved();
    state().addAtom(12, 0, "N");
    await settle();
    expect([sent.length, changed()]).toEqual([1, true]);
    saves();
    expect(changed()).toBe(false);
    stop();
  });

  it("stays marked till the document has the change, though its file has it, and goes on so where that takes nothing", async () => {
    const { state, sent, stop, sendNow, changed, saves, document } = await saved();
    state().addAtom(12, 0, "N");
    saves();
    expect(changed()).toBe(true);
    await settle();
    expect([sent.length, changed()]).toEqual([1, false]);
    document.refuses = true;
    state().addAtom(14, 0, "O");
    saves();
    await settle();
    expect([sent.length, changed()]).toEqual([1, true]);
    // (asked again, and taken)
    document.refuses = false;
    await Promise.all([sendNow(true), settle()]);
    expect([sent.length, changed()]).toEqual([2, false]);
    stop();
  });

  it("undone back to what its file has, stays marked till the document has that again", async () => {
    const { doc, state, sent, stop, changed } = await saved();
    state().addAtom(12, 0, "N");
    // (undone before it went: both have it)
    doc.undo();
    expect(changed()).toBe(false);
    doc.redo();
    await settle();
    doc.undo();
    expect([sent.length, changed()]).toEqual([1, true]);
    await settle();
    expect([sent.length, readRecord(sent[1])!.atoms.length, changed()]).toEqual([2, 1, false]);
    stop();
  });

  it("undone while the change is on its way to the document, is marked till that has what there is now; with no file, as before", async () => {
    for (const file of [true, false]) {
      const { doc, state, sent, stop, sendNow, changed, document } = file ? await saved() : opened(true);
      await settle();
      let arrives = () => {};
      document.slow = new Promise<void>((r) => (arrives = r));
      state().addAtom(12, 0, "N");
      const sending = sendNow(true);
      await vi.advanceTimersByTimeAsync(100);
      doc.undo();
      expect([sent.length, changed()], String(file)).toEqual([0, file]);
      arrives();
      await sending;
      await settle();
      expect([sent.length, readRecord(sent[1])!.atoms.length, changed()], String(file)).toEqual([2, 1, false]);
      stop();
    }
  });

  it("holds the texts the document cannot: nothing is said of them, and the mark is the file's", async () => {
    const { state, sent, stop, sendNow, changed, saves } = await saved();
    state().newText({ x: 40, y: 0 });
    saves();
    // (nothing of it the document takes: nothing to send)
    expect(changed()).toBe(false);
    state().addAtom(12, 0, "N");
    saves();
    await Promise.all([sendNow(true).then((has) => expect(has).toBe(true)), settle()]);
    expect([sent.length, changed()]).toEqual([1, false]);
    stop();
  });

  it("is marked as changed by nothing but a change: not by a molecule in 3D turned, which goes to the document as before", async () => {
    const { doc, state, sent, stop, changed } = await saved();
    const marks: boolean[] = [];
    doc.subscribe(() => marks.push(changed()));
    state().setTurn3d(1, [0, 1, 0, 0]);
    await settle();
    expect([sent.length, marks.includes(true), changed()]).toEqual([1, false, false]);
    stop();
  });

  it("is a tab like any other once there is no link any more", async () => {
    const { state, stop, changed, saves, document } = await saved();
    document.refuses = true;
    state().addAtom(12, 0, "N");
    saves();
    await settle();
    expect(changed()).toBe(true);
    stop();
    expect(changed()).toBe(false);
  });

  it("emptied, leaves the document the last picture it had, and is saved as its file is", async () => {
    const { doc, sent, stop, changed, saves } = await saved();
    doc.edit("empty", (d) => ({ ...d, model: { ...d.model, atoms: [], bonds: [] }, molecules3d: [] }));
    saves();
    await settle();
    expect([sent.length, changed()]).toEqual([0, false]);
    stop();
  });
});
