/**
 * Meno's Duplicates and As conformers run from the page in turns (workflow/meno
 * `runMenoInTurns`): its card says it is running, and how far, while it
 * works; its results go in at the end as one edit; Run pressed again
 * meanwhile starts nothing more. Check structures the same (utils/inTurns), many of them off the drawing thread (workflow/checkOff).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Its turns, as the test has them: one an entry, each waiting to be let go where the gate is shut. */
const gate = { shut: false, waiting: [] as (() => void)[] };
vi.mock("../utils/inTurns", async (actual) => {
  const turns = await actual<typeof import("../utils/inTurns")>();
  const held = { slice: 0, tell: 0, pause: () => (gate.shut ? new Promise<void>((go) => gate.waiting.push(go)) : Promise.resolve()) };
  return { ...turns, inTurns: (...[make, how]: Parameters<typeof turns.inTurns>) => turns.inTurns(make, { ...how, ...held }) };
});

/** What tells As conformers which stereoisomer each is, stood in for: all one, after what the test does meanwhile, and what it waits for. */
const asking = { meanwhile: () => {}, answer: Promise.resolve() };
vi.mock("../../../../lib/roles/worker", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/roles/worker")>()),
  rolePlugin: (role: string) => (role === "configurations" ? { id: "invented", version: "1.0.0", name: "Invented" } : undefined),
  pluginWorker: async () => ({ request: async (_op: string, args: { molblocks: string[] }) => {
      asking.meanwhile();
      await asking.answer;
      return { molecules: args.molblocks.map(() => ({ elements: [], key: "A" })) };
    },
  }),
}));

/** The gate opened, and the turns waiting let go. */
function open() {
  gate.shut = false;
  for (const go of gate.waiting.splice(0)) go();
}
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import type { Model, Molecule3D } from "./types";
import { checked, readOf } from "../workflow/checkStructures";
import { enumerateWorkerMade, type CheckAsked, type WorkerAsked } from "../workflow/enumerateOff";
import { stateOf } from "../workflow/flow";
import { measured } from "../../../../testing/timeouts";
import "../../../../testing/runsThere";

/** A conformer set of three frames of water - the first two alike. */
const waters = (): Omit<Molecule3D, "id"> => {
  const xyz = [0, 0, 0, 0.76, 0.59, 0, -0.76, 0.59, 0];
  return {
    atoms: [
      { el: "O", x: 0, y: 0, z: 0 },
      { el: "H", x: 0.76, y: 0.59, z: 0 },
      { el: "H", x: -0.76, y: 0.59, z: 0 },
    ],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ],
    frames: [xyz.map((v, i) => v + (i === 3 ? 0.001 : 0)), xyz.map((v, i) => v + (i === 3 ? 0.4 : 0))],
    energies: [-76, -75.999, -75.99],
    conformerSet: true,
    at: { x: 0, y: 0 },
  };
};

/** A page of `m`, in a set wired to Meno's Duplicates, or another step of `kind`: the store, and the step. */
function page(m: Omit<Molecule3D, "id">, kind: "duplicates" | "as-conformers" = "duplicates") {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  doc.edit("water", (d) => ({ ...d, molecules3d: [{ ...m, id: 1 }], nextMolecule3dId: 2 }));
  const set = st().addSet({ x0: -3, y0: -3, x1: 3, y1: 3 });
  const step = st().addStep(kind, "meno", 10, 0);
  st().connect({ set }, step);
  return { doc, st, step };
}

/** Five thousand frames of water, each a hair from the first: work for several turns. */
const many = (): Omit<Molecule3D, "id"> => {
  const w = waters();
  const xyz = w.atoms.flatMap((a) => [a.x, a.y, a.z]);
  const frames = Array.from({ length: 4_999 }, (_, k) => xyz.map((v, i) => v + (i === 3 ? (k % 7) * 1e-4 : 0)));
  return { ...w, frames, energies: Array.from({ length: 5_000 }, (_, k) => -76 + k * 1e-7) };
};

