/**
 * What the person stops or switches off holds at once (docs/CONVERSATIONS.md, *Rights* and *Talked to from the page*): asked before
 * every call and after every wait. After Stop nothing more of the reply under way is done, each call left says so, what was made
 * before it stays as one step to undo, and the next message works as ever; a right switched off while a call waits - on the person,
 * a program, a file being read - leaves it not done. Through the page's own store.
 */
import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { setConnectionMaker } from "./connections";
import { addConversation, updateConversation } from "./ops";
import { callLine, exchangeRows } from "./said";
import { scriptedModel } from "./scripted";
import { entryOf, type Args, type Entry } from "./table";
import { readNotSent, stoppedBefore, thingsIn, WITHHELD_OF_PAGE, type ModelReply, type ModelRequest } from "./turn";
import type { ToolCall } from "./tools";
import type { Conversation, Said } from "./types";
import { readWorkspace, workspaceText } from "../utils/workspace";

const ASK: ToolCall = { tool: "ask", args: { id: "structure:1", question: "Which atom is the oxygen?" } };
const READ: ToolCall = { tool: "read", args: { id: "structure:1" } };
const PUT: ToolCall = { tool: "put", args: { what: "structure", smiles: "CCO" } };
const DELETE: ToolCall = { tool: "change", args: { command: "delete", ids: ["structure:1"] } };

/** Methanol in a conversation's frame that may read and propose; `send` asks it something, answered by `replies` in turn. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({
    ...d,
    model: { atoms: [{ id: 1, el: "C", x: 0, y: 0, r: 0.3 }, { id: 2, el: "O", x: 1.5, y: 0, r: 0.3 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 as const }] },
    nextId: 30,
  }));
  doc.edit("conversation", (d) => addConversation(d, { x0: -5, y0: -5, x1: 60, y1: 40 }));
  doc.edit("rights", (d) => updateConversation(d, 1, { rights: { read: true, propose: true } }));
  const said = () => doc.getState().conversations![0].said;
  const requests: ModelRequest[] = [];
  const send = (replies: readonly ModelReply[]) => {
    let k = 0;
    setConnectionMaker(() => scriptedModel((r) => (requests.push(r), replies[k++])));
    return store.getState().sendToConversation(1, "Go on.");
  };
  return {
    doc,
    store,
    said,
    requests,
    send,
    atoms: () => doc.getState().model.atoms.length,
    stop: () => store.getState().stopConversation(1),
    // (each call of the model's, as the card says it)
    lines: () => exchangeRows(said()).flatMap((r) => (r.kind === "call" ? [callLine(r.call, r.answer)] : [])),
  };
}

/** A call's plan held till it is let go: what a command waiting on a program, a PDF or a picture is. */
function held(call: ToolCall) {
  const found = entryOf(call, false);
  if (!("entry" in found)) throw new Error("no such call");
  const e = found.entry as Entry & { plan: (c: never, args: Args) => unknown };
  const plan = e.plan;
  let go!: () => void;
  const gate = new Promise<void>((r) => (go = r));
  const spy = vi.spyOn(e, "plan").mockImplementation((async (c: never, args: Args) => {
    const got = await plan(c, args);
    await gate;
    return got;
  }) as never);
  return { go, spy };
}

afterEach(() => {
  setConnectionMaker(() => null);
  vi.restoreAllMocks();
});

/** The person switches a right of the conversation's off, or on again. */
const allow = (p: ReturnType<typeof page>, rights: { read?: boolean; propose?: boolean }) => p.store.getState().updateConversation(1, { rights });
const NOT_READ = "This conversation may not read the page";
const NOT_PROPOSE = "This conversation may not propose changes: \"May propose changes there\" is off. The person turns it on in the column, which a double-click on the conversation's card or tab opens";

const ended = { by: "meno", text: "Stopped, as asked." };

