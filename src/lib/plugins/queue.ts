/**
 * A plugin's worker's questions, kept on the host (docs/PLUGINS.md, *When
 * plugins run*): handed to the worker one at a time, in the order asked -
 * the next once the one before is answered - so that a question's time runs
 * from its hand-over, never from its asking, and none waits out its time
 * behind another. A question may give how its line is made, not the line
 * (`Asked.line`): it is made as the question is handed over, and holds what
 * is so then - what a conversation sends, say. Not to be made any more, that
 * question fails, and the next is handed over.
 *
 * - **Past its time**, or **let go of** by whoever asked it while the worker
 *   is on it: that worker is stopped - there is no other way to stop what
 *   it is on - and that question alone fails. What waits behind it is
 *   handed to a worker started in its place.
 * - **Let go of while it waits**: taken out, and nothing is stopped.
 * - **A question that yields** (a later round of a search) gives way to one
 *   that does not: such a question goes before every one that yields, and
 *   where one that yields is on the worker as it is asked, that worker is
 *   stopped and the one it was on is asked again after - the same question,
 *   so the same answer (a round's draw gives the same set). Taken back, it
 *   waits a moment (`YIELD_HOLD_MS`) after each answer to one that does not
 *   yield, so that the next of those - a making's first look after its
 *   stereoisomers, its first round after its look - goes before it without
 *   the worker stopped again.
 * - **The worker gone of itself**: what it was on and what waits fail,
 *   saying why. **Its start failed**: what waits fails, saying why.
 */
import type { Asked, Watch } from "../calc/client";

/** A worker as its queue has it: started and ready - handed a question's line, or stopped (its lines from then on heard by no one; `takenBack`: because whoever asked what it was on let go of it, not for a fault of its own). */
export type QueueWorker = { send(line: string): unknown; stop(takenBack?: boolean): void };

/**
 * How long a question taken back to give way waits after an answer to one that does not yield, for the next of those to be asked:
 * longer than the page takes between one such question of a 3D structure's making and its next, which is the page's own work.
 */
export const YIELD_HOLD_MS = 2_000;

export class WorkerQueue {
  private waiting: Asked[] = [];
  /** Those taken back to give way, by id, and when one that does not yield was last let go of; what holds them back meanwhile. */
  private readonly takenBack = new Set<number>();
  private firstAt = -Infinity;
  private hold: ReturnType<typeof setTimeout> | null = null;
  private on: Asked | null = null;
  private worker: QueueWorker | null = null;
  private starting: Promise<QueueWorker> | null = null;
  private closed = false;

  constructor(
    /** A worker started, where none runs: ready, or why not. */
    private readonly start: () => Promise<QueueWorker>,
    /** What hears its questions as they are held and let go of: the worker's clock, what keeps the computer awake (./idle, ./awake). */
    private readonly watch?: Watch,
    /** Its worker gone with nothing waiting for another - stopped, or gone of itself: said before it is stopped. */
    private readonly down?: () => void,
  ) {}

  /** The questions it holds, by id: the one handed over, then those waiting. */
  held(): number[] {
    return [...(this.on ? [this.on.id] : []), ...this.waiting.map((q) => q.id)];
  }

  /** Whether it holds a question: handed over, or waiting. */
  busy(): boolean {
    return !!this.on || this.waiting.length > 0;
  }

  /** Its worker - running, or starting - where it has one. */
  alive(): boolean {
    return !!this.worker || !!this.starting;
  }

  /** Its worker, ready: the one running, or one started. */
  up(): Promise<QueueWorker> {
    if (this.worker) return Promise.resolve(this.worker);
    return this.begin();
  }

  ask(q: Asked): void {
    if (this.closed) return q.fail("its worker was stopped");
    this.watch?.sent(q.id);
    // (a question that does not yield, the worker on one that does: that one taken back, to be asked again after it)
    if (!q.yields && this.on?.yields) {
      const back = this.on;
      this.on = null;
      this.takenBack.add(back.id);
      back.paused();
      this.waiting.unshift(back);
      this.stopWorker();
    }
    this.waiting.push(q);
    this.next();
  }

  /** Answered: the next handed over. */
  settled(id: number): void {
    this.watch?.settled(id);
    if (this.on?.id === id) this.done();
    else this.drop(id);
    this.next();
  }

