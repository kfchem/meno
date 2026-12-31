import { programEntries } from "../workflow/programs";
import { jobStateSaid } from "../utils/texts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STOPPED_ALONE, type Job, type JobAsk } from "../../../../lib/jobs";
import { skeletonWhy } from "../../../../lib/chem/skeleton";

/** The jobs, as the test has them: each one's record, its log and its files; and what was asked. */
const jobs = new Map<string, Job & { log: string; files: Record<string, string> }>();
/** Where set, how long a job's log takes to read, in ms: a log read late. */
const logDelay = new Map<string, number>();
const asked = { started: [] as JobAsk[], stopped: [] as string[], stoppedAlone: [] as string[], removed: [] as string[] };
let next = 1;
/** A file's text, as the test has it, that stands for one too large to read. */
const TOO_LARGE = "(too large)";
/** Where set, what each job's start waits on once its folder is made - a step's jobs started one by one, as the runner does. */
let holdStart: Promise<void> | null = null;
const idOf = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** What a job gave, as one digest - of its log and files, as the test has them: 64 hex digits, as the runner's. */
function digestOf(id: string): string {
  const j = jobs.get(id)!;
  let h = 7;
  for (const c of JSON.stringify([j.log, Object.entries(j.files).sort()])) h = (h * 31 + c.charCodeAt(0)) | 0;
  return (h >>> 0).toString(16).padStart(64, "0");
}
/** Each program installed separately as it is now (its stamp), by where it is; one not there cannot be told. */
const stamps: Record<string, string> = {};
/** The computer's physical cores, as a test has them: as many as its cores, unless it says. */
const physicalCores = vi.hoisted(() => ({ n: 8 }));

vi.mock("../../../../lib/jobs", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/jobs")>()),
  startJob: async (ask: JobAsk) => {
    asked.started.push(ask);
    const id = idOf(next++);
    jobs.set(id, { id, plugin: ask.plugin, program: ask.program, state: "waiting", created: Date.now(), log: "", files: {}, ...(ask.key ? { key: ask.key } : {}) });
    if (holdStart) await holdStart;
    return id;
  },
  listJobs: async () => [...jobs.values()],
  jobOf: async (id: string) => jobs.get(id)!,
  readJobLog: async (id: string, from: number) => {
    const wait = logDelay.get(id);
    if (wait) await new Promise((go) => setTimeout(go, wait));
    const log = jobs.get(id)?.log ?? "";
    return { text: log.slice(from), next: log.length };
  },
  jobFiles: async (id: string) => Object.keys(jobs.get(id)?.files ?? {}),
  jobDigest: async (id: string) => digestOf(id),
  programStamp: async (path: string) => {
    if (!stamps[path]) throw `${path}: not there`;
    return stamps[path];
  },
  readJobFile: async (id: string, name: string) => {
    const text = jobs.get(id)!.files[name];
    if (text === TOO_LARGE) throw `${name} is too large to read: 300 MB, past 256 MB`;
    return text;
  },
  stopJob: async (id: string) => void asked.stopped.push(id),
  stopJobAlone: async (id: string) => void asked.stoppedAlone.push(id),
  removeJob: async (id: string) => void asked.removed.push(id),
  jobFolder: async (id: string) => `/jobs/${id}`,
  // (a computer of 8 cores and 32 GB: jobs may use 24 GB of it, Settings unsaid - its physical cores as a test has them)
  computerResources: async () => ({ cores: 8, physical: physicalCores.n, memory: 32 * 1024 }),
}));

/** The files a job made that Meno reads itself, as the test has them: a render's pictures, by where they are. */
const madeFiles = new Map<string, Uint8Array>();
vi.mock("@tauri-apps/plugin-fs", async (actual) => ({
  ...(await actual<typeof import("@tauri-apps/plugin-fs")>()),
  readFile: async (path: string) => madeFiles.get(path) ?? new Uint8Array(),
}));
vi.mock("@tauri-apps/api/path", async (actual) => ({
  ...(await actual<typeof import("@tauri-apps/api/path")>()),
  join: async (...parts: string[]) => parts.join("/"),
}));

/** A PNG's signature, its header for `w` by `h`, and its end: what Meno takes to be a picture, `seed` making each its own. */
function png(w: number, h: number, seed = 0): Uint8Array {
  const be = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...be(w), ...be(h), 8, 6, 0, 0, 0, seed, 0, 0, 0, 0, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0]);
}

/** The Tightbind plugin's worker, as the test has it: what it prepared and read back, and what it was asked. */
const worker = {
  prepare: vi.fn(async (step: string, entries: unknown[]) => ({
    jobs: entries.map((_, i) => ({
      entries: [i],
      program: "tightbind",
      args: step === "optimise" ? ["input.xyz", "--opt", "normal"] : ["input.xyz", "--method", "tb2"],
      files: [{ name: "input.xyz", text: "3\n\n" }],
      reads: ["tbopt.log"],
    })),
  })),
  run: vi.fn(async (_step: string, entries: unknown[]) => ({ kept: entries.length > 1 ? [0] : [] })),
  collect: vi.fn(async (_step: string, entries: { atoms: { el: string; x: number; y: number; z: number }[]; restraints?: { kind: string; atoms: number[] }[] }[], _o: unknown, files: Record<string, string>, _log: string, ended: string) =>
    ended !== "done"
      ? { why: "Some atoms are very close" }
      : {
          outputs: entries.map((e) => ({
            schema: 1,
            program: "tightbind",
            version: "1.0.0",
            method: "TB-2",
            atoms: e.atoms.map((a) => a.el),
            // (each atom moved a little - but those its restraints fix, where it was given some: held, as a program asked to holds them)
            frames: [e.atoms.flatMap((a) => [a.x, a.y, a.z]), e.atoms.flatMap((a, i) => [a.x, a.y + ((e.restraints ?? []).some((r) => r.kind === "fixed" && r.atoms.includes(i)) ? 0 : 0.01), a.z])],
            energies: [-5.0703, Number(files["tbopt.log"])],
            optimised: true,
          })),
        },
  ),
};
/** Where the programs installed separately are, as the test has them; and what Meno's readers read, as the test has it. */
const installedAt: Record<string, string | null> = {};
vi.mock("../../../../lib/plugins/installed", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/plugins/installed")>()),
  lookFor: vi.fn(async (_plugin: string, name: string) => installedAt[name] ?? null),
}));
const readOutput = vi.fn(async (_name: string, _text: string, _kind: { id: string }, _sha: string) => ({
  output: {
    schema: 1,
    program: "Quanta",
    version: "6.1.0",
    method: "M1",
    atoms: ["O", "H", "H"],
    frames: [[0, 0, 0, 0, 0.76, 0.59, 0, -0.76, 0.59]],
    energies: [-76.4],
  },
  readers: ["manyread 2.0"],
}));
vi.mock("../../../../lib/calc/read", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/calc/read")>()),
  readOutput: (...args: Parameters<typeof readOutput>) => readOutput(...args),
}));
vi.mock("../../../../lib/calc/workers", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/calc/workers")>()),
  pluginClient: async () => worker,
}));
/** What the plugin that perceives configurations was asked, MOL blocks each time; it answers each a centre, keyed by its molecule (by how long its block is: conformers of one molecule are one stereoisomer here). */
const configured: string[][] = [];
vi.mock("../../../../lib/roles/worker", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/roles/worker")>()),
  rolePlugin: (role: string) => (role === "configurations" ? { id: "sketchkit", version: "0.1.7", name: "Sketchkit" } : undefined),
  pluginWorker: async () => ({
    request: async (_op: string, args: { molblocks: string[] }) => {
      configured.push(args.molblocks);
      return { molecules: args.molblocks.map((b) => ({ elements: [{ kind: "centre", atoms: [0], specified: true }], key: `k${b.split("\n").length}` })) };
    },
  }),
}));
/** Why the next outputs kept with the workspace fail to be, as the test has it: none, kept as Meno keeps them. */
const keepFails: string[] = [];
vi.mock("../../../../lib/calc/asks", async (actual) => {
  const real = await actual<typeof import("../../../../lib/calc/asks")>();
  return {
    ...real,
    rememberOutput: async (...args: Parameters<typeof real.rememberOutput>) => {
      const why = keepFails.shift();
      if (why) throw new Error(why);
      return real.rememberOutput(...args);
    },
  };
});

import type { Molecule3D, WorkflowStep } from "./types";
import { connectStoreToDocument, createEditorStore } from ".";
import { useReaders } from "../../../../lib/calc/workers";
import { PLUGINS } from "../../../../lib/calc/catalog";
import type { Option } from "../../../../lib/options";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { useInstalled } from "../../../../lib/plugins/installed";
import { createWorkspaceDocument, addMolecule3d, type WorkspaceDocument } from "../document";
import { readWorkflow } from "../workflow/saved";
import { jobsToKeep } from "../workflow/keptJobs";
import { menoFileBytes, readMenoFile } from "../../../../lib/doc/menoFile";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { calcLine } from "../../../../lib/calc/output";
import { heldOutput } from "../../../../lib/calc/asks";
import { registerKinds } from "../../../../lib/io/kinds";
import { MANIFESTS, knownNow } from "../../../../lib/plugins/known";
import { canWire, resultOf, stateOf } from "../workflow/flow";
import { MOST_PAIRS } from "../workflow/pairs";
import { asksHydrogens, waitingAt } from "../workflow/asked";
import { byOf, optionsFor, setName } from "../workflow/doers";
import { CARD_W } from "../workflow/look";
import { RESTRAINTS_INPUT } from "../workflow/kinds";
import { holdTable } from "../workflow/model";
import { restraintRowsIn, restraintsTable } from "../../../../lib/steps/restraints";
import { resultsFrom } from "../workflow/earlierRuns";
import { canStop } from "../workflow/leaves";
import { runViews } from "../workflow/runViews";
import { countOf, entryOfSet, setEntries, setMembers, setMolecules } from "../workflow/entries";
import { countSaid } from "../workflow/entriesMade";
import { forgetStereo } from "../workflow/configurations";
import { heldFile } from "../../../../test/keptFilesHeld";
import { BONDS_CHANGED } from "../../../../lib/chem/bondsChanged";
import { ZWITTERION } from "../../../../lib/chem/bondsChanged.fixtures";
import { bondsChangedMarks } from "../utils/completeness";
import { appsFiles } from "../../../../test/appsFiles";
import "../parts/all";

await appsFiles();

// (the plugins Meno carries, added: the kinds their outputs are read as registered)
registerKinds(MANIFESTS);

/** A page with water in a set, wired into a step that optimises it, done by Tightbind. */
function editor() {
  const doc = createWorkspaceDocument();
  doc.edit("water", (d) =>
    addMolecule3d(d, {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0, y: 0.76, z: 0.59 },
        { el: "H", x: 0, y: -0.76, z: 0.59 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      at: { x: 0, y: 0 },
    }),
  );
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const set = st().addSet({ x0: -3, y0: -3, x1: 3, y1: 3 });
  const step = st().addStep("optimise", "tightbind", 10, 0);
  st().connect({ set }, step);
  doc.markSaved();
  return { doc, st, step, store };
}

const settle = () => new Promise((go) => setTimeout(go, 0));

/** The page of `editor`, with `n` waters in its set: `n` entries, a job each. */
function waters(n: number) {
  const made = editor();
  for (let i = 1; i < n; i++) made.doc.edit("water", (d) => addMolecule3d(d, { ...d.molecules3d![0], at: { x: i % 2 ? 1 : -1, y: 1 } }));
  return made;
}

/** A job of the test's ended: done with what it wrote, or as `state` says. */
const end = (n: number, state: Job["state"] = "done", more: Partial<Job & { files: Record<string, string>; log: string }> = {}) =>
  Object.assign(jobs.get(idOf(n))!, { state, started: 1000, ended: 2000, ...(state === "done" ? { files: { "tbopt.log": "-5.0705" } } : {}), ...more });

