/**
 * Whom a reading was sent to (docs/CONVERSATIONS.md, *Rights* and *The send log*). With *May read* off, what was read goes again to the
 * one model alone that has shown that it had it - a word of its reply came, or a tool it called - and to no other: a plugin chosen
 * since, the same plugin at another host, a page opened where another is set up. What the card and the send log say was sent counts from
 * the hand-over - but for a request that surely never left. Through the page's own store.
 */
import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { setConnectionMaker } from "./connections";
import { addConversation, updateConversation } from "./ops";
import { callLine, exchangeRows } from "./said";
import type { ToolCall } from "./tools";
import { NeverLeft, readNotSent, saidToSend, WITHHELD, type ModelReply, type ModelRequest, type Receiver } from "./turn";
import type { Conversation, Said } from "./types";

const READ: ToolCall = { tool: "read", args: { id: "structure:1" } };
const GROW: ToolCall = { tool: "change", args: { command: "grow", id: "atom:1", group: "Me" } };
const NOT_READ = "This conversation may not read the page";
const A: Receiver = { id: "plugin-a", to: "a.example" };
const B: Receiver = { id: "plugin-b", to: "b.example" };

/** What becomes of a request handed over: a reply, whole; an error, after some words or none; or nothing, till Stop. */
type Came = ModelReply | { heard?: string; error: Error } | "nothing";

/** Methanol in a conversation's frame that may read and propose; `ask` sends it a message through `to`, its requests answered by `came` in turn. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: { atoms: [{ id: 1, el: "C", x: 0, y: 0, r: 0.3 }, { id: 2, el: "O", x: 1.5, y: 0, r: 0.3 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 as const }] }, nextId: 30 }));
  doc.edit("conversation", (d) => addConversation(d, { x0: -5, y0: -5, x1: 60, y1: 40 }));
  doc.edit("rights", (d) => updateConversation(d, 1, { rights: { read: true, propose: true } }));
  const c = () => doc.getState().conversations![0];
  const requests: ModelRequest[] = [];
  const ask = (to: Receiver, came: readonly Came[]) => {
    let k = 0;
    let end: ((e: Error) => void) | null = null;
    setConnectionMaker(() => ({
      ...to,
      stop: (why) => end?.(new Error(why)),
      send: async (request, heard) => {
        requests.push(request());
        const got = came[k++];
        if (got === "nothing") return new Promise<ModelReply>((_reply, fail) => (end = fail));
        if ("error" in got) {
          if (got.heard) heard?.(got.heard);
          throw got.error;
        }
        return got;
      },
    }));
    return store.getState().sendToConversation(1, "Go on.");
  };
  return {
    doc,
    store,
    c,
    requests,
    ask,
    mayRead: (read: boolean) => store.getState().updateConversation(1, { rights: { read } }),
    /** What the last request held of each tool's answer: all of it, or the words it was given instead. */
    told: () => requests[requests.length - 1].said.flatMap((s) => (s.by === "tool" ? [s.ok ? "given" : s.answer] : [])),
    /** What the last request held of the answer to the change. */
    changed: () => JSON.stringify(requests[requests.length - 1].said.find((s) => s.by === "tool" && s.tool === "change")),
    /** Whether the last request held anything of the structure as it reads. */
    ofThePage: () => /mappedSmiles|"smiles"|\[CH3|\[OH/.test(JSON.stringify(requests[requests.length - 1].said)),
    card: () => exchangeRows(c().said).flatMap((r) => (r.kind === "call" ? [callLine(r.call, r.answer)] : [])),
    log: () => c().sent.map((s) => [s.to, ...s.things.map((t) => t.id)]),
    word: () => c().said.flatMap((s) => (s.by === "meno" ? [s.text] : [])),
  };
}
const DONE = "Read a structure in the frame · Done";

afterEach(() => setConnectionMaker(() => null));

