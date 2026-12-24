/**
 * What a run of a step gave, kept with it and put back (workflow/runGave;
 * docs/WORKFLOWS.md, *Earlier runs*): every kind of step there is, with
 * something in each of its exits' sets, its runs carried by a copy of the
 * step alone, by the workspace's file, and by the runs after it - and what
 * the chemist changed in a result kept, whichever way another takes its place.
 * Read off the page here by what each set holds, never by the code tested.
 */
import { describe, expect, it } from "vitest";
import type { ChartValue } from "../../../../lib/chart";
import type { DiagramValue } from "../../../../lib/energyDiagram";
import { holdPicture } from "../../../../lib/picture/held";
import { dielsAlder, sn2 } from "../../../../lib/chem/reactionMap.fixtures";
import { readTable, type Table } from "../../../../lib/table";
import { addMolecule3d, createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { DrawnModel, ExitKept, Molecule3D, PictureKept, StepRunKept, WorkflowSet } from "../store/types";
import { centredAt, readRecord, recordText } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { leftOutList } from "../utils/readNotes";
import { keptNamedIn, readKept, readWorkspace, workspaceFile, workspaceText } from "../utils/workspace";
import { gaveOf } from "./earlierRuns";
import { drawnEntries, setMembers, setMolecules } from "./entries";
import { resultOf } from "./flow";
import { asideExit, exitsOf, inputsOf, isSetKind, KINDS, ONE_EXIT, type SetHolds, type SetKind, type StepKind } from "./kinds";
import { setRan } from "./model";
import { dropsOnRun, keepRun, placeResults, type RunWith } from "./run";
import { keptByExit, resultsByExit, type ByExit } from "./runGave";

const extentOf: RunWith["extentOf"] = () => ({ x0: -1, x1: 1, y0: -1, y1: 1 });

/** A PNG's signature, its header for `w` by `h`, and its end: what Meno takes to be a picture, `seed` making each its own. */
function png(w: number, h: number, seed = 0): Uint8Array {
  const be = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...be(w), ...be(h), 8, 6, 0, 0, 0, seed, 0, 0, 0, 0, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0]);
}

