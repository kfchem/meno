/**
 * What the person stops or switches off holds at once (docs/CONVERSATIONS.md, *Rights* and *Talked to from the page*): asked before
 * every call and after every wait. After Stop nothing more of the reply under way is done, each call left says so, what was made
 * before it stays as one step to undo, and the next message works as ever; a right switched off while a call waits - on the person,
 * a program, a file being read - leaves it not done. Through the page's own store.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { setConnectionMaker } from "./connections";
import { addConversation, updateConversation } from "./ops";
import { callLine, exchangeRows } from "./said";
import { scriptedModel } from "./scripted";
import { entryOf, type Args, type Entry } from "./table";
import { stoppedBefore, type ModelReply, type ModelRequest } from "./turn";
import type { ToolCall } from "./tools";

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
const NOT_PROPOSE = "This conversation may not propose changes: the person has not let it";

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
