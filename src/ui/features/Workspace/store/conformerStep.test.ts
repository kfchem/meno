/**
 * Sketchkit's conformer search as a workflow's step, on structures drawn
 * (docs/WORKFLOWS.md, *Kinds of step*): one structure it cannot make in 3D
 * leaves the others made, and is said by its place in words - never in the
 * library's own text; one whose drawing leaves stereo open is not made, a
 * configuration never chosen for it; and the search is the one *3D structures* makes,
 * with the options chosen in Settings, Chemistry, on its 3D card.
 */
import { openWhy, bareLeft, notMade, ONE_ROUND_AS_JOBS, oneRoundAsJobs, partsLeft, stereoFree, stereoOpen } from "./slices/stepRuns";
import { stereoOpenOf, structureFromSmiles } from "../chem/fromSmiles";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readMolfile } from "../../../../lib/chem/ctfile";
import { computerCores } from "../../../../lib/jobs";
import type { OptionValues } from "../../../../lib/options";

/** What Sketchkit's worker was asked: each structure's molblock, how many to try, and the options it was given. */
const asked: { molblock: string; count?: number; options: Record<string, unknown> }[] = [];
/**
 * How many times Sketchkit's worker was taken; whether it makes none of methanol, saying nothing of why; whether it
 * holds each structure until stopped, and those it was stopped for; and the structures whose drawing it says leaves
 * stereo open, by what they hold - methanol, or every one.
 */
const worker = { taken: 0, noneOfMethanol: false, noneWithS: false, holds: false, stopped: [] as string[], open: "" as "" | "methanol" | "allene" | "all", gives: null as null | (() => object), openAs: {} as { atoms?: number[]; bonds?: number[]; isomers?: number; free?: boolean; counted?: number } };
/** Whether a molblock is methanol's, C and O. */
const methanol = (mol: { atoms: { symbol: string }[] }) => mol.atoms.some((a) => a.symbol === "O") && mol.atoms.some((a) => a.symbol === "C");
/** Whether a molblock is an allene's, three carbons and nothing else. */
const allene = (mol: { atoms: { symbol: string }[] }) => mol.atoms.length === 3 && mol.atoms.every((a) => a.symbol === "C");
/** Whether a structure is said to leave its stereo open: a stereocentre, here, unless `openAs` says what else. */
const leftOpen = (molblock: string) => {
  const mol = readMolfile(molblock)!;
  return worker.open === "all" || (worker.open === "methanol" && methanol(mol)) || (worker.open === "allene" && allene(mol));
};
/** What a held request is let go with: the worker stopped. */
let letGo: ((e: Error) => void) | null = null;

vi.mock("../../../../lib/plugins/process", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/plugins/process")>()),
  stopWorker: async (plugin: string, reason: string) => {
    worker.stopped.push(plugin);
    letGo?.(new Error(reason));
  },
}));

// (what Meno reads a structure to leave open, scripted as `openAs` says - chem/menoIsomers; how many stereoisomers it makes, likewise)
vi.mock("../chem/menoIsomers", async (actual) => {
  const real = await actual<typeof import("../chem/menoIsomers")>();
  const { stereoGraphOf, openCumulenes, cumulatedRuns } = await import("../../../../lib/chem/stereoOpen");
  return {
    ...real,
    leftByMeno: (molblocks: readonly string[]) => {
      const open = leftOpen(molblocks[0]);
      const atoms = open ? (worker.openAs.atoms ?? [0]) : [];
      const bonds = open ? (worker.openAs.bonds ?? []) : [];
      const cumulenes = openCumulenes(stereoGraphOf(molblocks)!.bonds, bonds);
      return { left: { atoms, bonds, cumulenes, cumulated: cumulatedRuns(stereoGraphOf(molblocks)!.bonds, cumulenes), notEnumerated: [], said: null }, centres: atoms, doubles: bonds, handed: cumulenes.length > 0 };
    },
    isomersByMeno: async (_blocks: unknown, _read: unknown, asked: { most: number; whole?: boolean }) => {
      if (asked.whole && (worker.openAs.counted ?? 0) > asked.most) return { made: { tooMany: { counted: asked.most + 1, bound: worker.openAs.counted! } }, said: [] };
      const n = worker.openAs.free ? 0 : (worker.openAs.isomers ?? 2);
      return { made: { isomers: Array.from({ length: n }, (_, k) => ({ configured: { centres: [], doubles: [] }, smiles: `isomer ${k}` })), free: n === 0 }, said: [] };
    },
  };
});

vi.mock("../../../../lib/roles/worker", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/roles/worker")>()),
  // (no plugin asked for stereoisomers: they are Meno's to count)
  chemWorker: async (role: string) => {
    throw new Error(`no ${role} here`);
  },
  pluginWorker: async () => {
    worker.taken++;
    // (the worker goes with the one it cannot make - held past its time, it is stopped: what is asked of it after is refused)
    let gone = false;
    return {
      request: async (op: string, payload: { molblock: string; options: Record<string, unknown> }) => {
        if (gone) throw new Error("The worker was stopped");
        if (op !== "conformers") throw new Error(`no ${op} here`);
        asked.push(payload);
        if (worker.holds) await new Promise((_, reject) => (letGo = reject));
        const mol = readMolfile(payload.molblock)!;
        // (one Sketchkit cannot make: it says so in its own words)
        if (mol.atoms.length === 2 && mol.atoms.every((a) => a.symbol === "C")) {
          gone = true;
          throw new Error("Invariant Violation\n\texpected match not found");
        }
        if (worker.gives) return { isomers: [worker.gives()] };
        if (worker.noneOfMethanol && methanol(mol)) return { isomers: [] };
        if (worker.noneWithS && mol.atoms.some((a) => a.symbol === "S")) return { isomers: [] };
        const xyz = mol.atoms.flatMap((a) => [a.x, a.y, 0.1]);
        return {
          isomers: [
            {
              atoms: mol.atoms.map((a) => ({ el: a.symbol, charge: a.charge ?? 0 })),
              bonds: mol.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.type })),
              frames: [xyz],
              energies: [-0.01],
              field: "KF1",
              cip: { atoms: {}, bonds: {} },
              smiles: "",
            },
          ],
        };
      },
    };
  },
}));