describe("one model after another, May read switched off between", () => {
  it("the second is given nothing that was read for the first, nor what a change left there: its log names nothing, and the card goes on saying what was read", async () => {
    const p = page();
    await p.ask(A, [{ text: "", calls: [READ, GROW] }, { text: "I see." }]);
    const whole = p.changed();
    expect([p.ofThePage(), whole]).toEqual([true, expect.stringContaining("mappedSmiles")]);
    p.mayRead(false);
    await p.ask(B, [{ text: "Yes." }]);
    expect(p.told()).toEqual([NOT_READ, "given"]);
    expect([p.ofThePage(), p.changed()]).toEqual([false, expect.not.stringContaining("miles")]);
    expect(p.log()).toEqual([["a.example"], ["a.example", "structure:1", "structure:1"], ["b.example"]]);
    expect(p.card()[0]).toBe(DONE);
  });

  it("back to the first: it is given again what it had, and that is not named a second time", async () => {
    const p = page();
    await p.ask(A, [{ text: "", calls: [READ, GROW] }, { text: "I see." }]);
    p.mayRead(false);
    await p.ask(B, [{ text: "Yes." }]);
    await p.ask(A, [{ text: "Yes." }]);
    expect(p.told()).toEqual(["given", "given"]);
    expect([p.ofThePage(), p.changed()]).toEqual([true, expect.stringContaining("mappedSmiles")]);
    expect(p.log().slice(2)).toEqual([["b.example"], ["a.example"]]);
  });

  it("with May read on the second is given it, and its log names it as the first's did; from then on it has had it too", async () => {
    const p = page();
    await p.ask(A, [{ text: "", calls: [READ] }, { text: "I see." }]);
    await p.ask(B, [{ text: "Yes." }]);
    expect(p.log()).toEqual([["a.example"], ["a.example", "structure:1"], ["b.example", "structure:1"]]);
    p.mayRead(false);
    for (const to of [B, A, B]) {
      await p.ask(to, [{ text: "Yes." }]);
      expect(p.told()).toEqual(["given"]);
    }
    expect(p.log().slice(3)).toEqual([["b.example"], ["a.example"], ["b.example"]]);
  });

  it("another is another plugin or another host: each alone is enough", async () => {
    for (const [to, told] of [[A, "given"], [{ ...A, to: B.to }, NOT_READ], [{ ...A, id: B.id }, NOT_READ]] as const) {
      const p = page();
      await p.ask(A, [{ text: "", calls: [READ] }, { text: "I see." }]);
      p.mayRead(false);
      await p.ask(to, [{ text: "Yes." }]);
      expect(p.told()).toEqual([told]);
    }
  });

  it("a page saved and opened where another model is set up: the same", async () => {
    const p = page();
    await p.ask(A, [{ text: "", calls: [READ] }, { text: "I see." }]);
    const back = readWorkspace(workspaceText(p.store.getState()))!;
    for (const [to, told] of [[A, "given"], [B, NOT_READ]] as const) {
      const q = page();
      q.doc.edit("open", (d) => ({ ...d, conversations: [{ ...back.conversations![0], id: 1 }] }));
      q.mayRead(false);
      await q.ask(to, [{ text: "Yes." }]);
      expect(q.told()).toEqual([told]);
    }
  });
});

