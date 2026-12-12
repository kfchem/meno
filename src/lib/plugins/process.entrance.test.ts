import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The outside entrance's worker, scripted: the backend as the test has it - the workers started, each line sent each, and what
 * each says, said by the test (docs/PLUGINS.md, *The contract*: `listen` and its events). No listener runs.
 */
const backend = {
  spawned: [] as string[],
  killed: [] as string[],
  sent: [] as { id: string; q: { id: number; op: string; key?: number; [k: string]: unknown } }[],
  /** Each question answered at once, ok - or left for the test to answer. */
  answering: true,
};
const listeners = new Map<string, Set<(e: { payload: string }) => void>>();
const emit = (event: string, payload: unknown) => listeners.get(event)?.forEach((f) => f({ payload: JSON.stringify(payload) }));
/** A worker saying a line, as it writes one to its standard output. */
const says = (id: string, line: unknown) => emit("ext:stdout", { id, line: typeof line === "string" ? line : JSON.stringify(line) });

vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args: { id?: string; data?: string }) => {
    if (cmd === "ext_spawn_sidecar") {
      const id = `w${backend.spawned.length + 1}`;
      backend.spawned.push(id);
      setTimeout(() => says(id, { event: "ready", version: "1" }), 10);
      return id;
    }
    if (cmd === "ext_stdin") {
      const q = JSON.parse(args.data!);
      backend.sent.push({ id: args.id!, q });
      if (backend.answering) setTimeout(() => says(args.id!, { id: q.id, ok: true, result: {} }), 10);
      return undefined;
    }
    if (cmd === "ext_kill") {
      backend.killed.push(args.id!);
      emit("ext:exit", { id: args.id });
      return undefined;
    }
    if (cmd === "jobs_list") return [];
    return undefined;
  },
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: async (event: string, f: (e: { payload: string }) => void) => {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)!.add(f);
    return () => listeners.get(event)!.delete(f);
  },
}));
vi.mock("@tauri-apps/api/path", () => ({ appLocalDataDir: async () => "/app", join: async (...parts: string[]) => parts.join("/") }));
vi.mock("../pyEnv", () => ({
  pyEnvReady: async () => true,
  ensurePyEnv: async () => "/env/bin/python",
  pluginFilesFolder: async () => null,
}));

import type { PythonPlugin } from "../calc/catalog";
import type { EntranceEvent } from "../roles/client";
import { IDLE_MS } from "./idle";
import { entranceEventOf, onEntranceEvent, stopWorker, workerOf } from "./process";

/** A made-up plugin that fills the outside entrance, and one that fills another role. */
const door = { id: "door", name: "Door", profile: "plugin-door", worker: "plugins/door/0.1.0/worker.py", roles: ["outside-entrance"], reads: [], writes: [] } as unknown as PythonPlugin;
const other = { id: "sketcher", name: "Sketcher", profile: "plugin-sketcher", worker: "plugins/sketcher/1.0.0/worker.py", roles: ["smiles"], reads: [], writes: [] } as unknown as PythonPlugin;

const TOOLS = [{ name: "look", does: "A picture of the frame.", takes: { type: "object", properties: {}, additionalProperties: false } }];
const listen = (key: number) => ({ key, at: "/run/meno-entrance/1/socket", tools: TOOLS, about: "A frame round a scheme" });

/** What each listening heard, by its key; and how each stops being heard. */
let heard: Map<number, EntranceEvent[]>;
let offs: (() => void)[];
const hearOn = (p: PythonPlugin, key: number, hear?: (e: EntranceEvent) => void) => {
  heard.set(key, []);
  offs.push(onEntranceEvent(p, key, hear ?? ((e) => heard.get(key)!.push(e))));
};

/** A worker of the plugin, started and ready. */
async function started(p = door) {
  const w = workerOf(p);
  await vi.advanceTimersByTimeAsync(20);
  return w;
}

/** A question asked, and its answer let come: the scripted worker answers each after 10 ms. */
async function asked<T>(q: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(20);
  return q;
}

