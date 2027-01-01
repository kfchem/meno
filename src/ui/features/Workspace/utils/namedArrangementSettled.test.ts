// A page saved by version 0.1.37 with a complex by its name - its label closed, and its drawing with the mark "not given" - each with a
// value in a set: opened here, both keep their values, and the drawing its places and its mark. (The keys are made here as that
// version made them, the label's donors where they were laid out - chem/identityOf `labelsDrawnOut`, `before` - and that version laid
// the precatalysts' phosphorus across from the carbon.)
import { describe, expect, it } from "vitest";
import { identityBefore } from "../../../../lib/chem/identity";
import file from "../../../../lib/fileForms/testdata/cutOfForm5.json?raw";
import { labelsDrawnOut, readBefore, structureInputOf } from "../chem/identityOf";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { DrawnRecord, Model } from "../store/types";
import { drawnHash, hash, setMembers } from "../workflow/entries";
import { arrangementAs, arrangementMarked, ARRANGEMENT_SAID } from "./arrangement";
import { namedDrawn } from "./quickAddSmiles";
import { readWorkspace, workspaceText } from "./workspace";

type Json = { version: number; atoms: unknown[]; bonds: unknown[]; nextId?: number; sets: { members: { structure: number[]; record: DrawnRecord }[] }[] };

/** The key that version gave `m`; `across`, by elements, the first pair of a metal's donors as it laid them. */
const keyThen = (m: Model, across?: string): string => {
  const drawn = labelsDrawnOut(m, undefined, true);
  const input = readBefore(structureInputOf(drawn, false).input, drawn);
  const [x] = input.arrangements ?? [];
  if (!across) return hash(identityBefore(input).text).toString(36);
  const donors = x.pairs.flat();
  const [p, q] = across.split("-").map((el) => donors.find((i) => input.atoms[i].el === el)!);
  const rest = donors.filter((i) => i !== p && i !== q);
  return hash(identityBefore({ ...input, arrangements: [{ metal: x.metal, pairs: [[p, q], [rest[0], rest[1]]] }] }).text).toString(36);
};

describe("a page of version 0.1.37 with a complex by its name", () => {
  it.each([["XPhos Pd G3", "Pd", "C-P"], ["XPhos Pd G2", "Pd", "N-P"], ["PEPPSI-IPr", "Pd", undefined]])("%s: opens with its values, its label and its drawing as they were", (name, metal, laid) => {
    const label: Model = { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: name }], bonds: [] };
    const given = namedDrawn(name);
    const move = (id: number) => id + 1000;
    const plain: Model = {
      atoms: given.atoms.map((a) => ({ ...a, id: move(a.id), x: a.x + 60 })),
      bonds: given.bonds.map((b) => ({ ...b, id: move(b.id), a: move(b.a), b: move(b.b), ...(b.narrow != null ? { narrow: move(b.narrow) } : {}), ...(b.endpoints ? { endpoints: b.endpoints.map(move) } : {}) })),
    };
    const drawing: Model = { ...plain, atoms: plain.atoms.map((a) => (a.el === metal ? { ...a, unsure: { said: [ARRANGEMENT_SAID], as: arrangementAs(a, plain.atoms, plain.bonds) } } : a)) };
    const json: Json = JSON.parse(file);
    expect(json.version).toBe(5);
    json.atoms = [...label.atoms, ...drawing.atoms];
    json.bonds = [...drawing.bonds];
    json.nextId = 5000;
    const [one, two] = json.sets[0].members;
    json.sets[0].members = [
      { ...one, structure: [1], record: { ...one.record, of: keyThen(label, laid) } },
      { ...two, structure: drawing.atoms.map((a) => a.id), record: { ...two.record, of: keyThen(drawing) } },
    ];
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    store.getState().openWorkspace(readWorkspace(JSON.stringify(json))!, true);
    const now = doc.getState();
    expect(setMembers(now, now.sets![0]).records.map((r) => (r?.properties?.measured as { value?: number } | undefined)?.value)).toEqual([1, 2]);
    expect(now.model.atoms.map(({ id, el, x, y }) => [id, el, x, y])).toEqual([...label.atoms, ...drawing.atoms].map(({ id, el, x, y }) => [id, el, x, y]));
    const at = now.model.atoms.find((a) => a.el === metal)!;
    expect(arrangementMarked(at, now.model.atoms, now.model.bonds)).toBe(true);
    // (each record of the structure as this version has it, not of another)
    const again: Json = JSON.parse(workspaceText(store.getState()));
    expect(again.sets[0].members.map((m) => m.record.of === drawnHash(now.model, m.structure))).toEqual([true, true]);
    // (and the label is now the compound its name says: the two are no longer one)
    expect(drawnHash(now.model, [1])).not.toBe(drawnHash(now.model, drawing.atoms.map((a) => a.id)));
  }, 60_000);
});
