import { describe, expect, it, vi } from "vitest";
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import type { NetConnection } from "../../../../lib/net/network";
import type { PluginWorker } from "../../../../lib/plugins/process";
import { WorkerQueue } from "../../../../lib/plugins/queue";
import { ChemClient, ChemStopped } from "../../../../lib/roles/client";
import { consentOf, modelConnection, nothingWent, NOT_READ, REPLY_MS, replyOf, silentSaid, type ModelSteps } from "./modelConnection";
import { NeverLeft } from "./turn";

const plugin = { id: "talker", name: "Talker", roleHosts: { "language-model": ["api.example.com", "files.example.com"] }, roleOptions: {} } as unknown as PythonPlugin;

const request = { told: "Meno's words", said: [{ by: "person" as const, text: "What is this?", at: 1 }], tools: [{ name: "look" as const, does: "looks at the page", takes: { type: "object" as const, properties: { names: { type: "boolean" as const } }, additionalProperties: false as const } }] };

/** Meno's steps as the test has them: whether the person says yes, whether it was allowed before, the worker's answer - and what was done. */
function steps(o: { yes?: boolean; before?: boolean; running?: boolean; answer?: unknown; parts?: string[]; held?: Promise<void>; connections?: () => NetConnection[] } = {}) {
  const done: string[] = [];
  const conversed: unknown[] = [];
  const worker = {
    chem: {
      // (as the client does: the request made as it is handed over - and, let go of, failing at once)
      request: vi.fn(async (op: string, args: () => unknown, { ms, signal }: { ms: number; signal: AbortSignal }, heard?: (t: string) => void) => {
        const letGo = new Promise<never>((_, reject) => signal.addEventListener("abort", () => (done.push("let go of"), reject(new ChemStopped(`Talker was asked to stop ${op}`)))));
        letGo.catch(() => undefined);
        conversed.push(args());
        done.push(`ask ${op} ${ms}`);
        for (const part of o.parts ?? []) heard?.(part);
        if (o.held) await Promise.race([o.held, letGo]);
        return o.answer ?? { text: "It is ethanol." };
      }),
    },
  } as unknown as PluginWorker;
  const s: ModelSteps = {
    ask: async (r) => {
      done.push(`consent ${r.purpose}`);
      return o.yes ?? true;
    },
    allowed: () => o.before ?? false,
    worker: async () => {
      done.push("worker");
      return worker;
    },
    running: () => o.running ?? false,
    stop: async (p) => void done.push(`stop ${p}`),
    options: () => ({ model: "small" }),
    connections: () => o.connections?.() ?? [],
  };
  return { s, done, conversed };
}

