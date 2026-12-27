import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument, type LaidAnew } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { atOnce } from "../utils/inTurns";
import { MOVE_WAIT_MS, onceStill, tellPageMoving } from "../utils/pageMoving";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { LOOK_IN_TURNS, watchConfiguration } from "./watch";

// A Clean-up of many structures made ready before it is put on the page (store `relayoutAhead`) is the same step as one put on at once,
// what its structures state kept with it; and the look after a change of a page of many waits for its move, and goes in turns.
const looked = vi.hoisted(() => ({ at: [] as number[], turns: 0 }));
vi.mock("./changes", async (own) => {
  const real = await own<typeof import("./changes")>();
  return { ...real, changesAgainstKept: (...of: Parameters<typeof real.changesAgainstKept>) => (looked.at.push(Date.now()), real.changesAgainstKept(...of)) };
});
vi.mock("../utils/inTurns", async (own) => {
  const real = await own<typeof import("../utils/inTurns")>();
  return { ...real, stepsInTurns: (...of: Parameters<typeof real.stepsInTurns>) => (looked.turns++, real.stepsInTurns(...of)) };
});
beforeEach(() => {
  looked.at = [];
  looked.turns = 0;
});
afterEach(() => vi.useRealTimers());

/** `n` lactic acids in a row, watched. */
function page(n: number) {
  const one = drawnFromSmiles("C[C@H](O)C(=O)O");
  const model: Model = {
    atoms: Array.from({ length: n }, (_, k) => one.atoms.map((a) => ({ ...a, id: 100 * k + a.id, x: a.x + 15 * k }))).flat(),
    bonds: Array.from({ length: n }, (_, k) => one.bonds.map((b) => ({ ...b, id: 100 * k + b.id, a: 100 * k + b.a, b: 100 * k + b.b, ...(b.narrow != null ? { narrow: 100 * k + b.narrow } : {}) }))).flat(),
  };
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 10000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  let told = 0;
  doc.subscribe(() => void told++);
  const stop = watchConfiguration(store, doc);
  // (each turned a quarter about its first atom)
  const laid = (): LaidAnew => ({ change: { atoms: model.atoms.map((a) => { const f = model.atoms.find((x) => Math.floor(x.id / 100) === Math.floor(a.id / 100))!; return { id: a.id, x: f.x - (a.y - f.y), y: f.y + (a.x - f.x) }; }), bonds: [] }, labels: [], drawnOut: [] });
  return { doc, store, stop, laid, told: () => told };
}

describe("a Clean-up made ready before it is put on", () => {
  it("is the same step as one put on at once, told once, with what its structures state kept", () => {
    const [ready, plain] = [page(3), page(3)];
    const laid = ready.laid();
    const before = ready.doc.getState();
    atOnce(ready.store.getState().relayoutAhead(laid));
    // (nothing of the page changed by that)
    expect(ready.doc.getState()).toBe(before);
    expect(ready.told()).toBe(0);
    ready.store.getState().relayout(laid);
    plain.store.getState().relayout(plain.laid());
    expect(ready.doc.getState()).toEqual(plain.doc.getState());
    expect(ready.doc.getState().model.atoms.filter((a) => a.config).length).toBe(3);
    expect(ready.told()).toBe(1);
    expect(plain.told()).toBe(2);
    expect(ready.doc.history().undoDepth).toBe(plain.doc.history().undoDepth);
    ready.doc.undo();
    expect(ready.doc.getState().model).toBe(before.model);
    ready.stop();
    plain.stop();
  });

  it("keeps nothing of what they state where nobody looks after it, as one put on at once", () => {
    const p = page(3);
    p.stop();
    const laid = p.laid();
    atOnce(p.store.getState().relayoutAhead(laid));
    p.store.getState().relayout(laid);
    expect(p.doc.getState().model.atoms.some((a) => a.config)).toBe(false);
  });

  it("is made anew where the page is another by then", () => {
    const p = page(3);
    const laid = p.laid();
    atOnce(p.store.getState().relayoutAhead(laid));
    p.doc.edit("change atom", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 203 ? { ...a, el: "S" } : a)) } }));
    p.store.getState().relayout(laid);
    expect(p.store.getState().model.atoms.find((a) => a.id === 203)?.el).toBe("S");
    expect(p.store.getState().model.atoms.find((a) => a.id === 3)?.y).toBeCloseTo(laid.change.atoms.find((a) => a.id === 3)!.y, 9);
    p.stop();
  });
});

describe("the look after a change", () => {
  it("of a page of many atoms waits for the page's move to end, and is made ready in turns", async () => {
    const p = page(Math.ceil(LOOK_IN_TURNS / 6) + 1);
    tellPageMoving(p.store, true);
    p.store.getState().relayout(p.laid());
    await new Promise((r) => setTimeout(r, 100));
    expect(looked.at).toEqual([]);
    expect(looked.turns).toBe(0);
    tellPageMoving(p.store, false);
    await vi.waitFor(() => expect(looked.at.length).toBe(1), 5000);
    expect(looked.turns).toBe(1);
    p.stop();
  });

  it("of a page of few is made at once, whatever moves", async () => {
    const p = page(2);
    tellPageMoving(p.store, true);
    p.store.getState().relayout(p.laid());
    await vi.waitFor(() => expect(looked.at.length).toBe(1), 1000);
    expect(looked.turns).toBe(0);
    tellPageMoving(p.store, false);
    p.stop();
  });

  it("is not made once the watch has ended", async () => {
    const p = page(Math.ceil(LOOK_IN_TURNS / 6) + 1);
    tellPageMoving(p.store, true);
    p.store.getState().relayout(p.laid());
    await new Promise((r) => setTimeout(r, 20));
    p.stop();
    tellPageMoving(p.store, false);
    await new Promise((r) => setTimeout(r, 100));
    expect(looked.at).toEqual([]);
  });
});

describe("what waits for a page to be still", () => {
  it("is called at once where nothing moves, once the move ends, or at the latest after a while - once, and not where it was stopped", () => {
    vi.useFakeTimers();
    const owner = {};
    const called: string[] = [];
    onceStill(owner, () => called.push("still"));
    expect(called).toEqual(["still"]);
    tellPageMoving(owner, true);
    onceStill(owner, () => called.push("ended"));
    onceStill(owner, () => called.push("stopped"))();
    tellPageMoving(owner, false);
    vi.advanceTimersByTime(0);
    expect(called).toEqual(["still", "ended"]);
    vi.advanceTimersByTime(2 * MOVE_WAIT_MS);
    expect(called).toEqual(["still", "ended"]);
    // (a page out of sight draws no frame, and its move does not end)
    tellPageMoving(owner, true);
    onceStill(owner, () => called.push("waited"));
    vi.advanceTimersByTime(MOVE_WAIT_MS);
    expect(called).toEqual(["still", "ended", "waited"]);
  });
});
