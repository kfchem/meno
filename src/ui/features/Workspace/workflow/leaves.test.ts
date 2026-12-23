import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState, Molecule3D, StepRunKept, WorkflowSet, WorkflowStep } from "../store/types";
import { deleteAsked } from "./deleteAsked";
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
const page = (steps: WorkflowStep[], sets: WorkflowSet[] = []): WorkspaceDocument => ({ ...emptyWorkspaceDocument(), steps, sets, nextWorkflowId: 100 });

describe("what of a workflow a cut leaves, and a Delete asks about", () => {
  const drawnHeld = set(5, { drawnCollection: [{ atoms: [], bonds: [] }] } as unknown as Partial<WorkflowSet>);
  // (what it is, what a cut leaves of it, what a Delete asks about)
  const cases: [string, WorkspaceDocument, { cut: number[]; delete: number[] }][] = [
    ["a step that has not run", page([step(1)]), { cut: [], delete: [] }],
    ["a step that runs", page([step(1, RUNNING)]), { cut: [1], delete: [1] }],
    ["a step with an earlier run nobody keeps", page([step(1, { ran: RAN, runs: [run(14, 2, 120)] })]), { cut: [], delete: [] }],
    ["a step with an earlier run kept", page([step(1, { ran: RAN, runs: [run(14, 2, 120), run(13, 0, 3, true)] })]), { cut: [], delete: [1] }],
    ["a step whose last run is kept", page([step(1, { ran: { ...RAN, keep: true } })]), { cut: [], delete: [1] }],
    ["a set drawn round nothing", page([], [set(5)]), { cut: [], delete: [] }],
    ["a set that holds molecules in 3D on no page", page([], [holding(5, 118)]), { cut: [5], delete: [5] }],
    ["a set that holds structures drawn on no page", page([], [drawnHeld]), { cut: [], delete: [5] }],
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
  const words = (doc: WorkspaceDocument, ask: NonNullable<EditorState["askDelete"]>) => {
    const q = deleteAsked(doc, ask, NOW);
    return q && [q.title, q.message, q.label];
  };
  const runs = [run(14, 2, 120, true), run(13, 0, 3)];
  const cases: [string, WorkspaceDocument, NonNullable<EditorState["askDelete"]>, [string, string, string]][] = [
    ["a step that runs", page([step(1, RUNNING)]), { sets: [], steps: [1] }, ["Delete a step that is running?", "Its jobs are stopped, and their files go with it.", "Delete step"]],
    ["two that run", page([step(1, RUNNING), step(2, RUNNING)]), { sets: [], steps: [1, 2], selection: "all" }, ["Delete 2 steps that are running?", "Their jobs are stopped, and their files go with them.", "Delete steps"]],
    [
      "one that runs, and more selected",
      page([step(1, RUNNING)]),
      { sets: [], steps: [1], selection: "more" },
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
      { sets: [], steps: [1, 2], selection: "all" },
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
    ["two sets", page([], [holding(5, 118), holding(6, 1)]), { sets: [5, 6], steps: [], selection: "all" }, ["Delete 2 sets and the molecules they hold?", `They are on no page: they go with the sets. Undo brings them ${UNDO}`, "Delete sets"]],
    [
      "a step with a run kept, and a set",
      page([step(1, { ran: RAN, runs: [run(14, 2, 120, true)] })], [holding(5, 118)]),
      { sets: [5], steps: [1], selection: "more" },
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
    expect([st().askDelete, doc.getState()]).toEqual([{ sets: [], steps: [1], selection: "more" }, was]);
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
