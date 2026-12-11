import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { centredAt, partToCopy, readRecord, recordText } from "../utils/copyPaste";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawnOf } from "../fileActions";
import { compoundNumbers, schemeArrows } from "../utils/compoundNumbers";
import { drawnStructureBox } from "../utils/tiedCaptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";

const FONT = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)).fontPx;

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, st: () => store.getState() };
}

const C = (x: number, y: number) => ({ x, y, r: 0.9, el: "C" });
const O = (x: number, y: number) => ({ x, y, r: 0.9, el: "O" });
const N = (x: number, y: number) => ({ x, y, r: 0.9, el: "N" });

// (a two-step scheme - ethanol to acetaldehyde to acetic acid - and, a row below, a step from ethanol to ethylamine)
function scheme() {
  const e = editor();
  const atoms = [
    C(0, 0), C(1.56, 0.9), O(3.12, 0),
    C(11, 0), C(12.56, 0.9), O(14.12, 0),
    C(22, 0), C(23.56, 0.9), O(25.12, 0), O(23.56, 2.7),
    C(0, -10), C(1.56, -9.1), O(3.12, -10),
    C(11, -10), C(12.56, -9.1), N(14.12, -10),
  ].map((a, i) => ({ id: i + 1, ...a }));
  const bond = (a: number, b: number, order = 1) => ({ a, b, order });
  const bonds = [
    bond(1, 2), bond(2, 3),
    bond(4, 5), bond(5, 6, 2),
    bond(7, 8), bond(8, 9, 2), bond(8, 10),
    bond(11, 12), bond(12, 13),
    bond(14, 15), bond(15, 16),
  ].map((b, i) => ({ id: 100 + i, ...b }));
  const arrow = (x: number, y: number) => ({ x, y, angle: 0, length: 4 });
  e.st().putRead({ atoms, bonds } as never, { arrows: [arrow(7, 0.45), arrow(18, 0.45), arrow(7, -9.55)], pluses: [], captions: [] });
  const ids = e.st().model.atoms.map((a) => a.id);
  const [A, B, Cc, A2, D] = [ids.slice(0, 3), ids.slice(3, 6), ids.slice(6, 10), ids.slice(10, 13), ids.slice(13, 16)];
  const [a1, a2, a3] = e.st().arrows.map((a) => a.id);
  e.st().clearSel();
  return { ...e, A, B, C: Cc, A2, D, a1, a2, a3 };
}

type St = ReturnType<ReturnType<typeof editor>["st"]>;
const numberOf = (st: () => St, ids: number[]) => st().captions.find((c) => c.number && c.of && "atom" in c.of && ids.includes(c.of.atom));