describe("a conversation's connection through a model's plugin", () => {
  it("asks first whether it may go to the plugin's hosts, saying what goes there", () => {
    expect(consentOf(plugin)).toEqual({
      purpose: "model:talker@api.example.com,files.example.com",
      title: "Send this conversation to api.example.com and files.example.com, for Talker?",
      detail: "What is said in it, and what it is given, goes there.",
      sources: ["Talker: api.example.com, files.example.com"],
      hosts: ["api.example.com", "files.example.com"],
    });
    const c = modelConnection(plugin, steps().s);
    expect([c.id, c.to]).toEqual(["talker", "api.example.com, files.example.com"]);
  });

  it("sends the request as converse - no key of the page's in it - with the plugin's options, and reads the answer", async () => {
    const t = steps({ before: true });
    expect(await modelConnection(plugin, t.s).send(() => request)).toEqual({ text: "It is ethanol." });
    expect(t.done).toEqual(["consent model:talker@api.example.com,files.example.com", "worker", `ask converse ${REPLY_MS}`]);
    // (a reply waited for 10 minutes - whole, or from the last of its words as they come, which it may send: `stream`)
    expect(REPLY_MS).toBe(600_000);
    expect(t.conversed).toEqual([{ ...request, options: { model: "small" }, stream: true }]);
    expect(JSON.stringify(t.conversed)).not.toContain("key");
  });

  it("sends nothing on a no: the worker never asked", async () => {
    const t = steps({ yes: false });
    await expect(modelConnection(plugin, t.s).send(() => request)).rejects.toThrow("Nothing was sent: sending to api.example.com and files.example.com was not allowed.");
    expect(t.done).toEqual(["consent model:talker@api.example.com,files.example.com"]);
  });

  it("starts again a worker begun before it was allowed - it went out nowhere - and only then", async () => {
    const first = steps({ before: false, running: true });
    await modelConnection(plugin, first.s).send(() => request);
    expect(first.done).toEqual(["consent model:talker@api.example.com,files.example.com", "stop talker", "worker", `ask converse ${REPLY_MS}`]);
    const later = steps({ before: true, running: true });
    await modelConnection(plugin, later.s).send(() => request);
    expect(later.done).not.toContain("stop talker");
  });

  it("asks again once the plugin names other hosts: a yes is for the hosts it was given for", async () => {
    // (as askToConnect asks: only where the purpose is not allowed already - and a yes allows it)
    const asked: string[] = [];
    const allowed = new Set<string>();
    const s: ModelSteps = {
      ...steps().s,
      ask: async (r) => {
        if (!allowed.has(r.purpose)) {
          asked.push(r.title);
          allowed.add(r.purpose);
        }
        return true;
      },
      allowed: (purpose) => allowed.has(purpose),
    };
    await modelConnection(plugin, s).send(() => request);
    await modelConnection(plugin, s).send(() => request);
    // (the same hosts in another order: the same yes)
    const reordered = { ...plugin, roleHosts: { "language-model": ["files.example.com", "api.example.com"] } } as unknown as PythonPlugin;
    await modelConnection(reordered, s).send(() => request);
    expect(asked).toEqual(["Send this conversation to api.example.com and files.example.com, for Talker?"]);
    // (updated: its manifest names another host - asked again, by the hosts it names now)
    const updated = { ...plugin, roleHosts: { "language-model": ["api.example.com", "other.example.net"] } } as unknown as PythonPlugin;
    await modelConnection(updated, s).send(() => request);
    expect(asked).toEqual(["Send this conversation to api.example.com and files.example.com, for Talker?", "Send this conversation to api.example.com and other.example.net, for Talker?"]);
    expect([...allowed]).toEqual(["model:talker@api.example.com,files.example.com", "model:talker@api.example.com,other.example.net"]);
  });

  it("leaves a running worker as it is once its hosts are allowed - asked by the purpose that names them", async () => {
    // (as Meno has it: allowed by the purpose its consent gives, its worker running)
    const allowed = new Set([consentOf(plugin).purpose]);
    const t = steps({ running: true });
    const s: ModelSteps = { ...t.s, allowed: (purpose) => allowed.has(purpose) };
    await modelConnection(plugin, s).send(() => request);
    await modelConnection(plugin, s).send(() => request);
    expect(t.done.filter((d) => d.startsWith("stop"))).toEqual([]);
  });

  it("refuses an answer it does not read", async () => {
    await expect(modelConnection(plugin, steps({ before: true, answer: { words: "hi" } }).s).send(() => request)).rejects.toThrow(NOT_READ);
  });
});

