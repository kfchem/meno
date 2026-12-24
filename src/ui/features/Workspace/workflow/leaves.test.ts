import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState, Molecule3D, StepRunKept, WorkflowSet, WorkflowStep } from "../store/types";
import { deleteAsked, questionNow } from "./deleteAsked";
import { flowLeaves, runsKept } from "./leaves";

// What of a workflow a cut leaves and a Delete asks about, and the question's words (docs/WORKFLOWS.md, *What a cut and a Delete take*).

const at = (h: number, m: number) => new Date(2026, 9, 22, h, m).getTime();
const NOW = at(15, 0);
const molecule = { atoms: [], bonds: [] } as unknown as Omit<Molecule3D, "id" | "at">;
const run = (h: number, m: number, n: number, keep = false): StepRunKept => ({
  at: at(h, m),
  ok: true,
  said: `${n} optimised`,
  input: "k",
  kind: "optimise",
  results: { molecules: Array.from({ length: n }, () => molecule), rest: [], holds: "molecules" },
  ...(keep ? { keep: true as const } : {}),
});
const step = (id: number, more: Partial<WorkflowStep> = {}): WorkflowStep => ({ id, kind: "optimise", by: "tightbind", x: 40 * id, y: 0, ...more }) as WorkflowStep;
const RUNNING = { running: { at: 1, input: "", options: {}, jobs: [] } } as unknown as Partial<WorkflowStep>;
const RAN = { at: at(14, 30), ok: true, said: "1 optimised", input: "k", kind: "optimise" as const };
const set = (id: number, more: Partial<WorkflowSet> = {}): WorkflowSet => ({ id, x0: 0, y0: 100 * id, x1: 10, y1: 100 * id + 10, ...more });
/** A set that holds `n` molecules in 3D on no page. */
const holding = (id: number, n: number) => set(id, { collection: Array.from({ length: n }, () => molecule) } as Partial<WorkflowSet>);
type Page = WorkspaceDocument & Partial<Pick<EditorState, "repeatPasses">>;
const page = (steps: WorkflowStep[], sets: WorkflowSet[] = []): Page => ({ ...emptyWorkspaceDocument(), steps, sets, nextWorkflowId: 100 });
/** Step 1 a Repeat that holds step 2, in its second pass, step 2 between two of its runs - and step 3 beside it. */
const goingRound = (): Page => ({ ...page([step(1, { kind: "repeat", by: "meno", holds: [2] }), step(2), step(3)]), repeatPasses: { 1: { pass: 2 } } });

describe("what of a workflow a cut leaves, and a Delete asks about", () => {
  const drawnHeld = set(5, { drawnCollection: [{ atoms: [], bonds: [] }] } as unknown as Partial<WorkflowSet>);
  // (what it is, what a cut leaves of it, what a Delete asks about)
  const cases: [string, Page, { cut: number[]; delete: number[] }][] = [
    ["a step that has not run", page([step(1)]), { cut: [], delete: [] }],
    ["a step that runs", page([step(1, RUNNING)]), { cut: [1], delete: [1] }],
    ["a step with an earlier run nobody keeps", page([step(1, { ran: RAN, runs: [run(14, 2, 120)] })]), { cut: [], delete: [] }],
    ["a step with an earlier run kept", page([step(1, { ran: RAN, runs: [run(14, 2, 120), run(13, 0, 3, true)] })]), { cut: [], delete: [1] }],
    ["a step whose last run is kept", page([step(1, { ran: { ...RAN, keep: true } })]), { cut: [], delete: [1] }],
    ["a set drawn round nothing", page([], [set(5)]), { cut: [], delete: [] }],
    ["a set that holds molecules in 3D on no page", page([], [holding(5, 118)]), { cut: [5], delete: [5] }],
    ["a set that holds structures drawn on no page", page([], [drawnHeld]), { cut: [], delete: [5] }],
    ["a Repeat going round, the step it holds, and one beside them", goingRound(), { cut: [1, 2], delete: [1, 2] }],
    ["a Repeat that is not going round, and the step it holds", { ...goingRound(), repeatPasses: {} }, { cut: [], delete: [] }],
  ];
  it.each(cases)("%s", (_what, doc, stays) => {
    const all = { sets: doc.sets!.map((b) => b.id), steps: doc.steps!.map((s) => s.id) };
    for (const by of ["cut", "delete"] as const) {
      const { goes, stays: left } = flowLeaves(doc, all, by);
      expect([by, ...left.sets, ...left.steps]).toEqual([by, ...stays[by]]);
      expect([...goes.sets, ...goes.steps].sort()).toEqual([...all.sets, ...all.steps].filter((id) => !stays[by].includes(id)).sort());
    }
    // (of what is not given, nothing is said)
    expect(flowLeaves(doc, { sets: [], steps: [] }, "delete")).toEqual({ goes: { sets: [], steps: [] }, stays: { sets: [], steps: [] } });
  });

  it("the runs kept are what a step last did, and earlier ones", () => {
    expect(runsKept(step(1, { ran: { ...RAN, keep: true }, runs: [run(14, 2, 1), run(13, 0, 1, true)] })).map((r) => r.at)).toEqual([at(14, 30), at(13, 0)]);
    expect(runsKept(step(1))).toEqual([]);
  });
});

