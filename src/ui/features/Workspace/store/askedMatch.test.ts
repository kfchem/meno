import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import type { Molecule3D, WorkflowStep } from "./types";
import { ASIDE, asks, waitingAt } from "../workflow/asked";
import { entryRow } from "../workflow/entryRows";
import { setEntries, setMolecules } from "../workflow/entries";
import { inputsOf, type StepKind } from "../workflow/kinds";
import { readWorkflow } from "../workflow/saved";
import { resultOf, stateOf } from "../workflow/flow";
import { matchesAsked } from "../workflow/matchAsked";
import { MATCH_CHOSEN } from "../workflow/structureSteps";

/** Ozone's three atoms, numbered alike in every entry: bonded as `orders` says, its last atom moved by `off`, its `species` as given. */
const ozone = (id: number, y: number, species: string, orders: [1 | 2, 1 | 2], off = 0): Molecule3D => ({
  id,
  atoms: [["O", 0, 0], ["O", 1.28, 0], ["O", 1.9 + off, 1.1]].map(([el, a, b], i) => ({ el: el as string, x: a as number, y: b as number, z: 0, ...(i === 1 ? { charge: 1 } : i === (orders[0] === 1 ? 0 : 2) ? { charge: -1 } : {}) })),
  bonds: [{ a1: 0, a2: 1, order: orders[0] }, { a1: 1, a2: 2, order: orders[1] }],
  at: { x: 6 * id, y },
  properties: [{ species: { value: species, unit: "none", status: "computed" } }],
});

/** Three geometries, of A, B and A, into a step's first input; two bondings of A and one of B into its second. */
function page(kind: StepKind, options: Record<string, string>) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const mine = [ozone(1, 0, "A", [1, 2]), ozone(2, 0, "B", [1, 2], 0.01), ozone(3, 0, "A", [2, 1], 0.02)];
  const others = [ozone(4, 60, "A", [1, 2], 0.03), ozone(5, 60, "A", [2, 1], 0.04), ozone(6, 60, "B", [1, 2], 0.05)];
  doc.edit("add", (d) => ({ ...d, molecules3d: [...mine, ...others], nextMolecule3dId: 100 }));
  const step = st().addStep(kind, "meno", 120, 0);
  const [p, q] = inputsOf(kind);
  st().connect({ set: st().addSet({ x0: -10, y0: -10, x1: 60, y1: 10 }) }, step, p.id);
  st().connect({ set: st().addSet({ x0: -10, y0: 50, x1: 60, y1: 70 }) }, step, q.id);
  st().updateStep(step, { options: { property: "species", ...options } });
  const at = (): WorkflowStep => doc.getState().steps!.find((s) => s.id === step)!;
  const given = (exit: string) => {
    const b = resultOf(doc.getState(), step, exit);
    return b ? setEntries(setMolecules(doc.getState(), b), "molecules") : [];
  };
  const answer = (choice: string) => st().answerQuestions(step, [{ key: at().ran!.asked![0].key, choice }]);
  return { doc, st, step, at, given, answer, row: (k: number) => entryRow(setEntries([others[k]], "molecules")[0]), wait: () => waitingAt(doc.getState(), at()), run: () => st().runStep(step), state: () => stateOf(doc.getState(), at(), "meno") };
}

/** What Re-bond says of a property it cannot know to be of the structure it makes. */
const MARKED = ". species is not known to be of the structure after Re-bond, so it is marked not applicable.";
const ASKING = [
  ["rebond", "pairs", `1 entry re-bonded, paired on species \u00b7 2 to answer${MARKED}`],
  ["compare-bonding", "reference", "1 same \u00b7 0 different \u00b7 2 to answer \u00b7 none for species A, none for species A, 1 for species B"],
  ["compare-torsions", "reference", "1 entry compared \u00b7 0 with torsions unlike the reference's \u00b7 2 to answer"],
] as const;

