import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { jobsWaiting, LetGo, MOMENT_MS } from "../../../../lib/work/keptWorker";
import { cipAnswersOf, cipSaid, type CipJob } from "./cipMarks";
import { cipMarksAsked } from "./cipRun";

// The drawing's R and S as the page asks for them of their worker: one structure not worked out says so of its own centres and takes
// none from the others, and nothing is worked out for a drawing nobody looks at any more.

class Worked {
  static made: Worked[] = [];
  /** The sizes of the structures it never answers of, by their atoms. */
  static never = new Set<number>();
  onmessage: ((e: MessageEvent) => void) | null = null;
  got: { id: number; job: CipJob }[] = [];
  ended = false;
  private busy = false;
  constructor() {
    Worked.made.push(this);
  }
  postMessage(q: { id: number; job: CipJob }): void {
    this.got.push(q);
    setTimeout(() => {
      if (this.ended || this.busy) return;
      if (Worked.never.has(q.job.input.atoms.length)) return void (this.busy = true);
      this.onmessage?.({ data: { id: q.id, ok: true, answers: cipAnswersOf(q.job) } } as MessageEvent);
    }, 5);
  }
  terminate(): void {
    this.ended = true;
  }
}

/** `smiles` drawn, R and S asked for at the atoms `at`. */
const asking = (smiles: string, at: readonly number[]) => {
  const m = drawnFromSmiles(smiles);
  return { ...m, atoms: m.atoms.map((a) => (at.includes(a.id) ? { ...a, stereoShown: true as const } : a)) };
};
/** Alaninol and threonine beside each other. */
const two = () => asking("C[C@H](N)CO.C[C@@H](O)[C@H](N)C(=O)O", [2, 7, 9]);

describe("R and S asked of their worker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Worked.made = [];
    Worked.never = new Set();
    vi.stubGlobal("Worker", Worked);
  });
  afterEach(async () => {
    await vi.advanceTimersByTimeAsync(120_000);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("come for each structure of a drawing, and where one is not worked out in time its centres say so, and no other's", async () => {
    const m = two();
    const all = cipMarksAsked(m);
    await vi.advanceTimersByTimeAsync(100);
    expect((await all).centres.size).toBe(3);
    // (threonine never answered of)
    Worked.never = new Set([8]);
    const some = cipMarksAsked({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x + 1 })) });
    await vi.advanceTimersByTimeAsync(30_000 + MOMENT_MS + 100);
    const marks = await some;
    expect(marks.centres.size).toBe(1);
    expect([...marks.said.values()]).toEqual([cipSaid("late", "centre"), cipSaid("late", "centre")]);
    expect(cipSaid("late", "centre")).toBe("No R or S: it was not worked out in time.");
  });

  it("are dropped with the drawing they were asked of, the worker let go where it is at them", async () => {
    const shown = asking("CC[C@H](N)CO", [3]);
    Worked.never = new Set([shown.atoms.length]);
    const left = new AbortController();
    const asked = cipMarksAsked(shown, undefined, left.signal);
    const said = expect(asked).rejects.toBeInstanceOf(LetGo);
    await vi.advanceTimersByTimeAsync(1000);
    left.abort();
    await said;
    await vi.advanceTimersByTimeAsync(MOMENT_MS + 10);
    expect(jobsWaiting()).toBe(0);
    expect(Worked.made.every((w) => w.ended)).toBe(true);
  });
});
