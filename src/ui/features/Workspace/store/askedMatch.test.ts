import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import type { Molecule3D, WorkflowStep } from "./types";
import { ASIDE, asks, waitingAt } from "../workflow/asked";
import { entryRow } from "../workflow/entryRows";
import { setEntries, setMolecules } from "../workflow/entries";
import { inputsOf, ONE_EXIT, type StepKind } from "../workflow/kinds";
import { readWorkflow } from "../workflow/saved";
import { inputKey, resultOf, stateOf } from "../workflow/flow";
import { programEntries } from "../workflow/programs";
import { matchesAsked } from "../workflow/matchAsked";
import { MATCH_CHOSEN, torsionsSet } from "../workflow/structureSteps";
import "../../../../testing/runsThere";

/** Ozone's three atoms, numbered alike in every entry: bonded as `orders` says, its last atom moved by `off`, its `species` as given. */
const ozone = (id: number, y: number, species: string, orders: [1 | 2, 1 | 2], off = 0): Molecule3D => ({
  id,
  atoms: [["O", 0, 0], ["O", 1.28, 0], ["O", 1.9 + off, 1.1]].map(([el, a, b], i) => ({ el: el as string, x: a as number, y: b as number, z: 0, ...(i === 1 ? { charge: 1 } : i === (orders[0] === 1 ? 0 : 2) ? { charge: -1 } : {}) })),
  bonds: [{ a1: 0, a2: 1, order: orders[0] }, { a1: 1, a2: 2, order: orders[1] }],
  at: { x: 6 * id, y },
  properties: [{ species: { value: species, unit: "none", status: "computed" } }],
});

