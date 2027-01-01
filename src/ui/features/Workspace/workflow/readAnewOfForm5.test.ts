// A page of version 0.1.37 whose set went through a plugin's step: ferrocene drawn with a line to each carbon, which that version handed on
// as C10H12Fe; o-xylene; Pd(PtBu3)2 with plain bonds to its metal; and an arylphosphine - their values made up. The step's run is of what
// comes in, but of ferrocene and the palladium as they are read no more: it opens as one whose input has changed, and says which.
import { describe, expect, it } from "vitest";
import saved from "../../../../lib/fileForms/testdata/ranOfForm5.json?raw";
import { anewSaid } from "../../../../lib/entry";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { DrawnModel, Member, WorkflowSet, WorkflowStep } from "../store/types";
import { readRecord } from "../utils/copyPaste";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { cardState } from "./cardState";
import { byOf } from "./doers";
import { inputKey, stateOf } from "./flow";
import { setRan } from "./model";
import { notFinishedRows } from "./structuresTable";
import { setStructuresTable } from "./structuresSeen";

type Json = { version: number; atoms: { id: number; el: string }[]; bonds: { a: number; b: number }[]; steps: WorkflowStep[]; sets: WorkflowSet[] };
const file: Json = JSON.parse(saved);
type Made = Member | DrawnModel;
const worked = <M extends Made>(m: M): M => ("record" in m && m.record ? { ...m, record: { ...m.record, properties: { measured: { ...m.record.properties!.measured, by: { plugin: "rdkit" } } } } } : m);
/** The file, its first step a plugin's, what it gave that plugin's; the keys of its runs as that version made them of this page. */
const page: Json = {
  ...file,
  steps: file.steps.map((s) => (s.id === 2 ? { ...s, kind: "descriptors", by: "rdkit", ran: { at: 1000, ok: true, said: "4 of 4 kept", input: "gkisse", kind: "descriptors" } } : { ...s, ran: { ...s.ran!, input: "1nbewf8" } })),
  sets: file.sets.map((s) => ({ ...s, ...(s.made && s.members ? { members: s.members.map(worked) } : {}), ...(s.drawnCollection ? { drawnCollection: s.drawnCollection.map(worked) } : {}) })),
};
const opened = (p: Json | string) => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(typeof p === "string" ? p : JSON.stringify(p))!, true);
  const step = (id: number) => doc.getState().steps!.find((s) => s.id === id)!;
  const table = (id: number) => setStructuresTable(doc.getState(), doc.getState().sets!.find((s) => s.id === id)!);
  return {
    doc,
    store,
    step,
    table,
    state: (id: number) => stateOf(doc.getState(), step(id), byOf(step(id))),
    why: (id: number) => cardState(stateOf(doc.getState(), step(id), byOf(step(id))), step(id).ran?.said, undefined, 0, undefined, undefined, step(id).ran?.anew).why,
    column: (id: number, name: string) => ((t) => t.rows.map((r) => r[t.columns.findIndex((c) => c.name === name)]))(table(id)),
  };
};

const WHY = "Structure 1 is read as C10H10Fe now, C10H12Fe then\nStructure 3 is read with pairs lent to Pd now, with plain bonds to Pd then";
const ROWS = ["read otherwise since: as C10H10Fe now, C10H12Fe then", "finished", "read otherwise since: with pairs lent to Pd now, with plain bonds to Pd then", "finished"];