/** A water one of whose hydrogens stands `by` times as far, not asked of before: what was answered for a molecule is kept. */
const wide = (by: number): Omit<Molecule3D, "id"> => {
  const { atoms, bonds, at } = waters();
  return { atoms: atoms.map((a) => ({ ...a, x: a.x * by })), bonds, at };
};

describe("Meno's Duplicates, run from the page", () => {
  beforeEach(() => {
    gate.shut = false;
    gate.waiting.length = 0;
    asking.meanwhile = () => {};
    asking.answer = Promise.resolve();
  });

  it("is stopped from its menu at its next turn: nothing put in, and its card says it was stopped", async () => {
    const { st, step, doc } = page(many());
    gate.shut = true;
    const ran = st().runStep(step);
    // (held at a turn, part of the way through)
    await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
    expect(st().menoWorking[step]?.done).toBeGreaterThan(0);
    st().stopStep(step);
    open();
    await ran;
    expect(st().menoWorking[step]).toBeUndefined();
    const after = st().steps.find((s) => s.id === step)!;
    expect(after.ran).toMatchObject({ ok: false, stopped: true, said: expect.stringMatching(/^Stopped after \d+:\d\d$/) });
    expect(stateOf(doc.getState(), after, "meno")).toBe("stopped");
    // (its exits' sets as they were: not run)
    expect(st().sets.filter((b) => b.made?.step === step && b.made.holds)).toHaveLength(0);
  });

  it("puts in what it worked out of what came in when it started, where that changed while it worked - and is changed", async () => {
    const { st, step, doc } = page(many());
    gate.shut = true;
    const ran = st().runStep(step);
    // (held at a turn, part of the way through)
    await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
    expect(st().menoWorking[step]?.done).toBeGreaterThan(0);
    // (the molecule moved out of its set meanwhile)
    doc.edit("move", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => ({ ...m, at: { x: 50, y: 50 } })) }));
    open();
    await ran;
    const after = st().steps.find((s) => s.id === step)!;
    expect(after.ran).toMatchObject({ ok: true });
    expect(stateOf(doc.getState(), after, "meno")).toBe("changed");
    // (both its exits' sets filled: what it kept, and what it set aside)
    expect(st().sets.filter((b) => b.made?.step === step && b.made.holds)).toHaveLength(2);
  }, measured(580));

  it("puts in nothing where it was deleted while it worked", async () => {
    const { st, step } = page(many());
    gate.shut = true;
    const ran = st().runStep(step);
    // (held at a turn, part of the way through)
    await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
    expect(st().menoWorking[step]?.done).toBeGreaterThan(0);
    st().removeStep(step);
    open();
    await ran;
    expect(st().steps.some((s) => s.id === step)).toBe(false);
    expect(st().sets).toHaveLength(1);
    expect(st().menoWorking[step]).toBeUndefined();
  }, measured(200));

  it("says it is running while it works, and puts its results in at the end, as one edit", async () => {
    const { doc, st, step } = page(waters());
    const ran = st().runStep(step);
    // (working: its card running, not all of its entries through yet)
    expect(st().menoWorking[step]).toMatchObject({ total: 3 });
    expect(st().menoWorking[step]!.done).toBeLessThan(3);
    void st().runStep(step);
    await ran;
    expect(st().menoWorking[step]).toBeUndefined();
    const after = st().steps.find((s) => s.id === step)!;
    expect(after.ran).toMatchObject({ ok: true, said: "0:00 \u00b7 2 of 3 kept" });
    expect(st().sets.filter((b) => b.made?.step === step && b.made.holds)).toHaveLength(2);
    expect(doc.history().undoLabel).toBe("run step");
  });

  it("runs As conformers in turns too: running while it works, stopped at its next turn, its line as it is at once", async () => {
    // (the three as frames of a molecule, no conformer set yet)
    const { conformerSet: _, ...frames } = waters();
    const { doc, st, step } = page(frames, "as-conformers");
    gate.shut = true;
    const ran = st().runStep(step);
    await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
    expect(st().menoWorking[step]).toMatchObject({ total: 3, done: 1 });
    st().stopStep(step);
    open();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, stopped: true });
    await st().runStep(step);
    expect(st().menoWorking[step]).toBeUndefined();
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "1 compound \u00b7 3" });
    expect(doc.history().undoLabel).toBe("run step");
  });

  it("As conformers, deleted or its wire taken off while it was asked which stereoisomer each is: nothing put in, and said where there is a step to say it", async () => {
    const gone = page(wide(1.01), "as-conformers");
    let asked = 0;
    asking.meanwhile = () => {
      asked++;
      gone.st().removeStep(gone.step);
    };
    await gone.st().runStep(gone.step);
    expect(gone.st().steps).toHaveLength(0);
    expect(gone.st().menoWorking[gone.step]).toBeUndefined();

    const { doc, st, step } = page(wide(1.02), "as-conformers");
    asking.meanwhile = () => {
      asked++;
      doc.edit("unwire", (d) => ({ ...d, wires: [] }));
    };
    await st().runStep(step);
    expect(asked).toBe(2);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: "Nothing comes into it" });
    expect(st().menoWorking[step]).toBeUndefined();
  });

  it.each(["stopStep", "stopAll"] as const)("As conformers, stopped by %s while it still asks which stereoisomer each is: at once, the answer not waited for, and nothing put in when it lands", async (stop) => {
    const { doc, st, step } = page(wide(stop === "stopStep" ? 1.03 : 1.04), "as-conformers");
    let asked = 0;
    let answered = () => {};
    asking.meanwhile = () => void asked++;
    asking.answer = new Promise((go) => (answered = go));
    const ran = st().runStep(step);
    // (a wait this long is seen: its card runs, and offers Stop)
    await vi.waitFor(() => expect(st().menoWorking[step]).toMatchObject({ total: 0, done: 0 }), 3_000);
    st()[stop](step);
    await ran;
    const stopped = st().steps.find((s) => s.id === step)!;
    expect(stopped.ran).toMatchObject({ ok: false, stopped: true, said: expect.stringMatching(/^Stopped after \d+:\d\d$/) });
    expect(stateOf(doc.getState(), stopped, "meno")).toBe("stopped");
    expect(st().menoWorking[step]).toBeUndefined();
    answered();
    await new Promise((go) => setTimeout(go, 20));
    expect(st().steps.find((s) => s.id === step)!.ran).toEqual(stopped.ran);
    expect(st().sets.filter((b) => b.made?.step === step && b.made.holds)).toHaveLength(0);
    // (and run again, on what it has been told meanwhile)
    await st().runStep(step);
    expect(asked).toBe(1);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "1 compound \u00b7 1" });
  });

  it("As conformers, stopped before its asking has taken long enough to be seen: stopped all the same", async () => {
    const { st, step } = page(wide(1.05), "as-conformers");
    asking.meanwhile = () => st().stopStep(step);
    await st().runStep(step);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, stopped: true });
  });
});