describe("a request stopped before it went out", () => {
  /** A connection held at `at` - the person's answer, or its worker's start - till `go`; what went out by it, and how often its worker was stopped. */
  function heldAt(at: "consent" | "start") {
    let go!: () => void;
    const gate = new Promise<void>((r) => (go = r));
    const out: string[] = [];
    const seen = { asked: 0, taken: 0, stopped: 0 };
    let granted = at === "start";
    const worker = {
      chem: {
        request: async (_op: string, args: () => { said: { text: string }[] }) => {
          const { said } = args();
          out.push(said[0].text);
          return { text: `To: ${said[0].text}` };
        },
      },
    } as unknown as PluginWorker;
    const s: ModelSteps = {
      ask: async (_r, signal) => {
        if (granted) return true;
        seen.asked++;
        signal.addEventListener("abort", () => seen.taken++);
        await gate;
        return (granted = true);
      },
      allowed: () => granted,
      worker: async () => {
        if (at === "start") await gate;
        return worker;
      },
      running: () => false,
      stop: async () => void seen.stopped++,
      options: () => ({}),
      connections: () => [],
    };
    return { c: modelConnection(plugin, s), go, out, seen };
  }
  const saying = (text: string) => () => ({ ...request, said: [{ by: "person" as const, text, at: 1 }] });

  it.each(["consent", "start"] as const)("ends at once in the words given, and never goes out - held at the %s", async (at) => {
    const t = heldAt(at);
    const went = vi.fn(saying("first"));
    const sent = t.c.send(went);
    await Promise.resolve();
    t.c.stop!("Stopped, as asked");
    // (at once: the yes, or the worker, not waited for)
    await expect(sent).rejects.toThrow("Stopped, as asked");
    t.go();
    await new Promise((r) => setTimeout(r, 0));
    expect(t.out).toEqual([]);
    expect(went).not.toHaveBeenCalled();
    // (its question taken back; its worker, starting or never asked for, left as it is)
    expect(t.seen).toEqual({ asked: at === "consent" ? 1 : 0, taken: at === "consent" ? 1 : 0, stopped: 0 });
  });

  it.each(["consent", "start"] as const)("lets the next message go at once, as its own and once - held at the %s", async (at) => {
    const t = heldAt(at);
    const first = t.c.send(saying("first")).catch((e: Error) => e.message);
    await Promise.resolve();
    t.c.stop!("Stopped, as asked");
    expect(await first).toBe("Stopped, as asked");
    const second = t.c.send(saying("second"));
    t.go();
    expect(await second).toEqual({ text: "To: second" });
    expect(t.out).toEqual(["second"]);
  });

  it("asks for the request as it goes out: after the yes and the start, once, before the reply", async () => {
    const t = steps({ yes: true });
    await modelConnection(plugin, t.s).send(() => (t.done.push("went"), request));
    expect(t.done.slice(-3)).toEqual(["worker", "went", `ask converse ${REPLY_MS}`]);
    const no = steps({ yes: false });
    await modelConnection(plugin, no.s).send(() => (no.done.push("went"), request)).catch(() => undefined);
    expect(no.done).not.toContain("went");
  });
});

describe("a model's plugin's answer, read strictly", () => {
  it("takes its words as they are - HTML or a picture's markdown left as text - and its calls, each with its arguments as an object", () => {
    expect(replyOf({ text: "<img src=x onerror=alert(1)> ![a](http://x/y.png)" })).toEqual({ text: "<img src=x onerror=alert(1)> ![a](http://x/y.png)" });
    expect(replyOf({ text: "", calls: [{ tool: "look" }, { tool: "add", args: { smiles: "CCO" } }] })).toEqual({ text: "", calls: [{ tool: "look" }, { tool: "add", args: { smiles: "CCO" } }] });
    expect(replyOf({ text: "ok", calls: [] })).toEqual({ text: "ok" });
    // (what its plugin keeps of the reply: taken as it is - opaque to Meno - within its bound)
    const keep = { content: [{ type: "thinking", thinking: "", signature: "abc" }, { type: "text", text: "ok" }] };
    expect(replyOf({ text: "ok", keep })).toEqual({ text: "ok", keep });
    expect(replyOf({ text: "", calls: [{ tool: "look" }], keep })).toEqual({ text: "", calls: [{ tool: "look" }], keep });
    expect(() => replyOf({ text: "ok", keep: "x".repeat(2_000_001) })).toThrow(NOT_READ);
  });

  it("refuses anything else, never guessing at it", () => {
    for (const bad of [null, "text", [], {}, { text: 3 }, { text: "x".repeat(1_000_001) }, { text: "", calls: {} }, { text: "", calls: [{}] }, { text: "", calls: [{ tool: "" }] }, { text: "", calls: [{ tool: "a", args: [] }] }, { text: "", calls: [{ tool: "a", args: "x" }] }, { text: "", calls: Array.from({ length: 65 }, () => ({ tool: "a" })) }])
      expect(() => replyOf(bad), JSON.stringify(bad)?.slice(0, 60)).toThrow(NOT_READ);
  });

  it("gives each part of the reply's words to what hears them, as the worker sends them", async () => {
    const parts: string[] = [];
    const t = steps({ before: true, parts: ["It is ", "ethanol."] });
    expect(await modelConnection(plugin, t.s).send(() => request, (p) => parts.push(p))).toEqual({ text: "It is ethanol." });
    expect(parts).toEqual(["It is ", "ethanol."]);
  });

  it("ends a reply under way on Stop - its request let go of, never the plugin's worker with others' on it - and stops nothing where none is under way", async () => {
    let go!: () => void;
    const t = steps({ before: true, held: new Promise<void>((r) => (go = r)) });
    const c = modelConnection(plugin, t.s);
    c.stop!("Stopped, as asked");
    expect(t.done).toEqual([]);
    const sent = c.send(() => request);
    await vi.waitFor(() => expect(t.done).toContain(`ask converse ${REPLY_MS}`));
    c.stop!("Stopped, as asked");
    // (at once, the reply not waited for)
    await expect(sent).rejects.toThrow("Stopped, as asked");
    expect(t.done[t.done.length - 1]).toBe("let go of");
    go();
    // (nothing under way to stop)
    c.stop!("Stopped, as asked");
    await new Promise((r) => setTimeout(r, 0));
    expect(t.done.filter((d) => d === "let go of")).toHaveLength(1);
    expect(t.done).not.toContain("stop talker");
  });
});

