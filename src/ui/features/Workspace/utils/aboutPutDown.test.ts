/** What is said of a structure as it is put down is about that structure, and goes with it: undone, deleted, drawn anew; there again with the redo. */
import { describe, expect, it } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { cleanUp } from "../chem/cleanUp";
import { smilesArriving } from "../chem/fromSmiles";
import { OPEN_NOT_TOLD, smilesSaid, withoutStereoOpen, type OpenTold } from "../chem/openSaid";
import { aboutPutDown, opensSaid } from "./opensSaid";
import { tiedAfter, tiedTo } from "./tiedSaying";

const came = [11, 12, 13, 14].map((id) => ({ id }));
const all = [11, 12, 13, 14];
const open = (o: Partial<{ centres: number; bonds: number; axes: number; ends: number; at: number[] }>) => ({ centres: 0, bonds: 0, ...o }) as OpenTold;

describe("the atoms the words are about, and those lit", () => {
  it.each([
    ["one stereocentre", open({ centres: 1, at: [2] }), {}, [13], [13]],
    ["two stereocentres", open({ centres: 2, at: [0, 2] }), {}, [11, 13], [11, 13]],
    ["a double bond", open({ bonds: 1, at: [] }), {}, all, []],
    ["an axis", open({ axes: 1, at: [] }), {}, all, []],
    ["an allyl's end", open({ ends: 1, at: [] }), {}, all, []],
    ["a stereocentre and an allyl's end", open({ centres: 1, ends: 1, at: [3] }), {}, all, [14]],
    ["a stereocentre and a double bond", open({ centres: 1, bonds: 1, at: [3] }), {}, all, [14]],
    ["a stereocentre and a mark not shown", open({ centres: 1, at: [3] }), { unshown: ["made-up words."] }, all, [14]],
    ["a stereocentre of one drawn as it came", open({ centres: 1, at: [3] }), { asCame: "made-up words" }, all, [14]],
    ["what could not be told", OPEN_NOT_TOLD, {}, all, []],
    ["nothing open, drawn as it came", undefined, { asCame: "made-up words" }, all, []],
  ] as const)("%s", (_, told, read, atoms, lit) => expect(aboutPutDown(came, told, read as never)).toEqual({ atoms, lit }));

  it("none, not on the page yet", () => expect(aboutPutDown([], open({ ends: 1, at: [] }))).toEqual({ atoms: [], lit: [] }));
});

/** `smiles` put down on an empty page as the field does it, and what is said of it, tied as the page ties it. */
async function putDown(smiles: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const read = await smilesArriving(smiles, styleOf(doc.getState().style), "ignore");
  store.getState().pasteModel(withoutStereoOpen(read));
  const there = store.getState().model.atoms;
  let said: ReturnType<typeof tiedTo> = null;
  await opensSaid(store, there.map((a) => a.id), read.opens, (told) => {
    const { atoms, lit } = aboutPutDown(there, told, read);
    said = tiedTo(smilesSaid({ ...read, stereoOpen: told }), atoms, doc.getState().model, { lit });
  });
  const hidden = () => tiedAfter(said!, doc.getState().model).hidden;
  return { doc, store, words: said!.text, hidden };
}

describe("on the page", () => {
  it.each([
    ["C[CH]1[CH]2[CH2][Pd]12Cl", "1 allyl end not specified"],
    ["CC=CC", "1 double bond not specified"],
    ["CC(O)CC", "1 stereocentre not specified"],
  ])("%s: said while it is there; not once undone, deleted or changed; again with the redo", async (smiles, words) => {
    const p = await putDown(smiles);
    expect([p.words, p.hidden()]).toEqual([words, false]);
    p.doc.undo();
    expect([p.store.getState().model.atoms.length, p.hidden()]).toEqual([0, true]);
    p.doc.redo();
    expect(p.hidden()).toBe(false);
    // (something else put on the page: still said)
    p.store.getState().addAtom(50, 50, "O");
    expect(p.hidden()).toBe(false);
    p.store.getState().setSel({ atoms: new Set(p.store.getState().model.atoms.slice(0, -1).map((a) => a.id)), bonds: new Set() });
    p.store.getState().deleteSelection();
    expect(p.hidden()).toBe(true);
  });

  it("not once the Clean-up has drawn it anew", async () => {
    const p = await putDown("C[CH]1[CH]2[CH2][Pd]12Cl");
    // (one atom pulled off its place, and the whole cleaned up: another drawing, of which it was not said)
    const { atoms } = p.store.getState().model;
    p.store.getState().moveAtom(atoms[0].id, atoms[0].x + 3, atoms[0].y);
    await cleanUp(p.store, atoms[0].id, CLEAN_UP_DEFAULTS);
    expect(p.hidden()).toBe(true);
  });
});
