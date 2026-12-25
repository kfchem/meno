/**
 * A step that asks (workflow/asked): *Stereoisomers* set to *Ask* on
 * structures Meno reads from their SMILES, counted by Meno; each
 * stereoisomer made by a plugin scripted here, named by its SMILES. The rows
 * that leave something open wait, in none of the step's exits; the rest goes
 * on; an answer is one step of the history, and is kept by what it answers.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Atom, Bond, WorkflowStep } from "./types";

/** The stereoisomers of each open compound, by how many carbons and oxygens it has, as the plugin names those it is asked to make, in the order it is asked. */
const ISOMERS: Record<string, string[]> = {
  C13O2: ["CC(C)Cc1ccc(cc1)[C@H](C)C(O)=O", "CC(C)Cc1ccc(cc1)[C@@H](C)C(O)=O"],
  C14O3: ["COc1ccc2cc(ccc2c1)[C@H](C)C(O)=O", "COc1ccc2cc(ccc2c1)[C@@H](C)C(O)=O"],
  C15O3: ["CCOc1ccc2cc(ccc2c1)[C@H](C)C(O)=O", "CCOc1ccc2cc(ccc2c1)[C@@H](C)C(O)=O"],
  C3O2: ["C[C@H](O)CO", "C[C@@H](O)CO"],
  C4O6: ["O[C@H]([C@@H](O)C(O)=O)C(O)=O", "O[C@@H]([C@H](O)C(O)=O)C(O)=O", "O[C@H]([C@H](O)C(O)=O)C(O)=O"],
  C4O0: ["C/C=C/C", "C/C=C\\C"],
};
const named = new Map<string, string>();
const atomsIn = (blocks: readonly string[], el: string) => blocks.join("\n").split("\n").filter((l) => new RegExp(`^(\\s*-?[\\d.]+ +-?[\\d.]+ +-?[\\d.]+|M {2}V30 \\d+) +${el} `).test(l)).length;

vi.mock("../../../../lib/roles/worker", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/roles/worker")>()),
  rolePlugin: () => ({ id: "sketchkit", name: "Sketchkit", version: "0.3.0", uses: [{ name: "Sketchkit", version: "1" }] }),
  chemAtHand: async () => true,
  chemWorker: async () => ({
    request: async (_op: string, args: { molblocks: string[]; configured: unknown }) => {
      const of = `C${atomsIn(args.molblocks, "C")}O${atomsIn(args.molblocks, "O")}`;
      const key = `${of}|${JSON.stringify(args.configured)}`;
      if (!named.has(key)) named.set(key, ISOMERS[of][[...named.keys()].filter((k) => k.startsWith(`${of}|`)).length]);
      return { isomers: [{ configured: args.configured, smiles: named.get(key), molblock: named.get(key) }], free: false };
    },
  }),
}));
vi.mock("../chem/fromSmiles", async (actual) => {
  const own = await actual<typeof import("../chem/fromSmiles")>();
  return { ...own, madeDrawn: (a: { made: readonly string[] }, style?: never) => Promise.all(a.made.map((s) => own.smilesMadeDrawn(s, style))) };
});

import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { smilesMadeDrawn } from "../chem/fromSmiles";
import { useReaders } from "../../../../lib/calc/workers";
import { PLUGINS } from "../../../../lib/calc/catalog";
import { setMembers } from "../workflow/entries";
import { resultOf, stateOf } from "../workflow/flow";
import { readWorkflow } from "../workflow/saved";
import { answersKept, questionOf, waitingAt, type Open } from "../workflow/asked";

beforeAll(() => useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} }));

const ASPIRIN = "CC(=O)Oc1ccccc1C(O)=O";
const IBUPROFEN = "CC(C)Cc1ccc(cc1)C(C)C(O)=O";
const PARACETAMOL = "CC(=O)Nc1ccc(O)cc1";
const NAPROXEN = "COc1ccc2cc(ccc2c1)C(C)C(O)=O";
const TOLUENE = "Cc1ccccc1";
const PROPANEDIOL = "CC(O)CO";
const PHENOL = "Oc1ccccc1";
const SEVEN = [ASPIRIN, IBUPROFEN, PARACETAMOL, NAPROXEN, TOLUENE, PROPANEDIOL, PHENOL];
const FAR = 40;

