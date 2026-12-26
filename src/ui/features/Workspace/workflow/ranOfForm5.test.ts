// A workflow run in version 0.1.37 (lib/fileForms/testdata/ranOfForm5.json, written by its own code): ferrocene drawn with a line to each
// carbon, o-xylene, Pd(PtBu3)2 drawn out and an arylphosphine in a set, their values made up, through Remove duplicates twice. That Meno's
// runs kept no word of what each structure was, only a key of how it was drawn: opened here a run is of what comes in, where that is what it
// ran on, and stays done as Clean up draws the same compounds another way.
import { afterEach, describe, expect, it } from "vitest";
import saved from "../../../../lib/fileForms/testdata/ranOfForm5.json?raw";
import { identity } from "../../../../lib/chem/identity";
import { cleanUp } from "../chem/cleanUp";
import * as off from "../chem/identityOff";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { WorkflowStep } from "../store/types";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { byOf } from "./doers";
import { inputKey, stateOf } from "./flow";

type Json = { version: number; atoms: { id: number; el: string }[]; steps: WorkflowStep[]; sets: { members: { structure: number[]; record?: unknown }[] }[] };
const file: Json = JSON.parse(saved);
const opened = (page: Json) => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(JSON.stringify(page))!, true);
  const states = () => ((d) => d.steps!.map((s) => stateOf(d, s, byOf(s))))(doc.getState());
  return { doc, store, states, marks: () => doc.getState().steps!.map((s) => s.ran!.on?.structures) };
};
/** Each structure kept with its drawing and its compound. */
const ALL = Array.from({ length: 4 }, () => expect.stringMatching(/^[0-9a-z]+:[0-9a-z]+$/));

/** A worker that answers after the drawing thread has gone on, as a real one does. */
class LaterWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  postMessage(m: { id: number; input: Parameters<typeof identity>[0] }) {
    setTimeout(() => this.onmessage?.({ data: { id: m.id, ok: true, found: identity(m.input) } } as MessageEvent), 0);
  }
  terminate() {}
}

describe("a workflow run in version 0.1.37", () => {
  afterEach(() => {
    delete (globalThis as { Worker?: unknown }).Worker;
    off.forgetIdentities();
  });

  it("is done as it opens, and still once its structures are cleaned up, though that draws them another way", { timeout: 60_000 }, async () => {
    expect([file.version, file.steps.map((s) => s.ran!.on)]).toEqual([5, [undefined, undefined]]);
    const { doc, store, states, marks } = opened(file);
    expect(states()).toEqual(["done", "done"]);
    // (what the first gave has passed through the second, and lies in its set)
    expect(marks()).toEqual([ALL, undefined]);
    const lines = () => doc.getState().model.bonds.length;
    const before = lines();
    await cleanUp(store);
    expect(lines()).toBeLessThan(before);
    expect(states()).toEqual(["done", "done"]);
    // (and saved so, opened again)
    expect(opened(JSON.parse(workspaceText(store.getState())) as Json).states()).toEqual(["done", "done"]);
  });

  it("but not once one of them is made another compound", () => {
    const { doc, states } = opened(file);
    const methyl = doc.getState().model.atoms.find((a) => a.el === "C" && doc.getState().model.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1)!;
    doc.edit("change", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === methyl.id ? { ...a, el: "Cl" } : a)) } }));
    expect(states()).toContain("changed");
  });

  it("nor where it had changed before it was saved: it is then of nothing that comes in now", () => {
    const { states, marks } = opened({ ...file, atoms: file.atoms.map((a) => (a.el === "Fe" ? { ...a, el: "Ru" } : a)) });
    expect([states()[0], marks()[0]]).toEqual(["changed", undefined]);
  });

  it("nor of a run that failed: how a structure is drawn may be why", () => {
    const { marks } = opened({ ...file, steps: file.steps.map((s) => ({ ...s, ran: { ...s.ran!, ok: false } })) });
    expect(marks()).toEqual([undefined, undefined]);
  });

  it("a large structure's identity comes after the file has opened, and is put with the run", async () => {
    (globalThis as { Worker?: unknown }).Worker = LaterWorker;
    off.forgetIdentities();
    // (with no value on them, for which their identities are asked as the file is read - and arsines, asked of in no test before; its first
    //  step's key made as that Meno made it)
    const bare = { ...file, atoms: file.atoms.map((a) => (a.el === "P" ? { ...a, el: "As" } : a)), sets: file.sets.map((x, i) => (i ? x : { ...x, members: x.members.map(({ structure }) => ({ structure })) })) };
    const noRun = opened({ ...bare, steps: bare.steps.map(({ ran: _ran, ...x }) => x) }).doc.getState();
    const at = inputKey(noRun, noRun.steps![0], byOf(noRun.steps![0]), false);
    const { doc, marks } = opened({ ...bare, steps: bare.steps.map((x, i) => (i ? x : { ...x, ran: { ...x.ran!, input: at } })) });
    const history = doc.getState();
    expect(marks()[0]).toHaveLength(4);
    expect(marks()[0]).not.toEqual(ALL);
    await new Promise((done) => setTimeout(done, 200));
    expect(marks()[0]).toEqual(ALL);
    const now = doc.getState();
    expect(now).not.toBe(history);
    // (no step to be undone)
    doc.undo();
    expect(doc.getState()).toBe(now);
  });
});
