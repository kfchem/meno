import { afterEach, describe, expect, it, vi } from "vitest";
import { figureReadOff } from "./structuresOff";
import type { FigurePngJob } from "./structuresRead";
import "../parts/all";

/** A worker played here: which it is, and what it was given - answering when told to. */
const made: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  terminate() {}
  posted: { message: { id: number; job: FigurePngJob }; transfer: Transferable[] }[] = [];
  constructor(public url: URL) {
    made.push(this);
  }
  postMessage(message: { id: number; job: FigurePngJob }, transfer: Transferable[] = []) {
    this.posted.push({ message, transfer });
  }
  answer(i: number, read: unknown) {
    this.onmessage?.({ data: { id: this.posted[i].message.id, ok: true, read } } as MessageEvent);
  }
}

const job = (k = 0): FigurePngJob => ({ objects: [], text: null, figures: [[0, 0, 10, 10]], k, drawn: new TextEncoder().encode('{"paths":[],"letters":[],"pictures":[]}').buffer as ArrayBuffer, sha256: "a", page: 0 });

describe("a figure's structures read off the drawing's thread", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes to a worker - the pointer's figure to one of its own, those read ahead to another - with its bytes handed over, not copied", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const urgent = figureReadOff(job(), true);
    const ahead = figureReadOff(job(), false);
    const more = figureReadOff(job(1), false);
    // (two workers, started when first wanted: the reads ahead go one after another to the second)
    expect(made).toHaveLength(2);
    const [now, later] = made;
    expect(now.posted).toHaveLength(1);
    expect(now.url.pathname).toMatch(/structuresWorker\.ts$/);
    now.answer(0, "urgent");
    later.answer(0, "ahead");
    // (handed over at its turn, and not before)
    expect(later.posted).toHaveLength(2);
    for (const w of made) for (const p of w.posted) expect(p.transfer).toEqual([p.message.job.drawn]);
    later.answer(1, "more");
    expect(await Promise.all([urgent, ahead, more])).toEqual(["urgent", "ahead", "more"]);
  });

  it("hands a picture over as its PNG, to be decoded in the worker - never its pixels, decoded on the drawing's thread", () => {
    vi.stubGlobal("Worker", FakeWorker);
    const png = new Uint8Array([137, 80, 78, 71]).buffer as ArrayBuffer;
    const j = { ...job(), picture: { png, at: { scale: 1, x: 0, y: 0 }, known: [] } };
    void figureReadOff(j, true);
    const sent = made[0].posted[made[0].posted.length - 1];
    expect(sent.transfer).toEqual([j.drawn, png]);
    expect(Object.keys(sent.message.job.picture!).sort()).toEqual(["at", "known", "png"]);
    made[0].answer(made[0].posted.length - 1, "read");
  });

  it("says why where the worker could not read it, and the next is asked of a worker started afresh - that figure itself not again", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    // (the pointer's worker, kept from before: its next message is its third)
    const urgent = made[0];
    const failed = figureReadOff(job(), true);
    expect(urgent.posted).toHaveLength(3);
    urgent.onerror?.({ message: "gone" } as ErrorEvent);
    await expect(failed).rejects.toThrow("gone");
    const started = made.length;
    await expect(figureReadOff(job(), true)).rejects.toThrow("gone");
    expect(made).toHaveLength(started);
    const next = figureReadOff(job(1), true);
    expect(made).toHaveLength(started + 1);
    made[made.length - 1].answer(0, "fine");
    expect(await next).toBe("fine");
  });

  it("is read here where there are no workers", async () => {
    vi.stubGlobal("Worker", undefined);
    const read = await figureReadOff(job(), true);
    expect(read).toMatchObject({ structures: [], labels: [] });
  });
});
