import { describe, expect, it, vi } from "vitest";
import type { Asked } from "../calc/client";
import { WorkerQueue, YIELD_HOLD_MS, type QueueWorker } from "./queue";

/** Workers as the test starts them: what each was handed, whether it was stopped; a start held till the test lets it go. */
function workers() {
  const made: { n: number; sent: string[]; stopped: boolean }[] = [];
  let release: (() => void) | null = null;
  let failWith: string | null = null;
  const start = () =>
    new Promise<QueueWorker>((resolve, reject) => {
      release = () => {
        if (failWith) return reject(new Error(failWith));
        const w = { n: made.length + 1, sent: [] as string[], stopped: false };
        made.push(w);
        resolve({ send: (line) => void w.sent.push(line), stop: () => void (w.stopped = true) });
      };
    });
  const ready = async () => {
    release?.();
    release = null;
    await Promise.resolve();
    await Promise.resolve();
  };
  return { made, start, ready, failing: (why: string) => void (failWith = why) };
}

/** A question as a client asks it: what it was told. */
function asked(id: number, more: Partial<Asked> = {}) {
  const told: string[] = [];
  const q: Asked = {
    id,
    op: "from_smiles",
    line: `q${id}`,
    begun: () => void told.push("begun"),
    paused: () => void told.push("paused"),
    fail: (why) => void told.push(`failed: ${why}`),
    ...more,
  };
  return { q, told };
}