describe("a step that runs a plugin's program", () => {
  beforeEach(() => {
    jobs.clear();
    next = 1;
    asked.started = [];
    asked.stopped = [];
    asked.stoppedAlone = [];
    asked.removed = [];
    keepFails.length = 0;
    worker.prepare.mockClear();
    worker.collect.mockClear();
    useReaders.setState({ state: { tightbind: "added" }, problem: {} });
  });

  it("runs a job for its entry, apart from Meno - kept with the page, no step to undo - and brings its results in as one", async () => {
    const { doc, st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    // prepared by the plugin with what came in, its job started - with the cores it takes
    expect(worker.prepare).toHaveBeenCalledWith("optimise", [expect.objectContaining({ charge: 0, multiplicity: 1 })], { method: "tb2", solvent: "none", level: "normal" }, expect.any(Number), {});
    expect(asked.started).toEqual([expect.objectContaining({ plugin: "tightbind", program: "tightbind", args: ["input.xyz", "--opt", "normal"], cores: expect.any(Number) })]);
    const running = st().steps.find((s) => s.id === step)!.running!;
    expect(running.jobs).toEqual([{ id: idOf(1), entries: [0], reads: ["tbopt.log"], key: expect.stringMatching(/^[0-9a-f]{64}$/) }]);
    // (to be saved - and read back, so that a workspace opened again picks it up - but nothing to undo)
    expect(doc.history()).toMatchObject({ dirty: true, undoLabel: "add wire" });
    expect(readWorkflow({ sets: st().sets, steps: st().steps, wires: st().wires })?.steps[0].running).toEqual(running);

    // its job running: the card says so, and what its log says last
    Object.assign(jobs.get(idOf(1))!, { state: "running", started: Date.now(), log: "cycle 1\n   cycle 2  \n" });
    await st().lookAtJobs();
    expect(st().jobsSeen[idOf(1)]).toMatchObject({ state: "running", line: "cycle 2" });

    // done: read back by the plugin, and brought in
    Object.assign(jobs.get(idOf(1))!, { state: "done", ended: Date.now() + 12_000, files: { "tbopt.log": "-5.0705" } });
    await st().lookAtJobs();
    await ran;
    const after = st().steps.find((s) => s.id === step)!;
    expect(after.running).toBeUndefined();
    expect(after.ran).toMatchObject({ ok: true, jobs: [idOf(1)], said: expect.stringContaining("−5.070500 Eh") });
    const made = st().sets.find((b) => b.made?.step === step)!;
    expect(made.made).toEqual({ step, exit: "out", holds: "molecules" });
    // the molecule optimised: its path as its frames, ending at it, shown at its end; what the calculation was
    const m = st().molecules3d[1];
    expect(m).toMatchObject({ path: true, energies: [-5.0703, -5.0705], calc: { program: "tightbind", method: "TB-2", optimised: true } });
    expect(m.frames).toHaveLength(1);
    expect(st().frames3d[m.id]).toBe(1);
    // its results one step to undo: undone, the run stays over
    expect(doc.history().undoLabel).toBe("add results");
    doc.undo();
    expect(st().molecules3d).toHaveLength(1);
    expect(st().steps.find((s) => s.id === step)!.running).toBeUndefined();
  });

  it("says on what any program made what of its bonding changed, its bonds as they were given - kept by a step that moves no atom, worked out again by one that does", async () => {
    useReaders.setState({ state: { tightbind: "added", quanta: "added", confsweep: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    const page = (kind: "optimise" | "conformers", by: string) => {
      const doc = createWorkspaceDocument();
      doc.edit("glycine", (d) => addMolecule3d(d, { atoms: ZWITTERION.atoms.map((a) => ({ ...a })), bonds: ZWITTERION.bonds.map((b) => ({ ...b })), at: { x: 0, y: 0 } }));
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const st = () => store.getState();
      const set = st().addSet({ x0: -3, y0: -3, x1: 3, y1: 3 });
      const step = st().addStep(kind, by, 10, 0);
      st().connect({ set }, step);
      return { doc, st, step };
    };
    const { els: atoms, given, after } = ZWITTERION;
    const gave = (frames: number[][], energies: number[]) => ({ schema: 1, program: "tightbind", method: "TB-2", atoms, frames, energies, optimised: true });
    const outOf = (st: ReturnType<typeof page>["st"], step: number) => st().sets.find((b) => b.made?.step === step && b.made.exit === "out")!;
    const run = async (st: ReturnType<typeof page>["st"], step: number, n?: number) => {
      const ran = st().runStep(step);
      await settle();
      await settle();
      if (n) end(n, "done", { files: { "tbopt.log": "-5.0705" }, log: "an output" });
      await st().lookAtJobs();
      await ran;
      return setMolecules(st(), outOf(st, step))[0];
    };
    // (its plugin's own reading of an optimisation: its path, its end the entry)
    const one = page("optimise", "tightbind");
    worker.collect.mockImplementationOnce(async () => ({ outputs: [gave([given, after], [-1, -2])] }) as never);
    const optimised = await run(one.st, one.step, 1);
    expect(optimised.properties?.map((p) => p[BONDS_CHANGED]?.value)).toEqual([undefined, "H moved from N to O"]);
    expect(optimised.bonds).toEqual(ZWITTERION.bonds);
    expect(bondsChangedMarks(optimised)).toEqual(["H moved from N to O"]);
    // (saved and opened)
    expect(bondsChangedMarks(readWorkspace(workspaceText(one.st()))!.drawn.molecules3d![1])).toEqual(["H moved from N to O"]);
    // (an energy at that geometry: said still; optimised on, back at the N: said no more)
    const energy = one.st().addStep("energy", "tightbind", 20, 0);
    one.st().connect({ set: outOf(one.st, one.step).id }, energy);
    worker.collect.mockImplementationOnce(async () => ({ outputs: [gave([after], [-2])] }) as never);
    expect(bondsChangedMarks(await run(one.st, energy, 2))).toEqual(["H moved from N to O"]);
    const again = one.st().addStep("optimise", "tightbind", 30, 0);
    one.st().connect({ set: outOf(one.st, energy).id }, again);
    worker.collect.mockImplementationOnce(async () => ({ outputs: [gave([after, given], [-2, -3])] }) as never);
    // (its job as the first's was, to the letter, in this test: not run again, but read again)
    const home = await run(one.st, again);
    expect([bondsChangedMarks(home), home.properties?.some((p) => BONDS_CHANGED in p) ?? false]).toEqual([[], false]);
    // (another program's output, which Meno reads)
    const two = page("optimise", "quanta");
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# OPT\n" }], reads: [] }] }) as never);
    worker.collect.mockImplementationOnce(async () => ({ read: [{ kind: "quanta", log: true, name: "glycine.out" }] }) as never);
    readOutput.mockImplementationOnce(async () => ({ output: { ...gave([given, after], [-1, -2]), program: "Quanta", version: "4.1" }, readers: ["manyread 2.0"] }));
    expect(bondsChangedMarks(await run(two.st, two.step, 3))).toEqual(["H moved from N to O"]);
    // (a search's conformers, the second changed)
    const three = page("conformers", "confsweep");
    worker.collect.mockImplementationOnce(async () => ({ outputs: [gave([given, after, given], [-3, -2, -1])] }) as never);
    expect(bondsChangedMarks(await run(three.st, three.step, 4))).toEqual(["Conformer 2: H moved from N to O"]);
  });

  it("passes a lone atom through as it came where its plugin's program takes none - never sent, said on its line and on it - and sends one where it takes one", async () => {
    useReaders.setState({ state: { tightbind: "added", confsweep: "added" }, problem: {} });
    // (water and a sodium ion, the ion of a salt drawn as ions, in one set)
    const page = (kind: "optimise" | "conformers", by: string, water = true) => {
      const made = editor();
      if (!water) made.doc.edit("ion", (d) => ({ ...d, molecules3d: [] }));
      made.doc.edit("ion", (d) => addMolecule3d(d, { atoms: [{ el: "Na", x: 0.5, y: 0.5, z: 0, charge: 1 }], bonds: [], at: { x: 1, y: 1 } }));
      const step = made.st().addStep(kind, by, 20, 0);
      made.st().connect({ set: made.st().sets[0].id }, step);
      return { ...made, step };
    };
    const ion = (st: () => ReturnType<ReturnType<typeof editor>["st"]>, step: number) =>
      setMembers(st(), st().sets.find((b) => b.made?.step === step && b.made.exit === "out")!)
        .molecules.map((id) => st().molecules3d.find((m) => m.id === id)!)
        .find((m) => m.atoms.length === 1)!;

    // Confsweep's Optimise: the water sent, the ion not - where it was, no energy, no calculation, said so
    {
      const { st, step } = page("optimise", "confsweep");
      const ran = st().runStep(step);
      await settle();
      await settle();
      expect(worker.prepare).toHaveBeenCalledWith("optimise", [expect.objectContaining({ atoms: [expect.objectContaining({ el: "O" }), expect.anything(), expect.anything()] })], expect.anything(), expect.any(Number), {});
      const running = st().steps.find((s) => s.id === step)!.running!;
      expect(running.passed).toHaveLength(1);
      // (kept with the workspace: opened again, the ion still comes in when the job ends)
      expect(readWorkflow({ sets: st().sets, steps: st().steps, wires: st().wires })?.steps.find((s) => s.id === step)!.running).toEqual(running);
      end(1);
      await st().lookAtJobs();
      await ran;
      const after = st().steps.find((s) => s.id === step)!;
      expect(after.ran).toMatchObject({ ok: true, said: expect.stringContaining("one atom: nothing to optimise, no energy") });
      const na = ion(st, step);
      expect(na.atoms[0]).toMatchObject({ el: "Na", x: 0.5, y: 0.5, z: 0 });
      expect(na.energies).toBeUndefined();
      expect(na.calc).toBeUndefined();
      expect(na.made?.how).toEqual([{ label: "Optimise", text: "one atom: nothing to optimise, no energy" }]);
    }
    worker.prepare.mockClear();
    jobs.clear();
    asked.started = [];
    next = 1;

    // the ion alone: nothing asked of its plugin, no job - its only conformer, at once
    {
      const { st, step } = page("conformers", "confsweep", false);
      await st().runStep(step);
      expect(worker.prepare).not.toHaveBeenCalled();
      expect(asked.started).toEqual([]);
      const after = st().steps.find((s) => s.id === step)!;
      expect(after.running).toBeUndefined();
      expect(after.ran).toMatchObject({ ok: true, said: expect.stringContaining("one atom: its only conformer") });
      expect(ion(st, step).made?.how).toEqual([{ label: "Conformers", text: "one atom: its only conformer" }]);
    }

    // Tightbind's Optimise, whose program takes one: the ion sent with the water, as before
    {
      const { st, step } = page("optimise", "tightbind");
      const ran = st().runStep(step);
      await settle();
      await settle();
      const sent = worker.prepare.mock.lastCall![1] as { atoms: { el: string }[] }[];
      expect(sent.map((e) => e.atoms.length).sort()).toEqual([1, 3]);
      expect(st().steps.find((s) => s.id === step)!.running!.passed).toBeUndefined();
      for (const j of [...jobs.keys()]) Object.assign(jobs.get(j)!, { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" } });
      await st().lookAtJobs();
      await ran;
    }
  });

  it("holds the atoms fixed a Restraints table wired in makes for each molecule - matched on its ID, sent with them, said on what it made - and refuses rows its plugin does not hold, naming them", async () => {
    // (water tagged, given its restraints by Restraints as a table, the tagged water optimised by Tightbind - whose optimisation can
    //  hold atoms fixed - with the table wired into its Restraints input)
    const page = async (restraints: Record<string, unknown>) => {
      const made = editor();
      const t = made.st().addStep("tag", "meno", 3, 0);
      made.st().updateStep(t, { options: { name: "start" } });
      made.st().connect({ set: made.st().sets[0].id }, t);
      await made.st().runStep(t);
      const tagged = made.st().sets.find((b) => b.made?.step === t && b.made.exit === "out")!.id;
      const r = made.st().addStep("restraints", "meno", 5, 0);
      made.st().updateStep(r, { options: { on: "start", coordination: false, ...restraints } });
      made.st().connect({ set: tagged }, r);
      await made.st().runStep(r);
      const table = made.st().sets.find((b) => b.made?.step === r && b.made.exit === "out")!;
      expect(table.made?.holds).toBe("table");
      const step = made.st().addStep("optimise", "tightbind", 20, 0);
      made.st().connect({ set: tagged }, step);
      made.st().connect({ set: table.id }, step, RESTRAINTS_INPUT.id);
      return { ...made, step };
    };
    {
      const { st, step } = await page({ fixed: "1, 3" });
      const ran = st().runStep(step);
      await settle();
      await settle();
      const [sent] = worker.prepare.mock.lastCall![1] as { restraints?: { kind: string; atoms: number[] }[] }[];
      expect(sent.restraints).toEqual([{ kind: "fixed", atoms: [0, 2] }]);
      expect((worker.prepare.mock.lastCall as unknown as unknown[])[2]).toMatchObject({ hold: "fixed" });
      end(1);
      await st().lookAtJobs();
      await ran;
      const out = setMembers(st(), st().sets.find((b) => b.made?.step === step && b.made.exit === "out")!).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
      expect(out).toHaveLength(1);
      expect(out[0].calc?.held).toEqual([0, 2]);
    }
    worker.prepare.mockClear();
    jobs.clear();
    next = 1;
    {
      const { st, step } = await page({ fixed: "1", distances: "2-3" });
      await st().runStep(step);
      expect(worker.prepare).not.toHaveBeenCalled();
      expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: expect.stringContaining("plugin holds a distance only exactly, not by a strength: distance 2-3") });
    }
  });

  it("inside a Repeat, carries the rows each molecule was held with on what it made, in its numbering: its next pass holds them again (found in review)", async () => {
    // (water tagged, a Restraints table fixing atoms 1 and 3 by its ID, and a minimisation with restraints by Sketchkit holding them -
    //  made into a Repeat of one pass by Repeat these steps, the table's wire kept from outside, what it makes wired to Done)
    useReaders.setState({ state: { tightbind: "added", sketchkit: "added" }, problem: {} });
    const made = editor();
    const st = made.st;
    const t = st().addStep("tag", "meno", 3, 0);
    st().updateStep(t, { options: { name: "start" } });
    st().connect({ set: st().sets[0].id }, t);
    await st().runStep(t);
    const tagged = st().sets.find((b) => b.made?.step === t && b.made.exit === "out")!.id;
    const r0 = st().addStep("restraints", "meno", 5, 0);
    st().updateStep(r0, { options: { on: "start", coordination: false, fixed: "1, 3" } });
    st().connect({ set: tagged }, r0);
    await st().runStep(r0);
    const table = st().sets.find((b) => b.made?.step === r0 && b.made.exit === "out")!;
    const step = st().addStep("minimise", "sketchkit", 2000, 0);
    st().connect({ set: tagged }, step);
    st().connect({ set: table.id }, step, RESTRAINTS_INPUT.id);
    const r = st().repeatSteps([step]) as number;
    expect(typeof r).toBe("number");
    st().updateStep(r, { options: { repeat: "times", times: 1 } });
    st().connect({ set: st().sets.find((b) => b.made?.step === step && b.made.exit === "out")!.id }, r, "done");
    const ran = st().runStep(r);
    for (let i = 0; i < 6 && !worker.prepare.mock.calls.length; i++) await settle();
    const [sent] = worker.prepare.mock.lastCall![1] as { restraints?: { kind: string; atoms: number[] }[] }[];
    expect(sent.restraints).toEqual([{ kind: "fixed", atoms: [0, 2] }]);
    end(1);
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === r)!.ran).toMatchObject({ ok: true, said: "1 pass · 1 done" });
    const out = setMolecules(st(), st().sets.find((b) => b.made?.step === r && b.made.exit === "reached")!);
    expect(out).toHaveLength(1);
    expect(out[0].properties?.[0]?.restraints?.value).toMatchObject({ restraints: [{ kind: "fixed", atoms: [0, 2] }], numbering: expect.any(String) });
  });

  it("a minimisation stays with who it was put down as - a plugin's the plugin's, Meno's Meno's - saved, opened and run again; the plugin not there, its step says so and Meno does not take it", async () => {
    useReaders.setState({ state: { sketchkit: "added" }, problem: {} });
    const made = editor();
    const water = made.st().sets[0].id;
    const [theirs, own] = (["sketchkit", "meno"] as const).map((by, i) => {
      const id = made.st().addStep("minimise", by, 2000, 40 * i);
      made.st().connect({ set: water }, id);
      return id;
    });
    type St = typeof made.st;
    const ranOf = (st: St, id: number) => st().steps.find((s) => s.id === id)!.ran;
    const program = (st: St, id: number) => setMolecules(st(), st().sets.find((b) => b.made?.step === id && b.made.exit === "out")!).map((m) => m.calc?.program);
    /** Both run: the plugin asked for its own step alone, its job the `n`th, and Meno's done with no job. */
    const both = async (st: St, n: number) => {
      worker.prepare.mockClear();
      const running = st().runStep(theirs);
      for (let i = 0; i < 20 && asked.started.length < n; i++) await settle();
      end(n);
      await st().lookAtJobs();
      await running;
      await st().runStep(own);
      expect(worker.prepare).toHaveBeenCalledTimes(1);
      expect(asked.started).toHaveLength(n);
      expect([program(st, theirs), program(st, own)]).toEqual([["tightbind"], ["Meno"]]);
    };
    const opened = (from: St): St => {
      const doc = createWorkspaceDocument();
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      store.getState().openWorkspace(readWorkspace(readMenoFile(menoFileBytes(workspaceText(from()), [])).workspace)!, true);
      return () => store.getState();
    };
    await both(made.st, 1);
    const again = opened(made.st);
    expect(again().steps.filter((s) => s.kind === "minimise").map((s) => [s.id, s.by])).toEqual([[theirs, "sketchkit"], [own, "meno"]]);
    // (as saved, before anything runs: what each made, and by whom)
    expect([program(again, theirs), program(again, own)]).toEqual([["tightbind"], ["Meno"]]);
    // (on another computer, say: the job it has not there, so that it is run and not taken from it)
    jobs.clear();
    await both(again, 2);
    // the plugin not there: its results stand, and run again it says what it needs
    const alone = opened(again);
    const known = MANIFESTS;
    knownNow(known.filter((m) => m.id !== "sketchkit"), new Map(), new Map());
    try {
      worker.prepare.mockClear();
      await alone().runStep(theirs);
      expect(ranOf(alone, theirs)).toMatchObject({ ok: false, said: "Sketchkit is not added: add it in Settings, Plugins" });
      expect(worker.prepare).not.toHaveBeenCalled();
      expect(alone().steps.find((s) => s.id === theirs)!.by).toBe("sketchkit");
      expect(program(alone, theirs)).toEqual(["tightbind"]);
      await alone().runStep(own);
      expect(ranOf(alone, own)).toMatchObject({ ok: true });
      expect(program(alone, own)).toEqual(["Meno"]);
    } finally {
      knownNow(known, new Map(), new Map());
    }
  });

  it("holds a distance exactly where its plugin says it can - its molecule no stationary point after - and fails one whose distance ended off its value", async () => {
    // (water tagged, given a Restraints table, its row then made one holding O-H exactly - as a table read from a file
    //  says one - and optimised by Tightbind, whose optimisation holds a distance exactly; the test's program moves every
    //  atom alike, so O-H ends where it began)
    const exactly = async (value: number) => {
      const made = editor();
      const t = made.st().addStep("tag", "meno", 3, 0);
      made.st().updateStep(t, { options: { name: "start" } });
      made.st().connect({ set: made.st().sets[0].id }, t);
      await made.st().runStep(t);
      const tagged = made.st().sets.find((b) => b.made?.step === t && b.made.exit === "out")!.id;
      const r = made.st().addStep("restraints", "meno", 5, 0);
      made.st().updateStep(r, { options: { on: "start", coordination: false, fixed: "1" } });
      made.st().connect({ set: tagged }, r);
      await made.st().runStep(r);
      const table = made.st().sets.find((b) => b.made?.step === r && b.made.exit === "out")!;
      const read = restraintRowsIn(table.table!);
      if ("why" in read) throw new Error(read.why);
      const row = { ...read.rows[0], restraint: { kind: "distance" as const, atoms: [0, 1], value, exact: true as const } };
      made.doc.amend((x) => holdTable(x, table.id, restraintsTable([row])));
      const step = made.st().addStep("optimise", "tightbind", 20, 0);
      made.st().connect({ set: tagged }, step);
      made.st().connect({ set: table.id }, step, RESTRAINTS_INPUT.id);
      const ran = made.st().runStep(step);
      await settle();
      await settle();
      const [sent] = worker.prepare.mock.lastCall![1] as { restraints?: unknown[] }[];
      expect(sent.restraints).toEqual([{ kind: "distance", atoms: [0, 1], value, exact: true }]);
      end(1);
      await made.st().lookAtJobs();
      await ran;
      worker.prepare.mockClear();
      jobs.clear();
      next = 1;
      return { st: made.st, step };
    };
    const oh = Math.hypot(0.76, 0.59);
    {
      const { st, step } = await exactly(oh);
      const out = setMembers(st(), st().sets.find((b) => b.made?.step === step && b.made.exit === "out")!).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
      expect(out).toHaveLength(1);
      // (the record on its last frame: the frames before it its way there)
      const converged = out[0].converged ?? [];
      expect(converged[converged.length - 1]).toMatchObject({ how: "optimisation with restraints held", rows: [{ kind: "distance", atoms: [0, 1], value: oh, exact: true }] });
    }
    {
      const { st, step } = await exactly(1.0);
      const failed = setMembers(st(), st().sets.find((b) => b.made?.step === step && b.made.exit === "failed")!).molecules;
      expect(failed).toHaveLength(1);
      expect(st().steps.find((s) => s.id === step)!.ran?.said).toContain(`Distance 1-2 ended at ${oh.toFixed(5)} \u00c5, held at 1 \u00c5`);
    }
  });

  it("gives a conformer search the restraints wired in for each molecule - refused, in words, where its plugin says it holds none", async () => {
    const made = editor();
    const t = made.st().addStep("tag", "meno", 3, 0);
    made.st().updateStep(t, { options: { name: "start" } });
    made.st().connect({ set: made.st().sets[0].id }, t);
    await made.st().runStep(t);
    const tagged = made.st().sets.find((b) => b.made?.step === t && b.made.exit === "out")!.id;
    const r = made.st().addStep("restraints", "meno", 5, 0);
    made.st().updateStep(r, { options: { on: "start", coordination: false, distances: "2-3" } });
    made.st().connect({ set: tagged }, r);
    await made.st().runStep(r);
    const c = made.st().addStep("conformers", "confsweep", 20, 0);
    made.st().connect({ set: tagged }, c);
    made.st().connect({ set: made.st().sets.find((b) => b.made?.step === r && b.made.exit === "out")!.id }, c, RESTRAINTS_INPUT.id);
    await made.st().runStep(c);
    expect(worker.prepare).not.toHaveBeenCalled();
    expect(made.st().steps.find((s) => s.id === c)!.ran).toMatchObject({ ok: false, said: expect.stringContaining("The Confsweep plugin holds no distances: distance 2-3") });
  });

  it("gives an optimisation to a saddle point the restraints wired into its fourth input for each guess - refused, in words, where its plugin holds none of their kind", async () => {
    useReaders.setState({ state: { quanta: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    // (water tagged, given its restraints by Restraints as a table; the tagged water the guess Quanta - which holds atoms fixed - optimises)
    const page = async (restraints: Record<string, unknown>) => {
      const made = editor();
      const t = made.st().addStep("tag", "meno", 3, 0);
      made.st().updateStep(t, { options: { name: "start" } });
      made.st().connect({ set: made.st().sets[0].id }, t);
      await made.st().runStep(t);
      const tagged = made.st().sets.find((b) => b.made?.step === t && b.made.exit === "out")!.id;
      const r = made.st().addStep("restraints", "meno", 5, 0);
      made.st().updateStep(r, { options: { on: "start", coordination: false, ...restraints } });
      made.st().connect({ set: tagged }, r);
      await made.st().runStep(r);
      const step = made.st().addStep("saddle-point", "quanta", 20, 0);
      made.st().connect({ set: tagged }, step, "guesses");
      made.st().connect({ set: made.st().sets.find((b) => b.made?.step === r && b.made.exit === "out")!.id }, step, RESTRAINTS_INPUT.id);
      return { ...made, step };
    };
    {
      const { st, step } = await page({ fixed: "1, 3" });
      worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# SADDLE\n" }], reads: [] }] }) as never);
      const ran = st().runStep(step);
      await settle();
      await settle();
      const sent = worker.prepare.mock.lastCall as unknown as unknown[];
      expect(sent[0]).toBe("saddle-point");
      expect((sent[1] as { restraints?: { kind: string; atoms: number[] }[] }[])[0].restraints).toEqual([{ kind: "fixed", atoms: [0, 2] }]);
      expect(sent[2]).toMatchObject({ hold: "fixed" });
      Object.assign(jobs.get(idOf(1))!, { state: "failed", started: 1000, ended: 2000, files: {} });
      await st().lookAtJobs();
      await ran;
    }
    worker.prepare.mockClear();
    jobs.clear();
    next = 1;
    {
      const { st, step } = await page({ fixed: "1", distances: "2-3" });
      await st().runStep(step);
      expect(worker.prepare).not.toHaveBeenCalled();
      expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: expect.stringContaining("plugin holds no distances: distance 2-3") });
    }
  });

  it("refuses a step of a page saved holding its atoms fixed, until a table of them is wired in", async () => {
    const { st, step } = editor();
    st().updateStep(step, { options: { hold: "fixed" } });
    await st().runStep(step);
    expect(worker.prepare).not.toHaveBeenCalled();
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: "It was saved holding its atoms fixed (Hold its restraints): wire a Restraints table of them into Restraints" });
  });

  it("ends on what came in when it started - its wire undone while it runs - and is changed once its results are in", async () => {
    const { doc, st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    // (its wire undone while its job runs: nothing comes into it now)
    expect(doc.history().undoLabel).toBe("add wire");
    doc.undo();
    expect(st().wires).toHaveLength(0);
    end(1);
    await st().lookAtJobs();
    await ran;
    const after = st().steps.find((s) => s.id === step)!;
    expect(after.ran).toMatchObject({ ok: true, said: expect.stringContaining("\u22125.070500 Eh") });
    expect(st().sets.find((b) => b.made?.step === step)?.made).toEqual({ step, exit: "out", holds: "molecules" });
    expect(st().molecules3d[1]).toMatchObject({ energies: [-5.0703, -5.0705] });
    expect(stateOf(doc.getState(), after, byOf(after))).toBe("changed");
  });

  it("reads how far its job is, and what it says last, from whole lines - a line read in part waits for the rest", async () => {
    const { st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    const job = jobs.get(idOf(1))!;
    // ("progress 12/240" read as far as "progress 12/24": not taken for how far it is)
    Object.assign(job, { state: "running", started: Date.now(), log: "cycle 1\nprogress 3/240\nprogress 12/24" });
    await st().lookAtJobs();
    expect(st().jobsSeen[idOf(1)]).toMatchObject({ line: "cycle 1", progress: { done: 3, total: 240 } });
    job.log += "0\ncycle 2\n";
    await st().lookAtJobs();
    expect(st().jobsSeen[idOf(1)]).toMatchObject({ line: "cycle 2", progress: { done: 12, total: 240 } });
    Object.assign(job, { state: "done", ended: Date.now() + 1000, files: { "tbopt.log": "-5.0705" } });
    await st().lookAtJobs();
    await ran;
  });

  it("saved while its job runs and opened again, picks the job up where it is - and brings its results in once it is done", async () => {
    const { st, step } = editor();
    void st().runStep(step);
    await settle();
    await settle();
    expect(st().steps.find((s) => s.id === step)!.running).toBeDefined();
    // (saved as the app saves it, then opened in a tab of its own as the app opens one - the first one gone)
    const saved = readWorkspace(workspaceText(st()));
    if (!saved) throw new Error("the workspace did not read back");
    const doc2 = createWorkspaceDocument();
    const store2 = createEditorStore(doc2);
    connectStoreToDocument(store2, doc2);
    store2.getState().openWorkspace(saved, true);
    const st2 = () => store2.getState();
    expect(st2().steps.find((s) => s.id === step)!.running?.jobs.map((j) => j.id)).toEqual([idOf(1)]);
    // (the job still running: seen so, nothing brought in yet)
    Object.assign(jobs.get(idOf(1))!, { state: "running", started: Date.now(), log: "cycle 3\n" });
    await st2().lookAtJobs();
    expect(st2().jobsSeen[idOf(1)]).toMatchObject({ state: "running" });
    expect(st2().sets.find((b) => b.made?.step === step)?.made?.holds).toBeUndefined();
    // (done while the workspace was open again: read back and brought in, as if it had never been closed)
    Object.assign(jobs.get(idOf(1))!, { state: "done", ended: Date.now() + 5000, files: { "tbopt.log": "-5.0705" } });
    await st2().lookAtJobs();
    await settle();
    const after = st2().steps.find((s) => s.id === step)!;
    expect(after.running).toBeUndefined();
    expect(after.ran).toMatchObject({ ok: true, jobs: [idOf(1)] });
    expect(st2().sets.find((b) => b.made?.step === step)?.made).toEqual({ step, exit: "out", holds: "molecules" });
  });

  it("saved while its job runs and opened again only once it has gone - its folder cleared - says so, and brings nothing in", async () => {
    const { st, step } = editor();
    void st().runStep(step);
    await settle();
    await settle();
    const saved = readWorkspace(workspaceText(st()))!;
    jobs.delete(idOf(1));
    const doc2 = createWorkspaceDocument();
    const store2 = createEditorStore(doc2);
    connectStoreToDocument(store2, doc2);
    store2.getState().openWorkspace(saved, true);
    await store2.getState().lookAtJobs();
    await settle();
    const after = store2.getState().steps.find((s) => s.id === step)!;
    expect(after.running).toBeUndefined();
    expect(after.ran).toMatchObject({ ok: false });
    expect(store2.getState().sets.find((b) => b.made?.step === step)?.made?.holds).toBeUndefined();
  });

  it("given an empty set, starts nothing and says so - for each kind of step a plugin does", async () => {
    const { st } = editor();
    const empty = st().addSet({ x0: 40, y0: -3, x1: 46, y1: 3 });
    for (const [kind, by] of [["optimise", "tightbind"], ["energy", "tightbind"], ["frequencies", "tightbind"], ["conformers", "confsweep"]] as const) {
      useReaders.setState({ state: { tightbind: "added", confsweep: "added" }, problem: {} });
      const step = st().addStep(kind, by, 60, 0);
      st().connect({ set: empty }, step);
      await st().runStep(step);
      expect(asked.started).toEqual([]);
      expect(st().steps.find((s) => s.id === step)!.ran, kind).toMatchObject({ ok: false });
      expect(st().steps.find((s) => s.id === step)!.running, kind).toBeUndefined();
    }
  });

  it("gives a program running as processes one to each physical core, however many cores Settings gives - a program of threads all of them", async () => {
    useReaders.setState({ state: { quanta: "added", tightbind: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    // (a computer running two threads on each of its 4 physical cores - whatever computer the test runs on: the cores
    //  the webview tells, too - and Settings giving each job all 8)
    physicalCores.n = 4;
    Object.defineProperty(globalThis.navigator, "hardwareConcurrency", { value: 8, configurable: true });
    const calculations = useAppSettings.getState().calculations;
    useAppSettings.setState({ calculations: { ...calculations, cores: 8 } });
    try {
      worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# SP\n" }], reads: [] }] }) as never);
      const { st } = editor();
      const qm = st().addStep("energy", "quanta", 10, 10);
      st().connect({ set: st().sets[0].id }, qm);
      void st().runStep(qm);
      await settle();
      await settle();
      // (Quanta, whose manifest says it runs as processes: 4 - written so in its input, and its job counted so)
      expect((worker.prepare.mock.calls[worker.prepare.mock.calls.length - 1] as unknown[])[3]).toBe(4);
      expect(asked.started[asked.started.length - 1]).toMatchObject({ program: "quanta", cores: 4 });
      // (Tightbind, of threads: all 8)
      const tb = st().addStep("optimise", "tightbind", 10, 30);
      st().connect({ set: st().sets[0].id }, tb);
      void st().runStep(tb);
      await settle();
      await settle();
      expect((worker.prepare.mock.calls[worker.prepare.mock.calls.length - 1] as unknown[])[3]).toBe(8);
    } finally {
      physicalCores.n = 8;
      delete (globalThis.navigator as { hardwareConcurrency?: number }).hardwareConcurrency;
      useAppSettings.setState({ calculations });
    }
  });

  it("runs a job on the fewer cores its plugin says it takes - Quanta with no MPI, one - and says why once, on the step's line", async () => {
    useReaders.setState({ state: { quanta: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    const calculations = useAppSettings.getState().calculations;
    useAppSettings.setState({ calculations: { ...calculations, cores: 8 } });
    try {
      const NO_MPI = "run on one core: no MPI on this computer";
      const one = { program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# SP\n" }], reads: [], cores: 1 };
      worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], ...one }], note: NO_MPI }) as never);
      worker.collect.mockImplementationOnce(async () => ({ read: [{ kind: "quanta", log: true, name: "water.out" }] }) as never);
      const { st } = editor();
      const step = st().addStep("energy", "quanta", 10, 10);
      st().connect({ set: st().sets[0].id }, step);
      const ran = st().runStep(step);
      await settle();
      await settle();
      // (its plugin told where Quanta was found: its jobs' PATH begins with that folder, where it looks for MPI's launcher)
      expect((worker.prepare.mock.calls[worker.prepare.mock.calls.length - 1] as unknown[])[4]).toEqual({ quanta: "/Applications/quanta_4/quanta" });
      // (Settings give each job 8: this one is asked for, and counted by the queue, at 1)
      expect(asked.started[asked.started.length - 1]).toMatchObject({ program: "quanta", cores: 1 });
      Object.assign(jobs.get(idOf(asked.started.length))!, { state: "done", started: 1000, ended: 61_000, log: "Quanta's output" });
      await st().lookAtJobs();
      await ran;
      const said = st().steps.find((s) => s.id === step)!.ran!.said!;
      expect(said.split(NO_MPI).length - 1).toBe(1);
    } finally {
      useAppSettings.setState({ calculations });
    }
  });

  it("runs a program installed separately where it was found - and has Meno's readers read what it wrote", async () => {
    useReaders.setState({ state: { quanta: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# SP\n" }], reads: [] }] }) as never);
    worker.collect.mockImplementationOnce(async () => ({ read: [{ kind: "quanta", log: true, name: "water.out" }] }) as never);
    const { st } = editor();
    const step = st().addStep("energy", "quanta", 10, 10);
    st().connect({ set: st().sets[0].id }, step);
    const ran = st().runStep(step);
    await settle();
    await settle();
    // started with where it is
    expect(asked.started).toEqual([expect.objectContaining({ plugin: "quanta", program: "quanta", path: "/Applications/quanta_4/quanta" })]);
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 61_000, log: "Quanta's output" });
    await st().lookAtJobs();
    await ran;
    // what it printed read by Meno's readers, as an output opened is - Quanta's kind - and kept, by that kind
    expect(readOutput).toHaveBeenCalledWith("water.out", "Quanta's output", expect.objectContaining({ id: "quanta" }), expect.any(String));
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "1:00 · E −76.400000 Eh" });
    const m = st().molecules3d[st().molecules3d.length - 1];
    expect(m.calc).toMatchObject({ program: "Quanta", readers: ["manyread 2.0"], source: { name: "water.out", kind: "quanta" } });
  });

  it("asks for another plugin's program where its plugin's job needs it - the Tightbind plugin's tightbind, for Quanta's tight-binding methods - and, that plugin not added, starts nothing and says so - the plugin otherwise running as it does", async () => {
    installedAt.quanta = "/Applications/quanta_4/quanta";
    const needing = async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# TB2 OPT\n" }], reads: [], needs: ["tightbind"] }] }) as never;
    // (the Tightbind plugin not added: refused before any job is made)
    useReaders.setState({ state: { quanta: "added" }, problem: {} });
    worker.prepare.mockImplementationOnce(needing);
    const first = editor();
    const step = first.st().addStep("energy", "quanta", 10, 10);
    first.st().connect({ set: first.st().sets[0].id }, step);
    await first.st().runStep(step);
    expect(asked.started).toEqual([]);
    expect(first.st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: "Needs Tightbind, which is not added." });
    // (added: the job asks for it, by the plugin's id)
    useReaders.setState({ state: { quanta: "added", tightbind: "added" }, problem: {} });
    worker.prepare.mockImplementationOnce(needing);
    const again = editor();
    const next = again.st().addStep("energy", "quanta", 10, 10);
    again.st().connect({ set: again.st().sets[0].id }, next);
    void again.st().runStep(next);
    await settle();
    await settle();
    expect(asked.started).toEqual([expect.objectContaining({ plugin: "quanta", program: "quanta", needs: ["tightbind"] })]);
  });

  it("runs the programs installed beside it after it, and keeps the wavefunction it wrote with what was read - saved with the workspace", async () => {
    useReaders.setState({ state: { quanta: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    const then = [{ program: "quanta_molden", args: ["input", "-molden"] }];
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# SP\n" }], then, reads: ["input.molden.input"] }] }) as never);
    const wavefunction = { kind: "molden", file: "input.molden.input", name: "water.molden" };
    worker.collect.mockImplementationOnce(async () => ({ read: [{ kind: "quanta", log: true, name: "water.out", wavefunction }] }) as never);
    const { st } = editor();
    const step = st().addStep("energy", "quanta", 10, 10);
    st().connect({ set: st().sets[0].id }, step);
    const ran = st().runStep(step);
    await settle();
    await settle();
    expect(asked.started).toEqual([expect.objectContaining({ program: "quanta", then })]);
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 61_000, log: "Quanta's output", files: { "input.molden.input": "[Molden Format]\n" } });
    await st().lookAtJobs();
    await ran;
    const m = st().molecules3d[st().molecules3d.length - 1];
    expect(m.calc?.wavefunction).toMatchObject({ name: "water.molden", kind: "molden" });
    // (held, for a step after it to be given; and kept in the workspace's file)
    expect((await heldOutput(m.calc!.wavefunction!.sha256))?.text).toBe("[Molden Format]\n");
    const file = readMenoFile((await heldFile(st())).bytes);
    expect(file.files.map((f) => f.sha256)).toContain(m.calc!.wavefunction!.sha256);
  });

  it("keeps no wavefunction where the job wrote none", async () => {
    useReaders.setState({ state: { quanta: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# SP\n" }], reads: ["input.molden.input"] }] }) as never);
    worker.collect.mockImplementationOnce(async () => ({ read: [{ kind: "quanta", log: true, name: "water.out", wavefunction: { kind: "molden", file: "input.molden.input", name: "water.molden" } }] }) as never);
    const { st } = editor();
    const step = st().addStep("energy", "quanta", 10, 10);
    st().connect({ set: st().sets[0].id }, step);
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 2000, log: "Quanta's output" });
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true });
    expect(st().molecules3d[st().molecules3d.length - 1].calc?.wavefunction).toBeUndefined();
  });

  it("gives a program one of its files to read, and lays what it gave back turned over what went in - as that is turned", async () => {
    useReaders.setState({ state: { orbitron: "added" }, problem: {} });
    installedAt.orb26 = "/Applications/orb26/orb26";
    worker.prepare.mockImplementationOnce(
      async () => ({ jobs: [{ entries: [0], program: "orb26", args: [], files: [{ name: "input.orb", text: "# SP\n" }], stdin: "input.orb", reads: [] }] }) as never,
    );
    worker.collect.mockImplementationOnce(async () => ({ read: [{ kind: "orbitron", log: true, name: "water.log" }] }) as never);
    // (water as Orbitron gives it back: in its standard orientation - turned a half turn about z, and moved)
    readOutput.mockImplementationOnce(async () => ({
      output: { schema: 1, program: "Orbitron", version: "26.1", method: "M1", atoms: ["O", "H", "H"], frames: [[0.1, 0, 0, 0.1, -0.76, 0.59, 0.1, 0.76, 0.59]], energies: [-76.4] },
      readers: ["manyread 2.0"],
    }));
    const { st } = editor();
    const water = st().molecules3d[0].id;
    // (water turned on the page a quarter turn about x)
    const quarter: [number, number, number, number] = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    st().setTurn3d(water, quarter);
    const step = st().addStep("optimise", "orbitron", 10, 10);
    st().connect({ set: st().sets[0].id }, step);
    const ran = st().runStep(step);
    await settle();
    await settle();
    expect(asked.started).toEqual([expect.objectContaining({ program: "orb26", args: [], stdin: "input.orb" })]);
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 61_000, log: "Orbitron's output" });
    await st().lookAtJobs();
    await ran;
    const m = st().molecules3d[st().molecules3d.length - 1];
    // (its geometry as Orbitron gave it - shown turned back, then as the water that went in is)
    expect(m.atoms[1]).toMatchObject({ x: 0.1, y: -0.76 });
    const [x, y, z, w] = st().turns3d[m.id];
    const half: [number, number, number, number] = [0, 0, 1, 0];
    const want = [
      quarter[3] * half[0] + quarter[0] * half[3] + quarter[1] * half[2] - quarter[2] * half[1],
      quarter[3] * half[1] - quarter[0] * half[2] + quarter[1] * half[3] + quarter[2] * half[0],
      quarter[3] * half[2] + quarter[0] * half[1] - quarter[1] * half[0] + quarter[2] * half[3],
      quarter[3] * half[3] - quarter[0] * half[0] - quarter[1] * half[1] - quarter[2] * half[2],
    ];
    const sign = Math.sign(w * want[3] + x * want[0] + y * want[1] + z * want[2]);
    [x, y, z, w].forEach((v, i) => expect(v).toBeCloseTo(sign * want[i], 6));
  });

  it("keeps a single point's geometry as it went in, and turned as it is, though Orbitron gave it back in its own orientation", async () => {
    useReaders.setState({ state: { orbitron: "added" }, problem: {} });
    installedAt.orb26 = "/Applications/orb26/orb26";
    worker.prepare.mockImplementationOnce(
      async () => ({ jobs: [{ entries: [0], program: "orb26", args: [], files: [{ name: "input.orb", text: "# SP\n" }], stdin: "input.orb", reads: [] }] }) as never,
    );
    worker.collect.mockImplementationOnce(async () => ({ read: [{ kind: "orbitron", log: true, name: "water.log" }] }) as never);
    const { st } = editor();
    const water = st().molecules3d[0];
    // (water as Orbitron gives it back: in its standard orientation - turned a half turn about z, and moved)
    const turned = water.atoms.flatMap((a) => [0.1 - a.x, -a.y, a.z]);
    readOutput.mockImplementationOnce(async () => ({
      output: { schema: 1, program: "Orbitron", version: "26.1", method: "M1", atoms: ["O", "H", "H"], frames: [turned], energies: [-76.4] },
      readers: ["manyread 2.0"],
    }));
    const quarter: [number, number, number, number] = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    st().setTurn3d(water.id, quarter);
    const step = st().addStep("energy", "orbitron", 10, 10);
    st().connect({ set: st().sets[0].id }, step);
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 61_000, log: "Orbitron's output" });
    await st().lookAtJobs();
    await ran;
    const m = st().molecules3d[st().molecules3d.length - 1];
    expect(m.id).not.toBe(water.id);
    expect(m.energies).toEqual([-76.4]);
    expect(m.atoms.map((a) => [a.x, a.y, a.z])).toEqual(water.atoms.map((a) => [a.x, a.y, a.z]));
    st().turns3d[m.id].forEach((v, i) => expect(Math.abs(v)).toBeCloseTo(Math.abs(quarter[i]), 6));
  });

  it("run again, gives the conformers it gave before turned as a person turned them, its set as high as they stand; others as they are first seen", async () => {
    useReaders.setState({ state: { confsweep: "added" }, problem: {} });
    // (dicyanoacetylene, a rod some 6 A long with no hydrogen: two geometries of it, the last bent at its end by `bend`)
    const EL = ["N", "C", "C", "C", "C", "N"];
    const rod = (bend: number) => [0, 1.16, 2.53, 3.72, 5.09, 6.25].flatMap((x, i) => [x, i === 5 ? bend : 0, 0]);
    let bend = 0.2;
    const gives = async () => ({ outputs: [{ schema: 1, program: "Confsweep", version: "1.0.0", method: "TB-2", atoms: EL, frames: [rod(0.1), rod(bend)], energies: [-5.07, -5.069] }] });
    const doc = createWorkspaceDocument();
    doc.edit("rod", (d) =>
      addMolecule3d(d, { atoms: EL.map((el, i) => ({ el, x: rod(0)[3 * i], y: 0, z: 0 })), bonds: [3, 1, 3, 1, 3].map((order, i) => ({ a1: i, a2: i + 1, order })), at: { x: 0, y: 0 } }),
    );
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const step = st().addStep("conformers", "confsweep", 20, 0);
    st().connect({ set: st().addSet({ x0: -7, y0: -7, x1: 7, y1: 7 }) }, step);
    let jobNo = 0;
    const run = async () => {
      worker.collect.mockImplementationOnce(gives as never);
      const ran = st().runStep(step);
      await settle();
      await settle();
      // (asked just the same again, it starts no job: what the job before gave is read again)
      if (jobs.has(idOf(jobNo + 1))) {
        end(++jobNo);
        await st().lookAtJobs();
      }
      await ran;
      const set = resultOf(doc.getState(), step, "out")!;
      const [m] = setMolecules(st(), set);
      return { id: m.id, frames: m.frames, turn: st().turns3d[m.id], high: set.y1 - set.y0 };
    };
    const first = await run();
    expect(first.frames).toHaveLength(1);
    const standing: [number, number, number, number] = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
    st().setTurn3d(first.id, standing);
    // (once and again: theirs still)
    for (let k = 0; k < 2; k++) {
      const again = await run();
      expect(again.id).not.toBe(first.id);
      expect(again.turn).toEqual(standing);
      expect(again.high).toBeGreaterThan(first.high + 2);
    }
    // (another geometry: first seen as any new one)
    bend = 0.4;
    st().updateStep(step, { options: { ...st().steps[0].options, ewin: 3 } });
    const other = await run();
    expect(other.turn).not.toEqual(standing);
    expect(other.high).toBeLessThan(first.high + 1);
  });

  it("says where to locate a program installed separately that is found nowhere - and starts nothing", async () => {
    useReaders.setState({ state: { quanta: "added" }, problem: {} });
    installedAt.quanta = null;
    const { st } = editor();
    const step = st().addStep("energy", "quanta", 10, 10);
    st().connect({ set: st().sets[0].id }, step);
    await st().runStep(step);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: "Quanta is not found: locate it in Settings, Plugins" });
    expect(asked.started).toEqual([]);
  });

  it("says why a program installed separately found only too old will not do - and starts nothing", async () => {
    useReaders.setState({ state: { quanta: "added" }, problem: {} });
    installedAt.quanta = null;
    const why = "Meno needs Quanta 4.0 or later; this one is 3.0.4";
    useInstalled.setState({ chosen: { "quanta:quanta": { path: "/opt/quanta_3/quanta", version: "3.0.4", why } } });
    const { st } = editor();
    const step = st().addStep("energy", "quanta", 10, 10);
    st().connect({ set: st().sets[0].id }, step);
    await st().runStep(step);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: why });
    expect(asked.started).toEqual([]);
    useInstalled.setState({ chosen: {} });
  });

  it("starts its jobs once, however often Run is pressed before they have started", async () => {
    const { st, step } = editor();
    const a = st().runStep(step);
    const b = st().runStep(step);
    const c = st().runAll();
    await settle();
    await settle();
    expect(asked.started).toHaveLength(1);
    expect(st().steps.find((s) => s.id === step)!.running!.jobs.map((j) => j.id)).toEqual([idOf(1)]);
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" } });
    await st().lookAtJobs();
    await Promise.all([a, b, c]);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true });
  });

  it("asks which of several ends a start's path goes to: those wait, the rest run, and what was asked comes with their results", async () => {
    useReaders.setState({ state: { quanta: "added", tightbind: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    const job = { program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# TB2 PATH-SADDLE\n" }], reads: [] };
    for (let k = 0; k < 2; k++) worker.prepare.mockImplementationOnce(async (_kind: unknown, sent: unknown) => ({ jobs: (sent as unknown[]).map((_e, i) => ({ ...job, entries: [i] })) }) as never);
    const { doc, st } = editor();
    const calc = { readers: ["manyread 2.0"], program: "Quanta", method: "TB-2", optimised: true };
    // (starts of A and B; two ends of A and one of B)
    const water = (dy: number, species: string, x: number, y: number) => {
      const w = doc.getState().molecules3d![0];
      return { atoms: w.atoms.map((a, i) => (i === 1 ? { ...a, y: a.y + dy } : a)), bonds: w.bonds, calc, at: { x, y }, properties: [{ species: { value: species, unit: "none" as const, status: "computed" as const } }] };
    };
    const all = [water(0, "A", 0, 0), water(0.01, "B", 0, 6), water(0.3, "A", 20, 0), water(0.31, "A", 20, 6), water(0.32, "B", 20, 12)];
    doc.edit("starts and ends", (d) => all.reduce<WorkspaceDocument>((x, m) => addMolecule3d(x, m), { ...d, molecules3d: [] }));
    const [starts, ends] = [st().addSet({ x0: -3, y0: -3, x1: 3, y1: 9 }), st().addSet({ x0: 17, y0: -3, x1: 23, y1: 15 })];
    const step = st().addStep("path-search", "quanta", 40, 0);
    st().updateStep(step, { options: { pairs: "property", property: "species", several: "ask" } });
    st().connect({ set: starts }, step, "start");
    st().connect({ set: ends }, step, "end");
    const at = () => st().steps.find((x) => x.id === step)!;
    const ran = st().runStep(step);
    await settle();
    await settle();
    expect([asked.started.length, at().running?.asks?.waits]).toEqual([1, 1]);
    const file = JSON.parse(JSON.stringify({ sets: st().sets, steps: st().steps, wires: st().wires })) as unknown;
    expect(readWorkflow(file)!.steps.find((x) => x.id === step)!.running!.asks).toEqual(at().running!.asks);
    end(1, "failed");
    await st().lookAtJobs();
    await ran;
    // (the one that waits is in no exit, not failed: its question kept with the run)
    expect(at().ran!.said).toMatch(/ \u00b7 1 to answer$/);
    const [q] = at().ran!.asked!;
    expect([q.kind, q.said, q.choices.length]).toEqual(["match", "2 entries of End have its species, A", 2]);
    st().answerQuestions(step, [{ key: q.key, choice: q.choices[1] }]);
    void st().runStep(step);
    await settle();
    await settle();
    const sent = worker.prepare.mock.calls[worker.prepare.mock.calls.length - 1][1] as { end?: { atoms: { y: number }[] } }[];
    expect([sent.length, at().running?.asks?.waits]).toEqual([2, 0]);
    // (all of them waiting: nothing sent, nothing failed)
    const only = st().addStep("path-search", "quanta", 40, 40);
    st().updateStep(only, { options: { pairs: "property", property: "species", several: "ask" } });
    st().connect({ set: st().addSet({ x0: -3, y0: -3, x1: 3, y1: 3 }) }, only, "start");
    st().connect({ set: ends }, only, "end");
    await st().runStep(only);
    expect(st().steps.find((x) => x.id === only)!.ran).toMatchObject({ ok: true, said: "1 to answer", asked: [{ kind: "match" }] });
    // (set aside by its answer: done, and out of its second exit, that named so)
    st().answerQuestions(only, [{ key: st().steps.find((x) => x.id === only)!.ran!.asked![0].key, choice: "aside" }]);
    await st().runStep(only);
    expect(st().steps.find((x) => x.id === only)!.ran).toMatchObject({ ok: true, said: "1 set aside", aside: "all" });
    expect(setName(resultOf(st(), only, "failed")!, st().steps)).toBe("Set aside");
    // (and inside a Repeat it asks nothing, and says why)
    doc.edit("put in a Repeat", (d) => ({ ...d, steps: [...d.steps!, { id: 900, kind: "repeat", by: "meno", x: 40, y: 40, holds: [only] } as WorkflowStep] }));
    await st().runStep(only);
    expect(st().steps.find((x) => x.id === only)!.ran).toMatchObject({ ok: false, said: "Inside a Repeat it cannot ask: choose Set aside" });
    // (a saddle point's sides alike: asked about each apart, and inside a Repeat not at all)
    const saddle = st().addStep("saddle-point", "quanta", 40, 80);
    st().updateStep(saddle, { options: { pairs: "property", property: "species", several: "ask" } });
    st().connect({ set: st().addSet({ x0: -3, y0: -3, x1: 3, y1: 3 }) }, saddle, "guesses");
    for (const port of ["reactant", "product"]) st().connect({ set: ends }, saddle, port);
    const jobsBefore = worker.prepare.mock.calls.length;
    await st().runStep(saddle);
    expect(st().steps.find((x) => x.id === saddle)!.ran).toMatchObject({ ok: true, said: "1 to answer", asked: [{ kind: "match", said: "2 entries of Reactant side have its species, A" }, { kind: "match", said: "2 entries of Product side have its species, A" }] });
    doc.edit("put in a Repeat", (d) => ({ ...d, steps: d.steps!.map((x) => (x.id === 900 ? { ...x, holds: [saddle] } : x)) }));
    await st().runStep(saddle);
    const refused = st().steps.find((x) => x.id === saddle)!.ran!;
    expect([refused.ok, refused.said, refused.asked, worker.prepare.mock.calls.length]).toEqual([false, "Inside a Repeat it cannot ask: choose Set aside", undefined, jobsBefore]);
  });

  it("runs a path search on conformer sets, each conformer an entry - paired in order, a job each, each sent its end - and refuses each with each past its most pairs", async () => {
    useReaders.setState({ state: { quanta: "added", tightbind: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [0, 1].map((k) => ({ entries: [k], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# TB2 PATH-SADDLE\n" }], reads: [] })) }) as never);
    const { doc, st } = editor();
    const calc = { readers: ["manyread 2.0"], program: "Quanta", method: "TB-2", optimised: true };
    // (two conformer sets of water, each of two conformers optimised at one level: the starts, and their ends beside them)
    const conformers = (dy: number, k: number, at: { x: number; y: number }) => {
      const w = doc.getState().molecules3d![0];
      const xyz = (d: number) => w.atoms.flatMap((a, i) => [a.x, i === 1 ? a.y + d : a.y, a.z]);
      return { atoms: w.atoms, bonds: w.bonds, frames: Array.from({ length: k - 1 }, (_, j) => xyz(dy + 0.01 * (j + 1))), conformerSet: true as const, calc, at };
    };
    doc.edit("sets of conformers", (d) => addMolecule3d(addMolecule3d({ ...d, molecules3d: [] }, conformers(0, 2, { x: 0, y: 0 })), conformers(0.3, 2, { x: 20, y: 0 })));
    const starts = st().addSet({ x0: -3, y0: -3, x1: 3, y1: 3 });
    const ends = st().addSet({ x0: 17, y0: -3, x1: 23, y1: 3 });
    const step = st().addStep("path-search", "quanta", 40, 0);
    expect(st().connect({ set: starts }, step, "start")).toBe(true);
    expect(st().connect({ set: ends }, step, "end")).toBe(true);
    void st().runStep(step);
    await settle();
    await settle();
    const sent = worker.prepare.mock.calls[worker.prepare.mock.calls.length - 1];
    expect(sent[0]).toBe("path-search");
    // (each conformer of the starts paired with the end in its place: two pairs, each with its end)
    expect((sent[1] as { end?: { atoms: unknown[] } }[]).map((e) => e.end?.atoms.length)).toEqual([3, 3]);
    expect(asked.started).toHaveLength(2);
    // (each paired by its place - kept with it, and said on the step's line when it ends: never taken for a match)
    expect(st().steps.find((x) => x.id === step)!.running?.paired).toBe("paired in order, by place");

    // (each with each of 11 conformers and 10: 110 pairs, past the most - refused before any job, saying how many)
    const big = editor();
    big.doc.edit("sets of conformers", (d) => addMolecule3d(addMolecule3d({ ...d, molecules3d: [] }, { ...conformers(0, 11, { x: 0, y: 0 }) }), { ...conformers(0.3, 10, { x: 20, y: 0 }) }));
    const s2 = big.st().addSet({ x0: -3, y0: -3, x1: 3, y1: 3 });
    const e2 = big.st().addSet({ x0: 17, y0: -3, x1: 23, y1: 3 });
    const step2 = big.st().addStep("path-search", "quanta", 40, 0);
    big.st().updateStep(step2, { options: { pairs: "each" } });
    big.st().connect({ set: s2 }, step2, "start");
    big.st().connect({ set: e2 }, step2, "end");
    const before = asked.started.length;
    await big.st().runStep(step2);
    expect(big.st().steps.find((x) => x.id === step2)!.ran).toMatchObject({ ok: false, said: `Start holds 11 and End 10: each with each makes 110 pairs, and it makes at most ${MOST_PAIRS} - match them on a property instead, or raise At most` });
    expect(asked.started).toHaveLength(before);
  });

  it("runs a step of two inputs once each step before it is done, not after the first of them alone", async () => {
    const { st, step: a } = editor();
    // (two optimisations of the one set, each into Merge's inputs: the second's job ends last)
    const b = st().addStep("optimise", "tightbind", 10, 10);
    st().connect({ set: st().sets[0].id }, b);
    const merge = st().addStep("merge", "meno", 30, 0);
    expect(st().connect({ set: resultOf(st(), a)!.id }, merge, "first")).toBe(true);
    expect(st().connect({ set: resultOf(st(), b)!.id }, merge, "second")).toBe(true);
    const all = st().runAll();
    for (let k = 0; k < 4; k++) await settle();
    expect(asked.started).toHaveLength(2);
    const done = (n: number) => Object.assign(jobs.get(idOf(n))!, { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" } });
    done(1);
    await st().lookAtJobs();
    for (let k = 0; k < 4; k++) await settle();
    // (the first done, the second still running: Merge waits - never "the step before it failed")
    expect(st().steps.find((s) => s.id === merge)!.ran).toBeUndefined();
    done(2);
    await st().lookAtJobs();
    await all;
    expect(st().steps.find((s) => s.id === merge)!.ran).toMatchObject({ ok: true });
  });

  it("runs, of a step of two inputs, the side not done - never again the side done, nearer though it is: no job asked for anew", async () => {
    const { st, step: a } = editor();
    const ran = (id: number) => st().steps.find((s) => s.id === id)!.ran;
    // (the optimisation run, its job done)
    const first = st().runStep(a);
    for (let k = 0; k < 4; k++) await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" } });
    await st().lookAtJobs();
    await first;
    const done = ran(a);
    expect(done).toMatchObject({ ok: true });
    // (the other side: two Filters, neither run - the first further back than the optimisation - then Merge of both)
    const filter = (from: number, x: number) => {
      const f = st().addStep("filter", "meno", x, 20);
      st().updateStep(f, { options: { conditions: "number ≥ 1", match: "all" } });
      st().connect({ set: from }, f);
      return f;
    };
    const p = filter(st().sets[0].id, 10);
    const q = filter(resultOf(st(), p)!.id, 20);
    const merge = st().addStep("merge", "meno", 30, 0);
    expect(st().connect({ set: resultOf(st(), a)!.id }, merge, "first")).toBe(true);
    expect(st().connect({ set: resultOf(st(), q)!.id }, merge, "second")).toBe(true);
    await st().runAll();
    expect(asked.started).toHaveLength(1);
    expect(ran(a)).toBe(done);
    expect([p, q, merge].map((id) => ran(id)?.ok)).toEqual([true, true, true]);
  });

  it("ends a step a branch gave nothing this time ok, its exits empty, saying which input came empty - through rounds whose last holds none, to a Merge of what they gave and one of the rests with them", async () => {
    const { st, step: a } = editor();
    const exit = (id: number, e: string) => st().sets.find((s) => s.made?.step === id && s.made.exit === e)!.id;
    const ran = (id: number) => st().steps.find((s) => s.id === id)!.ran;
    const holds = (id: number, e: string) => st().sets.find((s) => s.id === exit(id, e))!.members?.length ?? 0;
    // (three rounds, each a Filter: the first two keep the water, the last none - every entry done with already)
    const round = (from: number, conditions: string, x: number) => {
      const f = st().addStep("filter", "meno", x, 0);
      st().updateStep(f, { options: { conditions, match: "all" } });
      st().connect({ set: from }, f);
      return f;
    };
    const r1 = round(resultOf(st(), a)!.id, "number \u2265 1", 30);
    const r2 = round(exit(r1, "out"), "number \u2265 1", 50);
    const r3 = round(exit(r2, "out"), "number \u2265 2", 70);
    // (the last round's own: a program's step, then a step of two inputs - nothing comes into either)
    const o3 = st().addStep("optimise", "tightbind", 90, 0);
    st().connect({ set: exit(r3, "out") }, o3);
    const t3 = st().addStep("compare-torsions", "meno", 110, 0);
    expect(st().connect({ set: exit(o3, "out") }, t3, "molecules")).toBe(true);
    expect(st().connect({ set: st().sets[0].id }, t3, "reference")).toBe(true);
    // (the Merge after the rounds - each round's empty out, the last's comparison and what came into it: nothing from either)
    const merge = st().addStep("merge", "meno", 130, 0);
    expect(st().connect({ set: exit(r3, "out") }, merge, "first")).toBe(true);
    expect(st().connect({ set: exit(t3, "out") }, merge, "second")).toBe(true);
    // (and the Merge of the rounds' rests - what the first round gave, not empty - with the last round's comparison, empty:
    //  Merge's own rule, the rests' entries, never ended at once)
    const rests = st().addStep("merge", "meno", 130, 20);
    expect(st().connect({ set: exit(r1, "out") }, rests, "first")).toBe(true);
    expect(st().connect({ set: exit(t3, "out") }, rests, "second")).toBe(true);
    const all = st().runAll();
    for (let k = 0; k < 4; k++) await settle();
    expect(asked.started).toHaveLength(1);
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" } });
    await st().lookAtJobs();
    await all;
    expect(ran(r3)).toMatchObject({ ok: true });
    expect(holds(r3, "out")).toBe(0);
    // (no job for it, no worker asked: ended ok at once)
    expect(asked.started).toHaveLength(1);
    expect(ran(o3)).toMatchObject({ ok: true, said: "Nothing came in" });
    expect(holds(o3, "out")).toBe(0);
    expect(ran(t3)).toMatchObject({ ok: true, said: "Nothing came into Molecules" });
    expect(holds(t3, "out")).toBe(0);
    expect(ran(merge)).toMatchObject({ ok: true, said: "Nothing came into First and Second" });
    expect(holds(merge, "out")).toBe(0);
    expect(ran(rests)).toMatchObject({ ok: true, said: expect.stringMatching(/ · nothing came from Second$/) });
    expect(holds(rests, "out")).toBe(1);
  });

  it("still fails a step whose empty input no step gave, or whose step before it failed", async () => {
    const { st } = editor();
    // (a set drawn round nothing, wired by hand)
    const empty = st().addSet({ x0: 50, y0: 50, x1: 56, y1: 56 });
    const o = st().addStep("optimise", "tightbind", 70, 50);
    st().connect({ set: empty }, o);
    await st().runStep(o);
    expect(st().steps.find((s) => s.id === o)!.ran).toMatchObject({ ok: false });
    expect(asked.started).toHaveLength(0);
  });

  it("runs a path search on pairs - each start with the end in its place - sending each its end, and a pair it cannot work out out of Failed, saying why", async () => {
    useReaders.setState({ state: { quanta: "added", tightbind: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# TB2 PATH-SADDLE VIB\n" }], reads: [] }] }) as never);
    const { doc, st } = editor();
    // (each an optimisation, converged, at one level: a path's ends must be - and a second set beside the first: water
    //  again, its hydrogens elsewhere - and a hydrogen molecule, another molecule)
    const calc = { readers: ["manyread 2.0"], program: "Quanta", method: "TB-2", optimised: true };
    doc.edit("ends", (d) => {
      // (the start carrying how an earlier pair was made: replaced by this path's, said on the line)
      const water = { ...d.molecules3d![0], calc, properties: [{ "path.paired": { value: "matched on an earlier tag", unit: "none" as const, status: "computed" as const } }] };
      const withWater = { ...d, molecules3d: [water, ...d.molecules3d!.slice(1)] };
      return addMolecule3d(addMolecule3d(withWater, { ...water, atoms: water.atoms.map((a, i) => (i === 1 ? { ...a, y: 0.9 } : a)), at: { x: 20, y: 0 } }), { atoms: [{ el: "H", x: 0, y: 0, z: 0 }, { el: "H", x: 0.74, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], calc, at: { x: 24, y: 0 } });
    });
    const ends = st().addSet({ x0: 17, y0: -3, x1: 27, y1: 3 });
    const starts = st().addSet({ x0: -3, y0: -3, x1: 3, y1: 6 });
    // (each with each: water onto water, and water onto the hydrogen molecule - which no path joins)
    const step = st().addStep("path-search", "quanta", 40, 0);
    st().updateStep(step, { options: { pairs: "each" } });
    st().connect({ set: starts }, step, "start");
    st().connect({ set: ends }, step, "end");
    const ran = st().runStep(step);
    await settle();
    await settle();
    const sent = worker.prepare.mock.calls[worker.prepare.mock.calls.length - 1];
    expect(sent[0]).toBe("path-search");
    // (only the pair that can be worked out sent, with its end beside it)
    expect((sent[1] as { end?: { atoms: unknown[] } }[]).map((e) => e.end?.atoms.length)).toEqual([3]);
    expect(asked.started).toEqual([expect.objectContaining({ plugin: "quanta", program: "quanta" })]);

    // (done: its path read back - two images, the point refined, the last - and brought in, shown at the point refined)
    const water = st().molecules3d[0];
    const at = water.atoms.flatMap((a) => [a.x, a.y, a.z]);
    const frames = [0, 0.1, 0.2, 0.3].map((dy) => at.map((v, i) => (i % 3 === 1 ? v + dy : v)));
    worker.collect.mockImplementationOnce(
      async () =>
        ({
          outputs: [
            { schema: 1, program: "Quanta", method: "TB-2", atoms: water.atoms.map((a) => a.el), frames, energies: [-5.07, -5.06, -5.05, -5.069], converged: [false, false, true, false] },
          ],
        }) as never,
    );
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 2000, files: {} });
    await st().lookAtJobs();
    await ran;
    const path = st().molecules3d.find((m) => m.entryFrames?.length)!;
    expect(path.entryFrames).toEqual([2]);
    expect(st().frames3d[path.id]).toBe(2);
    expect(st().steps.find((x) => x.id === step)!.ran?.said).toMatch(/ · the path\.paired a pair carried replaced$/);
    expect(path.properties?.[2]?.["path.paired"]?.value).toBe("each with each");
  });

  it("optimises guesses to saddle points - with their sides where both are wired, each paired as its options say; one side alone runs nothing", async () => {
    useReaders.setState({ state: { quanta: "added", tightbind: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    const { doc, st } = editor();
    // (water to guess from, water again on each side - its hydrogens elsewhere - and a hydrogen molecule among the reactant sides)
    doc.edit("sides", (d) => {
      const water = d.molecules3d![0];
      const moved = (dy: number, x: number) => ({ ...water, atoms: water.atoms.map((a, i) => (i === 1 ? { ...a, y: a.y + dy } : a)), at: { x, y: 0 } });
      return addMolecule3d(addMolecule3d(addMolecule3d(d, moved(0.2, 20)), { atoms: [{ el: "H", x: 0, y: 0, z: 0 }, { el: "H", x: 0.74, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 24, y: 0 } }), moved(-0.2, 40));
    });
    const guesses = st().addSet({ x0: -3, y0: -3, x1: 3, y1: 6 });
    const reactants = st().addSet({ x0: 17, y0: -3, x1: 27, y1: 3 });
    const products = st().addSet({ x0: 37, y0: -3, x1: 43, y1: 3 });
    const step = st().addStep("saddle-point", "quanta", 60, 0);
    st().connect({ set: guesses }, step, "guesses");
    // (one side alone: none of it runs, saying why)
    st().connect({ set: reactants }, step, "reactant");
    await st().runStep(step);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: "Reactant side is wired: wire Product side too, or neither" });
    // (both, each with each: the guess with each reactant side and the product side - the hydrogen molecule no side of it, out of Failed)
    st().connect({ set: products }, step, "product");
    st().updateStep(step, { options: { pairs: "each" } });
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# SADDLE\n" }], reads: [] }] }) as never);
    const ran = st().runStep(step);
    await settle();
    await settle();
    const sent = worker.prepare.mock.calls[worker.prepare.mock.calls.length - 1];
    expect(sent[0]).toBe("saddle-point");
    const given = sent[1] as { atoms: { y: number }[]; sides?: { reactant: { atoms: { y: number }[] }; product: { atoms: { y: number }[] } } }[];
    expect(given).toHaveLength(1);
    const water = st().molecules3d[0];
    expect([given[0].sides?.reactant.atoms[1].y, given[0].sides?.product.atoms[1].y].map((y) => Math.round((y! - water.atoms[1].y) * 10) / 10)).toEqual([0.2, -0.2]);
    Object.assign(jobs.get(idOf(1))!, { state: "failed", started: 1000, ended: 2000, files: {} });
    await st().lookAtJobs();
    await ran;
    const failed = st().steps.find((s) => s.id === step)!.ran;
    expect(failed?.said).toContain("not the same atoms in one numbering");
  });

  it("puts an optimisation that stopped under way out of Failed at the geometry it reached, from which a step after it starts afresh - saying so", async () => {
    useReaders.setState({ state: { quanta: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    const { st } = editor();
    const water = st().molecules3d[0];
    const at = water.atoms.flatMap((a) => [a.x, a.y, a.z]);
    const moved = (dy: number) => at.map((v, i) => (i === 4 ? v + dy : v));
    const step = st().addStep("optimise", "quanta", 10, 10);
    st().connect({ set: st().sets[0].id }, step);
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# OPT\n" }], reads: [] }] }) as never);
    // (its SCF failed at its third step: Quanta's words, and its output to read for where it got to)
    worker.collect.mockImplementationOnce(async () => ({ why: "Quanta stopped: its SCF did not converge", partial: [{ kind: "quanta", log: true, name: "water.out" }] }) as never);
    readOutput.mockImplementationOnce(async () => ({
      output: { schema: 1, program: "Quanta", version: "4.1", method: "M1", atoms: ["O", "H", "H"], frames: [moved(0.05), moved(0.1)], energies: [-76.40, -76.41] },
      readers: ["manyread 2.0"],
    }));
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 61_000, log: "GEOMETRY OPTIMIZATION CYCLE 3" });
    await st().lookAtJobs();
    await ran;
    const failedSet = st().sets.find((b) => b.made?.step === step && b.made.exit === "failed")!;
    const stopped = st().molecules3d.find((m) => m.failed?.some((f) => f))!;
    // (its way there as frames, from the geometry it came in with to the last it reached; no energy of it a result)
    expect(stopped.frames?.length).toBe(2);
    expect([stopped.atoms[1].y - water.atoms[1].y, stopped.energies]).toEqual([0, undefined]);
    expect(stopped.failed?.[stopped.failed.length - 1]?.why).toBe("Quanta stopped: its SCF did not converge");
    const [entry] = setEntries([stopped], "molecules");
    expect(entry.xyz[4] - at[4]).toBeCloseTo(0.1, 9);
    expect([entry.energy, entryOfSet(entry, "x").properties.failure?.value]).toEqual([undefined, "Quanta stopped: its SCF did not converge"]);
    // (an optimisation after it, from its Failed exit: started from where it stopped, nothing of it a result - and said)
    const again = st().addStep("optimise", "quanta", 40, 10);
    st().connect({ set: failedSet.id }, again);
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# OPT SLOWSCF\n" }], reads: [] }] }) as never);
    worker.collect.mockImplementationOnce(async () => ({ read: [{ kind: "quanta", log: true, name: "water.out" }] }) as never);
    readOutput.mockImplementationOnce(async () => ({
      output: { schema: 1, program: "Quanta", version: "4.1", method: "M1", atoms: ["O", "H", "H"], frames: [moved(0.1), moved(0.12)], energies: [-76.41, -76.42], optimised: true } as never,
      readers: ["manyread 2.0"],
    }));
    const calls = worker.prepare.mock.calls.length;
    const ran2 = st().runStep(again);
    for (let i = 0; i < 20 && worker.prepare.mock.calls.length === calls; i++) await settle();
    await settle();
    expect(worker.prepare.mock.calls.length).toBe(calls + 1);
    expect((worker.prepare.mock.calls[worker.prepare.mock.calls.length - 1][1] as { atoms: { y: number }[] }[])[0].atoms[1].y - water.atoms[1].y).toBeCloseTo(0.1, 6);
    Object.assign(jobs.get(idOf(2))!, { state: "done", started: 1000, ended: 31_000, log: "QUANTA FINISHED" });
    await st().lookAtJobs();
    await ran2;
    const said = st().steps.find((s) => s.id === again)!.ran;
    expect(said).toMatchObject({ ok: true });
    expect(said?.said).toContain("started from a failed run's geometry");
    const done = st().molecules3d[st().molecules3d.length - 1];
    expect([done.energies?.[done.energies.length - 1], done.failed?.some((f) => f) ?? false]).toEqual([-76.42, false]);
  });

  it("says it was stopped, and brings nothing in", async () => {
    const { st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    st().stopStep(step);
    expect(asked.stopped).toEqual([idOf(1)]);
    Object.assign(jobs.get(idOf(1))!, { state: "stopped", started: 1000, ended: 32_000 });
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, stopped: true, said: "Stopped after 0:31" });
    expect(st().molecules3d).toHaveLength(1);
  });

  it("stopped as it runs again, leaves what the run before gave where it is, and says whose it is", async () => {
    const { st, step } = editor();
    const stepNow = () => st().steps.find((s) => s.id === step)!;
    const run = async (end: object) => {
      const ran = st().runStep(step);
      for (let i = 0; i < 4; i++) await settle();
      Object.assign(jobs.get(stepNow().running!.jobs[0].id)!, end);
      await st().lookAtJobs();
      await ran;
    };
    await run({ state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" } });
    const first = stepNow().ran!;
    const stands = () => st().sets.filter((b) => b.made?.step === step).map((b) => setMolecules(st(), b).map((m) => m.energies));
    const had = stands();
    expect([first.ok, first.nothing, had[0].length, resultsFrom(st(), stepNow())]).toEqual([true, undefined, 1, undefined]);
    // (run again, its job another: not taken up again)
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "tightbind", args: ["input.xyz", "--opt", "tight"], files: [{ name: "input.xyz", text: "3\n\n" }], reads: ["tbopt.log"] }] }) as never);
    await run({ state: "stopped", started: 1000, ended: 32_000 });
    expect(stepNow().ran).toMatchObject({ ok: false, stopped: true, nothing: true });
    expect(stands()).toEqual(had);
    expect(stepNow().runs!.map((r) => [r.at, r.results?.molecules.map((m) => m.energies)])).toEqual([[first.at, had[0]]]);
    expect(resultsFrom(st(), stepNow())).toMatch(/^results from \d\d:\d\d(:\d\d)?$/);
  });

  it("says why where a file it wrote could not be read - never taking it for one written empty", async () => {
    const { st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": TOO_LARGE } });
    await st().lookAtJobs();
    await ran;
    expect(worker.collect).not.toHaveBeenCalled();
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: "tbopt.log is too large to read: 300 MB, past 256 MB" });
  });

  it("says why it failed, in the plugin's words", async () => {
    const { st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "failed", started: 1000, ended: 2000, code: 1 });
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: "Some atoms are very close" });
  });

  it("says a why the program broke over lines on one line, where its one structure failed", async () => {
    worker.collect.mockImplementationOnce((async () => ({ why: "Some atoms\nare  very close\n" })) as never);
    const { st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "failed", started: 1000, ended: 2000, code: 1 });
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: "Some atoms are very close" });
  });

  it("fails where its plugin read back a geometry it could not read - and holds up no other step, nor itself", async () => {
    const { st, step } = editor();
    const other = st().addStep("energy", "tightbind", 10, 20);
    st().connect({ set: st().sets[0].id }, other);
    const ran = st().runAll();
    for (let i = 0; i < 5; i++) await settle();
    const stepOf = (id: number) => st().steps.find((s) => s.id === id)!;
    const jobOf = (id: number) => jobs.get(stepOf(id).running!.jobs[0].id)!;
    // both jobs ended well; the first one's output read back with a frame given as null
    worker.collect.mockImplementationOnce(async () => ({ outputs: [{ schema: 1, atoms: ["O", "H", "H"], frames: [null, [0, 0, 0, 0, 0.76, 0.59, 0, -0.76, 0.59]] }] }) as never);
    Object.assign(jobOf(step), { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" } });
    Object.assign(jobOf(other), { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" } });
    // (looked at once a second, as Workflow2D does)
    for (let i = 0; i < 3; i++) await st().lookAtJobs();
    await ran;
    expect(stepOf(step).running).toBeUndefined();
    expect(stepOf(step).ran).toMatchObject({ ok: false, said: "It read back a geometry Meno cannot read" });
    expect(stepOf(other).running).toBeUndefined();
    expect(stepOf(other).ran).toMatchObject({ ok: true });
    // (each job read back once, not once a second)
    expect(worker.collect).toHaveBeenCalledTimes(2);
  });

  it("says what went wrong where its results cannot be brought in - and its run ends, its jobs looked at no more", async () => {
    const { st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    keepFails.push("The disk is full");
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" } });
    await st().lookAtJobs();
    await ran;
    const after = st().steps.find((s) => s.id === step)!;
    expect(after.running).toBeUndefined();
    expect(after.ran).toMatchObject({ ok: false, said: "Its results could not be brought in: The disk is full", jobs: [idOf(1)] });
    expect(st().molecules3d).toHaveLength(1);
    await st().lookAtJobs();
    expect(worker.collect).toHaveBeenCalledTimes(1);
  });

  it("shows its log in the column, rising out of its step - its step its body, kept with the workspace", async () => {
    const { st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "failed", started: 1000, ended: 2000, code: 1, log: "cycle 1\nfailed\n" });
    await st().lookAtJobs();
    await ran;
    await st().showStepLog(step);
    const log = st().texts.find((t) => t.name.endsWith("log"))!;
    expect(log).toMatchObject({ text: "cycle 1\nfailed\n", of: { step } });
    expect(log.at).toBeUndefined();
    expect(st()).toMatchObject({ textShown: log.id, textsOpen: true, textFlight: { id: log.id, to: "column" } });
    st().endTextFlight();
    // (shown again, the column showing it already: nothing rises)
    await st().showStepLog(step);
    expect(st().texts.filter((t) => t.name.endsWith("log"))).toHaveLength(1);
    expect(st().textFlight).toBeNull();
    const ws = readWorkspace(workspaceText(st(), new Set(), st().texts.map(() => "a".repeat(64))));
    expect(ws?.texts.find((t) => t.name === log.name)?.of).toEqual({ step });
  });

  it("shows its log, looked at, as no edit: the workspace as saved, no step to undo - the chemist's own last step what undo takes back - and kept at the next save", async () => {
    const { doc, st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" }, log: "cycle 1\n" });
    await st().lookAtJobs();
    await ran;
    // (a real edit of the chemist's, then saved)
    st().updateStep(step, { options: { method: "tb1", solvent: "none", level: "normal" } });
    doc.markSaved();
    const before = doc.history();
    await st().showStepLog(step);
    const log = st().texts.find((t) => t.name.endsWith("log"))!;
    expect(log.text).toBe("cycle 1\n");
    expect(doc.history()).toMatchObject({ dirty: false, undoDepth: before.undoDepth, undoLabel: before.undoLabel });
    // (undo: the chemist's last step taken back - the log still there, its column still showing it)
    expect(doc.undo()).toBe(true);
    expect(st().steps.find((x) => x.id === step)!.options).not.toMatchObject({ method: "tb1" });
    expect(st().texts.find((t) => t.id === log.id)?.text).toBe("cycle 1\n");
    expect(st().textShown).toBe(log.id);
    expect(doc.redo()).toBe(true);
    expect(st().texts.find((t) => t.id === log.id)?.text).toBe("cycle 1\n");
    // (one real edit, and saved: the file holds the log)
    st().updateStep(step, { options: { method: "tb2", solvent: "none", level: "normal" } });
    expect(doc.history().dirty).toBe(true);
    const ws = readWorkspace(workspaceText(st(), new Set(), st().texts.map(() => "a".repeat(64))));
    expect(ws?.texts.find((t) => t.name === log.name)?.of).toEqual({ step });
    expect(st().texts.find((t) => t.id === log.id)?.text).toBe("cycle 1\n");
  });

  it("keeps one log for a step: shown twice, one text; shown, closed and shown again, one log of the step in every state an undo or a redo comes to", async () => {
    const { doc, st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" }, log: "cycle 1\n" });
    await st().lookAtJobs();
    await ran;
    const logsOf = () => st().texts.filter((t) => t.of && "step" in t.of && t.of.step === step);
    await st().showStepLog(step);
    await st().showStepLog(step);
    expect(logsOf()).toHaveLength(1);
    const first = logsOf()[0].id;
    st().removeText(first);
    expect(logsOf()).toHaveLength(0);
    // (its job's log grown meanwhile: shown again, as it is now)
    jobs.get(idOf(1))!.log = "cycle 1\ncycle 2\n";
    await st().showStepLog(step);
    expect(logsOf()).toMatchObject([{ id: first, text: "cycle 1\ncycle 2\n" }]);
    // (back past the close, and on again: one log of the step every time, under one id)
    while (doc.undo()) expect(logsOf().map((t) => t.id)).toEqual([first]);
    while (doc.redo()) expect(logsOf().map((t) => t.id)).toEqual([first]);
  });

  it("shows the log of a step that is not running as it is - looked at, not followed: its workspace left as saved while another step runs", async () => {
    const { doc, st, step, store } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 2000, files: { "tbopt.log": "-5.0705" } });
    await st().lookAtJobs();
    await ran;
    // (as in a workspace opened again: none of its jobs looked at - and the job's folder gone, its results cleared)
    store.setState({ jobsSeen: {} });
    jobs.delete(idOf(1));
    await st().showStepLog(step);
    await st().showStepLog(step);
    const log = st().texts.find((t) => t.name.endsWith("log"))!;
    expect(log.text).toBe("(Nothing yet)");
    // (saved; then another step runs, its jobs looked at - and nothing done to this workspace)
    const other = st().addStep("optimise", "tightbind", 30, 0);
    st().connect({ set: st().sets[0].id }, other);
    void st().runStep(other);
    await settle();
    await settle();
    doc.markSaved();
    await st().lookAtJobs();
    await st().lookAtJobs();
    expect(st().texts.find((t) => t.id === log.id)!.text).toBe("(Nothing yet)");
    expect(doc.history().dirty).toBe(false);
  });

  it("shows the log of a step of several jobs in one text - the first, then another chosen - never a text for each", async () => {
    const { st, step, doc } = editor();
    // (three waters in its set: a job each)
    for (const x of [-1.5, 1.5])
      doc.edit("water", (d) =>
        addMolecule3d(d, {
          atoms: [
            { el: "O", x: 0, y: 0, z: 0 },
            { el: "H", x: 0, y: 0.76, z: 0.59 },
            { el: "H", x: 0, y: -0.76, z: 0.59 },
          ],
          bonds: [
            { a1: 0, a2: 1, order: 1 },
            { a1: 0, a2: 2, order: 1 },
          ],
          at: { x, y: 0 },
        }),
      );
    const ran = st().runStep(step);
    for (let k = 0; k < 6; k++) await settle();
    const ids = [...jobs.keys()];
    expect(ids).toHaveLength(3);
    ids.forEach((id, k) => Object.assign(jobs.get(id)!, { state: "failed", started: 1000, ended: 2000, code: 1, log: `job ${k + 1}\n` }));
    await st().lookAtJobs();
    await ran;
    await st().showStepLog(step);
    const logs = st().texts.filter((t) => t.name.endsWith("log"));
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ text: "job 1\n", of: { step, jobs: ids, job: 0 } });
    await st().showStepLogJob(logs[0].id, 2);
    expect(st().texts.find((t) => t.id === logs[0].id)).toMatchObject({ text: "job 3\n", of: { step, jobs: ids, job: 2 } });
    // (shown again: the same text, still one)
    await st().showStepLog(step);
    expect(st().texts.filter((t) => t.name.endsWith("log"))).toHaveLength(1);
    // (kept with the workspace: its jobs and the one shown)
    const ws = readWorkspace(workspaceText(st(), new Set(), st().texts.map(() => "a".repeat(64))));
    expect(ws?.texts.find((t) => t.name === logs[0].name)?.of).toEqual({ step, jobs: ids, job: 2 });
    // (how each ended, kept with its run: said in its chooser in a workspace reopened, none looked at there)
    const ended = st().steps.find((x) => x.id === step)!.ran!;
    expect(ended.states).toEqual(["failed", "failed", "failed"]);
    const reopened = ws!.workflow!.steps.find((x) => x.id === step)!.ran!;
    expect(reopened.states).toEqual(["failed", "failed", "failed"]);
    expect(jobStateSaid(ids[1], {}, reopened)).toBe("failed");
    // (looked at in this session: as last looked at)
    expect(jobStateSaid(ids[1], { [ids[1]]: { state: "running" } }, reopened)).toBe("running");
    // (two chosen quickly, the first read late: the last chosen is the one shown)
    logDelay.set(ids[0], 50);
    const first = st().showStepLogJob(logs[0].id, 0);
    const second = st().showStepLogJob(logs[0].id, 1);
    await Promise.all([first, second]);
    logDelay.clear();
    expect(st().texts.find((t) => t.id === logs[0].id)).toMatchObject({ text: "job 2\n", of: { job: 1 } });
    // (a log of one of several jobs as it was named before, shown again: named as the step's log)
    doc.amend((x) => ({ ...x, texts: (x.texts ?? []).map((t) => (t.id === logs[0].id ? { ...t, name: `${t.name} 1` } : t)) }));
    await st().showStepLog(step);
    expect(st().texts.find((t) => t.id === logs[0].id)!.name).toBe(logs[0].name);
  });

  it("reads a step's log as a file keeps it: its jobs where they are jobs' ids and the one shown among them - else a log of one job, as one before them was", () => {
    const read = (of: unknown) => readWorkspace(JSON.stringify({ format: "meno-workspace", version: 2, atoms: [], bonds: [], texts: [{ name: "Optimise log", sha256: "a".repeat(64), text: "x", of }] }))?.texts[0]?.of;
    const good = [idOf(1), idOf(2)];
    expect(read({ step: 3, jobs: good, job: 1 })).toEqual({ step: 3, jobs: good, job: 1 });
    // (the one shown past its jobs: the first)
    expect(read({ step: 3, jobs: good, job: 5 })).toEqual({ step: 3, jobs: good, job: 0 });
    // (a job's id not as jobs are named - a path, markup: none of them taken)
    expect(read({ step: 3, jobs: [idOf(1), "../../etc"], job: 0 })).toEqual({ step: 3 });
    expect(read({ step: 3, jobs: [idOf(1), "<b>x</b>"] })).toEqual({ step: 3 });
    // (from before: a step's log with no jobs)
    expect(read({ step: 3 })).toEqual({ step: 3 });
  });

  it("is its plugin's: its calculation changed to another the plugin does, with the options it takes for that one, those they share kept - never to one it does not", () => {
    const { st, step } = editor();
    st().updateStep(step, { options: { method: "tb1", solvent: "water", level: "tight" } });
    // (the step's own: the defaults are Settings', and stay as they were)
    expect(useAppSettings.getState().options["step:tightbind:optimise"]).toBeUndefined();
    st().updateStep(step, { kind: "frequencies" });
    const s = st().steps.find((x) => x.id === step)!;
    expect(s.kind).toBe("frequencies");
    expect(s.by).toBe("tightbind");
    expect(s.options).toEqual({ method: "tb1", solvent: "water" });
    st().updateStep(step, { kind: "duplicates" });
    expect(st().steps.find((x) => x.id === step)!.kind).toBe("frequencies");
  });

  it("asks before a running step is deleted - and, deleted, stops its jobs, their files left until finished jobs are cleared", async () => {
    const { st, step } = editor();
    void st().runStep(step);
    await settle();
    await settle();
    st().removeStep(step);
    expect(st().askDelete).toEqual({ sets: [], steps: [step] });
    expect(st().steps).toHaveLength(1);
    st().letDelete(true);
    expect(st().steps).toHaveLength(0);
    expect(st().askDelete).toBeNull();
    await settle();
    expect(asked.stopped).toEqual([idOf(1)]);
    expect(asked.removed).toEqual([]);
  });

  it("deleted while it runs - the only step running, its jobs looked at no more - ends its run: nothing waits on it for good", async () => {
    const { st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    st().removeStep(step, true);
    const ended = await Promise.race([ran.then(() => "ended"), new Promise((go) => setTimeout(() => go("waits"), 200))]);
    expect(ended).toBe("ended");
  });

  it("run again straight after it was stopped, runs anew once the stop has come through", async () => {
    const { st, step } = editor();
    const first = st().runStep(step);
    await settle();
    await settle();
    st().stopStep(step);
    Object.assign(jobs.get(idOf(1))!, { state: "stopped", started: 1000, ended: 2000 });
    const again = st().runStep(step);
    await st().lookAtJobs();
    await first;
    await settle();
    await settle();
    expect(asked.started).toHaveLength(2);
    Object.assign(jobs.get(idOf(2))!, { state: "done", started: 3000, ended: 4000, files: { "tbopt.log": "-5.0705" } });
    await st().lookAtJobs();
    await again;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true });
  });

  it("says it waits from the moment it is run, its jobs asked for one after another - stopped then, asks for no more, stops those asked for, and says so", async () => {
    const { st, step } = waters(4);
    const state = () => runViews({ steps: st().steps, jobsSeen: st().jobsSeen, readying: st().stepsReadying, menoWorking: st().menoWorking, passes: st().repeatPasses, quietAfter: 30 }).get(step);
    let go = () => {};
    holdStart = new Promise((r) => (go = r));
    const ran = st().runStep(step);
    await Promise.resolve();
    expect([state()?.waiting, canStop(st(), step)]).toEqual([true, true]);
    for (let i = 0; i < 8 && !asked.started.length; i++) await settle();
    expect(state()!.view).toMatchObject({ ended: 0, total: 4 });
    // (the first asked for runs while the others are being asked for: said so, looked at as any)
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1000);
    let holdSecond = () => {};
    holdStart = new Promise((r) => (holdSecond = r));
    go();
    for (let i = 0; i < 8 && asked.started.length < 2; i++) await settle();
    clock.mockRestore();
    Object.assign(jobs.get(idOf(1))!, { state: "running", started: Date.now() });
    await st().lookAtJobs();
    expect(state()).toMatchObject({ waiting: false, view: { ended: 0, total: 4, waiting: 3 } });
    st().stopStep(step);
    holdSecond();
    await ran;
    expect(asked.started).toHaveLength(2);
    expect(asked.stopped).toEqual([idOf(1), idOf(2)]);
    expect(st().steps.find((s) => s.id === step)).toMatchObject({ ran: { ok: false, stopped: true, nothing: true, said: expect.stringMatching(/^Stopped after 0:0\d$/) } });
    expect([st().stepsReadying, canStop(st(), step), st().molecules3d.length]).toEqual([{}, false, 4]);
    holdStart = null;
  });

  it("stopped while its plugin readies its jobs, ends at once, whatever its plugin does - none asked for", async () => {
    const { st, step } = editor();
    worker.prepare.mockImplementationOnce(() => new Promise(() => {}) as never);
    const ran = st().runStep(step);
    for (let i = 0; i < 8 && !worker.prepare.mock.calls.length; i++) await settle();
    st().stopStep(step);
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, stopped: true });
    expect([asked.started.length, st().stepsReadying]).toEqual([0, {}]);
  });

  it("inside a Repeat, stopped by hand: the Repeat is stopped too, never failed, in which pass said - and what stood in Out stays, whose it is said", async () => {
    const { st, step } = editor();
    const r = st().repeatSteps([step]) as number;
    st().updateStep(r, { options: { repeat: "times", times: 1 } });
    st().connect({ set: st().sets.find((b) => b.made?.step === step && b.made.exit === "out")!.id }, r, "done");
    const round = () => st().steps.find((s) => s.id === r)!;
    const out = () => setMolecules(st(), st().sets.find((b) => b.made?.step === r && b.made.exit === "reached")!).map((m) => m.energies);
    const once = async (state: "done" | "stopped") => {
      const n = next;
      const ran = st().runStep(r);
      for (let i = 0; i < 12 && next === n; i++) await settle();
      await settle();
      if (state === "stopped") st().stopStep(step);
      end(n, state);
      await st().lookAtJobs();
      await ran;
    };
    await once("done");
    expect(round().ran).toMatchObject({ ok: true, said: "1 pass \u00b7 1 done" });
    const had = out();
    expect(had).toHaveLength(1);
    st().updateStep(step, { options: { ...round().options, level: "tight" } });
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "tightbind", args: ["input.xyz", "--opt", "tight"], files: [{ name: "input.xyz", text: "3\n\n" }], reads: ["tbopt.log"] }] }) as never);
    await once("stopped");
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ stopped: true });
    expect(round().ran).toMatchObject({ ok: false, stopped: true, nothing: true, said: "Stopped in pass 1" });
    expect([stateOf(st(), round(), "meno"), out()]).toEqual(["stopped", had]);
    expect(resultsFrom(st(), round())).toMatch(/^results from \d\d:\d\d(:\d\d)?$/);
  });

  it("deleted while its jobs are being started, starts no more - and stops those started, and takes them away", async () => {
    const { st, step } = waters(3);
    let go = () => {};
    holdStart = new Promise((r) => (go = r));
    const ran = st().runStep(step);
    for (let i = 0; i < 8 && !asked.started.length; i++) await settle();
    expect(asked.started).toHaveLength(1);
    st().removeStep(step, true);
    holdStart = null;
    // (the runner stops it as soon as it is asked)
    end(1, "stopped");
    go();
    await ran;
    for (let i = 0; i < 4; i++) await settle();
    expect(asked.started).toHaveLength(1);
    expect(asked.stopped).toEqual([idOf(1)]);
    expect(asked.removed).toEqual([idOf(1)]);
    expect(st().steps).toHaveLength(0);
  });

  it("deleted while its jobs are being started, takes away only those it started - never one taken up again", async () => {
    const { st, step } = waters(2);
    const first = st().runStep(step);
    await settle();
    await settle();
    end(1);
    end(2);
    await st().lookAtJobs();
    await first;
    expect(asked.started).toHaveLength(2);
    // (run again: the first entry's job the same - taken up again - the second's another, held as it starts)
    const job = (entry: number, level: string) => ({ entries: [entry], program: "tightbind", args: ["input.xyz", "--opt", level], files: [{ name: "input.xyz", text: "3\n\n" }], reads: ["tbopt.log"] });
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [job(0, "normal"), job(1, "tight")] }) as never);
    let go = () => {};
    holdStart = new Promise((r) => (go = r));
    const ran = st().runStep(step);
    for (let i = 0; i < 8 && asked.started.length < 3; i++) await settle();
    expect(asked.started).toHaveLength(3);
    st().removeStep(step, true);
    holdStart = null;
    end(3, "stopped");
    go();
    await ran;
    for (let i = 0; i < 4; i++) await settle();
    expect(asked.removed).toEqual([idOf(3)]);
    expect(asked.stopped).toEqual([idOf(3)]);
  });

  it("brings in what the jobs done gave where another went without finishing - that one out of its Failed exit, with why", async () => {
    const { st, step } = waters(3);
    const ran = st().runStep(step);
    await settle();
    await settle();
    expect(asked.started).toHaveLength(3);
    end(1);
    end(2, "gone");
    end(3);
    await st().lookAtJobs();
    await ran;
    // (done, on what was done - what follows runs on it - the one that failed counted by why)
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "0:01 \u00b7 2 of 3 \u00b7 1 of 3 failed (1: stopped before it finished)" });
    expect(st().molecules3d).toHaveLength(3 + 2 + 1);
    // (it, as it came in, in the step's Failed exit's set, saying why)
    const failedSet = resultOf(st(), step, "failed")!;
    const failedOnes = setMembers(st(), failedSet).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
    expect(failedOnes.map((m) => m.failed)).toEqual([[{ kind: "stopped", why: "It stopped without finishing" }]]);
  });

  it("marks a compound split by failures a part of its search on both sides - its conformers done, and the one that failed - so that no shares are shown over the two as if over all three", async () => {
    const { doc, st, step } = editor();
    // (one compound, three conformers of it from a search)
    doc.edit("water", (d) => ({
      ...d,
      molecules3d: d.molecules3d!.map((m) => ({ ...m, conformerSet: true, frames: [m.atoms.flatMap((a) => [a.x, a.y + 0.01, a.z]), m.atoms.flatMap((a) => [a.x, a.y + 0.02, a.z])], energies: [-5.07, -5.069, -5.068] })),
    }));
    const ran = st().runStep(step);
    await settle();
    await settle();
    expect(asked.started).toHaveLength(3);
    end(1);
    end(2, "gone");
    end(3);
    await st().lookAtJobs();
    await ran;
    const of = (exit: string) => setMembers(st(), resultOf(st(), step, exit)!).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
    expect(of("out").map((m) => [m.frames?.length ?? 0, !!m.partOf])).toEqual([[1, true]]);
    expect(of("failed").map((m) => !!m.partOf)).toEqual([true]);
  });

  it("refuses an entry whose output says it ran in another solvation than its step asked - out of its Failed exit, saying both - whatever program ran it", async () => {
    const { st, step } = waters(3);
    st().updateStep(step, { options: { solvent: "water" } });
    // (as asked, Tightbind's words with its reference state after; in the gas phase; and not said)
    const said = ["CONT(water), reference state gsolv [1 M gas/solution]", "none", undefined];
    worker.collect.mockImplementationOnce(async (_step, entries) => ({
      outputs: entries.map((e, i) => ({
        schema: 1,
        program: "tightbind",
        version: "1.0.0",
        method: "TB-2",
        atoms: e.atoms.map((a) => a.el),
        frames: [e.atoms.flatMap((a) => [a.x, a.y, a.z])],
        energies: [-5.07],
        optimised: true,
        ...(said[i] ? { solvation: said[i] } : {}),
      })),
    }) as never);
    const two = { program: "tightbind", args: [], files: [], reads: ["tbopt.log"] };
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0, 1, 2], ...two }] }) as never);
    const ran = st().runStep(step);
    await settle();
    await settle();
    end(1);
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "0:01 \u00b7 2 of 3 \u00b7 1 of 3 failed (1: refused: It ran in the gas phase, not in CONT(water) as asked)" });
    const failedOnes = setMembers(st(), resultOf(st(), step, "failed")!).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
    expect(failedOnes.map((m) => m.failed)).toEqual([[{ kind: "refused", why: "It ran in the gas phase, not in CONT(water) as asked" }]]);

    // (an output Meno's readers read, held to it the same)
    jobs.clear();
    next = 1;
    const other = waters(3);
    other.st().updateStep(other.step, { options: { solvent: "water" } });
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0, 1, 2], ...two }] }) as never);
    worker.collect.mockImplementationOnce(async () => ({ read: [0, 1, 2].map(() => ({ kind: "tightbind", log: true, name: "water.out" })) }) as never);
    for (const solvation of ["CONT(acetone)", "cont(WATER)", "CONT(water)"])
      readOutput.mockImplementationOnce(async () => ({
        output: { schema: 1, program: "tightbind", version: "1.0.0", method: "TB-2", atoms: ["O", "H", "H"], frames: [[0, 0, 0, 0, 0.76, 0.59, 0, -0.76, 0.59]], energies: [-5.07], solvation },
        readers: ["tightbind 1.0.0"],
      }));
    const again = other.st().runStep(other.step);
    await settle();
    await settle();
    end(1, "done", { log: "Tightbind's output" });
    await other.st().lookAtJobs();
    await again;
    expect(other.st().steps.find((s) => s.id === other.step)!.ran).toMatchObject({ ok: true, said: "0:01 \u00b7 2 of 3 \u00b7 1 of 3 failed (1: refused: It ran in CONT(acetone), not in CONT(water) as asked)" });
    const refused = setMembers(other.st(), resultOf(other.st(), other.step, "failed")!).molecules.map((id) => other.st().molecules3d.find((m) => m.id === id)!);
    expect(refused.map((m) => m.failed)).toEqual([[{ kind: "refused", why: "It ran in CONT(acetone), not in CONT(water) as asked" }]]);
  });

  it("counts a job that failed as each entry it was for - and says why in its runner's words, where the runner said", async () => {
    const { st, step } = waters(3);
    const two = { program: "tightbind", args: [], files: [], reads: ["tbopt.log"] };
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0, 1], ...two }, { entries: [2], ...two }] }) as never);
    const ran = st().runStep(step);
    await settle();
    await settle();
    end(1, "failed", { why: "tightbind could not be started" });
    end(2);
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "0:01 \u00b7 1 of 3 \u00b7 2 of 3 failed (2: not started: tightbind could not be started)" });
    expect(st().molecules3d).toHaveLength(3 + 1 + 2);
    // (where it did not: the plugin's, for each entry of the job)
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0, 1], ...two }, { entries: [2], ...two }] }) as never);
    const again = st().runStep(step);
    await settle();
    await settle();
    end(3, "failed");
    end(4);
    await st().lookAtJobs();
    await again;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "0:01 \u00b7 1 of 3 \u00b7 2 of 3 failed (2: the program stopped with an error: Some atoms are very close)" });
    // (every one failed, each with the same words: said once, in the count - not again after it)
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0, 1, 2], ...two }] }) as never);
    const none = st().runStep(step);
    await settle();
    await settle();
    end(5, "failed");
    await st().lookAtJobs();
    await none;
    const said = st().steps.find((s) => s.id === step)!.ran!.said!;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false });
    expect(said).toContain("3 of 3 failed (3: the program stopped with an error: Some atoms are very close)");
    expect(said.split("Some atoms are very close")).toHaveLength(2);
  });

  it("keeps when a running job last wrote anything, as its runner says - running jobs' alone", async () => {
    const { st, step } = waters(2);
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "running", started: 1000, lastWritten: 5000 });
    Object.assign(jobs.get(idOf(2))!, { lastWritten: 6000 });
    await st().lookAtJobs();
    expect([st().jobsSeen[idOf(1)]?.lastWritten, st().jobsSeen[idOf(2)]?.lastWritten]).toEqual([5000, undefined]);
    end(1);
    end(2);
    await st().lookAtJobs();
    await ran;
    expect(st().jobsSeen[idOf(1)]?.lastWritten).toBeUndefined();
  });

  it("shares the cores among its jobs where Settings sets none for each: one entry all 8, four entries 2 each", async () => {
    // (a computer of 8 cores, the webview telling 8, whatever computer the test runs on)
    Object.defineProperty(globalThis.navigator, "hardwareConcurrency", { value: 8, configurable: true });
    const calculations = useAppSettings.getState().calculations;
    const { cores: _c, ...unset } = calculations;
    useAppSettings.setState({ calculations: unset });
    try {
      for (const [n, each] of [[1, 8], [4, 2]] as const) {
        jobs.clear();
        asked.started = [];
        const { st, step } = waters(n);
        const ran = st().runStep(step);
        for (let i = 0; i < 8 && asked.started.length < n; i++) await settle();
        expect(asked.started.map((a) => a.cores), `${n} entries`).toEqual(Array(n).fill(each));
        for (let k = 1; k <= n; k++) end(next - n + k - 1);
        await st().lookAtJobs();
        await ran;
      }
    } finally {
      useAppSettings.setState({ calculations });
    }
  });

  it("goes on without a job stopped alone - Stop this job - bringing in what the others gave, its entry failed, stopped by you", async () => {
    const { st, step } = waters(2);
    const ran = st().runStep(step);
    await settle();
    await settle();
    st().stopJobAlone(idOf(2));
    expect([asked.stoppedAlone, asked.stopped]).toEqual([[idOf(2)], []]);
    // (its runner records it failed, saying so - jobs.rs STOPPED_ALONE)
    end(1);
    end(2, "failed", { why: STOPPED_ALONE });
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "0:01 \u00b7 1 of 2 \u00b7 1 of 2 failed (1: stopped before it finished)" });
    expect(st().steps.find((s) => s.id === step)!.ran?.stopped).toBeUndefined();
    // (the two waters, the one optimised, and the one stopped on the Failed exit)
    expect(st().molecules3d).toHaveLength(2 + 1 + 1);
  });

  it("runs the jobs its plugin prepared, and sends an entry it refused out of its Failed exit, with why - kept with the workspace while it runs", async () => {
    const { st, step } = waters(3);
    const one = { program: "tightbind", args: [], files: [], reads: ["tbopt.log"] };
    const why = "Tightbind: Tightbind's frequencies here take no isotope's mass: 2H would be given as H of natural mass.";
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], ...one }, { entries: [2], ...one }], refused: [{ entry: 1, why }] }) as never);
    const ran = st().runStep(step);
    await settle();
    await settle();
    expect(asked.started).toHaveLength(2);
    // (saved while it runs: what was refused is kept, to be said when it ends)
    const saved = readWorkspace(workspaceText(st()))!;
    expect(saved.workflow?.steps.find((s) => s.id === step)?.running?.refused).toEqual([{ entry: 1, kind: "refused", why }]);
    end(1);
    end(2);
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: `0:01 \u00b7 2 of 3 \u00b7 1 of 3 failed (1: refused: ${why})` });
    const failedSet = resultOf(st(), step, "failed")!;
    const failedOnes = setMembers(st(), failedSet).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
    expect(failedOnes.map((m) => m.failed)).toEqual([[{ kind: "refused", why }]]);
  });

  it("refuses a skeleton among what came in - its hydrogens not there - out of its Failed exit, never sent; the rest run", async () => {
    const made = waters(3);
    const { st, step } = made;
    // (the second water's oxygen alone: no hydrogens, not said to be whole without any)
    made.doc.edit("skeleton", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m, i) => (i === 1 ? { ...m, atoms: [m.atoms[0]], bonds: [], bondOrders: "unknown" as const } : m)) }));
    const ran = st().runStep(step);
    await settle();
    await settle();
    expect(worker.prepare.mock.calls[0][1]).toHaveLength(2);
    expect(asked.started).toHaveLength(2);
    end(1);
    end(2);
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: `0:01 \u00b7 2 of 3 \u00b7 1 of 3 failed (1: refused: ${skeletonWhy()})` });
    const failedOnes = setMembers(st(), resultOf(st(), step, "failed")!).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
    expect(failedOnes.map((m) => [m.atoms.length, m.failed?.[0]?.kind, m.failed?.[0]?.why])).toEqual([[1, "refused", expect.stringMatching(/^This molecule has no hydrogens/)]]);
  });

  it("asks how the one without its hydrogens is protonated, the rest run; answered, it is sent with the rest, as the ion chosen", async () => {
    const made = waters(3);
    const { st, step } = made;
    // (the second water made acetic acid's heavy atoms, its orders known)
    const acid = [["C", 0, 0], ["C", 1.5, 0], ["O", 2.1, 1.05], ["O", 2.2, -1.15]] as const;
    made.doc.edit("skeleton", (d) => ({
      ...d,
      molecules3d: d.molecules3d!.map((m, i) => (i === 1 ? { ...m, atoms: acid.map(([el, x, y]) => ({ el, x, y, z: 0 })), bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 2 }, { a1: 1, a2: 3, order: 1 }] } : m)),
    }));
    const now = () => st().steps.find((s) => s.id === step)!;
    let ran = st().runStep(step);
    await settle();
    await settle();
    expect([worker.prepare.mock.calls[0][1].length, asked.started.length]).toEqual([2, 2]);
    end(1);
    end(2);
    await st().lookAtJobs();
    await ran;
    expect(now().ran).toMatchObject({ ok: true, said: "0:01 \u00b7 2 of 2 \u00b7 1 to answer" });
    const [q] = now().ran!.asked!;
    expect([q.said, q.choices.length]).toEqual(["no hydrogens: carboxyl", 2]);
    expect(resultOf(st(), step, "failed") && setMembers(st(), resultOf(st(), step, "failed")!).molecules.length).toBeFalsy();
    // (the answers are the step's, and the file's)
    st().answerQuestions(step, [{ key: q.key, choice: q.choices.find((c) => c.includes("[O-]"))! }]);
    expect(readWorkspace(workspaceText(st()))!.workflow!.steps.find((s) => s.id === step)).toMatchObject({ ran: { asked: [q] }, answers: now().answers });
    ran = st().runStep(step);
    await settle();
    await settle();
    const sent = worker.prepare.mock.calls[1][1] as { atoms: unknown[]; charge: number; multiplicity: number }[];
    expect(sent.map((e) => [e.atoms.length, e.charge, e.multiplicity])).toEqual([[3, 0, 1], [7, -1, 1], [3, 0, 1]]);
    await st().lookAtJobs();
    await ran;
    // (nothing waits any more; its worker's stand-in writes one file for all, so that no job is new)
    expect([now().ran!.asked, now().ran!.said]).toEqual([undefined, "0:00 \u00b7 3 of 3 \u00b7 Reused"]);
    // (a run that asked nothing taken again as it was, and inside a Repeat: all three as they came, none asked about)
    const all = (d: Parameters<typeof programEntries>[0], ask?: boolean) => {
      const now = programEntries(d, step, "optimise", {}, undefined, ask);
      return now && !("why" in now) ? [now.entries.map((e) => !!e.skeleton), now.waits] : null;
    };
    expect(all(st())).toEqual([[false, false], 1]);
    expect(all(st(), false)).toEqual([[false, true, false], undefined]);
    made.doc.edit("put in a Repeat", (d) => ({ ...d, steps: [...d.steps!, { id: 900, kind: "repeat", by: "meno", x: 40, y: 40, holds: [step] } as WorkflowStep] }));
    expect(all(made.doc.getState())).toEqual([[false, true, false], undefined]);
  });

  /** Three waters, the second made acetic acid's heavy atoms, its orders known. */
  function withBareAcid() {
    const made = waters(3);
    const acid = [["C", 0, 0], ["C", 1.5, 0], ["O", 2.1, 1.05], ["O", 2.2, -1.15]] as const;
    made.doc.edit("skeleton", (d) => ({
      ...d,
      molecules3d: d.molecules3d!.map((m, i) => (i === 1 ? { ...m, atoms: acid.map(([el, x, y]) => ({ el, x, y, z: 0 })), bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 2 }, { a1: 1, a2: 3, order: 1 }] } : m)),
    }));
    return made;
  }

  /** Three waters, the second made another molecule's heavy atoms, its orders known: of a chain, each 1.5 angstroms from the next. */
  function withBareChain(...els: string[]) {
    const made = waters(3);
    const atoms = els.map((el, i) => ({ el, x: 1.22 * i, y: i % 2 ? 0.87 : 0, z: 0 }));
    const bonds = els.slice(1).map((_, i) => ({ a1: i, a2: i + 1, order: 1 }));
    made.doc.edit("skeleton", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m, i) => (i === 1 ? { ...m, atoms, bonds } : m)) }));
    return made;
  }

  it("given one without its hydrogens that can take them in one way only, gives it them, asks nothing and says so on its line", async () => {
    const { st, step } = withBareChain("C", "C", "O");
    const now = () => st().steps.find((s) => s.id === step)!;
    const ran = st().runStep(step);
    await settle();
    await settle();
    const sent = worker.prepare.mock.calls[0][1] as { atoms: unknown[]; charge: number; multiplicity: number }[];
    // (ethanol, C2H6O: nine atoms, neutral, no electron unpaired)
    expect(sent.map((e) => [e.atoms.length, e.charge, e.multiplicity])).toEqual([[3, 0, 1], [9, 0, 1], [3, 0, 1]]);
    expect(now().running).toMatchObject({ added: "Hydrogens added: C2H6O" });
    expect(now().running!.asks).toBeUndefined();
    // (the molecule on the page as it was)
    expect(st().molecules3d.map((m) => m.atoms.length)).toEqual([3, 3, 3]);
    for (const k of [1, 2, 3]) end(k);
    await st().lookAtJobs();
    await ran;
    expect(now().ran).toMatchObject({ ok: true, said: "0:01 \u00b7 3 of 3 \u00b7 Hydrogens added: C2H6O" });
  });

  it("saved as it runs and opened again, is taken as it ran: with the hydrogens it added, or, where it added none, without", async () => {
    const { st, step } = withBareChain("C", "C", "O");
    void st().runStep(step);
    await settle();
    await settle();
    const text = workspaceText(st());
    const open = (added: boolean) => {
      const saved = readWorkspace(text)!;
      const at = saved.workflow!.steps.find((s) => s.id === step)!;
      expect(at.running!.added).toBe("Hydrogens added: C2H6O");
      if (!added) delete at.running!.added;
      const doc = createWorkspaceDocument();
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      store.getState().openWorkspace(saved, true);
      return store.getState;
    };
    const again = open(true);
    for (const k of [1, 2, 3]) end(k);
    await again().lookAtJobs();
    await settle();
    const after = again().steps.find((s) => s.id === step)!;
    expect([after.running, after.ran!.ok, after.ran!.said]).toEqual([undefined, true, expect.stringMatching(/3 of 3 \u00b7 Hydrogens added: C2H6O$/)]);
    const before = open(false);
    await before().lookAtJobs();
    await settle();
    expect(before().steps.find((s) => s.id === step)!.ran!.said).not.toContain("Hydrogens added");
    const all = (...how: boolean[]) => {
      const t = programEntries(st(), step, "optimise", {}, undefined, ...how);
      return t && !("why" in t) ? [t.entries.map((e) => e.atoms.length), t.added] : null;
    };
    expect([all(), all(false, true), all(false, false), all(true, false)]).toEqual([[[3, 9, 3], "Hydrogens added: C2H6O"], [[3, 9, 3], "Hydrogens added: C2H6O"], [[3, 3, 3], undefined], [[3, 3, 3], undefined]]);
  });

  it("inside a Repeat, where nothing is asked, gives them too; a step that pairs what comes in, never", () => {
    const { st, step, doc } = withBareChain("C", "C", "O");
    doc.edit("put in a Repeat", (d) => ({ ...d, steps: [...d.steps!, { id: 900, kind: "repeat", by: "meno", x: 40, y: 40, holds: [step] } as WorkflowStep] }));
    const t = programEntries(st(), step, "optimise", {});
    expect(t && !("why" in t) && [t.entries.map((e) => [e.atoms.length, !!e.skeleton]), t.added]).toEqual([[[3, false], [9, false], [3, false]], "Hydrogens added: C2H6O"]);
    expect((["path-search", "saddle-point", "atom-map", "barrier"] as const).map(asksHydrogens)).toEqual([false, false, false, false]);
  });

  it("answered otherwise once carried out, works out that molecule alone: the others' jobs, done before, taken up as they are", async () => {
    const each = worker.prepare.getMockImplementation()!;
    // (each molecule's own file, as a program is given it)
    worker.prepare.mockImplementation(async (_step: string, entries: unknown[]) => ({ jobs: (entries as { atoms: unknown[]; charge: number }[]).map((e, i) => ({ entries: [i], program: "tb2", args: ["in.xyz"], files: [{ name: "in.xyz", text: JSON.stringify([e.atoms.length, e.charge]) }], reads: ["tbopt.log"] })) }) as never);
    try {
      const { st, step } = withBareAcid();
      const now = () => st().steps.find((s) => s.id === step)!;
      const run = async () => {
        const before = asked.started.length;
        const ran = st().runStep(step);
        await settle();
        await settle();
        const begun = asked.started.length - before;
        for (let i = 1; i <= begun; i++) end(before + i);
        await st().lookAtJobs();
        await ran;
        return begun;
      };
      expect(await run()).toBe(2);
      const [q] = now().ran!.asked!;
      const [acid, ion] = ["CC(=O)O", "[O-]"].map((part) => q.choices.find((c) => (part === "[O-]") === c.includes("[O-]"))!);
      st().answerQuestions(step, [{ key: q.key, choice: acid }]);
      expect([await run(), now().ran!.answered!.map((a) => a.chosen)]).toEqual([1, [acid]]);
      // (kept in the file while its jobs run, too)
      st().answerQuestions(step, [{ key: q.key, choice: ion }]);
      const ran = st().runStep(step);
      await settle();
      await settle();
      const file = readWorkspace(workspaceText(st()))!.workflow!.steps.find((s) => s.id === step)!;
      expect([file.running!.jobs.length, file.running!.asks!.answered!.map((a) => a.chosen)]).toEqual([3, [ion]]);
      expect(asked.started).toHaveLength(4);
      end(4);
      await st().lookAtJobs();
      await ran;
      expect(now().ran).toMatchObject({ ok: true, said: expect.stringMatching(/3 of 3 \u00b7 2 reused$/), answered: [{ key: q.key, chosen: ion }] });
    } finally {
      worker.prepare.mockImplementation(each);
    }
  });

  it("done at once by its plugin, gives hydrogens that can go on in one way only, and says so", async () => {
    const decl = PLUGINS.find((p) => p.id === "tightbind")!.steps.find((s) => s.kind === "optimise") as unknown as { programs?: string[] };
    const was = decl.programs;
    decl.programs = [];
    try {
      const { st, step } = withBareChain("C", "C");
      worker.run.mockClear();
      await st().runStep(step);
      expect(worker.run.mock.calls.map((c) => (c[1] as { atoms: unknown[] }[]).map((e) => e.atoms.length))).toEqual([[3, 8, 3]]);
      expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "1 of 3 kept \u00b7 Hydrogens added: C2H6" });
    } finally {
      decl.programs = was;
    }
  });

  it("done at once by its plugin, asks how the one without its hydrogens is protonated too: the rest sent, then it as chosen; set aside by the answer, no failure and said so", async () => {
    const decl = PLUGINS.find((p) => p.id === "tightbind")!.steps.find((s) => s.kind === "optimise") as unknown as { programs?: string[] };
    const was = decl.programs;
    decl.programs = [];
    try {
      const { doc, st, step } = withBareAcid();
      const now = () => st().steps.find((s) => s.id === step)!;
      const sent = () => worker.run.mock.calls.map((c) => (c[1] as { atoms: unknown[]; charge: number }[]).map((e) => [e.atoms.length, e.charge]));
      worker.run.mockClear();
      await st().runStep(step);
      expect(sent()).toEqual([[[3, 0], [3, 0]]]);
      expect(now().ran).toMatchObject({ ok: true, said: "1 of 2 kept \u00b7 1 to answer" });
      const [q] = now().ran!.asked!;
      expect(q).toMatchObject({ kind: "hydrogens", said: "no hydrogens: carboxyl" });
      // (in none of its exits)
      const out = (exit?: string) => setMembers(st(), resultOf(st(), step, exit)!).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
      expect([out().map((m) => m.atoms.length), out("failed").map((m) => m.atoms.length)]).toEqual([[3], [3]]);
      st().answerQuestions(step, [{ key: q.key, choice: q.choices.find((c) => c.includes("[O-]"))! }]);
      await st().runStep(step);
      expect(sent()[1]).toEqual([[3, 0], [7, -1], [3, 0]]);
      expect([now().ran!.asked, now().ran!.said]).toEqual([undefined, "1 of 3 kept"]);
      // (that run undone, and its answer)
      doc.undo();
      doc.undo();
      st().answerQuestions(step, [{ key: q.key, choice: "aside" }]);
      await st().runStep(step);
      expect(sent()[2]).toEqual([[3, 0], [3, 0]]);
      expect(out("failed").flatMap((m) => (m.atoms.length === 4 ? [asideAs(m)] : []))).toEqual([[undefined, expect.stringMatching(/set aside when asked$/)]]);
      expect(now().ran).toMatchObject({ ok: true, said: "1 of 3 kept \u00b7 1 set aside" });
      // (alone: nothing sent, nothing failed)
      doc.edit("the acid alone", (d) => ({ ...d, molecules3d: d.molecules3d!.filter((m) => m.atoms.length === 4 && !m.properties) }));
      await st().runStep(step);
      expect([sent().length, now().ran]).toMatchObject([3, { ok: true, said: "1 set aside", aside: "all" }]);
      expect(setName(resultOf(st(), step, "failed")!, st().steps)).toBe("Set aside");
    } finally {
      decl.programs = was;
    }
  });

  /** What an entry says of how it came out: its failure, and why it was set aside. */
  const asideAs = (m: Molecule3D) => [m.failed?.[0]?.kind, m.properties?.[0]?.set_aside?.value];

  it("as jobs, one the answer set aside is no failure: done without it, counted and said apart, and its exit named by what stands there", async () => {
    const { doc, st, step } = withBareAcid();
    const now = () => st().steps.find((s) => s.id === step)!;
    const out = () => setMembers(st(), resultOf(st(), step, "failed")!).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
    const named = () => setName(resultOf(st(), step, "failed")!, st().steps);
    void st().runStep(step);
    await settle();
    await settle();
    end(1);
    end(2);
    await st().lookAtJobs();
    await settle();
    expect(named()).toBe("Failed");
    st().answerQuestions(step, [{ key: now().ran!.asked![0].key, choice: "aside" }]);
    jobs.clear();
    next = 1;
    void st().runStep(step);
    await settle();
    await settle();
    // (saved while it runs, and opened: still set aside, no failure)
    expect(readWorkspace(workspaceText(st()))!.workflow!.steps.find((s) => s.id === step)!.running!.refused).toEqual([{ entry: 1, kind: "refused", why: expect.stringMatching(/set aside when asked$/), aside: true }]);
    [...jobs.keys()].forEach((_, i) => end(i + 1));
    await st().lookAtJobs();
    await settle();
    expect(now().ran).toMatchObject({ ok: true, said: expect.stringMatching(/2 of 3 \u00b7 1 set aside/), aside: "all" });
    expect([named(), out().map(asideAs)]).toEqual(["Set aside", [[undefined, expect.stringMatching(/set aside when asked$/)]]]);
    expect(readWorkspace(workspaceText(st()))!.workflow!.steps.find((s) => s.id === step)!.ran!.aside).toBe("all");
    // (beside one that failed: both are said)
    doc.edit("one of the waters another", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m, i) => (i === 0 ? { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x + 0.01 })) } : m)) }));
    jobs.clear();
    next = 1;
    void st().runStep(step);
    await settle();
    await settle();
    end(1, "failed", { why: "it broke" });
    [...jobs.keys()].slice(1).forEach((_, i) => end(i + 2));
    await st().lookAtJobs();
    await settle();
    expect(now().ran).toMatchObject({ ok: true, said: expect.stringMatching(/1 of 3 failed \(.*\) \u00b7 1 set aside/), aside: "some" });
    expect([named(), out().map((m) => asideAs(m)[0])]).toEqual(["Failed and set aside", expect.arrayContaining([undefined, "not-started"])]);
  });

  it("saved while it runs with one waiting, or answered, and opened again: its results brought in, what waits still asked, the answer kept", async () => {
    const { st, step } = withBareAcid();
    /** The workspace saved while its jobs run, opened in a tab of its own, and its jobs `ns` ended there. */
    const openedAgain = async (from: typeof st, ns: readonly number[]) => {
      const doc2 = createWorkspaceDocument();
      const store2 = createEditorStore(doc2);
      connectStoreToDocument(store2, doc2);
      store2.getState().openWorkspace(readWorkspace(workspaceText(from()))!, true);
      ns.forEach((n) => end(n));
      await store2.getState().lookAtJobs();
      await settle();
      return () => store2.getState();
    };
    const at = (s: ReturnType<typeof st>) => s.steps.find((x) => x.id === step)!;
    void st().runStep(step);
    await settle();
    await settle();
    const two = await openedAgain(st, [1, 2]);
    expect([at(two()).running, at(two()).ran]).toMatchObject([undefined, { ok: true, said: expect.stringMatching(/ 2 of 2 \u00b7 1 to answer$/) }]);
    const [q] = at(two()).ran!.asked!;
    expect(waitingAt(two(), at(two())).waiting.map((w) => [w.question.key, w.place])).toEqual([[q.key, 1]]);
    // (answered there, run, and opened again before that run ends: all three brought in, the acid as its anion)
    two().answerQuestions(step, [{ key: q.key, choice: q.choices.find((c) => c.includes("[O-]"))! }]);
    jobs.clear();
    next = 1;
    void two().runStep(step);
    await settle();
    await settle();
    const three = await openedAgain(two, [...jobs.keys()].map((_, i) => i + 1));
    expect(at(three()).ran).toMatchObject({ ok: true, said: expect.stringMatching(/ 3 of 3/) });
    expect([at(three()).ran!.asked, Object.values(at(three()).answers!).map((a) => a.choice)]).toEqual([undefined, [q.choices.find((c) => c.includes("[O-]"))]]);
    const made = setMembers(three(), resultOf(three(), step)!).molecules.map((id) => three().molecules3d.find((m) => m.id === id)!);
    expect(made.map((m) => m.atoms.length)).toEqual([3, 7, 3]);
  });

  it("refuses O2 among what came in while nobody gave its multiplicity, never setting one in silence; given one, it is sent with that", async () => {
    const made = waters(3);
    const { st, step } = made;
    // (the second and third waters made oxygen, the third a triplet as a calculation gives it)
    const oxygen = (m: Molecule3D) => ({ ...m, atoms: [0, 1.21].map((x) => ({ el: "O", x, y: 0, z: 0 })), bonds: [{ a1: 0, a2: 1, order: 2 }] }) as Molecule3D;
    made.doc.edit("oxygen", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m, i) => (i === 0 ? m : i === 1 ? oxygen(m) : { ...oxygen(m), calc: { readers: [], multiplicity: 3 } })) }));
    const ran = st().runStep(step);
    await settle();
    await settle();
    expect((worker.prepare.mock.calls[0][1] as { multiplicity: number }[]).map((e) => e.multiplicity).sort()).toEqual([1, 3]);
    end(1);
    end(2);
    await st().lookAtJobs();
    await ran;
    const failedOnes = setMembers(st(), resultOf(st(), step, "failed")!).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
    expect(failedOnes.map((m) => [m.atoms.length, m.failed?.[0]?.kind, m.failed?.[0]?.why])).toEqual([[2, "refused", expect.stringMatching(/^O2 has two unpaired electrons, .*Species step/)]]);
  });

  it("sends an optimisation that did not converge out of its Failed exit - its path and the last geometry it reached, never passed on as done - kept so when saved", async () => {
    const { st, step } = waters(2);
    const base = worker.collect.getMockImplementation()!;
    worker.collect.mockImplementationOnce(base).mockImplementationOnce(async (...args: Parameters<typeof base>) => {
      const r = await base(...args);
      return r.outputs ? { outputs: r.outputs.map((o) => ({ ...o, optimised: false })) } : r;
    });
    const ran = st().runStep(step);
    await settle();
    await settle();
    end(1);
    end(2);
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "0:01 \u00b7 1 of 2 \u00b7 1 of 2 failed (1: not converged)" });
    const done = setMembers(st(), resultOf(st(), step)!).molecules;
    const failedIds = setMembers(st(), resultOf(st(), step, "failed")!).molecules;
    expect([done.length, failedIds.length]).toEqual([1, 1]);
    const failed = st().molecules3d.find((m) => m.id === failedIds[0])!;
    // (its path, ending at the last geometry it reached - the failure that one's)
    expect(failed.frames).toHaveLength(1);
    expect(failed.failed).toEqual([null, { kind: "not-converged", why: "The optimisation did not converge" }]);
    // (taken on from its Failed exit: one entry, the last geometry, saying why)
    expect(setEntries([failed], "molecules").map((e) => e.failed)).toEqual([{ kind: "not-converged", why: "The optimisation did not converge" }]);
    // (saved and opened again, as it was)
    const saved = readWorkspace(workspaceText(st()))!;
    const doc2 = createWorkspaceDocument();
    const store2 = createEditorStore(doc2);
    connectStoreToDocument(store2, doc2);
    store2.getState().openWorkspace(saved, true);
    expect(store2.getState().molecules3d.map((m) => m.failed ?? null)).toEqual(st().molecules3d.map((m) => m.failed ?? null));
  });

  it("says where a job asks for more memory than jobs may use - nothing else that declares memory runs beside it - kept with the workspace while it runs", async () => {
    const { st, step } = waters(2);
    const job = { program: "tightbind", args: [], files: [], reads: ["tbopt.log"] };
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], ...job, memory: 30 * 1024 }, { entries: [1], ...job, memory: 1000 }] }) as never);
    const ran = st().runStep(step);
    await settle();
    await settle();
    expect(asked.started.map((a) => a.memory)).toEqual([30 * 1024, 1000]);
    const over = "1 job asks for more memory (30.0 GB) than jobs may use (24.0 GB): nothing else that declares memory runs beside it";
    expect(st().steps.find((s) => s.id === step)!.running?.over).toBe(over);
    end(1);
    end(2);
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran!.said).toBe(`0:01 \u00b7 2 of 2 \u00b7 ${over}`);
  });

  it("takes up again a job it ran to the end, its key the same - starting none - and runs one whose key changed", async () => {
    const { st, step } = editor();
    const first = st().runStep(step);
    await settle();
    await settle();
    end(1);
    await st().lookAtJobs();
    await first;
    const ran = st().steps.find((s) => s.id === step)!.ran!;
    expect(ran.keys).toHaveLength(1);
    expect(asked.started).toHaveLength(1);
    // (run again, nothing changed: its job's key ran to the end - not run again, what it gave taken up again)
    await st().runStep(step);
    await settle();
    await settle();
    await st().lookAtJobs();
    await settle();
    expect(asked.started).toHaveLength(1);
    const again = st().steps.find((s) => s.id === step)!.ran!;
    expect(again).toMatchObject({ ok: true, jobs: [idOf(1)], keys: ran.keys });
    expect(again.said).toMatch(/ \u00b7 Reused$/);
    // (another level: its plugin asks for another run - another key, run)
    st().updateStep(step, { options: { level: "tight" } });
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "tightbind", args: ["input.xyz", "--opt", "tight"], files: [{ name: "input.xyz", text: "3\n\n" }], reads: ["tbopt.log"] }] }) as never);
    const third = st().runStep(step);
    await settle();
    await settle();
    expect(asked.started).toHaveLength(2);
    end(2);
    await st().lookAtJobs();
    await third;
    expect(st().steps.find((s) => s.id === step)!.ran!.keys).not.toEqual(ran.keys);
  });

  it("keeps a job's raw outputs in the workspace's file while either of two steps keeps them, one having taken up again what the other's run gave", async () => {
    const { doc, st, step } = editor();
    const first = st().runStep(step);
    await settle();
    await settle();
    end(1);
    await st().lookAtJobs();
    await first;
    // (another step, given the same and asking the same: the first's job, not run again)
    const second = st().addStep("optimise", "tightbind", 20, 0);
    st().connect({ set: st().sets![0].id }, second);
    await st().runStep(second);
    await settle();
    await settle();
    await st().lookAtJobs();
    await settle();
    expect(asked.started).toHaveLength(1);
    expect(st().steps.map((s) => s.ran?.jobs)).toEqual([[idOf(1)], [idOf(1)]]);
    const kept = async () => (await jobsToKeep(doc.getState().steps ?? [], async () => ({ files: [{ name: "work/made.tmp", size: 9, sha256: "0".repeat(64), deflated: 9, role: "raw" }], unread: [] }))).listed.map((f) => f.name);
    expect(await kept()).toEqual(["work/made.tmp"]);
    st().keepRawOutputs(step, false);
    expect(await kept()).toEqual(["work/made.tmp"]);
    st().keepRawOutputs(second, false);
    expect(await kept()).toEqual([]);
    st().keepRawOutputs(step, true);
    expect(await kept()).toEqual(["work/made.tmp"]);
  });

  it("takes a job up again only while it gives what it gave: its files changed since, the step stops on it", async () => {
    const { st, step } = editor();
    const first = st().runStep(step);
    await settle();
    await settle();
    end(1);
    await st().lookAtJobs();
    await first;
    expect(st().steps.find((s) => s.id === step)!.ran!.gave).toEqual([digestOf(idOf(1))]);
    // (kept with the workspace, beside its key)
    expect(readWorkspace(workspaceText(st()))!.workflow!.steps.find((s) => s.id === step)!.ran!.gave).toEqual([digestOf(idOf(1))]);
    // (its output written over since - by hand, say, or by another program: taken up again, it is not what was read)
    jobs.get(idOf(1))!.files["tbopt.log"] = "-9.9999";
    await st().runStep(step);
    await settle();
    await settle();
    await st().lookAtJobs();
    await settle();
    expect(asked.started).toHaveLength(1);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({
      ok: false,
      said: `Output Meno cannot account for: ${idOf(1)} (its files have changed since they were read)`,
      unaccounted: [idOf(1)],
    });
  });

  it("keys a program installed separately by itself as it is now: replaced, its job runs again; not to be told, none is taken up again", async () => {
    useReaders.setState({ state: { quanta: "added" }, problem: {} });
    installedAt.quanta = "/Applications/quanta_4/quanta";
    stamps["/Applications/quanta_4/quanta"] = "/Applications/quanta_4/quanta\n1000\n1";
    const qm = () => ({ jobs: [{ entries: [0], program: "quanta", args: ["input.inp"], files: [{ name: "input.inp", text: "# SP\n" }], reads: [] }] }) as never;
    const [prepare, collect] = [worker.prepare.getMockImplementation()!, worker.collect.getMockImplementation()!];
    worker.prepare.mockImplementation(async () => qm());
    worker.collect.mockImplementation(async () => ({ read: [{ kind: "quanta", log: true, name: "water.out" }] }) as never);
    try {
      const { st } = editor();
      const step = st().addStep("energy", "quanta", 10, 10);
      st().connect({ set: st().sets[0].id }, step);
      const runOnce = async (n: number) => {
        const ran = st().runStep(step);
        await settle();
        await settle();
        if (jobs.has(idOf(n)) && jobs.get(idOf(n))!.state === "waiting") end(n, "done", { log: "Quanta's output" });
        await st().lookAtJobs();
        await ran;
        return st().steps.find((s) => s.id === step)!.ran!;
      };
      const once = await runOnce(1);
      expect(once.ok).toBe(true);
      // (the same program as it was: taken up again)
      expect((await runOnce(2)).said).toMatch(/ \u00b7 Reused$/);
      expect(asked.started).toHaveLength(1);
      // (replaced - though it says the same version: another key, run)
      stamps["/Applications/quanta_4/quanta"] = "/Applications/quanta_4/quanta\n1000\n2";
      const replaced = await runOnce(2);
      expect(asked.started).toHaveLength(2);
      expect(replaced.keys).not.toEqual(once.keys);
      // (not to be told: run, nothing taken up again)
      delete stamps["/Applications/quanta_4/quanta"];
      await runOnce(3);
      expect(asked.started).toHaveLength(3);
    } finally {
      worker.prepare.mockImplementation(prepare);
      worker.collect.mockImplementation(collect);
    }
  });

  it("stops on output it cannot account for - a job whose key is not its own, or one made before its run began - naming it, bringing nothing in", async () => {
    const { st, step } = waters(2);
    const ran = st().runStep(step);
    await settle();
    await settle();
    // (one job's folder holding another job's - its key not the one asked for - and the other made long before)
    Object.assign(jobs.get(idOf(1))!, { key: "0".repeat(64) });
    end(1);
    end(2, "done", { created: Date.now() - 3_600_000 });
    await st().lookAtJobs();
    await ran;
    const done = st().steps.find((s) => s.id === step)!.ran!;
    expect(done.ok).toBe(false);
    expect(done.said).toBe(`Output Meno cannot account for: ${idOf(1)} (its key is not the one it was asked for with); ${idOf(2)} (made before this run began)`);
    expect(st().molecules3d).toHaveLength(2);
    // (adopted one at a time, on purpose: the other still stops it - kept so in the workspace's file)
    await st().adoptJob(step, idOf(1));
    const one = st().steps.find((s) => s.id === step)!.ran!;
    expect(one.said).toBe(`Output Meno cannot account for: ${idOf(2)} (made before this run began)`);
    expect(Object.keys(one.held!.adopted!)).toEqual([idOf(1)]);
    const saved = readWorkspace(workspaceText(st()))!;
    expect(saved.workflow!.steps.find((s) => s.id === step)!.ran).toMatchObject({ unaccounted: [idOf(2)], held: { adopted: { [idOf(1)]: expect.any(Number) } } });
    // (the second adopted: what they gave comes in, said adopted, each with when)
    await st().adoptJob(step, idOf(2));
    const both = st().steps.find((s) => s.id === step)!.ran!;
    expect(both.ok).toBe(true);
    expect(both.said).toMatch(/ \u00b7 2 adopted$/);
    expect(Object.keys(both.adopted!)).toEqual([idOf(1), idOf(2)]);
    expect(st().molecules3d).toHaveLength(4);
    // (what they gave says so, wherever its calculation is shown)
    const made = setMembers(st(), resultOf(st(), step)!).molecules.map((m) => st().molecules3d.find((x) => x.id === m)!);
    expect(made.map((m) => m.calc?.adopted)).toEqual([both.adopted![idOf(1)], both.adopted![idOf(2)]]);
    expect(calcLine(made[0].calc!)).toMatch(/^adopted output \u00b7 tightbind 1\.0\.0/);
    // (a job never stopped on is not adopted)
    await st().adoptJob(step, idOf(9));
    expect(st().steps.find((s) => s.id === step)!.ran).toBe(both);
  });

  it("stops on a job folder with no record of how it ran - and, adopted, reads it as one done", async () => {
    const { st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    end(1, "gone", { why: "it has no record of how it ran", files: { "tbopt.log": "-5.0705" } });
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: `Output Meno cannot account for: ${idOf(1)} (its folder has no record of how it ran)`, unaccounted: [idOf(1)], nothing: true });
    await st().adoptJob(step, idOf(1));
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, adopted: { [idOf(1)]: expect.any(Number) } });
    expect(st().steps.find((s) => s.id === step)!.ran!.said).toMatch(/ \u00b7 1 adopted$/);
  });

  it("deleted, keeps the folder of a job another step's run took up again", async () => {
    const { st, step } = editor();
    const run = st().runStep(step);
    await settle();
    await settle();
    end(1);
    await st().lookAtJobs();
    await run;
    // (a second step on the same set, the same: it takes the first's job up again)
    const set = st().sets[0].id;
    const twin = st().addStep("optimise", "tightbind", 10, 30);
    st().connect({ set }, twin);
    await st().runStep(twin);
    await settle();
    await settle();
    await st().lookAtJobs();
    await settle();
    expect(st().steps.find((s) => s.id === twin)!.ran).toMatchObject({ jobs: [idOf(1)] });
    st().removeStep(step);
    await settle();
    expect(asked.removed).not.toContain(idOf(1));
  });

  it("keeps what a conformer stands for through an optimisation: its degeneracy, and its mirror image's atoms where Duplicates counted one in", async () => {
    const { doc, st, step } = editor();
    // (water as a conformer set of two, the first standing for its mirror image too - its hydrogens swapped)
    doc.edit("conformers", (d) => ({
      ...d,
      molecules3d: d.molecules3d!.map((m) => ({ ...m, frames: [[0, 0, 0.01, 0, 0.77, 0.6, 0, -0.75, 0.58]], conformerSet: true, degeneracies: [2, 1], mirrors: [[0, 2, 1], null] })),
    }));
    expect(setEntries(st().molecules3d, "conformers").map((e) => [e.degeneracy, e.mirror ?? null])).toEqual([
      [2, [0, 2, 1]],
      [1, null],
    ]);
    const ran = st().runStep(step);
    await settle();
    await settle();
    end(1);
    end(2);
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true });
    const out = setMembers(st(), resultOf(st(), step)!).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!);
    expect(out.map((m) => [m.degeneracies, m.mirrors])).toEqual([[[2, 1], [[0, 2, 1], null]]]);
  });

  it("deleted while it runs and then undone, comes back no longer running: its jobs were stopped", async () => {
    const { doc, st, step } = editor();
    const ran = st().runStep(step);
    await settle();
    await settle();
    st().removeStep(step, true);
    await settle();
    // (stopped by the deletion: the runner says so)
    Object.assign(jobs.get(idOf(1))!, { state: "stopped", started: 1000, ended: 2000 });
    doc.undo();
    expect(st().steps.find((s) => s.id === step)).toBeTruthy();
    await st().lookAtJobs();
    await ran;
    const back = st().steps.find((s) => s.id === step)!;
    expect(back.running).toBeUndefined();
    expect(back.ran).toMatchObject({ ok: false, stopped: true });
  });
});