/** Structures on the page, side by side in one set, and *Stereoisomers* wired from it, set to ask. */
async function page(smiles: readonly string[], open = "ask") {
  const doc = createWorkspaceDocument();
  const parts = await Promise.all(smiles.map((s) => smilesMadeDrawn(s)));
  doc.edit("draw", (d) => {
    const atoms: Atom[] = [];
    const bonds: Bond[] = [];
    parts.forEach((p, i) => {
      const base = 1000 * (i + 1);
      atoms.push(...p.atoms.map((a) => ({ ...a, id: base + a.id, x: a.x + FAR * i - 20_000 })));
      bonds.push(...p.bonds.map((b) => ({ ...b, id: base + 500 + b.id, a: base + b.a, b: base + b.b })));
    });
    return { ...d, model: { atoms, bonds }, nextId: 1000 * (smiles.length + 2) };
  });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const set = st().addSet({ x0: -20_100, y0: -100, x1: -20_000 + FAR * smiles.length, y1: 100 });
  const step = st().addStep("stereoisomers", "meno", 0, 0);
  st().updateStep(step, { options: { open } });
  st().connect({ set }, step);
  const at = (): WorkflowStep => doc.getState().steps!.find((s) => s.id === step)!;
  const wait = () => waitingAt(doc.getState(), at());
  const given = (exit: string) => {
    const b = resultOf(doc.getState(), step, exit);
    const n = b ? setMembers(doc.getState(), b) : { structures: [], records: [] };
    return { n: n.structures.length + (b?.drawnCollection?.length ?? 0), records: n.records };
  };
  return { doc, st, step, at, wait, given, run: () => st().runStep(step), state: () => stateOf(doc.getState(), at(), "meno") };
}
const answer = (p: Awaited<ReturnType<typeof page>>, row: number, choice: (choices: string[]) => string) => {
  const q = p.wait().waiting.find((w) => w.place === row)!.question;
  return { key: q.key, choice: choice(q.choices) };
};