describe("Stop, with calls of the reply still to come", () => {
  it("while a question waits: nothing after it is read, put or asked, and each says so", async () => {
    const { doc, store, said, requests, send, stop, lines } = page();
    const before = doc.getState();
    const done = send([{ text: "", calls: [ASK, READ, PUT, DELETE, ASK] }, { text: "never asked for" }]);
    await vi.waitFor(() => expect(store.getState().asked).not.toBeNull());
    stop();
    await done;
    // (the page is what it was, no question is before the person, nothing went to the model since)
    expect(doc.getState().model).toBe(before.model);
    expect(store.getState().asked).toBeNull();
    expect(requests).toHaveLength(1);
    expect(store.getState().talking[1]).toMatchObject({ running: false });
    expect(store.getState().talking[1].changed).toBeUndefined();
    expect(lines()).toEqual([
      "Asked you to pick an atom: Which atom is the oxygen? · You picked none",
      "Not done: Stopped before this was read",
      "Not done: Stopped before this was put on the page",
      "Not done: Stopped before this change was made",
      "Not done: Stopped before this was answered",
    ]);
    expect(said().slice(-1)[0]).toMatchObject(ended);
  });

  it("while a change is being planned: it is not made, nor any after it", async () => {
    for (const [call, words] of [[PUT, "this was put on the page"], [DELETE, "this change was made"]] as const) {
      for (const stopped of [false, true]) {
        const p = page();
        const before = p.doc.getState().model;
        const { go, spy } = held(call);
        const done = p.send([{ text: "", calls: [call] }, { text: "There." }]);
        await vi.waitFor(() => expect(spy).toHaveBeenCalled());
        if (stopped) p.stop();
        go();
        await done;
        spy.mockRestore();
        // (let go without Stop, the same change is made: what held it back was Stop alone)
        expect(p.doc.getState().model === before).toBe(stopped);
        if (stopped) expect(p.said().slice(-2)).toMatchObject([{ by: "tool", ok: false, answer: `Stopped before ${words}` }, ended]);
      }
    }
  });

  it("while something is read: what it found is neither kept as given nor said to have been sent", async () => {
    const { doc, said, requests, send, stop } = page();
    const { go, spy } = held(READ);
    const done = send([{ text: "", calls: [READ] }, { text: "never asked for" }]);
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    stop();
    go();
    await done;
    expect(said().slice(-2)).toMatchObject([{ by: "tool", tool: "read", ok: false, answer: "Stopped before this was read" }, ended]);
    expect(JSON.stringify(said())).not.toContain("atom:2");
    expect(requests).toHaveLength(1);
    expect(doc.getState().conversations![0].sent.flatMap((s) => s.things)).toEqual([]);
  });

  it("while something is read: a reading's words alone, a picture alone, or why it found nothing are held back too", async () => {
    // (made-up readings, none of which names what it gives: list's plan stood in for)
    const list = entryOf({ tool: "list" }, false);
    if (!("entry" in list)) throw new Error("no such call");
    const picture = { type: "image/png" as const, data: "iVBORw0KGgo=", width: 2, height: 1 };
    for (const found of [{ ok: true, answer: "Two oxygens lie by the ring." }, { ok: true, answer: {}, picture }, { ok: false, why: "Only 1, 2a and 4 are numbered there" }]) {
      for (const stopped of [false, true]) {
        const p = page();
        let go!: () => void;
        const gate = new Promise<void>((r) => (go = r));
        const spy = vi.spyOn(list.entry as unknown as { plan: () => unknown }, "plan").mockImplementation(async () => (await gate, found));
        const done = p.send([{ text: "", calls: [{ tool: "list" }] }, { text: "I see." }]);
        await vi.waitFor(() => expect(spy).toHaveBeenCalled());
        if (stopped) p.stop();
        go();
        await done;
        spy.mockRestore();
        const got = p.said().filter((s) => s.by === "tool");
        expect(got).toHaveLength(1);
        if (stopped) expect(got[0]).toEqual({ by: "tool", tool: "list", ok: false, answer: "Stopped before this was read", at: expect.any(Number) });
        else expect(got[0]).toMatchObject({ ok: found.ok, answer: found.ok ? found.answer : found.why });
      }
    }
  });

  it("between two calls: what was made stays, waiting, and one undo takes it back", async () => {
    const { doc, store, send, stop, atoms, said, lines } = page();
    const before = doc.getState().model;
    const off = doc.subscribe(() => {
      if (said().some((s) => s.by === "tool" && s.ok) && !store.getState().talking[1]?.stop) stop();
    });
    await send([{ text: "", calls: [PUT, PUT, DELETE] }, { text: "never asked for" }]);
    off();
    expect(atoms()).toBe(5);
    expect(lines()[0]).toBe("Put down CCO · Done");
    expect(lines().slice(1)).toEqual(["Not done: Stopped before this was put on the page", "Not done: Stopped before this change was made"]);
    expect(store.getState().talking[1].changed).toMatch(/^conversation:1:/);
    doc.undo();
    expect(doc.getState().model).toEqual(before);
  });

  it("as a reply comes whole all the same: none of its calls is made", async () => {
    const { store, said, atoms, stop, lines } = page();
    let reply!: (r: ModelReply) => void;
    // (a connection with no stop of its own: its reply comes, after Stop)
    setConnectionMaker(() => ({ id: "late", to: "this computer", send: () => new Promise<ModelReply>((r) => (reply = r)) }));
    const done = store.getState().sendToConversation(1, "Go on.");
    await vi.waitFor(() => expect(reply).toBeDefined());
    stop();
    reply({ text: "I put ethanol down.", calls: [PUT] });
    await done;
    expect(atoms()).toBe(2);
    expect(lines()).toEqual(["Not done: Stopped before this was put on the page"]);
    expect(said().slice(-1)[0]).toMatchObject(ended);
  });

  it("then a message as ever: its own answers alone, the calls stopped told as not done", async () => {
    const { store, said, requests, send, stop, atoms } = page();
    const { go, spy } = held(PUT);
    const done = send([{ text: "", calls: [PUT, READ] }]);
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    stop();
    // (what was planned comes only now: it is let go of)
    go();
    await done;
    spy.mockRestore();
    const was = said().length;
    await send([{ text: "", calls: [PUT] }, { text: "There." }]);
    expect(said().slice(was)).toMatchObject([{ by: "person" }, { by: "model", calls: [PUT] }, { by: "tool", tool: "put", ok: true }, { by: "model", text: "There." }]);
    expect(atoms()).toBe(5);
    expect(store.getState().talking[1]).toMatchObject({ running: false });
    expect(store.getState().talking[1].stop).toBeUndefined();
    // (each call of the stopped reply is sent on with an answer, in its place)
    expect(requests[1].said.slice(1, 4)).toMatchObject([{ by: "model", calls: [PUT, READ] }, { by: "tool", tool: "put", ok: false, answer: stoppedBefore("put") }, { by: "tool", tool: "read", ok: false, answer: stoppedBefore("read") }]);
  });
});

