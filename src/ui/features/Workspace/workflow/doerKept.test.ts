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
import { createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { StepRan, WorkflowStep } from "../store/types";
import { doerNamed, howKept, nameKept } from "./doerKept";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { absentSaid, byOf, stepRole, stepValues } from "./doers";
import { inputKey, resultOf } from "./flow";
import { addSet, addStep, connect, setRan } from "./model";
import { placeResults } from "./run";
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

  it("keeps with a run that failed before any job began, and with one stopped, every option it began with, its plugin's defaults as they were then", async () => {
    for (const stopped of [false, true]) {
      const doc = createWorkspaceDocument();
      doc.edit("draw", (d) => ({ ...d, model: { atoms: ["C", "O"].map((el, k) => ({ id: 100 + k, el, x: 1.3 * k, y: 0, r: 0.9 })), bonds: [{ id: 200, a: 100, b: 101, order: 1 as const }] }, nextId: 1000 }));
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const set = store.getState().addSet({ x0: -5, y0: -5, x1: 8, y1: 5 });
      const id = store.getState().addStep("conformers", "sketchkit", 20, 0);
      doc.edit("no values of its own", (d) => ({ ...d, steps: d.steps!.map(({ options: _own, ...s }) => s as WorkflowStep) }));
      store.getState().connect({ set }, id);
      const now = () => store.getState().steps.find((s) => s.id === id)!;
      const began = stepValues(now());
      const run = store.getState().runStep(id);
      const settings = useAppSettings.getState().options;
      useAppSettings.setState({ options: { ...settings, [stepRole("conformers", "sketchkit")]: { seed: 99 } } });
      if (stopped) store.getState().stopStep(id);
      await run;
      useAppSettings.setState({ options: settings });
      expect(now().options).toBeUndefined();
      expect(now().ran).toMatchObject({ ok: false, doer: { name: "Sketchkit" }, options: began });
      expect([!!now().ran!.stopped, began.seed]).toEqual([stopped, 4242]);
    }
  });

  it("keeps them with a run ended at once, on a step before that gave nothing, too", async () => {
    const empty = emptyWorkspaceDocument();
    let made = addSet({ ...empty, model: { ...empty.model, atoms: [{ id: 1, el: "C", x: 0, y: 0, r: 0.9 }] }, nextId: 10 }, { x0: -3, y0: -3, x1: 3, y1: 3 });
    made = addStep(made, "check-structures", 10, 0);
    const [first] = made.steps!;
    made = connect(made, { set: made.sets![0].id }, first.id);
    made = placeResults(made, first, { molecules: [], rest: [], holds: "structures", drawn: { made: [], rest: [] } }, { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf, now: 1 });
    made = setRan(made, first.id, { at: 1, ok: true, said: "none", input: inputKey(made, first, "meno"), kind: first.kind });
    made = addStep(made, "conformers", 20, 0, undefined, "sketchkit");
    const id = made.steps![1].id;
    made = connect(made, { set: resultOf(made, first.id)!.id }, id);
    const doc = createWorkspaceDocument();
    doc.edit("steps", (d) => ({ ...d, ...made }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    await store.getState().runStep(id);
    const step = doc.getState().steps!.find((s) => s.id === id)!;
    expect(step.ran).toMatchObject({ ok: true, doer: { name: "Sketchkit" }, options: stepValues(step) });
    expect(step.ran!.jobs).toBeUndefined();
  });

  it("says the options as its card did, those of the run where the step's were changed since", () => {
    expect(withDoer(inDoc(step()).getState(), 1, ran()).doer).toEqual({ name: "Sketchkit", how: NEEDED });
    expect(withDoer(inDoc(step({ options: { seed: 7 } })).getState(), 1, ran()).doer!.how).toBe(NEEDED);
    // (one shown again: as it says itself)
    expect(withDoer(inDoc(step()).getState(), 1, ran({ doer: { name: "As it was" } })).doer).toEqual({ name: "As it was" });
  });

  it("leaves out an option that says a place on this computer or a network, or a person's at one, and nothing a chemist types with the same signs", () => {
    const places = ["/data/someone/model.pt", "~/models/a", "C:\\models\\a.pt", "\\\\share\\a", "https://a.example/b", "file:model", "192.0.2.12", "someone@lab.example", "login someone@cluster", "-I /opt/tools"];
    places.push("node1.cluster.example.org", "gpu.example.org:22", "gpu.lab:2222", "example.org", "localhost:8080", "$HOME/models/a.pt", "${HOME}/models", "%USERPROFILE%\\models", "someone/models/a.pt", "someone\\models\\a.ckpt", "someone/models/", "../someone/a.pt", "./a", "/d/models/a.pt", "/d/models", "/\u30c7\u30fc\u30bf/a", "~/\u30e2\u30c7\u30eb", "\u7814\u7a76/\u6c34.pt", "/\u6c34/a", "restart=models/a.h5");
    places.push("key-abc123def456ghi789jkl0", "token_9f8e7d6c5b4a39281706f5e4d3c2b1a0", "0a1b2c3d-1111-2222-3333-0123456789ab");
    expect(places.filter((p) => !saysPlace(p))).toEqual([]);
    expect(["B3LYP/def2-SVP", "/C=C/C", "C/C=C\\C", "[C@@H](N)C", "[Co@OH5]", "1.5", "D3(BJ) 6-31G(d,p)", "a: b", 3, true].filter(saysPlace)).toEqual([]);
    const typed = [
      // (methods, basis sets and keywords)
      "CCSD(T)/cc-pVTZ//B3LYP/6-31G(d)", "def2-TZVP/C def2/J", "\u03c9B97X-D/def2-SVP", "RHF/STO-3G/Auto", "aug-cc-pwCVQZ-DK-decontracted", "SARC2-DKH-QZVP-decontracted", "RIJCOSX-DLPNO-CCSD-T1", "6-311++G(2df,2p)", "tight/loose/verytight",
      "opt=(calcfc,ts,noeigentest) scf=(xqc,maxcycle=200)", "SCRF=(SMD,Solvent=Water)", "iop(3/76=1000002000,3/77=0720008000)", "%mem=4GB %nprocshared=8", "%pal nprocs 4 end", "$rem", "$SCF / $DFT", "int=grid=ultrafine", "integral(grid=99590)", "0 / 1",
      // (memory, ratios, numbers, units)
      "4GB", "4000 MB", "1:1", "10:1:0.5", "1.5:1", "THF:water 10:1", "EtOH/H2O 1/1", "hexane/EtOAc", "1.2.3", "1e-8", "0.25/0.75", "kJ/mol", "kcal/mol/\u00c5", "5 mol%/L", "\u03b1/\u03b2", "e.g. none", "D3.BJ",
      // (SMILES, InChI, InChIKey, formulas)
      "CCO.CCN.CC", "C1CC1.Cl", "[Na+].[Cl-]", "F/C=C/F.Cl", "F/C=C\\F", "/C=C/CC.CO", "C/C=C/C.c1ccccc1", "c1ccccc1.c1ccccc1.c1ccncc1", "Cc1ccccc1CCc1ccccc1CCc1ccccc1", "CC(C)Cc1ccc(cc1)C(C)C(=O)O", "C%10CC%11CCC%10/C=C/%11", "[CH3:1][OH:2]>>[CH3:1].[OH2:12]", "[Re]$[Re]",
      "InChI=1S/C2H6O/c1-2-3/h3H,2H2,1H3", "LFQSCWFLJHTTHZ-UHFFFAOYSA-N", "C100H150N30O40S2Fe2Zn", "MKTAYIAKQRQISFVKSHFSRQ",
    ];
    expect(typed.filter(saysPlace)).toEqual([]);
    withOption({ id: "extra", label: "Extra", type: "text", default: "" }, () => {
      const how = (extra: string) => withDoer(inDoc(step({ options: { extra } })).getState(), 1, ran({ options: { extra } })).doer!.how ?? "";
      expect(how("tight/loose")).toContain("tight/loose");
      expect(how("/data/someone/model.pt")).not.toMatch(/someone|model/);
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
