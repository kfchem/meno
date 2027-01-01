/**
 * Two conversations that talk through one plugin (docs/CONVERSATIONS.md, *Talking through a plugin*): its worker is on one request at
 * a time, and the other waits. What waits is made as it is handed over, so that what the person switched off meanwhile holds for it.
 * Through the page's own store, the plugin's own queue and a stand-in for the backend.
 */
import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";

type Heard = (e: { payload: string }) => void;
const listeners = new Map<string, Set<Heard>>();
const emit = (name: string, payload: unknown) => listeners.get(name)?.forEach((f) => f({ payload: JSON.stringify(payload) }));
/** What the backend was asked: the converse requests handed to a worker, and the workers stopped. */
const handed: { worker: string; q: { id: number; said: { by: string; text?: string; tool?: string; answer?: unknown }[]; tools: { name: string }[] } }[] = [];
const killed: string[] = [];
let started = 0;
/** Why the backend refuses to hand a converse request over, where it does: no key kept. */
let refuses: string | null = null;

vi.mock("@tauri-apps/api/event", () => ({
  listen: async (name: string, f: Heard) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name)!.add(f);
    return () => void listeners.get(name)!.delete(f);
  },
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args: { id: string; request: string }) => {
    if (cmd === "ext_spawn_sidecar") {
      const id = `w${++started}`;
      setTimeout(() => emit("ext:stdout", { id, line: JSON.stringify({ event: "ready", version: "1" }) }), 0);
      return id;
    }
    if (cmd === "ext_converse" && refuses) throw refuses;
    if (cmd === "ext_converse") handed.push({ worker: args.id, q: JSON.parse(args.request) });
    if (cmd === "ext_kill") {
      killed.push(args.id);
      queueMicrotask(() => emit("ext:exit", { id: args.id }));
    }
    return cmd === "jobs_list" ? [] : undefined;
  },
}));
vi.mock("@tauri-apps/api/path", () => ({ appLocalDataDir: async () => "/data", join: async (...p: string[]) => p.join("/") }));
vi.mock("../../../../lib/pyEnv", () => ({ pyEnvReady: async () => true, ensurePyEnv: async () => "/env/bin/python", pluginFilesFolder: async () => null }));

import type { PythonPlugin } from "../../../../lib/calc/catalog";
import { useNetwork, type NetConnection } from "../../../../lib/net/network";
import { stopWorker, workerOf, workerRunning } from "../../../../lib/plugins/process";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { setConnectionMaker } from "./connections";
import { modelConnection, modelPurpose } from "./modelConnection";
import { addConversation, updateConversation } from "./ops";
import { callLine, exchangeRows } from "./said";
import { appsJobs } from "../../../../test/appsJobs";
import { appsPlugins } from "../../../../test/appsPlugins";

appsJobs();
appsPlugins();

const plugin = { id: "talker", name: "Talker", profile: "plugin-talker", worker: "worker.py", roles: ["language-model"], reads: [], writes: [], long: [], roleHosts: { "language-model": ["api.example.com"] }, roleOptions: {} } as unknown as PythonPlugin;
const NOT_READ = "This conversation may not read the page";

/** Two conversations, methanol in the second's frame; `answer(k, ...)` gives the reply to the k-th request handed over. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: { atoms: [{ id: 1, el: "C", x: 0, y: 0, r: 0.3 }, { id: 2, el: "O", x: 1.5, y: 0, r: 0.3 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 as const }] }, nextId: 30 }));
  doc.edit("conversations", (d) => addConversation(addConversation(d, { x0: 1000, y0: 0, x1: 1060, y1: 40 }), { x0: -5, y0: -5, x1: 60, y1: 40 }));
  doc.edit("rights", (d) => updateConversation(d, 2, { rights: { read: true, propose: true } }));
  setConnectionMaker(() => modelConnection(plugin, { ask: async () => true, allowed: () => true, worker: workerOf, running: workerRunning, stop: stopWorker, options: () => ({}), connections: () => [] }));
  const of = (id: number) => doc.getState().conversations!.find((c) => c.id === id)!;
  return {
    doc,
    store,
    of,
    send: (id: number, words: string) => store.getState().sendToConversation(id, words),
    rows: (id: number) => exchangeRows(of(id).said).map((r) => (r.kind === "call" ? callLine(r.call, r.answer) : "text" in r.said ? r.said.text : "")),
  };
}
const answer = (k: number, result: unknown) => emit("ext:stdout", { id: handed[k].worker, line: JSON.stringify({ id: handed[k].q.id, ok: true, result }) });
const until = (n: number) => vi.waitFor(() => expect(handed).toHaveLength(n));
const settle = () => new Promise((r) => setTimeout(r, 10));

/** The second conversation reads methanol, and its next request waits behind the first's long one. */
async function waitingBehind() {
  const p = page();
  const second = p.send(2, "What is here?");
  await until(1);
  const first = p.send(1, "A long question");
  await settle();
  answer(0, { text: "", calls: [{ tool: "read", args: { id: "structure:1" } }] });
  await until(2);
  await vi.waitFor(() => expect(p.of(2).said.some((s) => s.by === "tool")).toBe(true));
  await settle();
  expect(handed.map((h) => h.q.said[0].text)).toEqual(["What is here?", "A long question"]);
  return { ...p, first, second };
}

afterEach(async () => {
  setConnectionMaker(() => null);
  await stopWorker("talker");
  handed.length = 0;
  killed.length = 0;
  refuses = null;
});

