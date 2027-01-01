/**
 * What a *Conformers* step asks before it runs, by what comes into it: rounds are for structures drawn, and of a molecule in 3D - asked
 * once, as a job - nothing of them is asked (docs/PLUGINS.md, *As many as the molecule needs, in rounds*); and what a step's card says of
 * runs that differ in an option (docs/WORKFLOWS.md, *Results*).
 */
import "../parts/all";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import { askedOnce, ONE_ROUND_GUIDE, soughtOptions, WITHIN_NEEDED } from "../../../../lib/chem/conformersSought";
import { chosenDescription, shownOptions } from "../../../../lib/options";
import { PLUGINS } from "../../../../lib/calc/catalog";
import { addMolecule3d, createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { storeOf } from "../store";
import type { StepRunKept, WorkflowStep } from "../store/types";
import { optionsFor, stepOptions } from "./doers";
import { notReadyFor, optionsNeed } from "./stepNeeds";
import { searchesSolids, stateOf } from "./flow";
import { optionsOf } from "./kinds";
import { addSet, addStep, connect } from "./model";
import { runRows } from "./runRows";
import { readWorkspace } from "../utils/workspace";
import StepCard from "./StepCard";
import { kindInfo } from "./kinds";

const last = <T,>(of: readonly T[]): T => of[of.length - 1];
const search = PLUGINS.find((p) => p.id === "sketchkit") as unknown as { roleDraws: readonly string[] };
const was = search.roleDraws;
beforeEach(() => void (search.roleDraws = ["conformers"]));
afterEach(() => void (search.roleDraws = was));

const water = { at: { x: 0, y: 0 }, atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }, { el: "H", x: -0.24, y: 0.93, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }] };
const ethane = { model: { atoms: [{ id: 1, el: "C", x: 0, y: 0 }, { id: 2, el: "C", x: 1.5, y: 0 }], bonds: [{ id: 1, a: 1, b: 2, order: 1 }] } } as unknown as Partial<WorkspaceDocument>;
/** A set (1) round what lies on the page `doc`, wired into a Conformers step; and that step. */
function searching(doc: WorkspaceDocument): { doc: WorkspaceDocument; step: WorkflowStep } {
  let d = addStep(addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 }), "conformers", 10, 0, undefined, "sketchkit");
  const id = last(d.steps!).id;
  d = connect(d, { set: d.sets![0].id }, id, "in");
  return { doc: d, step: d.steps!.find((s) => s.id === id)! };
}

