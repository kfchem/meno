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
import { rememberOutput } from "../../../../lib/calc/asks";
import { readMenoFile } from "../../../../lib/doc/menoFile";
import { addMolecule3d, createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { DrawnModel, ExitKept, Molecule3D, PictureKept, StepRunKept, WorkflowSet } from "../store/types";
import { centredAt, readRecord, recordText } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { leftOutList } from "../utils/readNotes";
import { keptNamedIn, readKept, readWorkspace, workspaceFile, workspaceText } from "../utils/workspace";
import { cardState } from "./cardState";
import { gaveOf, resultsFrom } from "./earlierRuns";
import { drawnEntries, setMembers, setMolecules } from "./entries";
import { resultOf } from "./flow";
import { asideExit, exitsOf, inputsOf, isSetKind, KINDS, ONE_EXIT, type SetHolds, type SetKind, type StepKind } from "./kinds";
import { setRan } from "./model";
import { partsOf, procedureParts } from "./parts";
import { firstSeen, keepRun, placeResults, showRun, type RunWith } from "./run";
import { dropsOnRun } from "./setsLaid";
import { keptByExit, resultsByExit, runHolds, type ByExit } from "./runGave";
import { runRows } from "./runRows";
import { readWorkflow } from "./saved";
import "../../../../testing/runsThere";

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
  }, 30_000);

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

  it("is each exit's own, once, as it came: every kind of step", () => {
    for (const [what, kind, given] of EVERY) expect(keptByExit(kind, resultsByExit(kind, given)), what).toEqual(given);
    // (what it set aside of another kind than its first exit's)
    const apart: ByExit = [[ONE_EXIT, CONTENT.molecules(1, "rank")], ["rest", CONTENT.conformers(2, "rank")]];
    expect(keptByExit("rank", resultsByExit("rank", apart))).toEqual(apart);
  });

  it("is seen, each molecule of every exit, as one is first seen, where the run is shown of a step nothing comes into", () => {
    let seen = 0;
    for (const [what, kind, given] of EVERY) {
      const there = page();
      there.st().pasteModel(copied(ran(kind, given), 1));
      there.st().showRun(newest(there).id, 0);
      for (const m of there.st().molecules3d) {
        expect(there.st().turns3d[m.id], `${what}: ${m.name}`).toEqual(firstSeen(m));
        seen += firstSeen(m) ? 1 : 0;
      }
    }
    expect(seen).toBeGreaterThan(100);
  }, 30_000);

  it("is given room exit by exit, each molecule as it will be turned", () => {
    const p = page();
    p.st().addStep("rank", "meno", 0, 0);
    const turns = [1, 2, 3, 4].map((k) => [k / 10, 0, 0, 1] as const);
    const asked: [string | undefined, number | undefined][] = [];
    const given = resultsByExit("rank", [[ONE_EXIT, CONTENT.molecules(1, "rank")], ["rest", CONTENT.molecules(2, "rank")]])!;
    placeResults(p.doc.getState(), p.st().steps[0], given, { extentOf: (m, turn) => (asked.push([m.name, turn?.[0]]), extentOf(m, turn)) }, turns as never);
    expect(asked).toEqual([["a1", 0.1], ["b1", 0.2], ["a2", 0.3], ["b2", 0.4]]);
  });

  it("leaves nothing of the run before in an exit that gave nothing, whatever that is", () => {
    for (const [, kind, given] of EVERY) {
      const p = ran(kind, given);
      gives(p, p.step, given.map(([exit, k]) => [exit, "molecules" in k ? { ...k, molecules: [] } : "drawn" in k ? { ...k, drawn: [] } : "pictures" in k ? { ...k, pictures: [] } : ({ holds: k.holds } as ExitKept)]), "second");
      for (const [exit, on] of p.exits(p.step)) expect(Object.values(on as object).some((v) => (Array.isArray(v) ? v.length : v)), `${kind}: ${exit}`).toBe(false);
      expect(p.st().molecules3d.length + p.st().model.atoms.length + p.st().pictures.length, kind).toBe(0);
    }
  }, 30_000);

  it("says which atoms on the page its step put there where the step is copied along - not of a set copied alone, nor in a procedure", () => {
    const p = ran("duplicates", EVERY.find(([what]) => what === "duplicates, giving structures")![2]);
    const d = p.doc.getState();
    const [sets, steps] = [new Set(d.sets!.map((b) => b.id)), new Set([p.step])];
    expect(d.sets!.map((b) => b.put!.length)).toEqual([4, 4]);
    expect(partsOf(d, sets, steps).sets.map((b) => b.put)).toEqual(d.sets!.map((b) => b.put));
    expect(partsOf(d, sets, new Set()).sets.map((b) => b.put)).toEqual([undefined, undefined]);
    expect(procedureParts(d, { sets, steps }).sets.map((b) => b.put)).toEqual([undefined, undefined]);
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
    // (one word for what lies in 3D, the first exit's: a molecule of two conformers one molecule, or two conformers)
    expect(said("rank", [[ONE_EXIT, CONTENT.molecules(1, "rank")], ["rest", CONTENT.conformers(1, "rank")]])).toBe("3 molecules");
    expect(said("rank", [[ONE_EXIT, CONTENT.conformers(1, "rank")], ["rest", CONTENT.molecules(1, "rank")]])).toBe("4 conformers");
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
    expect(runRows(newest(there)).map((r) => r.said)).toEqual(["first \u00b7 1 not read"]);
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

describe("the output an earlier run's molecules were read from", () => {
  it("is kept in the workspace's file with those of the page's, said to be nowhere else, and named among what the file keeps", async () => {
    const [first, second, orbitals] = [await rememberOutput("first.out", "the first run's output", "quanta", "/data/first.out"), await rememberOutput("second.out", "the second run's output", "quanta", "/data/second.out"), await rememberOutput("first.molden", "the first run's orbitals", "wavefunction")];
    const read = (n: number, source: object, wavefunction?: object) => ({ ...water(n, `w${n}`), calc: { readers: ["manyread"], source, ...(wavefunction ? { wavefunction } : {}) } as never });
    const [made, aside] = exitsOf("optimise").map((x) => x.id);
    const p = ran("optimise", [[made, { holds: "molecules", molecules: [read(1, first, orbitals)] }], [aside, { holds: "molecules", molecules: [] }]]);
    gives(p, p.step, [[made, { holds: "molecules", molecules: [read(2, second)] }], [aside, { holds: "molecules", molecules: [] }]], "second");
    expect(p.st().molecules3d.map((m) => m.name)).toEqual(["w2"]);
    const file = await workspaceFile(p.st());
    const names = ["first.molden", "first.out", "second.out"];
    expect([file.appended.map((a) => a.name).sort(), file.notKept]).toEqual([names, []]);
    const text = readMenoFile(file.bytes).workspace;
    expect(text).not.toContain("/data/");
    expect([...new Set(keptNamedIn(text).map((k) => k.name))].sort()).toEqual(names);
    expect(readWorkspace(text)!.workflow!.steps[0].runs![0].results!.molecules[0].calc!.source).toEqual({ name: "first.out", sha256: first.sha256, kind: "quanta" });
  });
});

describe("an earlier run whose results its file did not have", () => {
  it("shown again leaves the newer chart where it is, its card saying whose it is; gone back to, that run has its chart", () => {
    const p = ran("chart", [[ONE_EXIT, { holds: "chart", chart: chart(4) }]]);
    gives(p, p.step, [[ONE_EXIT, { holds: "chart", chart: chart(7) }]], "second");
    // (as a file from before a run kept its chart: its words alone)
    p.doc.amend((d) => ({ ...d, steps: (d.steps ?? []).map((s) => ({ ...s, runs: (s.runs ?? []).map(({ results: _r, ...r }) => r) })) }));
    const chartNow = () => p.st().sets.find((b) => b.made)!.chart;
    p.doc.edit("show run", (d) => showRun(d, p.step, 0, { extentOf }));
    expect([chartNow(), newest(p).ran!.said, newest(p).ran!.nothing]).toEqual([chart(7), "first", true]);
    const from = resultsFrom(p.doc.getState(), newest(p));
    expect(from).toMatch(/^results from /);
    expect(cardState("done", newest(p).ran!.said, undefined, 0, undefined, from).text).toBe(`first \u00b7 ${from}`);
    p.doc.edit("show run", (d) => showRun(d, p.step, 0, { extentOf }));
    expect([chartNow(), newest(p).ran!.said, newest(p).ran!.nothing, newest(p).runs!.map((r) => r.said)]).toEqual([chart(7), "second", undefined, ["first"]]);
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

  it("is not where a set's molecules are tied to a copy of their drawing, a number is by a copy of its step, or an exit holds nothing", () => {
    const tied = (n: number): ExitKept => ({ holds: "molecules", molecules: [{ ...water(1, "w"), drawnFrom: [n, null, null], drawnAs: `O${n}` }] });
    const by = (step: string): ExitKept => ({ holds: "number", number: { value: 2, unit: "kcal/mol", by: { method: "sum", step } } });
    const run = (kind: StepKind, given: ByExit) => ({ results: resultsByExit(kind, given) });
    expect(runHolds(run("optimise", [[ONE_EXIT, tied(4)]]), "optimise", [[ONE_EXIT, tied(90)]])).toBe(true);
    expect(runHolds(run("number", [[ONE_EXIT, by("2")]]), "number", [[ONE_EXIT, by("31")]])).toBe(true);
    expect(runHolds(run("number", [[ONE_EXIT, by("2")]]), "number", [[ONE_EXIT, { holds: "number", number: { value: 3, unit: "kcal/mol", by: { method: "sum", step: "2" } } }]])).toBe(false);
    expect(runHolds(run("atom-map", [[ONE_EXIT, tied(4)]]), "atom-map", [[ONE_EXIT, tied(4)], ["changes", { holds: "table" }]])).toBe(true);
    expect(runHolds(run("atom-map", [[ONE_EXIT, tied(4)]]), "atom-map", [[ONE_EXIT, tied(4)], ["changes", CONTENT.table(1, "atom-map")]])).toBe(false);
  });

  it("is kept once the step runs, not where its run is refused", () => {
    const p = ran("optimise", first("optimise", "molecules"));
    const step = pastedWhole(p, p.step);
    CHANGES[0][3](p, setOf(p, step));
    const changed = p.exits(step);
    p.doc.edit("refused", (d) => setRan(keepRun(d, d.steps!.find((s) => s.id === step)!, false), step, { at: 3000, ok: false, said: "Nothing comes into it", input: "" }));
    expect([runsOf(p, step), p.exits(step)]).toEqual([["first"], changed]);
    gives(p, step, first("optimise", "molecules"), "second");
    expect(runsOf(p, step)).toEqual(["first \u00b7 changed since", "first"]);
  });

  it("is kept with what the step's other exits gave, where a set of theirs was not copied, or not kept by its file", () => {
    const given = first("rank", "molecules");
    const rest = (p: Page, step: number) => resultOf(p.doc.getState(), step, "rest")!;
    const both = (p: Page, step: number) => p.exits(step).map(([, on]) => (on as { molecules: unknown[][] }).molecules.map((m) => m[0]));
    // (the set of what it set aside copied with the step, and not the one of what it ranked)
    const p = ran("rank", given);
    p.st().pasteModel(centredAt(copied(p, p.step, [rest(p, p.step).id]), { x: 0, y: 500 }));
    const step = newest(p).id;
    expect(both(p, step)).toEqual([[], ["a2", "b2"]]);
    renamed(p, rest(p, step), "mine");
    p.st().showRun(step, 0);
    expect(both(p, step)).toEqual([["a1", "b1"], ["a2", "b2"]]);
    // (the run kept says what both gave, not only what lies on the page of it)
    const [kept] = p.st().steps.find((s) => s.id === step)!.runs!;
    expect(keptByExit("rank", kept.results).map(([exit, k]) => [exit, "molecules" in k && k.molecules.map((m) => m.name)])).toEqual([[ONE_EXIT, ["a1", "b1"]], ["rest", ["mine", "b2"]]]);
    p.st().showRun(step, 0);
    expect(both(p, step)).toEqual([["a1", "b1"], ["mine", "b2"]]);
    // (a set too large for its file, opened from it: it says how many it held, and shows none - its step refused since)
    const q = ran("rank", given);
    const [out] = [setOf(q, q.step)];
    q.doc.edit("opened", (d) => ({
      ...setRan(keepRun(d, d.steps![0], false), q.step, { at: 3000, ok: false, said: "Nothing comes into it", input: "" }),
      molecules3d: d.molecules3d!.filter((m) => !setMembers(d, out).molecules.includes(m.id)),
      sets: d.sets!.map((b) => (b.id === out.id ? { ...b, members: [], notKept: { count: 2, hash: "x" } } : b)),
    }));
    renamed(q, rest(q, q.step), "mine");
    gives(q, q.step, given, "second");
    expect(runsOf(q, q.step)).toEqual(["first \u00b7 changed since", "first"]);
    q.st().showRun(q.step, 0);
    expect(both(q, q.step)).toEqual([["a1", "b1"], ["mine", "b2"]]);
  });

  it("is no reason to call a run changed whose results its file did not have", () => {
    const p = ran("chart", [[ONE_EXIT, { holds: "chart", chart: chart(4) }]]);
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

describe("a run that brought nothing in", () => {
  const one = (name: string, n = 1): ByExit => [[ONE_EXIT, { holds: "molecules", molecules: [water(n, name)] }]];
  /** The step run again and stopped, as every stop of a step puts it (store/slices/stepRuns): nothing in its sets touched. */
  const stops = (p: Page, step: number, said: string, at = 2000) =>
    p.doc.edit("stop step", (d) => setRan(keepRun(d, d.steps!.find((s) => s.id === step)!), step, { at, ok: false, stopped: true, nothing: true, said, input: "k", took: 31_000, kind: "optimise" }));
  const stepIn = (p: Page, step: number) => p.st().steps.find((s) => s.id === step)!;
  const names = (r: Pick<StepRunKept, "kind" | "results">) => keptByExit(r.kind, r.results).flatMap(([, k]) => ("molecules" in k ? k.molecules.map((m) => m.name) : []));
  /** Each run a step keeps: what it said, and what it gave. */
  const kept = (p: Page, step: number) => (stepIn(p, step).runs ?? []).map((r) => [r.said, names(r)]);
  const shown = (p: Page, step: number) => setMolecules(p.st(), resultOf(p.st(), step)!).map((m) => m.name);
  const rename = (p: Page, step: number, name: string) => p.doc.edit("name", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => (setMembers(d, resultOf(d, step)!).molecules.includes(m.id) ? { ...m, name } : m)) }));

  it("is kept with none, and beside it the run whose results stand still: run, stopped, run again", () => {
    const p = ran("optimise", one("A"));
    stops(p, p.step, "Stopped B");
    expect([kept(p, p.step), shown(p, p.step)]).toEqual([[["first", ["A"]]], ["A"]]);
    // (what the menu says before it: the run whose results stand is not dropped)
    expect(dropsOnRun(stepIn(p, p.step))).toEqual([]);
    gives(p, p.step, one("C", 3), "C");
    expect([kept(p, p.step), shown(p, p.step)]).toEqual([[["Stopped B", []], ["first", ["A"]]], ["C"]]);
    // (and the run after that drops both, as any)
    expect(dropsOnRun(stepIn(p, p.step)).map((r) => r.said)).toEqual(["Stopped B", "first"]);
    gives(p, p.step, one("D", 4), "D");
    expect(kept(p, p.step)).toEqual([["C", ["C"]]]);
  });

  it("stopped twice, keeps that run still - the stop before the last dropped, as the menu says", () => {
    const p = ran("optimise", one("A"));
    stops(p, p.step, "Stopped B");
    stops(p, p.step, "Stopped again");
    expect(kept(p, p.step)).toEqual([["Stopped B", []], ["first", ["A"]]]);
    expect(dropsOnRun(stepIn(p, p.step)).map((r) => r.said)).toEqual(["Stopped B"]);
    gives(p, p.step, one("C", 3), "C");
    expect(kept(p, p.step)).toEqual([["Stopped again", []], ["first", ["A"]]]);
  });

  it("takes nothing of the run before with it where that is shown again, nor where it is shown itself", () => {
    const p = ran("optimise", one("A"));
    stops(p, p.step, "Stopped B");
    gives(p, p.step, one("C", 3), "C");
    // (itself: it gave nothing to show - what stands stays, said to be of the run that gave it)
    p.st().showRun(p.step, 0);
    expect([stepIn(p, p.step).ran!.said, shown(p, p.step), kept(p, p.step)]).toEqual(["Stopped B", ["C"], [["C", ["C"]], ["first", ["A"]]]]);
    p.st().showRun(p.step, 1);
    expect([stepIn(p, p.step).ran!.said, shown(p, p.step), kept(p, p.step)]).toEqual(["first", ["A"], [["Stopped B", []], ["C", ["C"]]]]);
    p.st().showRun(p.step, 1);
    expect([stepIn(p, p.step).ran!.said, shown(p, p.step), kept(p, p.step)]).toEqual(["C", ["C"], [["first", ["A"]], ["Stopped B", []]]]);
  });

  it("loses nothing the chemist changed since in the results that stand: run again, and an earlier run shown", () => {
    for (const by of ["run", "show"]) {
      const p = ran("optimise", one("A"));
      stops(p, p.step, "Stopped B");
      rename(p, p.step, "mine");
      if (by === "run") gives(p, p.step, one("C", 3), "C");
      else p.st().showRun(p.step, 0);
      expect(kept(p, p.step).slice(0, 2)).toEqual([["Stopped B", []], ["first \u00b7 changed since", ["mine"]]]);
      expect(shown(p, p.step)).toEqual([by === "run" ? "C" : "A"]);
    }
  });

  it("goes with a copy of its step as it is, the run whose results stand beside it", () => {
    const p = ran("optimise", one("A"));
    stops(p, p.step, "Stopped B");
    const there = page();
    there.st().pasteModel(copied(p, p.step));
    const pasted = newest(there).id;
    expect(kept(there, pasted)).toEqual([["Stopped B", []], ["first", ["A"]]]);
    there.st().showRun(pasted, 1);
    expect(shown(there, pasted)).toEqual(["A"]);
    // (and what was changed since in what stands)
    rename(p, p.step, "mine");
    const other = page();
    other.st().pasteModel(copied(p, p.step));
    expect(kept(other, newest(other).id)).toEqual([["Stopped B", []], ["first \u00b7 changed since", ["mine"]], ["first", ["A"]]]);
  });

  it("has its card say whose results stand under it, by when that ran - nothing where none stand", () => {
    const at = (h: number, m: number) => new Date(2026, 9, 22, h, m).getTime();
    const p = page();
    const step = p.st().addStep("optimise", "meno", 0, 0);
    stops(p, step, "Stopped", at(13, 0));
    expect(resultsFrom(p.st(), stepIn(p, step), at(15, 0))).toBeUndefined();
    gives(p, step, one("A"), "A");
    p.doc.edit("time", (d) => ({ ...d, steps: d.steps!.map((s) => ({ ...s, ran: { ...s.ran!, at: at(14, 2) } })) }));
    expect(resultsFrom(p.st(), stepIn(p, step), at(15, 0))).toBeUndefined();
    stops(p, step, "Stopped", at(14, 30));
    stops(p, step, "Stopped", at(14, 40));
    expect(resultsFrom(p.st(), stepIn(p, step), at(15, 0))).toBe("results from 14:02");
    // (taken off the page by hand: nothing stands)
    p.doc.edit("take away", (d) => ({ ...d, molecules3d: [], sets: d.sets!.map((b) => ({ ...b, members: [] })) }));
    expect(resultsFrom(p.st(), stepIn(p, step), at(15, 0))).toBeUndefined();
  });

  it("reads so from a file, one of before it was said too - a Repeat stopped keeps what its passes gave", () => {
    const p = ran("optimise", one("A"));
    stops(p, p.step, "Stopped B");
    stops(p, p.step, "Stopped again");
    const wf = JSON.parse(JSON.stringify({ sets: p.st().sets, steps: p.st().steps, wires: [] }));
    const said = (v: unknown) => readWorkflow(v)!.steps.map((s) => [s.ran!.nothing, ...(s.runs ?? []).map((r) => r.nothing)]);
    expect(said(wf)).toEqual([[true, true, undefined]]);
    const before = JSON.parse(JSON.stringify(wf), (k, v) => (k === "nothing" ? undefined : v));
    expect(said(before)).toEqual([[true, true, undefined]]);
    // (an earlier version kept what stood with the run stopped: there it stays, nothing of it lost)
    before.steps[0].runs = [{ ...before.steps[0].runs[0], results: before.steps[0].runs[1].results }];
    expect(said(before)).toEqual([[true, undefined]]);
    const old = readWorkflow(before)!.steps[0];
    expect(dropsOnRun(old)).toEqual([]);
    expect(resultsFrom({ ...p.st(), steps: [old] }, old)).toBe("earlier results");
    before.steps[0] = { ...before.steps[0], ran: { ...before.steps[0].ran, kind: "repeat" } };
    expect(said(before)[0][0]).toBeUndefined();
    before.steps[0] = { ...before.steps[0], ran: { ...before.steps[0].ran, kind: "optimise", stopped: undefined, unaccounted: ["job-1"] } };
    expect(said(before)[0][0]).toBe(true);
  });
});
