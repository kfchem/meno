import { afterEach, describe, expect, it, vi } from "vitest";
import { identityText } from "../../../../lib/chem/identity";
import { forgetLaidOut, laidOutWithoutForms, layout2D, layout2DAfterForms, type LayoutInput } from "../../../../lib/layout/engine";
import { laidOutChecked } from "../../../../lib/layout/many";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import molecules from "../../../../../scripts/layout/molecules.json";
import { layOut, layOutAhead, layOutMany } from "./layOut";
import { measured } from "../../../../testing/timeouts";

describe("many structures laid out off the drawing's thread", () => {
  it("hands each back in the order given, read back against itself, saying how far it has got", async () => {
    const inputs = ["C[C@H](N)C(=O)O", "C/C=C/c1ccccc1", "C[N+](C)(C)CC(=O)[O-]", "C1CC[C@H]2CCCC[C@H]2C1"].map(fromSmiles);
    const told: number[] = [];
    const laid = await layOutMany(inputs, (n) => told.push(n));
    expect(laid).toHaveLength(inputs.length);
    laid.forEach((l, i) => {
      expect(l.notAsGiven).toEqual([]);
      // (the drawing for the structure in its place: the same as laying that one out alone)
      expect(l.layout!.x).toEqual(laidOutChecked(inputs[i]).layout!.x);
    });
    expect(told[told.length - 1]).toBe(inputs.length);
    expect(new Set(inputs.map(identityText)).size).toBe(inputs.length);
  });

  it("keeps a structure the engine cannot lay out in its place, saying so", async () => {
    // (a bond to an atom that is not there)
    const bad = { atoms: [{ el: "C", hs: 3 }], bonds: [{ a: 0, b: 5, order: 1 }] };
    const laid = await layOutMany([fromSmiles("CCO"), bad, fromSmiles("CCN")]);
    expect(laid).toHaveLength(3);
    expect(laid[0].notAsGiven).toEqual([]);
    expect(laid[2].notAsGiven).toEqual([]);
    expect(laid[1].notAsGiven.length).toBeGreaterThan(0);
  });
});

/** The app's own layout worker (layoutWorker.ts) run here, on what it is given: what it posts back, in order. */
const workerScope: { onmessage: ((e: { data: unknown }) => void) | null; postMessage: (m: unknown) => void } = { onmessage: null, postMessage: () => undefined };
function workerAnswers(message: unknown): unknown[] {
  const out: unknown[] = [];
  workerScope.postMessage = (m) => out.push(m);
  workerScope.onmessage!({ data: structuredClone(message) });
  return out;
}

/** A worker played here, the layout worker's answers given when told to; and every message posted to one, in order. */
const posted: { worker: LayoutWorkerPlayed; message: { id: number } & Record<string, unknown> }[] = [];
class LayoutWorkerPlayed {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  stopped = false;
  postMessage(message: { id: number } & Record<string, unknown>) {
    posted.push({ worker: this, message });
  }
  terminate() {
    this.stopped = true;
  }
}

/** The last message posted of a kind - `apart`, `without`, `after` - answered by its worker as the layout worker answers it. */
function answered(kind: string): LayoutWorkerPlayed {
  const p = [...posted].reverse().find((q) => kind in q.message)!;
  for (const a of workerAnswers(p.message)) p.worker.onmessage?.({ data: a });
  return p.worker;
}

const kinds = () => posted.map((p) => Object.keys(p.message).find((k) => k !== "id"));
const settled = () => new Promise((done) => setTimeout(done, 0));

