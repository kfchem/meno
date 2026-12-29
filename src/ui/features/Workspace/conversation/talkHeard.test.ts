// Held beside talk.test.ts: the words of a reply that comes quickly are shown while it comes, not only once it pauses; and a reply stopped before it said anything keeps no empty reply of the model's.
import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { setConnectionMaker } from "./connections";
import { HEARD_MS } from "../store/slices/conversationsSlice";
import { modelConnection, type ModelSteps } from "./modelConnection";
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import type { PluginWorker } from "../../../../lib/plugins/process";
import type { Connection, ModelReply } from "./turn";

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation({ x0: 0, y0: 0, x1: 60, y1: 40 })!;
  store.getState().readConversation(id);
  return { doc, store, id };
}
afterEach(() => setConnectionMaker(() => null));

/** A connection whose reply the test says part by part, and ends. */
function coming() {
  let heard: ((t: string) => void) | undefined;
  let answer!: (r: ModelReply) => void;
  let ended!: (e: Error) => void;
  const connection: Connection = {
    id: "coming",
    to: "this computer",
    send: (_r, h) => {
      heard = h;
      return new Promise<ModelReply>((go, fail) => {
        answer = go;
        ended = fail;
      });
    },
    stop: (why) => ended(new Error(why)),
  };
  return { connection, say: (t: string) => heard!(t), answer: (r: ModelReply) => answer(r), started: () => heard !== undefined };
}

describe("a reply coming in", () => {
  it("is shown while parts keep coming faster than the wait between showings, and shown anew no oftener than that wait", async () => {
    vi.useFakeTimers();
    try {
      const { store, id } = page();
      const m = coming();
      setConnectionMaker(() => m.connection);
      const sent = store.getState().sendToConversation(id, "Tell me");
      await vi.waitFor(() => expect(m.started()).toBe(true));
      // (a part each HEARD_MS / 3, for four waits: the words so far are shown by the second, and shown anew no oftener than each wait)
      const shown: string[] = [];
      const off = store.subscribe((state) => {
        const h = state.talking[id]?.heard;
        if (h && h !== shown[shown.length - 1]) shown.push(h);
      });
      for (let k = 0; k < 12; k++) {
        m.say(`w${k} `);
        vi.advanceTimersByTime(HEARD_MS / 3);
      }
      off();
      expect(store.getState().talking[id]?.heard).toMatch(/^w0 w1 /);
      expect(shown.length).toBeGreaterThanOrEqual(2);
      expect(shown.length).toBeLessThanOrEqual(5);
      m.answer({ text: "done" });
      await sent;
    } finally {
      vi.useRealTimers();
    }
  });

  it("stopped before it said anything, leaves no empty reply of the model's, only that it stopped", async () => {
    const { store, doc, id } = page();
    const m = coming();
    setConnectionMaker(() => m.connection);
    const sent = store.getState().sendToConversation(id, "Tell me");
    await vi.waitFor(() => expect(m.started()).toBe(true));
    store.getState().stopConversation(id);
    await sent;
    const said = doc.getState().conversations![0].said;
    expect(said.filter((s) => s.by === "model")).toEqual([]);
    expect(said.slice(-1)[0]).toMatchObject({ by: "meno", text: "Stopped, as asked." });
  });
});

describe("a message stopped before it went out", () => {
  const plugin = { id: "talker", name: "Talker", roleHosts: { "language-model": ["api.example.com"] }, roleOptions: {} } as unknown as PythonPlugin;

  /** A page talking through a plugin whose question waits, or whose worker starts, till `go(yes)`; the messages that went out. */
  function through(at: "consent" | "start") {
    const { doc, store, id } = page();
    let go!: (yes: boolean) => void;
    const gate = new Promise<boolean>((r) => (go = r));
    const out: string[][] = [];
    const worker = {
      chem: {
        // (as the client does: the request made as it is handed over)
        request: async (_op: string, args: () => { said: { by: string; text: string }[] }) => {
          out.push(args().said.filter((s) => s.by === "person").map((s) => s.text));
          return { text: "It is ethanol." };
        },
      },
    } as unknown as PluginWorker;
    const s: ModelSteps = {
      ask: async () => (at === "consent" ? gate : true),
      allowed: () => at === "start",
      worker: async () => {
        if (at === "start") await gate;
        return worker;
      },
      running: () => false,
      stop: async () => undefined,
      options: () => ({}),
      connections: () => [],
    };
    const connection = modelConnection(plugin, s);
    setConnectionMaker(() => connection);
    const kept = () => doc.getState().conversations![0];
    return { store, id, go, out, kept, send: (words: string) => store.getState().sendToConversation(id, words) };
  }
  const said = (c: { said: readonly { by: string; text?: string }[] }) => c.said.map((s) => `${s.by}: ${s.text}`);

  it.each(["consent", "start"] as const)("ends there, says so, and is in no send log; the next goes at once - held at the %s", async (at) => {
    const t = through(at);
    const first = t.send("What is this?");
    await vi.waitFor(() => expect(t.store.getState().talking[t.id]?.running).toBe(true));
    t.store.getState().stopConversation(t.id);
    await first;
    expect(t.store.getState().talking[t.id]?.running).toBe(false);
    expect(said(t.kept())).toEqual(["person: What is this?", "meno: Stopped, as asked."]);
    expect(t.kept().sent).toEqual([]);
    const second = t.send("And its name?");
    t.go(true);
    await second;
    // (one request, the second's; what was said before goes with it, as ever)
    expect(t.out).toEqual([["What is this?", "And its name?"]]);
    expect(said(t.kept()).slice(2)).toEqual(["person: And its name?", "model: It is ethanol."]);
    expect(t.kept().sent.map((s) => s.to)).toEqual(["api.example.com"]);
  });

  it("is in no send log where the person did not allow it, and is once where they did", async () => {
    const no = through("consent");
    const refused = no.send("What is this?");
    no.go(false);
    await refused;
    expect(no.out).toEqual([]);
    expect(no.kept().sent).toEqual([]);
    expect(said(no.kept())[1]).toBe("meno: The model could not be reached: Nothing was sent: sending to api.example.com was not allowed.");
    const yes = through("consent");
    const sent = yes.send("What is this?");
    yes.go(true);
    await sent;
    expect(yes.out).toHaveLength(1);
    expect(yes.kept().sent).toHaveLength(1);
  });
});