describe("the question asked before a Delete", () => {
  const UNDO = "back until the workspace is closed.";
  const words = (doc: Page, ask: Parameters<typeof deleteAsked>[1]) => {
    const q = deleteAsked(doc, ask, NOW);
    return q && [q.title, q.message, q.label];
  };
  const runs = [run(14, 2, 120, true), run(13, 0, 3)];
  const cases: [string, Page, Parameters<typeof deleteAsked>[1], [string, string, string]][] = [
    ["a step that runs", page([step(1, RUNNING)]), { sets: [], steps: [1] }, ["Delete a step that is running?", "Its jobs are stopped, and their files go with it.", "Delete step"]],
    ["two that run", page([step(1, RUNNING), step(2, RUNNING)]), { sets: [], steps: [1, 2] }, ["Delete 2 steps that are running?", "Their jobs are stopped, and their files go with them.", "Delete steps"]],
    ["a step a Repeat going round holds", goingRound(), { sets: [], steps: [2] }, ["Delete a step that is running?", "The Repeat that holds it is going round.", "Delete step"]],
    ["a Repeat going round", goingRound(), { sets: [], steps: [1] }, ["Delete a step that is running?", "The Repeat's passes stop.", "Delete step"]],
    ["both", goingRound(), { sets: [], steps: [1, 2] }, ["Delete 2 steps that are running?", "The Repeat's passes stop.", "Delete steps"]],
    [
      "one that runs, and more selected",
      page([step(1, RUNNING)]),
      { sets: [], steps: [1], more: true },
      ["Delete a step that is running?", "Its jobs are stopped, and their files go with it. Everything else selected is deleted too.", "Delete step"],
    ],
    [
      "a run kept, and one that is not",
      page([step(1, { ran: RAN, runs })]),
      { sets: [], steps: [1] },
      ["Delete the step and the run you keep?", `Its runs go with it: 14:02 (120 molecules, kept) and 13:00 (3 molecules). Undo brings them ${UNDO}`, "Delete step"],
    ],
    [
      "what it last did kept, and no other run",
      page([step(1, { ran: { ...RAN, keep: true } })]),
      { sets: [], steps: [1] },
      ["Delete the step and the run you keep?", `Its run goes with it: 14:30 (kept). Undo brings it ${UNDO}`, "Delete step"],
    ],
    [
      "a step that runs again, with a run kept",
      page([step(1, { ran: RAN, runs: [run(14, 2, 120, true)], ...RUNNING })]),
      { sets: [], steps: [1] },
      ["Delete the step and the run you keep?", `It is running: its jobs are stopped, and their files go with it. Its run goes with it: 14:02 (120 molecules, kept). Undo brings it ${UNDO}`, "Delete step"],
    ],
    [
      "two steps, with three runs kept",
      page([step(1, { ran: RAN, runs }), step(2, { ran: { ...RAN, keep: true }, runs: [run(12, 0, 1, true)] })]),
      { sets: [], steps: [1, 2] },
      [
        "Delete 2 steps and the 3 runs you keep?",
        `Their runs go with them: Optimise 14:02 (120 molecules, kept), Optimise 13:00 (3 molecules), Optimise 14:30 (kept) and Optimise 12:00 (1 molecule, kept). Undo brings them ${UNDO}`,
        "Delete steps",
      ],
    ],
    [
      "seven runs: four by name, the rest counted",
      page([step(1, { ran: RAN, runs: [1, 2, 3, 4, 5, 6, 7].map((m) => run(14, m, m, true)) })]),
      { sets: [], steps: [1] },
      [
        "Delete the step and the 7 runs you keep?",
        `Its runs go with it: 14:01 (1 molecule, kept), 14:02 (2 molecules, kept), 14:03 (3 molecules, kept), 14:04 (4 molecules, kept) and 3 more. Undo brings them ${UNDO}`,
        "Delete step",
      ],
    ],
    ["a set", page([], [holding(5, 118)]), { sets: [5], steps: [] }, ["Delete the set and the 118 molecules it holds?", `They are on no page: they go with the set. Undo brings them ${UNDO}`, "Delete set"]],
    ["two sets", page([], [holding(5, 118), holding(6, 1)]), { sets: [5, 6], steps: [] }, ["Delete 2 sets and the molecules they hold?", `They are on no page: they go with the sets. Undo brings them ${UNDO}`, "Delete sets"]],
    [
      "a step with a run kept, and a set",
      page([step(1, { ran: RAN, runs: [run(14, 2, 120, true)] })], [holding(5, 118)]),
      { sets: [5], steps: [1], more: true },
      [
        "Delete the step, a set and the run you keep?",
        `Its run goes with it: 14:02 (120 molecules, kept). The set holds 118 molecules on no page, which go with it. Everything else selected is deleted too. Undo brings them ${UNDO}`,
        "Delete",
      ],
    ],
  ];
  it.each(cases)("of %s", (_what, doc, ask, said) => {
    expect(words(doc, ask)).toEqual(said);
  });

  it("is not asked of what is gone, and says nothing of a run that came to its end meanwhile", () => {
    expect(words(page([]), { sets: [5], steps: [1] })).toBeNull();
    expect(words(page([step(1, { ran: RAN })]), { sets: [], steps: [1] })).toEqual(["Delete the step?", `Undo brings it ${UNDO}`, "Delete step"]);
  });
});