describe("a model's plugin's worker, a request under way", () => {
  /** Talker as Meno keeps a plugin: its questions on the host's queue, each handed to a worker the test speaks for. */
  function talker(o: { refuses?: string; connections?: () => NetConnection[] } = {}) {
    const lines = new Set<(line: string) => void>();
    /** Each worker started: the requests handed to it, and how it was stopped - for a fault of its own, or as taken back. */
    const workers: { asked: { id: number; said: { text: string }[] }[]; stopped?: "at fault" | "taken back" }[] = [];
    const queue = new WorkerQueue(async () => {
      const w: (typeof workers)[number] = { asked: [] };
      workers.push(w);
      return { send: (line: string) => (o.refuses ? Promise.reject(new Error(o.refuses)) : void w.asked.push(JSON.parse(line))), stop: (takenBack?: boolean) => void (w.stopped = takenBack ? "taken back" : "at fault") };
    });
    const chem = new ChemClient({ send: () => undefined, listen: (f) => (lines.add(f), () => void lines.delete(f)) }, undefined, "Talker", undefined, queue);
    const s: ModelSteps = { ...steps({ before: true, connections: o.connections }).s, worker: async () => (await queue.up(), { chem } as unknown as PluginWorker) };
    return { workers, say: (m: object) => lines.forEach((f) => f(JSON.stringify(m))), connection: () => modelConnection(plugin, s) };
  }
  const saying = (text: string) => () => ({ ...request, said: [{ by: "person" as const, text, at: 1 }] });
  /** What a reply came to, so far. */
  const cameTo = (p: Promise<unknown>) => {
    const o: { reply?: unknown; error?: string } = {};
    p.then(
      (v) => (o.reply = v),
      (e: Error) => (o.error = e.message),
    );
    return o;
  };

  it("that never answers is given up on by itself after 10 minutes, in words, its worker stopped", async () => {
    vi.useFakeTimers();
    try {
      const t = talker();
      const got = cameTo(t.connection().send(() => request));
      await vi.advanceTimersByTimeAsync(REPLY_MS - 1000);
      expect([t.workers[0].asked.length, got, t.workers[0].stopped]).toEqual([1, {}, undefined]);
      await vi.advanceTimersByTimeAsync(1000);
      expect(got).toEqual({ error: "Talker said nothing for 10 minutes, so Meno stopped waiting. What was done before that is kept: send a message to go on." });
      expect(got.error).toBe(silentSaid("Talker"));
      expect(t.workers[0].stopped).toBe("at fault");
    } finally {
      vi.useRealTimers();
    }
  });

  it("is waited for however long it thinks, so long as a part - an empty one too - comes within each 10 minutes", async () => {
    vi.useFakeTimers();
    try {
      const t = talker();
      const got = cameTo(t.connection().send(() => request, () => undefined));
      await vi.advanceTimersByTimeAsync(0);
      const { id } = t.workers[0].asked[0];
      // (half an hour in all: nothing said but that it is still coming)
      for (let k = 0; k < 3; k++) {
        await vi.advanceTimersByTimeAsync(REPLY_MS - 1000);
        t.say({ id, partial: "" });
      }
      await vi.advanceTimersByTimeAsync(REPLY_MS - 1000);
      expect(got).toEqual({});
      t.say({ id, ok: true, result: { text: "It is ethanol." } });
      await vi.advanceTimersByTimeAsync(0);
      expect(got).toEqual({ reply: { text: "It is ethanol." } });
      expect(t.workers[0].stopped).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("fails at once on Stop, in the words given, its worker stopped as taken back; with none under way, Stop stops nothing", async () => {
    const t = talker();
    const c = t.connection();
    c.stop!("Stopped, as asked");
    expect(t.workers).toEqual([]);
    const sent = c.send(() => request);
    await vi.waitFor(() => expect(t.workers[0]?.asked).toHaveLength(1));
    c.stop!("Stopped, as asked");
    expect(t.workers[0].stopped).toBe("taken back");
    await expect(sent).rejects.toThrow("Stopped, as asked");
    // (the next goes to a worker started afresh, and once its reply has come there is nothing to stop)
    const next = c.send(() => request);
    await vi.waitFor(() => expect(t.workers[1]?.asked).toHaveLength(1));
    t.say({ id: t.workers[1].asked[0].id, ok: true, result: { text: "It is ethanol." } });
    await expect(next).resolves.toEqual({ text: "It is ethanol." });
    c.stop!("Stopped, as asked");
    expect(t.workers[1].stopped).toBeUndefined();
  });

  const PURPOSE = "model:talker@api.example.com,files.example.com";
  /** A connection of Talker's on the network's record: refused or failed as it was opened, unless `more` says otherwise. */
  const tried = (id: number, more: Partial<NetConnection> = {}): NetConnection => ({ id, purpose: PURPOSE, host: "api.example.com", port: 443, started: id, ended: id, sent: 0, received: 0, outcome: "failed", reason: "no address", ...more });

  it("refused by the backend as it is handed over, no key kept: it surely never left, said in the backend's words", async () => {
    const t = talker({ refuses: "No key is kept for talker: add it in Settings, Conversations" });
    const got = await t.connection().send(() => request).catch((e: Error) => e);
    expect(got).toBeInstanceOf(NeverLeft);
    expect((got as Error).message).toBe("No key is kept for talker: add it in Settings, Conversations");
  });

  it("surely never left where its plugin tried to connect and no connection was made: no such host, or Meno offline. In doubt, it may have gone", async () => {
    const [failed, blocked, open] = [tried(2), tried(3, { outcome: "blocked", reason: "Meno is set to work offline" }), { outcome: "open", ended: null } as const];
    for (const [what, before, after, never] of [
      ["no such host", [], [failed], true],
      ["Meno offline, tried twice", [], [failed, blocked], true],
      ["after one that went well", [tried(1, { sent: 900, outcome: "done" })], [failed], true],
      ["a byte went", [], [tried(2, { sent: 1 })], false],
      ["it went, and was tried again", [], [tried(2, { sent: 900, outcome: "done" }), blocked], false],
      ["one still open", [], [failed, tried(3, open)], false],
      ["one open from before, which it may have gone by", [tried(1, open)], [failed], false],
      ["none tried", [], [], false],
      ["one of before alone", [failed], [], false],
      ["one made, and closed with nothing on it", [], [tried(2, { outcome: "done" })], false],
    ] as const) {
      let on: NetConnection[] = [...before];
      const t = talker({ connections: () => on });
      const sent = t.connection().send(() => request).catch((e: Error) => e);
      await vi.waitFor(() => expect(t.workers[0]?.asked).toHaveLength(1));
      on = [...before, ...after];
      t.say({ id: t.workers[0].asked[0].id, ok: false, error: "Talker could not reach api.example.com" });
      const got = await sent;
      expect([what, got instanceof NeverLeft, (got as Error).message]).toEqual([what, never, "Talker could not reach api.example.com"]);
      expect(nothingWent(before, on)).toBe(never);
    }
  });

  it("stopped, leaves another conversation's request waiting behind it to be answered", async () => {
    const t = talker();
    const [first, second] = [t.connection(), t.connection()];
    const one = first.send(saying("first")).catch((e: Error) => e.message);
    await vi.waitFor(() => expect(t.workers[0]?.asked).toHaveLength(1));
    const two = second.send(saying("second"));
    await Promise.resolve();
    first.stop!("Stopped, as asked");
    expect(await one).toBe("Stopped, as asked");
    await vi.waitFor(() => expect(t.workers[1]?.asked.map((q) => q.said[0].text)).toEqual(["second"]));
    t.say({ id: t.workers[1].asked[0].id, ok: true, result: { text: "Here." } });
    await expect(two).resolves.toEqual({ text: "Here." });
  });
});