describe("a worker's queue on the host", () => {
  it("starts its worker at the first question, and hands its questions over one at a time, in the order asked", async () => {
    const w = workers();
    const queue = new WorkerQueue(w.start);
    const a = asked(1);
    const b = asked(2);
    queue.ask(a.q);
    queue.ask(b.q);
    expect(a.told).toEqual([]);
    await w.ready();
    expect(w.made[0].sent).toEqual(["q1"]);
    expect(a.told).toEqual(["begun"]);
    expect(b.told).toEqual([]);
    queue.settled(1);
    expect(w.made[0].sent).toEqual(["q1", "q2"]);
    expect(b.told).toEqual(["begun"]);
    expect(queue.held()).toEqual([2]);
  });

  it("makes a question's line as it is handed over, where it gives how: once, whatever was so when it was asked", async () => {
    const w = workers();
    const queue = new WorkerQueue(w.start);
    let now = "asked";
    const line = vi.fn(() => `b, ${now}`);
    queue.ask(asked(1).q);
    queue.ask(asked(2, { line }).q);
    await w.ready();
    expect(line).not.toHaveBeenCalled();
    now = "handed over";
    queue.settled(1);
    expect(w.made[0].sent).toEqual(["q1", "b, handed over"]);
    expect(line).toHaveBeenCalledTimes(1);
  });

  it("fails a question whose line is not to be made any more, and hands the next over: nothing of it reached the worker", async () => {
    const w = workers();
    const watch = { sent: vi.fn(), settled: vi.fn(), overdue: vi.fn() };
    const queue = new WorkerQueue(w.start, watch);
    const gone = asked(1, { line: () => { throw new Error("There is no such conversation"); } });
    const next = asked(2);
    queue.ask(gone.q);
    queue.ask(next.q);
    await w.ready();
    expect(gone.told).toEqual(["failed: There is no such conversation"]);
    expect(watch.settled).toHaveBeenCalledWith(1);
    expect(w.made[0]).toMatchObject({ sent: ["q2"], stopped: false });
    expect(queue.held()).toEqual([2]);
  });

  it("does not hand over a question let go of as its line was made", async () => {
    const w = workers();
    const queue = new WorkerQueue(w.start);
    queue.ask(asked(1, { line: () => (queue.cancel(1), "never") }).q);
    queue.ask(asked(2).q);
    await w.ready();
    await w.ready();
    expect(w.made.flatMap((m) => m.sent)).toEqual(["q2"]);
  });

  it("stops the worker on a question past its time, and hands what waits to one started in its place", async () => {
    const w = workers();
    const downs: number[] = [];
    const queue = new WorkerQueue(w.start, undefined, () => downs.push(1));
    const [a, b] = [asked(1), asked(2)];
    queue.ask(a.q);
    await w.ready();
    queue.ask(b.q);
    queue.overdue(1);
    expect(w.made[0].stopped).toBe(true);
    // (nothing said of it as stopped: another is started for what waits)
    expect(downs).toEqual([]);
    expect(b.told).toEqual([]);
    await w.ready();
    expect(w.made[1].sent).toEqual(["q2"]);
    expect(b.told).toEqual(["begun"]);
  });

  it("takes a question let go of while it waits out of the queue, stopping nothing", async () => {
    const w = workers();
    const queue = new WorkerQueue(w.start);
    const [a, b, c] = [asked(1), asked(2), asked(3)];
    queue.ask(a.q);
    await w.ready();
    queue.ask(b.q);
    queue.ask(c.q);
    queue.cancel(2);
    expect(w.made[0].stopped).toBe(false);
    queue.settled(1);
    expect(w.made[0].sent).toEqual(["q1", "q3"]);
    expect(b.told).toEqual([]);
  });

  it("stops the worker on a question let go of while it is on it - said stopped where nothing waits - and starts one afresh for the next asked", async () => {
    const w = workers();
    const downs: number[] = [];
    const queue = new WorkerQueue(w.start, undefined, () => downs.push(1));
    queue.ask(asked(1).q);
    await w.ready();
    queue.cancel(1);
    expect(w.made[0].stopped).toBe(true);
    expect(downs).toEqual([1]);
    expect(queue.alive()).toBe(false);
    queue.ask(asked(2).q);
    await w.ready();
    expect(w.made[1].sent).toEqual(["q2"]);
  });

  it("fails what its worker was on, and what waits, where it goes of itself - and what waits, where it cannot start", async () => {
    const w = workers();
    const queue = new WorkerQueue(w.start);
    const [a, b] = [asked(1), asked(2)];
    queue.ask(a.q);
    const started = queue.up();
    await w.ready();
    const worker = await started;
    queue.ask(b.q);
    queue.gone(worker, "Demo stopped");
    expect(a.told).toEqual(["begun", "failed: Demo stopped"]);
    expect(b.told).toEqual(["failed: Demo stopped"]);
    expect(queue.busy()).toBe(false);
    w.failing("Demo is not added");
    const c = asked(3);
    queue.ask(c.q);
    await w.ready();
    expect(c.told).toEqual(["failed: Demo is not added"]);
  });

  it("stops its worker unused only where it holds no question", async () => {
    const w = workers();
    const queue = new WorkerQueue(w.start);
    queue.ask(asked(1).q);
    await w.ready();
    expect(queue.idle()).toBe(false);
    queue.settled(1);
    expect(queue.idle()).toBe(true);
    expect(w.made[0].stopped).toBe(true);
  });

  it("hands a question that does not yield before those that do - stopping the worker on one that does, which is asked again after, the same", async () => {
    vi.useFakeTimers();
    try {
      const w = workers();
      const queue = new WorkerQueue(w.start);
      const later = asked(1, { yields: true });
      const waiting = asked(2, { yields: true });
      queue.ask(later.q);
      await w.ready();
      queue.ask(waiting.q);
      const first = asked(3);
      queue.ask(first.q);
      expect(later.told).toEqual(["begun", "paused"]);
      expect(w.made[0].stopped).toBe(true);
      await w.ready();
      // (the one that does not yield first)
      expect(w.made[1].sent).toEqual(["q3"]);
      queue.settled(3);
      // (the one taken back held a moment, for the next that does not yield - which goes first, nothing stopped)
      expect(w.made[1].sent).toEqual(["q3"]);
      await vi.advanceTimersByTimeAsync(YIELD_HOLD_MS / 2);
      queue.ask(asked(4).q);
      expect(w.made[1].sent).toEqual(["q3", "q4"]);
      queue.settled(4);
      await vi.advanceTimersByTimeAsync(YIELD_HOLD_MS);
      // (then those that yield, in the order asked, the one taken back asked again as it was)
      expect(w.made[1].sent).toEqual(["q3", "q4", "q1"]);
      expect(later.told).toEqual(["begun", "paused", "begun"]);
      queue.settled(1);
      expect(w.made[1].sent).toEqual(["q3", "q4", "q1", "q2"]);
      expect(w.made[1].stopped).toBe(false);
      // (one that yields asked while another that yields is on the worker: waits its turn, stopping nothing)
      queue.ask(asked(5, { yields: true }).q);
      expect(w.made[1].stopped).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("tells its watch each question it holds and lets go of", async () => {
    const w = workers();
    const heard: string[] = [];
    const queue = new WorkerQueue(w.start, { sent: (id) => heard.push(`sent ${id}`), settled: (id) => heard.push(`settled ${id}`), overdue: (id) => heard.push(`overdue ${id}`) });
    queue.ask(asked(1).q);
    queue.ask(asked(2).q);
    queue.ask(asked(3).q);
    await w.ready();
    queue.settled(1);
    queue.cancel(3);
    queue.overdue(2);
    expect(heard).toEqual(["sent 1", "sent 2", "sent 3", "settled 1", "settled 3", "overdue 2"]);
  });
});
