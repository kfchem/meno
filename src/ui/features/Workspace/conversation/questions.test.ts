/**
 * A step's questions handed to a conversation (docs/CONVERSATIONS.md, *A step's questions*): read by that one alone, answered by the
 * scripted model as proposals, kept or discarded by the person - known answers, each through the page's own path.
 */
import "../parts/all";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { PLUGINS } from "../../../../lib/calc/catalog";
import { useReaders } from "../../../../lib/calc/workers";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { inputKey } from "../workflow/flow";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { partsOf } from "../workflow/parts";
import { procedureOf } from "../workflow/procedures";
import { readWorkflow } from "../workflow/saved";
import { waitingAt } from "../workflow/asked";
import { setConnectionMaker } from "./connections";
import { ANOTHER_ANSWERED, ANSWERED_BY_PERSON, ASKED_NO_MORE, NO_SUCH_CHOICE, NOT_HANDED } from "./questions";
import { callSaid } from "./said";
import { scriptedModel } from "./scripted";
import { askedOf, askingStep, BUTANOLS } from "./testAsking";
import { saidToSend, TAKEN_BACK } from "./turn";

const FRAME = { x0: -10, y0: -30, x1: 120, y1: 40 };
/** Butan-2-ol, its stereocentre its third atom, `x` along: atoms `base` + 1 to 5. */
const butanol = (base: number, x: number): Model => {
  const at = [["C", 0, 0], ["C", 1, 0.5], ["C", 2, 0], ["C", 3, 0.5], ["O", 2, -1]] as const;
  return {
    atoms: at.map(([el, u, v], i) => ({ id: base + 1 + i, el, x: x + u * L * 0.87, y: 5 + v * L, r: 0.3 })),
    bonds: ([[1, 2], [2, 3], [3, 4], [3, 5]] as const).map(([a, b], i) => ({ id: base + 11 + i, a: base + a, b: base + b, order: 1 as const })),
  };
};

/**
 * Three butan-2-ols in a set, a step that asks about all three and a conversation over it - the third outside the frame, its set and
 * all the rest inside; the questions handed over unless `handed` says not.
 */
function page(handed = true) {
  const doc = createWorkspaceDocument();
  const parts = [butanol(100, 0), butanol(200, 12), butanol(300, 124)];
  doc.reset({ ...doc.getState(), model: { atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) }, nextId: 1000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const conversation = () => {
    const id = st().addConversation(FRAME)!;
    st().updateConversation(id, { frame: FRAME, rights: { read: true, propose: true } });
    return id;
  };
  const id = conversation();
  const { step, asked, at } = askingStep(doc, st, { x0: -4, y0: 0, x1: 134, y1: 10 }, 20, -10);
  if (handed) st().handQuestions(step, id);
  const turn = async (calls: { tool: string; args: Record<string, unknown> }[], who = id) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls }, { text: "Done." }]));
    const before = doc.getState().conversations!.find((c) => c.id === who)!.said.length;
    await st().sendToConversation(who, "Go.");
    return doc.getState().conversations!.find((c) => c.id === who)!.said.slice(before).flatMap((x) => (x.by === "tool" ? [{ ok: x.ok, answer: x.answer as Record<string, never> & string }] : []));
  };
  const answers = (...all: Record<string, unknown>[]) => ({ tool: "change", args: { command: "answer", id: `step:${step}`, answers: all } });
  const read = { tool: "read", args: { id: `step:${step}` } };
  const wait = () => waitingAt(doc.getState(), at()).waiting.map((w) => w.place);
  return { doc, st, id, step, asked, at, turn, answers, read, wait, conversation };
}

beforeAll(() => useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} }));
afterEach(() => setConnectionMaker(() => null));

const without = (d: WorkspaceDocument) => ({ model: d.model, sets: d.sets, steps: d.steps, wires: d.wires });

