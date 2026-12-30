// A conversation's `clean_up` of many atoms is made ready before it is put on the page, as the person's is (store `relayoutAhead`), and
// what its answer reads of the structures with it: the same page and the same answer as one put on at once, with nothing left to read then.
import "../parts/all";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { WAY_LEAST } from "../utils/layoutOnWay";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { setConnectionMaker } from "./connections";
import { scriptedModel } from "./scripted";
import { makeCleanUp, planCleanUp, type CleanUpPlan } from "./cleanUp";
import type { Scope } from "./scope";

const read = vi.hoisted(() => ({ now: 0 }));
vi.mock("./deleteMoveTurn", async (own) => {
  const real = await own<typeof import("./deleteMoveTurn")>();
  return { ...real, readsOf: (...of: Parameters<typeof real.readsOf>) => (read.now++, real.readsOf(...of)) };
});
beforeEach(() => void (read.now = 0));
afterEach(() => setConnectionMaker(() => null));

const SCOPE = { page: true } as unknown as Scope;
/** `n` ibuprofens, (S) and (R) in turn, 20 apart, each atom off its place by up to a quarter of a bond, the same each time. */
function page(n: number) {
  const [s, r] = ["CC(C)Cc1ccc(cc1)[C@H](C)C(=O)O", "CC(C)Cc1ccc(cc1)[C@@H](C)C(=O)O"].map((x) => drawnFromSmiles(x) as Model);
  const each = Array.from({ length: n }, (_, k) => ({ from: k % 2 ? r : s, by: 100 * k }));
  const model: Model = {
    atoms: each.flatMap(({ from, by }, k) => from.atoms.map((a) => ({ ...a, id: by + a.id, x: a.x + 20 * k + 0.3 * Math.sin(a.id * 1.7), y: a.y + 0.3 * Math.cos(a.id * 2.3) }))),
    bonds: each.flatMap(({ from, by }) => from.bonds.map((b) => ({ ...b, id: by + 50 + b.id, a: by + b.a, b: by + b.b, ...(b.narrow != null ? { narrow: by + b.narrow } : {}) }))),
  };
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 100 * n + 200 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const ids = each.map(({ from, by }) => `structure:${by + Math.min(...from.atoms.map((a) => a.id))}`);
  const planned = async (ahead: boolean): Promise<CleanUpPlan> => {
    const got = await planCleanUp(doc.getState(), SCOPE, { ids }, () => new Set(), ahead ? store.getState().relayoutAhead : undefined);
    if (!got.ok) throw new Error(got.why);
    return got.plan;
  };
  return { doc, store, ids, planned, make: (p: CleanUpPlan) => makeCleanUp(doc.getState, store.getState(), SCOPE, p) };
}

describe("a conversation's Clean up of many atoms", () => {
  it("is ready when it is put on: the page and the answer as of one put on at once, no structure read then", async () => {
    const [ready, plain] = [page(12), page(12)];
    const before = ready.doc.getState();
    expect(before.model.atoms.length).toBeGreaterThan(WAY_LEAST);
    const [p, q] = [await ready.planned(true), await plain.planned(false)];
    expect(ready.doc.getState()).toBe(before);
    expect([!!p.ready, !!q.ready, read.now]).toEqual([true, false, 0]);
    const made = ready.make(p);
    expect(read.now).toBe(0);
    expect(made).toEqual(plain.make(q));
    expect(read.now).toBe(2);
    expect(made).toMatchObject({ ok: true, value: { cleaned: expect.arrayContaining(["structure:1"]) } });
    expect(ready.doc.getState().model).toEqual(plain.doc.getState().model);
    expect(ready.doc.history().undoDepth).toBe(1);
  });

  it("is worked out on the page as it is, where that is another by then", async () => {
    const p = page(12);
    const plan = await p.planned(true);
    p.doc.edit("change atom", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 1 ? { ...a, el: "Si" } : a)) } }));
    expect(p.make(plan)).toMatchObject({ ok: true });
    expect(read.now).toBe(2);
    expect(p.doc.getState().model.atoms.find((a) => a.id === 1)?.el).toBe("Si");
  });

  it("is so in a turn of its own", async () => {
    const { doc, store, ids } = page(12);
    const id = store.getState().addConversation({ x0: -20, y0: -20, x1: 300, y1: 60 })!;
    store.getState().updateConversation(id, { wholePage: true, rights: { read: true, propose: true } });
    setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "change", args: { command: "clean_up", ids } }] }, { text: "Done." }]));
    const model = doc.getState().model;
    await store.getState().sendToConversation(id, "Go.");
    expect(doc.getState().model).not.toBe(model);
    expect(read.now).toBe(0);
  });

  it("of a few atoms is put on as it is worked out", async () => {
    const p = page(1);
    const plan = await p.planned(true);
    expect(plan.ready).toBeUndefined();
    expect(p.make(plan)).toMatchObject({ ok: true });
  });
});
