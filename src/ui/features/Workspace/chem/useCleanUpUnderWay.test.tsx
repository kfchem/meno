import { container } from "../../../../test/fakeDom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LAYING_SAID_AFTER_MS, layingLines, useLayingOut, type LayingLine } from "../layingOut";
import { createWorkspaceDocument } from "../document";
import { chairsOn } from "../projections/onRings";
import { drawnFlatOn } from "../projections/flatBeside";
import { connectStoreToDocument, createEditorStore } from "../store";
import { ringsOf } from "../utils/rings";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { CleanUpStopped } from "./meanwhile";
import { CLEANING_SHOWN_AFTER_MS, useCleanUpUnderWay } from "./useCleanUpUnderWay";

let now: ReturnType<typeof useCleanUpUnderWay> & { lines: LayingLine[]; begun: ReturnType<typeof useLayingOut>["begun"] };
let root: Root;
/** The page's document, where the page has one. */
let doc: ReturnType<typeof createWorkspaceDocument> | undefined;
/** What the page's corner says, as the page has it. */
function Page() {
  const { shown, begun } = useLayingOut();
  now = { ...useCleanUpUnderWay(begun, doc), lines: layingLines(shown), begun };
  return null;
}
beforeEach(async () => {
  vi.useFakeTimers();
  root = createRoot(container() as unknown as Element);
  await act(async () => root.render(<Page />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  doc = undefined;
  vi.useRealTimers();
});
const after = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

describe("a Clean-up under way", () => {
  it("is said once it has gone on for a second, since when it began, until it ends", async () => {
    const began = Date.now();
    await act(async () => void now.begin());
    await after(CLEANING_SHOWN_AFTER_MS - 1);
    expect(now.lines).toEqual([]);
    await after(1);
    expect(now.lines).toMatchObject([{ said: "Cleaning up…", since: began }]);
    await act(async () => now.end());
    expect(now.lines).toEqual([]);
  });

  it("is said so whether a Clean-up or a drawing made flat, once, beside a structure to come, which is said sooner", async () => {
    await act(async () => void now.begin("flat"));
    await act(async () => void now.begun({ what: "arriving", stop: () => undefined }));
    await after(LAYING_SAID_AFTER_MS);
    expect(now.lines.map((l) => l.said)).toEqual(["Laying out the structure…"]);
    await after(CLEANING_SHOWN_AFTER_MS - LAYING_SAID_AFTER_MS);
    expect(now.lines.map((l) => l.said)).toEqual(["Laying out the structure…", "Drawing flat…"]);
    await act(async () => now.end());
    expect(now.lines.map((l) => l.said)).toEqual(["Laying out the structure…"]);
  });

  it("is never said where it ends within the second, nor a moment after", async () => {
    await act(async () => void now.begin());
    await after(CLEANING_SHOWN_AFTER_MS / 2);
    await act(async () => now.end());
    await after(CLEANING_SHOWN_AFTER_MS * 3);
    expect(now.lines).toEqual([]);
  });

  it("is stopped by *Stop*, that one and not the next", async () => {
    let signal!: AbortSignal;
    await act(async () => void (signal = now.begin()));
    expect(signal.aborted).toBe(false);
    await after(CLEANING_SHOWN_AFTER_MS);
    const [{ stop }] = now.lines;
    await act(async () => stop());
    expect(signal.aborted).toBe(true);
    await act(async () => now.end());
    await act(async () => void (signal = now.begin()));
    await act(async () => stop());
    expect(signal.aborted).toBe(false);
  });

  it("is stopped by an undo that goes back to before it was asked for, and by none of what was done since", async () => {
    doc = createWorkspaceDocument();
    const drawn = (what: string) => doc!.edit(what, (d) => ({ ...d, nextId: d.nextId + 1, model: { ...d.model, atoms: [...d.model.atoms, { id: d.nextId, x: d.nextId * 9, y: 0, r: 0.9, el: "C" }] } }));
    drawn("one");
    await act(async () => root.render(<Page />));
    let signal!: AbortSignal;
    await act(async () => void (signal = now.begin()));
    drawn("two");
    now.undone(-1);
    expect(signal.aborted).toBe(false);
    doc.undo();
    now.undone(1);
    expect(signal.aborted).toBe(false);
    now.undone(-1);
    expect(signal.aborted).toBe(true);
    await act(async () => now.end());
  });

  it("is said and stopped alike where one ring is drawn flat beside a projection that stays", async () => {
    // (a worker that never answers: what is asked of it is under way until it is stopped)
    vi.stubGlobal("Worker", class { onmessage = null; postMessage() {} terminate() {} });
    const page = createWorkspaceDocument();
    const model = drawnFromSmiles("O[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](O)CC1");
    page.reset({ ...page.getState(), model, nextId: 3000 });
    const store = createEditorStore(page);
    connectStoreToDocument(store, page);
    const rings = ringsOf(model).map((r) => r.ids);
    expect(store.getState().drawAsChair(chairsOn(model, rings) as { atoms: typeof model.atoms; bonds: typeof model.bonds })).toBeNull();
    const was = store.getState().model;
    let ended: unknown = null;
    await act(async () => void drawnFlatOn(store, rings.slice(0, 1), now.begin("flat")).catch((e: unknown) => ((ended = e), now.end())));
    await after(CLEANING_SHOWN_AFTER_MS);
    expect(now.lines.map((l) => l.said)).toEqual(["Drawing flat…"]);
    await act(async () => now.lines[0].stop());
    await after(1);
    expect(ended).toBeInstanceOf(CleanUpStopped);
    expect(now.lines).toEqual([]);
    expect(store.getState().model).toBe(was);
    vi.unstubAllGlobals();
  });

  it("is let go of as the page closes", async () => {
    let signal!: AbortSignal;
    await act(async () => void (signal = now.begin()));
    await act(async () => root.unmount());
    expect(signal.aborted).toBe(true);
    root = createRoot(container() as unknown as Element);
  });
});