import { connectStoreToDocument, createEditorStore } from ".";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { Atom, Drawn, DrawnRecord, Model, WorkflowStep } from "./types";
import { structureFileText } from "../exportMade";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { withoutStereoOpen } from "../chem/openSaid";
import { styleOf } from "../../../../lib/chem/style";
import { hasConfiguration } from "../chem/pageMirror";
import { answerOf, frameOf, handsIn } from "../chem/testdata/madeIn3d";
import { josiphos, mirrored, pair } from "../chem/testdata/planarChiral";
import { useReaders } from "../../../../lib/calc/workers";
import { PLUGINS } from "../../../../lib/calc/catalog";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { optionsFor, stepRole, stepValues } from "../workflow/doers";
import { notReadyFor, roundsNeed } from "../workflow/stepNeeds";
import { FEW_CONFORMERS, WITHIN_NEEDED } from "../../../../lib/chem/conformersSought";
import { inputKey, searchesSolids, stateOf } from "../workflow/flow";
import { kindInfo } from "../workflow/kinds";
import { entryOfSet, setEntries, setMembers } from "../workflow/entries";
import { structureLineage } from "../workflow/entriesMade";
import { readWorkspace, workspaceText } from "../utils/workspace";
import "../../../../testing/runsThere";
import { measured } from "../../../../testing/timeouts";

useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} });

/** Three structures drawn side by side - water, ethane (which Sketchkit, here, cannot make) and methanol - and a conformer search by Sketchkit on them. */
async function searched(meanwhile?: (st: () => ReturnType<ReturnType<typeof createEditorStore>["getState"]>, step: number) => Promise<void>, records: (DrawnRecord | undefined)[] = [], third: "methanol" | "allene" = "methanol", bare = false, in3d?: string, own?: OptionValues) {
  const doc = createWorkspaceDocument();
  if (in3d) doc.edit("beside", (d) => addMolecule3d(d, { name: in3d, at: { x: -394, y: 0 }, atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.2, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 3 }] }));
  const parts: { el: string; at: [number, number] }[][] = [
    [{ el: "O", at: [0, 0] }],
    [
      { el: "C", at: [0, 0] },
      { el: "C", at: [1.5, 0] },
    ],
    third === "allene"
      ? [
          { el: "C", at: [0, 0] },
          { el: "C", at: [1.3, 0] },
          { el: "C", at: [2.6, 0] },
        ]
      : [
          { el: "C", at: [0, 0] },
          { el: "O", at: [1.5, 0] },
        ],
  ];
  doc.edit("draw", (d) => {
    const atoms: Atom[] = [];
    const bonds = [...d.model.bonds];
    parts.forEach((p, i) => {
      const base = 100 * (i + 1);
      p.forEach((a, k) => atoms.push({ id: base + k, el: a.el, x: -400 + 12 * i + a.at[0], y: a.at[1], r: 0.9 }));
      // (water as O with two H drawn: a structure needs a bond to be made in 3D)
      if (p.length === 1) {
        atoms.push({ id: base + 1, el: "H", x: -400 + 12 * i + 1, y: 0.8, r: 0.9 }, { id: base + 2, el: "H", x: -400 + 12 * i - 1, y: 0.8, r: 0.9 });
        bonds.push({ id: base + 50, a: base, b: base + 1, order: 1 }, { id: base + 51, a: base, b: base + 2, order: 1 });
      } else if (p.length === 3) bonds.push({ id: base + 50, a: base, b: base + 1, order: 2 }, { id: base + 51, a: base + 1, b: base + 2, order: 2 });
      else bonds.push({ id: base + 50, a: base, b: base + 1, order: 1 });
    });
    return { ...d, model: { atoms: [...d.model.atoms, ...atoms], bonds }, nextId: 1000 };
  });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const set = st().addSet({ x0: -500, y0: -50, x1: -10, y1: 50 });
  if (records.length)
    doc.edit("records", (d) => ({
      ...d,
      sets: d.sets!.map((b) => (b.id === set ? { ...b, members: b.members!.map((m, i) => ("structure" in m && records[i] ? { ...m, record: records[i] } : m)) } : b)),
    }));
  const step = st().addStep("conformers", "sketchkit", 0, 0);
  // (one put down otherwise than on the canvas - a template's, a file's: no options of its own)
  if (bare) doc.edit("bare", (d) => ({ ...d, steps: d.steps!.map((x) => (x.id === step ? { ...x, options: undefined } : x)) }));
  // (options of its own beside those it was put down with)
  if (own) doc.edit("own", (d) => ({ ...d, steps: d.steps!.map((x) => (x.id === step ? { ...x, options: { ...x.options, ...own } } : x)) }));
  st().connect({ set }, step);
  const run = st().runStep(step);
  await meanwhile?.(st, step);
  await run;
  // (the sets that hold what was put in: the one that came in, and its exit's once it has run)
  return { step: st().steps.find((s) => s.id === step)!, sets: st().sets.filter((b) => !b.made || b.made.holds).length, st };
}