/** A page with three conformers of water, energies apart, in a set: wired into As conformers, then Energy window, then Populations - Meno's. */
function chain() {
  const doc = createWorkspaceDocument();
  // (each further from the others than copies of one conformer lie: 0.01 A)
  const geo = (k: number) => [0, 0, 0, 0, 0.76 + 0.06 * k, 0.59, 0, -0.76, 0.59];
  doc.edit("water", (d) =>
    addMolecule3d(d, {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0, y: 0.76, z: 0.59 },
        { el: "H", x: 0, y: -0.76, z: 0.59 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      frames: [geo(1), geo(2)],
      energies: [-76, -76 + 1 / 627.5, -76 + 5 / 627.5],
      at: { x: 0, y: 0 },
    }),
  );
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const set = st().addSet({ x0: -3, y0: -3, x1: 3, y1: 3 });
  const a = st().addStep("as-conformers", "meno", 10, 0);
  st().connect({ set }, a);
  const b = st().addStep("energy-window", "meno", 30, 0);
  st().updateStep(b, { options: { window: 3 } });
  // (each step's exit, the set it makes, into the next)
  st().connect({ set: resultOf(st(), a)!.id }, b);
  const c = st().addStep("populations", "meno", 50, 0);
  st().connect({ set: resultOf(st(), b)!.id }, c);
  return { doc, st, a, b, c };
}

