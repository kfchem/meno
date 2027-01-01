import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGAIN_MS, jobsWaiting, keptWorker, LetGo, MOMENT_MS, NotInTime, REST_MS, type Rules } from "./keptWorker";

type Q = { n: number; took?: number; breaks?: true; says?: string };
type A = { id: number; ok: true; twice: number };

/** A worker on the clock: each question answered `took` ms after its turn, one after another; one that `breaks` fails it, one that `says` is answered with an error. */
class Clocked {
  static made: Clocked[] = [];
  static loads = true;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  got: (Q & { id: number })[] = [];
  ended = false;
  private busy = false;
  private queue: (Q & { id: number })[] = [];
  constructor() {
    Clocked.made.push(this);
    if (!Clocked.loads) setTimeout(() => this.onerror?.({ message: "no such file" } as ErrorEvent), 1);
  }
  postMessage(q: Q & { id: number }): void {
    this.got.push(q);
    this.queue.push(q);
    if (Clocked.loads) this.next();
  }
  terminate(): void {
    this.ended = true;
  }
  private next(): void {
    const q = this.busy ? undefined : this.queue.shift();
    if (!q) return;
    this.busy = true;
    setTimeout(() => {
      if (this.ended) return;
      this.busy = false;
      if (q.breaks) this.onerror?.({ message: "broken" } as ErrorEvent);
      else if (q.says) this.onmessage?.({ data: { id: q.id, ok: false, error: q.says } } as MessageEvent);
      else this.onmessage?.({ data: { id: q.id, ok: true, twice: 2 * q.n } } as MessageEvent);
      if (!this.ended) this.next();
    }, q.took ?? 10);
  }
}

const kept = (rules: Partial<Rules> = {}) => keptWorker<Q, A>(() => new Clocked() as unknown as Worker, { most: 5000, ...rules });
/** What came of a promise, by its name. */
const cameOf = (p: Promise<A>) => {
  const said = { is: "waiting" as string | number };
  p.then((a) => (said.is = a.twice), (e: Error) => (said.is = e instanceof LetGo ? "left" : e instanceof NotInTime ? "not in time" : e.message));
  return said;
};
/** How many questions the workers were handed. */
const asked = () => Clocked.made.reduce((n, m) => n + m.got.length, 0);
const leaver = () => {
  const c = new AbortController();
  return { signal: c.signal, leave: () => c.abort() };
};