describe("Stereoisomers set to ask", () => {
  it("asks about the three of seven that are open and lets the four go on; answered, they go on at the next run; undone, they wait again", async () => {
    const p = await page(SEVEN);
    await p.run();
    expect(p.at().ran).toMatchObject({ ok: true, said: "4 kept \u00b7 3 to answer" });
    expect([p.given("out").n, p.given("rest").n]).toEqual([4, 0]);
    expect(p.wait().of).toBe(7);
    expect(p.wait().waiting.map((w) => [w.place, w.question.said, w.question.choices.length, w.question.every])).toEqual([1, 3, 5].map((i) => [i, "1 stereocentre not specified", 2, 2]));
    expect(p.state()).toBe("done");

    p.st().answerQuestions(p.step, [answer(p, 1, (c) => c[0]), answer(p, 3, () => "aside")]);
    expect(p.wait().waiting.map((w) => w.place)).toEqual([5]);
    expect(p.state()).toBe("changed");
    p.doc.undo();
    expect([p.wait().waiting.length, p.state()]).toEqual([3, "done"]);
    p.doc.redo();
    await p.run();
    expect(p.at().ran!.said).toBe("5 kept \u00b7 1 to answer \u00b7 1 set aside (1: stereo open)");
    expect([p.given("out").n, p.given("rest").n, p.state()]).toEqual([5, 1, "done"]);
    // (the one chosen says so, and which of how many it is)
    const chosen = p.given("out").records.flatMap((r) => (r?.properties?.configuration_chosen ? [r.properties] : []));
    expect(chosen.map((x) => [x.configuration_chosen.value, x.made.value, x.smiles.value])).toEqual([["chosen by you", "1 of 2", [...ISOMERS.C13O2].sort()[0]]]);
    // (undo of the run: the questions of the run before it)
    p.doc.undo();
    expect(p.at().ran!.asked).toHaveLength(3);
  });

  it("keeps an answer while its row is drawn the same, whatever is done elsewhere; a row drawn as another asks nothing till the next run, then anew", async () => {
    const p = await page(SEVEN);
    await p.run();
    p.st().answerQuestions(p.step, [answer(p, 1, (c) => c[0]), answer(p, 3, (c) => c[1])]);
    const before = Object.keys(p.at().answers!);
    // naproxen's methoxy made ethoxy; propanediol moved
    p.doc.edit("edit", (d) => {
      const [first, near] = [d.model.atoms.find((a) => a.id > 4000 && a.id < 4500)!, d.nextId];
      const atoms = d.model.atoms.map((a) => (a.id > 6000 && a.id < 6500 ? { ...a, x: a.x + 1, y: a.y + 1 } : a));
      return { ...d, nextId: near + 2, model: { atoms: [{ ...first, id: near, x: first.x - 1.2, y: first.y - 0.8 }, ...atoms], bonds: [...d.model.bonds, { id: near + 1, a: near, b: first.id, order: 1 }] } };
    });
    expect(p.wait().waiting.map((w) => w.question.said)).toEqual(["1 stereocentre not specified"]);
    await p.run();
    expect(p.at().ran!.said).toBe("5 kept \u00b7 2 to answer");
    expect(p.at().answers).toEqual({ [before[0]]: expect.objectContaining({ choice: expect.stringContaining("Cc1") }), [before[1]]: expect.objectContaining({ missed: true }) });
    expect(p.state()).toBe("done");
    // (missed a second time: dropped, and the step is still done)
    await p.run();
    expect(Object.keys(p.at().answers!)).toEqual([before[0]]);
    expect(p.state()).toBe("done");
  });

  it("asks which of tartaric acid's three and of but-2-ene's two; every one of all of them is one step of the history", async () => {
    const p = await page(["OC(C(O)C(O)=O)C(O)=O", "CC=CC"]);
    await p.run();
    expect(p.wait().waiting.map((w) => [w.question.said, new Set(w.question.choices).size])).toEqual([["2 stereocentres not specified", 3], ["1 double bond not specified", 2]]);
    expect(p.wait().waiting[1].question.bonds).toEqual([[1, 2]]);
    p.st().answerQuestions(p.step, p.wait().waiting.map((w) => ({ key: w.question.key, choice: "every" })));
    await p.run();
    expect(p.at().ran!.said).toBe("2 in \u00b7 5 out \u00b7 5 made from 2");
    p.doc.undo();
    p.doc.undo();
    expect(p.wait().waiting).toHaveLength(2);
  });

  it("asks nothing unless it is set to, and takes no answer it does not offer", async () => {
    const every = await page([IBUPROFEN], "every");
    await every.run();
    expect([every.at().ran!.said, every.at().ran!.asked]).toEqual(["1 in \u00b7 2 out \u00b7 2 made from 1", undefined]);
    const p = await page([IBUPROFEN]);
    await p.run();
    p.st().answerQuestions(p.step, [{ key: p.wait().waiting[0].question.key, choice: "CCO" }]);
    expect([p.at().answers, p.wait().waiting.length]).toEqual([undefined, 1]);
    p.st().updateStep(p.step, { options: { open: "every" } });
    expect(p.wait().waiting).toEqual([]);
  });

  it("keeps its answers while it is set to do otherwise, however often it runs so", async () => {
    const p = await page([IBUPROFEN, NAPROXEN]);
    await p.run();
    p.st().answerQuestions(p.step, [answer(p, 0, (c) => c[0]), answer(p, 1, () => "aside")]);
    const answers = p.at().answers;
    p.st().updateStep(p.step, { options: { open: "every" } });
    await p.run();
    await p.run();
    expect([p.at().ran!.said, p.state()]).toEqual(["2 in \u00b7 4 out \u00b7 4 made from 2", "done"]);
    p.st().updateStep(p.step, { options: { open: "ask" } });
    await p.run();
    expect([p.at().ran!.said, p.at().answers, p.state()]).toEqual(["2 in \u00b7 1 out \u00b7 1 made from 1 \u00b7 1 set aside (1: stereo open)", answers, "done"]);
  });

  it("asks once about a structure that comes in twice, from two sets", async () => {
    const p = await page([IBUPROFEN, PHENOL], "aside");
    await p.run();
    const { sets } = p.doc.getState();
    const two = p.st().addStep("stereoisomers", "meno", 60, 60);
    p.st().updateStep(two, { options: { open: "ask" } });
    for (const b of [sets!.find((x) => !x.made)!, resultOf(p.doc.getState(), p.step, "rest")!]) p.st().connect({ set: b.id }, two);
    await p.st().runStep(two);
    const at = () => p.doc.getState().steps!.find((s) => s.id === two)!;
    expect([at().ran!.said, waitingAt(p.doc.getState(), at()).waiting.length, waitingAt(p.doc.getState(), at()).of]).toEqual(["1 kept \u00b7 1 to answer", 1, 3]);
    p.st().answerQuestions(two, [{ key: at().ran!.asked![0].key, choice: "aside" }]);
    await p.st().runStep(two);
    expect(at().ran!.said).toBe("1 of 3 kept \u00b7 2 set aside (2: stereo open)");
  });

  it("inside a Repeat asks nothing and says why; every one of them is made there as anywhere", async () => {
    const p = await page([IBUPROFEN]);
    p.doc.edit("put in a Repeat", (d) => ({ ...d, steps: [...d.steps!, { id: 900, kind: "repeat", by: "meno", x: -20, y: 20, holds: [p.step] } as WorkflowStep] }));
    await p.run();
    expect(p.at().ran).toMatchObject({ ok: false, said: "Inside a Repeat it cannot ask: choose Every stereoisomer or Set aside" });
    expect([p.at().ran!.asked, p.wait().waiting]).toEqual([undefined, []]);
    p.st().updateStep(p.step, { options: { open: "every" } });
    await p.run();
    expect(p.at().ran!.said).toBe("1 in \u00b7 2 out \u00b7 2 made from 1");
  });

  it("holds its questions and answers in a file, and reads nothing of them that is not whole", async () => {
    const p = await page(SEVEN);
    await p.run();
    p.st().answerQuestions(p.step, [answer(p, 1, (c) => c[0])]);
    const d = p.doc.getState();
    const back = readWorkflow(JSON.parse(JSON.stringify({ sets: d.sets, steps: d.steps, wires: d.wires })))!;
    const step = back.steps!.find((s) => s.id === p.step)!;
    expect([step.ran!.asked, step.answers]).toEqual([p.at().ran!.asked, p.at().answers]);
    expect(waitingAt({ ...d, steps: back.steps }, step).waiting.map((w) => w.place)).toEqual([3, 5]);
    const spoilt = JSON.parse(JSON.stringify({ sets: d.sets, steps: d.steps, wires: d.wires }));
    const s = spoilt.steps.find((x: WorkflowStep) => x.id === p.step);
    s.ran.asked[0].choices = [3];
    s.answers = { x: { choice: 1 } };
    const read = readWorkflow(spoilt)!.steps!.find((x) => x.id === p.step)!;
    expect([read.ran!.asked!.length, read.answers]).toEqual([2, undefined]);
  });
});