describe("running a workflow's steps", () => {
  beforeEach(() => {
    jobs.clear();
    next = 1;
    asked.started = [];
    useReaders.setState({ state: { tightbind: "added" }, problem: {} });
  });

  it("runs a step from here: it, and every step after it, in order", async () => {
    const { st, a, b, c } = chain();
    await st().runFrom(a);
    expect([a, b, c].map((id) => st().steps.find((s) => s.id === id)!.ran?.ok)).toEqual([true, true, true]);
    // (Populations on what the window kept: the conformer 5 kcal/mol up set aside)
    expect(st().steps.find((s) => s.id === b)!.ran!.said).toBe("2 of 3 kept, on energies");
  });

  it("asks first which stereoisomer each entry is, for As conformers and Populations - every conformer its own - and its entries carry it", async () => {
    forgetStereo();
    configured.length = 0;
    const { st, b, c } = chain();
    await st().runFrom(c);
    // (asked once, by As conformers, for all three, each its own geometry; Populations' two, the window's, known by then)
    // (the window's kept, held in its set: its exit wired on, workflow/held)
    const kept = setEntries(setMolecules(st(), st().sets.find((x) => x.made?.step === b && x.made.exit === "out")!), "conformers");
    expect(configured.map((blocks) => blocks.length)).toEqual([3]);
    expect(kept).toHaveLength(2);
    expect(kept.map((e) => (e.stereo?.perceived ? e.stereo.key : null))).toEqual(kept.map(() => `k${configured[0][0].split("\n").length}`));
  });

  it("runs all that have not run or have changed - and leaves those done as they are", async () => {
    const { st, a, b, c } = chain();
    await st().runStep(b);
    const before = st().steps.find((s) => s.id === a)!.ran!.at;
    await st().runAll();
    expect(st().steps.find((s) => s.id === c)!.ran?.ok).toBe(true);
    expect(st().steps.find((s) => s.id === a)!.ran!.at).toBe(before);
  });

  /** The chain with Duplicates between Energy window and Populations, all run; and what each step's card says, in the chain's order. */
  async function longer() {
    const { doc, st, a, b, c } = chain();
    const d = st().addStep("duplicates", "meno", 40, 0);
    st().connect({ set: resultOf(st(), b)!.id }, d);
    // (Populations' wire from the window taken out, then wired from Duplicates: several wires into one input would take both)
    st().removeWire(st().wires.find((w) => w.to.step === c)!.id);
    st().connect({ set: resultOf(st(), d)!.id }, c);
    await st().runFrom(a);
    const stepOf = (id: number) => st().steps.find((s) => s.id === id)!;
    const states = () => [a, b, d, c].map((id) => stateOf(doc.getState(), stepOf(id), byOf(stepOf(id))));
    const reruns = () => [a, b, d, c].map((id) => stepOf(id).runs?.length ?? 0);
    expect(states()).toEqual(["done", "done", "done", "done"]);
    return { st, a, b, c, states, reruns };
  }

  it("runs a step changed two links back, and every step between, before the step it runs - in order", async () => {
    const { st, b, c, states, reruns } = await longer();
    // Energy window's options changed: it reads as changed, the steps after it as done
    st().updateStep(b, { options: { window: 0.5 } });
    expect(states()).toEqual(["done", "changed", "done", "done"]);
    await st().runStep(c);
    // each run again on what the one before it gave anew; As conformers, before it, left as it was
    expect(states()).toEqual(["done", "done", "done", "done"]);
    expect(reruns()).toEqual([0, 1, 1, 1]);
  });

  it("runs all: a step changed, and every step after it - those before it left as they are", async () => {
    const { st, b, states, reruns } = await longer();
    st().updateStep(b, { options: { window: 0.5 } });
    await st().runAll();
    expect(states()).toEqual(["done", "done", "done", "done"]);
    expect(reruns()).toEqual([0, 1, 1, 1]);
  });

  it("runs steps that do not wait on one another at once", async () => {
    const { st } = editor();
    const set = st().sets[0].id;
    const other = st().addStep("energy", "tightbind", 10, 20);
    st().connect({ set }, other);
    void st().runAll();
    await settle();
    await settle();
    await settle();
    // (both prepared and started before either has ended)
    expect(asked.started.map((x) => x.args?.slice(0, 2))).toEqual(expect.arrayContaining([["input.xyz", "--opt"]]));
    expect(asked.started).toHaveLength(2);
    st().stopAll();
  });

  it("keeps its earlier runs, each with what it gave, and shows one again - one step to undo", async () => {
    const { doc, st, a, b } = chain();
    await st().runFrom(a);
    st().updateStep(b, { options: { window: 0.5 } });
    await st().runStep(b);
    const step = () => st().steps.find((s) => s.id === b)!;
    expect(step().ran!.said).toBe("1 of 3 kept, on energies");
    expect(step().runs).toHaveLength(1);
    expect(step().runs![0]).toMatchObject({ options: { window: 3 }, kind: "energy-window" });
    expect(step().runs![0].results!.holds).toBe("conformers");
    // shown again: its results back in the set, the later run kept in its place
    st().showRun(b, 0);
    expect(step().ran!.said).toBe("2 of 3 kept, on energies");
    expect(step().runs![0].options).toEqual({ window: 0.5 });
    // (and what it set aside then back in its second exit's set)
    expect(countOf(st(), resultOf(st(), b, "rest")!).entries).toBe(1);
    expect(doc.history().undoLabel).toBe("show run");
    doc.undo();
    expect(step().ran!.said).toBe("1 of 3 kept, on energies");
  });
});