describe("several entries of the other input match on a property", () => {
  for (const [kind, by, said] of ASKING)
    it(`${kind}: set to ask, those wait and the rest go on; an answer matches one, or sets it aside`, async () => {
      const p = page(kind, { [by]: "property", several: "ask" });
      const exits = () => (p.doc.getState().sets ?? []).filter((s) => s.made?.step === p.step).map((s) => p.given(s.made!.exit).length);
      await p.run();
      expect(p.at().ran!.said).toBe(said);
      expect(exits()).toEqual([1, 0]);
      expect([p.wait().of, p.wait().waiting.map((w) => [w.place, w.question.said, [...w.drawn!.values()].map((c) => c.name)])]).toEqual([3, [[0, expect.stringMatching(/^2 entries of (Bonding|Reference) have its species, A$/i), ["a #1", "b #1"]], [2, expect.anything(), ["a #1", "b #1"]]]]);
      expect(p.at().ran!.asked![0].choices).toEqual([p.row(0), p.row(1)]);
      p.answer(p.row(0));
      expect([p.state(), p.wait().waiting.map((w) => w.place)]).toEqual(["changed", [2]]);
      await p.run();
      expect(exits()).toEqual([2, 0]);
      const chosen = (p.doc.getState().sets ?? []).filter((s) => s.made?.step === p.step).flatMap((s) => p.given(s.made!.exit)).flatMap((e) => (e.properties?.[MATCH_CHOSEN] ? [e.properties[MATCH_CHOSEN].value] : []));
      expect(chosen).toEqual(["a #1, chosen by you"]);
      p.answer(ASIDE);
      await p.run();
      expect([exits(), p.wait().waiting.length]).toEqual([[2, 1], 0]);
    });

  it("asks nothing unless it is set to: those set aside, saying why, as before", async () => {
    const p = page("rebond", { pairs: "property" });
    await p.run();
    expect([p.at().ran!.said, p.at().ran!.asked]).toEqual([`1 entry re-bonded, paired on species \u00b7 2 not re-bonded${MARKED}`, undefined]);
    // (nor where each is paired with each, whatever was chosen before)
    p.st().updateStep(p.step, { options: { pairs: "each", property: "species", several: "ask" } });
    await p.run();
    expect(p.at().ran!.asked).toBeUndefined();
    expect([asks("rebond", { pairs: "each", several: "ask" }), asks("rebond", { pairs: "property", several: "ask" }), asks("stereoisomers", { open: "ask" })]).toEqual([false, true, true]);
  });

  it("asks nothing of a question one of whose entries comes in no more, till it runs again", async () => {
    const p = page("rebond", { pairs: "property", several: "ask" });
    await p.run();
    p.doc.edit("delete", (d) => ({ ...d, molecules3d: d.molecules3d!.filter((m) => m.id !== 5) }));
    expect(p.wait().waiting).toEqual([]);
    await p.run();
    expect([p.at().ran!.said, p.at().ran!.asked]).toEqual([`3 entries re-bonded, paired on species${MARKED}`, undefined]);
  });

  it("asks nothing where two of those that match are one geometry, which no answer tells apart", () => {
    const [one, two, three] = [ozone(1, 0, "A", [1, 2]), ozone(4, 60, "A", [1, 2], 0.03), ozone(5, 60, "A", [1, 2], 0.03)].map((m) => setEntries([m], "molecules")[0]);
    const found = [{ why: "2 entries of Bonding have its species, A", found: [0, 1] }];
    expect(matchesAsked(found, [one], [two, three], { answers: undefined })).toEqual({ matched: found, left: { asked: [], met: new Set() } });
  });

  it("an answer is undone, and is in the file with its question", async () => {
    const p = page("rebond", { pairs: "property", several: "ask" });
    await p.run();
    p.answer(p.row(1));
    const saved = readWorkflow(JSON.parse(JSON.stringify({ steps: p.doc.getState().steps })))!.steps![0];
    expect([saved.ran!.asked, saved.answers]).toEqual([p.at().ran!.asked, p.at().answers]);
    p.doc.undo();
    expect([p.wait().waiting.length, p.state()]).toEqual([2, "done"]);
  });
});