describe("a question's key", () => {
  it("is of the row, the parts asked about and the answers there are: any of them another, another question", () => {
    const drawn = { atoms: [], bonds: [] };
    const open: Open = { kind: "stereo", said: "1 stereocentre not specified", atoms: [1], bonds: [], choices: ["C[C@H](O)CC", "C[C@@H](O)CC"], every: 2 };
    const key = (row: string, more: Partial<Open> = {}) => questionOf({ place: 0, drawn, record: { id: row } }, { ...open, ...more }).key;
    expect(key("a")).toBe(key("a"));
    expect(new Set([key("a"), key("b"), key("a", { atoms: [2] }), key("a", { bonds: [[1, 2]] }), key("a", { choices: [...open.choices].slice(1) })]).size).toBe(5);
  });
});

describe("answers after a run", () => {
  it("keeps those met, marks one missed once, drops it the second time", () => {
    const a = { choice: "every", at: 1 };
    expect(answersKept({ a, b: a, c: { ...a, missed: true } }, new Set(["a"]))).toEqual({ a, b: { ...a, missed: true } });
    expect(answersKept({ a: { ...a, missed: true } }, new Set(["a"]))).toEqual({ a });
    expect(answersKept({ a: { ...a, missed: true } }, new Set())).toBeUndefined();
  });
});
