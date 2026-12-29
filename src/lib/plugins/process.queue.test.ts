// A plugin's workers in a stand-in app: their questions kept on the host and handed over one at a time, each one's time from its
// hand-over, and a question past its time or let go of ending only the worker on it; what takes long asked of a second worker.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PythonPlugin } from "../calc/catalog";
import { ChemStopped, ChemTimeout } from "../roles/client";
import { YIELD_HOLD_MS } from "./queue";

type Handler = (e: { payload: string }) => void;
/** The app's events, as the test has them: who listens to each. */
const listeners = new Map<string, Set<Handler>>();
/** Every command the page sent, in order. */
const calls: { cmd: string; args: Record<string, unknown> }[] = [];
/** Sidecars the "app" has running. */
const alive = new Set<string>();
let nextSidecar = 1;

const emit = (name: string, payload: unknown) => listeners.get(name)?.forEach((f) => f({ payload: JSON.stringify(payload) }));

vi.mock("@tauri-apps/api/event", () => ({
  listen: async (name: string, f: Handler) => {
    const set = listeners.get(name) ?? new Set<Handler>();
    set.add(f);
    listeners.set(name, set);
    return () => void set.delete(f);
  },
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args: Record<string, unknown>) => {
    calls.push({ cmd, args });
    if (cmd === "ext_spawn_sidecar") {
      const id = `w${nextSidecar++}`;
      alive.add(id);
      return id;
    }
    if (cmd === "ext_kill") {
      // (lib.rs: reaped, and its exit emitted)
      if (alive.delete(String(args.id))) queueMicrotask(() => emit("ext:exit", { id: args.id }));
      return undefined;
    }
    if (cmd === "jobs_list") return [];
    return undefined;
  },
}));
vi.mock("@tauri-apps/api/path", () => ({ appLocalDataDir: async () => "/data", join: async (...parts: string[]) => parts.join("/") }));
vi.mock("../pyEnv", () => ({
  pyEnvReady: async () => true,
  ensurePyEnv: async () => "/data/uv/plugin-demo/venv/bin/python",
  pluginFilesFolder: async () => null,
}));

(await import("../../test/appsJobs")).appsJobs();
(await import("../../test/appsPlugins")).appsPlugins();
const { workerOf, stopWorker, LONG_IDLE_MS } = await import("./process");

/** A plugin as its manifest makes it: the roles it fills, the files it reads, which of its requests take long where it says. */
const pluginOf = (id: string, more: Partial<Record<"roles" | "reads" | "long", string[]>> = {}) =>
  ({ id, name: "Demo", profile: `plugin-${id}`, worker: `plugins/${id}/1.0.0/worker.py`, roles: [], reads: [], writes: [], ...more }) as unknown as PythonPlugin;
/** One that says none of its requests take long: one worker for all it is asked. */
const demo = pluginOf("demo", { roles: ["smiles", "conformers"], long: [] });
/** One that says nothing of it: Meno's table holds - conformers and stereoisomers searched take long. */
const chemistry = pluginOf("chemistry", { roles: ["smiles", "conformers", "stereoisomers"] });

const ticks = async (n = 200) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
const ready = (id: string) => emit("ext:stdout", { id, line: JSON.stringify({ event: "ready", version: "1.0" }) });
const killed = (id: string) => calls.some((c) => c.cmd === "ext_kill" && c.args.id === id);
/** What the app was told as a sidecar was stopped: `takenBack`, where it was for a question let go of by whoever asked it. */
const killedAs = (id: string) => calls.filter((c) => c.cmd === "ext_kill" && c.args.id === id).map((c) => c.args);
const spawned = () => calls.filter((c) => c.cmd === "ext_spawn_sidecar").length;
/** The questions handed to a sidecar, in order. */
const sentTo = (id: string) => calls.filter((c) => c.cmd === "ext_stdin" && c.args.id === id).map((c) => JSON.parse(String(c.args.data)) as { id: number; op: string });
/** A sidecar's answer to the question it was last handed. */
const answer = (id: string, result: unknown = {}) => {
  const all = sentTo(id);
  const q = all[all.length - 1];
  emit("ext:stdout", { id, line: JSON.stringify({ id: q.id, ok: true, result }) });
};
async function started(p = demo) {
  const asked = workerOf(p);
  await ticks();
  ready(`w${nextSidecar - 1}`);
  return asked;
}
/** What a promise came to, so far. */
function outcome<T>(p: Promise<T>) {
  const o: { value?: T; error?: Error } = {};
  p.then(
    (v) => (o.value = v),
    (e: Error) => (o.error = e),
  );
  return o;
}
const making = { molblock: "M", count: 300, draw: 0 };