  /** Not answered in its time: the worker on it stopped, what waits handed to one started in its place. */
  overdue(id: number): void {
    this.watch?.overdue(id);
    this.letGo(id);
  }

  /** Let go of by whoever asked it: taken out where it waits; where it is on the worker, the worker stopped, what waits handed to one started in its place. */
  cancel(id: number): void {
    this.watch?.settled(id);
    this.letGo(id, true);
  }

  /**
   * Its worker gone of itself: what it was on, and what waits, failing with
   * `why` - not handed to another, which would go the same way. The next
   * question starts one afresh.
   */
  gone(worker: QueueWorker, why: string): void {
    if (this.worker !== worker) return;
    this.worker = null;
    this.failAll(why);
    this.down?.();
  }

  /** Its worker stopped, where it holds no question (gone unused: ./idle): true where it was. */
  idle(): boolean {
    if (this.busy() || this.starting) return false;
    this.stopWorker();
    return true;
  }

  /** Its worker stopped for good, what it holds let go of: its clients say why (lib/plugins/process `stopWorker`). */
  close(): Promise<void> {
    this.closed = true;
    this.waiting = [];
    this.takenBack.clear();
    if (this.hold) clearTimeout(this.hold);
    this.hold = null;
    this.on = null;
    this.starting = null;
    return Promise.resolve(this.stopWorker()).then(() => undefined);
  }

  private letGo(id: number, takenBack = false): void {
    if (this.on?.id === id) {
      this.done();
      this.stopWorker(takenBack);
      this.next();
    } else this.drop(id);
  }

  /** The one handed over, done with: where it does not yield, those taken back held a moment longer. */
  private done(): void {
    if (this.on && !this.on.yields) this.firstAt = Date.now();
    if (this.on) this.takenBack.delete(this.on.id);
    this.on = null;
  }

  private drop(id: number): void {
    this.waiting = this.waiting.filter((q) => q.id !== id);
    this.takenBack.delete(id);
  }

  private stopWorker(takenBack = false): unknown {
    const w = this.worker;
    this.worker = null;
    // (none to start in its place: said first)
    if (w && !this.waiting.length && !this.closed) this.down?.();
    return w?.stop(takenBack);
  }

  private failAll(why: string): void {
    const all = [...(this.on ? [this.on] : []), ...this.waiting];
    this.on = null;
    this.waiting = [];
    this.takenBack.clear();
    for (const q of all) {
      this.watch?.settled(q.id);
      q.fail(why);
    }
  }

  /** The next question handed over, where the worker is free: the first that does not yield, else the first. */
  private next(): void {
    if (this.on || this.closed || !this.waiting.length) return;
    if (!this.worker) {
      void this.begin().catch(() => undefined);
      return;
    }
    const k = Math.max(0, this.waiting.findIndex((q) => !q.yields));
    // (one taken back to give way, none that does not yield waiting: held a moment after the last of those, for the next)
    const left = this.firstAt + YIELD_HOLD_MS - Date.now();
    if (this.takenBack.has(this.waiting[k].id) && left > 0) {
      this.hold ??= setTimeout(() => {
        this.hold = null;
        this.next();
      }, left);
      return;
    }
    const [q] = this.waiting.splice(k, 1);
    this.on = q;
    let line: string;
    try {
      line = typeof q.line === "string" ? q.line : q.line();
    } catch (e) {
      // (nothing of it was handed over: the worker is free)
      if (this.on === q) this.on = null;
      this.watch?.settled(q.id);
      q.fail(e instanceof Error ? e.message : String(e));
      return this.next();
    }
    // (let go of as its line was made: not handed over)
    if (this.on !== q || !this.worker) return;
    q.begun(this.worker.send(line));
  }

  private begin(): Promise<QueueWorker> {
    if (this.starting) return this.starting;
    const s = this.start();
    this.starting = s;
    s.then(
      (w) => {
        // (stopped, or closed, as it started: not this queue's)
        if (this.starting !== s) return w.stop();
        this.starting = null;
        this.worker = w;
        this.next();
      },
      (e: unknown) => {
        if (this.starting !== s) return;
        this.starting = null;
        this.failAll(e instanceof Error ? e.message : String(e));
      },
    );
    return s;
  }
}