describe("a Delete of a step with a run the chemist keeps", () => {
  const kept = () => page([step(1, { ran: RAN, runs: [run(14, 2, 120, true)] }), step(2)], [set(5, { made: { step: 1, exit: "out", holds: "molecules" } } as Partial<WorkflowSet>)]);
  const editor = () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    doc.edit("page", () => kept());
    return { doc, st: () => store.getState() };
  };
  const steps = (st: EditorState) => st.steps.map((s) => s.id);

  it("by its menu asks; told no, nothing is changed; told yes, it goes, and one undo brings it back with its runs", () => {
    const { doc, st } = editor();
    const was = doc.getState();
    st().removeStep(1);
    expect([st().askDelete, doc.getState()]).toEqual([{ sets: [], steps: [1] }, was]);
    st().letDelete(false);
    expect([st().askDelete, doc.getState()]).toEqual([null, was]);
    st().removeStep(1);
    st().letDelete(true);
    expect([st().askDelete, steps(st())]).toEqual([null, [2]]);
    doc.undo();
    expect(st().steps.find((s) => s.id === 1)!.runs).toEqual(was.steps![0].runs);
  });

  it("in a selection asks before anything of it goes; told yes, all of it goes in one step", () => {
    const { doc, st } = editor();
    const was = doc.getState();
    st().selectFlow({ sets: [5], steps: [1, 2] });
    st().deleteSelection();
    expect(st().askDelete).toMatchObject({ sets: [], steps: [1] });
    expect(questionNow(st(), NOW)!.message).toContain("Everything else selected is deleted too.");
    st().letDelete(false);
    expect(doc.getState()).toBe(was);
    st().deleteSelection();
    st().letDelete(true);
    expect([steps(st()), st().sets]).toEqual([[], []]);
    doc.undo();
    expect([steps(st()), st().sets.map((b) => b.id)]).toEqual([[1, 2], [5]]);
  });

  it("asks nothing of a step whose runs nobody keeps", () => {
    const { doc, st } = editor();
    doc.edit("not kept", (d) => ({ ...d, steps: d.steps!.map((s) => (s.runs ? { ...s, runs: [run(14, 2, 120)] } : s)) }));
    st().removeStep(1);
    expect([st().askDelete, steps(st())]).toEqual([null, [2]]);
  });
});

