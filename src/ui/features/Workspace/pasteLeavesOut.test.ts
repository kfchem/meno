import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "./document";
import { connectStoreToDocument, storeOf } from "./store";
import type { Atom, Bond, Drawn } from "./store/types";
import { readRecord, recordText } from "./utils/copyPaste";
import { linkOf, signatureOf } from "./utils/drawnLink";

// A drawing put down that leaves one of its atoms out - the star of an iron's bond to a ring that is not in the copy - and
// everything that comes with the drawing and names its atoms: words, a molecule in 3D, a cycle, a set's records, the record
// shown of a stack. Each names the atom it named, never the one after it.

const at = (id: number, el: string, x: number, y = 0, more: Partial<Atom> = {}): Atom => ({ id, el, x, y, r: 0.9, ...more });
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more });

/**
 * An iron whose ring (atoms 91 to 95) stayed behind, aminomethanol (C 3, O 4, N 5), and a stack of two records (F, Cl), the first shown.
 * The star stands among the atoms, before the O: on an empty page the C is given the number the star had.
 */
const drawing = () => ({
  atoms: [at(1, "Fe", -20), at(3, "C", 0), at(2, "*", -20, 2), at(4, "O", 1.5), at(5, "N", -1.5), at(6, "F", 30, 0, { stack: { id: 1, record: 0, shown: true } }), at(7, "Cl", 30, 0, { stack: { id: 1, record: 1 } })],
  bonds: [bond(11, 1, 2, { endpoints: [91, 92, 93, 94, 95] }), bond(12, 3, 4), bond(13, 3, 5)],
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

function page() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  // (the number the page has given the one atom of an element)
  const the = (el: string) => {
    const found = doc.getState().model.atoms.filter((a) => a.el === el);
    expect(found, el).toHaveLength(1);
    return found[0].id;
  };
  return { doc, st, the };
}

describe("a drawing put down without the star of a ring that stayed behind", () => {
  // (on an empty page, whose numbers the copy's own fall among, and on one that has others)
  for (const [where, before] of [["an empty page", 0], ["a page with a structure on it", 3]] as const) {
    it(`pasted on ${where}: what came with it names the atoms it named`, () => {
      const { doc, st, the } = page();
      if (before) st().pasteModel({ atoms: Array.from({ length: before }, (_, k) => at(k + 1, "S", 60 + 5 * k)), bonds: [] });
      const { atoms, bonds } = drawing();
      const record = {
        atoms,
        bonds,
        captions: [{ id: 1, x: 1.5, y: -3, text: "of the O", of: { atom: 4 } }],
        molecules3d: [{ ...water, at: { x: 0, y: 20 }, drawnFrom: [4, 3, null], drawnAs: signatureOf({ atoms, bonds }, [4, 3]) }],
        cycles: [{ id: 1, x: 0, y: -40, r: 6, ends: { "a5:hi": 0.25 } }],
        flow: { sets: [{ id: 1, name: "Mine", x0: -4, y0: -2, x1: 4, y1: 2, carried: [{ structure: [3, 4, 5], record: { from: ["given-1"] } }] }], steps: [], wires: [] },
      } as unknown as Drawn;
      st().pasteModel(readRecord(recordText(record))!);

      const [c, o, n] = [the("C"), the("O"), the("N")];
      const d = doc.getState();
      expect(d.model.atoms.some((a) => a.el === "*")).toBe(false);
      expect(d.captions?.map((w) => w.of)).toEqual([{ atom: o }]);
      const made = d.molecules3d![0];
      expect(made.drawnFrom).toEqual([o, c, null]);
      expect(linkOf(made, d.model)).toBe("live");
      expect(d.cycles?.map((w) => w.ends)).toEqual([{ [`a${n}:hi`]: 0.25 }]);
      const [member] = d.sets![0].members!;
      expect(member).toMatchObject({ structure: expect.arrayContaining([c, o, n]), record: { from: ["given-1"] } });
      // (the stack showing the record it showed)
      expect(st().model.atoms.filter((a) => a.stack).map((a) => a.el)).toEqual(["F"]);
      // (and one undo takes it all back)
      doc.undo();
      expect(doc.getState().model.atoms).toHaveLength(before);
      expect(doc.getState().captions ?? []).toEqual([]);
      doc.redo();
      expect(doc.getState().captions?.map((w) => w.of)).toEqual([{ atom: the("O") }]);
    });
  }

  it("opened as a file is: a stack in it shows the record it showed", () => {
    const { st } = page();
    st().appendModel(drawing());
    expect(st().model.atoms.filter((a) => a.stack).map((a) => a.el)).toEqual(["F"]);
  });

  it("drawn as the formula of a molecule in 3D: tied to the atoms its formula was drawn from", () => {
    const { doc, st, the } = page();
    st().pasteModel({ atoms: [], bonds: [], molecules3d: [{ ...water, at: { x: 0, y: 0 } }] });
    st().drawFormula3d(1, drawing(), [4, null, 5]);
    const made = doc.getState().molecules3d![0];
    expect(made.drawnFrom).toEqual([the("O"), null, the("N")]);
    expect(linkOf(made, doc.getState().model)).toBe("live");
  });
});
