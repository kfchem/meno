/**
 * A step's result set has room for its molecules in 3D as they were turned when it was laid out (docs/WORKFLOWS.md, *Results*;
 * `WorkflowSet.turned`): its frame made round them so turned, and still round them after any edit, so that none lies on the set's name;
 * a turn by hand moves nothing.
 */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { extentIn, style3dOf } from "../style3dOf";
import { reachOverFrames } from "../utils/molecule3d";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { setMolecules } from "../workflow/entries";
import { SET_PAD, SET_TOP } from "../workflow/look";
import { partsOf } from "../workflow/parts";
import { firstSeen } from "../workflow/run";
import type { Turn3D } from "./types";
import "../../../../testing/runsThere";

/** Seven atoms in a row along x, thin: some 9 A long on the page, 0.3 A high. */
const chain = (x: number) => ({
  atoms: Array.from({ length: 7 }, (_, i) => ({ el: "C", x: x + 1.5 * i, y: (i % 2) * 0.3, z: 0 })),
  bonds: Array.from({ length: 6 }, (_, i) => ({ a1: i, a2: i + 1, order: 1 })),
});
const STANDING: Turn3D = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
const LEANING: Turn3D = [0, 0, Math.sin(Math.PI / 6), Math.cos(Math.PI / 6)];

type Store = ReturnType<typeof createEditorStore>;
const opened = () => {
  const doc = createWorkspaceDocument(undefined, undefined, undefined, extentIn);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
};

/** Chains in a set, wired into a Filter: `turns` by the place of each. */
function page(turns: readonly (Turn3D | undefined)[], conditions = "number ≥ 1") {
  const at = opened();
  turns.forEach((_, i) => at.doc.edit("add", (d) => addMolecule3d(d, { ...chain(14 * i), properties: [{ place: { value: i, unit: "none", status: "computed" } }], at: { x: 14 * i + 4, y: 0 } })));
  const { st } = at;
  const input = st().addSet({ x0: -4, y0: -7, x1: 14 * turns.length, y1: 9 });
  const f = st().addStep("filter", "meno", 500, 0);
  st().updateStep(f, { options: { conditions, match: "all" } });
  st().connect({ set: input }, f);
  st().molecules3d.forEach((m, i) => turns[i] && st().setTurn3d(m.id, turns[i]!));
  return { ...at, f, input };
}

const setOf = (st: Store["getState"], step: number, exit = "out") => st().sets.find((b) => b.made?.step === step && b.made.exit === exit)!;
const frameOf = (b: { x0: number; x1: number; y0: number; y1: number }) => [b.x0, b.x1, b.y0, b.y1].map((v) => Number(v.toFixed(6)));
/** How far inside its set's room - under its name, its padding all about it - the nearest edge of any of its molecules lies, as each is seen: below 0, one lies on the name or past the frame. */
function clearance(st: Store["getState"], step: number, exit = "out"): number {
  const set = setOf(st, step, exit);
  const out = setMolecules(st(), set);
  expect(out.length).toBeGreaterThan(0);
  return Math.min(
    ...out.flatMap((m) => {
      const e = reachOverFrames({ ...m, at: { x: 0, y: 0 } }, style3dOf(st()), st().turns3d[m.id]);
      return [set.y1 - SET_TOP - (m.at.y + e.y1), m.at.y + e.y0 - (set.y0 + SET_PAD), m.at.x + e.x0 - (set.x0 + SET_PAD), set.x1 - SET_PAD - (m.at.x + e.x1)];
    }),
  );
}
/** An edit that has nothing to do with the set: a molecule put down far from it. */
const elsewhere = (at: ReturnType<typeof opened>) => at.doc.edit("add", (d) => addMolecule3d(d, { ...chain(0), at: { x: 0, y: -400 } }));

