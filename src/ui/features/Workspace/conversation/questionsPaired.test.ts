/**
 * What a step that pairs two inputs asks - which of several entries that match, which of several maps - handed to a conversation
 * (docs/CONVERSATIONS.md, *A step's questions*): read with each choice by its name, answered by the scripted model as a proposal, kept
 * by the person and run on.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import type { Molecule } from "../../../../lib/chem/molecule";
import { esterHydrolysis } from "../../../../lib/chem/reactionMap.fixtures";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Molecule3D, WorkflowStep } from "../store/types";
import { waitingAt } from "../workflow/asked";
import { setEntries, setMolecules } from "../workflow/entries";
import { resultOf } from "../workflow/flow";
import { ONE_EXIT, type StepKind } from "../workflow/kinds";
import { setConnectionMaker } from "./connections";
import { NO_SUCH_CHOICE } from "./questions";
import { scriptedModel } from "./scripted";

const FRAME = { x0: -30, y0: -30, x1: 300, y1: 120 };
const at3d = (m: Molecule, id: number, x: number, y: number, species = "A"): Molecule3D => ({
  id,
  atoms: m.atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z })),
  bonds: m.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order as 1 | 2 | 3 })),
  at: { x, y },
  properties: [{ species: { value: species, unit: "none", status: "computed" } }],
});
const together = ([p, q]: Molecule[]): Molecule => ({ atoms: [...p.atoms, ...q.atoms], bonds: [...p.bonds, ...q.bonds.map((b) => ({ ...b, a1: b.a1 + p.atoms.length, a2: b.a2 + p.atoms.length }))] });

afterEach(() => setConnectionMaker(() => null));

/** A step of `kind` over `mine` and `others`, run, its questions handed to a conversation over all of it. */
async function handed(kind: StepKind, ports: readonly [string, string], options: Record<string, string>, mine: Molecule3D[], others: Molecule3D[]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  doc.edit("add", (d) => ({ ...d, molecules3d: [...mine, ...others], nextMolecule3dId: 100 }));
  const step = st().addStep(kind, "meno", 150, 20);
  st().connect({ set: st().addSet({ x0: -20, y0: -10, x1: 100, y1: 10 }) }, step, ports[0]);
  st().connect({ set: st().addSet({ x0: -20, y0: 50, x1: 100, y1: 70 }) }, step, ports[1]);
  st().updateStep(step, { options });
  await st().runStep(step);
  const id = st().addConversation(FRAME)!;
  st().updateConversation(id, { frame: FRAME, rights: { read: true, propose: true } });
  st().handQuestions(step, id);
  const turn = async (tool: string, args: Record<string, unknown>) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool, args }] }, { text: "Done." }]));
    const before = doc.getState().conversations!.find((c) => c.id === id)!.said.length;
    await st().sendToConversation(id, "Go.");
    return doc.getState().conversations!.find((c) => c.id === id)!.said.slice(before).flatMap((x) => (x.by === "tool" ? [{ ok: x.ok, answer: x.answer }] : []))[0];
  };
  const at = (): WorkflowStep => doc.getState().steps!.find((s) => s.id === step)!;
  return {
    st,
    at,
    read: () => turn("read", { id: `step:${step}` }),
    answer: (question: string, choice: string, why: string) => turn("change", { command: "answer", id: `step:${step}`, answers: [{ question, choice, why }] }),
    keep: () => st().keepConversationChanges(id),
    waits: () => waitingAt(doc.getState(), at()).waiting.length,
    run: () => st().runStep(step),
    made: () => setEntries(setMolecules(doc.getState(), resultOf(doc.getState(), step, ONE_EXIT)!), "molecules"),
  };
}
type Read = { questions: { question: string; row: number; open: string; choices: Record<string, unknown>[] }[] };
const readOf = (answer: unknown): Read["questions"][number] => {
  const found = (JSON.stringify(answer).match(/"questions":/) ? answer : {}) as Read;
  return found.questions[0];
};

describe("a conversation handed the questions of a step that pairs two inputs", () => {
  it("reads which entries match by their names, proposes one, and the one kept is matched, saying who chose it", async () => {
    const [ester, water] = esterHydrolysis().reactants;
    const p = await handed("rebond", ["geometry", "bonding"], { pairs: "property", property: "species", several: "ask" }, [at3d(ester, 1, 0, 0)], [at3d(ester, 2, 0, 60), at3d({ ...ester, atoms: ester.atoms.map((a) => ({ ...a, x: 1.01 * a.x })) }, 3, 40, 60), at3d(water, 4, 80, 60, "B")]);
    const q = readOf((await p.read()).answer);
    expect([q.row, q.open, q.choices.map((c) => c.is ?? c.choice)]).toEqual([1, "2 entries of Bonding have its species, A", ["a #1", "b #1", "aside"]]);
    // (never a choice by its name, nor an entry that does not match)
    expect((await p.answer(q.question, "b #1", "")).answer).toContain(NO_SUCH_CHOICE);
    expect((await p.answer(q.question, String(q.choices[1].choice), "The page says the second")).ok).toBe(true);
    expect([p.waits(), p.at().answers]).toEqual([1, undefined]);
    p.keep();
    expect(p.waits()).toBe(0);
    await p.run();
    expect(p.made().map((e) => e.properties?.match_chosen?.value)).toEqual(["b #1, chosen in a conversation, kept by you"]);
  });

  it("reads which maps there are by the bonds each changes, proposes one, and the one kept is taken, saying who chose it", async () => {
    const { reactants, products } = esterHydrolysis();
    const p = await handed("atom-map", ["molecules", "reference"], { moleculesAre: "each", referenceIs: "each", bonds: "change", reference: "one", maps: "ask" }, [at3d(together(products), 1, 0, 0)], [at3d(together(reactants), 2, 0, 60)]);
    const q = readOf((await p.read()).answer);
    expect([q.open, q.choices.slice(0, 1).map((c) => c.is), q.choices.slice(3)]).toEqual(["3 maps, each changing other bonds", ["Map 1: C-O (2-12) and O-H (4-14) formed, C-O (2-4) and O-H (12-14) broken"], [{ choice: "every", makes: 3 }, { choice: "aside" }]]);
    expect((await p.answer(q.question, String(q.choices[0].choice), "Hydrolysis breaks the acyl C-O bond")).ok).toBe(true);
    p.keep();
    await p.run();
    expect([p.at().ran!.said, p.made().map((e) => e.properties?.map_chosen?.value)]).toEqual(["1 of 1 mapped", ["map 1 of 3, chosen in a conversation, kept by you"]]);
  });
});
