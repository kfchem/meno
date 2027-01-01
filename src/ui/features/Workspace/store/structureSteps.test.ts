/**
 * Steps on structures drawn: a plugin's at once in its worker - *Descriptors*,
 * Sketchkit's (docs/PLUGINS.md, *Steps on structures drawn*) - *Check structures*,
 * Meno's own reading of each, with no plugin (workflow/checkStructures), and *Stereoisomers*, Meno's own count of each, with none either,
 * one at a time (workflow/stereoisomers, its answers scripted here): each
 * structure given as its MOL blocks; what is said of each taken in, in their
 * order - kept as drawn, made anew (each drawing read as a SMILES's is), or
 * set aside, its record saying why; each made one with the record of the one
 * it was made of; nothing taken in part.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { measured } from "../../../../testing/timeouts";
import type { Atom, DrawnRecord, Model, WorkflowStep } from "./types";

/** What the plugin was asked - the step, each structure's blocks, the options - and what it answers, by the test. */
const asked: { step: string; entries: { molblocks: string[] }[]; options: Record<string, unknown>; holds: string; ms?: number }[] = [];
let answer: (entries: { molblocks: string[] }[]) => unknown = () => ({});

vi.mock("../../../../lib/calc/workers", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/calc/workers")>()),
  pluginClient: async () => ({
    run: async (step: string, entries: { molblocks: string[] }[], options: Record<string, unknown>, holds: string, ms?: number) => {
      asked.push({ step, entries, options, holds, ms });
      return answer(entries);
    },
  }),
}));

/** Whether a plugin that reads chemistry is added, and whether it is the one chosen in Settings to find stereoisomers, by the test. */
let atHand = true;
let chosen = false;
let setUp = true;

/** What Meno's *Stereoisomers* was asked of each structure - its blocks, the step's options, whether a plugin chosen for it does it - and what it says, by the test (`answer`'s, in turn). */
const stereoAsked: { molblocks: readonly string[]; options: Record<string, unknown>; byPlugin: boolean }[] = [];
vi.mock("../workflow/stereoisomers", async (actual) => ({
  ...(await actual<typeof import("../workflow/stereoisomers")>()),
  stereoisomersAnswer: async (molblocks: readonly string[], options: Record<string, unknown>, plugin: unknown) => {
    stereoAsked.push({ molblocks, options, byPlugin: !!plugin });
    return (answer([]) as { structures: unknown[] }).structures[stereoAsked.length - 1];
  },
}));

vi.mock("../../../../lib/roles/worker", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/roles/worker")>()),
  rolePlugin: () => (atHand ? { id: "sketchkit", name: "Sketchkit", version: "0.3.0", uses: [{ name: "Sketchkit", version: "1" }] } : undefined),
  filledByMeno: () => !chosen,
  chemAtHand: async () => atHand && setUp,
  // (asked for nothing by the steps here: Stereoisomers and Check structures ask none)
  chemWorker: async () => ({
    request: async (op: string) => {
      asked.push({ step: op, entries: [], options: {}, holds: "structures" });
      throw new Error(`no ${op} here`);
    },
  }),
}));

/** A drawing made of a block, as Meno's engine lays one out: here, the block's name as its one carbon's label, two atoms apart - one called "undrawable", none. */
vi.mock("../chem/fromSmiles", async (actual) => {
  const drawingOf = async (block: string): Promise<Model> => {
    if (block === "undrawable") throw new Error("it could not be laid out");
    return {
      atoms: [{ id: 1, el: "C", x: 0, y: 0, label: block } as never, { id: 2, el: "O", x: 1.5, y: 0 } as never],
      bonds: [{ id: 3, a: 1, b: 2, order: 1 } as never],
    };
  };
  // (and the step's two ways of drawing what it made, each through that drawing)
  return {
    ...(await actual<typeof import("../chem/fromSmiles")>()),
    drawingOf,
    madeDrawn: (a: { made: readonly string[] }) => Promise.all(a.made.map((block) => drawingOf(block))),
    smilesMadeDrawn: (_smiles: string, read: { molblock: string }) => drawingOf(read.molblock),
  };
});

import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { useReaders } from "../../../../lib/calc/workers";
import { PLUGINS } from "../../../../lib/calc/catalog";
import { setMembers, drawnHash } from "../workflow/entries";
import { TAKEN_AT_THE_EDIT } from "../workflow/entriesMade";
import { askedAs, waitingAt, wordsForAll, wordsOf } from "../workflow/asked";
import { CHECK_OPTIONS, UNSAID } from "../workflow/checkOptions";
import { inputKey, resultOf } from "../workflow/flow";
import type { Option } from "../../../../lib/options";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawnSaid, readDrawnAnswers } from "../workflow/programs";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { stepRole } from "../workflow/doers";
import "../../../../testing/runsThere";

useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} });

/** Three structures drawn side by side - ethanol, 2-butanol, propanol - each carbons and an oxygen. */
function drawn() {
  const doc = createWorkspaceDocument();
  const parts = ["CCO", "CC(O)CC", "CCCO"];
  doc.edit("draw", (d) => {
    const atoms: Atom[] = [];
    const bonds = [...d.model.bonds];
    parts.forEach((p, i) => {
      const base = 100 * (i + 1);
      const els = p.replace(/[()]/g, "").split("");
      els.forEach((el, k) => atoms.push({ id: base + k, el, x: -400 + 12 * i + 1.3 * k, y: 0, r: 0.9 }));
      for (let k = 1; k < els.length; k++) bonds.push({ id: base + 50 + k, a: base + k - 1, b: base + k, order: 1 });
    });
    return { ...d, model: { atoms: [...d.model.atoms, ...atoms], bonds }, nextId: 1000 };
  });
  return doc;
}

/** A step of `kind` on the three - Sketchkit's, or Meno's Check structures - its set's members given `records` where any, its atoms as `change` makes them; run. */
async function ran(kind: "stereoisomers" | "check-structures" | "descriptors", records: (DrawnRecord | undefined)[] = [], bare = false, change?: (atoms: Atom[]) => Atom[]) {
  const doc = drawn();
  if (change) doc.edit("change", (d) => ({ ...d, model: { ...d.model, atoms: change(d.model.atoms) } }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const set = st().addSet({ x0: -500, y0: -50, x1: -10, y1: 50 });
  if (records.length) {
    doc.edit("records", (d) => ({
      ...d,
      sets: d.sets!.map((b) => (b.id === set ? { ...b, members: b.members!.map((m, i) => ("structure" in m && records[i] ? { ...m, record: records[i] } : m)) } : b)),
    }));
  }
  // (Check structures and Stereoisomers Meno's; Descriptors Sketchkit's)
  stereoAsked.length = 0;
  const step = st().addStep(kind, kind === "descriptors" ? "sketchkit" : "meno", 0, 0);
  // (one put down otherwise than on the canvas - a template's: no options of its own)
  if (bare) doc.edit("bare", (d) => ({ ...d, steps: d.steps!.map((x) => (x.id === step ? { ...x, options: undefined } : x)) }));
  st().connect({ set }, step);
  await st().runStep(step);
  const d = doc.getState();
  // (each record as compared: without what it is of - each one placed is of its own structure, which its key says - nor its lasting id, each one
  //  given one: workflow/lasting.test)
  const exit = (id: string) => {
    const b = resultOf(d, step, id);
    if (!b) return null;
    const held = setMembers(d, b);
    for (const [i, r] of held.records.entries()) if (r) expect([r.of, typeof r.id]).toEqual([drawnHash(d.model, held.structures[i]), "string"]);
    return { ...held, records: held.records.map((r) => r && (({ of: _of, id: _id, ...rest }) => (Object.keys(rest).length ? rest : undefined))(r)) };
  };
  return { step: d.steps!.find((s) => s.id === step)!, out: exit("out"), rest: exit("rest"), model: d.model };
}

const NLL: DrawnRecord = { from: ["seed-1"], properties: { nll: { value: 23.5, unit: "none", status: "computed" } } };

describe("a plugin's step on structures drawn", () => {
  beforeEach(() => {
    asked.length = 0;
    answer = () => ({});
    atHand = true;
    chosen = false;
    setUp = true;
  });

  it("takes all the structures a large result set holds - those on the page, then those held off it - each given as its blocks, and keeps all it keeps so too", async () => {
    // (Enumerate's 51 products, an aryl ether R1-O-Ar-R2 made 3 x 17 ways, none the same: held in its set)
    const doc = createWorkspaceDocument();
    const drawnT = drawnFromSmiles("*Oc1ccc(*)cc1");
    let r = 0;
    const model = { ...drawnT, atoms: drawnT.atoms.map((a) => (a.el === "*" ? { ...a, el: "R#", rgroups: [++r] } : a)) };
    const r2 = ["F", "Cl", "Br", "I", "*C", "*CC", "*CCC", "*C(C)C", "*C#N", "*N", "*C=O", "*C(F)(F)F", "*S", "*C(=O)C", "*N(C)C", "*C=C", "*C#C"];
    doc.edit("draw", (d) => ({ ...d, model, nextId: 5000 }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const template = st().addSet({ x0: -50, y0: -50, x1: 50, y1: 50 });
    const enumerate = st().addStep("enumerate", "meno", 80, 0);
    st().updateStep(enumerate, { options: { lists: `R1: *C\n*CC\n*CCC\nR2: ${r2.join("\n")}` } });
    st().connect({ set: template }, enumerate);
    await st().runStep(enumerate);
    const held = st().sets.find((b) => b.made?.step === enumerate && b.made.exit === "out")!;
    // (as many as the page shows on it - look DRAWN_ON_PAGE - the rest held in the set after them: all 51 the set's)
    const shown = setMembers(doc.getState(), held).structures.length;
    expect([shown > 0, held.drawnCollection!.length > 0, shown + held.drawnCollection!.length]).toEqual([true, true, 51]);
    // (a plugin's step given them: Descriptors)
    answer = (entries) => ({ structures: entries.map(() => ({ as: "drawn" })) });
    const described = st().addStep("descriptors", "sketchkit", 200, 0);
    st().connect({ set: held.id }, described);
    await st().runStep(described);
    expect(asked).toHaveLength(1);
    expect(asked[0].entries).toHaveLength(51);
    expect(asked[0].entries.every((e) => e.molblocks.length === 1)).toBe(true);
    // (half a minute for each, its stereoisomers each tried in 3D - more than a request's own two minutes - but
    //  never more than ten: a structure looked at too long is set aside alone by the plugin)
    expect(asked[0].ms).toBe(10 * 60_000);
    // (and Meno's Check structures, asking none)
    const check = st().addStep("check-structures", "meno", 200, 40);
    st().connect({ set: held.id }, check);
    await st().runStep(check);
    expect(asked).toHaveLength(1);
    expect(st().steps.find((s) => s.id === check)!.ran).toMatchObject({ ok: true, said: "51 of 51 kept" });
    // (and its own 51 kept so: those it shows on the page, the rest held)
    const kept = st().sets.find((b) => b.made?.step === check && b.made.exit === "out")!;
    expect(setMembers(doc.getState(), kept).structures.length + kept.drawnCollection!.length).toBe(51);
  }, measured(1_500));

  it("finds the stereoisomers of each with no plugin added", async () => {
    atHand = false;
    answer = () => ({ structures: [{ as: "drawn" }, { made: ["iso-1", "iso-2"] }, { as: "drawn" }] });
    expect((await ran("stereoisomers")).step.ran).toMatchObject({ ok: true, said: expect.stringContaining("2 made from 1") });
    expect(asked).toEqual([]);
  });

  it("finds them by the plugin chosen in Settings, signed as that one's - by Meno where it is only added, and nothing done where the one chosen is not set up", async () => {
    answer = () => ({ structures: [{ as: "drawn" }, { made: ["iso-1", "iso-2"] }, { as: "drawn" }] });
    const by = async () => {
      const { out } = await ran("stereoisomers");
      return [stereoAsked.map((a) => a.byPlugin), out!.records[1]!.properties!.made.by];
    };
    const method = "Stereoisomers: 2 made of one";
    expect(await by()).toEqual([[false, false, false], { plugin: "meno", version: "1", method }]);
    chosen = true;
    expect(await by()).toEqual([[true, true, true], { plugin: "sketchkit", version: "0.3.0", program: "Sketchkit 1", method }]);
    // (chosen while a run goes on: that run stays the one's who began it, and says so)
    chosen = false;
    const was = answer;
    answer = (entries) => ((chosen = true), was(entries));
    expect(await by()).toEqual([[false, false, false], { plugin: "meno", version: "1", method }]);
    setUp = false;
    expect((await ran("stereoisomers")).step.ran).toMatchObject({ ok: false, said: "Sketchkit, chosen in Settings to find stereoisomers, is not set up" });
    expect(stereoAsked).toEqual([]);
  });

  it("gives each structure as its blocks, with the step's options - and takes in what it says of each, in their order", async () => {
    answer = () => ({ structures: [{ as: "drawn" }, { made: ["iso-1", "iso-2"] }, { aside: "an allene's axis left open", kind: "axis" }] });
    const { step, out, rest, model } = await ran("stereoisomers");
    expect(asked).toHaveLength(0);
    expect(stereoAsked.map((a) => a.molblocks.length)).toEqual([1, 1, 1]);
    expect(stereoAsked[1].molblocks[0]).toMatch(/V3000|V2000/);
    // (Meno's options, at their defaults)
    expect(stereoAsked[0]).toMatchObject({ options: { open: "every", most: 32, within: 30 } });
    expect(step.ran).toMatchObject({ ok: true, said: "3 in · 3 out · 2 made from 1 · 1 set aside (1: axis)" });
    // (ethanol as drawn, then 2-butanol's two drawings in its place; propanol in the second exit's set)
    const labels = (ids: number[]) => ids.map((id) => model.atoms.find((a) => a.id === id)! as { label?: string; el: string }).map((a) => a.label ?? a.el);
    expect(out!.structures.map(labels)).toEqual([["C", "C", "O"], ["iso-1", "O"], ["iso-2", "O"]]);
    expect(rest!.structures.map((ids) => ids.length)).toEqual([4]);
    expect(rest!.records).toEqual([{ status: { aside: "an allene's axis left open" } }]);
  });

  it("keeps each one's record: as drawn, its own; made anew, one of its own - what it came from, which of how many, its SMILES, and the values of the one it was made of as that one's, never its own; set aside, saying why", async () => {
    answer = () => ({ structures: [{ as: "drawn" }, { made: ["iso-1", "iso-2"], smiles: ["C[C@H](O)CC", "C[C@@H](O)CC"] }, { aside: "a radical", kind: "radical" }] });
    const old: DrawnRecord = { ...NLL, status: { aside: "an earlier step's word" } };
    const parent: DrawnRecord = { from: ["seed-1"], properties: { ...NLL.properties, smiles: { value: "CC(O)CC", unit: "none", status: "computed" } } };
    const { out, rest } = await ran("stereoisomers", [NLL, parent, old]);
    const by = { plugin: "meno", version: "1", method: "Stereoisomers: 2 made of one" };
    const own = (k: string, smiles: string) => ({
      from: ["seed-1"],
      properties: {
        made: { value: k, unit: "none", status: "computed", by },
        smiles: { value: smiles, unit: "none", status: "computed", by },
        // (the one it was made of: its values as they were, by what worked them out then - named as that one's)
        "made_from.nll": NLL.properties!.nll,
        "made_from.smiles": { value: "CC(O)CC", unit: "none", status: "computed" },
      },
    });
    // (the NLL was the one's it was made of, its stereo left open: never the stereoisomer's own `nll`)
    expect(out!.records).toEqual([NLL, own("1 of 2", "C[C@H](O)CC"), own("2 of 2", "C[C@@H](O)CC")]);
    // (made again of one made: what that one carried as it was, one level, its own values over them - its SMILES -
    //  and which of how many it was left out)
    answer = () => ({ structures: [{ made: ["iso-3", "iso-4"], smiles: ["C[C@H](O)CC", "C[C@@H](O)CC"] }, { as: "drawn" }, { as: "drawn" }] });
    const again = await ran("stereoisomers", [out!.records[1]!, NLL, NLL]);
    expect(again.out!.records[0]!.properties).toEqual({
      made: expect.objectContaining({ value: "1 of 2" }),
      smiles: expect.objectContaining({ value: "C[C@H](O)CC" }),
      "made_from.nll": NLL.properties!.nll,
      "made_from.smiles": { value: "C[C@H](O)CC", unit: "none", status: "computed", by },
    });
    // (what it came in with of its status is the earlier step's: this one's own said in its place)
    expect(rest!.records).toEqual([{ from: ["seed-1"], properties: NLL.properties, status: { aside: "a radical" } }]);
  });

  it("keeps what it said of each it made on its record, as of each alike - a C=N whose E/Z it left alone, and why - beside what it was made from", async () => {
    const note = { value: "E/Z of 1 C=N not enumerated: its double bond moves with a hydrogen", unit: "none", method: "C=N bonds whose E/Z moves by tautomerism" };
    answer = () => ({
      structures: [{ as: "drawn", properties: { stereo_not_enumerated: note } }, { made: ["iso-1", "iso-2"], properties: { stereo_not_enumerated: note } }, { as: "drawn" }],
    });
    const { out } = await ran("stereoisomers", [undefined, NLL]);
    const said = { value: note.value, unit: "none", status: "computed", by: { plugin: "meno", version: "1", method: note.method } };
    expect(out!.records[0]).toEqual({ properties: { stereo_not_enumerated: said } });
    for (const k of [1, 2]) {
      expect(out!.records[k]!.properties).toEqual({
        made: expect.objectContaining({ value: `${k} of 2` }),
        stereo_not_enumerated: said,
        "made_from.nll": NLL.properties!.nll,
      });
    }
  });

  it("sets aside, whole, one whose stereoisomers could not be drawn - the rest as they were", async () => {
    answer = () => ({ structures: [{ as: "drawn" }, { made: ["iso-1", "undrawable"] }, { as: "drawn" }] });
    const { out, rest, step } = await ran("stereoisomers");
    expect(out!.structures).toHaveLength(2);
    expect(rest!.records).toEqual([{ status: { aside: "what it was made into could not be drawn" } }]);
    expect(step.ran?.said).toContain("1 set aside (1: drawing)");
  });

  it("checks each structure drawn by Meno's own reading, no plugin added - every finding set aside unless kept, saying why", async () => {
    atHand = false;
    const { step, rest } = await ran("check-structures");
    expect(step.ran).toMatchObject({ ok: true, said: "3 of 3 kept" });
    expect(rest!.structures).toEqual([]);
    // (a carbon of the second drawn a radical; one of the third made an F, with two bonds; one of the first made a label Meno does not know)
    const found = await ran("check-structures", [], false, (atoms) => atoms.map((a) => (a.id === 203 ? { ...a, radical: "doublet" as const } : a)));
    expect(found.step.ran).toMatchObject({ ok: true, said: "2 of 3 kept \u00b7 1 set aside (1: radical)" });
    expect(found.rest!.records).toEqual([{ status: { aside: "a radical: unpaired electrons on C" } }]);
    const five = await ran("check-structures", [], false, (atoms) => atoms.map((a) => (a.id === 301 ? { ...a, el: "F" } : a)));
    expect(five.rest!.records).toEqual([{ status: { aside: "an atom with more bonds than it can have (F)" } }]);
    // (one it cannot tell a radical or not is kept, and the step's line says so)
    const label = await ran("check-structures", [], false, (atoms) => atoms.map((a) => (a.id === 100 ? { ...a, el: "Xyz" } : a)));
    expect(label.step.ran).toMatchObject({ ok: true, said: "3 of 3 kept \u00b7 1 not checked for radicals (Xyz)" });
    expect(label.out!.records).toEqual([undefined, undefined, undefined]);
    expect(asked).toEqual([]);
  });

  it("set to ask whether electrons in no bond are paired, leaves that one waiting, the rest checked; answered, it goes on or is set aside, as said", async () => {
    atHand = false;
    const doc = drawn();
    // (the middle carbon of the first with no hydrogens and no dots; one of the second drawn a radical)
    doc.edit("change", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 101 ? { ...a, hCount: 0 } : a.id === 203 ? { ...a, radical: "doublet" as const } : a)) } }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const step = st().addStep("check-structures", "meno", 0, 0);
    st().connect({ set: st().addSet({ x0: -500, y0: -50, x1: -10, y1: 50 }) }, step);
    const now = () => doc.getState().steps!.find((s) => s.id === step)!;
    const held = (exit?: string) => setMembers(doc.getState(), resultOf(doc.getState(), step, exit)!);
    const why = () => held("rest").records.map((r) => (r!.status as { aside: string }).aside);
    const open = "electrons in no bond on C: paired or not, the drawing does not say";
    // (as it comes: set aside, nothing asked; and a run made before it could be asked is one of the same)
    await st().runStep(step);
    expect([now().ran!.said, now().ran!.asked, why()]).toEqual(["1 of 3 kept \u00b7 2 set aside (1: radical or not; 1: radical)", undefined, [open, "a radical: unpaired electrons on C"]]);
    const options = CHECK_OPTIONS as Option[];
    const [added] = options.splice(options.findIndex((o) => o.id === UNSAID), 1);
    try {
      const { [UNSAID]: _unsaid, ...before } = now().options!;
      expect(inputKey(doc.getState(), { ...now(), options: before }, "meno")).toBe(now().ran!.input);
    } finally {
      options.push(added);
    }
    st().updateStep(step, { options: { ...now().options, unsaid: "ask" } });
    await st().runStep(step);
    expect(now().ran!.said).toBe("1 kept \u00b7 1 to answer \u00b7 1 set aside (1: radical)");
    expect([held().structures.length, held("rest").structures.length]).toEqual([1, 1]);
    const [q] = now().ran!.asked!;
    expect(q).toMatchObject({ kind: "electrons", said: open, atoms: [1], choices: [] });
    expect([askedAs([q]), wordsOf(q).map(([, name]) => name), wordsForAll([q, q]).map(([, name]) => name)]).toEqual(["Are its electrons paired?", ["Paired", "A radical", "Set aside"], ["Paired", "A radical", "Set aside"]]);
    expect(waitingAt(doc.getState(), now()).waiting.map((w) => [w.place, w.question.key])).toEqual([[0, q.key]]);
    for (const [choice, said, kept, aside] of [
      ["paired", "2 of 3 kept \u00b7 1 set aside (1: radical)", "paired, chosen by you", undefined],
      ["radical", "1 of 3 kept \u00b7 2 set aside (2: radical)", undefined, "a radical: electrons in no bond on C, chosen by you"],
      ["aside", "1 of 3 kept \u00b7 2 set aside (1: radical or not; 1: radical)", undefined, open],
    ] as const) {
      st().answerQuestions(step, [{ key: q.key, choice }]);
      // (saved with its question and its answer)
      expect(readWorkspace(workspaceText(st()))!.workflow!.steps.find((s) => s.id === step)).toMatchObject({ ran: { asked: [q] }, answers: { [q.key]: { choice } } });
      expect(inputKey(doc.getState(), now(), "meno")).not.toBe(now().ran!.input);
      await st().runStep(step);
      expect([now().ran!.said, now().ran!.asked]).toEqual([said, undefined]);
      expect(held().records.map((r) => r?.properties?.electrons_chosen?.value)[0]).toBe(kept);
      expect(why()[0]).toBe(aside ?? "a radical: unpaired electrons on C");
      doc.undo();
      doc.undo();
      expect(now().ran!.asked).toEqual([q]);
    }
    // (radicals kept: nothing to ask, whatever is chosen for that; in a Repeat it cannot ask)
    st().updateStep(step, { options: { ...now().options, radicals: "keep" } });
    expect(waitingAt(doc.getState(), now()).waiting).toEqual([]);
    await st().runStep(step);
    expect([now().ran!.said, now().ran!.asked]).toEqual(["3 of 3 kept", undefined]);
    st().updateStep(step, { options: { ...now().options, radicals: "aside" } });
    doc.edit("put in a Repeat", (d) => ({ ...d, steps: [...d.steps!, { id: 900, kind: "repeat", by: "meno", x: 40, y: 40, holds: [step] } as WorkflowStep] }));
    await st().runStep(step);
    expect(now().ran).toMatchObject({ ok: false, said: "Inside a Repeat it cannot ask: choose Set aside" });
  });

  it("opens a workflow saved with this step as it was, its run still the one of what is wired in, and runs it again the same", async () => {
    atHand = false;
    const doc = drawn();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const set = st().addSet({ x0: -500, y0: -50, x1: -10, y1: 50 });
    const step = st().addStep("check-structures", "meno", 0, 0);
    st().updateStep(step, { options: { parts: "keep", valence: "aside", electrons: "aside", radicals: "keep" } });
    st().connect({ set }, step);
    await st().runStep(step);
    const ran = st().steps.find((s) => s.id === step)!;
    const other = createWorkspaceDocument();
    const reopened = createEditorStore(other);
    connectStoreToDocument(reopened, other);
    reopened.getState().openWorkspace(readWorkspace(workspaceText(st()))!, true);
    const now = () => reopened.getState().steps.find((s) => s.id === step)!;
    expect(now()).toMatchObject({ kind: "check-structures", by: "meno", options: ran.options, ran: { ok: true, said: "3 of 3 kept", input: ran.ran!.input } });
    expect(inputKey(other.getState(), now(), "meno")).toBe(ran.ran!.input);
    await reopened.getState().runStep(step);
    expect(now().ran).toMatchObject({ ok: true, said: "3 of 3 kept", input: ran.ran!.input });
    expect(setMembers(other.getState(), resultOf(other.getState(), step, "out")!).structures).toHaveLength(3);
  });

  it("holding no options of its own - a template's - runs with those Settings, Calculations, keeps for its kind: Check structures, Stereoisomers", async () => {
    try {
      // (a radical kept, as Settings says, though the option's own default sets it aside)
      useAppSettings.setState((s) => ({ ...s, options: { [stepRole("check-structures", "meno")]: { radicals: "keep" } } }));
      const checked = await ran("check-structures", [], true, (atoms) => atoms.map((a) => (a.id === 203 ? { ...a, radical: "doublet" as const } : a)));
      expect(checked.step.options).toBeUndefined();
      expect(checked.step.ran).toMatchObject({ ok: true, said: "3 of 3 kept" });
      // (Stereoisomers asked with Settings' number at most, not the option's own)
      useAppSettings.setState((s) => ({ ...s, options: { [stepRole("stereoisomers", "meno")]: { most: 7 } } }));
      answer = () => ({ structures: [{ kept: true }, { kept: true }, { kept: true }] });
      await ran("stereoisomers", [], true);
      expect(stereoAsked[0].options).toMatchObject({ most: 7 });
    } finally {
      useAppSettings.setState((s) => ({ ...s, options: {} }));
    }
  });

  it("keeps what a step worked out of each structure on its record, beside what it had, saying what worked it out", async () => {
    answer = () => ({
      structures: [
        { as: "drawn", properties: { mw: { value: 46.069, unit: "g/mol", method: "average molecular weight" }, hbd: { value: 1, unit: "none" } } },
        { as: "drawn", properties: { mw: { value: 74.123, unit: "g/mol" } } },
        { aside: "Sketchkit cannot make sense of it", kind: "valence" },
      ],
    });
    const { step, out, rest } = await ran("descriptors", [NLL]);
    expect(step.ran).toMatchObject({ ok: true, said: "2 of 3 kept · 1 set aside (1: valence)" });
    const by = { plugin: "sketchkit", version: expect.any(String), program: expect.stringMatching(/^Sketchkit /) };
    expect(out!.records[0]).toEqual({
      from: ["seed-1"],
      properties: {
        ...NLL.properties,
        mw: { value: 46.069, unit: "g/mol", status: "computed", by: { ...by, method: "average molecular weight" } },
        hbd: { value: 1, unit: "none", status: "computed", by },
      },
    });
    expect(out!.records[1]).toEqual({ properties: { mw: { value: 74.123, unit: "g/mol", status: "computed", by } } });
    expect(rest!.records).toEqual([{ status: { aside: "Sketchkit cannot make sense of it" } }]);
    // (a value in a unit Meno does not know: none of it taken)
    answer = () => ({ structures: [{ as: "drawn", properties: { mw: { value: 1, unit: "Da" } } }, { as: "drawn" }, { as: "drawn" }] });
    expect((await ran("descriptors")).step.ran).toMatchObject({ ok: false, said: "It said nothing Meno can take" });
  });

  it("keeps none of what an earlier step said of a structure it keeps: not set aside any more, and its new values of it as it is", async () => {
    // (one Enumerate set aside, wired on; one whose record went stale with an edit; one plain)
    const aside: DrawnRecord = { properties: { number: { value: 2, unit: "none", status: "computed" } }, status: { aside: "Same as 1" } };
    const stale: DrawnRecord = { from: ["seed-1"], stale: "its properties were for the structure before the edit" };
    answer = () => ({ structures: [{ as: "drawn", properties: { mw: { value: 46.069, unit: "g/mol" } } }, { as: "drawn", properties: { mw: { value: 74.123, unit: "g/mol" } } }, { as: "drawn" }] });
    const described = await ran("descriptors", [aside, stale]);
    expect(described.out!.records.map((r) => [r?.status, r?.stale, Object.keys(r?.properties ?? {})])).toEqual([
      [undefined, undefined, ["number", "mw"]],
      // (the values it had before the edit still gone, and said so: not read as all it had)
      [undefined, TAKEN_AT_THE_EDIT, ["mw"]],
      [undefined, undefined, []],
    ]);
    // (no value worked out - an empty answer - is nothing new: still said stale as it was)
    answer = () => ({ structures: [{ as: "drawn", properties: {} }, { as: "drawn", properties: {} }, { as: "drawn" }] });
    expect((await ran("descriptors", [aside, stale])).out!.records[1]?.stale).toBe(stale.stale);
    // (kept with nothing worked out - Check structures: not set aside any more, and still said stale)
    const checked = await ran("check-structures", [aside, stale]);
    expect(checked.out!.records.map((r) => [r?.status, r?.stale])).toEqual([
      [undefined, undefined],
      [undefined, stale.stale],
      [undefined, undefined],
    ]);
  });

  it("gives a lone ion as drawn - a block of its own, never none, with no hydrogens a reader would add", async () => {
    // (methylammonium, a chloride and a sodium too far from one another to be a salt: each a structure of the set, each given as its block -
    //  a chloride before none, read as a structure with no atoms)
    const doc = createWorkspaceDocument();
    doc.edit("draw", (d) => ({
      ...d,
      model: {
        atoms: [
          { id: 1, el: "C", x: -400, y: 0, r: 0.9 },
          { id: 2, el: "N", x: -398.5, y: 0, r: 0.9, charge: 1 },
          { id: 3, el: "Cl", x: -300, y: 0, r: 0.9, charge: -1 },
          { id: 4, el: "Na", x: -200, y: 0, r: 0.9, charge: 1 },
        ],
        bonds: [{ id: 5, a: 1, b: 2, order: 1 }],
      },
      nextId: 100,
    }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const set = st().addSet({ x0: -500, y0: -50, x1: -10, y1: 50 });
    answer = (entries) => ({ structures: entries.map(() => ({ as: "drawn" })) });
    const step = st().addStep("descriptors", "sketchkit", 0, 0);
    st().connect({ set }, step);
    await st().runStep(step);
    expect(asked).toHaveLength(1);
    const blocks = asked[0].entries.map((e) => e.molblocks);
    expect(blocks.map((b) => b.length)).toEqual([1, 1, 1]);
    expect(blocks.flat().filter((b) => /V30 1 Cl \S+ \S+ 0 0 CHG=-1 VAL=-1\n/.test(b))).toHaveLength(1);
    expect(blocks.flat().filter((b) => /V30 1 Na \S+ \S+ 0 0 CHG=1 VAL=-1\n/.test(b))).toHaveLength(1);
    expect(st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true, said: "3 of 3 kept" });
    // (Meno's own count of each the same: nothing found in an ammonium or an ion)
    const check = st().addStep("check-structures", "meno", 0, 40);
    st().connect({ set }, check);
    await st().runStep(check);
    expect(st().steps.find((s) => s.id === check)!.ran).toMatchObject({ ok: true, said: "3 of 3 kept" });
  });

  it("takes in nothing where the plugin says nothing Meno can take, saying so", async () => {
    answer = () => ({ structures: [{ as: "drawn" }] });
    const { step, out } = await ran("descriptors");
    expect(step.ran).toMatchObject({ ok: false, said: "It said nothing Meno can take" });
    expect(out?.structures ?? []).toEqual([]);
  });
});

describe("what a plugin's step on structures drawn says", () => {
  it("reads each answer, or none at all where one is not one", () => {
    expect(readDrawnAnswers({ structures: [{ as: "drawn" }, { made: ["a"] }, { aside: " why ", kind: "radical" }, { aside: "no kind" }] }, 4)).toEqual([
      { as: "drawn" },
      { made: ["a"] },
      { aside: "why", kind: "radical" },
      { aside: "no kind", kind: "other" },
    ]);
    expect(readDrawnAnswers({ structures: [{ as: "drawn" }] }, 2)).toBe("It said nothing Meno can take");
    expect(readDrawnAnswers({ structures: [{ made: [] }] }, 1)).toBe("It said nothing Meno can take");
    expect(readDrawnAnswers({ structures: [{ made: Array(65).fill("b") }] }, 1)).toBe("It said nothing Meno can take");
    expect(readDrawnAnswers({ structures: [{ as: "kept" }] }, 1)).toBe("It said nothing Meno can take");
    // (values given with those made: each a value, a unit Meno knows and how - one that is not, none taken)
    const note = { value: "E/Z of 1 C=N not enumerated", unit: "none", method: "how" };
    expect(readDrawnAnswers({ structures: [{ made: ["a", "b"], properties: { stereo_not_enumerated: note } }] }, 1)).toEqual([{ made: ["a", "b"], properties: { stereo_not_enumerated: note } }]);
    expect(readDrawnAnswers({ structures: [{ made: ["a"], properties: { x: { value: 1, unit: "furlongs" } } }] }, 1)).toBe("It said nothing Meno can take");
    expect(readDrawnAnswers({ structures: [{ made: ["a"], properties: ["x"] }] }, 1)).toBe("It said nothing Meno can take");
    expect(readDrawnAnswers(null, 0)).toBe("It said nothing Meno can take");
  });

  it("says how many it kept, made and set aside - by kind, the most first", () => {
    expect(drawnSaid([{ as: "drawn" }, { as: "drawn" }])).toBe("2 of 2 kept");
    expect(drawnSaid([{ as: "drawn" }, { aside: "x", kind: "radical" }, { aside: "y", kind: "parts" }, { aside: "z", kind: "parts" }])).toBe("1 of 4 kept · 3 set aside (2: parts; 1: radical)");
    expect(drawnSaid([{ made: ["a", "b", "c", "d"] }, { as: "drawn" }, { aside: "x", kind: "too many" }])).toBe("3 in · 5 out · 4 made from 1 · 1 set aside (1: too many)");
  });
});