describe("a plugin's conformer search, and its duplicates", () => {
  beforeEach(() => {
    jobs.clear();
    next = 1;
    useReaders.setState({ state: { sketchkit: "added" }, problem: {} });
  });

  it("brings each compound's conformers in as a conformer set - numbered, with their energies", async () => {
    const { st } = editor();
    const set = st().sets[0].id;
    const step = st().addStep("conformers", "sketchkit", 10, 20);
    st().connect({ set }, step);
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 9000, files: { "tbopt.log": "-5.0705" } });
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "0:08 \u00b7 2 conformers" });
    const made = st().sets.find((b) => b.made?.step === step)!;
    expect(made.made!.holds).toBe("conformers");
    const m = st().molecules3d[1];
    expect(m).toMatchObject({ conformerSet: true, numbers: [1, 2], energies: [-5.0703, -5.0705] });
    expect(m.frames).toHaveLength(1);
  });

  it("counts the compounds it found conformers of, as its set does, not those that failed", async () => {
    const one = { program: "tightbind", args: [], files: [], reads: ["tbopt.log"] };
    const said = async (did: number[], refused: number[]) => {
      jobs.clear();
      next = 1;
      const { st } = waters(3);
      const step = st().addStep("conformers", "sketchkit", 10, 20);
      st().connect({ set: st().sets[0].id }, step);
      worker.prepare.mockImplementationOnce(async () => ({ jobs: did.map((entry) => ({ entries: [entry], ...one })), refused: refused.map((entry) => ({ entry, why: "Bond orders unknown" })) }) as never);
      const ran = st().runStep(step);
      await settle();
      await settle();
      for (let n = 1; n <= did.length; n++) Object.assign(jobs.get(idOf(n))!, { state: "done", started: 1000, ended: 9000, files: { "tbopt.log": "-5.0705" } });
      await st().lookAtJobs();
      await ran;
      const made = st().sets.find((b) => b.made?.step === step && b.made.holds === "conformers")!;
      return [st().steps.find((s) => s.id === step)!.ran?.said, countSaid(made, countOf(st(), made))];
    };
    expect(await said([0, 2], [1])).toEqual(["0:08 \u00b7 4 conformers of 2 compounds \u00b7 1 of 3 failed (1: refused: Bond orders unknown)", "4 conformers of 2 compounds"]);
    expect(await said([1], [0, 2])).toEqual(["0:08 \u00b7 2 conformers \u00b7 2 of 3 failed (2: refused: Bond orders unknown)", "2 conformers of 1 compound"]);
  });

  it("asks a search run as jobs for half its tries free of its own rules for torsions, with each molecule, where its plugin takes them so - and as it was where not", async () => {
    const search = PLUGINS.find((p) => p.id === "sketchkit") as unknown as { roleFree?: readonly string[] };
    const was = search.roleFree;
    try {
      for (const [takes, said] of [
        [["conformers"], { free: 0.5 }],
        [undefined, {}],
      ] as const) {
        search.roleFree = takes;
        jobs.clear();
        next = 1;
        worker.prepare.mockClear();
        const { st } = editor();
        const step = st().addStep("conformers", "sketchkit", 10, 20);
        st().connect({ set: st().sets[0].id }, step);
        const ran = st().runStep(step);
        await settle();
        await settle();
        const [, [entry]] = worker.prepare.mock.calls[0] as unknown as [string, { count?: number; free?: number }[]];
        expect(entry.count).toBeGreaterThan(0);
        expect("free" in entry ? { free: entry.free } : {}).toEqual(said);
        Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 9000, files: { "tbopt.log": "-5.0705" } });
        await st().lookAtJobs();
        await ran;
      }
    } finally {
      search.roleFree = was;
    }
  });

  it("says a step of Meno's own kind a plugin was said to do is Meno's, to be added again, before it asks it anything (a workspace's step from before)", async () => {
    const { doc, st } = editor();
    doc.edit("water", (d) => addMolecule3d(d, { ...d.molecules3d![0], at: { x: 1, y: 1 } }));
    const set = st().sets[0].id;
    // (Sketchkit's Duplicates, as a workspace saved by an older Sketchkit has it)
    const step = st().addStep("duplicates", "sketchkit", 10, 20);
    st().connect({ set }, step);
    worker.run.mockClear();
    await st().runStep(step);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: "Remove duplicates is Meno's own step: add it again" });
    expect(worker.run).not.toHaveBeenCalled();
  });

});

