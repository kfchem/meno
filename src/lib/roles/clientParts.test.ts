// Held beside client.test.ts: a line that carries `ok` is the answer even when it carries a `partial` too, and a request that waited in its worker's queue still hears the parts of its answer.
import { describe, expect, it, vi } from "vitest";
import { ChemClient, type ChemTransport } from "./client";
import type { Asked, Queue } from "../calc/client";

function fakeWorker() {
  const sent: Record<string, unknown>[] = [];
  let hear: ((line: string) => void) | undefined;
  const transport: ChemTransport = {
    send: (line) => sent.push(JSON.parse(line)),
    listen: (f) => {
      hear = f;
      return () => {};
    },
  };
  return { transport, sent, say: (m: unknown) => hear?.(JSON.stringify(m)) };
}
const ask = { told: "", said: [], tools: [], options: {}, stream: true };

describe("the parts of an answer", () => {
  it("are no answer, and a line with ok is, whatever else it carries", async () => {
    const w = fakeWorker();
    const c = new ChemClient(w.transport, 1000);
    const parts: string[] = [];
    const r = c.request("converse", ask, 1000, (t) => parts.push(t));
    w.say({ id: 1, ok: true, partial: "not words", result: { text: "whole" } });
    await expect(r).resolves.toEqual({ text: "whole" });
    expect(parts).toEqual([]);
  });

  it("are heard by a request that waited its turn in its worker's queue, its time from its hand-over", async () => {
    vi.useFakeTimers();
    try {
      const w = fakeWorker();
      let handed: Asked | null = null;
      const queue: Queue = { ask: (q) => void (handed = q), settled: () => {}, overdue: () => {}, cancel: () => {} };
      const c = new ChemClient(w.transport, 1000, "Sketchkit", undefined, queue);
      const parts: string[] = [];
      const r = c.request("converse", ask, 1000, (t) => parts.push(t));
      // (waiting longer than its time, never handed over: not given up on)
      await vi.advanceTimersByTimeAsync(5000);
      expect(w.sent).toEqual([]);
      handed!.begun(w.transport.send(handed!.line as string));
      w.say({ id: 1, partial: "Methanol " });
      w.say({ id: 1, ok: true, result: { text: "Methanol" } });
      await expect(r).resolves.toEqual({ text: "Methanol" });
      expect(parts).toEqual(["Methanol "]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("of a worker that sends none: the answer whole, nothing heard before it", async () => {
    const w = fakeWorker();
    const c = new ChemClient(w.transport, 1000);
    const parts: string[] = [];
    const r = c.request("converse", ask, 1000, (t) => parts.push(t));
    w.say({ id: 1, ok: true, result: { text: "Glycine is here." } });
    await expect(r).resolves.toEqual({ text: "Glycine is here." });
    expect(parts).toEqual([]);
  });

  it("heard in order, then an error: the parts heard, the request failing in the worker's words", async () => {
    const w = fakeWorker();
    const c = new ChemClient(w.transport, 1000);
    const parts: string[] = [];
    const r = c.request("converse", ask, 1000, (t) => parts.push(t));
    for (const p of ["Gly", "cine ", "is "]) w.say({ id: 1, partial: p });
    w.say({ id: 1, ok: false, error: "the line to Plumtree went quiet" });
    await expect(r).rejects.toThrow("the line to Plumtree went quiet");
    expect(parts).toEqual(["Gly", "cine ", "is "]);
  });
});