describe("a structure laid out on the app's workers", () => {
  afterEach(() => vi.unstubAllGlobals());
  const alone = (input: LayoutInput) => {
    forgetLaidOut();
    const out = layout2D(input);
    forgetLaidOut();
    return out;
  };
  const played = async () => {
    vi.stubGlobal("self", workerScope);
    await import("./layoutWorker");
    vi.stubGlobal("Worker", LayoutWorkerPlayed);
    posted.length = 0;
  };
  // (tetrodotoxin: its drawing by forms puts a label on a bond, so it is laid out again without them - by the rules, which take no part)
  const tetrodotoxin = () => fromSmiles((molecules as { molecules: { name: string; smiles: string }[] }).molecules.find((m) => m.name === "Tetrodotoxin")!.smiles);

  it("gives the drawing the engine makes alone, asking nothing more where the forms make no fault", async () => {
    await played();
    const input = fromSmiles("CC(=O)Oc1ccccc1C(=O)O");
    const whole = alone(input);
    const laying = layOut(input);
    answered("apart");
    expect(await laying).toEqual(whole);
    expect(kinds()).toEqual(["apart"]);
  });

  it("where the forms make a fault, begins the layout by today's choices beside the drawing's at once, and lets it go where the rules take no part - its worker kept for the next", { timeout: measured(13_000) }, async () => {
    await played();
    const input = tetrodotoxin();
    const whole = alone(input);
    const laying = layOut(input);
    const drawing = answered("apart");
    expect(await laying).toEqual(whole);
    expect(kinds()).toEqual(["apart", "without"]);
    const beside = posted[1].worker;
    expect(beside).not.toBe(drawing);
    expect(posted[1].message.without).toMatchObject({ rulesOn: false });
    // (its answer, when it comes, left unread)
    answered("without");
    expect([beside.stopped, drawing.stopped]).toEqual([false, false]);
    forgetLaidOut();
    const again = layOut(input);
    answered("apart");
    expect(posted[posted.length - 1].worker).toBe(beside);
    expect(await again).toEqual(whole);
    forgetLaidOut();
  });

  it("where the rules take part, makes the drawing of the two - the one by today's choices from beside", { timeout: 120_000 }, async () => {
    await played();
    const input = tetrodotoxin();
    forgetLaidOut();
    // (as though the rules had taken part in the layout by them: the drawing's worker made it, and today's is needed)
    const fresh = { ...laidOutWithoutForms(input, true), engaged: true };
    const laying = layOut(input);
    const apart = posted[posted.length - 1];
    apart.worker.onmessage?.({ data: { id: apart.message.id, faulted: true } });
    apart.worker.onmessage?.({ data: { id: apart.message.id, ok: true, without: fresh } });
    answered("without");
    await settled();
    const after = posted[posted.length - 1];
    expect(after.worker).toBe(apart.worker);
    expect((after.message.after as { today: unknown }).today).toEqual(laidOutWithoutForms(input, false).laid);
    answered("after");
    forgetLaidOut();
    expect(await laying).toEqual(layout2DAfterForms(input, fresh, laidOutWithoutForms(input, false).laid));
  });

  it("lays out a structure ahead of being asked for at once on a worker beside the drawing's, so that the drawing's is never kept waiting behind it, and gives it when asked: the drawing the engine makes", async () => {
    await played();
    const [next, now] = [fromSmiles("CC(=O)Oc1ccccc1C(=O)O"), fromSmiles("CC(=O)Nc1ccc(O)cc1")];
    const expected = [alone(next), alone(now)];
    const ahead = layOutAhead(next);
    const laying = layOut(now);
    expect(kinds()).toEqual(["input", "apart"]);
    expect(posted[0].worker).not.toBe(posted[1].worker);
    answered("apart");
    expect(await laying).toEqual(expected[1]);
    answered("input");
    expect(await ahead()).toEqual(expected[0]);
    // (asked for again: the same layout, nothing more asked of a worker)
    expect(await ahead()).toEqual(expected[0]);
    expect(posted).toHaveLength(2);
    forgetLaidOut();
  });

  it("lets go of a structure laid out ahead where the drawing's own faults with its forms, and lays it out on the drawing's worker when it is asked for", { timeout: 120_000 }, async () => {
    await played();
    const next = fromSmiles("CC(=O)Oc1ccccc1C(=O)O");
    const expected = alone(next);
    const ahead = layOutAhead(next);
    const laying = layOut(tetrodotoxin());
    const [byAhead, drawing] = [posted[0].worker, posted[1].worker];
    answered("apart");
    await laying;
    expect([byAhead.stopped, drawing.stopped]).toEqual([true, false]);
    const asked = ahead();
    await settled();
    const last = posted[posted.length - 1];
    expect([Object.keys(last.message).find((k) => k !== "id"), last.worker]).toEqual(["apart", drawing]);
    answered("apart");
    expect(await asked).toEqual(expected);
    forgetLaidOut();
  });
});

it("is laid out here where a page lets no worker start, once that was looked for, the same drawing", async () => {
  vi.resetModules();
  const tried = vi.fn();
  vi.stubGlobal("Worker", class { constructor() { tried(); throw new Error("SecurityError"); } });
  try {
    const page = await import("./layOut");
    const ethanol = fromSmiles("CCO");
    await expect(page.layOut(ethanol)).rejects.toThrow("SecurityError");
    await page.layoutWorkersFound();
    tried.mockClear();
    expect(await page.layOut(ethanol)).toEqual(layout2D(ethanol));
    expect(page.aheadPossible()).toBe(false);
    expect(tried).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});
