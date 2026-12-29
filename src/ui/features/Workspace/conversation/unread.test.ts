/**
 * What a change's answer says where the conversation may not read (docs/CONVERSATIONS.md, *Rights*): what was done, and nothing of
 * the page that the model did not write itself - for every change of the table, in a turn and to a session outside Meno. The
 * person's card keeps the whole answer.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { NO_ROOM } from "./change";
import { setConnectionMaker } from "./connections";
import { addConversation, updateConversation } from "./ops";
import { exchangeRows } from "./said";
import { scriptedModel } from "./scripted";
import { entryNameOf, TABLE } from "./table";
import { NO_SUCH } from "./tools";
import { stoppedBefore, toldOf, type ModelReply, type ModelRequest } from "./turn";
import type { ToolCall } from "./types";
import { NOT_SAID, SAYS, withoutReading } from "./unread";
import { refusalOver } from "./wholePage";

const CHANGES = TABLE.filter((e) => e.right === "propose");
const NONE = () => false;
const callOf = (e: (typeof TABLE)[number]): ToolCall => ({ tool: e.tool, args: JSON.parse(e.example) as Record<string, unknown> });

afterEach(() => setConnectionMaker(() => null));

describe("each change of the table, answered to one who may not read", () => {
  it("has what it says of itself, or is one that puts one thing there; and nothing is there for a change there is not", () => {
    const of = CHANGES.map(entryNameOf);
    expect(Object.keys(SAYS).filter((n) => !of.includes(n))).toEqual([]);
    expect(of.filter((n) => n.startsWith("change ") && !(n in SAYS))).toEqual([]);
    for (const e of CHANGES.filter((x) => !(entryNameOf(x) in SAYS))) expect(withoutReading(callOf(e), { ok: true, answer: { id: "arrow:5", line: "CCO" } }, NONE)).toEqual({ id: "arrow:5" });
  });

  it.each(CHANGES.map((e) => [entryNameOf(e), e] as const))("%s: names of what it put, and its call - no word of the page's, in whatever field", (_name, e) => {
    const SECRET = "CC(Br)N of the page";
    const thing = { id: "structure:90", ref: SECRET, smiles: SECRET, line: SECRET, structure: "structure:91", number: SECRET };
    const names = ["atom:90", SECRET, thing];
    // (every field an answer has, each holding a name and words of the page)
    const answer = Object.fromEntries(
      ["atoms", "added", "steps", "sets", "molecules", "structures", "compounds", "gone", "left", "changed", "smiles", "mappedSmiles", "was", "now", "line", "of", "from", "group", "name", "copyOf", "kept", "readsOtherwise", "value", "cleaned", "parts", "deleted", "labels", "labelsLeft", "alsoDeleted", "removed", "retied", "leftSet", "joinedSet", "emptied", "movedAside", "notes", "leftToPerson", "relation", "orbital", "on"].map((k) => [k, names]),
    );
    const said = withoutReading(callOf(e), { ok: true, answer: { ...answer, id: "structure:90" } }, NONE);
    expect(JSON.stringify(said)).not.toContain(SECRET);
    expect(JSON.stringify(said)).not.toBe("{}");
    // (nor where the answer's own id is not a name, or it has no answer at all)
    expect(JSON.stringify(withoutReading(callOf(e), { ok: true, answer: { ...answer, id: SECRET } }, NONE))).not.toContain(SECRET);
    for (const bare of [null, undefined, SECRET, 7]) expect(JSON.stringify(withoutReading(callOf(e), { ok: true, answer: bare }, NONE)) ?? "").not.toContain(SECRET);
  });

  it("a command it does not know: that it was done", () => {
    expect(withoutReading({ tool: "change", args: { command: "constructor" } }, { ok: true, answer: { smiles: "CCO" } }, NONE)).toEqual({ done: true });
  });
});

describe("a change refused, to one who may not read", () => {
  const refused = (call: ToolCall, why: string, also: (why: string) => boolean = NONE) => withoutReading(call, { ok: false, answer: why }, also);
  const REWRITE: ToolCall = { tool: "change", args: { command: "rewrite", id: "structure:1", smiles: "[CH3:1]C" } };

  it("why, where the call alone says it or it names nothing of the page; else that it is not said", () => {
    expect(refused(REWRITE, "The Br at atom:4 would be lost")).toBe(NOT_SAID);
    expect(refused(REWRITE, NO_ROOM)).toBe(NO_ROOM);
    // (and as one of the whole page is told it)
    const ofPage = refusalOver({ page: true }, NO_ROOM);
    expect(ofPage).not.toBe(NO_ROOM);
    expect(refused(REWRITE, ofPage)).toBe(ofPage);
    expect(refused(REWRITE, `${NO_SUCH}. Not in the frame: structure:1: {"command": "rewrite"}`)).toBe(NO_SUCH);
    expect(refused(REWRITE, stoppedBefore("change"))).toBe(NOT_SAID);
    expect(refused(REWRITE, stoppedBefore("change"), (why) => why === stoppedBefore("change"))).toBe(stoppedBefore("change"));
    expect(refused({ tool: "put", args: { what: "structure", smiles: "C(" } }, "That SMILES is not read")).toBe("That SMILES is not read");
  });

  it("the turn's own words, as they are: a call it stopped, before or part way, and one it may not make", () => {
    const rights = { read: false, propose: true };
    for (const why of [stoppedBefore("change"), "Stopped part way: some of it may have been made", "This conversation may not propose changes: \"May propose changes there\" is off. The person turns it on in the column, which a double-click on the conversation's card or tab opens"])
      expect(toldOf(REWRITE, { ok: false, answer: why }, rights)).toBe(why);
    expect(toldOf(REWRITE, { ok: false, answer: "The Br at atom:4 would be lost" }, rights)).toBe(NOT_SAID);
  });
});

/** 1-bromopropan-2-ol in the frame of a conversation that may propose, and read as `read` says. */
function page(read: boolean) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({
    ...d,
    model: {
      atoms: [
        { id: 1, el: "C", x: 0, y: 0, r: 0.3 },
        { id: 2, el: "C", x: 1.3, y: 0.75, r: 0.3 },
        { id: 3, el: "O", x: 1.3, y: 2.25, r: 0.3 },
        { id: 4, el: "C", x: 2.6, y: 0, r: 0.3 },
        { id: 5, el: "Br", x: 3.9, y: 0.75, r: 0.3 },
      ],
      bonds: [
        { id: 6, a: 1, b: 2, order: 1 as const },
        { id: 7, a: 2, b: 3, order: 1 as const },
        { id: 8, a: 2, b: 4, order: 1 as const },
        { id: 9, a: 4, b: 5, order: 1 as const },
      ],
    },
    nextId: 30,
  }));
  doc.edit("conversation", (d) => addConversation(d, { x0: -20, y0: -20, x1: 60, y1: 40 }));
  doc.edit("rights", (d) => updateConversation(d, 1, { rights: { read, propose: true } }));
  const requests: ModelRequest[] = [];
  const send = (replies: readonly ModelReply[]) => {
    let k = 0;
    setConnectionMaker(() => scriptedModel((r) => (requests.push(r), replies[k++])));
    return store.getState().sendToConversation(1, "Go on.");
  };
  const rows = () => exchangeRows(doc.getState().conversations![0].said).flatMap((r) => (r.kind === "call" && r.answer?.by === "tool" ? [r.answer] : []));
  const told = (k: number) => requests[k].said.flatMap((s) => (s.by === "tool" ? [s.answer] : []));
  return { doc, store, requests, send, rows, told };
}

