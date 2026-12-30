import { afterEach, describe, expect, it, vi } from "vitest";
import type { FigureDrawn } from "../../../../lib/figure/drawn";
import { askedReadOff } from "./askedOff";
import "../parts/all";

/** A worker played here: which it is, what it was given, and its answer when told to. */
const made: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  terminate() {}
  posted: { id: number; asked: unknown }[] = [];
  constructor(public url: URL) {
    made.push(this);
  }
  postMessage(message: { id: number; asked: unknown }) {
    // (as a message is sent: what cannot be copied is refused)
    this.posted.push(structuredClone(message));
  }
  answer(i: number, a: object) {
    this.onmessage?.({ data: { id: this.posted[i].id, ...a } } as MessageEvent);
  }
}

/** Three bonds in a zigzag, 10 long. */
const drawn: FigureDrawn = { paths: [{ d: [["M", 0, 5], ["L", 8.66, 0], ["L", 17.32, 5], ["L", 25.98, 0]], fill: null, stroke: "#000000", width: 0.6 }], letters: [], pictures: [] };

describe("a figure asked for as a structure, made one off the drawing's thread", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes to the figures' worker as plain data, and comes back as it answers", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const asked = { drawn, sha256: "a", page: 2, known: [] };
    const read = askedReadOff(asked);
    expect(made).toHaveLength(1);
    expect(made[0].url.pathname).toMatch(/structuresWorker\.ts$/);
    expect(made[0].posted[0].asked).toEqual(asked);
    made[0].answer(0, { ok: true, read: "the structure" });
    expect(await read).toBe("the structure");
  });

  it("says why where the worker could not read it", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const read = askedReadOff({ drawn, sha256: "a", page: 2, known: [] });
    made[0].answer(made[0].posted.length - 1, { ok: false, error: "no room" });
    await expect(read).rejects.toThrow("The figure could not be read: no room");
  });

  it("is made here where there are no workers, each atom tied to its place on its page", async () => {
    const read = await askedReadOff({ drawn, sha256: "a", page: 2, known: [] });
    if ("none" in read || !("model" in read)) throw new Error("nothing read");
    expect(read.model.atoms).toHaveLength(4);
    expect(read.model.atoms[0].seen).toMatchObject({ sha256: "a", page: 2 });
  });
});
