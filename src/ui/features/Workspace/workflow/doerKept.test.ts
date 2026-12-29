/** Who did a run and how it was set, in words, kept with it (`StepRan.doer`): said by the card of a step whose plugin is not here, and by no other. */
import { afterEach, describe, expect, it, vi } from "vitest";
import "../parts/all";

vi.mock("../../../../lib/calc/workers", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/calc/workers")>()),
  pluginClient: async () => ({ version: "1", run: () => Promise.reject(new Error("asked here")), prepare: () => Promise.reject(new Error("asked here")) }),
}));

import { PLUGINS } from "../../../../lib/calc/catalog";
import { useReaders } from "../../../../lib/calc/workers";
import type { Option } from "../../../../lib/options";
import { setInstalled } from "../../../../lib/plugins/known";
import sketchkit from "../../../../test/plugins/sketchkit/manifest.json?raw";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { StepRan, WorkflowStep } from "../store/types";
import { doerNamed, howKept, nameKept } from "./doerKept";
import { absentSaid } from "./doers";
import { saysPlace, withDoer } from "./doneBy";
import { runRows } from "./runRows";
import { readWorkflow } from "./saved";
import "../../../../testing/runsThere";

useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} });
afterEach(() => setInstalled([{ id: "sketchkit", version: (JSON.parse(sketchkit) as { version: string }).version, dir: "/data/plugins/sketchkit", manifest: sketchkit, grammars: {} }]));

const NEEDED = "Conformers sought: As many as the molecule needs \u00b7 Force field: KF1 \u00b7 2000 \u00b7 4242";
const step = (more: Partial<WorkflowStep> = {}): WorkflowStep => ({ id: 1, kind: "conformers", by: "sketchkit", x: 0, y: 0, ...more }) as WorkflowStep;
const ran = (more: Partial<StepRan> = {}): StepRan => ({ at: 1_000, ok: true, said: "3 conformers", input: "k", options: { field: "KF1", seed: 4242 }, ...more });
const inDoc = (s: WorkflowStep) => {
  const doc = createWorkspaceDocument();
  doc.edit("a step", (d) => ({ ...d, steps: [s] }));
  return doc;
};
/** Sketchkit's Conformers given an option of its own for the test, and that taken away after. */
function withOption(option: Option, then: () => void) {
  const decl = PLUGINS.find((p) => p.id === "sketchkit")!.steps.find((s) => s.kind === "conformers") as unknown as { options?: Option[] };
  const was = decl.options;
  decl.options = [option];
  try {
    then();
  } finally {
    decl.options = was;
  }
}