describe("while a Delete asks about what is selected", () => {
  const atom = (id: number, x: number) => ({ id, el: "C", x, y: 0, r: 0.9 });
  /** Step 1 with a run kept, step 2 and a two-carbon structure selected, a set and a third carbon not; Delete pressed. */
  const asking = () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    doc.edit("page", () => ({ ...page([step(1, { ran: RAN, runs: [run(14, 2, 120, true)] }), step(2)], [set(5)]), model: { atoms: [atom(1, 0), atom(2, 40), atom(3, 400)], bonds: [{ id: 4, a: 1, b: 2, order: 1 }] }, nextId: 10 }) as WorkspaceDocument);
    st().setSel({ atoms: new Set([1, 2]), bonds: new Set([4]) });
    st().selectFlow({ sets: [], steps: [1, 2] }, true);
    st().deleteSelection();
    const left = () => ({ atoms: st().model.atoms.map((a) => a.id), steps: st().steps.map((s) => s.id), sets: st().sets.map((b) => b.id) });
    const begins = (id: number) => doc.edit("run", (d) => ({ ...d, steps: d.steps!.map((s) => (s.id === id ? { ...s, ...RUNNING } : s)) }));
    expect([st().askDelete?.steps, left()]).toEqual([[1], { atoms: [1, 2, 3], steps: [1, 2], sets: [5] }]);
    return { doc, st, left, begins };
  };

  it("a paste lands and is selected: yes takes what was asked about, the paste stays and stays selected", () => {
    const { doc, st, left } = asking();
    st().pasteModel({ atoms: [atom(1, 800), atom(2, 840)], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] } as never);
    const pasted = [...st().sel.atoms];
    expect(pasted).toHaveLength(2);
    st().letDelete(true, questionNow(st())!);
    expect(left()).toEqual({ atoms: [3, ...pasted], steps: [], sets: [5] });
    expect([...st().sel.atoms]).toEqual(pasted);
    doc.undo();
    expect(left()).toEqual({ atoms: [1, 2, 3, ...pasted], steps: [1, 2], sets: [5] });
  });

  it("something else is selected, or nothing: yes takes what was asked about", () => {
    for (const select of [() => new Set([3]), () => new Set<number>()]) {
      const { st, left } = asking();
      st().clearSel();
      st().setSel({ atoms: select(), bonds: new Set() });
      st().letDelete(true, questionNow(st())!);
      expect(left()).toEqual({ atoms: [3], steps: [], sets: [5] });
    }
  });

  it("an arrow and words are put among the atoms asked about: they stay", () => {
    const { st } = asking();
    st().addArrow(10, 0, 30, 0);
    st().letDelete(true, questionNow(st())!);
    expect([st().arrows.length, st().steps]).toEqual([1, []]);
  });

  it("a conversation takes an atom away, draws one and moves the rest: yes takes what is left of what was asked about", () => {
    const { doc, st, left } = asking();
    doc.edit("conversation", (d) => ({ ...d, model: { atoms: [atom(1, 100), atom(3, 400), atom(11, 500)], bonds: [] }, nextId: 12 }) as WorkspaceDocument);
    st().letDelete(true, questionNow(st())!);
    expect(left()).toEqual({ atoms: [3, 11], steps: [], sets: [5] });
  });

  it("the step asked about is gone, by a conversation or an undo: nothing is asked any more, and yes takes nothing", () => {
    for (const how of ["conversation", "undo"]) {
      const { doc, st, left } = asking();
      if (how === "undo") doc.undo();
      else doc.edit("conversation", (d) => ({ ...d, steps: d.steps!.filter((s) => s.id !== 1) }));
      const then = left();
      expect([st().askDelete, questionNow(st())]).toEqual([null, null]);
      st().letDelete(true);
      expect(left()).toEqual(then);
      // (and back again: a question ends with what it asked about)
      if (how === "undo") doc.redo();
      else doc.undo();
      expect(st().steps.map((s) => s.id)).toContain(1);
      expect([st().askDelete, questionNow(st())]).toEqual([null, null]);
    }
  });

  it("an undo takes a step asked about with the other away, and one put down has its id: that one stays", () => {
    const { doc, st } = asking();
    st().letDelete(false);
    const id = st().addStep("rank", "meno", 500, 500);
    st().clearSel();
    st().selectFlow({ sets: [], steps: [1, id] });
    st().deleteSelection();
    doc.undo();
    expect(st().addStep("rank", "meno", 900, 900)).toBe(id);
    st().letDelete(true, questionNow(st())!);
    expect(st().steps.map((s) => s.id)).toEqual([2, id]);
  });

  it("a step of it not asked about begins to run: the question says so, a yes to the words before takes nothing, a yes to these takes all", () => {
    const { st, left, begins } = asking();
    const before = questionNow(st())!;
    expect(before.title).toBe("Delete the step and the run you keep?");
    begins(2);
    const now = questionNow(st())!;
    expect([now.title, now.message]).toEqual(["Delete 2 steps and the run you keep?", expect.stringContaining("One step is running: its jobs are stopped")]);
    const was = left();
    st().letDelete(true, before);
    expect([left(), questionNow(st())]).toEqual([was, now]);
    st().letDelete(true, now);
    expect([left(), st().askDelete]).toEqual([{ atoms: [3], steps: [], sets: [5] }, null]);
  });

  it("the step asked about from its menu begins to run: the same", () => {
    const { st, left, begins } = asking();
    st().letDelete(false);
    st().removeStep(1);
    const before = questionNow(st())!;
    begins(1);
    st().letDelete(true, before);
    expect(left().steps).toEqual([1, 2]);
    st().letDelete(true, questionNow(st())!);
    expect(left()).toEqual({ atoms: [1, 2, 3], steps: [2], sets: [5] });
  });

  it("a step not selected begins to run, or one of it comes to its end: a yes to the words before counts where they still hold", () => {
    const { doc, st, left, begins } = asking();
    doc.edit("third", (d) => ({ ...d, steps: [...d.steps!, step(3)] }));
    const before = questionNow(st())!;
    begins(3);
    st().letDelete(true, before);
    expect(left()).toEqual({ atoms: [3], steps: [3], sets: [5] });
  });

  it("asked from its own menu, it goes and comes back by an undo: the question does not come back with it", () => {
    const { doc, st } = asking();
    st().letDelete(false);
    st().removeStep(1);
    doc.edit("conversation", (d) => ({ ...d, steps: d.steps!.filter((s) => s.id !== 1) }));
    expect(st().askDelete).toBeNull();
    doc.undo();
    expect([st().steps.map((s) => s.id), st().askDelete, questionNow(st())]).toEqual([[1, 2], null, null]);
  });

  it("another workspace is opened in its place: nothing is asked", () => {
    const { doc, st } = asking();
    doc.reset(doc.getState());
    expect(st().askDelete).toBeNull();
  });
});