describe("a step's questions handed to a conversation", () => {
  it("are read with their choices by the one they are handed to: a structure outside the frame by its question alone", async () => {
    const p = page();
    expect(p.asked).toHaveLength(3);
    const [got] = await p.turn([p.read]);
    expect(got.ok).toBe(true);
    // ((S)- and (R)-butan-2-ol, each centre by its place in the SMILES beside it)
    const choices = [{ choice: BUTANOLS[0], stereo: { "3": "S" } }, { choice: BUTANOLS[1], stereo: { "3": "R" } }, { choice: "every", makes: 2 }, { choice: "aside" }];
    const open = "1 stereocentre not specified";
    expect((got.answer as unknown as { questions: unknown }).questions).toEqual([
      { question: p.asked[0].key, row: 1, structure: "structure:101", atoms: ["atom:102"], open, choices },
      { question: p.asked[1].key, row: 2, structure: "structure:201", atoms: ["atom:202"], open, choices },
      { question: p.asked[2].key, row: 3, open, choices },
    ]);
  });

  it("are read and answered by no other, and by none once taken back - what was read of them not sent again", async () => {
    const p = page(false);
    const [not, refused] = await p.turn([p.read, p.answers({ question: p.asked[0].key, choice: "every" })]);
    expect(not.answer).not.toHaveProperty("questions");
    expect(refused).toMatchObject({ ok: false });
    expect(String(refused.answer)).toContain(NOT_HANDED);
    p.st().handQuestions(p.step, p.id);
    const [now] = await p.turn([p.read]);
    expect(now.answer).toHaveProperty("questions");
    const c = () => p.doc.getState().conversations!.find((x) => x.id === p.id)!;
    const reads = () => JSON.stringify(saidToSend(p.doc.getState(), { ...c(), said: c().said.filter((x) => x.by === "tool" && x.tool === "read") }));
    expect(reads()).toContain(p.asked[0].key);
    p.st().handQuestions(p.step, null);
    const sent = reads();
    expect(sent).toContain(TAKEN_BACK);
    expect(sent).not.toContain(p.asked[0].key);
    // (no undo hands them over again)
    p.doc.undo();
    expect(p.at()?.handed).toBeUndefined();
  });

  it("are refused where the step has left the frame, and where the conversation may not propose", async () => {
    const p = page();
    p.st().moveStep(p.step, 400, 0);
    const [out] = await p.turn([p.answers({ question: p.asked[0].key, choice: "every" })]);
    expect(out.ok).toBe(false);
    p.st().moveStep(p.step, 20, -10);
    p.st().updateConversation(p.id, { rights: { read: true, propose: false } });
    const [not] = await p.turn([p.answers({ question: p.asked[0].key, choice: "every" })]);
    expect(not.ok).toBe(false);
    expect(p.at().proposed).toBeUndefined();
  });

  it("wait as before while an answer is only proposed; kept, all are the step's as one undo step, and say who chose", async () => {
    const p = page();
    const key = () => inputKey(p.doc.getState(), p.at(), "meno");
    const before = key();
    const why = "The name beside it says R";
    const call = p.answers({ question: p.asked[0].key, choice: BUTANOLS[0], why }, { question: p.asked[1].key, choice: "aside" }, { question: p.asked[2].key, why: "Nothing on the page tells" });
    const [got] = await p.turn([call]);
    expect(got.answer).toEqual({ id: `step:${p.step}`, proposed: 2, leftOpen: 1, notAnswered: 0 });
    expect(callSaid(call)).toBe("A step asked: proposed answers to 2 questions, left one open");
    expect(p.st().talking[p.id].changes).toBe("Proposed 2 answers and left a question open, as one undo step.");
    expect([p.wait(), p.at().answers, key()]).toEqual([[0, 1, 2], undefined, before]);
    expect(p.at().proposed).toMatchObject({ [p.asked[0].key]: { choice: BUTANOLS[0], why, by: p.id }, [p.asked[2].key]: { why: "Nothing on the page tells", by: p.id } });
    p.st().keepConversationChanges(p.id);
    expect(p.at().answers).toMatchObject({ [p.asked[0].key]: { choice: BUTANOLS[0], by: "conversation" }, [p.asked[1].key]: { choice: "aside", by: "conversation" } });
    // (the one left open stays so, with why)
    expect([p.wait(), Object.keys(p.at().proposed!)]).toEqual([[2], [p.asked[2].key]]);
    expect(key()).not.toBe(before);
    expect(p.st().talking[p.id].changes).toBeUndefined();
    p.doc.undo();
    expect([p.wait(), p.at().answers, Object.keys(p.at().proposed!).length]).toEqual([[0, 1, 2], undefined, 3]);
  });

  it("are kept and discarded row by row, each one undo step; Discard then lets go what still stands", async () => {
    const p = page();
    await p.turn([p.answers(...p.asked.map((q) => ({ question: q.key, choice: BUTANOLS[1] })))]);
    p.st().keepProposed(p.step, [p.asked[1].key]);
    expect([p.wait(), Object.keys(p.at().answers!)]).toEqual([[0, 2], [p.asked[1].key]]);
    p.st().discardProposed(p.step, [p.asked[0].key]);
    expect(Object.keys(p.at().proposed!)).toEqual([p.asked[2].key]);
    p.doc.undo();
    expect(Object.keys(p.at().proposed!)).toHaveLength(2);
    p.doc.undo();
    expect([p.wait(), Object.keys(p.at().proposed!).length]).toEqual([[0, 1, 2], 3]);
    p.doc.redo();
    // (the row kept stays kept: the person's)
    expect(p.st().discardConversationChanges(p.id)).toBe("dropped");
    expect([p.at().proposed, Object.keys(p.at().answers!)]).toEqual([undefined, [p.asked[1].key]]);
    expect(p.st().talking[p.id].changes).toBeUndefined();
  });

  it("discarded whole, leave the page as it was; the last one settled on the step's card, the conversation's waits for nothing", async () => {
    const p = page();
    const before = without(p.doc.getState());
    await p.turn([p.answers({ question: p.asked[0].key, choice: "every" })]);
    expect(p.st().discardConversationChanges(p.id)).toBe("dropped");
    expect(without(p.doc.getState())).toEqual(before);
    await p.turn([p.answers({ question: p.asked[0].key, choice: "every" })]);
    expect(p.st().talking[p.id].changes).toBe("Proposed an answer, as one undo step.");
    p.st().keepProposed(p.step, [p.asked[0].key]);
    expect(p.st().talking[p.id].changes).toBeUndefined();
  });

  it("take no stereoisomer that is not among the choices, and nothing of a call with one such", async () => {
    const p = page();
    for (const choice of ["CC[C@H](N)C", "CCC(C)O", "C[C@@H](O)CC", "both"]) {
      const [got] = await p.turn([p.answers({ question: p.asked[1].key, choice: BUTANOLS[0] }, { question: p.asked[0].key, choice })]);
      expect(got.ok, choice).toBe(false);
      expect(String(got.answer)).toContain(NO_SUCH_CHOICE);
    }
    expect(p.at().proposed).toBeUndefined();
    // (a refusal is sent again once the questions are taken back: nothing of their choices is in it)
    const c = p.doc.getState().conversations!.find((x) => x.id === p.id)!;
    p.st().handQuestions(p.step, null);
    expect(JSON.stringify(saidToSend(p.doc.getState(), { ...c, said: c.said.filter((x) => x.by === "tool") }))).not.toContain(BUTANOLS[1]);
  });

  it("name the atoms they are about as the page has them, in whatever order its structures are walked", async () => {
    const p = page();
    // (the fourth atom of each, the CH3 beyond the centre - drawn before the O the walk comes to first)
    askedOf(p.doc, p.step, 3);
    const [got] = await p.turn([p.read]);
    expect((got.answer as unknown as { questions: { atoms?: string[] }[] }).questions.map((q) => q.atoms)).toEqual([["atom:104"], ["atom:204"], undefined]);
  });

  it("stay with the one they were handed to in a file, whose conversations are numbered again; with none, once it is deleted", async () => {
    const p = page();
    const [second, third] = [p.conversation(), p.conversation()];
    p.st().handQuestions(p.step, second);
    await p.turn([p.answers({ question: p.asked[0].key, choice: BUTANOLS[0] })], second);
    const opened = (text = workspaceText(p.st())) => {
      const doc = createWorkspaceDocument();
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      store.getState().openWorkspace(readWorkspace(text)!, true);
      const d = doc.getState();
      const step = d.steps!.find((s) => s.kind === "stereoisomers")!;
      return { said: d.conversations!.map((c) => c.said.length), handed: step.handed, by: Object.values(step.proposed ?? {}).map((x) => x.by), waits: waitingAt(d, step).waiting.length };
    };
    const saidIn = (id: number) => p.doc.getState().conversations!.find((c) => c.id === id)!.said.length;
    const n = saidIn(second);
    expect(n).toBeGreaterThan(0);
    // (the first does not read: left out, and those after it counted without it)
    const spoilt = JSON.parse(workspaceText(p.st())) as { conversations: { rights: unknown }[] };
    spoilt.conversations[0].rights = "all";
    expect(opened(JSON.stringify(spoilt))).toEqual({ said: [n, saidIn(third)], handed: 1, by: [1], waits: 3 });
    // (the first gone: the second is the first of the file, the third - handed nothing - its second)
    p.st().removeConversation(p.id);
    expect([p.at().handed, opened()]).toEqual([second, { said: [n, saidIn(third)], handed: 1, by: [1], waits: 3 }]);
    p.st().removeConversation(second);
    expect([p.at().handed, opened()]).toEqual([undefined, { said: [saidIn(third)], handed: undefined, by: [0], waits: 3 }]);
    p.doc.undo();
    expect(p.at().handed).toBe(second);
  });

  it("are not a new conversation's, given the number of one undone", async () => {
    const p = page(false);
    const second = p.conversation();
    p.st().handQuestions(p.step, second);
    while (p.doc.getState().conversations!.some((c) => c.id === second)) p.doc.undo();
    expect(p.conversation()).toBe(second);
    expect(p.at().handed).toBeUndefined();
    const [got] = await p.turn([p.read], second);
    expect(got.answer).not.toHaveProperty("questions");
  });

  it("take no answer once the question has changed or gone, and keep none proposed before it did", async () => {
    const p = page();
    await p.turn([p.answers({ question: p.asked[0].key, choice: BUTANOLS[0] }, { question: p.asked[1].key, choice: BUTANOLS[0] })]);
    // (the first's O made N: another structure, another question)
    p.st().writeLabel([105], "NH2");
    expect(p.wait()).toEqual([1, 2]);
    const [late] = await p.turn([p.answers({ question: p.asked[0].key, choice: BUTANOLS[0] })]);
    expect(late.ok).toBe(false);
    expect(String(late.answer)).toContain(ASKED_NO_MORE);
    p.st().keepProposed(p.step, [p.asked[0].key, p.asked[1].key]);
    expect(Object.keys(p.at().answers!)).toEqual([p.asked[1].key]);
    expect(p.at().proposed).toBeUndefined();
  });

  it("answered by the person stand as they answered, whether the conversation's came before or comes after", async () => {
    const p = page();
    await p.turn([p.answers({ question: p.asked[0].key, choice: BUTANOLS[0] })]);
    p.st().answerQuestions(p.step, [{ key: p.asked[0].key, choice: BUTANOLS[1] }]);
    p.st().keepConversationChanges(p.id);
    const [late] = await p.turn([p.answers({ question: p.asked[0].key, choice: BUTANOLS[0] })]);
    expect(late.ok).toBe(false);
    expect(String(late.answer)).toContain(ANSWERED_BY_PERSON);
    const { by, choice } = p.at().answers![p.asked[0].key];
    expect([choice, by, p.at().proposed]).toEqual([BUTANOLS[1], undefined, undefined]);
  });

  it("answered already are read with their answers and whose they are, and are not changed by the conversation, only by the person", async () => {
    const p = page();
    p.st().answerQuestions(p.step, [{ key: p.asked[0].key, choice: BUTANOLS[1] }, { key: p.asked[2].key, choice: "aside" }]);
    await p.turn([p.answers({ question: p.asked[1].key, choice: BUTANOLS[0] })]);
    p.st().keepConversationChanges(p.id);
    // (none waits: read all the same)
    const [got] = await p.turn([p.read]);
    const open = "1 stereocentre not specified";
    expect(got.answer).toMatchObject({ questions: [] });
    expect((got.answer as unknown as { answered: unknown }).answered).toEqual([
      { question: p.asked[0].key, row: 1, structure: "structure:101", atoms: ["atom:102"], open, answer: { choice: BUTANOLS[1], stereo: { "3": "R" }, by: "person" } },
      { question: p.asked[1].key, row: 2, structure: "structure:201", atoms: ["atom:202"], open, answer: { choice: BUTANOLS[0], stereo: { "3": "S" }, by: "conversation" } },
      { question: p.asked[2].key, row: 3, open, answer: { choice: "aside", by: "person" } },
    ]);
    const stood = p.at().answers;
    for (const q of p.asked) {
      const [no] = await p.turn([p.answers({ question: q.key, choice: "every" })]);
      expect([no.ok, String(no.answer).includes(ANSWERED_BY_PERSON)]).toEqual([false, true]);
    }
    expect([p.at().answers, p.at().proposed]).toEqual([stood, undefined]);
    // (handed to it no more: nothing of them read)
    p.st().handQuestions(p.step, null);
    const [after] = await p.turn([p.read]);
    expect(Object.keys(after.answer)).not.toContain("answered");
  });

  it("answered by two conversations keep the first's till the person settles it", async () => {
    const p = page();
    const other = p.conversation();
    p.st().updateConversation(other, { frame: FRAME });
    await p.turn([p.answers({ question: p.asked[0].key, choice: BUTANOLS[0] })]);
    p.st().handQuestions(p.step, other);
    const [second] = await p.turn([p.answers({ question: p.asked[0].key, choice: BUTANOLS[1] })], other);
    expect(second.ok).toBe(false);
    expect(String(second.answer)).toContain(ANOTHER_ANSWERED);
    expect(p.at().proposed![p.asked[0].key]).toMatchObject({ choice: BUTANOLS[0], by: p.id });
    // (nor is it the first's to answer any more)
    expect((await p.turn([p.answers({ question: p.asked[1].key, choice: "every" })]))[0].ok).toBe(false);
    p.st().discardProposed(p.step, [p.asked[0].key]);
    expect((await p.turn([p.answers({ question: p.asked[0].key, choice: BUTANOLS[1] })], other))[0].ok).toBe(true);
  });

  it("are written to the file with what is proposed, and read back; a copy of the step has neither", async () => {
    const p = page();
    await p.turn([p.answers({ question: p.asked[0].key, choice: BUTANOLS[0], why: "Its name" })]);
    p.st().keepProposed(p.step, [p.asked[0].key]);
    await p.turn([p.answers({ question: p.asked[1].key, why: "Not told" })]);
    const d = p.doc.getState();
    const back = readWorkflow(JSON.parse(JSON.stringify({ sets: d.sets, steps: d.steps, wires: d.wires })))!.steps!.find((s) => s.id === p.step)!;
    expect([back.handed, back.proposed, back.answers]).toEqual([p.id, p.at().proposed, p.at().answers]);
    expect(back.answers![p.asked[0].key].by).toBe("conversation");
    const copy = partsOf(d, new Set(), new Set([p.step]));
    expect(JSON.stringify(copy)).not.toMatch(/"handed"|"proposed"/);
    // (nor a procedure, put down on other pages and given to others, what was answered of this one's compounds)
    const { parts } = procedureOf({ id: "p", name: "Ask", saved: 0, flow: { sets: d.sets!, steps: d.steps!, wires: d.wires! } })!;
    expect(parts.steps).toHaveLength(1);
    expect(JSON.stringify(parts)).not.toMatch(/"handed"|"proposed"|"answers"/);
  });
});
