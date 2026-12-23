/**
 * A slide's step on a thing the page puts another in the place of (docs/PRESENTING.md, *Steps*): it is on the one that stands for it
 * now, in every edit that does so; and what nothing stands for leaves its steps, said once.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { useNotices } from "../../../notices";
import { PLUGINS } from "../../../../lib/calc/catalog";
import { useReaders } from "../../../../lib/calc/workers";
import { sha256Hex } from "../../../../lib/binary/sha256";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { wordsMadeLabel } from "../chem/wordsAsLabel";
import { addTexts, createWorkspaceDocument, joinMolecules3d, type WorkspaceDocument } from "../document";
import { shownAt, thingKeys, thingsNamed } from "../presenting/slideSteps";
import { joined } from "../utils/asConformers";
import { setMembers } from "../workflow/entries";
import { addStep, connect, setRan } from "../workflow/model";
import { placePictures } from "../workflow/renderStep";
import { placeResults, ranEmpty, showRun, keepRun, type RunResults, type RunWith } from "../workflow/run";
import type { DrawnModel, DrawnRecord, Molecule3D, SlideStep, Thing, ThingKind } from "./types";

const extentOf: RunWith["extentOf"] = () => ({ x0: -2, x1: 2, y0: -2, y1: 2 });
const W: RunWith = { extentOf, byOf: () => "meno", now: 1 };
const of = (thing: ThingKind) => (id: number): Thing => ({ thing, id });
const mol = of("molecule");
const pic = of("picture");

/** A molecule of these atoms in a row, each bonded to the next. */
const row = (els: string, name?: string): Omit<Molecule3D, "id" | "at"> => ({
  atoms: [...els].map((el, i) => ({ el, x: i, y: 0, z: 0 })),
  bonds: [...els].slice(1).map((_, i) => ({ a1: i, a2: i + 1, order: 1 as const })),
  ...(name ? { name } : {}),
});
/** A chain of these atoms drawn, numbered from 1 as a step gives it. */
const drawn = (els: string, record?: DrawnRecord): DrawnModel =>
  ({
    atoms: [...els].map((el, i) => ({ id: i + 1, el, x: 1.5 * i, y: i % 2, r: 0.3 })),
    bonds: [...els].slice(1).map((_, i) => ({ id: els.length + 1 + i, a: i + 1, b: i + 2, order: 1 as const })),
    ...(record ? { record } : {}),
  }) as DrawnModel;
const molecules = (ms: readonly Omit<Molecule3D, "id" | "at">[], rest: readonly Omit<Molecule3D, "id" | "at">[] = []) => ({ molecules: [...ms], rest: [...rest], holds: "molecules" }) as unknown as RunResults;
const structures = (ms: readonly DrawnModel[], rest: readonly DrawnModel[] = []) => ({ molecules: [], rest: [], holds: "structures", drawn: { made: [...ms], rest: [...rest] } }) as unknown as RunResults;

/** A page with one slide over all of it, and `more`. */
function editor(more: Partial<WorkspaceDocument> = {}) {
  const doc = createWorkspaceDocument(undefined, undefined, undefined, () => extentOf);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("page", (d) => ({ ...d, slides: [{ id: 1, x: 0, y: 0, w: 4000, h: 2000 }], nextSlideId: 2, nextId: 1000, ...more }));
  const state = () => store.getState();
  /** The slide's steps, put as the workspace keeps them. */
  const put = (...ss: Partial<SlideStep>[]) =>
    doc.edit("steps", (d) => ({ ...d, slides: d.slides!.map((s) => ({ ...s, steps: ss.map((x, k) => ({ id: k + 1, motion: "in" as const, things: [], start: "click" as const, seconds: 0.5, ...x })) })) }));
  const named = () => (state().slides[0].steps ?? []).map((s) => thingsNamed(s));
  return { doc, state, put, named };
}
type Editor = ReturnType<typeof editor>;