describe("changes in a turn, May read off", () => {
  const CALLS: ToolCall[] = [
    { tool: "change", args: { command: "grow", id: "atom:1", group: "Me" } },
    { tool: "change", args: { command: "rewrite", id: "structure:1", smiles: "[CH3:1]C" } },
    { tool: "change", args: { command: "delete", ids: ["bond:8"] } },
  ];

  it.each(CALLS.map((c) => [String(c.args!.command), c] as const))("%s: the model is told what was done and nothing it did not write, now and later; the card has all of it", async (_n, call) => {
    const p = page(false);
    await p.send([{ text: "", calls: [call] }, { text: "Done." }]);
    await p.send([{ text: "Yes." }]);
    const [row] = p.rows();
    for (const k of [1, 2]) {
      expect(p.told(k)).toEqual([toldOf(call, row, { read: false, propose: true })]);
      expect(JSON.stringify(p.requests[k].said)).not.toMatch(/Br|mappedSmiles/);
    }
    // (the person's: as it is with May read on)
    const q = page(true);
    await q.send([{ text: "", calls: [call] }, { text: "Done." }]);
    expect(row.answer).toEqual(q.rows()[0].answer);
    expect(q.told(1)).toEqual([q.rows()[0].answer]);
  });

  // (what each says of the page beyond its call: the card's answer has `more`, and what the model is told has not)
  it.each([
    ["a structure cleaned up, its labels drawn out", { command: "clean_up", ids: ["structure:1"], options: { labels: "drawnOut" } }, "added", { cleaned: ["structure:1"] }],
    ["a part of one cleaned up", { command: "clean_up", ids: ["atom:1", "atom:2", "atom:3"] }, "parts", { cleaned: ["atom:1", "atom:2", "atom:3"] }],
    ["one moved out of its set", { command: "move", ids: ["structure:1"], by: { x: 30, y: 0 } }, "leftSet", { moved: ["structure:1"], by: { x: 30, y: 0 } }],
    ["one deleted out of its set", { command: "delete", ids: ["structure:1"] }, "emptied", { deleted: ["structure:1"] }],
  ])("%s: told that it was done, and nothing of where it lies or what it holds", async (_n, args, more, said) => {
    const p = page(false);
    // (drawn awry, its Br an OMe by its label, in a set of its own)
    p.doc.edit("set", (d) => ({
      ...d,
      model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 5 ? { ...a, el: "OMe", y: 1.6 } : a.id === 3 ? { ...a, x: 2.4 } : a)) },
      sets: [{ id: 1, name: "Mine", x0: -4, y0: -4, x1: 8, y1: 6, members: [{ structure: [1, 2, 3, 4, 5] }] }],
      nextWorkflowId: 2,
    }) as never);
    const call: ToolCall = { tool: "change", args };
    await p.send([{ text: "", calls: [call] }, { text: "Done." }]);
    const [row] = p.rows();
    expect(row.ok, JSON.stringify(row.answer)).toBe(true);
    expect(Object.keys(row.answer as object)).toContain(more);
    expect(p.told(1)).toEqual([said]);
    expect(JSON.stringify(p.requests[1].said.filter((s) => s.by !== "model"))).not.toMatch(/OMe|Mine|set:1/);
  });

  it("an orbital put, and one asked for where there is no such atom: by its own name; not why", async () => {
    const p = page(false);
    const put = (on: string): ToolCall => ({ tool: "put", args: { what: "orbital", orbital: "p", on } });
    await p.send([{ text: "", calls: [put("atom:3"), put("bond:7")] }, { text: "Done." }]);
    const id = p.doc.getState().relations![0].id;
    expect(p.told(1)).toEqual([{ id: `relation:${id}` }, NOT_SAID]);
    // (the card says why: a p orbital goes on an atom)
    expect(p.rows()[1].answer).not.toBe(NOT_SAID);
  });

  it("an answer that went whole while May read was on goes on as it was; one that did not is told whole once it is on", async () => {
    const p = page(true);
    await p.send([{ text: "", calls: [CALLS[0]] }, { text: "Done." }]);
    const whole = p.rows()[0].answer;
    expect(JSON.stringify(whole)).toContain("Br");
    p.store.getState().updateConversation(1, { rights: { read: false } });
    await p.send([{ text: "Yes." }]);
    expect(p.told(2)).toEqual([whole]);
    const q = page(false);
    await q.send([{ text: "", calls: [CALLS[0]] }, { text: "Done." }]);
    q.store.getState().updateConversation(1, { rights: { read: true } });
    await q.send([{ text: "Yes." }]);
    expect(q.told(2)).toEqual([q.rows()[0].answer]);
  });

  it("a turn that failed is told to have stopped, not over what, which may name what is there; the card says it", async () => {
    const p = page(false);
    // (the page's own call failing, in words of what is there)
    const { addPlus } = p.store.getState();
    p.store.setState({ addPlus: () => { throw new Error("no room beside the Br"); } });
    await p.send([{ text: "", calls: [{ tool: "put", args: { what: "plus" } }] }]);
    p.store.setState({ addPlus });
    const words = (k: number) => p.requests[k].said.flatMap((s) => (s.by === "meno" ? [s.text] : []));
    expect(p.doc.getState().conversations![0].said.flatMap((s) => (s.by === "meno" ? [s.text] : []))).toEqual(["The turn stopped: no room beside the Br"]);
    await p.send([{ text: "Yes." }]);
    expect(words(1)).toEqual(["The turn stopped"]);
    p.store.getState().updateConversation(1, { rights: { read: true } });
    await p.send([{ text: "Yes." }]);
    expect(words(2)).toEqual(["The turn stopped: no room beside the Br"]);
  });
});
