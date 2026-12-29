/**
 * A step answered while the run goes on (workflow/runOrder): it goes again
 * once the steps under way have ended, and after it those of the run it
 * leads to, each once; a run with no question goes as its wires say.
 * *Check structures* throughout, each held at a gate here until let go.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Model, WorkflowStep } from "./types";

const began: number[] = [];
const gates = new Map<number, Promise<void>>();
/** The step that asks. */
let asking = 0;
vi.mock("../workflow/checkOff", () => ({
  checkedOff: async (drawn: readonly Model[], _keep: unknown, how: { stopped: () => boolean }, id: number) => {
    began.push(id);
    await gates.get(id);
    // (a carbene drawn without dots: may be paired or not)
    return how.stopped() ? null : drawn.map((m) => (m.atoms.length === 1 && id === asking ? { aside: "open", kind: "radical or not", open: { atoms: [m.atoms[0].id], paired: { as: "drawn" as const } } } : { as: "drawn" as const }));
  },
}));

import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { readWorkspace } from "../utils/workspace";
import { workspaceOfFile } from "../../../views/openFile";
import { allWiresInto, chainTo, findSet, landing, resultOf, stateOf, stepsBefore } from "../workflow/flow";
import { setMembers } from "../workflow/entries";
import { runsInOrder, stateInRuns } from "../workflow/runOrder";
import { byOf } from "../workflow/doers";
import { connectStoreToDocument, createEditorStore } from ".";
import "../../../../testing/runsThere";

const gate = (id: number) => {
  let open!: () => void;
  gates.set(id, new Promise<void>((r) => (open = r)));
  return open;
};
const until = (ok: () => boolean) => vi.waitFor(() => expect(ok()).toBe(true));