describe("a request handed over, and whether it came", () => {
  const lost = () => new Error("the connection was lost");

  it.each([
    ["the connection lost before a word", { error: lost() }, NOT_READ],
    ["only blanks before it was lost", { heard: " \n", error: lost() }, NOT_READ],
    ["a reply with no word and no call", { text: "" }, NOT_READ],
    ["the connection lost in the middle of its words", { heard: "I see an al", error: lost() }, "given"],
    ["a reply that calls a tool and says nothing", { text: "", calls: [GROW] }, "given"],
  ] as const)("%s: with May read off it goes again only where it surely came; the card and the log say it was sent", async (_how, came, told) => {
    const p = page();
    await p.ask(A, [{ text: "", calls: [READ] }, came as Came, { error: lost() }]);
    p.mayRead(false);
    await p.ask(A, [{ text: "Yes." }]);
    expect(p.told()[0]).toBe(told);
    expect(p.ofThePage()).toBe(told === "given");
    expect(p.card()[0]).toBe(DONE);
    // (named with the first request that held the reading; and with the next, where that held a change's answer of it)
    const named = "calls" in came ? 2 : 1;
    expect(p.log().filter((l) => l.includes("structure:1"))).toEqual(Array.from({ length: named }, () => ["a.example", "structure:1"]));
    // (switched on again: it goes, and is had once it is answered)
    p.mayRead(true);
    await p.ask(A, [{ text: "Yes." }]);
    p.mayRead(false);
    await p.ask(A, [{ text: "Yes." }]);
    expect(p.told()[0]).toBe("given");
    expect(p.log().filter((l) => l.includes("structure:1"))).toHaveLength(named);
  });

  it("Stop before the first word: it is not known to have come, and does not go again; the card and the log say it was sent", async () => {
    const p = page();
    const done = p.ask(A, [{ text: "", calls: [READ] }, "nothing"]);
    await vi.waitFor(() => expect(p.requests).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 0));
    p.store.getState().stopConversation(1);
    await done;
    p.mayRead(false);
    await p.ask(A, [{ text: "Yes." }]);
    expect(p.told()).toEqual([NOT_READ]);
    expect(p.card()).toEqual([DONE]);
    expect(p.log()).toEqual([["a.example"], ["a.example", "structure:1"], ["a.example"]]);
  });

  it.each([["no network", "Talker could not reach a.example"], ["no key", "No key is kept for talker: add it in Settings, Conversations"]])("%s: it surely never left, and the card and the log say that it was not sent", async (_how, why) => {
    const p = page();
    await p.ask(A, [{ text: "", calls: [READ] }, { error: new NeverLeft(why) }]);
    expect(p.word()).toEqual([`The model could not be reached, and nothing was sent: ${why}`]);
    expect(p.log()).toEqual([["a.example"]]);
    // (May read on, the next request that goes names it)
    const later = structuredClone(p.c());
    await p.ask(A, [{ text: "Yes." }]);
    expect([p.told(), p.log()]).toEqual([["given"], [["a.example"], ["a.example", "structure:1"]]]);
    // (off, it is held back as any reading that went to no one is: on the card too)
    p.doc.edit("as it was", (d) => ({ ...d, conversations: [later] }));
    p.mayRead(false);
    await p.ask(A, [{ text: "Yes." }]);
    expect([p.told(), p.card(), p.log()]).toEqual([[NOT_READ], [`Not done: ${NOT_READ}`], [["a.example"], ["a.example"]]]);
  });

  it("one that never left takes back its own hand-over alone: what went to another model, or to this one before, stays sent", async () => {
    const p = page();
    await p.ask(A, [{ text: "", calls: [READ] }, { text: "I see." }]);
    await p.ask(B, [{ error: new NeverLeft("no such host") }]);
    await p.ask(A, [{ error: new NeverLeft("no such host") }]);
    expect(p.log()).toEqual([["a.example"], ["a.example", "structure:1"]]);
    p.mayRead(false);
    await p.ask(A, [{ text: "Yes." }]);
    expect(p.told()).toEqual(["given"]);
    await p.ask(B, [{ text: "Yes." }]);
    expect(p.told()).toEqual([NOT_READ]);
  });
});