describe("a scheme's compounds numbered", () => {
  it("are those of the scheme of the arrow asked on: the steps joined by a compound they share, or the arrows selected", () => {
    const { st, a1, a2, a3 } = scheme();
    expect(schemeArrows(st(), a1, new Set())).toEqual([a1, a2]);
    expect(schemeArrows(st(), a3, new Set())).toEqual([a3]);
    expect(schemeArrows(st(), a1, new Set([a1, a3]))).toEqual([a1, a3]);
  });

  it("are none by an arrow with no compound at either end, nor by resonance forms' two-headed arrow", () => {
    const { st } = scheme();
    const lone = st().addArrow(100, 100);
    expect(schemeArrows(st(), lone, new Set())).toEqual([]);
    const page = { ...st(), arrows: st().arrows.map((a) => ({ ...a, heads: 2 as const })) };
    expect(schemeArrows(page, page.arrows[0].id, new Set())).toEqual([]);
  });

  it("are 1, 2, 3 in reading order, bold, centred under each a line below it, belonging to it, in one step", () => {
    const { doc, st, A, B, C: Cc, a1, a2 } = scheme();
    const depth = doc.history().undoDepth;
    st().numberCompounds([a1, a2]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(doc.history().undoLabel).toBe("number compounds");
    for (const [ids, text] of [[A, "1"], [B, "2"], [Cc, "3"]] as const) {
      const words = numberOf(st, [...ids])!;
      const box = drawnStructureBox(st().model, new Set(ids), doc.getState().style)!;
      expect(words).toMatchObject({ text, number: true, marks: [{ from: 0, to: 1, bold: true }] });
      expect(words.x).toBeCloseTo((box.x0 + box.x1) / 2, 9);
      expect(words.y).toBeCloseTo(box.y0 - FONT, 9);
    }
    // (asked again with every number right: nothing, no step)
    st().numberCompounds([a1, a2]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(st().captions).toEqual([]);
  });

  it("asked again, are written anew where they stand; a compound drawn twice has one number", () => {
    const { doc, st, A, A2, D, a1, a2, a3 } = scheme();
    st().numberCompounds([a3]);
    const was = numberOf(st, D)!;
    expect([numberOf(st, A2)!.text, was.text]).toEqual(["1", "2"]);
    st().numberCompounds([a1, a2, a3]);
    expect([numberOf(st, A)!.text, numberOf(st, A2)!.text]).toEqual(["1", "1"]);
    expect(numberOf(st, D)).toMatchObject({ id: was.id, x: was.x, y: was.y, text: "4", marks: [{ from: 0, to: 1, bold: true }] });
    expect(st().captions.filter((c) => c.number)).toHaveLength(5);
    doc.undo();
    expect(numberOf(st, D)!.text).toBe("2");
    expect(compoundNumbers(st(), [a1, a2, a3]).map((c) => c.number)).toEqual([1, 1, 2, 3, 4]);
  });

  it("go under words typed under a structure, and leave those as they are", () => {
    const { doc, st, C: Cc, a1, a2 } = scheme();
    const box = drawnStructureBox(st().model, new Set(Cc), doc.getState().style)!;
    const typed = st().addCaption("crude", (box.x0 + box.x1) / 2, box.y0 - FONT, undefined, undefined, undefined, undefined, { of: { atom: Cc[0] } });
    const before = st().captions.find((c) => c.id === typed)!;
    st().numberCompounds([a1, a2]);
    expect(st().captions.find((c) => c.id === typed)).toEqual(before);
    expect(numberOf(st, Cc)!.y).toBeLessThan(before.y);
  });

  it("go with their structures: moved, an atom deleted, copied and pasted, saved and read back", () => {
    const { st, B, C: Cc, a1, a2 } = scheme();
    st().numberCompounds([a1, a2]);
    const three = numberOf(st, Cc)!;
    st().moveAtoms(st().model.atoms.filter((a) => Cc.includes(a.id)).map((a) => ({ id: a.id, x: a.x + 5, y: a.y })), "drag");
    expect(numberOf(st, Cc)).toMatchObject({ id: three.id, x: three.x + 5, y: three.y, text: "3" });
    // (its atom deleted, it belongs to another of the structure's, still its number)
    st().deleteAtom(Cc[0]);
    expect(numberOf(st, Cc.slice(1))).toMatchObject({ id: three.id, text: "3", number: true });
    // (copied with its structure and pasted: the copy's number)
    const part = partToCopy(drawnOf(st()), { atoms: new Set(), bonds: new Set() }, B[1])!;
    expect(part.captions).toEqual([expect.objectContaining({ text: "2", number: true })]);
    const before = new Set(st().model.atoms.map((a) => a.id));
    st().pasteModel(centredAt(readRecord(recordText(part))!, { x: 40, y: 0 }));
    const pasted = st().model.atoms.filter((a) => !before.has(a.id)).map((a) => a.id);
    expect(numberOf(st, pasted)).toMatchObject({ text: "2", number: true });
    // (saved and read back)
    const back = readWorkspace(workspaceText(st()))!;
    expect(back.drawn.captions?.filter((c) => c.number).map((c) => c.text).sort()).toEqual(["1", "2", "2", "3"]);
  });

  it("freed from its structure, is ordinary words, no longer its number", () => {
    const { doc, st, B, a1, a2 } = scheme();
    st().numberCompounds([a1, a2]);
    const two = numberOf(st, B)!;
    st().freeCaption(two.id);
    expect(st().captions.find((c) => c.id === two.id)).not.toHaveProperty("number");
    expect(st().captions.find((c) => c.id === two.id)?.of).toBeUndefined();
    doc.undo();
    expect(numberOf(st, B)?.id).toBe(two.id);
  });

  it("stay when an arrow is deleted alone", () => {
    const { st, a1, a2 } = scheme();
    st().numberCompounds([a1, a2]);
    const before = st().captions;
    st().selectArrows([a2]);
    st().deleteSelection();
    expect(st().arrows.map((a) => a.id)).not.toContain(a2);
    expect(st().arrows).toHaveLength(2);
    expect(st().captions).toEqual(before);
  });
});