/** Three geometries, of A, B and A, into a step's first input; two bondings of A and one of B into its second - or those given. */
function page(kind: StepKind, options: Record<string, string>, ownMine?: Molecule3D[], ownOthers?: Molecule3D[]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const mine = ownMine ?? [ozone(1, 0, "A", [1, 2]), ozone(2, 0, "B", [1, 2], 0.01), ozone(3, 0, "A", [2, 1], 0.02)];
  const others = ownOthers ?? [ozone(4, 60, "A", [1, 2], 0.03), ozone(5, 60, "A", [2, 1], 0.04), ozone(6, 60, "B", [1, 2], 0.05)];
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

  const PAIRING = [
    ["atom-map", { reference: "property", moleculesAre: "each", referenceIs: "each", bonds: "change" }, "1 of 1 mapped, 2 to answer", "2 of 2 mapped, 1 to answer", [2, 0]],
    // (of ozones no program worked out: a pair answered is taken, and fails for what it is)
    ["barrier", { pairs: "property" }, "none of 1 given \u0394G\u2021 \u00b7 failed 1 \u00b7 2 to answer", "none of 2 given \u0394G\u2021 \u00b7 failed 2 \u00b7 1 to answer", [0, 2]],
  ] as const;
  for (const [kind, options, said, then, gave] of PAIRING)
    it(`${kind}: set to ask, those wait in no exit; one answered is paired with the entry chosen, and says so`, async () => {
      const p = page(kind, { ...options, several: "ask" });
      const results = () => (p.doc.getState().sets ?? []).filter((x) => x.made?.step === p.step && x.made.exit !== "changes").map((x) => p.given(x.made!.exit));
      await p.run();
      expect([p.at().ran!.said, p.wait().waiting.map((w) => [w.place, w.question.choices])]).toEqual([said, [[0, [p.row(0), p.row(1)]], [2, [p.row(0), p.row(1)]]]]);
      p.answer(p.row(1));
      await p.run();
      expect([p.at().ran!.said, results().map((r) => r.length)]).toEqual([then, gave]);
      expect(results().flat().flatMap((e) => e.properties?.[MATCH_CHOSEN]?.value ?? [])).toEqual(["b #1, chosen by you"]);
      // (not set to: set aside or failed, saying how many match, as before)
      p.st().updateStep(p.step, { options: { property: "species", ...options } });
      await p.run();
      expect([p.at().ran!.asked, results()[1].length]).toEqual([undefined, kind === "barrier" ? 3 : 2]);
    });

  const HELD = { on: "id", torsions: "reference", at: "own", reference: "property", hold: "exact" };
  it("torsion-restraints: set to ask, those wait with no row; one answered is held as the reference chosen, and the line says so", async () => {
    // (azomethane's four atoms, its torsion at `phi`: trans references of A and B, a second of A turned to 170)
    const azo = (id: number, y: number, phi: number, species: string): Molecule3D => {
      const r = (phi * Math.PI) / 180;
      const at = [[-0.7, 1.2, 0], [0, 0, 0], [1.25, 0, 0], [1.95, 1.2 * Math.cos(r), 1.2 * Math.sin(r)]];
      return {
        id,
        atoms: ["C", "N", "N", "C"].map((el, i) => ({ el, x: at[i][0], y: at[i][1], z: at[i][2] })),
        bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 2 }, { a1: 2, a2: 3, order: 1 }],
        at: { x: 6 * id, y },
        properties: [{ species: { value: species, unit: "none", status: "computed" }, id: { value: `p${id}`, unit: "none", status: "computed" } }],
      };
    };
    const p = page("torsion-restraints", { ...HELD, several: "ask" }, [azo(1, 0, 20, "A"), azo(2, 0, 25, "B"), azo(3, 0, 30, "A")], [azo(4, 60, 180, "A"), azo(5, 60, 170, "A"), azo(6, 60, 180, "B")]);
    // (each row's entry, and the angle it is held at)
    const rows = () => {
      const t = resultOf(p.doc.getState(), p.step, ONE_EXIT)!.table!;
      const at = (name: string) => t.columns.findIndex((c) => c.name === name);
      return t.rows.map((x) => [x[at("for")], Math.abs(Math.round(Number(x[at("target angle")])))]);
    };
    await p.run();
    expect([p.at().ran!.said, p.wait().waiting.map((w) => [w.place, w.question.kind, w.question.said])]).toEqual(["1 row for 1 entry \u00b7 2 to answer", [[0, "match", "2 entries of Reference have its species, A"], [2, "match", "2 entries of Reference have its species, A"]]]);
    expect(rows()).toEqual([["p2", 180]]);
    p.answer(p.row(1));
    await p.run();
    expect(p.at().ran!.said).toBe("2 rows for 2 entries \u00b7 1 entry against the reference chosen for it \u00b7 1 to answer");
    expect(rows()).toEqual([["p1", 170], ["p2", 180]]);
    p.answer(ASIDE);
    await p.run();
    expect([p.at().ran!.said, p.wait().waiting]).toEqual(["2 rows for 2 entries \u00b7 1 entry against the reference chosen for it \u00b7 1 failed", []]);
    // (not set to: both failed, saying how many match, as before)
    p.st().updateStep(p.step, { options: { property: "species", ...HELD } });
    await p.run();
    expect([p.at().ran!.said, p.at().ran!.asked]).toEqual(["1 row for 1 entry \u00b7 2 failed", undefined]);
    // (one that no row could be made for, whichever it is matched with, is refused and not asked about: it has no ID)
    p.st().updateStep(p.step, { options: { property: "species", ...HELD, on: "name", several: "ask" } });
    await p.run();
    expect([p.at().ran!.said, p.at().ran!.asked]).toEqual(["0 rows for 0 entries \u00b7 3 failed", undefined]);
    // (nor one whose strength, from a property it has not, cannot be taken)
    const unheld = torsionsSet(setEntries([azo(1, 0, 20, "A")], "molecules"), setEntries([azo(4, 60, 180, "A"), azo(5, 60, 170, "A")], "molecules"), "molecules", { property: "species", ...HELD, hold: "strength", several: "ask" }, { strength: "k" }, { answers: undefined });
    expect(unheld.ok && [unheld.left!.asked, unheld.aside.length]).toEqual([[], 1]);
    // (torsions typed match nothing, whatever was chosen before)
    expect([asks("torsion-restraints", { ...HELD, several: "ask" }), asks("torsion-restraints", { ...HELD, torsions: "typed", several: "ask" })]).toEqual([true, false]);
  });

  it("a saddle point's guess waits on each side several match, each asked about apart; one with no side to pair with on the other is refused, and not asked about", () => {
    const [a, b] = [ozone(1, 0, "A", [1, 2]), ozone(2, 0, "B", [1, 2], 0.01)];
    const sides = [ozone(4, 60, "A", [1, 2], 0.03), ozone(5, 60, "A", [2, 1], 0.04), ozone(6, 60, "B", [1, 2], 0.05), ozone(7, 60, "B", [2, 1], 0.06)];
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    doc.edit("add", (d) => ({ ...d, molecules3d: [a, b, ...sides, ...sides.slice(0, 2).map((m, i) => ({ ...m, id: 20 + i, at: { x: 6 * i, y: 120 } }))], nextMolecule3dId: 100 }));
    const step = st().addStep("saddle-point", "none", 120, 0);
    for (const [port, y] of [["guesses", 0], ["reactant", 60], ["product", 120]] as const) st().connect({ set: st().addSet({ x0: -10, y0: y - 10, x1: 60, y1: y + 10 }) }, step, port);
    const options = { pairs: "property", property: "species", several: "ask" };
    const now = (answers?: WorkflowStep["answers"]) => {
      const t = programEntries(doc.getState(), step, "saddle-point", options, answers);
      if (!t || "why" in t) throw new Error("nothing taken");
      return t;
    };
    const first = now();
    // (B: no product side has its species - refused, though two reactant sides match)
    expect([first.entries.length, first.refused.map((r) => r.why), first.waits]).toEqual([1, ["b #1 is paired with no product side: no entry of Product side has its species, B"], 1]);
    const [r, q] = first.left!.asked;
    expect([first.left!.asked.length, r.said, q.said]).toEqual([2, "2 entries of Reactant side have its species, A", "2 entries of Product side have its species, A"]);
    // (the two sides hold the same two geometries: two questions all the same)
    expect([r.choices, r.key === q.key]).toEqual([q.choices, false]);
    // (one answered: it still waits for the other; both, it is one guess with the sides chosen)
    const one = { [r.key]: { choice: r.choices[0], at: 1 } };
    expect([now(one).waits, now(one).left!.asked.map((x) => x.key)]).toEqual([1, [q.key]]);
    const both = now({ ...one, [q.key]: { choice: q.choices[1], at: 1 } });
    expect([both.waits, entryRow(both.entries[0].sides!.reactant), entryRow(both.entries[0].sides!.product), both.entries[0].properties![MATCH_CHOSEN].value]).toEqual([0, r.choices[0], q.choices[1], "a #1, chosen by you; b #1, chosen by you"]);
  });

  for (const [kind, options] of [...ASKING.map(([kind, by]) => [kind, { [by]: "property" }] as const), ...PAIRING.map(([kind, options]) => [kind, options] as const), ["torsion-restraints", HELD] as const])
    it(`${kind}: inside a Repeat it asks nothing, and says why`, async () => {
      const p = page(kind, { ...options, several: "ask" });
      p.doc.edit("put in a Repeat", (d) => ({ ...d, steps: [...d.steps!, { id: 900, kind: "repeat", by: "meno", x: 100, y: 0, holds: [p.step] } as WorkflowStep] }));
      await p.run();
      expect(p.at().ran).toMatchObject({ ok: false, said: "Inside a Repeat it cannot ask: choose Set aside" });
      expect([p.at().ran!.asked, p.wait().waiting]).toEqual([undefined, []]);
    });

  it("a run made before there was a choice of what is done where several match is one of the same", () => {
    const p = page("barrier", { pairs: "property" });
    const key = (options: Record<string, string>) => inputKey(p.doc.getState(), { ...p.at(), options: { pairs: "property", property: "species", ...options } }, "meno");
    expect([key({}), key({ several: "aside" }), key({ several: "ask" }) === key({})]).toEqual(["1kbac86", "1kbac86", false]);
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
    expect(matchesAsked(found, [one], [two, three], { answers: undefined })).toEqual({ matched: found, left: { asked: [], answered: [], met: new Set() } });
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