describe("a plugin's worker, its questions kept on the host", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    listeners.clear();
    calls.length = 0;
    alive.clear();
    nextSidecar = 1;
  });
  afterEach(async () => {
    for (const id of ["demo", "chemistry", "steps", "own"]) await stopWorker(id);
    await ticks();
    vi.useRealTimers();
  });

  it("hands a question over once the one before is answered, its time from then: a SMILES asked behind a long making waits, and is not given up on", async () => {
    const { chem } = await started();
    const made = outcome(chem.request("conformers", making, 15 * 60_000));
    const read = outcome(chem.request("from_smiles", { smiles: "Cc1ccccc1" }));
    await ticks();
    expect(sentTo("w1").map((q) => q.op)).toEqual(["conformers"]);
    // (past the SMILES's 30 s while it waits: nothing given up on, nothing stopped)
    await vi.advanceTimersByTimeAsync(60_000);
    expect(read).toEqual({});
    expect(killed("w1")).toBe(false);
    answer("w1", { isomers: [] });
    await ticks();
    expect(made.value).toEqual({ isomers: [] });
    expect(sentTo("w1").map((q) => q.op)).toEqual(["conformers", "from_smiles"]);
    answer("w1", { molblock: "T" });
    await ticks();
    expect(read.value).toEqual({ molblock: "T" });
    // (one worker: the plugin says none of its requests take long)
    expect(spawned()).toBe(1);
  });

  it("asks a plugin whose search takes a share of its tries free of its own rules for torsions for half of them so in every search, and one that does not as it was", async () => {
    const free = { ...pluginOf("own", { roles: ["smiles", "conformers"], long: [] }), roleFree: ["conformers"] } as unknown as PythonPlugin;
    const { chem } = await started(free);
    outcome(chem.request("conformers", making));
    await ticks();
    answer("w1", { isomers: [] });
    outcome(chem.request("to_smiles", { molblock: "M" }));
    await ticks();
    expect(sentTo("w1").map(({ id: _, ...q }) => q)).toEqual([{ op: "conformers", ...making, free: 0.5 }, { op: "to_smiles", molblock: "M" }]);
    const plain = await started();
    outcome(plain.chem.request("conformers", making));
    await ticks();
    expect(sentTo("w2").map(({ id: _, ...q }) => q)).toEqual([{ op: "conformers", ...making }]);
  });

  it("ends only the worker on a question past its time: that question fails, and what waits goes to a worker started in its place", async () => {
    const { chem } = await started();
    const held = outcome(chem.request("to_smiles", { molblock: "A" }, 1_000));
    const next = outcome(chem.request("from_smiles", { smiles: "CCO" }));
    await vi.advanceTimersByTimeAsync(1_001);
    expect(held.error).toBeInstanceOf(ChemTimeout);
    // (no one took it back: on the network's record as failed)
    expect(killedAs("w1")).toEqual([{ id: "w1" }]);
    expect(next).toEqual({});
    ready("w2");
    await ticks();
    expect(sentTo("w2").map((q) => q.op)).toEqual(["from_smiles"]);
    answer("w2", { molblock: "E" });
    await ticks();
    expect(next.value).toEqual({ molblock: "E" });
  });

  it("takes a question let go of while it waits out of the queue, stopping nothing", async () => {
    const { chem } = await started();
    const stop = new AbortController();
    outcome(chem.request("conformers", making, 15 * 60_000));
    const second = outcome(chem.request("conformers", { ...making, molblock: "N" }, { ms: 15 * 60_000, signal: stop.signal }));
    stop.abort();
    await ticks();
    expect(second.error).toBeInstanceOf(ChemStopped);
    expect(killed("w1")).toBe(false);
    answer("w1", { isomers: [] });
    await ticks();
    // (never handed over)
    expect(sentTo("w1")).toHaveLength(1);
  });

  it("stops the worker on a question let go of while it is on it - Stop on a making - and hands what waits to one started in its place", async () => {
    const { chem } = await started();
    const stop = new AbortController();
    const made = outcome(chem.asking({ signal: stop.signal }).request("conformers", making, 15 * 60_000));
    const read = outcome(chem.request("from_smiles", { smiles: "Cc1ccccc1" }));
    await ticks();
    stop.abort();
    await ticks();
    expect(made.error).toBeInstanceOf(ChemStopped);
    // (taken back by whoever asked it: on the network's record as that, where it was on the network)
    expect(killedAs("w1")).toEqual([{ id: "w1", takenBack: true }]);
    // (the SMILES not failed: asked of the worker started in its place)
    expect(read).toEqual({});
    ready("w2");
    await ticks();
    expect(sentTo("w2").map((q) => q.op)).toEqual(["from_smiles"]);
    answer("w2", { molblock: "T" });
    await ticks();
    expect(read.value).toEqual({ molblock: "T" });
  });

  it("asks what takes long of a second worker, started when first asked: a SMILES put down while conformers are made is answered at once", async () => {
    const { chem } = await started(chemistry);
    const made = outcome(chem.request("conformers", making, 15 * 60_000));
    await ticks();
    expect(spawned()).toBe(2);
    ready("w2");
    await ticks();
    expect(sentTo("w2").map((q) => q.op)).toEqual(["conformers"]);
    const read = outcome(chem.request("from_smiles", { smiles: "Cc1ccccc1" }));
    await ticks();
    expect(sentTo("w1").map((q) => q.op)).toEqual(["from_smiles"]);
    answer("w1", { molblock: "T" });
    await ticks();
    expect(read.value).toEqual({ molblock: "T" });
    expect(made).toEqual({});
    // (a second making waits its turn behind the first, on the same worker)
    const second = outcome(chem.request("stereoisomers", { molblocks: ["N"], open: { atoms: [], bonds: [] }, notEnumerated: [], most: 8, inThreeD: true }, 15 * 60_000));
    await ticks();
    expect(sentTo("w2").map((q) => q.op)).toEqual(["conformers"]);
    answer("w2", { isomers: [] });
    await ticks();
    expect(made.value).toEqual({ isomers: [] });
    expect(sentTo("w2").map((q) => q.op)).toEqual(["conformers", "stereoisomers"]);
    expect(second).toEqual({});
  });

  it("stops the second worker once unused for its own shorter time, the first kept; the next long request starts it afresh", async () => {
    const { chem } = await started(chemistry);
    outcome(chem.request("conformers", making, 15 * 60_000));
    await ticks();
    ready("w2");
    await ticks();
    answer("w2", { isomers: [] });
    await ticks();
    await vi.advanceTimersByTimeAsync(LONG_IDLE_MS + 1_000);
    expect(killed("w2")).toBe(true);
    expect(killed("w1")).toBe(false);
    outcome(chem.request("conformers", making, 15 * 60_000));
    await ticks();
    expect(spawned()).toBe(3);
    ready("w3");
    await ticks();
    expect(sentTo("w3").map((q) => q.op)).toEqual(["conformers"]);
  });

  it("ends only the second worker where what takes long is stopped, what is quick going on on the first", async () => {
    const { chem } = await started(chemistry);
    const stop = new AbortController();
    const made = outcome(chem.asking({ signal: stop.signal }).request("conformers", making, 15 * 60_000));
    await ticks();
    ready("w2");
    const read = outcome(chem.request("from_smiles", { smiles: "CCO" }));
    await ticks();
    stop.abort();
    await ticks();
    expect(made.error).toBeInstanceOf(ChemStopped);
    expect(killed("w2")).toBe(true);
    expect(killed("w1")).toBe(false);
    answer("w1", { molblock: "E" });
    await ticks();
    expect(read.value).toEqual({ molblock: "E" });
  });

  it("routes by what the plugin says takes long, where it says", async () => {
    const own = pluginOf("own", { roles: ["smiles", "conformers", "stereoisomers"], long: ["conformers"] });
    const { chem } = await started(own);
    outcome(chem.request("stereoisomers", { molblocks: ["N"], open: { atoms: [], bonds: [] }, notEnumerated: [], most: 8, inThreeD: true }, 60_000));
    await ticks();
    expect(spawned()).toBe(1);
    expect(sentTo("w1").map((q) => q.op)).toEqual(["stereoisomers"]);
    outcome(chem.request("conformers", making, 15 * 60_000));
    await ticks();
    ready("w2");
    await ticks();
    expect(sentTo("w2").map((q) => q.op)).toEqual(["conformers"]);
  });

  it("keeps one worker for a plugin whose requests are all of one kind - a step its worker computes, and nothing quick", async () => {
    const steps = pluginOf("steps");
    const { reader } = await started(steps);
    const ran = outcome(reader.run("generate", [], {}, "structures", 60_000));
    await ticks();
    expect(spawned()).toBe(1);
    expect(sentTo("w1").map((q) => q.op)).toEqual(["run"]);
    answer("w1", { outputs: [] });
    await ticks();
    expect(ran.value).toEqual({ outputs: [] });
  });

  it("stops a later round of a search for another 3D structure's first, and asks it again after - the same request, so the same draw", async () => {
    const { chem } = await started(chemistry);
    const round = outcome(chem.request("conformers", { ...making, draw: 2 }, { ms: 15 * 60_000, yields: true }));
    await ticks();
    ready("w2");
    await ticks();
    const asked = sentTo("w2")[0];
    // (another structure's first look, asked meanwhile: the round given way, its worker stopped, one started in its place)
    const look = outcome(chem.request("conformers", { ...making, molblock: "N", count: 8 }, 15 * 60_000));
    await ticks();
    expect(killed("w2")).toBe(true);
    expect(round).toEqual({});
    ready("w3");
    await ticks();
    // (the look first: the round waits)
    expect(sentTo("w3")).toHaveLength(1);
    expect(sentTo("w3")[0].id).not.toBe(asked.id);
    answer("w3", { isomers: ["look"] });
    await ticks();
    expect(look.value).toEqual({ isomers: ["look"] });
    // (then the round, asked again as it was - a moment after, for what that structure asks next to go first)
    await vi.advanceTimersByTimeAsync(YIELD_HOLD_MS);
    const again = calls.filter((c) => c.cmd === "ext_stdin" && c.args.id === "w3").map((c) => String(c.args.data));
    expect(again[1]).toBe(calls.find((c) => c.cmd === "ext_stdin" && c.args.id === "w2")!.args.data);
    expect(JSON.parse(again[1]).id).toBe(asked.id);
    answer("w3", { isomers: ["round"] });
    await ticks();
    expect(round.value).toEqual({ isomers: ["round"] });
  });
});
