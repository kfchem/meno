import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { editorModelOf, stackedRead } from "../utils/io";
import { allToRun, inputOf, stateOf } from "../workflow/flow";
import { wholeFlow } from "../workflow/wholeFlow";
import { countOf, setMembers } from "../workflow/entries";
import "../../../../testing/runsThere";

/** A file's two records drawn flat, as an SD file's: C-O and C-O-C, the second reaching higher than the first. */
function editor() {
  const atoms = [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: 1.5, y: 0, r: 0.9, el: "O" },
    { id: 3, x: 10, y: 0, r: 0.9, el: "C" },
    { id: 4, x: 11.3, y: 0.75, r: 0.9, el: "O" },
    { id: 5, x: 12.6, y: 0, r: 0.9, el: "C" },
  ];
  const bonds = [
    { id: 101, a: 1, b: 2, order: 1 as const },
    { id: 102, a: 3, b: 4, order: 1 as const },
    { id: 103, a: 4, b: 5, order: 1 as const },
  ];
  const read = stackedRead({ model: { atoms, bonds }, centroid: { x: 6, y: 0 }, records: [{ atoms: [1, 2], title: "a" }, { atoms: [3, 4, 5], title: "b" }] });
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openModel(editorModelOf(read.model));
  return { doc, st: () => store.getState() };
}

describe("a stack of drawings as a step's input", () => {
  it("is every record of it: the set counts them all, and the step is done after a run, and after another", async () => {
    const { st } = editor();
    expect(st().model.atoms).toHaveLength(2);
    const set = st().addSet({ x0: -5, y0: -5, x1: 8, y1: 5 });
    const step = st().addStep("filter", "meno", 30, 0);
    st().updateStep(step, { options: { conditions: "state = finished" } });
    st().connect({ set }, step);
    const said = () => stateOf(wholeFlow(st()), st().steps.find((s) => s.id === step)!, "meno");
    expect(countOf(wholeFlow(st()), st().sets.find((b) => b.id === set)!)).toMatchObject({ holds: "structures", entries: 2 });
    expect(said()).toBe("ready");
    for (let k = 0; k < 2; k++) {
      await st().runStep(step);
      expect(st().steps.find((s) => s.id === step)!.ran!.ok).toBe(true);
      expect(said()).toBe("done");
      expect(allToRun(wholeFlow(st()))).toEqual([]);
    }
    // (another of its records shown is no change to what comes in)
    st().showRecord(1, st().fullModel.atoms.find((a) => a.id === 3)!.stack!.record);
    expect(st().model.atoms.map((a) => a.id).slice(0, 3)).toEqual([3, 4, 5]);
    expect(said()).toBe("done");
  });

  it("gives them in the file's order, though the second's middle lies higher", () => {
    const { doc, st } = editor();
    const lift = (y: number) => doc.edit("lift", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id > 2 ? { ...a, y: a.y + y } : a)) } }));
    lift(1.5);
    const set = st().addSet({ x0: -5, y0: -5, x1: 8, y1: 5 });
    const members = () => setMembers(wholeFlow(st()), { x0: -5, y0: -5, x1: 8, y1: 5 }).structures.map((ids) => [...ids].sort((p, q) => p - q));
    expect(members()).toEqual([[1, 2], [3, 4, 5]]);
    const step = st().addStep("filter", "meno", 30, 0);
    st().connect({ set }, step);
    expect(inputOf(doc.getState(), step)!.structures.map((ids) => Math.min(...ids))).toEqual([1, 3]);
  });
});