describe("Render as a step", () => {
  beforeEach(() => {
    jobs.clear();
    next = 1;
    asked.started = [];
    worker.prepare.mockClear();
    worker.collect.mockClear();
    madeFiles.clear();
    useReaders.setState({ state: { lumen: "added" }, problem: {} });
    installedAt.lumen = "/Applications/Lumen.app/Contents/MacOS/Lumen";
  });

  /** The Lumen plugin's worker, as the test has it: a job for the scene, and the picture it made. */
  const rendering = () => {
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "lumen", args: ["--scene", "render.py"], files: [{ name: "render.json", text: "{}" }], reads: [] }] }) as never);
    worker.collect.mockImplementationOnce(async () => ({ made: [{ entry: 0, file: "picture.png", media: "image/png" }] }) as never);
  };

  it("renders each entry as a picture of its own, in a set of pictures wired from the step - and run again, makes it anew in that set, one step to undo", async () => {
    const { doc, st } = editor();
    const step = st().addStep("render", "lumen", 10, 0);
    st().connect({ set: st().sets[0].id }, step);
    // (Meno's own choices first, then Lumen's - the role's, asked as a step)
    expect(optionsFor("render", "lumen").map((o) => o.id).slice(0, 5)).toEqual(["width", "shape", "look", "molecules", "surfaces"]);
    expect(optionsFor("render", "lumen").map((o) => o.id)).toContain("engine");
    // (it gives pictures, which no step takes: nothing is wired from it)
    expect(canWire(st(), { set: resultOf(st(), step)!.id }, st().addStep("energy", "tightbind", 30, 0))).toBe(false);

    rendering();
    let ran = st().runStep(step);
    await settle();
    await settle();
    // the scene Meno wrote put in the job's folder; the plugin given its own options alone
    expect(asked.started[0]).toMatchObject({ plugin: "lumen", program: "lumen" });
    expect(asked.started[0].files!.map((f) => f.name)).toEqual(["render.json", "scene.gltf"]);
    expect(JSON.parse(asked.started[0].files![1].text).asset.version).toBe("2.0");
    const given = (worker.prepare.mock.calls[0] as unknown[])[2];
    expect(given).not.toHaveProperty("width");
    expect(given).toHaveProperty("engine");
    madeFiles.set(`/jobs/${idOf(1)}/picture.png`, png(240, 120, 1));
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 13_000 });
    await st().lookAtJobs();
    await ran;
    const first = st().pictures;
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ media: "image/png", px: [240, 120] });
    // (in the step's result set - a set of pictures, to its right - as a calculation's molecules are in theirs)
    const set = st().sets.find((b) => b.made?.step === step)!;
    expect(set.made).toEqual({ step, exit: "out", holds: "pictures" });
    expect(setMembers(st(), set).pictures).toEqual([first[0].id]);
    expect(set.x0).toBeGreaterThan(st().steps.find((s) => s.id === step)!.x + CARD_W);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "0:12 \u00b7 1 picture" });
    expect(doc.history().undoLabel).toBe("render picture");

    // run again: its picture made anew, the earlier one gone - one step to undo
    rendering();
    ran = st().runStep(step);
    await settle();
    await settle();
    madeFiles.set(`/jobs/${idOf(2)}/picture.png`, png(240, 120, 2));
    Object.assign(jobs.get(idOf(2))!, { state: "done", started: 1000, ended: 2000 });
    await st().lookAtJobs();
    await ran;
    expect(st().pictures).toHaveLength(1);
    expect(st().pictures[0].sha256).not.toBe(first[0].sha256);
    expect(st().sets.filter((b) => b.made?.step === step).map((b) => b.id)).toEqual([set.id]);
    expect(setMembers(st(), st().sets.find((b) => b.id === set.id)!).pictures).toEqual([st().pictures[0].id]);
    doc.undo();
    expect(st().pictures.map((p) => p.sha256)).toEqual([first[0].sha256]);
  });

  it("says why, and keeps the pictures it made before, where it made none", async () => {
    const { st } = editor();
    const step = st().addStep("render", "lumen", 10, 0);
    st().connect({ set: st().sets[0].id }, step);
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "lumen", args: [], files: [], reads: [] }] }) as never);
    worker.collect.mockImplementationOnce(async () => ({ why: "Lumen quit" }) as never);
    const ran = st().runStep(step);
    await settle();
    await settle();
    Object.assign(jobs.get(idOf(1))!, { state: "failed", started: 1000, ended: 2000 });
    await st().lookAtJobs();
    await ran;
    expect(st().pictures).toEqual([]);
    expect(st().sets.find((b) => b.made?.step === step)?.made?.holds).toBeUndefined();
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: false, said: "Lumen quit" });
  });

  it("says in small words that it rendered on the processor where the plugin says it fell back to it - and nothing otherwise", async () => {
    const { st } = editor();
    const step = st().addStep("render", "lumen", 10, 0);
    st().connect({ set: st().sets[0].id }, step);
    rendering();
    worker.collect.mockReset();
    worker.collect.mockImplementationOnce(async () => ({ made: [{ entry: 0, file: "picture.png", media: "image/png" }], note: "Rendered on the processor" }) as never);
    const ran = st().runStep(step);
    await settle();
    await settle();
    madeFiles.set(`/jobs/${idOf(1)}/picture.png`, png(240, 120, 5));
    Object.assign(jobs.get(idOf(1))!, { state: "done", started: 1000, ended: 13_000 });
    await st().lookAtJobs();
    await ran;
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "0:12 \u00b7 1 picture \u00b7 Rendered on the processor" });
  });

  it("makes the pictures of the jobs done where another went without finishing - that one said failed", async () => {
    const { st } = waters(2);
    const step = st().addStep("render", "lumen", 10, 0);
    st().connect({ set: st().sets[0].id }, step);
    const one = { program: "lumen", args: [], files: [], reads: [] };
    // (a job prepared for each entry, one by one)
    for (let i = 0; i < 2; i++) worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], ...one }] }) as never);
    worker.collect.mockImplementationOnce(async () => ({ made: [{ entry: 0, file: "picture.png", media: "image/png" }] }) as never);
    const ran = st().runStep(step);
    // (each scene written before its job starts)
    for (let i = 0; i < 20 && asked.started.length < 2; i++) await settle();
    madeFiles.set(`/jobs/${idOf(2)}/picture.png`, png(240, 120, 3));
    end(1, "gone");
    end(2);
    await st().lookAtJobs();
    await ran;
    expect(st().pictures).toHaveLength(1);
    const now = () => st().steps.find((s) => s.id === step)!;
    expect(now().ran).toMatchObject({ ok: false, said: "1 of 2 failed \u00b7 It stopped without finishing" });
    expect(now().ran!.nothing).toBeUndefined();
    // (run again and none made: the picture stands, said to be of the run before)
    for (let i = 0; i < 2; i++) worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], ...one, args: ["again"] }] }) as never);
    const again = st().runStep(step);
    for (let i = 0; i < 20 && asked.started.length < 4; i++) await settle();
    for (const n of [3, 4]) Object.assign(jobs.get(idOf(n))!, { state: "failed", started: 1000, ended: 2000, code: 1 });
    await st().lookAtJobs();
    await again;
    expect([st().pictures.length, now().ran!.ok, now().ran!.nothing]).toEqual([1, false, true]);
    expect(resultsFrom(st(), now())).toMatch(/^results from /);
  });
});

