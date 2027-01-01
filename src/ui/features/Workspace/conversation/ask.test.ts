import "../parts/all";
import { describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addConversation, removeConversations, updateConversation } from "./ops";
import { scriptedModel } from "./scripted";
import { runTurn, scopeOf, toolsFor, type ModelReply } from "./turn";
import { callTool, NO_SUCH } from "./tools";
import { GONE_SINCE, BUSY, escapeOnAsk, NO_ONE, NOT_A_QUESTION, NOT_A_STRUCTURE, pickAnswered, questionOf, QUESTION_MOST, structureBox } from "./ask";
import { answerLine, callSaid } from "./said";
import { askCardDrawn, PICK_AN_ATOM } from "../pageGl/askCard";
import { pagePx } from "../pageGl/units";
import { styleOf } from "../../../../lib/chem/style";
import type { Said } from "./types";

/**
 * A page with methanol drawn inside a conversation's frame (atoms 1 and 2)
 * and benzene far outside it (atoms 10 to 15), the page's next id 30; the
 * conversation may read, and - where `propose` - propose changes.
 */
function page(propose = false) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({
    ...d,
    model: {
      atoms: [
        { id: 1, el: "C", x: 0, y: 0, r: 0.3 },
        { id: 2, el: "O", x: 1.5, y: 0, r: 0.3 },
        ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 10 + k, el: "C", x: 400 + Math.cos((k * Math.PI) / 3), y: Math.sin((k * Math.PI) / 3), r: 0.3 })),
      ],
      bonds: [
        { id: 3, a: 1, b: 2, order: 1 as const },
        ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 20 + k, a: 10 + k, b: 10 + ((k + 1) % 6), order: (k % 2 ? 1 : 2) as 1 | 2 })),
      ],
    },
    nextId: 30,
  }));
  doc.edit("conversation", (d) => addConversation(d, { x0: -5, y0: -5, x1: 60, y1: 40 }));
  if (propose) doc.edit("let it propose", (d) => updateConversation(d, 1, { rights: { propose: true } }));
  let t = 1000;
  let n = 0;
  const turn = (replies: readonly ModelReply[] | ((r: never, k: number) => ModelReply), stop?: () => boolean) =>
    runTurn({ doc, calls: store.getState(), id: 1, words: "A question", connection: scriptedModel(replies as never), turn: `t${n++}`, now: () => t++, stop });
  const said = () => doc.getState().conversations![0].said;
  const tools = () => said().filter((s): s is Extract<Said, { by: "tool" }> => s.by === "tool");
  // (the question put to the person, once the turn has put it)
  const asked = async () => {
    await vi.waitFor(() => expect(store.getState().asked).not.toBeNull());
    return store.getState().asked!;
  };
  return { doc, store, turn, said, tools, asked };
}

const lastOf = <T>(xs: readonly T[]): T => xs[xs.length - 1];

const askOf = (id: string, question = "Which atom is the oxygen?"): ModelReply => ({ text: "", calls: [{ tool: "ask", args: { id, question } }] });