describe("the conversation gone, with calls of the reply still to come", () => {
  it("none of them is made, and brought back, each says so - on the card and to the model with the next message", async () => {
    // (taken away by undo, or by the person's own delete, as it waits on the person; brought back by redo, or by undo)
    for (const how of ["undone", "deleted"]) {
      const p = page();
      const atoms = p.atoms();
      const done = p.send([{ text: "", calls: [ASK, PUT, DELETE] }]);
      await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
      let undone = 0;
      if (how === "undone") while (p.doc.undo()) undone++;
      else p.doc.edit("take it away", (d) => ({ ...d, conversations: [] }));
      p.store.getState().answerAsk(null);
      await done;
      if (how === "undone") while (undone-- > 0) p.doc.redo();
      else p.doc.undo();
      expect(p.atoms(), how).toBe(atoms);
      expect(p.lines().slice(1), how).toEqual(["Not done: Stopped before this was put on the page", "Not done: Stopped before this change was made"]);
      expect(exchangeRows(p.said()).every((r) => r.kind !== "call" || !!r.answer), how).toBe(true);
      await p.send([{ text: "I see." }]);
      const { said } = p.requests[p.requests.length - 1];
      expect(said.filter((s) => s.by === "tool"), how).toHaveLength(3);
    }
  });
});