const water = (n: number, name: string): Omit<Molecule3D, "id" | "at"> => ({
  atoms: [
    { el: "O", x: n / 100, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
    { el: "H", x: -0.76, y: 0.59, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  name,
  energies: [-76 - n / 1000],
});
/** Methanol drawn, a property on its record. */
const methanol = (n: number): DrawnModel => ({
  atoms: [
    { id: 7, el: "C", charge: 0, r: 0, x: 3, y: 1 },
    { id: 9, el: "O", charge: 0, r: 0, x: 4.3, y: 1.75 },
  ],
  bonds: [{ id: 11, a: 7, b: 9, order: 1 }],
  record: { properties: { yield: { value: n, unit: "none", status: "computed" } } },
});
const table = (n: number): Table => ({ columns: [{ name: "entry", kind: "text" }, { name: "energy", kind: "number", unit: "Eh" }], rows: [["water", n], ["methanol", null]], unread: [], left: [] });
const chart = (n: number): ChartValue => ({ kind: "points", x: { name: "n", unit: "none" }, y: { name: "energy", unit: "Eh" }, points: [{ x: 1, y: n, row: 0, entry: "water" }], left: [{ count: 1, why: "no energy", rows: ["methanol"] }] });
const diagram = (n: number): DiagramValue => ({
  kind: "diagram",
  axis: { name: "\u0394G", unit: "kcal/mol" },
  reference: "R",
  levels: [
    { name: "R", value: 0, lowestOf: 1, lowest: { row: 0, entry: "r" } },
    { name: "TS", value: n, lowestOf: 2, lowest: { row: 1, entry: "ts", number: 1, imaginary: [-1500] } },
  ],
  links: [[0, 1]],
  left: [],
});
const pictures: PictureKept[] = await Promise.all(
  [1, 2].map(async (seed) => {
    const p = (await holdPicture(png(40 * seed, 30, seed)))!;
    return { name: `view ${seed}`, sha256: p.sha256, media: p.media, px: [p.width, p.height], w: 4 * seed, h: 3 };
  }),
);

/** Something for each kind of thing a set holds, the `n`th exit's told apart from the others' by `n`. */
const CONTENT: Record<SetHolds, (n: number, kind: StepKind) => ExitKept> = {
  molecules: (n) => ({ holds: "molecules", molecules: [water(n, `a${n}`), water(n + 1, `b${n}`)] }),
  conformers: (n) => ({ holds: "conformers", molecules: [{ ...water(n, `c${n}`), conformerSet: true, frames: [water(n + 5, "").atoms.flatMap((a) => [a.x, a.y, a.z])], energies: [-76, -75.9] }] }),
  structures: (n) => ({ holds: "structures", drawn: [methanol(n), methanol(n + 1)] }),
  table: (n) => ({ holds: "table", table: table(n) }),
  number: (n) => ({ holds: "number", number: { value: -1.5 * n, unit: "kcal/mol", by: { method: "sum" } } }),
  chart: (n, kind) => ({ holds: "chart", chart: kind === "energy-diagram" ? diagram(n) : chart(n) }),
  pictures: () => ({ holds: "pictures", pictures }),
};

/** What each kind of step gives, its first exit holding each kind of set it may; Conformers' that gives molecules with the structures drawn it could make no molecule of, too. */
const EVERY: [string, StepKind, ByExit][] = KINDS.flatMap(({ kind, gives, takes }) => {
  const came = (gives === "same" ? takes.filter(isSetKind) : [gives]) as SetHolds[];
  // (`same`: what came in - a table made of molecules, the molecules none could be made of beside it)
  const same = (first: SetHolds) => (isSetKind(first) ? first : takes.find(isSetKind)!);
  const of = (first: SetHolds, aside?: SetKind): ByExit =>
    exitsOf(kind).map((e, i) => [e.id, CONTENT[i === 0 ? first : e.id === asideExit(kind)?.id && aside ? aside : e.gives === "same" ? same(first) : (e.gives as SetHolds)](i + 1, kind)] as const);
  return [
    ...came.map((first) => [`${kind}, giving ${first}`, kind, of(first)] as [string, StepKind, ByExit]),
    ...(kind === "conformers" ? [[`${kind}, structures drawn in its Failed`, kind, of("conformers", "structures")] as [string, StepKind, ByExit]] : []),
  ];
});

/** What a set holds on its page, as told apart here. */
function lies(d: Pick<WorkspaceDocument, "model" | "molecules3d" | "sets" | "pictures">, set: WorkflowSet | undefined) {
  if (!set) return null;
  const on = setMembers(d, set);
  return {
    molecules: (set.collection ?? setMolecules(d, set)).map((m) => [m.name, m.atoms, m.frames, m.energies, !!m.conformerSet]),
    structures: [...drawnEntries(d.model, on.structures, on.records), ...(set.drawnCollection ?? []).map((drawn) => ({ drawn, record: drawn.record }))].map((e) => [e.drawn.atoms.map((a) => [a.el, +(a.x - e.drawn.atoms[0].x).toFixed(3), +(a.y - e.drawn.atoms[0].y).toFixed(3)]), e.drawn.bonds.map((b) => b.order), e.record?.properties]),
    table: set.table,
    chart: set.chart,
    number: set.number && [set.number.value, set.number.unit, set.number.by?.method],
    pictures: on.pictures.map((id) => d.pictures!.find((p) => p.id === id)!).map((p) => [p.name, p.sha256, p.px, p.w, p.h]),
  };
}
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  return { doc, store, st, exits: (step: number) => exitsOf(st().steps.find((s) => s.id === step)!.kind).map((e) => [e.id, lies(doc.getState(), resultOf(doc.getState(), step, e.id))]) };
}
type Page = ReturnType<typeof page>;
const SAID = { at: 1000, ok: true, input: "k", took: 2000 };
/** A page with a step of `kind` that ran, and gave these. */
function ran(kind: StepKind, given: ByExit) {
  const p = page();
  const step = p.st().addStep(kind, "meno", 0, 0);
  gives(p, step, given, "first");
  return { ...p, step };
}
/** The step run, giving `given`: what it did before kept as every run of a step keeps it. */
const gives = (p: Page, step: number, given: ByExit, said: string) =>
  p.doc.edit("run", (d) => {
    const s = d.steps!.find((x) => x.id === step)!;
    const kept = keepRun(d, s);
    return setRan(placeResults(kept, kept.steps!.find((x) => x.id === step)!, resultsByExit(s.kind, given)!, { extentOf }), step, { ...SAID, said, kind: s.kind });
  });
/** What a copy of the step alone - or with its result sets - takes, through the clipboard's text and back. */
function copied(p: Page, step: number, sets: readonly number[] = []) {
  p.store.setState({ selFlow: { sets: new Set(sets), steps: new Set([step]) } });
  return readRecord(recordText(partTaken(p.st())!.part))!;
}
const newest = (p: Page) => p.st().steps[p.st().steps.length - 1];
const runsOf = (p: Page, step: number) => (p.st().steps.find((s) => s.id === step)!.runs ?? []).map((r) => r.said);

describe("what a run of a step gave", () => {
  it("is of every kind of step there is, each exit of each holding something", () => {
    expect(new Set(EVERY.map(([, kind]) => kind)).size).toBe(KINDS.length);
    for (const [what, kind, given] of EVERY) {
      const p = ran(kind, given);
      for (const [exit, on] of p.exits(p.step)) expect(Object.values(on as object).some((v) => (Array.isArray(v) ? v.length : v)), `${what}: ${exit}`).toBe(true);
    }
  });

  it.each(EVERY)("is all there where a copy of the step alone is pasted and its run shown: %s", (_what, kind, given) => {
    const p = ran(kind, given);
    const there = page();
    there.st().pasteModel(copied(p, p.step));
    const pasted = newest(there);
    expect(pasted.ran).toBeUndefined();
    expect(pasted.runs!.map((r) => r.said)).toEqual(["first"]);
    there.st().showRun(pasted.id, 0);
    expect(there.exits(pasted.id)).toEqual(p.exits(p.step));
  });

  it.each(EVERY)("is all there where the step ran again since, and the workspace was saved and opened: %s", (_what, kind, given) => {
    const p = ran(kind, given);
    const was = p.exits(p.step);
    // (the run after it gives less: each exit's first thing gone, a table, a number or a chart gone whole)
    gives(p, p.step, given.map(([exit, k]) => [exit, "molecules" in k ? { ...k, molecules: k.molecules.slice(1) } : "drawn" in k ? { ...k, drawn: k.drawn.slice(1) } : "pictures" in k ? { ...k, pictures: k.pictures.slice(1) } : { holds: k.holds }] as [string, ExitKept]), "second");
    expect(p.exits(p.step)).not.toEqual(was);
    const again = page();
    again.st().openWorkspace(readWorkspace(workspaceText(p.st()))!, true);
    const step = again.st().steps[0].id;
    expect(runsOf(again, step)).toEqual(["first"]);
    again.st().showRun(step, 0);
    expect(again.exits(step)).toEqual(was);
    expect(runsOf(again, step)).toEqual(["second"]);
  });

  it("is said in words by what each thing is called: of a Repeat what left by Out, not the pass it ended on", () => {
    const said = (kind: StepKind, given: ByExit) => gaveOf({ ...SAID, said: "", kind, results: resultsByExit(kind, given) });
    const at = (kind: StepKind) => new Map(EVERY.filter(([, k]) => k === kind).map(([what, , given]) => [what.split("giving ")[1] ?? "drawn", given]));
    expect(said("chart", at("chart").get("chart")!)).toBe("1 chart");
    expect(said("energy-diagram", at("energy-diagram").get("chart")!)).toBe("1 chart");
    expect(said("render", at("render").get("pictures")!)).toBe("2 pictures");
    expect(said("number", at("number").get("number")!)).toBe("1 number");
    expect(said("restraints", at("restraints").get("table")!)).toBe("1 table and 2 molecules");
    expect(said("conformers", at("conformers").get("drawn")!)).toBe("2 conformers and 2 structures");
    expect(said("repeat", at("repeat").get("molecules")!)).toBe("2 molecules");
    expect(said("atom-map", [[ONE_EXIT, CONTENT.molecules(1, "atom-map")], ["changes", CONTENT.table(1, "atom-map")]])).toBe("2 molecules and 1 table");
  });

  it("is read as before from a file whose runs say only what their first exit and what they set aside gave", () => {
    const [, kind, given] = EVERY.find(([what]) => what === "duplicates, giving molecules")!;
    const kept = resultsByExit(kind, given)!;
    expect(Object.keys(kept).sort()).toEqual(["holds", "molecules", "rest"]);
    expect(keptByExit(kind, kept)).toEqual(given);
    const [, , drawn] = EVERY.find(([what]) => what === "duplicates, giving structures")!;
    expect(Object.keys(resultsByExit(kind, drawn)!).sort()).toEqual(["drawn", "holds", "molecules", "rest"]);
    expect(keptByExit(kind, resultsByExit(kind, drawn))).toEqual(drawn);
  });

  it("leaves out of a file, and of a paste, only what does not read or is not had here - counted on the run's row", () => {
    const p = ran("render", [[ONE_EXIT, { holds: "pictures", pictures: [...pictures, { ...pictures[0], name: "gone", sha256: "0".repeat(64) }] }]]);
    const there = page();
    there.st().pasteModel(copied(p, p.step));
    const [run] = newest(there).runs!;
    expect(run.results!.more![ONE_EXIT]).toEqual({ holds: "pictures", pictures, unread: 1 });
    // (a file's run with a table, a picture and an exit's kind of thing that do not read)
    gives(p, p.step, [[ONE_EXIT, { holds: "pictures", pictures: [] }]], "second");
    const json = JSON.parse(workspaceText(p.st()));
    const more = json.steps[0].runs[0].results.more;
    more[ONE_EXIT].pictures[0].px = "wide";
    more.other = { holds: "hologram" };
    more.sums = { holds: "table", table: 3 };
    const opened = readWorkspace(JSON.stringify(json))!;
    const read = opened.workflow!.steps[0].runs![0].results!.more!;
    // (what is on the run's own row is not said again where the file is opened)
    expect(opened.leftOut).toEqual({ table: 1, result: 1 });
    expect(leftOutList(opened.leftOut)).toContain("1 result of an earlier run");
    expect(read).toEqual({ [ONE_EXIT]: { holds: "pictures", pictures: [pictures[1], { ...pictures[0], name: "gone", sha256: "0".repeat(64) }], unread: 1 }, sums: { holds: "table" } });
  });
});

describe("the pictures an earlier run gave", () => {
  it("are kept in the workspace's file with those on the page, each once, and named with them where one is not to be had", async () => {
    const p = ran("render", [[ONE_EXIT, { holds: "pictures", pictures }]]);
    // (the run after it gives the second alone: the first is on no page)
    gives(p, p.step, [[ONE_EXIT, { holds: "pictures", pictures: [pictures[1]] }]], "second");
    expect(p.st().pictures.map((x) => x.name)).toEqual(["view 2"]);
    const file = await workspaceFile(p.st());
    expect(file.appended.map((a) => a.sha256).sort()).toEqual(pictures.map((x) => x.sha256).sort());
    expect(file.notKept).toEqual([]);
    const text = workspaceText(p.st());
    expect(new Set(keptNamedIn(text).map((k) => k.name))).toEqual(new Set(["view 1", "view 2"]));
    const lost = text.split(pictures[0].sha256).join("0".repeat(64));
    expect((await readKept(readWorkspace(lost)!)).missing).toEqual(["view 1"]);
  });
});

/** Four atoms' shifts, calculated and measured. */
const SHIFTS = readTable("atom,calc,measured\nC1,128.4,128.5\nC2,129.1,128.9\nC4,137.6,137.8\nC5,21.3,21.4\n")!;
/** Three waters in a set, each its own energy, as a program gives them. */
const waters = (p: Page) => {
  [-76.4, -76.38, -76.42].forEach((e, k) => p.doc.edit("water", (d) => addMolecule3d(d, { ...water(k, `w${k}`), title: `w${k}`, energies: [e], at: { x: 4 * k, y: 0 }, calc: { readers: ["meno"], program: "prog", method: "TB2" } })));
  return p.st().addSet({ x0: -2, y0: -2, x1: 10, y1: 2 });
};
/** Meno's own steps, each with what comes into it, and how it is set for its first run and its second. */
const REAL: [StepKind, (p: Page, step: number) => void, Record<string, string>, Record<string, string>][] = [
  ["chart", (p, step) => p.st().connect({ set: p.st().placeTable(SHIFTS, { x: 0, y: 0 }, "shifts.csv") }, step), { x: "measured", y: "calc" }, { x: "calc", y: "measured" }],
  ["energy-diagram", (p, step) => p.st().connect({ set: waters(p) }, step), { reference: "w0" }, { reference: "w1" }],
  ["number", () => {}, { what: "standard state" }, { what: "typed", value: "1.5", unit: "kJ/mol" }],
  ["filter", (p, step) => p.st().connect({ set: waters(p) }, step), { conditions: "name = w1" }, { conditions: "name = w2" }],
  [
    "atom-map",
    (p, step) => {
      const da = dielsAlder();
      const put = (m: { atoms: unknown; bonds: unknown }, x: number) => p.doc.edit("3D", (d) => addMolecule3d(d, { atoms: m.atoms, bonds: m.bonds, at: { x, y: 0 } } as never));
      put(da.reactants[0], 0);
      put(da.product, 400);
      put(sn2().product, 460);
      const [m, ref] = inputsOf("atom-map").map((i) => i.id);
      p.st().connect({ set: p.st().addSet({ x0: -90, y0: -90, x1: 90, y1: 90 }) }, step, ref);
      p.st().connect({ set: p.st().addSet({ x0: 310, y0: -90, x1: 550, y1: 90 }) }, step, m);
    },
    { moleculesAre: "each", referenceIs: "each", bonds: "change" },
    { moleculesAre: "together", referenceIs: "together", bonds: "change" },
  ],
];

describe("a step of Meno's own, run", () => {
  it.each(REAL)("%s: what it gave first is shown again after its second run, and where the step alone is cut and pasted", async (kind, wired, one, two) => {
    const p = page();
    const step = p.st().addStep(kind, "meno", 900, 0);
    wired(p, step);
    const run = async (options: Record<string, string>) => {
      p.st().updateStep(step, { options });
      await p.st().runStep(step);
      expect(p.st().steps.find((s) => s.id === step)!.ran).toMatchObject({ ok: true });
      return p.exits(step);
    };
    const was = await run(one);
    const now = await run(two);
    expect(now).not.toEqual(was);
    p.st().showRun(step, 0);
    expect(p.exits(step)).toEqual(was);
    const there = page();
    there.st().pasteModel(copied(p, step));
    const pasted = newest(there).id;
    there.st().showRun(pasted, 0);
    expect(there.exits(pasted)).toEqual(was);
    there.st().showRun(pasted, 0);
    expect(there.exits(pasted)).toEqual(now);
  });
});

describe("what the chemist changed in a result", () => {
  const renamed = (p: Page, set: WorkflowSet, name: string, k = 0) => {
    const id = setMembers(p.st(), set).molecules[k];
    p.doc.edit("name", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => (m.id === id ? { ...m, name } : m)) }));
  };
  /** What is changed by hand in what the first exit's set of a page holds, one of each kind of thing that can be. */
  const CHANGES: [string, StepKind, SetHolds, (p: Page, set: WorkflowSet) => void][] = [
    ["a molecule in 3D renamed", "optimise", "molecules", (p, set) => renamed(p, set, "mine")],
    ["a conformer taken away", "energy-window", "conformers", (p, set) => p.doc.edit("take away", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => (setMembers(d, set).molecules.includes(m.id) ? { ...m, frames: undefined, energies: [-76] } : m)) }))],
    ["an atom of a structure drawn made another", "duplicates", "structures", (p, set) => p.doc.edit("element", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === setMembers(d, set).structures[0][1] ? { ...a, el: "S" } : a)) } }))],
    ["an atom of a structure drawn moved", "duplicates", "structures", (p, set) => p.st().moveAtom(setMembers(p.st(), set).structures[0][1], 40, 40)],
    ["a picture made larger", "render", "pictures", (p, set) => p.doc.edit("size", (d) => ({ ...d, pictures: d.pictures!.map((x) => (x.id === setMembers(d, set).pictures[0] ? { ...x, w: x.w * 2, h: x.h * 2 } : x)) }))],
  ];
  const first = (kind: StepKind, holds: SetHolds): ByExit => exitsOf(kind).map((e, i) => [e.id, CONTENT[holds](i + 1, kind)] as const);
  /** How much lies on a page. */
  const things = (p: Page) => [p.st().model.atoms.length, p.st().molecules3d.length, p.st().pictures.length];
  const setOf = (p: Page, step: number) => resultOf(p.doc.getState(), step)!;
  /** The step and its result sets copied and pasted on the same page: the pasted step's id. */
  function pastedWhole(p: Page, step: number): number {
    // (clear of all there is: a set takes in what lies inside its frame)
    p.st().pasteModel(centredAt(copied(p, step, p.st().sets.filter((b) => b.made?.step === step).map((b) => b.id)), { x: 0, y: 500 * p.st().steps.length }));
    return newest(p).id;
  }

  it.each(CHANGES)("is kept as a run of its own where another takes its place, in a step pasted with its sets, by Show and by Run: %s", (_what, kind, holds, change) => {
    for (const by of ["Show", "Run"]) {
      const p = ran(kind, first(kind, holds));
      const step = pastedWhole(p, p.step);
      const given = p.exits(step);
      const lay = things(p);
      expect(given).toEqual(p.exits(p.step));
      change(p, setOf(p, step));
      const changed = p.exits(step);
      expect(changed).not.toEqual(given);
      if (by === "Show") p.st().showRun(step, 0);
      else gives(p, step, first(kind, holds), "second");
      expect(p.exits(step)).toEqual(given);
      // (in its place: nothing of what lay there left beside it)
      expect(things(p)).toEqual(lay);
      expect(runsOf(p, step)).toEqual(by === "Show" ? ["first \u00b7 changed since"] : ["first \u00b7 changed since", "first"]);
      p.st().showRun(step, 0);
      expect(p.exits(step)).toEqual(changed);
      // (and what it was copied from holds what it held)
      expect(p.exits(p.step)).toEqual(given);
    }
  });

  it.each(CHANGES)("is kept where the step's last run was refused, and it runs again: %s", (_what, kind, holds, change) => {
    const p = ran(kind, first(kind, holds));
    p.doc.edit("refused", (d) => setRan(keepRun(d, d.steps![0], false), p.step, { at: 3000, ok: false, said: "Nothing comes into it", input: "" }));
    change(p, setOf(p, p.step));
    const changed = p.exits(p.step);
    gives(p, p.step, first(kind, holds), "second");
    expect(runsOf(p, p.step)).toEqual(["first \u00b7 changed since", "first"]);
    p.st().showRun(p.step, 0);
    expect(p.exits(p.step)).toEqual(changed);
  });

  it("goes along with a copy of the step alone, made from the pasted one", () => {
    const p = ran("optimise", first("optimise", "molecules"));
    const step = pastedWhole(p, p.step);
    CHANGES[0][3](p, setOf(p, step));
    const changed = p.exits(step);
    const there = page();
    there.st().pasteModel(copied(p, step));
    const alone = newest(there);
    expect(alone.runs!.map((r) => r.said)).toEqual(["first \u00b7 changed since", "first"]);
    there.st().showRun(alone.id, 0);
    expect(there.exits(alone.id)).toEqual(changed);
  });

  it("is said once, however often another result takes its place", () => {
    const p = ran("optimise", first("optimise", "molecules"));
    const step = pastedWhole(p, p.step);
    CHANGES[0][3](p, setOf(p, step));
    const again = pastedWhole(p, step);
    CHANGES[0][3](p, setOf(p, again));
    renamed(p, setOf(p, again), "mine too", 1);
    p.st().showRun(again, 1);
    expect(runsOf(p, again)).toEqual(["first \u00b7 changed since", "first \u00b7 changed since"]);
  });

  it("is nothing where nothing was changed: a set moved with all that lies in it, a pasted set, a run shown and shown again", () => {
    for (const [, kind, given] of EVERY) {
      const p = ran(kind, given);
      const step = pastedWhole(p, p.step);
      for (const b of p.st().sets.filter((x) => x.made?.step === step)) p.st().moveSet(b.id, 30, -7);
      gives(p, step, given, "second");
      expect(runsOf(p, step), `${kind}: run`).toEqual(["first"]);
      const shown = pastedWhole(p, p.step);
      p.st().showRun(shown, 0);
      expect(runsOf(p, shown), `${kind}: shown`).toEqual([]);
    }
  }, 30000);

  it("is no reason to call a run changed whose results its file did not have", () => {
    const p = ran("chart", first("chart", "chart"));
    const bare: StepRunKept = { ...SAID, said: "as saved before", kind: "chart" };
    p.doc.edit("as an earlier version kept it", (d) => ({ ...d, steps: d.steps!.map((s) => ({ ...s, ran: undefined, runs: [bare] })) }));
    const was = p.exits(p.step);
    gives(p, p.step, [[ONE_EXIT, { holds: "chart", chart: chart(9) }]], "second");
    expect(runsOf(p, p.step)).toEqual(["as saved before", "as saved before"]);
    p.st().showRun(p.step, 0);
    expect(p.exits(p.step)).toEqual(was);
  });

  it("drops no run where it is kept: the step's menu says none is", () => {
    const p = ran("optimise", first("optimise", "molecules"));
    const step = pastedWhole(p, p.step);
    expect(dropsOnRun(p.st().steps.find((s) => s.id === step)!)).toEqual([]);
  });
});