describe("a Conformers step on molecules in 3D", () => {
  it("asks nothing of rounds, needs no window, and says what it does instead; on a structure drawn, on both, and on nothing yet it asks as before", () => {
    const solid = searching(addMolecule3d(emptyWorkspaceDocument(), water as never));
    const drawn = searching({ ...emptyWorkspaceDocument(), ...ethane });
    const both = searching({ ...addMolecule3d(emptyWorkspaceDocument(), water as never), ...ethane });
    const empty = searching(emptyWorkspaceDocument());
    const alone = addStep(emptyWorkspaceDocument(), "conformers", 0, 0, undefined, "sketchkit");
    expect([solid, drawn, both, empty, { doc: alone, step: alone.steps![0] }].map(({ doc, step }) => searchesSolids(doc, step))).toEqual([true, false, false, false, false]);
    // (what another step makes, before it has run too)
    let d = addStep(solid.doc, "optimise", 20, 0, undefined, "sketchkit");
    const after = last(d.steps!).id;
    d = connect(d, { set: d.sets!.find((b) => b.made?.step === solid.step.id)!.id }, after, "in");
    d = { ...d, steps: d.steps!.map((s) => (s.id === after ? { ...s, kind: "conformers" as const } : s)) };
    expect(searchesSolids(d, d.steps!.find((s) => s.id === after)!)).toBe(true);
    expect(searchesSolids(solid.doc, { ...solid.step, kind: "optimise" })).toBe(false);
    // (a set of molecules in 3D and one that holds structures drawn since it was wired in: some of it is drawn)
    let two = addSet({ ...solid.doc, model: { ...ethane.model!, atoms: ethane.model!.atoms.map((a) => ({ ...a, y: a.y - 40 })) } }, { x0: -3, y0: -43, x1: 3, y1: -37 });
    two = { ...two, wires: [...two.wires!, { ...two.wires![0], id: 99, from: { set: last(two.sets!).id } }] };
    expect([two.wires!.length, searchesSolids(two, solid.step)]).toEqual([2, false]);

    // (a window that is no number: asked for of structures drawn, not of molecules in 3D - put down, it holds Meno's, and needs nothing)
    const none = { ...solid.step, options: { ...solid.step.options, within: Number.NaN } };
    expect([optionsNeed(none), optionsNeed(none, true), optionsNeed(solid.step)]).toEqual([WITHIN_NEEDED, undefined, undefined]);
    const shown = (options: ReturnType<typeof stepOptions>) => shownOptions(options, optionsOf(options, {})).map((o) => o.id);
    expect(shown(stepOptions(solid.step)).slice(0, 4)).toEqual(["sought", "within", "first", "most"]);
    const once = askedOnce(stepOptions(solid.step));
    expect(shown(once)).not.toEqual(expect.arrayContaining(["within"]));
    expect(shown(once).filter((id) => ["first", "most", "sought"].includes(id))).toEqual(["sought"]);
    expect([chosenDescription(once[0], { sought: "needed" }), chosenDescription(once[0], { sought: "fixed" })]).toEqual([ONE_ROUND_GUIDE, undefined]);
    // (a search that takes no draws has no rounds: as it was)
    expect(askedOnce(soughtOptions())).toEqual(soughtOptions());
  });

  it("is put down shut, and Ready with Meno's window for new conformers, from a set of molecules in 3D and from one of structures drawn", () => {
    for (const page of [addMolecule3d(emptyWorkspaceDocument(), water as never), { ...emptyWorkspaceDocument(), ...ethane }]) {
      const doc = createWorkspaceDocument();
      const st = storeOf(doc);
      doc.edit("page", (d) => addSet({ ...d, ...page }, { x0: -3, y0: -3, x1: 3, y1: 3 }));
      const id = st.getState().putDownStep("conformers", "sketchkit", 10, 0, { set: doc.getState().sets![0].id });
      const d = doc.getState();
      const step = d.steps!.find((s) => s.id === id)!;
      expect(step.options).toMatchObject({ sought: "needed", within: 5 });
      expect([notReadyFor(step, searchesSolids(d, step)), stateOf(d, step, "sketchkit"), st.getState().openStep]).toEqual([undefined, "ready", null]);
    }
  });

  it("opens done where it was saved done before Meno had a window for new conformers to start from, none written of it", () => {
    // (made-up workspaces as version 0.1.39 wrote them: one step of structures drawn, this many tried, and one of a molecule in 3D)
    const files = JSON.parse(readFileSync(join(__dirname, "testdata", "conformersNoWindow.json"), "utf8")) as Record<"drawn" | "solid", object>;
    for (const file of [files.drawn, files.solid]) {
      const doc = createWorkspaceDocument();
      const st = storeOf(doc);
      st.getState().openWorkspace(readWorkspace(JSON.stringify(file))!, true);
      const d = doc.getState();
      const step = d.steps!.find((s) => s.kind === "conformers")!;
      expect(step.options).not.toHaveProperty("within");
      expect([stateOf(d, step, "sketchkit"), optionsOf(stepOptions(step), step.options).within]).toEqual(["done", 5]);
      // (a window typed into it since: another run)
      expect(stateOf(d, { ...step, options: { ...step.options, within: 3 } }, "sketchkit")).toBe("changed");
    }
  });

  it("is so on its card (cardOptions, Workflow2D): its options, what it still needs, and its own window kept", () => {
    const read = (name: string) => readFileSync(join(__dirname, name), "utf8");
    const layer = read("../components/Workflow2D.tsx");
    expect(read("cardOptions.ts")).toMatch(/const once = searchesSolids\(flow, s\);/);
    expect(read("cardOptions.ts")).toMatch(/: once \? askedOnce\(stepOptions\(s\)\) : stepOptions\(s\);/);
    expect(layer).toMatch(/onDrawn, once \} = cardOptions\(flow, s\);/);
    expect(layer).toMatch(/notReadyFor\(s, once\)/);
    expect(layer).toMatch(/asks=\{!!optionsNeed\(s, once\)\}/);
    expect(layer).toMatch(/onDrawn \|\| once \? \{ \.\.\.s\.options, \.\.\.values \}/);
  });
});