describe("a right switched off while a call waits", () => {
  it("May read, as a question waits: the atom picked is not given, and goes to no one", async () => {
    const p = page();
    const done = p.send([{ text: "", calls: [ASK, READ] }, { text: "I see." }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    allow(p, { read: false });
    p.store.getState().answerAsk(2);
    await done;
    expect(p.lines()).toEqual([`Not done: ${NOT_READ}`, `Not done: ${NOT_READ}`]);
    // (what goes to the model next: that it may not, and nothing of the page)
    expect(p.requests).toHaveLength(2);
    expect(p.requests[1].said.filter((s) => s.by === "tool").map((s) => ("answer" in s ? s.answer : null))).toEqual([NOT_READ, NOT_READ]);
    expect(JSON.stringify(p.requests[1].said)).not.toContain("atom:");
    expect(p.doc.getState().conversations![0].sent.flatMap((s) => s.things)).toEqual([]);
  });

  it("May read, as something is read, whether it was found or not: only that it may not is said", async () => {
    for (const call of [READ, { tool: "read", args: { id: "structure:99" } }]) {
      const p = page();
      const { go, spy } = held(call);
      const done = p.send([{ text: "", calls: [call] }, { text: "I see." }]);
      await vi.waitFor(() => expect(spy).toHaveBeenCalled());
      allow(p, { read: false });
      go();
      await done;
      spy.mockRestore();
      expect(p.lines()).toEqual([`Not done: ${NOT_READ}`]);
    }
  });

  it("May propose changes, as a change is planned: it is not made, nor any after it, and what may be read still is", async () => {
    for (const call of [PUT, DELETE]) {
      const p = page();
      const before = p.doc.getState().model;
      const { go, spy } = held(call);
      const done = p.send([{ text: "", calls: [call, PUT, READ] }, { text: "I see." }]);
      await vi.waitFor(() => expect(spy).toHaveBeenCalled());
      allow(p, { propose: false });
      go();
      await done;
      spy.mockRestore();
      expect(p.doc.getState().model).toBe(before);
      expect(p.said().filter((s) => s.by === "tool")).toMatchObject([{ ok: false, answer: NOT_PROPOSE }, { ok: false, answer: NOT_PROPOSE }, { ok: true }]);
      expect(p.store.getState().talking[1].changed).toBeUndefined();
      // (switched on again: the next message's change is made)
      allow(p, { propose: true });
      await p.send([{ text: "", calls: [PUT] }, { text: "There." }]);
      expect(p.atoms()).toBe(5);
    }
  });
});

/** A connection that waits before each request goes out, as one does for the person's yes: let go, the request is asked for and answered. */
function waiting(replies: readonly ModelReply[], went: ModelRequest[]) {
  const gates: (() => void)[] = [];
  let k = 0;
  setConnectionMaker(() => ({
    id: "waits",
    to: "api.example.com",
    send: async (request) => {
      await new Promise<void>((r) => gates.push(r));
      went.push(request());
      return replies[k++] ?? { text: "" };
    },
  }));
  return { gates, go: async (n: number) => (await vi.waitFor(() => expect(gates.length).toBeGreaterThan(n)), gates[n]()) };
}
const answersIn = (r: ModelRequest) => r.said.flatMap((s) => (s.by === "tool" ? [[s.tool, s.ok ? "given" : s.answer]] : []));

describe("May read switched off after something was read", () => {
  it("before it was sent: the model is told that it may not read, once for each reading, and the send log names nothing that was read", async () => {
    const p = page();
    const done = p.send([{ text: "", calls: [READ, PUT, { tool: "read", args: { id: "structure:99" } }, ASK] }, { text: "I see." }, { text: "Still." }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    allow(p, { read: false });
    await done;
    const told = [["read", NOT_READ], ["put", "given"], ["read", NOT_READ], ["ask", NOT_READ]];
    expect(answersIn(p.requests[1])).toEqual(told);
    expect(JSON.stringify(p.requests[1].said)).not.toMatch(/atom:[12]\b|"smiles":"CO"/);
    expect(p.requests[1].tools.map((t) => t.name)).toEqual(["put", "change"]);
    // (but what it put there itself, by the name its answer gave)
    expect(p.doc.getState().conversations![0].sent.flatMap((s) => s.things.map((t) => t.id))).toEqual(["structure:30"]);
    // (the card says the same of each)
    expect(p.lines().filter((l) => l === `Not done: ${NOT_READ}`)).toHaveLength(3);
    // (and it stays so: switched on again, what was held back is not sent after all)
    allow(p, { read: true });
    await p.store.getState().sendToConversation(1, "And now?");
    expect(answersIn(p.requests[2])).toEqual(told);
  });

  it("before it was sent, its turn stopped meanwhile: the next message does not send it either", async () => {
    const p = page();
    const done = p.send([{ text: "", calls: [READ, ASK] }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    p.stop();
    await done;
    allow(p, { read: false });
    await p.send([{ text: "Yes." }]);
    expect(answersIn(p.requests[1])).toEqual([["read", NOT_READ], ["ask", NOT_READ]]);
    expect(JSON.stringify(p.requests[1].said)).not.toContain("atom:");
  });

  it("after it was sent: it stays in the conversation, as what was said does", async () => {
    const p = page();
    await p.send([{ text: "", calls: [READ] }, { text: "Methanol." }]);
    allow(p, { read: false });
    await p.send([{ text: "Yes." }]);
    expect(answersIn(p.requests[2])).toEqual([["read", "given"]]);
    expect(p.lines()[0]).not.toContain("Not done");
  });

  it("off and on again before anything goes out: it is sent, as it may be", async () => {
    const p = page();
    const done = p.send([{ text: "", calls: [READ, ASK] }, { text: "I see." }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    allow(p, { read: false });
    allow(p, { read: true });
    await done;
    expect(answersIn(p.requests[1])[0]).toEqual(["read", "given"]);
    expect(p.doc.getState().conversations![0].sent.flatMap((s) => s.things).map((t) => t.id)).toEqual(["structure:1"]);
  });

  it("as the request waits to go out, on the person's yes: nothing read is in it, nor in the send log", async () => {
    const p = page();
    const went: ModelRequest[] = [];
    const { go } = waiting([{ text: "", calls: [READ] }, { text: "I see." }], went);
    const done = p.store.getState().sendToConversation(1, "Go on.");
    await go(0);
    await vi.waitFor(() => expect(p.said().some((s) => s.by === "tool")).toBe(true));
    await new Promise((r) => setTimeout(r, 0));
    allow(p, { read: false });
    await go(1);
    await done;
    expect(answersIn(went[1])).toEqual([["read", NOT_READ]]);
    expect(went[1].tools.map((t) => t.name)).toEqual(["put", "change"]);
    expect(p.doc.getState().conversations![0].sent.map((s) => s.things)).toEqual([[], []]);
  });

  it("as the request waits to go out, a structure moved out of the frame or the conversation taken away: neither goes", async () => {
    for (const gone of [false, true]) {
      const p = page();
      const went: ModelRequest[] = [];
      const { go } = waiting([{ text: "", calls: [READ] }, { text: "I see." }], went);
      const done = p.store.getState().sendToConversation(1, "Go on.");
      await go(0);
      await vi.waitFor(() => expect(p.said().some((s) => s.by === "tool")).toBe(true));
      await new Promise((r) => setTimeout(r, 0));
      if (gone) while (p.doc.undo());
      else p.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + 500 })) } }));
      await go(1);
      await done;
      expect(went.slice(1).map(answersIn)).toEqual(gone ? [] : [[["read", "given"]]]);
      expect(JSON.stringify(went[1]?.said ?? [])).not.toContain("atom:");
      expect(p.store.getState().talking[1]).toMatchObject({ running: false });
      // (brought back: as it was, nothing said of a request that was never made, none logged)
      if (gone) while (p.doc.redo());
      const c = p.doc.getState().conversations![0];
      expect(c.sent).toHaveLength(gone ? 1 : 2);
      expect(c.said.filter((s) => s.by === "meno")).toEqual([]);
      expect(marks(c.said)).toEqual([false]);
    }
  });

  it("an orbital, a structure as a file's text, what is selected and what is found: every reading there is, held back alike, and named in the send log where it goes", async () => {
    const DRAWN = [
      { id: 20, kind: "orbital" as const, ends: [], at: { x: 10, y: 10 }, shape: { form: "p" as const, way: 45 } },
      { id: 21, kind: "orbital" as const, ends: [{ atom: 2 }], shape: { form: "sp3" as const } },
    ];
    const relation = (id: number): ToolCall => ({ tool: "read", args: { id: `relation:${id}` } });
    const calls: ToolCall[] = [{ tool: "list" }, READ, relation(20), relation(21), { tool: "read", args: { id: "structure:1", as: "molfile" } }, { tool: "search", args: { smiles: "CO", how: "same" } }, ASK];
    const asked = async (read: boolean) => {
      const p = page();
      p.doc.edit("orbitals", (d) => ({ ...d, relations: DRAWN }) as never);
      p.store.setState({ sel: { atoms: new Set([1, 2]), bonds: new Set([3]) } } as never);
      const done = p.send([{ text: "", calls }, { text: "I see." }]);
      // (a search is waited for: longer where the machine is busy)
      await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull(), 20_000);
      allow(p, { read });
      p.store.getState().answerAsk(2);
      await done;
      return p;
    };
    const names = (p: ReturnType<typeof page>) => p.doc.getState().conversations![0].sent.flatMap((s) => s.things.map((t) => t.id));
    const OF_THE_PAGE = /relation:|orbital|V2000|selected|atom:\d|structure:\d|"CO"/;
    const p = await asked(false);
    expect(answersIn(p.requests[1]).map((a) => a[1])).toEqual(calls.map(() => NOT_READ));
    // (the calls are the model's own words, and go: no answer does)
    expect(JSON.stringify(p.requests[1].said.filter((s) => s.by !== "model"))).not.toMatch(OF_THE_PAGE);
    expect(names(p)).toEqual([]);
    const q = await asked(true);
    expect(answersIn(q.requests[1]).map((a) => a[1])).toEqual(calls.map(() => "given"));
    expect(q.requests[1].said.flatMap((s) => (s.by === "tool" ? [OF_THE_PAGE.test(JSON.stringify(s.answer))] : []))).toEqual(calls.map(() => true));
    expect(JSON.stringify(q.requests[1].said)).toContain('"selected"');
    expect(names(q)).toEqual(["structure:1", "relation:20", "structure:1", "relation:20", "relation:21", "structure:1", "structure:1", "structure:1"]);
  }, 60_000);

  it("of the whole page: a thing taken off it is said to be there no more, once it is read and before it goes", async () => {
    const p = page();
    p.doc.edit("whole", (d) => updateConversation(d, 1, { wholePage: true }));
    const done = p.send([{ text: "", calls: [READ, ASK] }, { text: "I see." }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    p.doc.edit("cut", (d) => ({ ...d, model: { atoms: [], bonds: [] } }));
    p.store.getState().answerAsk(null);
    await done;
    expect(p.requests[1].said.flatMap((s) => (s.by === "tool" ? [s.answer] : []))[0]).toBe(WITHHELD_OF_PAGE);
    expect(marks(p.said())[0]).toBe(false);
    expect(p.doc.getState().conversations![0].sent.flatMap((s) => s.things)).toEqual([]);
  });

  it("the question before the person goes from the page at once - this conversation's alone", async () => {
    const p = page();
    p.doc.edit("conversation", (d) => addConversation(d, { x0: 100, y0: -5, x1: 160, y1: 40 }));
    const done = p.send([{ text: "", calls: [ASK] }, { text: "I see." }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    p.store.getState().updateConversation(2, { rights: { read: false } });
    allow(p, { propose: false });
    expect(p.store.getState().asked).not.toBeNull();
    allow(p, { read: false });
    expect(p.store.getState().asked).toBeNull();
    await done;
    expect(p.lines()).toEqual([`Not done: ${NOT_READ}`]);
  });
});

/** What each row of a conversation's tools is marked as: sent, or not. */
const marks = (said: readonly Said[]) => said.flatMap((s) => (s.by === "tool" ? [!!s.sent] : []));
/** The structures moved `by` across the page: out of the frame, or back into it. */
const shift = (p: ReturnType<typeof page>, by: number) => p.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + by })) } }));