describe("a question answered by a pick", () => {
  it("is offered where a conversation may read, and only there", () => {
    expect(toolsFor({ rights: { read: true, propose: false } }).map((t) => t.name)).toContain("ask");
    expect(toolsFor({ rights: { read: false, propose: true } }).map((t) => t.name)).not.toContain("ask");
  });

  it("has put answer with its atoms' names, in the order the SMILES writes them", async () => {
    const { doc, turn, tools } = page(true);
    await turn([{ text: "", calls: [{ tool: "put", args: { what: "structure", smiles: "OCC(=O)N" } }] }, { text: "There." }]);
    const put = tools()[0];
    expect(put.ok).toBe(true);
    const { id, atoms } = put.answer as { id: string; atoms: string[] };
    // (numbered on from the page's next id, in the SMILES's order)
    expect(atoms).toEqual(["atom:30", "atom:31", "atom:32", "atom:33", "atom:34"]);
    expect(id).toBe("structure:30");
    // (each name, as read gives it: O, C, C, O, N)
    const read = callTool(doc.getState(), scopeOf(doc.getState().conversations![0]), { tool: "read", args: { id } });
    expect(read.ok).toBe(true);
    const el = new Map((read.ok ? (read.value as { atoms: { ref: string; el: string }[] }).atoms : []).map((a) => [a.ref, a.el]));
    expect(atoms.map((a) => el.get(a))).toEqual(["O", "C", "C", "O", "N"]);
  });

  it("returns the atom the person picks, by the name put gave it - and leaves the drawing's history as it was", async () => {
    const { doc, store, turn, tools, asked } = page(true);
    await turn([{ text: "", calls: [{ tool: "put", args: { what: "structure", smiles: "OCC(=O)N" } }] }, { text: "There." }]);
    const { id, atoms } = tools()[0].answer as { id: string; atoms: string[] };
    const depth = doc.history().undoDepth;
    const steps = doc.steps().back.length;
    const model = doc.getState().model;
    const seen: unknown[] = [];
    const done = turn((r: { said: readonly Said[] }, k: number) => {
      if (k === 0) return askOf(id, "Which oxygen is the carbonyl's?");
      seen.push(r.said[r.said.length - 1]);
      return { text: "Thank you." };
    });
    const q = await asked();
    expect(q).toMatchObject({ conversation: 1, structure: 30, question: "Which oxygen is the carbonyl's?" });
    expect([...q.atoms].sort()).toEqual([30, 31, 32, 33, 34]);
    // (the person clicks the carbonyl's O: the fourth atom the SMILES writes)
    store.getState().answerAsk(Number(atoms[3].split(":")[1]));
    await done;
    expect(store.getState().asked).toBeNull();
    const pick = lastOf(tools());
    expect(pick).toMatchObject({ tool: "ask", ok: true, answer: { atom: atoms[3], el: "O" }, things: ["structure:30"] });
    // (the model is sent that answer)
    expect(seen[0]).toMatchObject({ by: "tool", tool: "ask", answer: { atom: "atom:33", el: "O" } });
    // (nothing of the pick in the history, the drawing as it was, nothing selected)
    expect(doc.history().undoDepth).toBe(depth);
    expect(doc.steps().back.length).toBe(steps);
    expect(doc.getState().model).toBe(model);
    expect(store.getState().sel.atoms.size).toBe(0);
  });

  it("names the structure by any of its atoms, as read does, and takes only an atom of it as the answer", async () => {
    const { store, turn, tools, asked } = page();
    const done = turn([askOf("structure:2"), { text: "." }]);
    const q = await asked();
    expect(q.structure).toBe(1);
    // (an atom of another structure answers nothing)
    store.getState().answerAsk(12);
    expect(store.getState().asked).not.toBeNull();
    store.getState().answerAsk(1);
    await done;
    expect(tools()[0].answer).toEqual({ atom: "atom:1", el: "C" });
  });

  it("returns none where the person presses Escape", async () => {
    const { store, turn, tools, asked } = page();
    const done = turn([askOf("structure:1"), { text: "." }]);
    await asked();
    // (what Escape does: answer none)
    store.getState().answerAsk(null);
    await done;
    expect(tools()[0]).toMatchObject({ tool: "ask", ok: true, answer: { atom: null } });
    expect(tools()[0].things).toBeUndefined();
  });

  it("hears Escape wherever the keys are but while a word is composed, and keeps the selection where the page would let it go", () => {
    expect(escapeOnAsk({ key: "Escape", target: null })).toEqual({ none: true, taken: true });
    expect(escapeOnAsk({ key: "Escape", target: { tagName: "TEXTAREA", dataset: { nativeUndo: "" } } })).toEqual({ none: true, taken: false });
    expect(escapeOnAsk({ key: "Escape", isComposing: true, target: null })).toEqual({ none: false, taken: false });
    expect(escapeOnAsk({ key: "Enter", target: null })).toEqual({ none: false, taken: false });
  });

  it("returns none where the person stops the turn, which then stops", async () => {
    const { store, turn, tools, said, asked } = page();
    const done = turn([askOf("structure:1"), { text: "never sent" }], () => !!store.getState().talking[1]?.stop);
    await asked();
    store.getState().stopConversation(1);
    const out = await done;
    expect(out.stopped).toBe("asked");
    expect(tools()[0].answer).toEqual({ atom: null });
    expect(lastOf(said())).toMatchObject({ by: "meno", text: "Stopped, as asked." });
    expect(store.getState().asked).toBeNull();
  });

  it("a conversation taken away while it waits, and brought back: its question is said to have been stopped, never that it may not read", async () => {
    const { doc, store, turn, tools, asked } = page();
    const done = turn([askOf("structure:1"), { text: "Then no." }]);
    await asked();
    doc.edit("delete conversation", (d) => removeConversations(d, [1]));
    store.getState().answerAsk(2);
    await done;
    doc.undo();
    expect(tools().map((t) => [t.ok, t.answer])).toEqual([[false, "Stopped before this was answered"]]);
  });

  it("refuses a structure outside the frame - nothing is put to the person", async () => {
    const { store, turn, tools } = page();
    await turn([askOf("structure:10"), { text: "." }]);
    expect(tools()[0]).toMatchObject({ tool: "ask", ok: false, answer: NO_SUCH });
    expect(store.getState().asked).toBeNull();
  });

  it("refuses a question not given as one, a thing not a structure, and a conversation that may not read", async () => {
    const { doc, store, turn, tools } = page();
    await turn([{ text: "", calls: [{ tool: "ask", args: { id: "structure:1" } }, { tool: "ask", args: { id: "structure:1", question: "x".repeat(QUESTION_MOST + 1) } }, { tool: "ask", args: { id: "arrow:1", question: "Which?" } }, { tool: "ask", args: { id: "structure:1", question: "  " } }] }, { text: "." }]);
    // (its form checked as every command's is, by the table: then what it names, by the question's own check)
    expect(tools().map((t) => t.answer)).toEqual(['Give "question": {"id": "structure:12", "question": "Which oxygen?"}', `"question" is text of at most ${QUESTION_MOST} characters: {"id": "structure:12", "question": "Which oxygen?"}`, NOT_A_STRUCTURE, NOT_A_QUESTION]);
    doc.edit("may not read", (d) => updateConversation(d, 1, { rights: { read: false } }));
    await turn([askOf("structure:1"), { text: "." }]);
    expect(lastOf(tools())).toMatchObject({ ok: false, answer: "This conversation may not read the page" });
    expect(store.getState().asked).toBeNull();
  });

  it("puts one question at a time: another, while one waits, is told so", async () => {
    const { store } = page();
    const first = store.getState().askPerson({ conversation: 1, structure: 1, atoms: [1, 2], question: "One?" });
    expect(await store.getState().askPerson({ conversation: 2, structure: 1, atoms: [1, 2], question: "Two?" })).toBe("busy");
    store.getState().answerAsk(2);
    expect(await first).toBe(2);
  });

  it("reads the pick on the page as it is then: an atom gone, or moved out of the frame, is no answer", () => {
    const { doc } = page();
    const scope = scopeOf(doc.getState().conversations![0]);
    const q = questionOf(doc.getState(), scope, 1, { id: "structure:1", question: "Which?" });
    expect("asked" in q).toBe(true);
    if (!("asked" in q)) return;
    expect(pickAnswered(doc.getState(), scope, q.asked, 2)).toMatchObject({ ok: true, answer: { atom: "atom:2", el: "O" } });
    expect(pickAnswered(doc.getState(), scope, q.asked, "busy")).toMatchObject({ ok: false, answer: BUSY });
    expect(pickAnswered(doc.getState(), scope, q.asked, undefined)).toMatchObject({ ok: false, answer: NO_ONE });
    const moved = { ...doc.getState(), model: { ...doc.getState().model, atoms: doc.getState().model.atoms.map((a) => (a.id <= 2 ? { ...a, x: a.x + 500 } : a)) } };
    expect(pickAnswered(moved, scope, q.asked, 2)).toMatchObject({ ok: false, answer: GONE_SINCE });
    // (an atom that was not asked about: no answer either, in the words of anything it does not reach)
    expect(pickAnswered(doc.getState(), scope, q.asked, 10)).toMatchObject({ ok: false, answer: NO_SUCH });
  });

  it("answers a pick made after the person changed the page by the page as it is then: moved out of the frame, the frame moved off it, its element set", async () => {
    type P = ReturnType<typeof page>;
    /** The answer of a turn that asks about methanol, its O picked once `since` has been done to the page. */
    const answered = async (since: (p: P) => void) => {
      const p = page();
      const done = p.turn([askOf("structure:1"), { text: "." }]);
      await p.asked();
      since(p);
      p.store.getState().answerAsk(2);
      await done;
      return p.tools()[0];
    };
    const atoms = (p: P, change: (a: WorkspaceDocument["model"]["atoms"][number]) => WorkspaceDocument["model"]["atoms"][number]) => p.doc.edit("change", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map(change) } }));
    // (methanol 500 to the right, out of the frame: no atom of it is told, nor the structure said to be given)
    const movedOut = await answered((p) => atoms(p, (a) => (a.id <= 2 ? { ...a, x: a.x + 500 } : a)));
    expect(movedOut).toMatchObject({ ok: false, answer: GONE_SINCE });
    expect(movedOut.things).toBeUndefined();
    // (methanol where it was, the conversation's frame moved off it)
    expect(await answered((p) => p.doc.edit("move the frame", (d) => updateConversation(d, 1, { frame: { x0: 100, y0: -5, x1: 160, y1: 40 } })))).toMatchObject({ ok: false, answer: GONE_SINCE });
    // (moved within the frame: answered; its O made S meanwhile: S)
    expect(await answered((p) => atoms(p, (a) => (a.id <= 2 ? { ...a, x: a.x + 3 } : a)))).toMatchObject({ ok: true, answer: { atom: "atom:2", el: "O" }, things: ["structure:1"] });
    expect(await answered((p) => atoms(p, (a) => (a.id === 2 ? { ...a, el: "S" } : a)))).toMatchObject({ ok: true, answer: { atom: "atom:2", el: "S" } });
  });

  it("is said in the exchange as what it is on the page", () => {
    expect(callSaid({ tool: "ask", args: { id: "structure:1", question: "Which is the oxygen?" } })).toBe("Asked you to pick an atom: Which is the oxygen?");
    const at = 0;
    expect(answerLine({ by: "tool", tool: "ask", ok: true, answer: { atom: "atom:2", el: "O" }, at })).toBe("You picked an atom");
    expect(answerLine({ by: "tool", tool: "ask", ok: true, answer: { atom: null }, at })).toBe("You picked none");
  });
});