/** What the page says of steps lost, each time it says it. */
let said: string[] = [];
let stop = () => {};
beforeEach(() => {
  said = [];
  stop = useNotices.subscribe((s, was) => said.push(...s.notices.filter((n) => n.id === "slide-steps-lost" && !was.notices.includes(n)).map((n) => n.text)));
});
afterEach(() => {
  stop();
  useNotices.setState({ notices: [] });
});
const ONE = "A step on a slide showed something that is no longer on the page, and nothing has taken its place. Undo brings it back.";

/** What every such edit keeps: one undo gives the steps back as they were, a redo as the edit left them, nothing said at either. */
function andBack(e: Editor, was: Thing[][], now: Thing[][]) {
  const n = said.length;
  expect(e.named()).toEqual(now);
  e.doc.undo();
  expect(e.named()).toEqual(was);
  e.doc.redo();
  expect(e.named()).toEqual(now);
  expect(said.length).toBe(n);
}

describe("a step on a thing made again", () => {
  it("is on the molecule in 3D made in its place - on each stereoisomer, where several are", () => {
    const e = editor();
    e.doc.edit("made", (d) => ({ ...d, molecules3d: [{ ...row("CO"), id: 1, at: { x: 0, y: 0 } }, { ...row("CN"), id: 2, at: { x: 9, y: 0 } }], nextMolecule3dId: 3 }));
    const steps: Thing[][] = [[mol(1), mol(2)], [mol(1)]];
    e.put({ things: steps[0] }, { things: steps[1], motion: "out" });
    const rising = (m: Omit<Molecule3D, "id" | "at">) => ({ m: { ...m, at: { x: 0, y: 0 } }, turn: [1, 0, 0, 0] as never, from: [] as never, flat: [] as never });
    const [one] = e.state().riseMolecules3d([rising(row("CO"))], [1]);
    andBack(e, steps, [[mol(one), mol(2)], [mol(one)]]);
    const [a, b] = e.state().riseMolecules3d([rising(row("CO")), rising(row("CO"))], [one]);
    andBack(e, [[mol(one), mol(2)], [mol(one)]], [[mol(a), mol(b), mol(2)], [mol(a), mol(b)]]);
    expect(said).toEqual([]);
  });

  it("is on what two molecules joined as conformers became, once - and a morph between the two goes, said", () => {
    const e = editor();
    e.doc.edit("made", (d) => ({ ...d, molecules3d: [1, 2, 3].map((id) => ({ ...row("CO"), id, at: { x: 9 * id, y: 0 } })), nextMolecule3dId: 4 }));
    const steps: Thing[][] = [[mol(2)], [mol(1), mol(2), mol(3)], [mol(1), mol(2)]];
    e.put({ things: steps[0] }, { things: steps[1] }, { things: [mol(1)], motion: "morph", into: mol(2) });
    e.doc.edit("join as conformers", (d) => joinMolecules3d(d, [1, 2], joined));
    andBack(e, steps, [[mol(1)], [mol(1), mol(3)]]);
    expect(said).toEqual([ONE]);
  });

  it("is on the ring put in the place of one of another size", () => {
    const e = editor();
    e.state().putHaworth({ x: 0, y: 0 });
    const first = e.state().model.atoms.map((a) => a.id);
    e.put({ things: [{ structure: first[2] }] });
    e.state().putHaworth({ x: 0, y: 0 });
    const now = e.state().model.atoms.map((a) => a.id);
    expect(now.some((id) => first.includes(id))).toBe(false);
    andBack(e, [[{ structure: first[2] }]], [[{ structure: now[0] }]]);
    expect(said).toEqual([]);
  });

  it("is on the atom its words were made", () => {
    const e = editor({ captions: [{ id: 4, x: 3, y: 3, text: "OMe" }] as never, nextCaptionId: 5 });
    e.put({ things: [of("caption")(4)] });
    e.doc.edit("make atom label", (d) => wordsMadeLabel(d, 4));
    andBack(e, [[of("caption")(4)]], [[{ structure: e.state().model.atoms[0].id }]]);
    expect(said).toEqual([]);
  });

  it("is on the structure as rewritten, all its atoms new - on each part of it", () => {
    const e = editor();
    e.doc.edit("draw", (d) => ({ ...d, model: { atoms: drawn("CCO").atoms, bonds: drawn("CCO").bonds } }));
    e.put({ things: [{ structure: 2 }] });
    const at = (id: number, x: number) => ({ id, el: "N", x, y: 0, r: 0.3 });
    e.state().rewriteStructure({ was: [1, 2, 3], atoms: [at(1001, 0), at(1002, 1.5), at(1003, 9)], bonds: [{ id: 1004, a: 1001, b: 1002, order: 1 }], nextId: 1005 });
    andBack(e, [[{ structure: 2 }]], [[{ structure: 1001 }, { structure: 1003 }]]);
    // (an atom kept: the same structure still, its step not on the piece that is new)
    e.state().rewriteStructure({ was: [1001, 1002], atoms: [at(1002, 0), at(1005, 9)], bonds: [], nextId: 1006 });
    expect(e.named()).toEqual([[{ structure: 1002 }, { structure: 1003 }]]);
    expect(said).toEqual([]);
  });

  it("is on a text that could not be read, once its words are had again", () => {
    const words = "A page of notes.\n";
    const e = editor({ textsLost: [{ id: 7, name: "notes.txt", sha256: sha256Hex(new TextEncoder().encode(words)), at: { x: 0, y: 0 } }] as never, nextTextId: 8 });
    e.put({ things: [of("text")(7)] });
    e.doc.edit("add text", (d) => addTexts(d, [{ name: "notes.txt", text: words, at: { x: 0, y: 0 } }] as never).doc);
    andBack(e, [[of("text")(7)]], [[of("text")(8)]]);
    expect(said).toEqual([]);
  });

  it("goes with the drawing a file's takes the place of, said; what stays on the page keeps its own", () => {
    const e = editor({ pictures: [{ id: 1, name: "p.png", sha256: "a".repeat(64), media: "image/png", px: [1, 1], x: 0, y: 0, w: 2, h: 2 }], cycles: [{ id: 1, x: 0, y: 0, r: 3 }] as never });
    e.doc.edit("draw", (d) => ({ ...d, model: { atoms: drawn("CCO").atoms, bonds: drawn("CCO").bonds } }));
    const steps: Thing[][] = [[{ structure: 1 }], [{ structure: 1 }, pic(1)], [of("cycle")(1)]];
    e.put(...steps.map((things) => ({ things })));
    e.state().replaceModel(drawn("NN"));
    andBack(e, steps, [[pic(1)], [of("cycle")(1)]]);
    expect(said).toEqual(["2 steps on slides showed things that are no longer on the page, and nothing has taken their place. Undo brings them back."]);
  });
});