describe("what was read and is not sent yet", () => {
  const tool = (name: string, at: number, more: object = {}) => ({ by: "tool", tool: name, answer: { n: at }, ok: true, at, ...more }) as Said;
  const model = (at: number, more: object = {}) => ({ by: "model", text: "", at, ...more }) as Said;
  const HAD = { sent: [{ id: "x", to: "h", had: true }] };
  const of = (said: Said[]) => readNotSent({ said } as unknown as Conversation, { id: "x", to: "h" }).map((s) => s.at);

  it("the readings not marked as sent, given or refused, whatever was said after them; never a change, nor what a session outside Meno read", () => {
    expect(of([])).toEqual([]);
    expect(of([tool("read", 1), tool("list", 2, HAD)])).toEqual([1]);
    expect(of([model(1), tool("read", 2, HAD), model(3), tool("list", 4), tool("put", 5), tool("ask", 6, { ok: false }), { by: "meno", text: "Stopped, as asked.", at: 7 }])).toEqual([4, 6]);
    // (a reply after it says nothing of whether it went)
    expect(of([model(1), tool("read", 2), model(3)])).toEqual([2]);
    expect(of([model(1), tool("read", 2), model(3, { outside: true }), tool("read", 4, { outside: true })])).toEqual([2]);
    expect(of([tool("read", 1, { ok: false, answer: NOT_READ })])).toEqual([]);
  });

  it("each answer is marked as it goes out whole, and the marks are not sent", async () => {
    const p = page();
    await p.send([{ text: "", calls: [READ, PUT] }, { text: "", calls: [READ] }, { text: "I see." }]);
    expect(marks(p.said())).toEqual([true, true, true]);
    expect(JSON.stringify(p.requests[2].said)).not.toContain('"sent"');
    // (read, and its turn at its limit before the next request: not sent)
    const q = page();
    const done = q.send([{ text: "", calls: [READ, ASK] }]);
    await vi.waitFor(() => expect(q.store.getState().asked).not.toBeNull());
    q.stop();
    await done;
    expect(marks(q.said())).toEqual([false, false]);
  });
});