describe("who did a run, kept with it", () => {
  it("is the plugin by its card's name and the options in its card's words, put there as the run ends, and none of Meno's own", async () => {
    const doc = createWorkspaceDocument();
    doc.edit("draw", (d) => ({ ...d, model: { atoms: ["C", "C", "O"].map((el, k) => ({ id: 100 + k, el, x: 1.3 * k, y: 0, r: 0.9 })), bonds: [0, 1].map((k) => ({ id: 200 + k, a: 100 + k, b: 101 + k, order: 1 as const })) }, nextId: 1000 }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const set = store.getState().addSet({ x0: -5, y0: -5, x1: 8, y1: 5 });
    const [theirs, menos] = [store.getState().addStep("descriptors", "sketchkit", 20, 0), store.getState().addStep("check-structures", "meno", 20, 20)];
    for (const id of [theirs, menos]) {
      store.getState().connect({ set }, id);
      await store.getState().runStep(id);
    }
    const of = (id: number) => store.getState().steps.find((s) => s.id === id)!.ran!;
    expect(of(theirs)).toMatchObject({ ok: false, doer: { name: "Sketchkit" } });
    expect(of(menos).ok).toBe(true);
    expect(of(menos).doer).toBeUndefined();
  });

  it("says the options as its card did, those of the run where the step's were changed since", () => {
    expect(withDoer(inDoc(step()).getState(), 1, ran()).doer).toEqual({ name: "Sketchkit", how: NEEDED });
    expect(withDoer(inDoc(step({ options: { seed: 7 } })).getState(), 1, ran()).doer!.how).toBe(NEEDED);
    // (one shown again: as it says itself)
    expect(withDoer(inDoc(step()).getState(), 1, ran({ doer: { name: "As it was" } })).doer).toEqual({ name: "As it was" });
  });

  it("leaves out an option that says a place on this computer or a network, or a person's at one, and nothing a chemist types with the same signs", () => {
    const places = ["/Users/someone/model.pt", "~/models/a", "C:\\models\\a.pt", "\\\\share\\a", "https://a.example/b", "file:model", "10.0.0.12", "someone@lab.example", "login someone@cluster", "-I /opt/tools"];
    expect(places.filter((p) => !saysPlace(p))).toEqual([]);
    expect(["B3LYP/def2-SVP", "/C=C/C", "C/C=C\\C", "[C@@H](N)C", "[Co@OH5]", "1.5", "D3(BJ) 6-31G(d,p)", "a: b", 3, true].filter(saysPlace)).toEqual([]);
    withOption({ id: "extra", label: "Extra", type: "text", default: "" }, () => {
      const how = (extra: string) => withDoer(inDoc(step({ options: { extra } })).getState(), 1, ran({ options: { extra } })).doer!.how ?? "";
      expect(how("tight/loose")).toContain("tight/loose");
      expect(how("/Users/someone/model.pt")).not.toMatch(/someone|model/);
    });
  });

  it("is read back as a file has it; a file of before has none, and one that does not read is none", () => {
    const saved = (doer: unknown) => readWorkflow({ steps: [{ ...step(), ran: { ...ran(), doer } }] })!.steps![0].ran!;
    const doer = { name: "Lumen", how: "2400 px", looks: ["more-looks@1.0.0"] };
    expect(saved(doer).doer).toEqual(doer);
    expect("doer" in saved(undefined)).toBe(false);
    for (const bad of [{ how: "2400 px" }, { name: 3 }, { name: " " }, "Lumen", null]) expect(saved(bad).doer).toBeUndefined();
    expect(saved({ name: "Lumen", how: 4, looks: "all" }).doer).toEqual({ name: "Lumen" });
  });
});

describe("a step whose plugin is not here", () => {
  const did = step({ ran: ran({ doer: { name: "Sketchkit", how: NEEDED } }), runs: [{ ...ran({ at: 500, doer: { name: "Sketchkit", how: "another way" } }), kind: "conformers" }] });
  const never = step({ id: 2 });

  it("is named by its runs, one never run by another's; its line and its runs' as they were said", () => {
    // (here: the plugin itself is asked, whatever is kept)
    const other = { ...did, ran: { ...did.ran!, doer: { name: "Another", how: "otherwise" } } };
    expect(doerNamed(other, [other])).toEqual({ id: "sketchkit", name: "Sketchkit" });
    expect([howKept(other), nameKept([other], "sketchkit")]).toEqual(["", undefined]);
    setInstalled([]);
    expect([did, never].map((s) => doerNamed(s, [did, never])!.name)).toEqual(["Sketchkit", "Sketchkit"]);
    expect([did, never].map(howKept)).toEqual([NEEDED, ""]);
    expect(runRows(did).map((r) => r.how)).toEqual([NEEDED, "another way"]);
    expect(absentSaid("sketchkit", nameKept([did], "sketchkit"))).toBe("Sketchkit is not added: add it in Settings, Plugins");
  });

  it("does not say the words of a run it is no longer set as, nor of another kind; and a file of before says what it said", () => {
    setInstalled([]);
    expect(howKept({ ...did, options: { seed: 7 }, runs: undefined })).toBe("");
    expect(howKept({ ...did, options: { seed: 4242 } })).toBe(NEEDED);
    expect(howKept({ ...did, kind: "energy", ran: { ...did.ran!, kind: "conformers" }, runs: undefined })).toBe("");
    const before = step({ ran: ran() });
    expect(doerNamed(before, [before])!.name).toBe("a plugin Meno does not know the name of");
    expect(howKept(before)).toBe("");
  });
});