/** The last question sent, of an op. */
const lastSent = (op: string) => [...backend.sent].reverse().find((s) => s.q.op === op);
/** A question left for the test to answer, answered. */
const answer = (op: string, said: Record<string, unknown> = { ok: true, result: {} }) => {
  const s = lastSent(op)!;
  says(s.id, { id: s.q.id, ...said });
};

describe("the outside entrance's worker, heard", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(backend, { spawned: [], killed: [], sent: [], answering: true });
    heard = new Map();
    offs = [];
  });
  afterEach(async () => {
    offs.forEach((off) => off());
    await stopWorker(door.id);
    await stopWorker(other.id);
    vi.useRealTimers();
  });

  it("gives each event to what listens under its key alone, once its listen is answered", async () => {
    const w = await started();
    hearOn(door, 1);
    hearOn(door, 2);
    // (before its listen is answered: nothing open, nothing heard)
    says(w.id, { event: "call", key: 1, conn: 1, n: 1, tool: "look", args: {} });
    await asked(w.chem.request("listen", listen(1)));
    await asked(w.chem.request("listen", listen(2)));
    expect(backend.sent.map((s) => [s.q.op, s.q.key])).toEqual([
      ["listen", 1],
      ["listen", 2],
    ]);
    says(w.id, { event: "open", key: 1, conn: 1 });
    says(w.id, { event: "call", key: 1, conn: 1, n: 1, tool: "look", args: {} });
    // (nothing taken from an event but what it holds)
    says(w.id, { event: "open", key: 2, conn: 4, more: "said besides" });
    // (a call whose arguments name a thing by its id is still a call, not an answer)
    says(w.id, { event: "call", key: 2, conn: 4, n: 7, tool: "get", args: { id: "structure:3" } });
    says(w.id, { event: "call", key: 2, conn: 4, n: 8, tool: "find" });
    says(w.id, { event: "closed", key: 1, conn: 1 });
    // (a key no one listens under, and none was opened)
    says(w.id, { event: "call", key: 3, conn: 1, n: 1, tool: "look" });
    expect(heard.get(1)).toEqual([
      { event: "open", key: 1, conn: 1 },
      { event: "call", key: 1, conn: 1, n: 1, tool: "look", args: {} },
      { event: "closed", key: 1, conn: 1 },
    ]);
    expect(heard.get(2)).toEqual([
      { event: "open", key: 2, conn: 4 },
      { event: "call", key: 2, conn: 4, n: 7, tool: "get", args: { id: "structure:3" } },
      { event: "call", key: 2, conn: 4, n: 8, tool: "find" },
    ]);
  });

  it("hears no other plugin's events, under the same key or any, and lets none be listened to", async () => {
    const w = await started();
    const o = await started(other);
    hearOn(door, 1);
    await asked(w.chem.request("listen", listen(1)));
    // (a plugin that does not fill the role: its listen is a question like any, and opens nothing)
    await asked(o.chem.request("listen", listen(1)));
    says(o.id, { event: "open", key: 1, conn: 1 });
    says(o.id, { event: "call", key: 1, conn: 1, n: 1, tool: "look", args: {} });
    expect(heard.get(1)).toEqual([]);
    expect(() => onEntranceEvent(other, 1, () => {})).toThrow("Sketcher does not fill the outside entrance");
  });

  it("drops a line no question waits for that is no event it knows - and leaves the question that waits to its own answer", async () => {
    const w = await started();
    hearOn(door, 1);
    hearOn(door, 9);
    await asked(w.chem.request("listen", listen(1)));
    backend.answering = false;
    let got: unknown = "waiting";
    void w.chem.request("opened", { key: 1, conn: 1, ok: true }).then((r) => (got = r));
    await vi.advanceTimersByTimeAsync(0);
    const dropped: unknown[] = [
      "not a line of JSON",
      "[1, 2]",
      { event: "ping", key: 1, conn: 1 },
      { event: "listening", key: 1 },
      { id: 999, ok: true, result: {} },
      // (an event with an id is an answer's line, not an event)
      { id: 999, event: "call", key: 1, conn: 1, n: 1, tool: "look" },
      // (a call not as the contract has it)
      { event: "call", key: 1, conn: 1, n: 1 },
      { event: "call", key: 1, conn: 1, n: 1, tool: "" },
      { event: "call", key: 1, conn: 1, n: 1, tool: 3 },
      { event: "call", key: 1, conn: 1, n: 1, tool: "look", args: [1] },
      { event: "call", key: 1, conn: 1, n: 1, tool: "look", args: "{}" },
      { event: "call", key: "1", conn: 1, n: 1, tool: "look" },
      { event: "call", key: 1, conn: -1, n: 1, tool: "look" },
      { event: "call", key: 1, conn: 1, n: 1.5, tool: "look" },
      { event: "call", conn: 1, n: 1, tool: "look" },
      // (an open or a closed naming no connection, or no whole one)
      { event: "open", key: 1 },
      { event: "open", key: 1, conn: "1" },
      { event: "closed", key: 1 },
      { event: "closed", key: 1, conn: 1.5 },
    ];
    for (const line of dropped) says(w.id, line);
    // (an event as the contract has it, under a key listened to but never opened by a listen)
    says(w.id, { event: "call", key: 9, conn: 1, n: 1, tool: "look" });
    await vi.advanceTimersByTimeAsync(0);
    expect(heard.get(1)).toEqual([]);
    expect(heard.get(9)).toEqual([]);
    expect(got).toBe("waiting");
    answer("opened", { ok: true, result: { took: true } });
    await vi.advanceTimersByTimeAsync(0);
    expect(got).toEqual({ took: true });
    // (the reader alone, as the contract has it)
    expect(dropped.map((l) => entranceEventOf(typeof l === "string" ? l : JSON.stringify(l)))).toEqual(dropped.map(() => null));
  });

  it("holds no other question back while it listens, however long: each is handed over at once, and answered", async () => {
    const w = await started();
    hearOn(door, 1);
    backend.answering = false;
    const listened = w.chem.request("listen", listen(1));
    await vi.advanceTimersByTimeAsync(0);
    answer("listen");
    await listened;
    // (an hour of listening, the program quiet)
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    says(w.id, { event: "open", key: 1, conn: 1 });
    const opened = w.chem.request("opened", { key: 1, conn: 1, ok: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(lastSent("opened")?.q).toMatchObject({ op: "opened", key: 1, conn: 1, ok: true });
    answer("opened");
    await opened;
    for (const n of [1, 2, 3]) {
      says(w.id, { event: "call", key: 1, conn: 1, n, tool: "look", args: {} });
      const answered = w.chem.request("answered", { key: 1, conn: 1, n, ok: true, answer: { shows: [] } });
      await vi.advanceTimersByTimeAsync(0);
      // (handed over at once - nothing on the worker before it - and an event heard meanwhile is no answer to it)
      expect(lastSent("answered")?.q).toMatchObject({ op: "answered", key: 1, conn: 1, n, ok: true, answer: { shows: [] } });
      says(w.id, { event: "call", key: 1, conn: 1, n: 100 + n, tool: "look" });
      answer("answered", { ok: true, result: { n } });
      expect(await answered).toEqual({ n });
      await vi.advanceTimersByTimeAsync(20 * 60_000);
    }
    // (the tools changed, a right switched: a question like the rest, answered at once)
    const tools = w.chem.request("tools", { key: 1, tools: [] });
    await vi.advanceTimersByTimeAsync(0);
    answer("tools");
    await tools;
    expect(backend.sent.map((s) => s.q.op)).toEqual(["listen", "opened", "answered", "answered", "answered", "tools"]);
    expect(heard.get(1)!.map((e) => (e.event === "call" ? e.n : e.event))).toEqual(["open", 1, 101, 2, 102, 3, 103]);
    expect(backend.killed).toEqual([]);
  });

  it("keeps a worker that listens however quiet it is, and stops it 15 minutes after its unlisten", async () => {
    const w = await started();
    hearOn(door, 1);
    await asked(w.chem.request("listen", listen(1)));
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    expect(backend.killed).toEqual([]);
    await vi.advanceTimersByTimeAsync(IDLE_MS * 3);
    expect(backend.killed).toEqual([]);
    const stopped = w.chem.request("unlisten", { key: 1 });
    await vi.advanceTimersByTimeAsync(20);
    await stopped;
    offs.pop()!();
    await vi.advanceTimersByTimeAsync(IDLE_MS - 1000);
    expect(backend.killed).toEqual([]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(backend.killed).toEqual(["w1"]);
  });

  it("holds nothing for a listen refused, nor for one whose unlisten was asked before it was answered", async () => {
    const w = await started();
    hearOn(door, 1);
    hearOn(door, 2);
    backend.answering = false;
    const refused = w.chem.request("listen", listen(1)).catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(0);
    answer("listen", { ok: false, error: "The folder is not the person's alone" });
    expect(await refused).toBe("The folder is not the person's alone");
    // (asked, then stopped before its answer: the answer opens nothing)
    const late = w.chem.request("listen", listen(2));
    await vi.advanceTimersByTimeAsync(0);
    const unlisten = w.chem.request("unlisten", { key: 2 });
    answer("listen");
    await late;
    await vi.advanceTimersByTimeAsync(0);
    answer("unlisten");
    await unlisten;
    says(w.id, { event: "call", key: 1, conn: 1, n: 1, tool: "look" });
    says(w.id, { event: "call", key: 2, conn: 1, n: 1, tool: "look" });
    expect(heard.get(1)).toEqual([]);
    expect(heard.get(2)).toEqual([]);
    await vi.advanceTimersByTimeAsync(IDLE_MS);
    expect(backend.killed).toEqual(["w1"]);
  });

  it("ends a listening with the worker it was open on: the one started in its place hears none of it, and is not held for it", async () => {
    const w = await started();
    hearOn(door, 1);
    await asked(w.chem.request("listen", listen(1)));
    // (gone of itself)
    emit("ext:exit", { id: w.id });
    const again = await started();
    expect(again.id).toBe("w2");
    says("w2", { event: "call", key: 1, conn: 1, n: 1, tool: "look" });
    // (nor is the one gone heard, should a late line of it come)
    says("w1", { event: "call", key: 1, conn: 1, n: 1, tool: "look" });
    expect(heard.get(1)).toEqual([]);
    await vi.advanceTimersByTimeAsync(IDLE_MS);
    expect(backend.killed).toEqual(["w2"]);
  });

  it("goes on hearing when what hears an event fails", async () => {
    const w = await started();
    const got: number[] = [];
    hearOn(door, 1, (e) => {
      if (e.event === "call" && e.n === 1) throw new Error("not now");
      if (e.event === "call") got.push(e.n);
    });
    await asked(w.chem.request("listen", listen(1)));
    says(w.id, { event: "call", key: 1, conn: 1, n: 1, tool: "look" });
    says(w.id, { event: "call", key: 1, conn: 1, n: 2, tool: "look" });
    expect(got).toEqual([2]);
    expect(await asked(w.chem.request("tools", { key: 1, tools: [] }))).toEqual({});
  });

  it("hears one listening under each key, a whole number", () => {
    hearOn(door, 4);
    expect(() => onEntranceEvent(door, 4, () => {})).toThrow("Door's listening 4 is heard already");
    for (const key of [-1, 1.5, Number.NaN]) expect(() => onEntranceEvent(door, key, () => {}), String(key)).toThrow("A listening's key is a whole number");
    // (stopped hearing: heard again by another)
    offs.pop()!();
    expect(() => hearOn(door, 4)).not.toThrow();
  });
});
