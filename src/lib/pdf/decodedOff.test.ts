import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodedOff, decoderForgotten } from "./reader";

/**
 * A PDF's pictures decoded in a worker (reader `decodedOff`), with the worker stood in for: a fake that answers as told - out of order, with an
 * error, or dying - and the drawing thread's own decode stood in for, to see where each picture was decoded.
 */
type Asked = { id: number; body: Uint8Array };
let workers: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: object) => void) | null = null;
  onmessageerror: ((e: object) => void) | null = null;
  asked: Asked[] = [];
  transferred: unknown[][] = [];
  terminated = false;
  constructor() {
    workers.push(this);
  }
  postMessage(m: Asked, transfer: unknown[]) {
    this.asked.push(m);
    this.transferred.push(transfer);
  }
  terminate() {
    this.terminated = true;
  }
  answer(id: number, data: object) {
    this.onmessage?.({ data: { id, ...data } });
  }
}
/** The drawing thread's own decode: a picture named by its first byte, "here". */
const here = vi.fn(async (blob: Blob) => ({ from: "here", first: new Uint8Array(await blob.arrayBuffer())[0] }));
const bitmap = (n: number) => ({ from: "worker", first: n }) as unknown as ImageBitmap;
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  workers = [];
  here.mockClear();
  decoderForgotten();
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("createImageBitmap", here);
});
afterEach(() => vi.unstubAllGlobals());

describe("a PDF's pictures decoded in a worker", () => {
  it("each comes back to the one that asked, answered in any order; the bytes go as a copy, and the drawing thread decodes none", async () => {
    const [a, b] = [new Uint8Array([1, 9, 9]), new Uint8Array([2, 9, 9])];
    const pa = decodedOff(a);
    const pb = decodedOff(b);
    const w = workers[0];
    expect(workers).toHaveLength(1);
    expect(w.asked.map((x) => x.body[0])).toEqual([1, 2]);
    // (nothing handed over: the caller's own bytes stay its own)
    expect(w.transferred[0]).toEqual([]);
    // (answered the other way round)
    w.answer(w.asked[1].id, { ok: true, bitmap: bitmap(2) });
    w.answer(w.asked[0].id, { ok: true, bitmap: bitmap(1) });
    expect(await pa).toEqual(bitmap(1));
    expect(await pb).toEqual(bitmap(2));
    expect(here).not.toHaveBeenCalled();
  });

  it("decodes on the drawing thread, as before, one the worker cannot decode - and goes on with the worker for the next", async () => {
    const p = decodedOff(new Uint8Array([7]));
    const w = workers[0];
    w.answer(w.asked[0].id, { ok: false, error: "no OffscreenCanvas" });
    expect(await p).toEqual({ from: "here", first: 7 });
    const q = decodedOff(new Uint8Array([8]));
    expect(w.asked).toHaveLength(2);
    w.answer(w.asked[1].id, { ok: true, bitmap: bitmap(8) });
    expect(await q).toEqual(bitmap(8));
  });

  it("decodes on the drawing thread the picture a worker failed at, and the rest in a new one - all of them there, where none can be had: a PDF is never left without its pictures", async () => {
    for (const fail of ["onerror", "onmessageerror"] as const) {
      decoderForgotten();
      workers = [];
      here.mockClear();
      const waiting = [decodedOff(new Uint8Array([3])), decodedOff(new Uint8Array([4])), decodedOff(new Uint8Array([5]))];
      workers[0][fail]?.({});
      expect(workers[0].terminated, fail).toBe(true);
      expect(await waiting[0], fail).toEqual({ from: "here", first: 3 });
      expect(workers[1].asked.map((x) => x.body[0]), fail).toEqual([4, 5]);
      // (a late answer of the dead worker changes nothing; and a second that fails with nothing answered is the last)
      workers[0].answer(workers[0].asked[1].id, { ok: true, bitmap: bitmap(4) });
      workers[1][fail]?.({});
      expect(await Promise.all(waiting.slice(1)), fail).toEqual([
        { from: "here", first: 4 },
        { from: "here", first: 5 },
      ]);
      expect(workers, fail).toHaveLength(2);
    }
  });

  it("decodes on the drawing thread one the worker says nothing of within its limit", async () => {
    vi.useFakeTimers();
    try {
      const p = decodedOff(new Uint8Array([6]));
      await vi.advanceTimersByTimeAsync(11_000);
      expect(workers[0].terminated).toBe(true);
      expect(await p).toEqual({ from: "here", first: 6 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets go of each picture the worker has answered: a worker failing after decodes none of them again", async () => {
    const done = [decodedOff(new Uint8Array([1])), decodedOff(new Uint8Array([2]))];
    const waiting = decodedOff(new Uint8Array([3]));
    const w = workers[0];
    w.answer(w.asked[0].id, { ok: true, bitmap: bitmap(1) });
    w.answer(w.asked[1].id, { ok: true, bitmap: bitmap(2) });
    expect(await Promise.all(done)).toEqual([bitmap(1), bitmap(2)]);
    w.onerror?.({});
    expect(await waiting).toEqual({ from: "here", first: 3 });
    // (only the one still waiting decoded here)
    expect(here).toHaveBeenCalledTimes(1);
  });

  it("decodes on the drawing thread a picture that cannot be sent to the worker", async () => {
    vi.stubGlobal(
      "Worker",
      class extends FakeWorker {
        postMessage() {
          throw new Error("DataCloneError");
        }
      },
    );
    expect(await decodedOff(new Uint8Array([4]))).toEqual({ from: "here", first: 4 });
    // (and nothing is left waiting on the worker for it: its failure after decodes nothing again)
    workers[0].onerror?.({});
    await flush();
    expect(here).toHaveBeenCalledTimes(1);
  });

  it("decodes on the drawing thread where the worker cannot be started, or where there are no workers at all", async () => {
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          throw new Error("no module workers");
        }
      },
    );
    expect(await decodedOff(new Uint8Array([6]))).toEqual({ from: "here", first: 6 });
    decoderForgotten();
    vi.stubGlobal("Worker", undefined);
    expect(await decodedOff(new Uint8Array([9]))).toEqual({ from: "here", first: 9 });
  });
});