describe("a reading its request withheld, as its structure lay outside the frame", () => {
  const read = (r: ModelRequest) => JSON.stringify(r.said).includes("mappedSmiles");

  it("is not sent though the model replied since: with May read off, the structure back or the whole page seen, it does not go", async () => {
    for (const how of ["the structure moved back", "the whole page seen", "switched off before it is moved back"]) {
      const p = page();
      const done = p.send([{ text: "", calls: [READ, ASK] }, { text: "I see." }]);
      await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
      shift(p, 5000);
      p.store.getState().answerAsk(null);
      await done;
      expect(p.requests.map(read)).toEqual([false, false]);
      expect(marks(p.said())).toEqual([false, true]);
      if (how.startsWith("switched")) allow(p, { read: false });
      if (how === "the whole page seen") p.store.getState().updateConversation(1, { wholePage: true });
      else shift(p, -5000);
      allow(p, { read: false });
      await p.send([{ text: "Yes." }]);
      expect(read(p.requests[2]), how).toBe(false);
      expect(answersIn(p.requests[2])[0]).toEqual(["read", NOT_READ]);
      expect(p.lines()[0]).toBe(`Not done: ${NOT_READ}`);
    }
  });

  it("goes with the first request after it is back, where May read is on - and from then on it is sent", async () => {
    const p = page();
    const done = p.send([{ text: "", calls: [READ, ASK] }, { text: "I see." }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    shift(p, 5000);
    p.store.getState().answerAsk(null);
    await done;
    shift(p, -5000);
    await p.send([{ text: "Yes." }]);
    expect(read(p.requests[2])).toBe(true);
    expect(marks(p.said())).toEqual([true, true]);
    allow(p, { read: false });
    await p.send([{ text: "Yes." }]);
    expect(read(p.requests[3])).toBe(true);
    expect(p.lines()[0]).not.toContain("Not done");
  });
});

describe("a reading that went, and no reply came", () => {
  /** A model that asks for a reading, then takes the next request and gives no reply to it: hanging till Stop, or failing - after some words, or none. */
  function lost(how: "Stop" | "failure", words: string, went: ModelRequest[]) {
    let end: ((e: Error) => void) | null = null;
    setConnectionMaker(() => ({
      id: "lost",
      to: "api.example.com",
      stop: (why) => end?.(new Error(why)),
      send: async (request, heard) => {
        went.push(request());
        if (went.length === 1) return { text: "", calls: [READ] };
        if (words) heard?.(words);
        if (how === "failure") throw new Error("the connection was lost");
        return new Promise<ModelReply>((_reply, fail) => (end = fail));
      },
    }));
  }

  it.each([["Stop", ""], ["Stop", "I see an al"], ["failure", ""], ["failure", "I see an al"]] as const)("is said to have been read and sent, and goes again where a word of its reply came: after %s, with the words %j", async (how, words) => {
    const p = page();
    const went: ModelRequest[] = [];
    lost(how, words, went);
    const done = p.store.getState().sendToConversation(1, "Go on.");
    await vi.waitFor(() => expect(went).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 0));
    if (how === "Stop") p.stop();
    await done;
    expect(answersIn(went[1])).toEqual([["read", "given"]]);
    allow(p, { read: false });
    // (the next message, to the same model)
    setConnectionMaker(() => ({ id: "lost", to: "api.example.com", send: async (request) => (went.push(request()), { text: "Yes." }) }));
    await p.store.getState().sendToConversation(1, "And now?");
    // (it was handed over: the card says it was read. With no word of a reply it is not known to have come, and does not go again: sentTo.test.ts)
    expect(p.lines()).toEqual(["Read a structure in the frame · Done"]);
    expect(answersIn(went[2])).toEqual([["read", words ? "given" : NOT_READ]]);
    expect(p.doc.getState().conversations![0].sent.map((s) => s.things.map((t) => t.id))).toEqual([[], ["structure:1"], []]);
  });
});

describe("the send log says what a request held", () => {
  const log = (p: ReturnType<typeof page>) => p.doc.getState().conversations![0].sent.map((s) => s.things.map((t) => t.id));

  it("names nothing that the request withheld, and names it with the one that holds it", async () => {
    const p = page();
    const done = p.send([{ text: "", calls: [READ, ASK] }, { text: "I see." }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    shift(p, 5000);
    p.store.getState().answerAsk(null);
    await done;
    expect(log(p)).toEqual([[], []]);
    shift(p, -5000);
    await p.send([{ text: "Yes." }]);
    expect(log(p)).toEqual([[], [], ["structure:1"]]);
    // (sent again with what was said, as all of it is: named once, with the request that first held it)
    await p.send([{ text: "Yes." }]);
    expect(log(p)).toEqual([[], [], ["structure:1"], []]);
  });

  it("names what a stopped reply had read, with the next message", async () => {
    const p = page();
    const done = p.send([{ text: "", calls: [{ tool: "list" }, READ, ASK] }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    p.stop();
    await done;
    expect(log(p)).toEqual([[]]);
    await p.send([{ text: "Yes." }]);
    expect(answersIn(p.requests[1]).map((a) => a[1])).toEqual(["given", "given", "given"]);
    expect(log(p)).toEqual([[], ["structure:1", "structure:1"]]);
  });

  it("counts of each thing what its answer holds of it, for each tool that reads, and for a change", async () => {
    const p = page();
    const done = p.send([{ text: "", calls: [{ tool: "list" }, READ, { tool: "read", args: { id: "structure:2" } }, { tool: "search", args: { smiles: "CO", how: "same" } }, { tool: "read", args: { id: "structure:99" } }, ASK, PUT] }, { text: "I see." }]);
    // (a search is waited for: longer where the machine is busy)
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull(), 20_000);
    p.store.getState().answerAsk(2);
    await done;
    const rows = p.said().flatMap((s) => (s.by === "tool" ? [s] : []));
    expect(rows.map((r) => r.ok)).toEqual([true, true, true, true, false, true, true]);
    const length = (v: unknown) => JSON.stringify(v).length;
    expect(p.doc.getState().conversations![0].sent[1].things).toEqual([
      { id: "structure:1", chars: "a structure drawn: CO".length },
      { id: "structure:1", chars: length(rows[1].answer) },
      { id: "structure:1", chars: length(rows[2].answer) },
      { id: "structure:1", chars: "structure:1".length },
      { id: "structure:1", chars: length({ atom: "atom:2", el: "O" }) },
      { id: "structure:30", chars: length(rows[6].answer) },
    ]);
    // (the reading refused, of what is not there, names nothing)
    expect(thingsIn(rows[4])).toEqual([]);
  }, 30_000);
});

describe("what was sent, kept with the file", () => {
  /** The page saved, its text changed as `as` says, and opened again: its one conversation, in a page of its own. */
  function reopened(p: ReturnType<typeof page>, as: (text: string) => string = (t) => t) {
    const back = readWorkspace(as(workspaceText(p.store.getState())))!;
    const q = page();
    q.doc.edit("open", (d) => ({ ...d, conversations: [{ ...back.conversations![0], id: 1 }] }));
    return q;
  }

  it("the mark is saved, and holds as before; a file without it holds back what was read, May read off", async () => {
    const p = page();
    await p.send([{ text: "", calls: [READ] }, { text: "Methanol." }]);
    const as = reopened(p);
    expect(marks(as.said())).toEqual([true]);
    allow(as, { read: false });
    await as.send([{ text: "Yes." }]);
    expect(answersIn(as.requests[0])).toEqual([["read", "given"]]);
    // (none; or one that does not say to whom, or that it came)
    for (const mark of [undefined, true, [{ id: "scripted-test-model" }], [{ id: "scripted-test-model", to: "this computer" }]]) {
      const older = reopened(p, (t) => {
        const file = JSON.parse(t) as { conversations: { said: { by: string; sent?: unknown }[] }[] };
        for (const s of file.conversations[0].said) if (s.by === "tool") s.sent = mark;
        return JSON.stringify(file);
      });
      expect(marks(older.said())).toEqual([Array.isArray(mark) && "to" in mark[0]]);
      allow(older, { read: false });
      await older.send([{ text: "Yes." }]);
      expect(answersIn(older.requests[0])).toEqual([["read", NOT_READ]]);
    }
  });
});

describe("what a conversation may do is no part of the page's history", () => {
  const rights = (p: ReturnType<typeof page>, id = 1) => p.doc.getState().conversations!.find((c) => c.id === id)!.rights;

  it("switching adds no step and clears no redo; undo and redo leave it; the file is to be saved", () => {
    const p = page();
    p.doc.edit("draw", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + 1 })) } }));
    p.doc.undo();
    p.doc.markSaved();
    const was = p.doc.history();
    allow(p, { propose: false });
    expect(p.doc.history()).toEqual({ ...was, dirty: true });
    p.doc.redo();
    expect(rights(p)).toEqual({ read: true, propose: false });
    p.doc.undo();
    p.doc.undo();
    expect(rights(p)).toEqual({ read: true, propose: false });
    // (undone past where it was put down and done again: as it was switched last)
    while (p.doc.undo());
    expect(p.doc.getState().conversations ?? []).toEqual([]);
    while (p.doc.redo());
    expect(rights(p)).toEqual({ read: true, propose: false });
  });

  it("taken away, and brought back by undo: as it was switched last", () => {
    const p = page();
    allow(p, { read: false });
    p.store.getState().removeConversation(1);
    p.doc.undo();
    expect(rights(p)).toEqual({ read: false, propose: true });
  });

  it("switched while a turn makes changes: they are one step still, and Discard takes back all the card counts, and leaves the switch", async () => {
    const p = page();
    const before = p.doc.getState().model;
    const done = p.send([{ text: "", calls: [PUT, ASK] }, { text: "", calls: [PUT] }, { text: "There." }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    allow(p, { read: false });
    await done;
    expect(p.atoms()).toBe(8);
    expect(p.store.getState().talking[1].changes).toBe("Put down 2 structures, as one undo step.");
    expect(p.store.getState().discardConversationChanges(1)).toBe("dropped");
    expect(p.doc.getState().model).toBe(before);
    expect(rights(p)).toEqual({ read: false, propose: true });
  });

  it("the page changed otherwise between two of a turn's changes - what it sees switched, an edit of the person's: both parts wait, and Discard takes back the newer, then the older where its frame is as it left it", async () => {
    const between = {
      "what it sees": (p: ReturnType<typeof page>) => p.store.getState().updateConversation(1, { wholePage: true }),
      "an edit": (p: ReturnType<typeof page>) => shift(p, 0.5),
      "undone": (p: ReturnType<typeof page>) => p.doc.undo(),
    };
    for (const [what, change] of Object.entries(between)) {
      const p = page();
      const start = JSON.stringify(p.doc.getState().model);
      const done = p.send([{ text: "", calls: [PUT, ASK] }, { text: "", calls: [PUT, PUT] }, { text: "There." }]);
      await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
      change(p);
      const [was, atoms] = [p.doc.getState().model, p.atoms()];
      p.store.getState().answerAsk(null);
      await done;
      expect(p.atoms(), what).toBe(atoms + 6);
      const { changes, lit, earlier } = p.store.getState().talking[1];
      expect(changes, what).toBe("Put down 2 structures, as one undo step.");
      expect(lit!.atoms, what).toHaveLength(6);
      const discarded = p.store.getState().discardConversationChanges(1);
      if (what === "undone") {
        // (what it put before is off the page already: nothing of it waits)
        expect(earlier).toBeUndefined();
        expect(discarded).toBe("dropped");
        expect(p.doc.getState().model).toBe(was);
      } else {
        expect(earlier, what).toMatchObject([{ changed: expect.any(String), changes: "Put down a structure, as one undo step." }]);
        expect(earlier![0].lit!.atoms, what).toHaveLength(3);
      }
      if (what === "what it sees") {
        expect(discarded).toBe("dropped");
        expect(JSON.stringify(p.doc.getState().model)).toBe(start);
      }
      if (what === "an edit") {
        // (the person moved something in its frame since: the older stays, offered, with why)
        expect(discarded).toBe("since");
        expect(JSON.stringify(p.doc.getState().model)).toBe(JSON.stringify(was));
        expect(p.store.getState().talking[1]).toMatchObject({ changes: "Put down a structure, as one undo step.", refused: "since" });
        continue;
      }
      expect(p.store.getState().discardConversationChanges(1), what).toBe("none");
    }
  });

  it("the step it made last undone, and the one between: Discard takes back what of it is on the page yet, and no more", async () => {
    const p = page();
    const done = p.send([{ text: "", calls: [PUT, ASK] }, { text: "", calls: [PUT] }, { text: "There." }]);
    await vi.waitFor(() => expect(p.store.getState().asked).not.toBeNull());
    p.store.getState().updateConversation(1, { wholePage: true });
    p.store.getState().answerAsk(null);
    await done;
    p.doc.undo();
    p.doc.undo();
    expect(p.atoms()).toBe(5);
    // (what it made last is off the page already; what it made before the switch waits yet, and goes)
    expect(p.store.getState().discardConversationChanges(1)).toBe("dropped");
    expect(p.atoms()).toBe(2);
    expect(p.store.getState().discardConversationChanges(1)).toBe("none");
  });

  it("switched between Discard's changes and Discard: it still takes them back", async () => {
    const p = page();
    const before = p.doc.getState().model;
    await p.send([{ text: "", calls: [PUT] }, { text: "There." }]);
    allow(p, { propose: false });
    expect(p.store.getState().discardConversationChanges(1)).toBe("dropped");
    expect(p.doc.getState().model).toBe(before);
    expect(rights(p).propose).toBe(false);
  });

  it("whether it sees the whole page, which it reaches, is a step as before", () => {
    const p = page();
    const { undoDepth } = p.doc.history();
    p.store.getState().updateConversation(1, { wholePage: true });
    expect(p.doc.history().undoDepth).toBe(undoDepth + 1);
    p.doc.undo();
    expect(p.doc.getState().conversations![0].wholePage).toBeUndefined();
  });
});
