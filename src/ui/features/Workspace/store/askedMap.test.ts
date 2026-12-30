import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import type { Molecule } from "../../../../lib/chem/molecule";
import { dielsAlder, esterHydrolysis } from "../../../../lib/chem/reactionMap.fixtures";
import type { Molecule3D, WorkflowStep } from "./types";
import { ASIDE, askedAs, asks, EVERY, waitingAt, wordsForAll, wordsOf } from "../workflow/asked";
import { setEntries, setMolecules } from "../workflow/entries";
import { ONE_EXIT } from "../workflow/kinds";
import { atomMapHow } from "../workflow/kindSaid";
import { readWorkflow } from "../workflow/saved";
import { resultOf, stateOf } from "../workflow/flow";
import { MAP_CHOSEN } from "../workflow/structureSteps";
import "../../../../testing/runsThere";

const at3d = (m: Molecule, id: number, x: number, y: number, species?: string): Molecule3D => ({
  id,
  atoms: m.atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z })),
  bonds: m.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order as 1 | 2 | 3 })),
  at: { x, y },
  ...(species ? { properties: [{ species: { value: species, unit: "none" as const, status: "computed" as const } }] } : {}),
});
const oneOf = (ms: readonly Molecule[]): Molecule => ({ atoms: ms.flatMap((m) => m.atoms), bonds: ms.flatMap((m, i) => m.bonds.map((b) => ({ ...b, a1: b.a1 + (i ? ms[0].atoms.length : 0), a2: b.a2 + (i ? ms[0].atoms.length : 0) }))) });

const EACH = { moleculesAre: "each", referenceIs: "each", bonds: "change", reference: "one" };
/** An Atom map: `mine` into Molecules, `onto` into Reference. */
function page(mine: Molecule3D[], onto: Molecule3D[], options: Record<string, string>) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  doc.edit("add", (d) => ({ ...d, molecules3d: [...mine, ...onto], nextMolecule3dId: 100 }));
  const step = st().addStep("atom-map", "meno", 300, 0);
  st().connect({ set: st().addSet({ x0: -20, y0: -10, x1: 200, y1: 10 }) }, step, "molecules");
  st().connect({ set: st().addSet({ x0: -20, y0: 50, x1: 200, y1: 70 }) }, step, "reference");
  st().updateStep(step, { options: { ...EACH, ...options } });
  const at = (): WorkflowStep => doc.getState().steps!.find((s) => s.id === step)!;
  const exit = (id: string) => {
    const b = resultOf(doc.getState(), step, id);
    return b ? setEntries(setMolecules(doc.getState(), b), "molecules") : [];
  };
  const wait = () => waitingAt(doc.getState(), at()).waiting;
  const answer = (choice: string, k = 0) => st().answerQuestions(step, [{ key: at().ran!.asked![k].key, choice }]);
  const changed = () => (resultOf(doc.getState(), step, "changes")?.table?.rows ?? []).map((r) => r.join(" "));
  return { doc, st, step, at, exit, wait, answer, changed, run: () => st().runStep(step), state: () => stateOf(doc.getState(), at(), "meno") };
}

const ester = esterHydrolysis();
/** The products of an ester's hydrolysis and the reactants themselves, onto the reactants: three reactions make the first, one map alone the second. */
const hydrolysis = (options: Record<string, string>) => page([at3d(oneOf(ester.products), 1, 0, 0), at3d(oneOf(ester.reactants), 2, 40, 0)], [at3d(oneOf(ester.reactants), 3, 0, 60)], options);
/** What each of its maps is called on the card. */
const NAMES = [
  "Map 1: C-O (2-12) and O-H (4-14) formed, C-O (2-4) and O-H (12-14) broken",
  "Map 2: O-H (3-14) and C-O (5-12) formed, O-C (4-5) and O-H (12-14) broken, C-O (2-3) and C-O (2-4) changed",
  "Map 3: O-H (4-14) and C-O (5-12) formed, O-C (4-5) and O-H (12-14) broken",
];

