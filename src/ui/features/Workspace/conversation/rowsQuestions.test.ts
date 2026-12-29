/**
 * The rows to check of a set of a PDF's compounds handed to a conversation (docs/CONVERSATIONS.md, *A PDF's rows to check*): read and
 * looked at by that one alone, as far as its frame reaches, and answered as proposals the person keeps or discards.
 */
import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument, setFigureChecked } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { CompoundSource, Model } from "../store/types";
import { regionText, type CompoundRow } from "../utils/compoundSet";
import { compoundSetAdded, compoundsFilled } from "../utils/compoundSetPage";
import { atomAs } from "../utils/figures";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { CHECKED } from "../workflow/answers";
import { EVERY } from "../workflow/asked";
import { setMembers } from "../workflow/entries";
import { partsOf } from "../workflow/parts";
import { rowsAsked } from "../workflow/rowsAsked";
import { setConnectionMaker } from "./connections";
import { ANOTHER_ANSWERED, NO_SUCH_CHOICE } from "./questions";
import { ROW_NOT_ASKED, ROWS_NOT_HANDED } from "./rowsQuestions";
import { callSaid } from "./said";
import { scriptedModel } from "./scripted";
import { saidToSend, TAKEN_BACK } from "./turn";

const drawn = vi.hoisted(() => vi.fn(async (_sha: string, _page: number, _box: readonly number[], dpi: number) => ({ png: new Uint8Array([1, 2, 3]), width: 120, height: 90, dpi })));
vi.mock("../../../../lib/pdf/reader", async (whole) => ({ ...(await whole<object>()), boxPicture: drawn }));

const sha = "d".repeat(64);
/** Ethanol, its last atom `el`, read from page `page` at `x`, `y`; that atom marked, where `unsure`. */
function read(page: number, x: number, y: number, el: string, unsure?: string): Model {
  const seen = (dx: number, dy: number) => ({ sha256: sha, page, x: x + dx, y: y + dy, bond: 14.4 });
  const bonds: Model["bonds"] = [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 2, b: 3, order: 1 }];
  const atoms: Model["atoms"] = [
    { id: 1, el: "C", x: -1, y: 0, r: 0.3, seen: seen(0, 0) },
    { id: 2, el: "C", x: 0, y: 0.5, r: 0.3, seen: seen(12.5, -7.2) },
    { id: 3, el, x: 1, y: 0, r: 0.3, seen: seen(25, 0) },
  ];
  if (unsure) atoms[2] = { ...atoms[2], unsure: { said: [unsure], as: atomAs(atoms[2], bonds) } };
  return { atoms, bonds };
}
const place = (page: number, x: number, y: number, label: string, unsure?: string): CompoundSource => ({ at: regionText(sha, page, [x, y, x + 30, y + 20]), label, ...(unsure ? { unsure } : {}) });
/** 1, sure; 2, its O in doubt; 3 on two pages, two structures; 4, its F in doubt. */
const ROWS: CompoundRow[] = [
  { key: "one", model: read(0, 100, 100, "O"), sources: [place(0, 100, 100, "1")] },
  { key: "two", model: read(0, 100, 200, "O", "Read as O, as near to Q"), sources: [place(0, 100, 200, "2")] },
  { key: "three", model: read(0, 100, 300, "N"), sources: [place(0, 100, 300, "3", "3 also numbers a different structure (p. 2)")] },
  { key: "other", model: read(1, 100, 100, "S"), sources: [place(1, 100, 100, "3", "3 also numbers a different structure (p. 1)")] },
  { key: "four", model: read(1, 100, 200, "F", "Read as F, as near to E"), sources: [place(1, 100, 200, "4")] },
];

