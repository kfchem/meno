/**
 * What a tab says while its workspace is written (useFileActions,
 * lib/doc/saving): "Saving…" once the save has gone on for a moment, for
 * that tab alone, gone when it is written, refused or has failed; and what
 * is changed meanwhile is unsaved after it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "./store";
import { createWorkspaceDocument } from "./document";
import { useFileActions, type FileActions } from "./fileActions";
import { SAVING_SAID_AFTER_MS, savingSaid } from "../../../lib/doc/saving";
import { measured } from "../../../testing/timeouts";

await (await import("../../../test/appsFiles")).appsFiles();

// (each file's writing, held until the test lets it end)
const io = vi.hoisted(() => ({ writing: new Map<string, { done: () => void; fail: (e: Error) => void }>(), picked: null as string | null }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: async () => io.picked }));
vi.mock("@tauri-apps/plugin-fs", () => ({ exists: async () => false }));
vi.mock("../../../lib/io/writeDocument", () => ({
  writeDocumentNow: (path: string) => new Promise((done, fail) => io.writing.set(path, { done: () => done({ kept: null, now: null }), fail })),
}));
vi.mock("../../../lib/io/truePath", () => ({ truePath: async (p: string) => p }));
vi.mock("../../../lib/jobs", async (real) => ({ ...(await real<object>()), fileNow: async () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing. */
function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const domElement = { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement }, handler);
}

const mounted: (() => Promise<void>)[] = [];
beforeEach(() => void (io.picked = null));
afterEach(async () => {
  vi.useRealTimers();
  for (const unmount of mounted.splice(0)) await unmount();
  io.writing.clear();
});

/** A workspace saved at `path` before, changed since, in tab `id`. */
async function tabOf(id: string, path: string) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const held: { files?: FileActions } = {};
  function Probe() {
    held.files = useFileActions(undefined, id);
    return null;
  }
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never" });
    root.render(
      <EditorProvider tabId={id} document={doc}>
        <Probe />
      </EditorProvider>,
    );
  });
  const unmount = () => act(async () => root.unmount());
  mounted.push(unmount);
  store.getState().markSavedAs(path, store.getState().writing());
  store.getState().addAtom(0, 0, "C");
  return { files: () => held.files!, store, unsaved: () => doc.history().dirty, close: async () => (mounted.splice(mounted.indexOf(unmount), 1), await unmount()) };
}

/** Until `path` is being written; then, by the clock, for longer than a tab waits to say so. */
async function writing(path: string) {
  await act(async () => void (await vi.waitFor(() => expect(io.writing.has(path)).toBe(true), { timeout: 5_000 })));
}
const aWhile = (ms = SAVING_SAID_AFTER_MS) => act(async () => void (await new Promise((r) => setTimeout(r, ms + 50))));
const said = () => ["a", "b"].map(savingSaid);

describe("a tab whose workspace is being written", () => {
  it("says so, another saved meanwhile for itself, each till its own is written; what is changed meanwhile is unsaved after it", async () => {
    const a = await tabOf("a", "/made/up/a.meno");
    const b = await tabOf("b", "/made/up/b.meno");
    const saves: Promise<boolean>[] = [];
    await act(async () => void saves.push(a.files().save(), b.files().save()));
    expect(said()).toEqual([false, false]);
    await writing("/made/up/a.meno");
    await writing("/made/up/b.meno");
    await aWhile();
    expect(said()).toEqual([true, true]);
    a.store.getState().addAtom(1.5, 0, "O");
    await act(async () => (io.writing.get("/made/up/a.meno")!.done(), expect(await saves[0]).toBe(true)));
    await aWhile();
    expect(said()).toEqual([false, true]);
    expect(a.unsaved()).toBe(true);
    await act(async () => (io.writing.get("/made/up/b.meno")!.done(), expect(await saves[1]).toBe(true)));
    await aWhile();
    expect(said()).toEqual([false, false]);
    expect(b.unsaved()).toBe(false);
  }, measured(1_500));

  it("no longer says so once the save has failed, or the tab was closed and its file written", async () => {
    const a = await tabOf("a", "/made/up/a.meno");
    let saved: Promise<boolean>;
    await act(async () => void (saved = a.files().save()));
    await writing("/made/up/a.meno");
    await aWhile();
    expect(said()).toEqual([true, false]);
    await act(async () => (io.writing.get("/made/up/a.meno")!.fail(new Error("the disk is full")), expect(await saved).toBe(false)));
    await aWhile();
    expect(said()).toEqual([false, false]);
    expect(a.files().error).toBe("Save failed: the disk is full");
    io.writing.clear();
    await act(async () => void (saved = a.files().save()));
    await writing("/made/up/a.meno");
    await a.close();
    io.writing.get("/made/up/a.meno")!.done();
    expect(await saved!).toBe(true);
    await aWhile();
    expect(said()).toEqual([false, false]);
  }, measured(1_400));

  it("says nothing while the chemist is asked where to save it, and nothing where that is cancelled", async () => {
    const a = await tabOf("a", "/made/up/a.meno");
    await act(async () => expect(await a.files().saveAs()).toBe(false));
    await aWhile();
    expect(said()).toEqual([false, false]);
    expect(io.writing.size).toBe(0);
  });
});