/** A lone carbon, ethane and an empty place on the page, each in its set; steps wired as given: from "in", from "none", or from one another. */
function page(wires: Record<string, readonly string[]>) {
  const doc = createWorkspaceDocument();
  doc.edit("draw", (d) => ({ ...d, model: { atoms: [[1, 0], [2, 10], [3, 11.5]].map(([id, x]) => ({ id, el: "C", x, y: 0, r: 0.9 })), bonds: [{ id: 4, a: 2, b: 3, order: 1 as const, stereo: "none" as const }] }, nextId: 100 }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const from: Record<string, number> = { in: st().addSet({ x0: -5, y0: -5, x1: 20, y1: 5 }), none: st().addSet({ x0: -5, y0: 100, x1: 20, y1: 110 }) };
  const ids: Record<string, number> = {};
  Object.entries(wires).forEach(([name, into], k) => {
    ids[name] = st().addStep("check-structures", "meno", 60, 200 * k);
    for (const f of into) st().connect({ set: from[f] ?? resultOf(doc.getState(), ids[f])!.id }, ids[name]);
  });
  asking = ids.A;
  st().updateStep(ids.A, { options: { unsaid: "ask" } });
  const step = (name: string): WorkflowStep => doc.getState().steps!.find((s) => s.id === ids[name])!;
  return {
    doc, st, ids, step,
    answer: (choice = "paired") => st().answerQuestions(ids.A, step("A").ran!.asked!.map((q) => ({ key: q.key, choice }))),
    out: (name: string) => {
      const b = resultOf(doc.getState(), ids[name])!;
      return setMembers(doc.getState(), b).structures.length + (b.drawnCollection?.length ?? 0);
    },
    state: (name: string) => stateOf(doc.getState(), step(name), "meno"),
    /** What its card says it is, with the runs under way. */
    card: (name: string) => stateInRuns(doc.getState(), step(name), "meno", st().runsGoing),
    order: () => began.map((id) => Object.keys(ids).find((n) => ids[n] === id)).join(" "),
  };
}

beforeEach(() => {
  began.length = 0;
  gates.clear();
});

describe("a step answered while the run goes on", () => {
  it("goes again once all have ended, then what it leads to, and nothing else; the earlier run kept is the one before both", async () => {
    const p = page({ A: ["in"], B: ["A"], C: ["B"], D: ["in"] });
    await p.st().runAll();
    p.st().updateStep(p.ids.A, { options: { ...p.step("A").options, parts: "keep" } });
    const first = p.step("A").ran!.at;
    began.length = 0;
    await new Promise((r) => setTimeout(r, 5));
    const open = gate(p.ids.C);
    const all = p.st().runStep(p.ids.C);
    await until(() => began.includes(p.ids.C));
    expect([p.step("A").ran!.said, p.out("B")]).toEqual(["1 kept \u00b7 1 to answer", 1]);
    p.answer();
    expect(p.state("A")).toBe("changed");
    await new Promise((r) => setTimeout(r, 5));
    expect(p.order()).toBe("A B C");
    open();
    await all;
    expect(p.order()).toBe("A B C A B C");
    expect(["A", "B", "C"].map((n) => [p.out(n), p.state(n)])).toEqual([[2, "done"], [2, "done"], [2, "done"]]);
    expect(p.step("A").runs!.map((r) => r.at)).toEqual([first]);
    expect(p.step("C").runs).toHaveLength(1);
  });

  it("goes again where one it had carried out is answered otherwise meanwhile, by that", async () => {
    const p = page({ A: ["in"], B: ["A"] });
    await p.st().runAll();
    p.answer("radical");
    const open = gate(p.ids.B);
    began.length = 0;
    const all = p.st().runStep(p.ids.B);
    await until(() => began.includes(p.ids.B));
    const [q] = p.step("A").ran!.answered!;
    expect([q.chosen, p.out("A"), p.state("A")]).toEqual(["radical", 1, "done"]);
    p.st().answerQuestions(p.ids.A, [{ key: q.key, choice: "paired" }]);
    expect(p.state("A")).toBe("changed");
    open();
    await all;
    expect([p.order(), p.step("A").ran!.answered![0].chosen]).toEqual(["A B A B", "paired"]);
    expect(["A", "B"].map((n) => [p.out(n), p.state(n)])).toEqual([[2, "done"], [2, "done"]]);
  });

  it("does not run what comes after where the answer leaves that as it was", async () => {
    const p = page({ A: ["in"], B: ["A"] });
    const open = gate(p.ids.B);
    const all = p.st().runStep(p.ids.B);
    await until(() => began.includes(p.ids.B));
    p.answer("aside");
    open();
    await all;
    expect([p.order(), p.state("B")]).toEqual(["A B A", "done"]);
  });

  it("takes up an answer given in the last moment, and one given while the step itself runs again", async () => {
    const p = page({ A: ["in"], B: ["A"] });
    const off = p.doc.subscribe(() => {
      if (p.step("B").ran && !p.step("A").answers) p.answer();
    });
    await p.st().runStep(p.ids.B);
    off();
    expect([p.order(), p.out("B")]).toEqual(["A B A B", 2]);
    const q = page({ A: ["in"] });
    await q.st().runStep(q.ids.A);
    began.length = 0;
    // (and an answer of before, to a question met no more, let go as that run ends)
    q.doc.edit("answered long ago", (d) => ({ ...d, steps: d.steps!.map((s) => ({ ...s, answers: { gone: { choice: "aside", at: 1, missed: true as const } } })) }));
    const open = gate(q.ids.A);
    const again = q.st().runStep(q.ids.A);
    await until(() => began.length > 0);
    q.answer();
    open();
    await again;
    expect([q.order(), q.out("A"), q.state("A"), Object.keys(q.step("A").answers!).includes("gone")]).toEqual(["A A", 2, "done", false]);
  });

  it("stays as it is where a step was stopped, or something else of the step has changed too", async () => {
    for (const how of ["stop", "option"] as const) {
      began.length = 0;
      const p = page({ A: ["in"], B: ["A"] });
      const open = gate(p.ids.B);
      const all = p.st().runStep(p.ids.B);
      await until(() => began.includes(p.ids.B));
      p.answer();
      if (how === "stop") p.st().stopStep(p.ids.B);
      else p.st().updateStep(p.ids.A, { options: { ...p.step("A").options, parts: "keep" } });
      open();
      await all;
      expect([how, p.order(), p.state("A"), !!p.step("B").ran!.stopped]).toEqual([how, "A B", "changed", how === "stop"]);
    }
  });

  it("goes again once where two runs under way both had it, each going on with its own steps; not on to a step another before which failed", async () => {
    const p = page({ A: ["in"], B: ["A"], C: ["A"] });
    const [b, c] = [gate(p.ids.B), gate(p.ids.C)];
    const both = [p.st().runStep(p.ids.B), p.st().runStep(p.ids.C)];
    await until(() => began.includes(p.ids.B) && began.includes(p.ids.C));
    p.answer();
    b();
    await both[0];
    c();
    await Promise.all(both);
    expect(began.filter((id) => id === p.ids.A)).toHaveLength(2);
    expect([p.out("B"), p.out("C")]).toEqual([2, 2]);
    expect(began.filter((id) => id === p.ids.B || id === p.ids.C)).toHaveLength(4);
    // (G takes from F too, which had nothing to run on)
    began.length = 0;
    const q = page({ A: ["in"], B: ["A"], F: ["none"], G: ["A", "F"] });
    const open = gate(q.ids.B);
    const all = q.st().runAll();
    await until(() => began.includes(q.ids.B) && !!q.step("F").ran);
    q.answer();
    open();
    await all;
    expect([q.out("B"), q.step("F").ran!.ok, q.step("G").ran]).toEqual([2, false, undefined]);
  });
});

describe("a run without questions, over the example workflows", () => {
  /** How such a run went before a step could go again: each of the chain once, after those that give what comes into it. */
  const asBefore = async (doc: WorkspaceDocument, last: number, runOnce: (id: number) => Promise<void>) => {
    const wanted = chainTo(doc, last);
    const runs = new Map<number, Promise<boolean>>();
    const run = (id: number): Promise<boolean> => {
      const going = runs.get(id) ?? (async () => {
        const into = new Set(allWiresInto(doc, id).filter((w) => !landing(doc, w)).flatMap((w) => findSet(doc, w.from.set)?.made?.step ?? []));
        const priors = [...into].filter((prior) => wanted.includes(prior));
        if (priors.length) await Promise.all(priors.map(run));
        await runOnce(id);
        return true;
      })();
      runs.set(id, going);
      return going;
    };
    await Promise.all(wanted.map(run));
  };
  it.each(["confots-dft", "confots-xtb"])("%s: begun and ended in the order they were", async (name) => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    store.getState().openWorkspace(readWorkspace(workspaceOfFile(readFileSync(`templates/${name}.meno`), `${name}.meno`)!)!, true);
    const start = doc.getState();
    const steps = start.steps!.filter((s) => s.kind !== "repeat").map((s) => s.id);
    expect(steps.length).toBeGreaterThan(3);
    const last = steps.reduce((a, b) => (stepsBefore(start, b).length > stepsBefore(start, a).length ? b : a));
    const wentBy = async (go: (runOnce: (id: number) => Promise<void>, page: () => WorkspaceDocument) => Promise<unknown>) => {
      const log: string[] = [];
      let now = start;
      await go(async (id) => {
        log.push(`${id} begins`);
        for (let k = 0; k < 1 + (id % 3); k++) await Promise.resolve();
        now = { ...now, steps: now.steps!.map((s) => (s.id === id ? { ...s, ran: { at: 1, ok: true, said: "", input: byOf(s) } } : s)) };
        log.push(`${id} ends`);
      }, () => now);
      return log;
    };
    const now = await wentBy((runOnce, page) => runsInOrder({ page, begun: new Map(), ended: async () => {}, runOnce, amend: () => {}, going: () => {} })([last]));
    expect(now).toEqual(await wentBy((runOnce) => asBefore(start, last, runOnce)));
    expect(now.length).toBe(2 * (stepsBefore(start, last).length + 1));
  });

  it("waits for the run it is of to take the answer up, and says so; and is changed where no run will", async () => {
    const p = page({ A: ["in"], B: ["A"], C: ["in"] });
    let open = gate(p.ids.B);
    let all = p.st().runStep(p.ids.B);
    await until(() => began.includes(p.ids.B));
    expect([p.card("A"), p.st().runsGoing.length]).toEqual(["done", 1]);
    p.answer();
    expect([p.state("A"), p.card("A")]).toEqual(["changed", "waiting"]);
    // (an option changed as well: that is no answer, and is not taken up)
    const { options } = p.step("A");
    p.st().updateStep(p.ids.A, { options: { ...options, parts: "keep" } });
    expect(p.card("A")).toBe("changed");
    p.st().updateStep(p.ids.A, { options });
    expect(p.card("A")).toBe("waiting");
    open();
    await all;
    expect([p.card("A"), p.card("B"), p.st().runsGoing]).toEqual(["done", "done", []]);
    // (answered with no run under way, and with one it is not of: it is the chemist's to run)
    const [q] = p.step("A").ran!.answered!;
    p.st().answerQuestions(p.ids.A, [{ key: q.key, choice: "radical" }]);
    expect(p.card("A")).toBe("changed");
    open = gate(p.ids.C);
    all = p.st().runStep(p.ids.C);
    await until(() => began.includes(p.ids.C));
    expect([p.st().runsGoing.length, p.card("A")]).toEqual([1, "changed"]);
    open();
    await all;
  });

  it("is changed once a step of its run is stopped: nothing goes again then", async () => {
    const p = page({ A: ["in"], B: ["A"], C: ["A"] });
    const [stop, open] = [gate(p.ids.B), gate(p.ids.C)];
    const all = p.st().runAll();
    await until(() => began.includes(p.ids.B) && began.includes(p.ids.C));
    p.answer();
    expect(p.card("A")).toBe("waiting");
    p.st().stopStep(p.ids.B);
    stop();
    await until(() => !!p.step("B").ran?.stopped);
    expect([p.st().runsGoing.length, p.card("A")]).toEqual([1, "changed"]);
    open();
    await all;
    expect(p.card("A")).toBe("changed");
    // (one stopped before a run began is none of it: that run goes on)
    const { at } = p.step("B").ran!;
    const inRun = (stoppedAt: [number, number][]) => stateInRuns(p.doc.getState(), p.step("A"), "meno", [{ steps: new Set([p.ids.A, p.ids.B]), stoppedAt: new Map(stoppedAt) }]);
    expect([inRun([[p.ids.B, at]]), inRun([[p.ids.B, at - 1]]), inRun([])]).toEqual(["waiting", "changed", "changed"]);
  });
});