describe("a step's runs on its card, set otherwise", () => {
  const run = (options: Record<string, string | number | boolean>, kind: StepRunKept["kind"] = "conformers"): StepRunKept => ({ at: 1, ok: true, said: "7 conformers", input: "k", kind, options }) as StepRunKept;
  const step = (ran: Record<string, string | number | boolean>, runs: StepRunKept[], kind: WorkflowStep["kind"] = "conformers", by = "sketchkit") =>
    ({ id: 1, kind, by, x: 0, y: 0, options: ran, ran: { at: 2, ok: true, said: "7 conformers", input: "k", options: ran }, runs }) as unknown as WorkflowStep;

  it("say first what differs from one another, by name, then the rest once", () => {
    const rows = runRows(step({ within: 10 }, [run({ within: 5 })]));
    expect(rows.map((r) => r.apart)).toEqual(["New conformers within 10 kcal/mol", "New conformers within 5 kcal/mol"]);
    expect(rows[0].how).toBe(rows[1].how);
    expect(rows[0].how).toContain("As many as the molecule needs");
    expect(rows[0].how).not.toMatch(/10 kcal/);
    // (a choice, with what it brings: how many are sought, and the number)
    expect(runRows(step({ sought: "fixed", count: 50 }, [run({ within: 5 })])).map((r) => r.apart)).toEqual([
      "Conformers sought: This many \u00b7 How many 50",
      expect.stringMatching(/^Conformers sought: As many as the molecule needs \u00b7 New conformers within 5 kcal\/mol/),
    ]);
  });

  it("say it as before where nothing differs, one run alone, or another kind's; and a kind Meno says in its own words, by those", () => {
    expect(runRows(step({ within: 5 }, [run({ within: 5 })])).map((r) => r.apart)).toEqual([undefined, undefined]);
    expect(runRows(step({ within: 5 }, [])).map((r) => r.apart)).toEqual([undefined]);
    expect(runRows(step({ within: 5 }, [run({}, "optimise")])).map((r) => r.apart)).toEqual([undefined, undefined]);
    const windows = runRows(step({ window: 3 }, [run({ window: 5 }, "energy-window")], "energy-window", "meno"));
    expect(windows.map((r) => r.apart)).toEqual([undefined, undefined]);
    expect(windows[0].how).not.toBe(windows[1].how);
    // (where those begin alike, by what differs besides)
    const tags = runRows(step({ name: "start" }, [run({ name: "product" }, "tag")], "tag", "meno"));
    expect(tags.map((r) => [last(r.apart!.split(": ")), r.how])).toEqual([["start", "Each its own start"], ["product", "Each its own product"]]);
  });

  it("are whole on the card on lines of their own, never cut", () => {
    const s = step({ within: 10 }, [run({ within: 5 })]);
    const noop = () => {};
    const html = renderToString(
      <StepCard step={s} info={kindInfo(s.kind)} who="Sketchkit" how="" state="done" open inputs={[]} optionList={[]} options={{}} kinds={[]} runs={runRows(s)}
        onOptions={noop} onKind={noop} onShowRun={noop} onKeepRun={noop} onCardDown={noop} onContextMenu={noop} onHover={noop} onClose={noop} />,
    );
    const lines = [...html.matchAll(/<div class="([^"]*)"[^>]*>(New conformers within [^<]*)<\/div>/g)];
    expect(lines.map((m) => m[2])).toEqual(["New conformers within 10 kcal/mol", "New conformers within 5 kcal/mol"]);
    for (const [, look] of lines) expect(look).not.toContain("truncate");
    expect(optionsFor("conformers", "sketchkit").some((o) => o.id === "within")).toBe(true);
  });
});