describe("a plugin's step with an option taken from a property, entry by entry (docs/WORKFLOWS.md, *Options from a property*)", () => {
  /** Tightbind's Optimise given a whole-number option of its own for the test, `cycles`, and with no program where `atOnce` - then run in its worker at once. */
  function withCycles(atOnce: boolean) {
    const decl = PLUGINS.find((p) => p.id === "tightbind")!.steps.find((s) => s.kind === "optimise") as unknown as { options?: Option[]; programs?: string[] };
    const was = { options: decl.options, programs: decl.programs };
    decl.options = [...(was.options ?? []), { id: "cycles", label: "Cycles", type: "number", default: 100, min: 1, whole: true }];
    if (atOnce) decl.programs = [];
    return () => Object.assign(decl, was);
  }
  /** Waters in 3D, each its own by where its O stands (x), carrying `n` (no unit) where given; in one set, wired into Tightbind's Optimise, its cycles taken from n. */
  function bound(ns: (number | null)[]) {
    const doc = createWorkspaceDocument();
    ns.forEach((n, i) =>
      doc.edit("water", (d) =>
        addMolecule3d(d, {
          atoms: [
            { el: "O", x: i, y: 0, z: 0 },
            { el: "H", x: i, y: 0.76, z: 0.59 },
            { el: "H", x: i, y: -0.76, z: 0.59 },
          ],
          bonds: [
            { a1: 0, a2: 1, order: 1 },
            { a1: 0, a2: 2, order: 1 },
          ],
          at: { x: 0, y: 0 },
          ...(n != null ? { properties: [{ n: { value: n, unit: "none" as const, status: "computed" as const } }] } : {}),
        }),
      ),
    );
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const set = st().addSet({ x0: -3, y0: -3, x1: 3, y1: 3 });
    const step = st().addStep("optimise", "tightbind", 10, 0);
    st().connect({ set }, step);
    st().updateStep(step, { bound: { cycles: "n" } });
    return { st, step };
  }
  /** Where an entry's O stood, as sent: which water it is. */
  const whichWater = (e: unknown) => (e as { atoms: { x: number }[] }).atoms[0].x;

  let restore = () => {};
  beforeEach(() => {
    jobs.clear();
    next = 1;
    asked.started = [];
    worker.prepare.mockClear();
    worker.collect.mockClear();
    worker.run.mockClear();
    useReaders.setState({ state: { tightbind: "added" }, problem: {} });
  });
  afterEach(() => restore());

  it("as jobs: each job holds its own entries and its group's value, collect reads each with its own, and one with no n is refused, out of Failed", async () => {
    restore = withCycles(false);
    const { st, step } = bound([10, 20, 10, null]);
    const ran = st().runStep(step);
    await settle();
    await settle();
    // (a prepare for each value, with that value: the first and third waters at 10, the second at 20; the fourth never sent)
    expect(worker.prepare.mock.calls.map((c) => [((c as unknown[])[2] as { cycles: number }).cycles, (c[1] as unknown[]).map(whichWater)])).toEqual([
      [10, [0, 2]],
      [20, [1]],
    ]);
    const running = st().steps.find((s) => s.id === step)!.running!;
    // (each job, by the entries it holds among all that came in, with its group's value)
    expect(running.jobs.map((j) => [j.entries, j.options?.cycles])).toEqual([
      [[0], 10],
      [[2], 10],
      [[1], 20],
    ]);
    expect(running.refused).toEqual([{ entry: 3, kind: "refused", why: "It has no n to take its cycles from" }]);
    expect(running.note).toContain("2 calls, one for each value taken from a property");
    for (const j of [...jobs.keys()]) end(Number(j.slice(-12)));
    await st().lookAtJobs();
    await ran;
    // (each job's results read with its own value: the water it holds, and its cycles)
    expect(worker.collect.mock.calls.map((c) => [(c[1] as unknown[]).map(whichWater), ((c as unknown[])[2] as { cycles: number }).cycles]).sort((p, q) => (p[0] as number[])[0] - (q[0] as number[])[0])).toEqual([
      [[0], 10],
      [[1], 20],
      [[2], 10],
    ]);
    const failed = st().sets.find((b) => b.made?.step === step && b.made.exit === "failed")!;
    expect(setMolecules(st(), failed).map((m) => m.atoms[0].x)).toEqual([3]);
  });

  it("as jobs: what its plugin refuses of a group is given back as that entry, among all that came in", async () => {
    restore = withCycles(false);
    const { st, step } = bound([10, 20, 20, 10]);
    // (the second group's prepare - n = 20, the second and third waters - refuses its second, and makes a job for its first)
    worker.prepare.mockImplementationOnce(worker.prepare.getMockImplementation()!);
    worker.prepare.mockImplementationOnce(async () => ({ jobs: [{ entries: [0], program: "tightbind", args: ["input.xyz"], files: [{ name: "input.xyz", text: "3\n\n" }], reads: ["tbopt.log"] }], refused: [{ entry: 1, why: "It cannot be held so" }] }));
    void st().runStep(step);
    await settle();
    await settle();
    const running = st().steps.find((s) => s.id === step)!.running!;
    expect(running.refused).toEqual([{ entry: 2, kind: "refused", why: "It cannot be held so" }]);
    expect(running.jobs.map((j) => j.entries)).toEqual([[0], [3], [1]]);
  });

  it("at once in its worker: one run for each value, with that value - each judging its own; one with no n out of Failed", async () => {
    restore = withCycles(true);
    const { st, step } = bound([10, 20, 10, null]);
    await st().runStep(step);
    expect(worker.run.mock.calls.map((c) => [((c as unknown[])[2] as { cycles: number }).cycles, (c[1] as unknown[]).map(whichWater)])).toEqual([
      [10, [0, 2]],
      [20, [1]],
    ]);
    const ran = st().steps.find((s) => s.id === step)!.ran!;
    expect(ran.said).toContain("2 calls, one for each value taken from a property");
    // (the worker keeps the first of a group of more than one: the first water kept, the rest not; the fourth refused, saying why)
    const out = st().sets.find((b) => b.made?.step === step && b.made.exit === "out")!;
    expect(setMolecules(st(), out).map((m) => m.atoms[0].x)).toEqual([0]);
    // (those its worker did not keep set aside with it; the one with no n among them, saying why - it alone)
    const failed = st().sets.find((b) => b.made?.step === step && b.made.exit === "failed")!;
    const why = (m: { failed?: ({ why: string } | null)[] }) => m.failed?.[0]?.why;
    expect(setMolecules(st(), failed).map((m) => [m.atoms[0].x, why(m) ?? null])).toEqual([
      [1, null],
      [2, null],
      [3, "It has no n to take its cycles from"],
    ]);
  });
});