describe("a step version 0.1.37 ran on structures read otherwise now", () => {
  it("has changed as it opens, and says which, its values standing", () => {
    const o = opened(page);
    expect([o.state(2), o.why(2)]).toEqual(["changed", WHY]);
    expect(o.column(3, "measured")).toEqual([1, 2, 3, 4]);
    expect(o.column(3, "state")).toEqual(ROWS);
    // (its run is not taken up as one of what comes in now)
    expect(o.step(2).ran).toMatchObject({ ok: true, said: "4 of 4 kept", anew: [{ structure: 1 }, { structure: 3 }] });
  });

  it("and so has one that took its values in, though Meno did it, and what is on the page by it", () => {
    const o = opened(page);
    expect([o.state(6), o.why(6)]).toEqual(["changed", WHY]);
    expect(o.column(7, "state")).toEqual(ROWS);
    expect(notFinishedRows(o.table(7))).toMatch(/structure 1 of 4 read otherwise since: as C10H10Fe now, C10H12Fe then/);
  });

  it("is so still once saved, and opened again", () => {
    const again = opened(workspaceText(opened(page).store.getState()));
    expect([again.state(2), again.why(2), again.state(6), again.why(6)]).toEqual(["changed", WHY, "changed", WHY]);
    expect([again.column(3, "state"), again.column(7, "state"), again.column(3, "measured")]).toEqual([ROWS, ROWS, [1, 2, 3, 4]]);
  });

  it("is done once it is run again, and stays so", () => {
    const o = opened(page);
    const key = inputKey(o.doc.getState(), o.step(2), "rdkit");
    o.doc.edit("run", (d) => setRan(d, 2, { at: 2000, ok: true, said: "4 of 4 kept", input: key, kind: "descriptors" }));
    expect([o.state(2), o.why(2)]).toEqual(["done", undefined]);
    expect(opened(workspaceText(o.store.getState())).state(2)).toBe("done");
  });

  /** `p` opened, the step `id` of it `as` it is given and run on what comes in: its key as this Meno makes it of an earlier form's. */
  const ranHere = (p: Json, id: number, as: Partial<WorkflowStep> = {}) => {
    const steps = p.steps.map((s) => (s.id === id ? { ...s, ...as } : s));
    const at = opened({ ...p, steps: steps.map(({ ran: _r, ...s }) => s) });
    const key = inputKey(at.doc.getState(), at.step(id), byOf(at.step(id)), false);
    return opened({ ...p, steps: steps.map((s) => (s.id === id ? { ...s, ran: { ...s.ran!, input: key } } : s)) });
  };

  it("is done where every structure is read as it was", () => {
    const plain = (s: WorkflowSet) => (s.id === 1 ? { ...s, members: [s.members![1], s.members![3]] } : s);
    const o = ranHere({ ...page, sets: page.sets.map(plain) }, 2);
    expect([o.state(2), o.step(2).ran!.anew]).toEqual(["done", undefined]);
  });

  it("has changed by the structures themselves, on the page or held off it, where a plugin read them or Meno their hydrogens", () => {
    const ferrocene = (s: WorkflowSet) => (s.id === 1 ? { ...s, members: s.members!.slice(0, 2) } : s);
    const first = { ...file, sets: file.sets.map(ferrocene) };
    for (const kind of ["check-structures", "stereoisomers"] as const) {
      const o = ranHere(first, 2, { kind });
      expect([o.state(2), o.why(2)]).toEqual(["changed", "Structure 1 is read as C10H10Fe now, C10H12Fe then"]);
    }
    // (Remove duplicates compares structures as they are now, and says the same of these)
    expect(ranHere(first, 2).state(2)).toBe("done");
    // (the values on those the second step takes, which its set holds off the page, are nobody's: they are read themselves)
    const o = ranHere(file, 6, { kind: "descriptors", by: "rdkit" });
    expect([o.state(6), o.why(6)]).toEqual(["changed", WHY]);
  });

  it("says nothing of a run that was of something else already, nor of one that failed", () => {
    const other = opened({ ...page, steps: page.steps.map((s) => (s.id === 2 ? { ...s, ran: { ...s.ran!, input: "abc" } } : s)) });
    expect([other.state(2), other.why(2)]).toEqual(["changed", undefined]);
    const failed = opened({ ...page, steps: page.steps.map((s) => (s.id === 2 ? { ...s, ran: { ...s.ran!, ok: false } } : s)) });
    expect(failed.step(2).ran!.anew).toBeUndefined();
  });

  it("marks no value but one worked out of the structure: not a chemist's own, a label, or one of what it was made from", () => {
    const by = { plugin: "rdkit" };
    const of = (properties: object): Json => ({ ...page, sets: page.sets.map((s) => (s.id === 7 ? { ...s, members: s.members!.map((m, i) => (i || !("structure" in m) ? m : { ...m, record: { ...m.record, properties } })) as Member[] } : s)) });
    const state = (properties: object) => opened(of(properties)).column(7, "state")[0];
    const value = { value: 1, unit: "none", status: "computed" };
    expect(state({ a: { ...value, by } })).toBe(ROWS[0]);
    for (const p of [{ a: value }, { a: { ...value, by: { plugin: "meno" } } }, { a: { ...value, value: "x", by, label: true } }, { "made_from.a": { ...value, by } }, { smiles: { ...value, value: "C", by }, a: { ...value, by } }]) expect(state(p)).toBe("finished");
  });

  it("marks the values of a copy that version made as well", () => {
    const structure = file.sets[0].members!.flatMap((m) => ("structure" in m ? [m] : []))[0];
    const ids = new Set(structure.structure);
    const clip = readRecord(JSON.stringify({ format: "meno-structure", version: 3, atoms: file.atoms.filter((a) => ids.has(a.id)), bonds: file.bonds.filter((b) => ids.has(b.a)), flow: { sets: [{ id: 1, x0: 0, y0: 0, x1: 1, y1: 1, members: [worked(structure)] }], steps: [], wires: [] } }))!;
    const [member] = clip.flow!.sets[0].members!;
    expect("record" in member && anewSaid(member.record!.properties!.measured.anew!)).toBe("as C10H10Fe now, C10H12Fe then");
  });
});

describe("what the card says of many", () => {
  it("names three, and how many more", () => {
    const anew = [1, 2, 4, 5, 9].map((structure) => ({ structure, now: "with R as another group" }));
    expect(cardState("changed", undefined, undefined, 0, undefined, undefined, anew).why).toBe("Structure 1 is read with R as another group now\nStructure 2 is read with R as another group now\nStructure 4 is read with R as another group now\nand 2 more");
    // (and where it cannot run, why first)
    expect(cardState("changed", undefined, undefined, 0, "RDKit not found", undefined, anew.slice(0, 1)).why).toBe("RDKit not found\nStructure 1 is read with R as another group now");
    expect(cardState("done", undefined, undefined, 0, undefined, undefined, anew).why).toBeUndefined();
  });
});