describe("Check structures, run from the page", () => {
  beforeEach(() => {
    gate.shut = false;
    gate.waiting.length = 0;
  });

  /** Three structures drawn, a methanol each - or a chain of `size` carbons - in a set wired to the step. */
  function drawn(size = 0) {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const at = [0, 10, 20];
    const chain = (i: number) => 10_000 * (i + 1);
    doc.edit("draw", (d) => ({
      ...d,
      model: size
        ? {
            atoms: at.flatMap((y, i) => Array.from({ length: size }, (_, k) => ({ id: chain(i) + k, el: "C", x: 1.5 * k, y, r: 0.9 }))),
            bonds: at.flatMap((_, i) => Array.from({ length: size - 1 }, (_, k) => ({ id: chain(i) + 5_000 + k, a: chain(i) + k, b: chain(i) + k + 1, order: 1 as const }))),
          }
        : {
            atoms: at.flatMap((x, i) => [{ id: 10 * i + 1, el: "C", x, y: 0, r: 0.9 }, { id: 10 * i + 2, el: "O", x: x + 1.5, y: 0, r: 0.9 }]),
            bonds: at.map((_, i) => ({ id: 100 + i, a: 10 * i + 1, b: 10 * i + 2, order: 1 as const })),
          },
      nextId: 100_000,
    }));
    const set = st().addSet({ x0: -5, y0: -5, x1: 25 + 1.5 * size, y1: 25 });
    const step = st().addStep("check-structures", "meno", 40, 0);
    st().connect({ set }, step);
    return { doc, st, step, ran: () => st().steps.find((s) => s.id === step)!.ran };
  }
  const made = (st: ReturnType<typeof drawn>["st"], step: number) => st().sets.filter((b) => b.made?.step === step && b.made.holds);

  it("lets the page go on between two structures, its card saying how far it is; stopped there, nothing is put in, and run again it is done", async () => {
    const { st, step, ran } = drawn();
    gate.shut = true;
    const going = st().runStep(step);
    // (held between the first structure and the second)
    await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
    expect(st().menoWorking[step]).toMatchObject({ done: 1, total: 3 });
    st().stopStep(step);
    open();
    await going;
    expect(st().menoWorking[step]).toBeUndefined();
    expect(ran()).toMatchObject({ ok: false, stopped: true, said: expect.stringMatching(/^Stopped after \d+:\d\d$/) });
    expect(made(st, step)).toHaveLength(0);
    // (run again, and Run pressed once more while it works: one run)
    gate.shut = true;
    const anew = st().runStep(step);
    await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
    const more = st().runStep(step);
    expect(gate.waiting).toHaveLength(1);
    open();
    await Promise.all([anew, more]);
    expect(st().menoWorking[step]).toBeUndefined();
    expect(ran()).toMatchObject({ ok: true, said: "3 of 3 kept" });
    // (both its exits' sets)
    expect(made(st, step)).toHaveLength(2);
  });

  it("has many atoms checked off the drawing thread, some structures at a time: stopped between two nothing is put in, and run again its results go in as one edit", async () => {
    /** A worker that answers each message when it is let go. */
    const sent: { id: number; drawn: Model[]; answer: () => void }[] = [];
    class Held {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      onerror = null;
      postMessage({ id, asked }: { id: number; asked: WorkerAsked }) {
        if (asked.way !== "check") return;
        const { drawn, keep } = structuredClone(asked) as CheckAsked;
        sent.push({ id, drawn: [...drawn], answer: () => this.onmessage?.({ data: { id, ok: true, made: drawn.map((m) => checked(readOf(m), new Set(keep))) } }) });
      }
      terminate() {}
    }
    (globalThis as { Worker?: unknown }).Worker = Held;
    enumerateWorkerMade(() => new Held() as unknown as Worker);
    try {
      const { doc, st, step, ran } = drawn(1_000);
      const going = st().runStep(step);
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      expect(sent[0].drawn).toHaveLength(2);
      expect(st().menoWorking[step]).toMatchObject({ done: 0, total: 3 });
      st().stopStep(step);
      sent[0].answer();
      await going;
      expect(ran()).toMatchObject({ ok: false, stopped: true });
      expect(made(st, step)).toHaveLength(0);
      expect(sent).toHaveLength(1);
      const before = doc.getState();
      const anew = st().runStep(step);
      await vi.waitFor(() => expect(sent).toHaveLength(2));
      sent[1].answer();
      await vi.waitFor(() => expect(sent).toHaveLength(3));
      sent[2].answer();
      await anew;
      expect(ran()).toMatchObject({ ok: true, said: "3 of 3 kept" });
      expect(made(st, step)).toHaveLength(2);
      expect(doc.history().undoLabel).toBe("run step");
      doc.undo();
      expect(doc.getState().sets).toEqual(before.sets);
    } finally {
      delete (globalThis as { Worker?: unknown }).Worker;
    }
  }, measured(20_000));
});