describe("what a change answered, once what it is of has left the frame", () => {
  /** Methanol's atoms and whatever is bonded to them moved to `x`, as the person drags them. */
  const moved = (p: ReturnType<typeof page>, x: number) => p.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + x })) } }));

  it("is told as done alone, nothing of the structure in it - as a reading of it is withheld -, and goes whole again once it is back", async () => {
    const p = page();
    await p.ask(A, [{ text: "", calls: [GROW] }, { text: "I see." }]);
    const whole = p.changed();
    expect(whole).toContain("mappedSmiles");
    moved(p, 400);
    await p.ask(A, [{ text: "Yes." }]);
    expect(p.ofThePage()).toBe(false);
    expect(JSON.parse(p.changed())).toMatchObject({ ok: true, answer: { grown: "atom:1", group: "Me", withheld: WITHHELD } });
    moved(p, -400);
    await p.ask(A, [{ text: "Yes." }]);
    expect(p.changed()).toBe(whole);
    // (the card's row keeps the whole answer throughout, and the log names it with the request that held it first, no more)
    expect(p.log()).toEqual([["a.example"], ["a.example", "structure:1"], ["a.example"], ["a.example"]]);
  });

  it("of one of the things it names is enough; what says no more than what was done, and what a deletion took away, withhold nothing", async () => {
    const p = page();
    const put = (args: object): ToolCall => ({ tool: "put", args: { ...args } });
    await p.ask(A, [{ text: "", calls: [put({ what: "structure", smiles: "CCO" }), put({ what: "structure", smiles: "CCN" }), put({ what: "arrow" })] }, { text: "There." }]);
    const [ethanol, amine, arrow] = p.c().said.flatMap((s) => (s.by === "tool" ? [s.answer as { id: string; atoms: string[] }] : []));
    await p.ask(A, [{ text: "", calls: [{ tool: "change", args: { command: "delete", ids: [arrow.id] } }, { tool: "change", args: { command: "delete", ids: [ethanol.atoms[2], amine.atoms[2]] } }] }, { text: "Done." }]);
    const answers = () => saidToSend(p.doc.getState(), p.c()).flatMap((s) => (s.by === "tool" ? [s.answer as Record<string, unknown>] : []));
    const left = [ethanol, amine].map(({ id }) => ({ id, smiles: "CC" }));
    expect(answers().slice(2)).toEqual([{ id: arrow.id }, { deleted: [arrow.id] }, { deleted: [ethanol.atoms[2], amine.atoms[2]], left }]);
    // (of an answer that tells of both, the log counts of each what is of it)
    expect(p.c().sent[3].things).toEqual(left.map((l) => ({ id: l.id, chars: JSON.stringify(l).length })));
    // (the ethanol's rest alone out of the frame)
    p.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (ethanol.atoms.includes(`atom:${a.id}`) ? { ...a, x: a.x + 400 } : a)) } }));
    expect(answers()).toEqual([{ id: ethanol.id, atoms: ethanol.atoms }, { id: amine.id, atoms: amine.atoms }, { id: arrow.id }, { deleted: [arrow.id] }, { deleted: [ethanol.atoms[2], amine.atoms[2]], withheld: WITHHELD }]);
  });
});

describe("the send log, of changes", () => {
  it("names what a change's answer held, as a reading's, with how much of it; nothing where the answer named nothing", async () => {
    const p = page();
    await p.ask(A, [{ text: "", calls: [READ, GROW, { tool: "put", args: { what: "structure", smiles: "CCO" } }] }, { text: "", calls: [{ tool: "put", args: { what: "text", text: "Dry the flask." } }] }, { text: "There." }]);
    const [read, grown, put, words] = p.c().said.flatMap((s) => (s.by === "tool" ? [s.answer as { id: string }] : []));
    expect(p.log()).toEqual([["a.example"], ["a.example", "structure:1", "structure:1", put.id], ["a.example", words.id]]);
    const size = (v: unknown) => JSON.stringify(v).length;
    expect(p.c().sent[1].things).toEqual([{ id: "structure:1", chars: size(read) }, { id: "structure:1", chars: size(grown) }, { id: put.id, chars: size(put) }]);
  });

  it("names what a refusal told of the page; a name that is nothing there names nothing", async () => {
    const p = page();
    await p.ask(A, [{ text: "", calls: [{ tool: "change", args: { command: "delete", ids: ["structure:99"] } }, { tool: "change", args: { command: "rewrite", id: "structure:1", smiles: "[CH3:77]O" } }] }, { text: "I see." }]);
    const told = p.c().said.flatMap((s) => (s.by === "tool" ? [[s.ok, String(s.answer)]] : []));
    expect(told.map(([ok]) => ok)).toEqual([false, false]);
    expect(told[1][1]).toMatch(/structure:1|atom:[12]\b/);
    expect(p.log()).toEqual([["a.example"], ["a.example", "structure:1"]]);
  });
});

describe("what a model is not known to have had", () => {
  const tool = (at: number, more: object = {}) => ({ by: "tool", tool: "read", answer: { n: at }, ok: true, at, ...more }) as Said;
  const of = (said: Said[], to: Receiver | null) => readNotSent({ said } as unknown as Conversation, to).map((s) => s.at);

  it("the readings with no mark, another's mark, or a mark that says no more than that it was handed over", () => {
    const said = [tool(1), tool(2, { sent: [A] }), tool(3, { sent: [{ ...A, had: true }] }), tool(4, { sent: [{ ...B, had: true }, A] }), tool(5, { sent: [B, { ...A, had: true }] })];
    expect([of(said, A), of(said, B), of(said, null)]).toEqual([[1, 2, 4], [1, 2, 3, 5], [1, 2, 3, 4, 5]]);
  });
});
