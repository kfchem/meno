import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { jobsWaiting, MOMENT_MS } from "../../../../lib/work/keptWorker";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp, CleanUpSuperseded, failureSaid } from "./cleanUp";
import { LAYOUT_MOST_MS } from "./layOut";

// A Clean-up whose drawing the chemist edits meanwhile: what it asked of the layout's worker is dropped with it, and nothing goes on
// being laid out that nobody waits for. And one not laid out in its time leaves the drawing as it was, and says so.

class Silent {
  static made: Silent[] = [];
  onmessage: unknown = null;
  got: unknown[] = [];
  ended = false;
  constructor() {
    Silent.made.push(this);
  }
  postMessage(q: unknown): void {
    this.got.push(q);
  }
  terminate(): void {
    this.ended = true;
  }
}

function page() {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: drawnFromSmiles("CC(C)Cc1ccccc1"), nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

/** `ms` gone by, the page having had its breaths before and after. */
async function gone(ms: number): Promise<void> {
  for (let k = 0; k < 50; k++) await new Promise((go) => setImmediate(go));
  await vi.advanceTimersByTimeAsync(ms);
  for (let k = 0; k < 50; k++) await new Promise((go) => setImmediate(go));
}

describe("a Clean-up being laid out", () => {
  beforeEach(() => {
    // (the page's breaths are not the clock's)
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    Silent.made = [];
    vi.stubGlobal("Worker", Silent);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is dropped at once by an edit of the drawing, its worker let go", async () => {
    const store = page();
    const ended = cleanUp(store).catch((e: unknown) => e);
    await gone(500);
    expect(jobsWaiting()).toBeGreaterThan(0);
    store.getState().addAtom(50, 50);
    const edited = store.getState().model;
    await gone(MOMENT_MS + 50);
    expect(await ended).toBeInstanceOf(CleanUpSuperseded);
    expect(store.getState().model).toBe(edited);
    expect(jobsWaiting()).toBe(0);
    expect(Silent.made.every((w) => w.ended)).toBe(true);
  });

  it("not done within the longest a layout may take, leaves the drawing as it was and says why", async () => {
    const store = page();
    const was = store.getState().model;
    const ended = cleanUp(store).catch((e: unknown) => e);
    await gone(3 * LAYOUT_MOST_MS);
    expect(failureSaid(await ended)).toMatch(/not worked out in time/);
    expect(store.getState().model).toBe(was);
    expect(jobsWaiting()).toBe(0);
  });
});