describe("Sketchkit's conformer search as a step, on structures drawn", () => {
  beforeEach(() => {
    asked.length = 0;
    Object.assign(worker, { taken: 0, noneOfMethanol: false, noneWithS: false, holds: false, stopped: [], open: "", openAs: {}, gives: null });
    letGo = null;
  });

  it("is stopped as Meno's steps are: said to be working, its worker stopped, nothing put in, and said to have stopped", async () => {
    worker.holds = true;
    const { step, sets } = await searched(async (st, id) => {
      // (working on its first structure, as Meno's steps are said to be)
      await vi.waitFor(() => expect(asked).toHaveLength(1));
      expect(st().menoWorking[id]).toMatchObject({ done: 0, total: 3 });
      st().stopStep(id);
    });
    expect(worker.stopped).toEqual(["sketchkit"]);
    expect(asked).toHaveLength(1);
    expect(step.ran).toMatchObject({ ok: false, stopped: true });
    expect(step.ran?.said).toMatch(/^Stopped after /);
    // (no result set: only the set that came in)
    expect(sets).toBe(1);
  });

  it("carries what was worked out of each structure drawn - a model's value, a descriptor - onto each of its conformers, its own and no other's", async () => {
    const nll = (v: number): DrawnRecord => ({ properties: { nll: { value: v, unit: "none", status: "computed" }, mw: { value: 18.015 + v, unit: "g/mol", status: "computed" } } });
    const { st } = await searched(undefined, [nll(1), nll(2), nll(3)]);
    const made = st().molecules3d.filter((m) => m.conformerSet);
    // (water and methanol made - ethane cannot be here - each with its own structure's values on every frame)
    expect(made.map((m) => (m.properties ?? []).map((p) => [p.nll?.value, p.mw?.unit]))).toEqual([
      [[1, "g/mol"]],
      [[3, "g/mol"]],
    ]);
  });

  it("names each structure drawn itself, by the lasting id its set gave it, as what each of its conformers was made of - not what it was made from - and keeps it in the workspace's file", async () => {
    // (what each was made from in turn, its record's `from`, is the structure's own lineage: not its conformers')
    const { st } = await searched(undefined, [{ from: ["a#1"] }, { from: ["b#1"] }, { from: ["c#2", "d#1"] }]);
    const ids = setMembers(st(), st().sets.find((b) => !b.made)!).records.map((r) => r!.id!);
    const made = st().molecules3d.filter((m) => m.conformerSet);
    // (water and methanol made - ethane cannot be here - each named by its own structure)
    const lineage = [[structureLineage(ids[0])], [structureLineage(ids[2])]];
    expect(lineage[0][0]).toBe(`structure:${ids[0]}`);
    expect(made.map((m) => m.madeOf)).toEqual(lineage);
    expect(setEntries(made, "conformers").map((e) => entryOfSet(e, "x").from)).toEqual(lineage);
    const again = createWorkspaceDocument();
    const opened = createEditorStore(again);
    connectStoreToDocument(opened, again);
    opened.getState().openWorkspace(readWorkspace(workspaceText(st()))!, true);
    expect(opened.getState().molecules3d.filter((m) => m.conformerSet).map((m) => m.madeOf)).toEqual(lineage);
  });

  it("names a structure the chemist drew by the lasting id its set gave it", async () => {
    const { st } = await searched();
    const ids = setMembers(st(), st().sets.find((b) => !b.made)!).records.map((r) => r?.id);
    expect(new Set(ids.filter(Boolean)).size).toBe(3);
    expect(st().molecules3d.filter((m) => m.conformerSet).map((m) => m.madeOf)).toEqual([[structureLineage(ids[0]!)], [structureLineage(ids[2]!)]]);
  });

  it("writes what was worked out of each structure drawn into an SD file with each of its conformers, as its record says it", async () => {
    const record = (v: number): DrawnRecord => ({
      properties: {
        nll: { value: v, unit: "none", status: "computed" },
        mw: { value: 18.015 + v, unit: "g/mol", status: "computed" },
        logp: { value: 0, unit: "none", status: { notApplicable: "not defined for a lone ion" } },
        "made_from.nll": { value: 40 + v, unit: "none", status: "computed" },
      },
    });
    const { st } = await searched(undefined, [record(1), record(2), record(3)]);
    const made = st().molecules3d.filter((m) => m.conformerSet);
    const text = structureFileText({ atoms: [], bonds: [], arrows: [], pluses: [], molecules3d: made } as unknown as Drawn, "/x/w.sdf", { frames: "all" });
    const records = text.split("$$$$\n").filter(Boolean);
    expect(records).toHaveLength(2);
    // (each conformer's own structure's values, the number worked out with its unit, the one not worked out saying why)
    expect(records[0]).toContain("> <nll>\n1\n\n> <mw (g/mol)>\n19.015\n\n> <logp>\nnot applicable: not defined for a lone ion\n\n> <made_from.nll>\n41\n\n");
    expect(records[1]).toContain("> <nll>\n3\n\n");
    expect(records[1]).not.toContain("> <nll>\n1\n");
  });

  it("asks for the program's own conformers: never as the page has them", async () => {
    await searched();
    expect(asked.length).toBeGreaterThan(0);
    // (the page's flag - each conformer once, laid over, settled - is sent by the page's 3D structure alone: docs/PLUGINS.md)
    for (const payload of asked) expect(payload).not.toHaveProperty("onPage");
  });

  it("makes the others where one cannot be made, and says which by its place - never in the library's words", async () => {
    const { step } = await searched();
    expect(asked).toHaveLength(3);
    // (the one after it asked of a worker taken again: the one asked before went with it)
    expect(worker.taken).toBe(2);
    expect(step.ran?.ok).toBe(true);
    expect(step.ran?.said).toMatch(/2 conformers of 2 compounds · structure 2 of 3 could not be made in 3D$/);
    expect(step.ran?.said).not.toMatch(/Invariant|expected match/);
  });

  it("names a molecule in 3D that lies in the set with the drawings, which it does not take", async () => {
    const { step } = await searched(undefined, [], "methanol", false, "carbon monoxide");
    expect(step.ran?.said).toMatch(/2 conformers of 2 compounds · structure 2 of 3 could not be made in 3D · 1 in 3D not taken beside drawings: carbon monoxide$/);
  });

  it("takes all the structures a large result set holds - on the page, then held off it - each held one made in 3D linked to no drawing: their ids are none of the page's", async () => {
    const doc = createWorkspaceDocument();
    // (a template of the chemist's, an aryl ether R1-O-Ar-R2, enumerated 3 x 17 = 51 ways, none the same: more than are laid out, so held in its set)
    const drawn = drawnFromSmiles("*Oc1ccc(*)cc1");
    let r = 0;
    const model = { ...drawn, atoms: drawn.atoms.map((a) => (a.el === "*" ? { ...a, el: "R#", rgroups: [++r] } : a)) };
    const r2 = ["F", "Cl", "Br", "I", "*C", "*CC", "*CCC", "*C(C)C", "*C#N", "*N", "*C=O", "*C(F)(F)F", "*S", "*C(=O)C", "*N(C)C", "*C=C", "*C#C"];
    const lists = `R1: *C\n*CC\n*CCC\nR2: ${r2.join("\n")}`;
    doc.edit("draw", (d) => ({ ...d, model, nextId: 5000 }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const template = st().addSet({ x0: -50, y0: -50, x1: 50, y1: 50 });
    const enumerate = st().addStep("enumerate", "meno", 80, 0);
    doc.edit("options", (d) => ({ ...d, steps: d.steps!.map((s) => (s.id === enumerate ? { ...s, options: { lists } } : s)) }));
    st().connect({ set: template }, enumerate);
    const step = st().addStep("conformers", "sketchkit", 200, 0);
    // (wired from Enumerate's exit once there is one to wire from: the chain run, Enumerate first)
    await st().runStep(enumerate);
    const held = st().sets.find((b) => b.made?.step === enumerate && b.made.exit === "out")!;
    // (as many as the page shows on it, the rest held in the set after them: all 51 the set's)
    const shown = setMembers(doc.getState(), held).structures.length;
    expect([shown > 0, held.drawnCollection!.length > 0, shown + held.drawnCollection!.length]).toEqual([true, true, 51]);
    st().connect({ set: held.id }, step);
    await st().runStep(step);
    expect(asked).toHaveLength(51);
    expect(st().steps.find((s) => s.id === step)!.ran?.said).toMatch(/ · 51 conformers of 51 compounds$/);
    const made = st().sets.find((b) => b.made?.step === step && b.made.exit === "out")!.collection!;
    expect(made).toHaveLength(51);
    // (those held made in 3D linked to no drawing: they are on no page - all 51, Enumerate's exit wired on, all held off it: workflow/held)
    expect(made.filter((m) => m.drawnFrom === undefined && m.drawnAs === undefined)).toHaveLength(51);
  });


  it("says those it could not make of a large result set's structures by their places among all it holds", async () => {
    // (the three with a thiol, of the 51 the set holds: none made of them)
    worker.noneWithS = true;
    const doc = createWorkspaceDocument();
    // (a template of the chemist's, an aryl ether R1-O-Ar-R2, enumerated 3 x 17 = 51 ways, none the same: more than are laid out, so held in its set)
    const drawn = drawnFromSmiles("*Oc1ccc(*)cc1");
    let r = 0;
    const model = { ...drawn, atoms: drawn.atoms.map((a) => (a.el === "*" ? { ...a, el: "R#", rgroups: [++r] } : a)) };
    const r2 = ["F", "Cl", "Br", "I", "*C", "*CC", "*CCC", "*C(C)C", "*C#N", "*N", "*C=O", "*C(F)(F)F", "*S", "*C(=O)C", "*N(C)C", "*C=C", "*C#C"];
    const lists = `R1: *C\n*CC\n*CCC\nR2: ${r2.join("\n")}`;
    doc.edit("draw", (d) => ({ ...d, model, nextId: 5000 }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const template = st().addSet({ x0: -50, y0: -50, x1: 50, y1: 50 });
    const enumerate = st().addStep("enumerate", "meno", 80, 0);
    doc.edit("options", (d) => ({ ...d, steps: d.steps!.map((s) => (s.id === enumerate ? { ...s, options: { lists } } : s)) }));
    st().connect({ set: template }, enumerate);
    const step = st().addStep("conformers", "sketchkit", 200, 0);
    // (wired from Enumerate's exit once there is one to wire from: the chain run, Enumerate first)
    await st().runStep(enumerate);
    const held = st().sets.find((b) => b.made?.step === enumerate && b.made.exit === "out")!;
    // (as many as the page shows on it, the rest held in the set after them: all 51 the set's)
    const shown = setMembers(doc.getState(), held).structures.length;
    expect([shown > 0, held.drawnCollection!.length > 0, shown + held.drawnCollection!.length]).toEqual([true, true, 51]);
    st().connect({ set: held.id }, step);
    await st().runStep(step);
    expect(asked).toHaveLength(51);
    const said = st().steps.find((s) => s.id === step)!.ran!.said;
    expect(said).toMatch(/ · 48 conformers of 48 compounds · structures \d+, \d+ and \d+ of 51 could not be made in 3D$/);
  });
  it("leaves a lone ion out, saying so: one alone by its place, and a salt's counter-ion by name - the rest made", async () => {
    // (held in a set off the page, as a step's would be: water, a sodium ion alone, and methylammonium chloride as one structure)
    const at = (id: number, el: string, x: number, charge?: number) => ({ id, el, x, y: 0, r: 0.9, ...(charge ? { charge } : {}) });
    const water = { atoms: [at(1, "O", 0), at(2, "H", 1), at(3, "H", -1)], bonds: [{ id: 4, a: 1, b: 2, order: 1 }, { id: 5, a: 1, b: 3, order: 1 }] };
    const sodium = { atoms: [at(1, "Na", 0, 1)], bonds: [] };
    const salt = { atoms: [at(1, "C", 0), at(2, "N", 1.5, 1), at(3, "Cl", 4, -1)], bonds: [{ id: 4, a: 1, b: 2, order: 1 }] };
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const step = st().addStep("conformers", "sketchkit", 200, 0);
    // (wired on as it is made: held off the page - a set not wired on lays out what it holds, workflow/held)
    doc.edit("held", (d) => ({
      ...d,
      sets: [...(d.sets ?? []), { id: 900, x0: -50, y0: -50, x1: 50, y1: 50, made: { step: 899, exit: "out", holds: "structures" }, drawnCollection: [water, sodium, salt] as never }],
      wires: [...(d.wires ?? []), { id: 901, from: { set: 900 }, to: { step, port: "in" } }],
      nextWorkflowId: 902,
    }));
    await st().runStep(step);
    // (the sodium ion never asked about; the salt asked about as its cation)
    expect(asked.map((a) => readMolfile(a.molblock)!.atoms.map((x) => x.symbol).join(""))).toEqual(["OHH", "CN"]);
    expect(st().steps.find((s) => s.id === step)!.ran?.said).toMatch(
      / · 2 conformers of 2 compounds · structure 2 of 3 left out: one atom alone has no 3D structure · structure 3: its Cl\u2212 left out$/,
    );
  });

  it("makes none where every structure is a lone ion - each in its Failed exit as it came, saying why", async () => {
    const doc = createWorkspaceDocument();
    doc.edit("held", (d) => ({ ...d, sets: [...(d.sets ?? []), { id: 900, x0: -50, y0: -50, x1: 50, y1: 50, made: { step: 899, exit: "out", holds: "structures" }, drawnCollection: [{ atoms: [{ id: 1, el: "Na", x: 0, y: 0, r: 0.9, charge: 1 }], bonds: [] }] as never }], nextWorkflowId: 901 }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const step = st().addStep("conformers", "sketchkit", 200, 0);
    st().connect({ set: 900 }, step);
    await st().runStep(step);
    expect(asked).toEqual([]);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: expect.stringMatching(/0 conformers · structure 1 of 1 left out: one atom alone has no 3D structure$/) });
    const failed = st().sets.find((b) => b.made?.step === step && b.made.exit === "failed")!;
    expect(failed.made?.holds).toBe("structures");
    expect([...(failed.members ?? []), ...(failed.drawnCollection ?? [])]).toHaveLength(1);
  });

  it("says one of which none was made as one not made", async () => {
    worker.noneOfMethanol = true;
    const { step } = await searched();
    expect(step.ran?.said).toMatch(/ · 1 conformer · structures 2 and 3 of 3 could not be made in 3D$/);
  });

  it("never chooses a configuration the drawing leaves open: that structure is not made, and is said by its place", async () => {
    worker.open = "methanol";
    const { step } = await searched();
    // (methanol never asked for conformers: only water, and ethane, which Sketchkit cannot make here)
    expect(asked.map((a) => readMolfile(a.molblock)!.atoms.length)).toEqual([3, 2]);
    expect(step.ran?.ok).toBe(true);
    expect(step.ran?.said).toMatch(/ · 1 conformer · structure 2 of 3 could not be made in 3D · structure 3 of 3 leaves stereo open: put Stereoisomers before Conformers$/);
  });

  it("makes one whose open stereo can go one way only in 3D - a bridgehead its rings fix: no choice was made", async () => {
    worker.open = "methanol";
    worker.openAs = { isomers: 1 };
    const { step } = await searched();
    expect(asked.map((a) => readMolfile(a.molblock)!.atoms.length)).toEqual([3, 2, 2]);
    expect(step.ran?.said).toMatch(/ · 2 conformers of 2 compounds · structure 2 of 3 could not be made in 3D$/);
  });

  it("sets aside one with more stereoisomers than are made at once, though one of them can be made: never one chosen unseen", async () => {
    // (six unlike open centres, say: 2^6 = 64 by Meno's count, past the 32 tried - the first that can be made is made, and is one of many)
    worker.open = "methanol";
    worker.openAs = { isomers: 1, counted: 64 };
    const { step } = await searched();
    expect(asked.map((a) => readMolfile(a.molblock)!.atoms.length)).toEqual([3, 2]);
    expect(step.ran?.said).toMatch(/ · structure 3 of 3 leaves stereo open: put Stereoisomers before Conformers$/);
  });

  it("makes one whose open stereo no stereoisomer holds in 3D, and says it was made with its stereo free", async () => {
    worker.open = "methanol";
    worker.openAs = { isomers: 1, free: true };
    const { step } = await searched();
    expect(asked).toHaveLength(3);
    expect(step.ran?.said).toMatch(/ · 2 conformers of 2 compounds · structure 2 of 3 could not be made in 3D · structure 3 of 3 made with its stereo free: no stereoisomer of it holds in 3D$/);
  });

  it("never makes one with an allene's axis left open: its stereoisomers are not counted, so one could be chosen unseen", async () => {
    worker.open = "allene";
    worker.openAs = { atoms: [], bonds: [0, 1], isomers: 1 };
    const { step } = await searched(undefined, [], "allene");
    expect(asked.map((a) => readMolfile(a.molblock)!.atoms.length)).toEqual([3, 2]);
    expect(step.ran?.said).toMatch(/ · structure 3 of 3 leaves stereo open: put Stereoisomers before Conformers$/);
  });

  it("makes none where every structure leaves stereo open - no conformer asked for - each in its Failed exit as it came, saying what to put before it", async () => {
    worker.open = "all";
    const { step, st } = await searched();
    expect(asked).toHaveLength(0);
    expect(step.ran).toMatchObject({ ok: true, said: expect.stringMatching(/0 conformers · structures 1, 2 and 3 of 3 leave stereo open: put Stereoisomers before Conformers$/) });
    const failed = st().sets.find((b) => b.made?.step === step.id && b.made.exit === "failed")!;
    expect(failed.made?.holds).toBe("structures");
    expect((failed.members ?? []).map((m) => ("structure" in m ? m.record?.status : null))).toEqual(Array(3).fill({ failed: "1 stereocentre not specified: put Stereoisomers before Conformers" }));
  });

  it("sets aside, in its Failed exit, one whose stereo is left open and one it could not make, each as it came - its record with it - and makes the others", async () => {
    // (a propenyl's double bond left open, say: its E or Z not drawn - the stand-in says its first structure, methanol, leaves one open)
    worker.open = "methanol";
    worker.openAs = { atoms: [], bonds: [0], isomers: 2 };
    const nll = { value: 21.5, unit: "none" as const, status: "computed" as const };
    const { step, st } = await searched(undefined, [{ properties: { nll } }, { properties: { nll } }, { properties: { nll } }]);
    expect(step.ran).toMatchObject({ ok: true });
    const failed = st().sets.find((b) => b.made?.step === step.id && b.made.exit === "failed")!;
    expect(failed.made?.holds).toBe("structures");
    // (the one left open, and the one the stand-in cannot make - each as it came, its record with it, saying why; the water, made, not among them)
    // (failed, each: no result to stand on - a table says so, "state = finished" leaves it)
    const records = (failed.members ?? []).map((m) => ("structure" in m ? m.record : undefined));
    expect(records.map((r) => (r?.status && typeof r.status === "object" && "failed" in r.status ? r.status.failed : null)).sort()).toEqual(["1 double bond not specified: put Stereoisomers before Conformers", "could not be made in 3D"]);
    for (const r of records) expect(r?.properties).toEqual({ nll });
    // (and it can be wired on: into Stereoisomers, which takes structures drawn)
    const stereo = st().addStep("stereoisomers", "sketchkit", 400, 0);
    st().connect({ set: failed.id }, stereo);
    expect(st().wires.some((w) => w.to.step === stereo && w.from.set === failed.id)).toBe(true);
    // (none of those made set aside: each of the others has its conformers)
    expect(st().sets.find((b) => b.made?.step === step.id && b.made.exit === "out")!.members!.length).toBeGreaterThan(0);
  });

  it("is told how many threads it may use - the cores Settings gives a job, one search at a time - beside its options", async () => {
    const was = useAppSettings.getState().calculations;
    try {
      useAppSettings.setState((s) => ({ ...s, calculations: { ...s.calculations, cores: 1, coresAll: undefined } }));
      await searched();
      expect(asked.length).toBeGreaterThan(0);
      expect(asked.every((a) => a.options.threads === 1)).toBe(true);
      // (none set for a job: all that jobs may use, the computer's at the most)
      useAppSettings.setState((s) => ({ ...s, calculations: { ...s.calculations, cores: undefined, coresAll: 2 } }));
      asked.length = 0;
      await searched();
      expect(asked.length).toBeGreaterThan(0);
      expect(asked.every((a) => a.options.threads === Math.min(2, computerCores()))).toBe(true);
    } finally {
      useAppSettings.setState((s) => ({ ...s, calculations: was }));
    }
  });

  it("is given the options chosen in Settings, Chemistry, on its 3D card, as 3D structures on the canvas is", async () => {
    useAppSettings.setState((s) => ({ ...s, chemistry: { ...s.chemistry, sought3d: "fixed", count3d: 12 }, options: { ...s.options, "role:conformers": { field: "KF2" } } }));
    await searched();
    expect(asked[0].options).toMatchObject({ field: "KF2", iters: 2000, seed: 4242 });
    // (how many to try, Meno's: sent beside the plugin's options)
    expect(asked.map((a) => a.count)).toEqual([12, 12, 12]);
    // (offered on the step's card - how many sought, Meno's, first: as many as the molecule needs, or a number,
    //  shown only when a number is asked for - then the plugin's, those chosen in Settings their defaults)
    const offered = optionsFor("conformers", "sketchkit");
    expect(offered.map((o) => o.id)).toEqual(["sought", "count", "field", "iters", "seed"]);
    expect(offered.find((o) => o.id === "count")?.default).toBe(12);
    // (a plugin whose search takes no number of tries is offered none)
    expect(optionsFor("conformers", "confsweep").map((o) => o.id)).not.toContain("sought");
  });

  it("asks each structure in rounds where its plugin's search takes draws - each round a draw of its own - until one brings none new, and says how it ended", async () => {
    // (a search that takes draws: the window, Settings' own, the step starts from; the worker here gives the same one conformer each draw)
    const search = PLUGINS.find((p) => p.id === "sketchkit") as unknown as { roleDraws: readonly string[] };
    const was = search.roleDraws;
    search.roleDraws = ["conformers"];
    useAppSettings.setState((s) => ({ ...s, chemistry: { valenceWarnings: s.chemistry.valenceWarnings, within3d: 3 } }));
    try {
      const { st } = await searched();
      const sent = asked as unknown as { count?: number; draw?: number }[];
      // (water, then ethane - which cannot be made: its first round alone - then methanol, each its own count first, then as many again)
      expect(sent.map((a) => [a.count, a.draw])).toEqual([
        [FEW_CONFORMERS, 0],
        [FEW_CONFORMERS, 1],
        [FEW_CONFORMERS, 0],
        [FEW_CONFORMERS, 0],
        [FEW_CONFORMERS, 1],
      ]);
      const made = st().molecules3d.filter((m) => m.conformerSet);
      expect(made.map((m) => m.made?.how.find((r) => r.label === "Rounds")?.text)).toEqual(
        Array(2).fill(`2 rounds, ${2 * FEW_CONFORMERS} tried: the last brought no new conformer within 3 kcal/mol of the lowest`),
      );
    } finally {
      search.roleDraws = was;
      useAppSettings.setState((s) => ({ ...s, chemistry: { valenceWarnings: s.chemistry.valenceWarnings } }));
    }
  });

  it("holding no options of its own - a template's - runs with those Settings, Calculations, keeps for its kind, shown and judged ready by them", async () => {
    const search = PLUGINS.find((p) => p.id === "sketchkit") as unknown as { roleDraws: readonly string[] };
    const was = search.roleDraws;
    search.roleDraws = ["conformers"];
    useAppSettings.setState((s) => ({ ...s, options: { ...s.options, [stepRole("conformers", "sketchkit")]: { sought: "fixed", count: 6, within: 10, field: "KF2" } } }));
    try {
      const { step } = await searched(undefined, [], "methanol", true);
      expect(step.options).toBeUndefined();
      // (ready - a number asked for, so no window needed - and its card shows Settings' values)
      expect(notReadyFor(step)).toBeUndefined();
      expect(stepValues(step)).toMatchObject({ sought: "fixed", count: 6, within: 10, field: "KF2" });
      expect(asked.map((a) => a.count)).toEqual([6, 6, 6]);
      expect(asked[0].options).toMatchObject({ sought: "fixed", count: 6, field: "KF2" });
      // (its own values, where it has them, stay its own: a step put down on the canvas keeps what it started with)
      expect(stepValues({ ...step, options: { sought: "needed", within: 2 } })).toMatchObject({ sought: "needed", within: 2, field: "KF2" });
      // (and with nothing kept in Settings for it, as on a fresh install: as many as needed, Meno's window - ready)
      useAppSettings.setState((s) => ({ ...s, options: {} }));
      expect(notReadyFor(step)).toBeUndefined();
      expect(stepValues(step)).toMatchObject({ sought: "needed", within: 5 });
    } finally {
      search.roleDraws = was;
      useAppSettings.setState((s) => ({ ...s, options: {} }));
    }
  });

  it("runs as it is put down, in rounds to Meno's window for new conformers, where its search takes draws and nobody gave one", async () => {
    const search = PLUGINS.find((p) => p.id === "sketchkit") as unknown as { roleDraws: readonly string[] };
    const was = search.roleDraws;
    search.roleDraws = ["conformers"];
    try {
      const { step, st } = await searched();
      expect(step.options).toMatchObject({ sought: "needed", within: 5 });
      expect(step.ran?.ok).toBe(true);
      const made = st().molecules3d.filter((m) => m.conformerSet);
      expect(made.map((m) => m.made?.how.find((r) => r.label === "Rounds")?.text)).toEqual(
        Array(2).fill(`2 rounds, ${2 * FEW_CONFORMERS} tried: the last brought no new conformer within 5 kcal/mol of the lowest`),
      );
    } finally {
      search.roleDraws = was;
    }
  });

  it("is refused at once, in its card's words, where it is run with a window that is no number - its search taking draws: nothing asked, nothing set aside", async () => {
    const search = PLUGINS.find((p) => p.id === "sketchkit") as unknown as { roleDraws: readonly string[] };
    const was = search.roleDraws;
    search.roleDraws = ["conformers"];
    try {
      const { step, st } = await searched(undefined, [], "methanol", false, undefined, { within: Number.NaN });
      // (none asked, none made, none run through to its Failed exit: the step itself refused, saying what it needs - never that they could not be made in 3D)
      expect(asked).toHaveLength(0);
      expect(st().molecules3d.filter((m) => m.conformerSet)).toHaveLength(0);
      expect(st().sets.filter((b) => b.made?.step === step.id).flatMap((b) => b.members ?? [])).toHaveLength(0);
      expect(step.ran).toMatchObject({ ok: false, said: WITHIN_NEEDED });
    } finally {
      search.roleDraws = was;
    }
  });

  it("needs its window - its own, else Settings' - where its plugin's search takes draws; not where it takes none, nor for a number of the chemist's own", () => {
    const needed = { sought: "needed", count: 200, within: Number.NaN, first: 0, most: 5000 };
    expect(roundsNeed("conformers", true, needed)).toBe(WITHIN_NEEDED);
    expect(roundsNeed("conformers", true, { ...needed, within: 2.5 })).toBeUndefined();
    expect(roundsNeed("conformers", false, needed)).toBeUndefined();
    expect(roundsNeed("conformers", true, { ...needed, sought: "fixed" })).toBeUndefined();
    expect(roundsNeed("optimise", true, needed)).toBeUndefined();
  });

  it("keeps the key a run was known by when Meno had no window for new conformers to start from, so that a saved step that is done stays done", async () => {
    // (each step as a file of then holds it, no window of its own where none was given, and its key as it was made then: of a number of
    //  the chemist's own, and of molecules in 3D, each asked once, a run needed no window - of the rest nothing has changed at all)
    const search = PLUGINS.find((p) => p.id === "sketchkit") as unknown as { roleDraws: readonly string[] };
    const was = search.roleDraws;
    const asSaved = (step: WorkflowStep): WorkflowStep => ({ ...step, options: Object.fromEntries(Object.entries(step.options ?? {}).filter(([o, v]) => o !== "within" || v !== 5)) });
    try {
      for (const [draws, own, key] of [
        [true, { sought: "fixed", count: 6 }, "jtr14v"],
        [false, { sought: "fixed", count: 6 }, "8vya4f"],
        [false, { sought: "needed" }, "1qwlv74"],
        [true, { sought: "needed", within: 3 }, "lz2y6y"],
      ] as const) {
        search.roleDraws = draws ? ["conformers"] : [];
        const { step, st } = await searched(undefined, [], "methanol", false, undefined, own);
        const saved = asSaved(step);
        expect(step.ran?.ok).toBe(true);
        expect(inputKey(st(), saved, "sketchkit"), JSON.stringify(own)).toBe(key);
        expect(stateOf(st(), { ...saved, ran: { ...step.ran!, input: key } }, "sketchkit")).toBe("done");
        // (a window the chemist typed is another key than none, and than another window)
        if (draws) expect(new Set([key, ...[2, 5].map((within) => inputKey(st(), { ...saved, options: { ...saved.options, within } }, "sketchkit"))]).size).toBe(3);
      }
      search.roleDraws = ["conformers"];
      const doc = createWorkspaceDocument();
      doc.edit("beside", (d) => addMolecule3d(d, { name: "a", at: { x: -394, y: 0 }, atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.2, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 3 }] }));
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const set = store.getState().addSet({ x0: -500, y0: -50, x1: -10, y1: 50 });
      const id = store.getState().addStep("conformers", "sketchkit", 0, 0);
      store.getState().connect({ set }, id);
      const solid = asSaved(doc.getState().steps!.find((s) => s.id === id)!);
      expect([searchesSolids(doc.getState(), solid), stepValues(solid).within]).toEqual([true, 5]);
      expect(inputKey(doc.getState(), solid, "sketchkit")).toBe("jod6vu");
      // (a window Settings gives is the chemist's: said, as it was)
      useAppSettings.setState((s) => ({ ...s, chemistry: { ...s.chemistry, within3d: 5 } }));
      expect(inputKey(doc.getState(), solid, "sketchkit")).not.toBe("jod6vu");
    } finally {
      search.roleDraws = was;
      useAppSettings.setState((s) => ({ ...s, chemistry: { valenceWarnings: s.chemistry.valenceWarnings } }));
    }
  });

  it("says, run as jobs on molecules in 3D, that it asks each once where it was asked for as many as each needs in rounds", () => {
    const needed = { sought: "needed", within: 3, first: 0, most: 5000 };
    expect(oneRoundAsJobs(true, true, needed)).toBe(ONE_ROUND_AS_JOBS);
    // (its window not given yet: rounds asked all the same)
    expect(oneRoundAsJobs(true, true, { ...needed, within: Number.NaN })).toBe(ONE_ROUND_AS_JOBS);
    expect(oneRoundAsJobs(true, true, { ...needed, sought: "fixed" })).toBeUndefined();
    expect(oneRoundAsJobs(true, false, needed)).toBeUndefined();
    expect(oneRoundAsJobs(false, true, needed)).toBeUndefined();
    // (a search not offered rounds: no window among its options)
    expect(oneRoundAsJobs(true, true, { sought: "needed", count: 50 })).toBeUndefined();
  });

  it("tries as many as each molecule needs, where the chemist asks for no number", async () => {
    useAppSettings.setState((s) => ({ ...s, chemistry: { valenceWarnings: s.chemistry.valenceWarnings } }));
    await searched();
    // (water, ethane and methanol: nothing in any of them turns - lib/chem/conformersSought)
    expect(asked.map((a) => a.count)).toEqual([FEW_CONFORMERS, FEW_CONFORMERS, FEW_CONFORMERS]);
  });

  it("leaves a step whose plugin declares options of its own for it as it was", () => {
    expect(optionsFor("conformers", "confsweep").map((o) => o.id)).not.toContain("seed");
    // (Render: Meno's own choices first, then the role's; the look choice offering the canvas's and those the plugin declares)
    const own = kindInfo("render").own ?? [];
    const given = optionsFor("render", "lumen");
    const ids = given.map((o) => o.id);
    expect(ids.filter((id) => own.some((o) => o.id === id))).toEqual(own.map((o) => o.id));
    const look = given.find((o) => o.id === "look") as unknown as { choices: { value: string }[] };
    expect(look.choices.map((c) => c.value).slice(0, 3)).toEqual(["meno", "glossy", "matte"]);
  });

  it("says the structures not made, one or several", () => {
    expect(notMade([3], 4)).toBe("structure 3 of 4 could not be made in 3D");
    expect(notMade([1, 2, 4], 5)).toBe("structures 1, 2 and 4 of 5 could not be made in 3D");
    expect(stereoOpen([2], 3)).toBe("structure 2 of 3 leaves stereo open: put Stereoisomers before Conformers");
    expect(stereoOpen([1, 3], 3)).toBe("structures 1 and 3 of 3 leave stereo open: put Stereoisomers before Conformers");
    expect(stereoFree([2], 3)).toBe("structure 2 of 3 made with its stereo free: no stereoisomer of it holds in 3D");
    expect(stereoFree([1, 2], 3)).toBe("structures 1 and 2 of 3 made with their stereo free: no stereoisomer of them holds in 3D");
    expect(bareLeft([2, 4], 5)).toBe("structures 2 and 4 of 5 left out: one atom alone has no 3D structure");
    expect(partsLeft(3, "Na+ and Cl\u2212", 0)).toBe("structure 3: its Na+ and Cl\u2212 left out");
    expect(partsLeft(1, undefined, 1)).toBe("structure 1: its 1 other part left out");
    expect(partsLeft(2, "Cl\u2212", 2)).toBe("structure 2: its Cl\u2212 and 2 other parts left out");
  });
});

describe("the stereo a structure leaves open, counted once each", () => {
  it("says an allene's cumulated bonds, named among its double bonds too, as one axis - never as double bonds and axes both", () => {
    // (penta-2,3-diene, CC=C=CC: bonds 1 and 2 double, cumulated, both named among the bonds left open - one run)
    expect(openWhy(stereoOpenOf({ atoms: [], bonds: [1, 2], cumulated: [[1, 2]] }))).toBe("1 axis not specified: put Stereoisomers before Conformers");
  });

  it("says a cumulene of three as one double bond, two allenes apart as two axes, and a plain double bond beside them as one", () => {
    expect(openWhy(stereoOpenOf({ atoms: [], bonds: [1, 2, 3], cumulated: [[1, 2, 3]] }))).toBe("1 double bond not specified: put Stereoisomers before Conformers");
    expect(openWhy(stereoOpenOf({ atoms: [3], bonds: [1, 2, 6, 7, 11], cumulated: [[1, 2], [6, 7]] }))).toBe("1 stereocentre, 1 double bond and 2 axes not specified: put Stereoisomers before Conformers");
  });

  it("says the record of an allene drawn without its axis as one axis open", async () => {
    worker.open = "allene";
    worker.openAs = { atoms: [], bonds: [0, 1], isomers: 1 };
    const { step, st } = await searched(undefined, [], "allene");
    const failed = st().sets.find((b) => b.made?.step === step.id && b.made.exit === "failed")!;
    expect((failed.members ?? []).map((m) => ("structure" in m ? m.record?.status : null))).toContainEqual({ failed: "1 axis not specified: put Stereoisomers before Conformers" });
  });
});

describe("a structure drawn with its metal on one face of a ring, in the step", () => {
  beforeEach(() => {
    asked.length = 0;
    Object.assign(worker, { taken: 0, noneOfMethanol: false, noneWithS: false, holds: false, stopped: [], open: "", openAs: {}, gives: null });
  });

  const drawnWithEdge = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, styleOf(createWorkspaceDocument().getState().style))) as Model;
  /** The step run on `m`, the plugin giving conformers with these hands: the hand of each it put in, and what is said. */
  const run = async (m: Model, hands: (1 | -1)[]) => {
    worker.gives = () => answerOf(m, hands.map((h, k) => frameOf(m, [h], k)));
    const doc = createWorkspaceDocument();
    doc.edit("draw", (d) => ({ ...d, model: m, nextId: 1000 }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const xs = m.atoms.map((a) => a.x);
    const ys = m.atoms.map((a) => a.y);
    const set = st().addSet({ x0: Math.min(...xs) - 3, y0: Math.min(...ys) - 3, x1: Math.max(...xs) + 3, y1: Math.max(...ys) + 3 });
    const step = st().addStep("conformers", "sketchkit", 0, -80);
    st().connect({ set }, step);
    await st().runStep(step);
    // (each conformer on the page, its atoms in the drawing's order: a star is no atom)
    const heavy = m.atoms.flatMap((a, i) => (a.el === "*" ? [] : [i]));
    const frames = st().molecules3d.flatMap((x) => [x.atoms.flatMap((a) => [a.x, a.y, a.z]), ...(x.frames ?? [])]);
    const at = (xyz: readonly number[]) => m.atoms.flatMap((_, i) => (heavy.includes(i) ? xyz.slice(3 * heavy.indexOf(i), 3 * heavy.indexOf(i) + 3) : [0, 0, 0]));
    return { ran: st().steps.find((s) => s.id === step)!.ran!, hands: frames.map((f) => handsIn(m, at(f))[0]) };
  };

  it("gives conformers with the face drawn alone, for both hands, and says so of one it cannot", async () => {
    const one = await drawnWithEdge(pair("Fe", "@", "@@"));
    for (const m of [one, mirrored(one)]) {
      const { ran, hands } = await run(m, [-1, 1, -1]);
      expect(ran.ok).toBe(true);
      expect(hands).toEqual([1, 1, 1]);
    }
    const both = await drawnWithEdge(josiphos("@", "@"));
    expect((await run(both, [-1, 1, -1])).hands).toEqual([1]);
    const none = await run(both, [-1, -1]);
    expect(none.hands).toEqual([]);
    expect(none.ran.said).toMatch(/structure 1 of 1 could not be made in 3D$/);
  }, measured(1_900));
});

describe("a structure drawn with a stereocentre, in the step", () => {
  beforeEach(() => {
    asked.length = 0;
    Object.assign(worker, { taken: 0, noneOfMethanol: false, noneWithS: false, holds: false, stopped: [], open: "", openAs: {}, gives: null });
  });

  it("the conformers a search gives of its mirror image are set aside, and how many is said with how the rest were made", async () => {
    // (2-butanol, its O on a wedge)
    const m = withoutStereoOpen(await structureFromSmiles("CC[C@H](C)O", styleOf(createWorkspaceDocument().getState().style))) as Model;
    const none = { centres: [], doubles: [] };
    const lifted = (z: number) => m.atoms.flatMap((a) => [a.x, a.y, a.el === "O" ? z : 0]);
    const [right, wrong] = hasConfiguration({ frames: [lifted(1)] }, m, none) ? [1, -1] : [-1, 1];
    worker.gives = () => answerOf(m, [right, wrong, right * 1.2, wrong * 1.2].map(lifted));
    const doc = createWorkspaceDocument();
    doc.edit("draw", (d) => ({ ...d, model: m, nextId: 1000 }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const xs = m.atoms.map((a) => a.x);
    const ys = m.atoms.map((a) => a.y);
    const set = st().addSet({ x0: Math.min(...xs) - 3, y0: Math.min(...ys) - 3, x1: Math.max(...xs) + 3, y1: Math.max(...ys) + 3 });
    const step = st().addStep("conformers", "sketchkit", 0, -80);
    st().connect({ set }, step);
    await st().runStep(step);
    const frames = st().molecules3d.flatMap((x) => (x.frames?.length ? x.frames : [x.atoms.flatMap((a) => [a.x, a.y, a.z])]));
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.every((f) => hasConfiguration({ frames: [f] }, m, none))).toBe(true);
    expect(st().molecules3d.flatMap((x) => (x.made?.how ?? []).filter((h) => h.label === "Stereo").map((h) => h.text))).toContain("2 of 4 came out as another stereoisomer: set aside");
  });
});
