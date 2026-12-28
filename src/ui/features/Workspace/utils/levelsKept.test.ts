import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Drawn } from "../store/types";
import { readRecord, recordText } from "./copyPaste";
import { anyLevel, atomLevels, PAGE_LISTS, listed } from "./pageOrder";
import { readWorkspace, workspaceText } from "./workspace";

const water = {
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
  ],
  bonds: [{ a1: 0, a2: 1, order: 1 }],
};

/** A page with one thing of each kind that is drawn on it. */
function canvas() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtom(1.8, 0, "C");
  st().addBond(a, b, 1);
  st().addAtom(9, 9, "O");
  st().pasteModel({
    atoms: [],
    bonds: [],
    pluses: [{ id: 1, x: 6, y: -4 }],
    captions: [{ id: 1, x: 2, y: -6, text: "words" }],
    shapes: [{ id: 1, kind: "rect", x0: -2, y0: -2, x1: 3, y1: 2, fill: "#ffe08a" }],
    inks: [{ id: 1, pen: "pen", width: 1, strokes: [{ points: [0, 5, 0.5, 1, 6, 0.5] }] }],
    cycles: [{ id: 1, x: 20, y: 0, r: 3 }],
    molecules3d: [{ ...water, at: { x: 40, y: 0 } }],
  } as unknown as Drawn);
  st().addArrow(0, -4);
  st().addPictures([{ name: "p.png", sha256: "a".repeat(64), media: "image/png", width: 40, height: 30 }], { x: 60, y: 0 });
  st().addPdfs([{ name: "p.pdf", sha256: "b".repeat(64), pages: [[595, 842]] }], { x: 100, y: 0 });
  st().addTexts([{ name: "t.txt", text: "words" }], { x: 160, y: 0 });
  return { doc, st, a, b };
}

describe("a page's order, kept", () => {
  it("is in the workspace's file and in what is copied: each thing on its level, a structure on one", () => {
    const { st, a, b } = canvas();
    const lists = PAGE_LISTS.map(([list]) => list).filter((l) => listed(st(), l).length);
    expect(lists).toEqual(["pdfs", "texts", "pictures", "shapes", "inks", "cycles", "arrows", "pluses", "captions", "molecules3d"]);
    // (each in turn over everything, so that none is on another's level)
    for (const list of [...lists].reverse()) st().orderThings({ [list]: listed(st(), list).map((x) => x.id) }, true);
    st().orderThings({ atoms: [a] }, true);
    const levels = Object.fromEntries(lists.map((l) => [l, listed(st(), l)[0].level ?? 0]));
    // (from the back now: a molecule in 3D, words, a plus, an arrow, a cycle, ink, a shape, a picture, a text, a PDF - ink over a cycle as it is by its kind, on one level with it)
    expect(levels).toEqual({ molecules3d: 0, captions: 1, pluses: 2, arrows: 3, cycles: 4, inks: 4, shapes: 5, pictures: 6, texts: 7, pdfs: 8 });
    const top = atomLevels(st().model).get(a)!;
    // (over the PDF, as a structure is by its kind: on its level)
    expect(top).toBe(8);
    expect(atomLevels(st().model).get(b)).toBe(top);

    const file = readWorkspace(workspaceText(st(), new Set(), ["c".repeat(64)]))!;
    const copied = readRecord(
      recordText({
        ...st().model,
        arrows: st().arrows,
        pluses: st().pluses,
        captions: st().captions,
        shapes: st().shapes,
        inks: st().inks,
        cycles: st().cycles,
        pictures: st().pictures,
        molecules3d: file.drawn.molecules3d,
      } as unknown as Drawn),
    )!;
    // (a PDF and a text on the page are the workspace's own lists, not the drawing's; a copy takes neither here)
    const kept = { ...file.drawn, pdfs: file.pdfs, texts: file.texts };
    for (const back of [kept, copied] as unknown as Record<string, { level?: number }[] | undefined>[]) {
      const has = lists.filter((l) => back[l]?.length);
      expect(has).toEqual(back === (kept as unknown) ? lists : lists.slice(2));
      for (const l of has) expect([l, back[l]![0].level ?? 0]).toEqual([l, levels[l]]);
      expect(back.atoms!.map((x) => x.level)).toEqual([top, top, undefined]);
    }
  });

  it("says nothing on a page nothing was moved on: its file is as it was before there were levels", () => {
    const { st } = canvas();
    expect(anyLevel(st())).toBe(false);
    expect(workspaceText(st())).not.toContain('"level"');
  });

  it("is one step, undone and done again", () => {
    const { doc, st, a } = canvas();
    const before = st().shapes;
    st().orderThings({ shapes: before.map((s) => s.id) }, true);
    expect(st().shapes[0].level).toBe(1);
    doc.undo();
    expect(st().shapes).toEqual(before);
    expect(anyLevel(st())).toBe(false);
    doc.redo();
    expect(st().shapes[0].level).toBe(1);
    // (there already: no step)
    const steps = doc.getState();
    st().orderThings({ shapes: before.map((s) => s.id) }, true);
    expect(doc.getState()).toBe(steps);
    expect(atomLevels(st().model).get(a)).toBeUndefined();
  });
});

describe("what is put on a page with something brought to the front", () => {
  const filled = () => {
    const page = canvas();
    page.st().orderThings({ shapes: page.st().shapes.map((s) => s.id) }, true);
    return page;
  };

  it("lies on what it is put on", () => {
    const { st } = filled();
    const on = st().addCaption("on it", 0, 0);
    const off = st().addCaption("off it", 60, 60);
    const level = (id: number) => st().captions.find((c) => c.id === id)?.level;
    expect(level(on)).toBe(1);
    expect(level(off)).toBeUndefined();
  });

  it("is all on one level where it is drawn onto a structure", () => {
    const { st, b } = filled();
    st().orderThings({ atoms: [b] }, true);
    const up = atomLevels(st().model).get(b)!;
    expect(up).toBe(1);
    const c = st().addAtom(12, 0, "C");
    st().addBond(b, c, 1);
    expect(st().model.atoms.find((x) => x.id === c)!.level).toBe(up);
  });
});