/** A page with that set, its PDF, and a conversation over both - the second row outside its frame where `short`, the PDF where `far`; handed the set's questions unless `handed` says not. */
function page({ handed = true, short = false, far = false } = {}) {
  const doc = createWorkspaceDocument();
  const set = doc.getState().nextWorkflowId ?? 1;
  const filled = compoundsFilled(compoundSetAdded(doc.getState(), { x: 20, y: 0 }, { name: "made-up.pdf", sha256: sha }), set, ROWS);
  doc.reset({ ...filled, pdfs: [{ id: 900, name: "made-up.pdf", sha256: sha, pages: [[595, 842], [595, 842]], page: 0, x: far ? -4000 : -40, y: 0 }], nextId: 1000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const { structures } = setMembers(doc.getState(), doc.getState().sets![0]);
  // (the rows go along: the frame begins between the second and the third)
  const second = st().model.atoms.filter((a) => structures[1].includes(a.id)).map((a) => a.x);
  const frame = { x0: short ? Math.max(...second) + 0.2 : -200, y0: -200, x1: 200, y1: 200 };
  const conversation = () => {
    const id = st().addConversation(frame)!;
    st().updateConversation(id, { frame, rights: { read: true, propose: true } });
    return id;
  };
  const id = conversation();
  if (handed) st().handRows(set, id);
  const turn = async (calls: { tool: string; args: Record<string, unknown> }[], who = id) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls }, { text: "Done." }], "scripted-test-model", true));
    const before = doc.getState().conversations!.find((c) => c.id === who)!.said.length;
    await st().sendToConversation(who, "Go.");
    return doc.getState().conversations!.find((c) => c.id === who)!.said.slice(before).flatMap((x) => (x.by === "tool" ? [{ ok: x.ok, answer: x.answer as Record<string, never> & string, picture: x.picture }] : []));
  };
  const asked = () => rowsAsked(doc.getState(), doc.getState().sets![0]).waiting;
  const keys = asked().map((w) => w.question.key);
  const answer = (...answers: Record<string, unknown>[]) => ({ tool: "change", args: { command: "answer", id: `set:${set}`, answers } });
  const readSet = { tool: "read", args: { id: `set:${set}` } };
  const proposed = () => doc.getState().sets![0].proposed;
  return { doc, st, set, id, conversation, structures, turn, asked, keys, answer, readSet, proposed, one: () => doc.getState().conversations!.find((c) => c.id === id)! };
}
afterEach(() => {
  setConnectionMaker(() => null);
  drawn.mockClear();
});