describe("a step made another kind once it has run", () => {
  it("keeps what the run it was set aside: Filter made Tag, run, and Filter again", async () => {
    // (two waters and a hydrogen sulfide, each with a mark typed: "mark < 2" keeps the waters and sets the sulfide aside)
    const doc = createWorkspaceDocument();
    for (const [x, el, mark] of [[0, "O", 1], [3, "O", 1], [6, "S", 2]] as const)
      doc.edit("add", (d) =>
        addMolecule3d(d, {
          atoms: [{ el, x, y: 0, z: 0 }, { el: "H", x, y: 0.76, z: 0.59 }, { el: "H", x, y: -0.76, z: 0.59 }],
          bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
          at: { x, y: 0 },
          properties: [{ mark: { value: mark, unit: "none" as const, status: "computed" as const } }],
        }),
      );
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const f = st().addStep("filter", "meno", 12, 0);
    st().connect({ set: st().addSet({ x0: -3, y0: -3, x1: 9, y1: 3 }) }, f);
    st().updateStep(f, { options: { conditions: "mark < 2" } });
    const step = () => st().steps.find((s) => s.id === f)!;
    await st().runStep(f);
    expect(step().ran!.said).toMatch(/^2 of 3/);
    const kept = () => step().runs!.map((r) => [r.kind, r.results?.molecules.length, r.results?.rest.map((m) => m.atoms[0].el)]);
    st().keepRunOf(f, -1, true);
    st().updateStep(f, { kind: "tag" });
    st().updateStep(f, { options: { name: "seen" } });
    await st().runStep(f);
    expect(kept()).toEqual([["filter", 2, ["S"]]]);
    st().updateStep(f, { kind: "filter" });
    st().updateStep(f, { options: { conditions: "mark < 2" } });
    await st().runStep(f);
    await st().runStep(f);
    // (every kept run of the Filter's still has its sulfide)
    for (const run of kept().filter(([kind]) => kind === "filter")) expect(run).toEqual(["filter", 2, ["S"]]);
    expect(kept().length).toBeGreaterThan(1);
  });
});