describe("the card a question is shown on", () => {
  it("stands above the structure, its left at the structure's, saying the question and that an atom picked answers it", () => {
    const { doc } = page();
    const box = structureBox(doc.getState().model, [1, 2], styleOf(doc.getState().style))!;
    expect(box.x0).toBe(0);
    const card = askCardDrawn("ask", box, "Which atom is the oxygen?");
    expect(card.rect.x0).toBe(box.x0);
    expect(card.rect.y0).toBeGreaterThan(box.y1);
    expect(card.rect.x1 - card.rect.x0).toBeLessThanOrEqual(pagePx(264 + 24) + 1e-9);
    expect(card.texts.map((t) => t.text).join(" ")).toContain("Which atom is the oxygen?");
    expect(lastOf(card.texts).text).toBe(PICK_AN_ATOM);
    // (each line below the last, inside the card)
    const ys = card.texts.map((t) => t.y);
    expect(ys).toEqual([...ys].sort((a, b) => b - a));
    expect(Math.min(...ys)).toBeGreaterThan(card.rect.y0);
  });

  it("wraps a long question, and has none where none of the structure is left", () => {
    const long = askCardDrawn("ask", { x0: 0, y1: 0 }, "Which of the carbon atoms in this chain is the one that carries the hydroxyl group, as drawn here?");
    expect(long.texts.length).toBeGreaterThan(2);
    const { doc } = page();
    expect(structureBox(doc.getState().model, [99], styleOf(doc.getState().style))).toBeNull();
  });
});