describe("a request that waits behind another conversation of the same plugin", () => {
  it("is made as it is handed over: May read switched off while it waited, it carries nothing read, and is logged only then", async () => {
    const p = await waitingBehind();
    // (nothing of it has gone: no entry in the send log, no mark)
    expect(p.of(2).sent).toHaveLength(1);
    expect(p.of(2).said.flatMap((s) => (s.by === "tool" ? [!!s.sent] : []))).toEqual([false]);
    p.store.getState().updateConversation(2, { rights: { read: false } });
    answer(1, { text: "A long answer" });
    await until(3);
    expect(handed[2].q.said.filter((s) => s.by === "tool").map((s) => s.answer)).toEqual([NOT_READ]);
    expect(handed[2].q.tools.map((t) => t.name)).toEqual(["put", "change"]);
    answer(2, { text: "I see." });
    await Promise.all([p.first, p.second]);
    expect(p.rows(1)).toEqual(["A long question", "A long answer"]);
    expect(p.rows(2)).toEqual(["What is here?", `Not done: ${NOT_READ}`, "I see."]);
    expect(p.of(2).sent.map((s) => s.things)).toEqual([[], []]);
  });

  it("left as it may read: it carries what was read, logged as it goes", async () => {
    const p = await waitingBehind();
    answer(1, { text: "A long answer" });
    await until(3);
    expect(JSON.stringify(handed[2].q.said)).toContain("mappedSmiles");
    answer(2, { text: "Methanol." });
    await Promise.all([p.first, p.second]);
    expect(p.of(2).sent.map((s) => s.things.map((t) => t.id))).toEqual([[], ["structure:1"]]);
  });

  it("is not handed over where its conversation is taken away meanwhile, and the other goes on", async () => {
    const p = await waitingBehind();
    while (p.doc.undo());
    answer(1, { text: "A long answer" });
    await Promise.all([p.first, p.second]);
    expect(handed).toHaveLength(2);
    expect(p.store.getState().talking[2]).toMatchObject({ running: false });
    expect(killed).toEqual([]);
  });

  it("stopped while it waits, it alone ends: the other's reply comes as it would, by the worker it was asked of", async () => {
    const p = await waitingBehind();
    p.store.getState().stopConversation(2);
    await p.second;
    expect(p.rows(2)).toEqual(["What is here?", "Read a structure in the frame · Done", "Stopped, as asked."]);
    expect(p.store.getState().talking[1]).toMatchObject({ running: true });
    answer(1, { text: "A long answer" });
    await p.first;
    expect(p.rows(1)).toEqual(["A long question", "A long answer"]);
    expect([handed.length, killed.length]).toEqual([2, 0]);
    // (nothing read had gone: May read switched off now, it does not)
    expect(p.of(2).said.flatMap((s) => (s.by === "tool" ? [!!s.sent] : []))).toEqual([false]);
  });

  it("the other stopped, its reply under way: what waits goes to a worker started afresh, and is answered", async () => {
    const p = await waitingBehind();
    p.store.getState().stopConversation(1);
    await p.first;
    expect(p.rows(1)).toEqual(["A long question", "Stopped, as asked."]);
    await until(3);
    expect(killed).toEqual([handed[1].worker]);
    expect(handed[2].worker).not.toBe(handed[1].worker);
    answer(2, { text: "Methanol." });
    await p.second;
    expect(p.rows(2)).toEqual(["What is here?", "Read a structure in the frame · Done", "Methanol."]);
  });
});

describe("a request that surely never left, through Meno's own steps", () => {
  const purpose = modelPurpose("talker", ["api.example.com"]);
  const tried = (id: number, more: Partial<NetConnection> = {}): NetConnection => ({ id, purpose, host: "api.example.com", port: 443, started: id, ended: id, sent: 0, received: 0, outcome: "failed", reason: "no address", ...more });
  afterEach(() => useNetwork.setState({ available: false, granted: [], connections: [] }));

  it.each(["no key kept", "no such host", "a host that answered, and broke off"] as const)("%s: what was read is said to have been sent only where a byte of it went", async (how) => {
    // (another purpose's connection beside it says nothing of this one)
    useNetwork.setState({ available: true, granted: [purpose], connections: [tried(1, { purpose: "ccd", sent: 80, outcome: "open", ended: null })] });
    const p = page();
    setConnectionMaker(() => modelConnection(plugin));
    const done = p.send(2, "What is here?");
    await until(1);
    const why = how === "no key kept" ? "No key is kept for talker: add it in Settings, Conversations" : "Talker could not reach api.example.com";
    if (how === "no key kept") refuses = why;
    answer(0, { text: "", calls: [{ tool: "read", args: { id: "structure:1" } }] });
    if (how !== "no key kept") {
      await until(2);
      useNetwork.setState((s) => ({ connections: [...s.connections, tried(2, how === "no such host" ? {} : { sent: 700, outcome: "done" })] }));
      emit("ext:stdout", { id: handed[1].worker, line: JSON.stringify({ id: handed[1].q.id, ok: false, error: why }) });
    }
    await done;
    const went = how.startsWith("a host");
    expect(p.rows(2)).toEqual(["What is here?", "Read a structure in the frame · Done", `The model could not be reached${went ? "" : ", and nothing was sent"}: ${why}`]);
    expect(p.of(2).sent.map((s) => s.things.map((t) => t.id))).toEqual(went ? [[], ["structure:1"]] : [[]]);
    expect(p.of(2).said.flatMap((s) => (s.by === "tool" ? [s.sent] : []))).toEqual([went ? [{ id: "talker", to: "api.example.com" }] : undefined]);
  });
});
