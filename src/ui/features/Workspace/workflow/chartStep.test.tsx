import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { chartIn, type ChartValue } from "../../../../lib/chart";
import { readTable } from "../../../../lib/table";
import { addMolecule3d, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { countOf, holdsOf, MARKS_UNREAD } from "./entries";
import { STATE_FINISHED } from "./meno";
import { canWire, entryOnPage, inputKey, resultOf, stateOf, tableInto } from "./flow";
import { addSet, addStep, addTableSet, connect, updateStep } from "./model";
import { runStep, type RunWith } from "./run";
import { readWorkflow } from "./saved";
import { noting } from "../utils/readNotes";
import { ChartBody } from "./ValueBody";
import "../../../../testing/runsThere";

const W: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: () => "meno", now: 1000 };

/** Five atoms' shifts, worked out and measured: one not measured. */
const SHIFTS = readTable("atom,calc (none),measured (none)\nC1,128.4,128.5\nC2,129.1,128.9\nC3,126.0,n/a\nC4,137.6,137.8\nC5,21.3,21.4\n");

/** A page with the shifts as a set of their own (set 1) wired into a Chart step (step 2) - its options, where given. */
function charted(options?: Record<string, string>): WorkspaceDocument {
  let doc = addTableSet(emptyWorkspaceDocument(), { x: 0, y: 0 }, SHIFTS, "shifts.csv");
  doc = addStep(doc, "chart", 10, 0, options);
  return connect(doc, { set: 1 }, 2);
}

const chartOf = (doc: WorkspaceDocument) => resultOf(doc, 2)?.chart as ChartValue | undefined;

