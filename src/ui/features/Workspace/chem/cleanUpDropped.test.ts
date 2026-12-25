import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { jobsWaiting, LetGo, MOMENT_MS } from "../../../../lib/work/keptWorker";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { menoAnswer, type MenoQuestion } from "../../../../lib/calc/menoReads";
import { pack } from "../../../../lib/calc/packed";
import { layout2D, type LayoutInput } from "../../../../lib/layout/engine";
import { drawnFlatOn } from "../projections/flatBeside";
import { chairsOn } from "../projections/onRings";
import { ringsOf } from "../utils/rings";
import { cleanUp, CleanUpStopped, CleanUpSuperseded, failureSaid } from "./cleanUp";
import { molblockArriving } from "./fromSmiles";
import { LAYOUT_MOST_MS } from "./layOut";
import { blockOf } from "./make3d";

// A Clean-up whose drawing the chemist edits meanwhile: what it asked of the layout's worker is dropped with it, and nothing goes on
// being laid out that nobody waits for; so with one stopped, and with *Draw flat*. One that takes minutes comes; and one not laid out in
// its time leaves the drawing as it was, and says so.

class Silent {
  static made: Silent[] = [];
  /** How long each layout takes, in ms: none, never answered. */
  static takes: number | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  got: unknown[] = [];
  ended = false;
  constructor() {
    Silent.made.push(this);
  }
  postMessage(q: unknown): void {
    // (a MOL block read, not laid out: answered at once)
    if ("op" in (q as object)) return void setTimeout(() => this.onmessage?.({ data: { id: (q as { id: number }).id, ok: true, result: pack(menoAnswer(q as MenoQuestion)).packed } } as MessageEvent), 1);
    this.got.push(q);
    const { id, input, apart } = q as { id: number; input?: LayoutInput; apart?: LayoutInput };
    if (Silent.takes != null) setTimeout(() => !this.ended && this.onmessage?.({ data: { id, ok: true, layout: layout2D((apart ?? input)!) } } as MessageEvent), Silent.takes);
  }
  terminate(): void {
    this.ended = true;
  }
}

function page(smiles = "CC(C)Cc1ccccc1") {
  const doc = createWorkspaceDocument();
  // (as a hand puts it down, turned: a Clean-up moves it)
  const model = drawnFromSmiles(smiles);
  const [c, s] = [Math.cos(0.4), Math.sin(0.4)];
  doc.reset({ ...doc.getState(), model: { ...model, atoms: model.atoms.map((a) => ({ ...a, x: c * a.x - s * a.y, y: s * a.x + c * a.y })) }, nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

/** A page with two rings joined, both drawn as chairs: and the rings, to be drawn flat. */
function chairs() {
  const store = page("O[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](O)CC1");
  const rings = ringsOf(store.getState().model).map((r) => r.ids);
  const made = chairsOn(store.getState().model, rings);
  if (!made || "refused" in made) throw new Error("no chairs");
  expect(store.getState().drawAsChair(made)).toBeNull();
  return { store, rings };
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
    Silent.takes = null;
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

  it("that takes minutes - a protein's chain - comes, and is drawn", async () => {
    const store = page();
    const was = store.getState().model;
    Silent.takes = 211_000;
    let ended: unknown = null;
    void cleanUp(store).then(
      () => (ended = "drawn"),
      (e: unknown) => (ended = failureSaid(e)),
    );
    // (a few layouts one after another, each in its own time)
    for (let k = 0; k < 20 && !ended; k++) await gone(Silent.takes);
    expect(ended).toBe("drawn");
    expect(store.getState().model).not.toBe(was);
  });

  it("stopped, or drawn flat and stopped or its drawing edited, is let go of at once and says nothing", async () => {
    for (const how of ["cleaned up, stopped", "flat, stopped", "flat, edited", "one ring flat, stopped", "one ring flat, edited"]) {
      const { store, rings } = how.includes("flat") ? chairs() : { store: page(), rings: [] };
      const stop = new AbortController();
      const ended = (rings.length ? drawnFlatOn(store, how.startsWith("one") ? rings.slice(0, 1) : rings, stop.signal) : cleanUp(store, null, undefined, { stop: stop.signal })).catch((e: unknown) => e);
      await gone(500);
      expect(jobsWaiting(), how).toBeGreaterThan(0);
      if (how.endsWith("edited")) store.getState().addAtom(50, 50);
      else stop.abort();
      const now = store.getState().model;
      await gone(MOMENT_MS + 50);
      expect(await Promise.race([ended, "still going"]), how).toBeInstanceOf(how.endsWith("edited") ? CleanUpSuperseded : CleanUpStopped);
      expect(store.getState().model, how).toBe(now);
      expect(jobsWaiting(), how).toBe(0);
      expect(failureSaid(await ended), how).toBeNull();
    }
  });

  it("so is a compound found by its name, its MOL block being laid out: nothing comes, not the block as it came", async () => {
    const block = blockOf(page().getState().model).molblock;
    const stop = new AbortController();
    const ended = molblockArriving(block, undefined, stop.signal).then(
      () => "came",
      (e: unknown) => e,
    );
    await vi.waitFor(async () => (await gone(5), expect(Silent.made.some((w) => w.got.length)).toBe(true)));
    stop.abort();
    await gone(MOMENT_MS + 50);
    expect(await Promise.race([ended, "still going"])).toBeInstanceOf(LetGo);
    expect(jobsWaiting()).toBe(0);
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