describe("an Atom map set to ask which map", () => {
  it("waits with a side that several maps make other reactions of, each as a choice, and goes on with the rest; the one answered alone is taken, and says so", async () => {
    const p = hydrolysis({ maps: "ask" });
    await p.run();
    expect(p.at().ran!.said).toBe("1 of 1 mapped, 1 to answer");
    expect([p.exit(ONE_EXIT).length, p.exit("rest").length, p.changed()]).toEqual([1, 0, []]);
    const [w] = p.wait();
    expect([p.wait().length, w.place, w.question.kind, w.question.said, [...w.drawn!.values()].map((d) => d.name)]).toEqual([1, 0, "map", "3 maps, each changing other bonds", NAMES]);
    expect([wordsOf(w.question), askedAs([w.question])]).toEqual([[[EVERY, "Every map \u00b7 3"], [ASIDE, "Set aside"]], "Which map?"]);
    p.answer(w.question.choices[2]);
    expect([p.wait(), p.state()]).toEqual([[], "changed"]);
    await p.run();
    expect(p.at().ran!.said).toBe("2 of 2 mapped");
    const made = p.exit(ONE_EXIT).map((e) => e.properties?.[MAP_CHOSEN]?.value);
    expect(made).toEqual(["map 3 of 3, chosen by you", undefined]);
    // (the bonds the third map changes, and none of the first's: the ester's methyl on water's oxygen)
    expect(p.changed()).toHaveLength(4);
    const bonds = p.exit(ONE_EXIT)[0].bonds.map((b) => `${Math.min(b.a1, b.a2) + 1}-${Math.max(b.a1, b.a2) + 1}`);
    expect([["5-12", "4-14"].every((b) => bonds.includes(b)), ["2-12", "4-5", "3-14"].some((b) => bonds.includes(b))]).toEqual([true, false]);
    // (undone, it waits again; and it is in the file with its question)
    p.doc.undo();
    p.doc.undo();
    expect(p.wait()).toHaveLength(1);
    const saved = readWorkflow(JSON.parse(JSON.stringify({ steps: p.doc.getState().steps })))!.steps![0];
    expect(saved.ran!.asked).toEqual(p.at().ran!.asked);
  });

  it("gives each of them once for every map, as compounds of their own", async () => {
    const p = hydrolysis({ maps: "ask" });
    await p.run();
    p.answer(EVERY);
    await p.run();
    expect([p.at().ran!.said, p.exit(ONE_EXIT).length, p.exit(ONE_EXIT).some((e) => e.properties?.[MAP_CHOSEN])]).toEqual(["2 of 2 mapped", 4, false]);
  });

  it("set aside, the side goes out of Not mapped, saying why", async () => {
    const p = hydrolysis({ maps: "ask" });
    await p.run();
    p.answer(ASIDE);
    await p.run();
    expect(p.at().ran!.said).toBe("1 of 2 mapped, 1 not mapped");
    expect(p.exit("rest").map((e) => e.properties?.set_aside?.value)).toEqual(["3 maps, each changing other bonds"]);
  });

  it("asks nothing where all the maps make one reaction, and takes the first, as it does unless it is set to ask", async () => {
    const da = dielsAlder();
    const [asking, first] = ["ask", "first"].map((maps) => page([at3d(da.product, 1, 0, 0)], [at3d(da.reactants[0], 2, 0, 60)], { maps }));
    await asking.run();
    await first.run();
    expect([asking.at().ran!.said, asking.at().ran!.asked]).toEqual(["1 of 1 mapped", undefined]);
    expect(asking.exit(ONE_EXIT)[0].xyz).toEqual(first.exit(ONE_EXIT)[0].xyz);
    expect(asking.changed()).toEqual(first.changed());
  });

  it("is never what it does by itself: the first map stays the answer", async () => {
    const [none, first] = [hydrolysis({}), hydrolysis({ maps: "first" })];
    await none.run();
    await first.run();
    for (const p of [none, first]) expect([p.at().ran!.said, p.at().ran!.asked, p.changed().length]).toEqual(["2 of 2 mapped", undefined, 4]);
    expect([asks("atom-map", { ...EACH, maps: "first" }), asks("atom-map", { ...EACH, maps: "every" }), asks("atom-map", { ...EACH, maps: "ask" })]).toEqual([false, false, true]);
    expect(atomMapHow({ ...EACH, maps: "ask" })).toBe("bonds may change, asks which map");
  });

  it("asks which entry and, by an option of its own, which map: neither for the other", async () => {
    const [products, reactants] = [oneOf(ester.products), oneOf(ester.reactants)];
    const make = (options: Record<string, string>) =>
      page([at3d(products, 1, 0, 0, "A"), at3d(products, 2, 40, 0, "B")], [at3d(reactants, 3, 0, 60, "A"), at3d({ ...reactants, atoms: reactants.atoms.map((a) => ({ ...a, x: 1.01 * a.x })) }, 4, 40, 60, "A"), at3d(reactants, 5, 80, 60, "B")], { reference: "property", property: "species", ...options });
    const kinds = async (options: Record<string, string>) => {
      const p = make(options);
      await p.run();
      return [p.at().ran!.said, p.wait().map((w) => w.question.kind)];
    };
    expect(await kinds({ several: "ask" })).toEqual(["1 of 1 mapped, 1 to answer", ["match"]]);
    expect(await kinds({ maps: "ask" })).toEqual(["0 of 1 mapped, 1 not mapped, 1 to answer", ["map"]]);
    expect(await kinds({ several: "ask", maps: "ask" })).toEqual(["0 of 0 mapped, 2 to answer", ["match", "map"]]);
    // (both on one card: each kind's question at its head, and one answer for all that fits both)
    const both = make({ several: "ask", maps: "ask" });
    await both.run();
    const questions = both.wait().map((w) => w.question);
    expect([askedAs(questions), wordsForAll(questions), wordsForAll([...questions].reverse())]).toEqual(["Which entry? Which map?", [[ASIDE, "Set aside"]], [[ASIDE, "Set aside"]]]);
    // (the entry answered, its maps are asked about in turn)
    both.answer(questions[0].choices[1]);
    await both.run();
    expect(both.wait().map((w) => w.question.kind)).toEqual(["map", "map"]);
  });

  it("asks once of two materials mapped together as one side: 1 of 1", async () => {
    const [acid, methanol] = ester.products;
    const [acetate, water] = ester.reactants;
    const p = page([at3d(acid, 1, 0, 0), at3d(methanol, 2, 40, 0)], [at3d(acetate, 3, 0, 60), at3d(water, 4, 40, 60)], { moleculesAre: "together", referenceIs: "together", maps: "ask" });
    const count = () => {
      const w = waitingAt(p.doc.getState(), p.at());
      return [w.waiting.length, w.answered.length, w.of];
    };
    await p.run();
    expect([p.at().ran!.asked![0].pair!.side.length, count()]).toEqual([2, [1, 0, 1]]);
    p.answer(p.wait()[0].question.choices[2]);
    expect(count()).toEqual([0, 1, 1]);
    // (each its own side: as many as came in)
    const each = hydrolysis({ maps: "ask" });
    await each.run();
    expect(waitingAt(each.doc.getState(), each.at()).of).toBe(2);
  });

  it("inside a Repeat asks nothing, and says what to choose", async () => {
    for (const [options, else_] of [[{ maps: "ask" }, "First map or Every map"], [{ maps: "ask", several: "ask", reference: "property", property: "species" }, "Set aside, and First map or Every map"]] as const) {
      const p = hydrolysis(options);
      p.doc.edit("put in a Repeat", (d) => ({ ...d, steps: [...d.steps!, { id: 900, kind: "repeat", by: "meno", x: 100, y: 0, holds: [p.step] } as WorkflowStep] }));
      await p.run();
      expect(p.at().ran).toMatchObject({ ok: false, said: `Inside a Repeat it cannot ask: choose ${else_}` });
      expect(p.at().ran!.asked).toBeUndefined();
    }
  });
});