/** A page with a step (id 1) of `kind` that has given `first`, and a slide's step on each result of its sets, in their order. */
function ran(first: RunResults, kind: "filter" | "conformers" = "filter") {
  const e = editor();
  e.doc.edit("add step", (d) => addStep(d, kind, 0, 0));
  let now = 0;
  /** The step run, giving `r`: one edit, as a run makes it. */
  const run = (r: RunResults) => e.doc.edit("run step", (d) => setRan(placeResults(keepRun(d, d.steps![0]), d.steps![0], r, W), 1, { at: ++now, ok: true, said: "", input: `${now}`, kind }));
  run(first);
  /** What its sets hold, as a step names it: in order, the first exit's before the second's. */
  const gave = (): Thing[] => (e.state().sets ?? []).filter((b) => b.made).flatMap((b) => {
    const own = setMembers(e.doc.getState(), b);
    return [...own.structures.map((s) => ({ structure: s[0] })), ...own.molecules.map(mol), ...own.pictures.map(pic)];
  });
  const was = gave().map((t) => [t]);
  e.put(...was.map((things) => ({ things })));
  return { ...e, run, gave, was };
}

describe("a step on what a workflow's step gave", () => {
  it("is on the same molecule given again: by its atoms and name, wherever among the results it now is, and out of either exit", () => {
    const e = ran(molecules([row("CO", "a"), row("CO", "b"), row("CN", "c")]));
    e.run(molecules([row("CN", "c"), row("CO", "b")], [row("CO", "a")]));
    const [c, b, a] = e.gave();
    andBack(e, e.was, [[a], [b], [c]]);
    expect(said).toEqual([]);
  });

  it("is on the same structure drawn: by its lasting id, else by what it is", () => {
    const e = ran(structures([drawn("CCO", { id: "x" }), drawn("CCN"), drawn("CCS")]));
    const undone = JSON.stringify(e.named());
    e.run(structures([drawn("CCS"), drawn("CCF"), drawn("CCN"), drawn("CCO", { id: "x" })]));
    const [s, , n, o] = e.gave();
    andBack(e, JSON.parse(undone), [[o], [n], [s]]);
    expect(said).toEqual([]);
  });

  it("two of one compound: the first on the first, the second on the second", () => {
    const e = ran(molecules([row("CO"), row("CO")]));
    e.run(molecules([row("CO"), row("CO"), row("CO")]));
    const [first, second] = e.gave();
    andBack(e, e.was, [[first], [second]]);
  });

  it("one given stands for one alone: of two alike, one comes again - the other's step goes, said", () => {
    const e = ran(molecules([row("CO", "a"), row("CO", "b")]));
    e.run(molecules([row("CO", "a")]));
    andBack(e, e.was, [[e.gave()[0]]]);
    expect(said).toEqual([ONE]);
  });

  it("is on the one at its place, where as many came as before and it is of another compound: its input corrected", () => {
    const e = ran(molecules([row("CO", "a"), row("CN", "b")]));
    e.run(molecules([row("CS", "a"), row("CN", "b")]));
    andBack(e, e.was, e.gave().map((t) => [t]));
    expect(said).toEqual([]);
  });

  it("goes where nothing given stands for it, said once; and nothing is said where the chemist takes a result away", () => {
    const e = ran(molecules([row("CO", "a"), row("CN", "b"), row("CS", "c")]));
    e.run(molecules([row("CN", "b")]));
    andBack(e, e.was, [[e.gave()[0]]]);
    expect(said).toEqual(["2 steps on slides showed things that are no longer on the page, and nothing has taken their place. Undo brings them back."]);
    e.state().removeMolecule3d((e.gave()[0] as { id: number }).id);
    expect(e.named()).toEqual([]);
    expect(said.length).toBe(1);
  });

  it("a step on several results holds those that stand for them, and what nothing stands for is said", () => {
    const e = ran(molecules([row("CO", "a"), row("CN", "b"), row("CS", "c")]));
    const all = e.was.flat();
    e.put({ things: all });
    e.run(molecules([row("CS", "c"), row("CO", "a")]));
    const [c, a] = e.gave();
    andBack(e, [all], [[a, c]]);
    expect(said).toEqual([ONE]);
  });

  it("goes, said, where the step gave nothing", () => {
    const e = ran(molecules([row("CO")]));
    e.doc.edit("run step", (d) => ranEmpty(d, 1, "Nothing comes into it", "k", W));
    andBack(e, e.was, []);
    expect(said).toEqual([ONE]);
  });

  it("is on the results of the run shown again", () => {
    const e = ran(molecules([row("CO", "a"), row("CN", "b")]));
    e.run(molecules([row("CN", "b"), row("CO", "a")]));
    const was = e.named();
    e.doc.edit("show run", (d) => showRun(d, 1, 0, W));
    const [a, b] = e.gave();
    andBack(e, was, [[a], [b]]);
    expect(e.was).not.toEqual([[a], [b]]);
    expect(said).toEqual([]);
  });

  it("goes, said, where a step after it takes its results off the page", () => {
    const e = ran(molecules([row("CO")]));
    const out = e.state().sets.find((b) => b.made?.exit === "out" || b.made)!.id;
    e.doc.edit("add step", (d) => addStep(d, "filter", 90, 0));
    const next = e.state().steps.find((s) => s.id !== 1)!.id;
    e.doc.edit("connect", (d) => connect(d, { set: out }, next));
    expect(e.state().molecules3d).toEqual([]);
    andBack(e, e.was, []);
    expect(said).toEqual([ONE]);
  });

  it("is on the picture of the same entry, rendered again", () => {
    const e = editor();
    e.doc.edit("add step", (d) => addStep(d, "render", 0, 0));
    let k = 0;
    const render = (n: number) =>
      e.doc.edit("render picture", (d) => setRan(placePictures(d, d.steps![0], Array.from({ length: n }, (_, i) => ({ picture: { name: `Render 1.${i + 1}.png`, sha256: `${++k}`.padStart(64, "0"), media: "image/png" as const, px: [4, 4] as [number, number] }, size: [4, 4] as const }))), 1, { at: k, ok: true, said: "", input: "", kind: "render" }));
    render(2);
    const was: Thing[][] = [[pic(1)], [pic(2)]];
    e.put(...was.map((things) => ({ things })));
    render(3);
    andBack(e, was, [[pic(3)], [pic(4)]]);
    render(1);
    andBack(e, [[pic(3)], [pic(4)]], [[pic(6)]]);
    expect(said).toEqual([ONE]);
  });

  it("a talk brings the result given again at the click that brought the one before", () => {
    const e = ran(molecules([row("CO", "a"), row("CN", "b")]));
    e.run(molecules([row("CO", "a"), row("CN", "b")]));
    const [a, b] = e.gave();
    const keyOf = thingKeys(e.state().model);
    const steps = e.state().slides[0].steps!;
    expect([0, 1, 2].map((click) => [a, b].map((t) => shownAt(steps, click, keyOf).get(keyOf(t))))).toEqual([[false, false], [true, false], [true, true]]);
  });
});

