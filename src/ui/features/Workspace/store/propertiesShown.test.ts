/**
 * A structure's properties shown on a chip under it (docs/WORKSPACE.md, *Properties under a structure*), as the document keeps it: said
 * by one atom, one step of Undo each way, and following the structure as words that belong to it do.
 */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { partToCopy } from "../utils/copyPaste";
import { propertiesReader } from "../utils/propertiesSaid";
import { propertiesOf } from "../utils/propertiesShown";
import { readWorkspace, workspaceText } from "../utils/workspace";
import type { Model } from "./types";

const atom = (id: number, el: string, x: number) => ({ id, el, x, y: 0, r: 0.2 });
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 as const });
/** Propan-1-ol (1-4) and, apart from it, methanol (5, 6). */
const MODEL = {
  atoms: [atom(1, "C", 0), atom(2, "C", 1), atom(3, "C", 2), atom(4, "O", 3), atom(5, "C", 10), atom(6, "O", 11)],
  bonds: [bond(1, 1, 2), bond(2, 2, 3), bond(3, 3, 4), bond(4, 5, 6)],
} as unknown as Model;

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: MODEL, nextId: 20 }));
  const said = () => store.getState().model.atoms.filter((a) => a.propertiesShown).map((a) => a.id);
  const erase = (...ids: number[]) =>
    doc.edit("erase", (d) => ({ ...d, model: { atoms: d.model.atoms.filter((a) => !ids.includes(a.id)), bonds: d.model.bonds.filter((b) => !ids.includes(b.a) && !ids.includes(b.b)) } }));
  return { doc, state: () => store.getState(), said, erase };
}

describe("a structure's properties shown", () => {
  it("is said by one atom of each structure asked, in one step, and hidden whichever atom is asked", () => {
    const { doc, state, said } = editor();
    state().setPropertiesShown([3, 6], true);
    expect(said()).toEqual([1, 5]);
    state().setPropertiesShown([2], true);
    expect(said()).toEqual([1, 5]);
    doc.undo();
    expect(said()).toEqual([]);
    doc.redo();
    state().setPropertiesShown([4], false);
    expect(said()).toEqual([5]);
    expect(state().model.atoms.some((a) => "propertiesShown" in a && !a.propertiesShown)).toBe(false);
  });
  it("is the nearest atom's left where its own is erased, and back with Undo; gone with the structure", () => {
    const { doc, state, said, erase } = editor();
    state().setPropertiesShown([1], true);
    erase(1);
    expect(said()).toEqual([2]);
    doc.undo();
    expect(said()).toEqual([1]);
    erase(1, 2, 3, 4);
    expect(said()).toEqual([]);
  });
  it("stays with the part its atom is in as the structure is split, and with two joined each keeps its own", () => {
    const { doc, state, said } = editor();
    state().setPropertiesShown([1, 5], true);
    doc.edit("cut bond", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.filter((b) => b.id !== 2) } }));
    expect(propertiesOf(state().model, new Set([1, 2]))).toEqual({ atoms: [1], shown: true });
    expect(propertiesOf(state().model, new Set([3, 4]))).toEqual({ atoms: [3], shown: false });
    doc.edit("join", (d) => ({ ...d, model: { ...d.model, bonds: [...d.model.bonds, bond(9, 2, 5)] } }) as typeof d);
    expect(said()).toEqual([1, 5]);
    state().setPropertiesShown([2], false);
    expect(said()).toEqual([]);
  });
  it("is each ion's own where a salt's are drawn apart, and one with the whole formula once they are made one structure", () => {
    const { doc, state } = editor();
    const salt = { atoms: [atom(1, "C", 0), atom(2, "C", 1), atom(3, "O", 2), { ...atom(4, "O", 3), charge: -1 }, { ...atom(5, "Na", 9), charge: 1 }], bonds: [bond(1, 1, 2), { ...bond(2, 2, 3), order: 2 }, bond(3, 2, 4)] };
    doc.edit("draw", (d) => ({ ...d, model: salt as unknown as Model }));
    state().setPropertiesShown([1, 5], true);
    const chips = () => propertiesReader()(state().model).map((c) => c.rows.filter((r) => r.key === "formula" || r.key === "analysis").map((r) => r.line));
    expect(chips()).toEqual([["Formula: C2H3O2\u2212"], ["Formula: Na+"]]);
    state().joinStructures([1, 2, 3, 4, 5]);
    expect(chips()).toEqual([["Formula: C2H3NaO2", "Anal. Calcd: C, 29.28; H, 3.69; Na, 28.02; O, 39.01"]]);
  });
  it("is asked of whole structures only", () => {
    const { state } = editor();
    expect(propertiesOf(state().model, new Set([1, 2]))).toBeNull();
    expect(propertiesOf(state().model, new Set([1, 2, 3, 4, 5, 6]))).toEqual({ atoms: [1, 5], shown: false });
  });
  it("goes with a copy of the whole structure, not with a part of it", () => {
    const { state } = editor();
    state().setPropertiesShown([1], true);
    const copied = (...ids: number[]) => partToCopy(state().model, { atoms: new Set(ids), bonds: new Set() }, null)!.atoms.filter((a) => a.propertiesShown).length;
    expect(copied(1, 2, 3, 4)).toBe(1);
    expect(copied(1, 2)).toBe(0);
  });
  it("is kept in the file where it is shown, and nothing is written where none is", async () => {
    const { state } = editor();
    expect(workspaceText(state())).not.toContain("propertiesShown");
    state().setPropertiesShown([1], true);
    const text = workspaceText(state());
    expect(text.split("propertiesShown").length).toBe(2);
    const back = await readWorkspace(text);
    expect(JSON.stringify(back)).toContain('"propertiesShown":true');
  });
});