describe("a Chart step", () => {
  it("charts a table's first two columns of numbers, a point a row with both - in a set of its own, the row left counted and said", () => {
    const doc = runStep(charted(), 2, W);
    const step = doc.steps!.find((s) => s.id === 2)!;
    expect([step.ran?.ok, step.ran?.said, stateOf(doc, step, "meno")]).toEqual([true, "4 points \u00b7 1 row left", "done"]);
    const set = resultOf(doc, 2)!;
    expect([holdsOf(doc, set), countOf(doc, set).entries, set.made?.holds]).toEqual(["chart", 4, "chart"]);
    const c = chartOf(doc)!;
    expect([c.x.name, c.y.name, c.points.map((p) => [p.x, p.y, p.row]), c.left]).toEqual([
      "calc",
      "measured",
      [
        [128.4, 128.5, 0],
        [129.1, 128.9, 1],
        [137.6, 137.8, 3],
        [21.3, 21.4, 4],
      ],
      [{ count: 1, why: "with no measured", rows: ["row 3"] }],
    ]);
  });

  it("charts the columns its options name, and says why not where it cannot - nothing made", () => {
    const named = chartOf(runStep(charted({ x: "measured", y: "calc" }), 2, W))!;
    expect([named.x.name, named.y.name]).toEqual(["measured", "calc"]);
    const wrong = runStep(charted({ x: "atom" }), 2, W);
    expect(wrong.steps!.find((s) => s.id === 2)!.ran).toMatchObject({ ok: false, said: '"atom" is no column of numbers' });
    expect(chartOf(wrong)).toBeUndefined();
  });

  it("is run again on a table changed - its key is what the table holds - in the set it made before", () => {
    let doc = runStep(charted(), 2, W);
    const step = () => doc.steps!.find((s) => s.id === 2)!;
    const key = inputKey(doc, step(), "meno");
    const frame = resultOf(doc, 2)!.id;
    doc = updateStep(doc, 2, { options: { x: "measured", y: "calc" } });
    expect(stateOf(doc, step(), "meno")).toBe("changed");
    doc = { ...doc, sets: doc.sets!.map((b) => (b.id === 1 ? { ...b, table: readTable("a (none),b (none)\n1,2\n3,4\n") } : b)) };
    expect(inputKey(doc, step(), "meno")).not.toBe(key);
    doc = runStep(updateStep(doc, 2, { options: { x: "", y: "" } }), 2, W);
    expect([resultOf(doc, 2)!.id, chartOf(doc)!.points.length, doc.sets!.filter((b) => b.chart).length]).toEqual([frame, 2, 1]);
  });

  it("takes a conformer set, seen as a table: a conformer a row, named for its molecule and frame, its energy with what worked it out", () => {
    const water = (x: number, energies: number[]): Omit<Molecule3D, "id"> => ({
      at: { x, y: 0 },
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.96, y: 0, z: 0 },
        { el: "H", x: -0.24, y: 0.93, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      ...(energies.length > 1 ? { frames: energies.slice(1).map(() => [0, 0, 0, 0.97, 0, 0, -0.24, 0.94, 0]) } : {}),
      energies,
      conformerSet: true,
      calc: { readers: ["meno"], program: "prog", method: "TB2", solvation: "none" },
    });
    let doc = addMolecule3d(emptyWorkspaceDocument(), water(0, [-5.07, -5.06, -5.08]));
    doc = addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 });
    doc = addStep(doc, "chart", 10, 0);
    doc = connect(doc, { set: 1 }, 2);
    expect(canWire(doc, { set: 1 }, 2)).toBe(true);
    const t = tableInto(doc, 2)!;
    const energy = t.columns.find((c) => c.name === "energy")!;
    expect(energy).toMatchObject({ kind: "number", unit: "Eh", by: { program: "prog", method: expect.stringContaining("TB2") } });
    doc = runStep(doc, 2, W);
    const c = chartOf(doc)!;
    // (its first two columns of numbers: each conformer's number, and its energy - at its own geometry, one column)
    expect([c.x.name, c.y.name, c.y.by?.program, c.points.map((p) => [p.x, p.y, p.entry])]).toEqual([
      "number",
      "energy",
      "prog",
      [
        [1, -5.07, "molecule:1#0"],
        [2, -5.06, "molecule:1#1"],
        [3, -5.08, "molecule:1#2"],
      ],
    ]);
    // (a point pressed shows that molecule at that frame; one of no molecule on the page, nothing)
    expect([entryOnPage(doc, "molecule:1#2"), entryOnPage(doc, "molecule:9#0"), entryOnPage(doc, "C1"), entryOnPage(doc, undefined)]).toEqual([{ molecule: 1, frame: 2 }, null, null, null]);
  });

  it("plots no entry that is no result - failed, by any kind, or its marks not read - refusing, each named, as an Energy diagram does", () => {
    const water = (extra: Partial<Molecule3D>): Omit<Molecule3D, "id"> => ({
      at: { x: 0, y: 0 },
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.96, y: 0, z: 0 },
        { el: "H", x: -0.24, y: 0.93, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      frames: [[0, 0, 0, 0.97, 0, 0, -0.24, 0.94, 0], [0, 0, 0, 0.95, 0, 0, -0.24, 0.92, 0]],
      energies: [-5.07, -5.06, -5.08],
      conformerSet: true,
      ...extra,
    });
    const run = (extra: Partial<Molecule3D>) => {
      let doc = addMolecule3d(emptyWorkspaceDocument(), water(extra));
      doc = addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 });
      doc = addStep(doc, "chart", 10, 0);
      doc = connect(doc, { set: 1 }, 2);
      doc = runStep(doc, 2, W);
      return [doc.steps!.find((s) => s.id === 2)!.ran, chartOf(doc)] as const;
    };
    const stopped = { kind: "not-converged" as const, why: "stopped at 200 cycles" };
    const refused = { kind: "refused" as const, why: "an element it has no parameters for" };
    for (const [extra, said] of [
      [{ failed: [null, null, stopped] }, "a #3 not converged"],
      [{ failed: [refused, null, null] }, "a #1 refused"],
      [{ marksUnread: true as const }, `a #1: ${MARKS_UNREAD}; a #2: ${MARKS_UNREAD}; a #3: ${MARKS_UNREAD}`],
    ] as const) {
      const [ran, chart] = run(extra as Partial<Molecule3D>);
      expect(ran).toMatchObject({ ok: false, said: `Not every entry is a result to stand on: ${said} - take ${said.includes(";") ? "them" : "it"} out first (a Filter on "${STATE_FINISHED}")` });
      expect(chart).toBeUndefined();
    }
    // (all results: charted)
    expect(run({})[1]?.points).toHaveLength(3);
  });

  it("takes a set mixing a conformer set with a molecule of one geometry - seen as a table, each as it is - which a step on entries refuses", () => {
    const one = (x: number, energies: number[], set: boolean): Omit<Molecule3D, "id"> => ({
      at: { x, y: 0 },
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.96, y: 0, z: 0 },
        { el: "H", x: -0.24, y: 0.93, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      ...(energies.length > 1 ? { frames: energies.slice(1).map(() => [0, 0, 0, 0.97, 0, 0, -0.24, 0.94, 0]) } : {}),
      energies,
      ...(set ? { conformerSet: true } : {}),
    });
    let doc = addMolecule3d(emptyWorkspaceDocument(), one(0, [-5.07, -5.08], true));
    doc = addMolecule3d(doc, one(2, [-5.1], false));
    doc = addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 });
    doc = addStep(doc, "chart", 10, 0);
    doc = addStep(doc, "energy-window", 10, 10);
    expect([canWire(doc, { set: 1 }, 2), canWire(doc, { set: 1 }, 3)]).toEqual([true, false]);
    doc = connect(doc, { set: 1 }, 2);
    // (the conformer set's two, numbered as its conformers; the molecule's one, its own)
    const t = tableInto(doc, 2)!;
    const at = (name: string) => t.columns.findIndex((c) => c.name === name);
    expect(t.rows.map((r) => [r[0], r[at("what")], r[at("group")], r[at("number")]])).toEqual([
      ["molecule:1#0", "conformer 1 of 2", "a", 1],
      ["molecule:1#1", "conformer 2 of 2", "a", 2],
      ["molecule:2#0", "molecule", "b", 1],
    ]);
    expect(runStep(doc, 2, W).steps!.find((s) => s.id === 2)!.ran).toMatchObject({ ok: true, said: "3 points" });
  });

  it("says what each row is - a molecule of several frames (a scan's) beside a conformer set, each frame said as one - and names a row left", () => {
    const water = (x: number, frames: number, energies: number[], set: boolean): Omit<Molecule3D, "id"> => ({
      at: { x, y: 0 },
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.96, y: 0, z: 0 },
        { el: "H", x: -0.24, y: 0.93, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      frames: Array.from({ length: frames - 1 }, (_, k) => [0, 0, 0, 0.97 + 0.01 * k, 0, 0, -0.24, 0.94, 0]),
      energies,
      ...(set ? { conformerSet: true } : {}),
    });
    // (a conformer set of two; a scan of three frames, its last with no energy)
    let doc = addMolecule3d(emptyWorkspaceDocument(), water(0, 2, [-5.07, -5.08], true));
    doc = addMolecule3d(doc, water(2, 3, [-5.1, -5.09, Number.NaN], false));
    doc = addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 });
    doc = addStep(doc, "chart", 10, 0);
    doc = connect(doc, { set: 1 }, 2);
    const t = tableInto(doc, 2)!;
    const at = (name: string) => t.columns.findIndex((c) => c.name === name);
    expect(t.columns.slice(0, 2)).toEqual([
      { name: "id", kind: "entry" },
      { name: "what", kind: "text" },
    ]);
    expect(t.rows.map((r) => [r[0], r[at("what")]])).toEqual([
      ["molecule:1#0", "conformer 1 of 2"],
      ["molecule:1#1", "conformer 2 of 2"],
      ["molecule:2#0", "frame 1 of 3"],
      ["molecule:2#1", "frame 2 of 3"],
      ["molecule:2#2", "frame 3 of 3"],
    ]);
    const c = chartOf(runStep(doc, 2, W))!;
    // (each point says what it is; the frame with no energy is named, by its molecule and frame)
    expect(c.points.map((p) => [p.entry, p.is])).toEqual([
      ["molecule:1#0", "conformer 1 of 2"],
      ["molecule:1#1", "conformer 2 of 2"],
      ["molecule:2#0", "frame 1 of 3"],
      ["molecule:2#1", "frame 2 of 3"],
    ]);
    expect(c.left).toEqual([{ count: 1, why: "with no energy", rows: ["molecule:2#2 (frame 3 of 3)"] }]);
    const html = renderToString(<ChartBody chart={c} />);
    expect(html).toContain("1 row with no energy: molecule:2#2 (frame 3 of 3)");
  });

  it("takes structures drawn, seen as a table - and says why it charts nothing where they hold no two columns of numbers", () => {
    let doc = emptyWorkspaceDocument();
    doc = { ...doc, model: { ...doc.model, atoms: [{ id: 1, el: "C", x: 0, y: 0 } as WorkspaceDocument["model"]["atoms"][number]] } };
    doc = addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 });
    doc = addStep(doc, "chart", 10, 0);
    expect(canWire(doc, { set: 1 }, 2)).toBe(true);
    doc = { ...doc, wires: [{ id: 99, from: { set: 1 }, to: { step: 2, port: "in" } }] };
    // (a structure drawn by hand: no record, so no numbers to chart)
    doc = runStep(doc, 2, W);
    expect(doc.steps![0].ran).toMatchObject({ ok: false, said: "It takes a table with two columns of numbers" });
  });

  it("is kept in the workspace's file, and reads back as it was - none where a point does not read", () => {
    const doc = runStep(charted(), 2, W);
    const back = readWorkflow(JSON.parse(JSON.stringify({ sets: doc.sets, steps: doc.steps, wires: doc.wires })))!;
    const set = back.sets.find((b) => b.made?.step === 2)!;
    expect([set.made?.holds, set.chart]).toEqual(["chart", chartOf(doc)]);
    const c = chartOf(doc)!;
    expect(chartIn({ ...c, points: [{ x: "1", y: 2, row: 0 }] })).toBeUndefined();
    expect(chartIn({ ...c, x: { name: "x", unit: "furlongs" } })).toBeUndefined();
    // (a row left whose names do not read, one for each, keeps its count, unnamed)
    expect(chartIn({ ...c, left: [{ count: 2, why: "with no x", rows: ["row 1"] }] })?.left).toEqual([{ count: 2, why: "with no x", rows: [] }]);
    // (one that does not read is counted, as what else a file holds that does not read is)
    const saved = JSON.parse(JSON.stringify({ sets: doc.sets, steps: doc.steps, wires: doc.wires }));
    saved.sets.find((b: { made?: { step: number } }) => b.made?.step === 2).chart.points[0].x = "1";
    expect(noting(() => readWorkflow(saved)).left).toEqual({ chart: 1 });
  });
});

describe("a chart, in its set's frame", () => {
  it("labels each axis with its name, unit and what worked it out, and says how many points and why rows were left", () => {
    const c: ChartValue = {
      kind: "points",
      x: { name: "number", unit: "none" },
      y: { name: "energy", unit: "Eh", by: { program: "prog", method: "TB2" }, at: { geometry: "own", kelvin: 298.15, atm: 1, solvent: "water" } },
      points: [
        { x: 1, y: -5.07, row: 0 },
        { x: 2, y: -5.06, row: 1 },
      ],
      left: [{ count: 1, why: "with no energy", rows: ["molecule:1#2"] }],
    };
    const html = renderToString(<ChartBody chart={c} />).split("<!-- -->").join("");
    // (and the conditions it was worked out at: temperature, pressure, solvent)
    expect(html).toContain("energy (Eh) \u00b7 prog \u00b7 TB2 \u00b7 298.15 K \u00b7 1 atm \u00b7 water");
    expect(html).toContain(">number<");
    expect(html).toContain("2 points \u00b7 1 row left (1 with no energy)");
    expect(html.match(/<circle/g)?.length).toBe(2);
  });
});
