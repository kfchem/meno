/**
 * How a molecule without its hydrogens is protonated, asked by a calculation step and handed to a conversation (docs/CONVERSATIONS.md,
 * *A step's questions*): read with each form by its SMILES alone, answered by the scripted model as a proposal, kept by the person - and
 * the entry goes on as that form, saying who chose it.
 */
import "../parts/all";
import { afterEach, expect, it } from "vitest";
import { useReaders } from "../../../../lib/calc/workers";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { waitingAt } from "../workflow/asked";
import { PROTONATION_CHOSEN } from "../workflow/hydrogensAsked";
import { programEntries } from "../workflow/programs";
import { setConnectionMaker } from "./connections";
import { NO_SUCH_CHOICE } from "./questions";
import { scriptedModel } from "./scripted";

const FRAME = { x0: -30, y0: -30, x1: 300, y1: 120 };
const ACID: Molecule3D = {
  id: 1,
  atoms: ([["C", 0, 0], ["C", 1.5, 0], ["O", 2.1, 1.05], ["O", 2.2, -1.15]] as const).map(([el, x, y]) => ({ el, x, y, z: 0 })),
  bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 2 }, { a1: 1, a2: 3, order: 1 }],
  at: { x: 0, y: 0 },
};

afterEach(() => setConnectionMaker(() => null));

it("a form is read by its SMILES, proposed, kept, and the entry goes on as it; a form not offered is refused", async () => {
  useReaders.setState({ state: { tightbind: "added" }, problem: {} });
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  doc.edit("add", (d) => ({ ...d, molecules3d: [ACID], nextMolecule3dId: 100 }));
  const step = st().addStep("optimise", "tightbind", 150, 20);
  st().connect({ set: st().addSet({ x0: -20, y0: -10, x1: 100, y1: 10 }) }, step);
  // (all that came in waits: nothing is sent)
  await st().runStep(step);
  const at = () => doc.getState().steps!.find((s) => s.id === step)!;
  expect(at().ran).toMatchObject({ ok: true, said: "1 to answer" });
  const id = st().addConversation(FRAME)!;
  st().updateConversation(id, { frame: FRAME, rights: { read: true, propose: true } });
  st().handQuestions(step, id);
  const turn = async (tool: string, args: Record<string, unknown>) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool, args }] }, { text: "Done." }]));
    const before = doc.getState().conversations!.find((c) => c.id === id)!.said.length;
    await st().sendToConversation(id, "Go.");
    return doc.getState().conversations!.find((c) => c.id === id)!.said.slice(before).flatMap((x) => (x.by === "tool" ? [{ ok: x.ok, answer: x.answer }] : []))[0];
  };
  const answer = (question: string, choice: string) => turn("change", { command: "answer", id: `step:${step}`, answers: [{ question, choice, why: "Taken up from water at pH 7" }] });
  const [q] = at().ran!.asked!;
  const anion = q.choices.find((c) => c.includes("[O-]"))!;
  const read = await turn("read", { id: `step:${step}` });
  expect(read.ok).toBe(true);
  const { questions } = read.answer as unknown as { questions: { row: number; open: string; choices: Record<string, unknown>[] }[] };
  expect(questions).toHaveLength(1);
  expect(questions[0]).toMatchObject({ row: 1, open: "no hydrogens: carboxyl" });
  // (in the card's order, and no R or S, E or Z said of any)
  expect(questions[0].choices).toEqual([...q.choices, "aside"].map((choice) => ({ choice })));
  const refused = await answer(q.key, "every");
  expect(refused.ok).toBe(false);
  expect(refused.answer).toContain(NO_SUCH_CHOICE);
  expect((await answer(q.key, anion)).ok).toBe(true);
  // (a proposal is no answer: it waits as before, and nothing runs on it)
  expect([at().answers, at().proposed?.[q.key].choice, waitingAt(doc.getState(), at()).waiting.length]).toEqual([undefined, anion, 1]);
  st().keepConversationChanges(id);
  expect(at().answers).toMatchObject({ [q.key]: { choice: anion, by: "conversation" } });
  const taken = programEntries(doc.getState(), step, "optimise", {}, at().answers)!;
  if ("why" in taken) throw new Error(taken.why);
  expect(taken.entries.map((e) => [e.atoms.length, e.properties![PROTONATION_CHOSEN].value])).toEqual([[7, `${anion}, chosen in a conversation, kept by you`]]);
});