describe("a PDF's rows to check, handed to a conversation", () => {
  it("are read by that one alone: which, why, their structures and their figures' regions", async () => {
    const p = page();
    const [got] = await p.turn([p.readSet]);
    const [two, three, four] = got.answer.questions as unknown as Record<string, unknown>[];
    const name = (row: number) => `structure:${Math.min(...p.structures[row])}`;
    expect(two).toEqual({ question: p.keys[0], row: 2, called: "2 \u00b7 p. 1", open: "Read as O, as near to Q", structure: name(1), atoms: [`atom:${Math.max(...p.structures[1])}`], figure: `pdf:${sha}/1/100,200,130,220`, choices: [{ choice: CHECKED, is: "Checked against the figure" }] });
    expect(three.choices).toEqual([
      { choice: expect.any(String), is: "This one \u00b7 p. 1", structure: name(2), figure: `pdf:${sha}/1/100,300,130,320` },
      { choice: expect.any(String), is: "That one \u00b7 p. 2", structure: name(3), figure: `pdf:${sha}/2/100,100,130,120` },
      { choice: EVERY, is: "Both" },
    ]);
    expect(three).not.toHaveProperty("structure");
    expect(four).toMatchObject({ called: "4 \u00b7 p. 2" });
    const other = p.conversation();
    const [none] = await p.turn([p.readSet], other);
    expect(none.answer).not.toHaveProperty("questions");
    const [no] = await p.turn([p.answer({ question: p.keys[0], choice: CHECKED })], other);
    expect(no.answer).toContain(ROWS_NOT_HANDED);
  });

  it("outside the frame are counted and no more, nor is a PDF outside it seen", async () => {
    const p = page({ short: true, far: true });
    const [got, no, look] = await p.turn([p.readSet, p.answer({ question: p.keys[0], choice: CHECKED }), { tool: "look", args: { id: `set:${p.set}`, question: p.keys[2] } }]);
    expect((got.answer.questions as unknown as { question: string }[]).map((q) => q.question)).toEqual(p.keys.slice(1));
    expect(got.answer.unseen).toBe(1);
    expect(JSON.stringify(got.answer)).not.toMatch(/pdf:|as near to Q/);
    expect(no.answer).toContain(ROW_NOT_ASKED);
    expect(look).toMatchObject({ ok: false, answer: expect.stringContaining("does not lie in the frame") });
    expect(drawn).not.toHaveBeenCalled();
  });

  it("are looked at one at a time, as the PDF prints them", async () => {
    const p = page();
    const look = (question: string, choice?: string) => ({ tool: "look", args: { id: `set:${p.set}`, question, ...(choice ? { choice } : {}) } });
    const other = p.asked()[1].question.choices[1];
    const [two, three, which] = await p.turn([look(p.keys[0]), look(p.keys[1], other), look(p.keys[1])]);
    expect(two).toMatchObject({ ok: true, picture: { width: 120, height: 90 }, answer: { shows: [`pdf:${sha}/1/100,200,130,220`] } });
    expect(three.answer.picture).toContain("3, That one \u00b7 p. 2");
    expect(drawn.mock.calls.map(([, at, box]) => [at, box])).toEqual([[0, [100, 200, 130, 220]], [1, [100, 100, 130, 120]]]);
    expect(which).toMatchObject({ ok: false, answer: expect.stringContaining("Several structures have this number") });
    // (taken back: neither what was read nor the picture goes again)
    expect(saidToSend(p.doc.getState(), p.one(), true).some((x) => x.by === "tool" && x.picture)).toBe(true);
    p.st().handRows(p.set, null);
    const sent = saidToSend(p.doc.getState(), p.one(), true).flatMap((x) => (x.by === "tool" ? [x] : []));
    expect(sent.some((x) => x.picture)).toBe(false);
    expect(sent[0].answer).toBe(TAKEN_BACK);
  });

  it("are answered as proposals: nothing of the rows changes till the person keeps one, and that is one step to undo", async () => {
    const p = page();
    const before = p.doc.getState().model;
    const that = p.asked()[1].question.choices[1];
    const call = p.answer({ question: p.keys[0], choice: CHECKED, why: "The figure shows O" }, { question: p.keys[1], choice: that }, { question: p.keys[2], why: "The figure shows Cl" });
    const [got] = await p.turn([call]);
    expect(got.answer).toEqual({ id: `set:${p.set}`, proposed: 2, leftOpen: 1, notAnswered: 0 });
    expect(callSaid(call as never)).toBe("A set asked: proposed answers to 2 questions, left one open");
    expect(p.doc.getState().model).toBe(before);
    expect(p.asked()).toHaveLength(3);
    expect(p.st().talking[p.id].changes).toContain("roposed 2 answers");
    p.st().settleRows(p.set, "keep", [p.keys[0]]);
    expect(p.asked().map((w) => w.question.key)).toEqual(p.keys.slice(1));
    expect(Object.keys(p.proposed()!).sort()).toEqual(p.keys.slice(1).sort());
    p.doc.undo();
    expect(p.asked()).toHaveLength(3);
    expect(Object.keys(p.proposed()!)).toHaveLength(3);
    // (all of the turn's kept on its own card: the one left open stays so, with why)
    p.st().keepConversationChanges(p.id);
    expect(p.asked().map((w) => w.question.key)).toEqual([p.keys[2]]);
    expect(setMembers(p.doc.getState(), p.doc.getState().sets![0]).records.map((r) => r!.sources![0].label)).toEqual(["1", "2", undefined, "3", "4"]);
    expect(Object.keys(p.proposed()!)).toEqual([p.keys[2]]);
    p.st().settleRows(p.set, "discard", [p.keys[2]]);
    expect(p.proposed()).toBeUndefined();
  });

  it("never change what the person said: neither proposed after it, nor kept", async () => {
    const p = page();
    await p.turn([p.answer({ question: p.keys[0], choice: CHECKED }, { question: p.keys[1], choice: EVERY })]);
    const own = p.asked()[1].question.choices[0];
    p.st().answerRows(p.set, [{ key: p.keys[1], choice: own }]);
    expect(Object.keys(p.proposed()!)).toEqual([p.keys[0]]);
    const said = p.doc.getState().sets![0].members;
    // (and one checked by its menu, what is proposed for it still standing: let go, not kept)
    p.doc.edit("checked", (d) => setFigureChecked(d, p.structures[1], true));
    p.st().settleRows(p.set, "keep", [p.keys[0], p.keys[1]]);
    expect(p.proposed()).toBeUndefined();
    expect(p.doc.getState().sets![0].members).toEqual(said);
    const [no] = await p.turn([p.answer({ question: p.keys[1], choice: EVERY })]);
    expect(no.answer).toContain(ROW_NOT_ASKED);
  });

  it("are refused whole where one answer is none of its own, or another conversation's stands", async () => {
    const p = page();
    const [no] = await p.turn([p.answer({ question: p.keys[0], choice: CHECKED }, { question: p.keys[1], choice: CHECKED })]);
    expect(no.answer).toContain(NO_SUCH_CHOICE);
    expect(p.proposed()).toBeUndefined();
    await p.turn([p.answer({ question: p.keys[0], choice: CHECKED })]);
    const other = p.conversation();
    p.st().handRows(p.set, other);
    const [taken] = await p.turn([p.answer({ question: p.keys[0], why: "x" })], other);
    expect(taken.answer).toContain(ANOTHER_ANSWERED);
  });

  it("stay handed, and proposed for, in the file; a copy of the set is handed to none", async () => {
    const p = page();
    await p.turn([p.answer({ question: p.keys[0], choice: CHECKED, why: "As drawn" })]);
    const was = p.doc.getState().sets![0];
    const back = readWorkspace(workspaceText(p.st()))!.workflow!.sets[0];
    expect([back.handed, back.proposed]).toEqual([was.handed, was.proposed]);
    const copy = partsOf(p.doc.getState(), new Set([p.set]), new Set())!.sets[0];
    expect([copy.handed, copy.proposed]).toEqual([undefined, undefined]);
    // (that conversation deleted: to none, and what it proposed stands for the person)
    p.st().removeConversation(p.id);
    expect(p.doc.getState().sets![0].handed).toBeUndefined();
    expect(Object.keys(p.proposed()!)).toEqual([p.keys[0]]);
  });
});