describe("a result set's room for its molecules in 3D as they are turned", () => {
  it("is made for them so turned, and kept through the edits after: none on the set's name", async () => {
    const at = page([STANDING, undefined, LEANING]);
    await at.st().runStep(at.f);
    expect(clearance(at.st, at.f)).toBeGreaterThan(-1e-6);
    const made = frameOf(setOf(at.st, at.f));
    elsewhere(at);
    expect(frameOf(setOf(at.st, at.f))).toEqual(made);
    expect(clearance(at.st, at.f)).toBeGreaterThan(-1e-6);
  });

  it("is as tight as its molecules so turned need: no higher than a standing one, its name and its padding", async () => {
    const at = page([STANDING]);
    await at.st().runStep(at.f);
    const set = setOf(at.st, at.f);
    const [m] = setMolecules(at.st(), set);
    const e = reachOverFrames({ ...m, at: { x: 0, y: 0 } }, style3dOf(at.st()), STANDING);
    expect(set.y1 - set.y0).toBeCloseTo(e.y1 - e.y0 + SET_TOP + SET_PAD, 6);
  });

  it("stays as it is as one is turned by hand, then and at the next edit", async () => {
    const at = page([undefined, undefined]);
    await at.st().runStep(at.f);
    const made = frameOf(setOf(at.st, at.f));
    const places = setMolecules(at.st(), setOf(at.st, at.f)).map((m) => m.at);
    at.st().setTurn3d(setMolecules(at.st(), setOf(at.st, at.f))[0].id, STANDING);
    expect(frameOf(setOf(at.st, at.f))).toEqual(made);
    elsewhere(at);
    expect(frameOf(setOf(at.st, at.f))).toEqual(made);
    expect(setMolecules(at.st(), setOf(at.st, at.f)).map((m) => m.at)).toEqual(places);
  });

  it("is made again for them as they are turned when the step runs again", async () => {
    const at = page([undefined]);
    await at.st().runStep(at.f);
    expect(setOf(at.st, at.f).turned).toBeUndefined();
    at.st().setTurn3d(at.st().molecules3d[0].id, STANDING);
    await at.st().runStep(at.f);
    expect(clearance(at.st, at.f)).toBeGreaterThan(-1e-6);
    elsewhere(at);
    expect(clearance(at.st, at.f)).toBeGreaterThan(-1e-6);
    // (and holding nothing, it keeps none)
    at.st().updateStep(at.f, { options: { conditions: "place > 9", match: "all" } });
    await at.st().runStep(at.f);
    expect(setOf(at.st, at.f).members).toEqual([]);
    expect(setOf(at.st, at.f)).not.toHaveProperty("turned");
  });

  it("holds in the set of what a step set aside too, each seen as it is laid out, its first exit's held off the page", async () => {
    // (the first passes, held off the page as its exit is wired on; the others lie in the set aside, turned as each came)
    const at = page([LEANING, STANDING, undefined], "place < 1");
    const next = at.st().addStep("rank", "meno", 900, 0);
    at.st().connect({ set: setOf(at.st, at.f).id }, next);
    await at.st().runStep(at.f);
    const seen = () => setMolecules(at.st(), setOf(at.st, at.f, "rest")).map((m) => at.st().turns3d[m.id]);
    expect(seen()).toEqual([STANDING, undefined]);
    expect(clearance(at.st, at.f, "rest")).toBeGreaterThan(-1e-6);
    // (and an earlier run shown again)
    at.st().updateStep(at.f, { options: { conditions: "number ≥ 1", match: "all" } });
    await at.st().runStep(at.f);
    at.st().showRun(at.f, 0);
    expect(setMolecules(at.st(), setOf(at.st, at.f, "rest"))).toHaveLength(2);
    expect(seen()).toEqual([STANDING, undefined]);
    expect(clearance(at.st, at.f, "rest")).toBeGreaterThan(-1e-6);
  });

  it("is for them as they come in a set laid out again after being held off the page: no turn is kept while it is held", async () => {
    const at = page([STANDING, undefined]);
    await at.st().runStep(at.f);
    const next = at.st().addStep("rank", "meno", 900, 0);
    at.st().connect({ set: setOf(at.st, at.f).id }, next);
    expect(setOf(at.st, at.f).collection).toHaveLength(2);
    expect(setOf(at.st, at.f)).not.toHaveProperty("turned");
    at.st().removeWire(at.st().wires.find((w) => w.to.step === next)!.id);
    expect(setMolecules(at.st(), setOf(at.st, at.f)).map((m) => at.st().turns3d[m.id])).toEqual([undefined, undefined]);
    expect(clearance(at.st, at.f)).toBeGreaterThan(-1e-6);
    elsewhere(at);
    expect(clearance(at.st, at.f)).toBeGreaterThan(-1e-6);
  });

  it("is kept in the file: opened, the frame is as it was, and after an edit", async () => {
    const at = page([undefined, STANDING]);
    await at.st().runStep(at.f);
    // (one deleted, so that the places in the file are not the ids)
    at.st().removeMolecule3d(at.st().molecules3d[0].id);
    const there = opened();
    there.st().openWorkspace(readWorkspace(workspaceText(at.st()))!, true);
    const f = there.st().steps[0].id;
    expect(frameOf(setOf(there.st, f))).toEqual(frameOf(setOf(at.st, at.f)));
    elsewhere(there);
    expect(frameOf(setOf(there.st, f))).toEqual(frameOf(setOf(at.st, at.f)));
    expect(clearance(there.st, f)).toBeGreaterThan(-1e-6);
  });

  it("of a set saved without them opens as it is saved, and stays so until it is laid out again", async () => {
    const at = page([STANDING]);
    await at.st().runStep(at.f);
    const saved = JSON.parse(workspaceText(at.st()));
    const put = (b: { made?: { exit?: string }; turned?: unknown; y0: number; y1: number }) => b.made?.exit === "out";
    // (as Meno before wrote it: no turns, its frame fitted to the chain lying)
    const without = opened();
    without.st().openWorkspace(readWorkspace(JSON.stringify({ ...saved, sets: saved.sets.map((b: { turned?: unknown }) => ({ ...b, turned: undefined })) }))!, true);
    const earlier = JSON.parse(workspaceText(without.st()));
    expect(earlier.sets.find(put).turned).toBeUndefined();
    const there = opened();
    there.st().openWorkspace(readWorkspace(JSON.stringify(earlier))!, true);
    const f = there.st().steps[0].id;
    const was = earlier.sets.find(put);
    expect(frameOf(setOf(there.st, f))).toEqual(frameOf(was));
    elsewhere(there);
    expect(frameOf(setOf(there.st, f))).toEqual(frameOf(was));
    await there.st().runStep(f);
    expect(clearance(there.st, f)).toBeGreaterThan(-1e-6);
  });

  it("reads no turn that is none", async () => {
    const at = page([STANDING, LEANING]);
    await at.st().runStep(at.f);
    const saved = JSON.parse(workspaceText(at.st()));
    const turned = saved.sets.find((b: { turned?: object }) => b.turned).turned as Record<string, unknown>;
    const [one, other] = Object.keys(turned);
    const spoilt = { ...saved, sets: saved.sets.map((b: { turned?: object }) => (b.turned ? { ...b, turned: { [one]: [0, "x", 0, 1], [other]: turned[other], no: STANDING, 99: STANDING } } : b)) };
    const there = opened();
    there.st().openWorkspace(readWorkspace(JSON.stringify(spoilt))!, true);
    const set = setOf(there.st, there.st().steps[0].id);
    expect(set.turned).toEqual({ [setMolecules(there.st(), set)[1].id]: LEANING });
  });

  it("is made for them as they are turned now where a larger look lays the set out again", async () => {
    const at = page([undefined, undefined]);
    await at.st().runStep(at.f);
    const ids = setMolecules(at.st(), setOf(at.st, at.f)).map((m) => m.id);
    at.st().setTurn3d(ids[0], LEANING);
    at.st().setMagnified3d(ids, 3);
    expect(at.st().sets.find((b) => b.id === setOf(at.st, at.f).id)!.turned).toEqual({ [ids[0]]: LEANING });
    expect(clearance(at.st, at.f)).toBeGreaterThan(-1e-6);
    elsewhere(at);
    expect(clearance(at.st, at.f)).toBeGreaterThan(-1e-6);
  });

  it("is for conformers passed through as they are seen, every frame of them", async () => {
    // (three conformers of one chain lying up the page, so that it is first seen turned; the widest its last)
    const up = (bend: number) => Array.from({ length: 7 }, (_, i) => [(i % 2) * 0.3 + bend * i * i, 1.5 * i, 0]).flat();
    const at = opened();
    const atoms = Array.from({ length: 7 }, (_, i) => ({ el: "C", x: up(0)[3 * i], y: up(0)[3 * i + 1], z: 0 }));
    at.doc.edit("add", (d) => addMolecule3d(d, { atoms, bonds: chain(0).bonds, frames: [up(0.05), up(0.1)], energies: [-1, -0.999, -0.998], conformerSet: true, at: { x: 0, y: 0 } }));
    const input = at.st().addSet({ x0: -9, y0: -9, x1: 9, y1: 9 });
    const d = at.st().addStep("duplicates", "meno", 500, 0);
    at.st().connect({ set: input }, d);
    await at.st().runStep(d);
    const [m] = setMolecules(at.st(), setOf(at.st, d));
    // (passed through, so seen as what it came from is - not turned to lie as it would be first seen)
    expect(firstSeen(m)).toBeDefined();
    expect(at.st().turns3d[m.id]).toBeUndefined();
    expect(setOf(at.st, d).turned).toBeUndefined();
    expect(clearance(at.st, d)).toBeGreaterThan(-1e-6);
    elsewhere(at);
    expect(clearance(at.st, d)).toBeGreaterThan(-1e-6);
  });

  it("asks how far one molecule reaches by how it is turned, whichever way it was asked before", () => {
    const at = page([undefined]);
    const [m] = at.st().molecules3d;
    const reach = extentIn(at.doc.getState());
    const [lying, standing] = [reach(m), reach(m, STANDING)];
    expect(standing.y1 - standing.y0).toBeCloseTo(lying.x1 - lying.x0, 6);
    expect(standing.x1 - standing.x0).toBeCloseTo(lying.y1 - lying.y0, 6);
    expect(reach(m)).toBe(lying);
    expect(reach(m, [...STANDING])).toBe(standing);
  });

  it("goes with no copy: a copied exit is empty until its step runs", async () => {
    const at = page([STANDING]);
    await at.st().runStep(at.f);
    const set = setOf(at.st, at.f);
    expect(set.turned).toBeDefined();
    for (const b of partsOf(at.doc.getState(), new Set([set.id]), new Set([at.f])).sets) expect(b).not.toHaveProperty("turned");
  });
});
