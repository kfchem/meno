// A plugin's worker in a stand-in app: its questions kept on the host and handed over one at a time, each one's time from its
// hand-over, and a question past its time or let go of ending only the worker on it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PythonPlugin } from "../calc/catalog";
import { ChemStopped, ChemTimeout } from "../roles/client";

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

const { workerOf, stopWorker } = await import("./process");

const demo = { id: "demo", name: "Demo", profile: "plugin-demo", worker: "plugins/demo/1.0.0/worker.py" } as unknown as PythonPlugin;

const ticks = async (n = 200) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
const ready = (id: string) => emit("ext:stdout", { id, line: JSON.stringify({ event: "ready", version: "1.0" }) });
const killed = (id: string) => calls.some((c) => c.cmd === "ext_kill" && c.args.id === id);
/** The questions handed to a sidecar, in order. */
const sentTo = (id: string) => calls.filter((c) => c.cmd === "ext_stdin" && c.args.id === id).map((c) => JSON.parse(String(c.args.data)) as { id: number; op: string });
/** A sidecar's answer to the question it was last handed. */
const answer = (id: string, result: unknown = {}) => {
  const all = sentTo(id);
  const q = all[all.length - 1];
  emit("ext:stdout", { id, line: JSON.stringify({ id: q.id, ok: true, result }) });
};
async function started() {
  const asked = workerOf(demo);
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
    await stopWorker("demo");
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
  });

  it("ends only the worker on a question past its time: that question fails, and what waits goes to a worker started in its place", async () => {
    const { chem } = await started();
    const held = outcome(chem.request("analyse", { molblock: "A" }, 1_000));
    const next = outcome(chem.request("from_smiles", { smiles: "CCO" }));
    await vi.advanceTimersByTimeAsync(1_001);
    expect(held.error).toBeInstanceOf(ChemTimeout);
    expect(killed("w1")).toBe(true);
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
    expect(killed("w1")).toBe(true);
    // (the SMILES not failed: asked of the worker started in its place)
    expect(read).toEqual({});
    ready("w2");
    await ticks();
    expect(sentTo("w2").map((q) => q.op)).toEqual(["from_smiles"]);
    answer("w2", { molblock: "T" });
    await ticks();
    expect(read.value).toEqual({ molblock: "T" });
  });
});