describe("a kept worker's jobs", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Clocked.made = [];
    Clocked.loads = true;
  });
  afterEach(() => vi.useRealTimers());

  it("are done one after another by one worker, handed as many ahead as its rules say", async () => {
    const w = kept({ ahead: 3 });
    const all = [1, 2, 3, 4, 5].map((n) => cameOf(w.ask({ n })));
    expect(Clocked.made[0].got.map((q) => q.n)).toEqual([1, 2, 3]);
    await vi.advanceTimersByTimeAsync(100);
    expect(all.map((x) => x.is)).toEqual([2, 4, 6, 8, 10]);
    expect(Clocked.made).toHaveLength(1);
    expect(w.jobs()).toBe(0);
  });

  it("are dropped where nobody waits for them any more: at once in the queue, and after a moment where the worker is at them", async () => {
    const w = kept();
    const [long, queued, other] = [leaver(), leaver(), leaver()];
    const a = cameOf(w.ask({ n: 1, took: 1_000_000 }, long));
    const b = cameOf(w.ask({ n: 2 }, queued));
    const c = cameOf(w.ask({ n: 3 }, other));
    queued.leave();
    expect(w.jobs()).toBe(2);
    long.leave();
    await vi.advanceTimersByTimeAsync(MOMENT_MS - 1);
    expect([a.is, b.is, c.is]).toEqual(["left", "left", "waiting"]);
    expect(Clocked.made[0].ended).toBe(false);
    await vi.advanceTimersByTimeAsync(20);
    expect(Clocked.made[0].ended).toBe(true);
    expect(c.is).toBe(6);
    expect(Clocked.made).toHaveLength(2);
    expect(Clocked.made[1].got.map((q) => q.n)).toEqual([3]);
  });

  it("keep the worker where the one nobody waits for ends within its moment", async () => {
    const w = kept();
    const one = leaver();
    void cameOf(w.ask({ n: 1, took: 100 }, one));
    one.leave();
    const next = cameOf(w.ask({ n: 2 }));
    await vi.advanceTimersByTimeAsync(200);
    expect(next.is).toBe(4);
    expect(Clocked.made).toHaveLength(1);
  });

  it("have one moment together where many handed ahead are left at once", async () => {
    const w = kept({ ahead: 16 });
    const all = leaver();
    for (let n = 0; n < 16; n++) void cameOf(w.ask({ n, took: 200 }, all));
    all.leave();
    const next = cameOf(w.ask({ n: 20 }));
    await vi.advanceTimersByTimeAsync(2 * MOMENT_MS);
    expect(next.is).toBe(40);
    expect(w.jobs()).toBe(0);
  });

  it("asked twice under one key are one job, which lasts until the last who asked has left", async () => {
    const w = kept();
    const [p, q] = [leaver(), leaver()];
    const a = cameOf(w.ask({ n: 1, took: 1000 }, { key: "k", ...p }));
    const b = cameOf(w.ask({ n: 1, took: 1000 }, { key: "k", ...q }));
    expect(w.jobs()).toBe(1);
    p.leave();
    await vi.advanceTimersByTimeAsync(1100);
    expect([a.is, b.is]).toEqual(["left", 2]);
    expect(Clocked.made[0].got).toHaveLength(1);
  });

  it("have a limit each, counted from their own turn: past it they are refused, and the rest go on with a new worker", async () => {
    const w = kept({ most: 3000, ahead: 4 });
    const a = cameOf(w.ask({ n: 1, took: 2900 }));
    const b = cameOf(w.ask({ n: 2, took: 1_000_000 }));
    const c = cameOf(w.ask({ n: 3, took: 2900 }));
    await vi.advanceTimersByTimeAsync(2900 + 3000);
    expect([a.is, b.is, c.is]).toEqual([2, "waiting", "waiting"]);
    await vi.advanceTimersByTimeAsync(MOMENT_MS + 2900);
    expect([a.is, b.is, c.is]).toEqual([2, "not in time", 6]);
    expect(Clocked.made).toHaveLength(2);
    expect(Clocked.made[1].got.map((q) => q.n)).toEqual([3]);
  });

  it("are not counted against while the page was held or asleep: at most a second of it", async () => {
    vi.useRealTimers();
    // (a clock whose timers come late, as a held page's do: `late(ms)` goes on by that much at once, and each due runs once, at its end)
    let now = 0;
    let next = 0;
    const timers = new Map<number, { at: number; run: () => void }>();
    const late = async (ms: number) => {
      now += ms;
      for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now && timers.delete(id)) t.run();
      await Promise.resolve();
    };
    vi.stubGlobal("setTimeout", (run: () => void, ms = 0) => (timers.set(++next, { at: now + ms, run }), next));
    vi.stubGlobal("clearTimeout", (id: number) => void timers.delete(id));
    try {
      class Quiet {
        static last: Quiet;
        onmessage: ((e: MessageEvent) => void) | null = null;
        id = 0;
        constructor() {
          Quiet.last = this;
        }
        postMessage(q: { id: number }) {
          this.id = q.id;
        }
        terminate() {}
      }
      const w = keptWorker<Q, A>(() => new Quiet() as unknown as Worker, { most: 3000 });
      const a = cameOf(w.ask({ n: 1 }));
      await late(500);
      // (asleep for a minute: a second of it counted, two left)
      await late(60_000);
      await late(MOMENT_MS);
      await late(1000);
      await late(0);
      expect(a.is).toBe("waiting");
      Quiet.last.onmessage!({ data: { id: Quiet.last.id, ok: true, twice: 2 } } as MessageEvent);
      await Promise.resolve();
      expect(a.is).toBe(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("lose the one the worker failed at, and no other; none is asked twice of a worker that answers", async () => {
    const w = kept({ ahead: 4 });
    const all = [w.ask({ n: 1 }), w.ask({ n: 2, breaks: true }), w.ask({ n: 3 }), w.ask({ n: 4 })].map(cameOf);
    await vi.advanceTimersByTimeAsync(100);
    expect(all.map((x) => x.is)).toEqual([2, "broken", 6, 8]);
    expect(Clocked.made.map((m) => m.got.map((q) => q.n))).toEqual([[1, 2, 3, 4], [3, 4]]);
  });

  it("are refused at once under a key given up, in time, by failing or with an error; without one, and once let go, they are tried", async () => {
    const w = kept({ most: 1000 });
    const first = [w.ask({ n: 1, took: 1_000_000 }, { key: "long" }), w.ask({ n: 2, breaks: true }, { key: "breaks" }), w.ask({ n: 4, says: "no" }, { key: "says" })].map(cameOf);
    await vi.advanceTimersByTimeAsync(3000);
    expect(first.map((x) => x.is)).toEqual(["not in time", "broken", "no"]);
    const before = asked();
    const again = [w.ask({ n: 1 }, { key: "long" }), w.ask({ n: 2 }, { key: "breaks" }), w.ask({ n: 4 }, { key: "says" })].map(cameOf);
    await vi.advanceTimersByTimeAsync(100);
    expect(again.map((x) => x.is)).toEqual(["not in time", "broken", "no"]);
    expect(["long", "breaks", "says", "other"].map((k) => w.givenUp(k)?.message)).toEqual(["not worked out in time", "broken", "no", undefined]);
    expect(asked()).toBe(before);
    const byHand = cameOf(w.ask({ n: 1 }));
    await vi.advanceTimersByTimeAsync(100);
    expect(byHand.is).toBe(2);
    // (one its askers left is not given up)
    const one = leaver();
    void cameOf(w.ask({ n: 3 }, { key: "left", ...one }));
    one.leave();
    const back = cameOf(w.ask({ n: 3 }, { key: "left" }));
    await vi.advanceTimersByTimeAsync(100);
    expect(back.is).toBe(6);
    w.letGo();
    const anew = cameOf(w.ask({ n: 1 }, { key: "long" }));
    await vi.advanceTimersByTimeAsync(100);
    expect(anew.is).toBe(2);
  });

  it("are tried again under a key given up once a minute has gone by, and are as any other once they come", async () => {
    const w = kept({ most: 1000 });
    const ask = (q: Partial<Q> = {}) => cameOf(w.ask({ n: 1, ...q }, { key: "k" }));
    ask({ breaks: true });
    await vi.advanceTimersByTimeAsync(AGAIN_MS);
    const early = ask();
    await vi.advanceTimersByTimeAsync(20);
    expect([early.is, w.givenUp("k")]).toEqual(["broken", undefined]);
    const later = ask();
    await vi.advanceTimersByTimeAsync(20);
    expect(later.is).toBe(2);
    // (come once, it is given up afresh: a minute again, not two)
    ask({ breaks: true });
    await vi.advanceTimersByTimeAsync(AGAIN_MS + 20);
    const then = ask();
    await vi.advanceTimersByTimeAsync(20);
    expect(then.is).toBe(2);
  });

  it("given up time after time are tried ever more seldom, however often they are asked: two that wake each other never go round in a circle", async () => {
    const w = kept({ most: 1000 });
    const tries: number[] = [];
    for (let minute = 0; minute < 64; minute++) {
      const before = asked();
      for (let s = 0; s < 60; s++) {
        for (const key of ["a", "b"]) if (!w.givenUp(key)) void cameOf(w.ask({ n: 1, took: 1_000_000 }, { key }));
        await vi.advanceTimersByTimeAsync(1000);
      }
      if (asked() > before) tries.push(minute);
    }
    expect(asked()).toBeLessThanOrEqual(2 * 7);
    expect(tries.length).toBeGreaterThanOrEqual(5);
  });

  it("are all refused where no worker can be had, two tried and no more", async () => {
    Clocked.loads = false;
    const w = kept();
    const all = [1, 2, 3, 4, 5].map((n) => cameOf(w.ask({ n })));
    await vi.advanceTimersByTimeAsync(100);
    expect(all.map((x) => x.is)).toEqual(Array(5).fill("no such file"));
    expect(Clocked.made).toHaveLength(2);
    expect(w.jobs()).toBe(0);
  });

  it("let the worker go after a rest, and the next asks a new one", async () => {
    const ended = vi.fn();
    const w = kept({ ended });
    void cameOf(w.ask({ n: 1 }));
    await vi.advanceTimersByTimeAsync(REST_MS - 1000);
    void cameOf(w.ask({ n: 2 }));
    await vi.advanceTimersByTimeAsync(REST_MS - 1000);
    expect(Clocked.made[0].ended).toBe(false);
    await vi.advanceTimersByTimeAsync(2000);
    expect(Clocked.made[0].ended).toBe(true);
    expect(ended).toHaveBeenCalledTimes(1);
    const again = cameOf(w.ask({ n: 3 }));
    await vi.advanceTimersByTimeAsync(20);
    expect(again.is).toBe(6);
    expect(Clocked.made).toHaveLength(2);
  });

  it("hand over what goes with no copy only at its turn", async () => {
    const w = kept({ ahead: 4 });
    void cameOf(w.ask({ n: 1 }, { transfer: [] }));
    void cameOf(w.ask({ n: 2 }, { transfer: [] }));
    expect(Clocked.made[0].got.map((q) => q.n)).toEqual([1]);
    await vi.advanceTimersByTimeAsync(11);
    expect(Clocked.made[0].got.map((q) => q.n)).toEqual([1, 2]);
  });

  it("leave none behind after a hundred asked and left", async () => {
    const w = kept({ ahead: 16 });
    const before = jobsWaiting();
    for (let n = 0; n < 100; n++) {
      const one = leaver();
      void cameOf(w.ask({ n, took: 1_000_000 }, one));
      await vi.advanceTimersByTimeAsync(5);
      one.leave();
    }
    await vi.advanceTimersByTimeAsync(2 * MOMENT_MS);
    expect(w.jobs()).toBe(0);
    expect(jobsWaiting()).toBeLessThanOrEqual(before);
    expect(Clocked.made.filter((m) => !m.ended)).toHaveLength(0);
  });
});