describe("Enumerate, run again from its card", () => {
  beforeAll(() => useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} }));

  it("keeps each step on its structure: nothing changed, more substituents, and one fewer - that one's step gone, said", async () => {
    vi.useRealTimers();
    const e = editor();
    const core = drawnFromSmiles("*Oc1ccc(*)cc1");
    let r = 0;
    e.doc.edit("draw", (d) => ({ ...d, model: { ...core, atoms: core.atoms.map((a) => (a.el === "*" ? { ...a, el: "R#", rgroups: [++r] } : a)) } }) as never);
    const set = e.state().addSet({ x0: -50, y0: -50, x1: 50, y1: 50 });
    const step = e.state().addStep("enumerate", "meno", 80, 0);
    const lists = (x: string) => e.state().updateStep(step, { options: { lists: x } } as never);
    const made = () => setMembers(e.doc.getState(), e.state().sets.find((b) => b.made?.step === step && b.made.exit === "out")!).structures;
    /** What a structure is, whatever its ids: its atoms' elements. */
    const is = (ids: readonly number[]) => ids.map((id) => e.state().model.atoms.find((a) => a.id === id)!.el).sort().join("");
    const shown = () => e.named().map(([t]) => is(made().find((s) => s.includes((t as { structure: number }).structure))!));
    lists("R1: *C\n*CC\nR2: F\nCl");
    e.state().connect({ set }, step);
    await e.state().runStep(step);
    expect(made().length).toBe(4);
    const compounds = made().map(is);
    e.put(...made().map((s) => ({ things: [{ structure: s[0] }] })));
    const first = e.named();
    await e.state().runStep(step);
    expect(e.named()).not.toEqual(first);
    expect(shown()).toEqual(compounds);
    lists("R1: *C\n*CC\nR2: F\nBr\nCl");
    await e.state().runStep(step);
    expect(made().length).toBe(6);
    expect(shown()).toEqual(compounds);
    expect(said).toEqual([]);
    lists("R1: *C\nR2: F\nCl");
    await e.state().runStep(step);
    expect(made().length).toBe(2);
    expect(shown()).toEqual(compounds.slice(0, 2));
    expect(said.length).toBe(1);
  }, 60000);
});
