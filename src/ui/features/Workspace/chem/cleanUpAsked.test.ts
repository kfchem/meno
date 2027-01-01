import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { DrawnRecord, Model } from "../store/types";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { layout2D } from "../../../../lib/layout/engine";
import { setMembers } from "../workflow/entries";
import { addSet } from "../workflow/model";
import { framesFitted } from "../workflow/fitFrames";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { cleanUp, CleanUpStopped } from "./cleanUp";
import { failureSaid } from "./cleanUpSaid";
import { askedAtMenu, askedByKey, keyCleansSet, structuresOfSet } from "./cleanUpAsked";

const k = NOMINAL_BOND_LENGTH;

/** `smiles` drawn at (x, y), every other atom knocked off its place: its ids from `first`. */
function crooked(smiles: string, x: number, y: number, first: number): Model {
  const input = fromSmiles(smiles);
  const out = layout2D(input);
  return {
    atoms: input.atoms.map((a, i) => ({ id: first + i, x: x + (out.x[i] + (i % 2 ? 0.3 : 0)) * k, y: y + (out.y[i] + (i % 3 ? 0 : 0.25)) * k, r: 0.9, el: a.el })),
    bonds: input.bonds.map((b, i) => ({ id: first + 50 + i, a: first + b.a, b: first + b.b, order: b.order as 1 | 2 | 3 })),
  };
}

const INSIDE = ["CCCO", "c1ccccc1C", "CC(C)CO"];
const FIRST = [1, 101, 201, 301, 401];
const record: DrawnRecord = { from: ["seed"], properties: { nll: { value: 2.5, unit: "none", status: "computed" } } };

/** A page with a set (1) of three crooked structures, the second with a record; another set (2) of one; and one structure in no set. */
function page() {
  const at = [0, 14, 28];
  const all = [...INSIDE.map((s, i) => crooked(s, at[i], 0, FIRST[i])), crooked("CCCN", 0, 60, FIRST[3]), crooked("CCCCO", 0, -60, FIRST[4])];
  const model = { atoms: all.flatMap((m) => m.atoms), bonds: all.flatMap((m) => m.bonds) };
  let doc = addSet({ ...emptyWorkspaceDocument(), model, nextId: 1000 }, { x0: -8, y0: -8, x1: 40, y1: 8 });
  doc = addSet(doc, { x0: -8, y0: 52, x1: 12, y1: 68 });
  doc = { ...doc, sets: doc.sets!.map((b, i) => (i ? b : { ...b, members: b.members!.map((m, j) => (j === 1 && "structure" in m ? { ...m, record } : m)) })) };
  const d = createWorkspaceDocument();
  d.reset(framesFitted(doc, undefined, undefined));
  const store = createEditorStore(d);
  connectStoreToDocument(store, d);
  const [set, other] = d.getState().sets!;
  const selectAtoms = (ids: Iterable<number>) => store.setState({ sel: { atoms: new Set(ids), bonds: new Set() } });
  return { d, store, st: () => store.getState(), set: set.id, other: other.id, selectAtoms };
}

/** Which of the page's structures, by their place in it, differ between `a` and `b`. */
const changed = (a: Model, b: Model) => FIRST.flatMap((f, i) => (JSON.stringify(a.atoms.filter((x) => Math.floor(x.id / 100) === Math.floor(f / 100))) === JSON.stringify(b.atoms.filter((x) => Math.floor(x.id / 100) === Math.floor(f / 100))) ? [] : [i]));

/** What the key does with the page as it stands. */
async function key(p: ReturnType<typeof page>, pointed: number | null = null) {
  const before = p.st().model;
  const { around, asked } = askedByKey(p.st(), pointed);
  await cleanUp(p.store, around, CLEAN_UP_DEFAULTS, asked);
  return changed(before, p.st().model);
}

describe("what the Clean-up key cleans up", () => {
  it("cleans a set selected - with other things or by its tab alone - its structures and no other", async () => {
    const chosen = page();
    chosen.st().setWorkflowView({ chosenSet: chosen.set });
    expect(await key(chosen)).toEqual([0, 1, 2]);
    const selected = page();
    selected.st().selectFlow({ sets: [selected.set], steps: [] });
    expect(await key(selected)).toEqual([0, 1, 2]);
    const both = page();
    both.st().selectFlow({ sets: [both.set], steps: [] });
    both.st().setWorkflowView({ chosenSet: both.other });
    expect(await key(both)).toEqual([0, 1, 2, 3]);
  });

  it("cleans a set with the pointer on its tab, where nothing is selected; and the whole page where nothing is there at all", async () => {
    const p = page();
    p.st().setWorkflowView({ hoveredSet: p.other });
    expect(await key(p)).toEqual([3]);
    // (a structure under the pointer, it alone; a selection, it, wherever the pointer is)
    const one = page();
    one.st().setWorkflowView({ hoveredSet: one.other });
    expect(await key(one, FIRST[4])).toEqual([4]);
    const sel = page();
    sel.st().setWorkflowView({ hoveredSet: sel.other });
    sel.selectAtoms(sel.st().model.atoms.filter((a) => a.id < 100).map((a) => a.id));
    expect(await key(sel)).toEqual([0]);
    expect(await key(page())).toEqual([0, 1, 2, 3, 4]);
  });

  it("cleans nothing where only something else is selected - an arrow, a step's card -, but the structure the pointer is on", async () => {
    const arrow = page();
    const id = arrow.st().addArrow(0, -40);
    arrow.st().clearSel();
    arrow.st().selectArrows([id]);
    expect(await key(arrow)).toEqual([]);
    expect(await key(arrow, FIRST[4])).toEqual([4]);
    const step = page();
    step.d.edit("step", (doc) => ({ ...doc, steps: [...(doc.steps ?? []), { id: 900, kind: "filter", x: 0, y: -60 }] as never }));
    step.st().selectFlow({ sets: [], steps: [900] });
    expect(askedByKey(step.st(), null).around).toEqual(new Set());
    // (that let go, the whole page as ever)
    step.st().clearSel();
    expect(await key(step)).toEqual([0, 1, 2, 3, 4]);
  });

  it("cleans the part selected of a structure in no set, and the structures of the set selected with it whole", async () => {
    const p = page();
    const part = [FIRST[4], FIRST[4] + 1];
    p.selectAtoms(part);
    const { around, asked } = askedByKey({ ...p.st(), selFlow: { ...p.st().selFlow, sets: new Set([p.set]) } }, null);
    expect([...(asked.part!.atoms as Set<number>)].sort((a, b) => a - b)).toEqual([...structuresOfSet(p.st(), p.set), ...part].sort((a, b) => a - b));
    const before = p.st().model;
    await cleanUp(p.store, around, CLEAN_UP_DEFAULTS, asked);
    expect(changed(before, p.st().model)).toEqual([0, 1, 2, 4]);
    const still = (m: Model) => m.atoms.filter((a) => a.id > FIRST[4] + 1);
    expect(still(p.st().model)).toEqual(still(before));
  });

  it("takes the same structures by the menu's two rows: beside the selection the set's too, on an atom the one it is of", () => {
    const p = page();
    p.selectAtoms([FIRST[4], FIRST[4] + 1]);
    const st = { ...p.st(), selFlow: { ...p.st().selFlow, sets: new Set([p.set]) } };
    const sorted = (ids: number | Set<number> | null) => [...(ids as Set<number>)].sort((a, b) => a - b);
    expect(sorted(askedAtMenu(st, { kind: null, selection: "here" }, null))).toEqual([...structuresOfSet(p.st(), p.set), FIRST[4], FIRST[4] + 1].sort((a, b) => a - b));
    expect(sorted(askedAtMenu(st, { kind: "atom", selection: "here" }, FIRST[4]))).toEqual([FIRST[4], FIRST[4] + 1]);
    expect(askedAtMenu(st, { kind: "atom", selection: "elsewhere" }, FIRST[3])).toBe(FIRST[3]);
    expect(askedAtMenu(st, { kind: null }, null)).toBeNull();
  });

  it("cleans nothing where the set selected holds no structure on the page - never the page round it", async () => {
    const p = page();
    p.d.edit("empty", (doc) => ({ ...doc, sets: doc.sets!.map((b) => (b.id === p.other ? { ...b, members: [] } : b)) }));
    p.st().setWorkflowView({ chosenSet: p.other });
    expect(structuresOfSet(p.st(), p.other)).toEqual([]);
    expect(await key(p)).toEqual([]);
  });

  it("says of a set's menu whether the key does the same there", () => {
    const p = page();
    expect(keyCleansSet(p.st(), p.set)).toBe(true);
    p.st().setWorkflowView({ chosenSet: p.set });
    expect([keyCleansSet(p.st(), p.set), keyCleansSet(p.st(), p.other)]).toEqual([true, false]);
    p.st().setWorkflowView({ chosenSet: null });
    p.selectAtoms([FIRST[4]]);
    expect(keyCleansSet(p.st(), p.set)).toBe(false);
  });
});

describe("a set's structures cleaned up", () => {
  it("stay its members in their order, each with its record, its frame fitted round them - one step to undo", async () => {
    const p = page();
    const was = p.d.getState();
    const depth = p.d.history().undoDepth;
    const members = (doc = p.d.getState()) => setMembers(doc, doc.sets!.find((b) => b.id === p.set)!);
    const [ids, records] = [members().structures, members().records];
    expect(records[1]?.properties).toEqual(record.properties);
    p.st().setWorkflowView({ chosenSet: p.set });
    expect(await key(p)).toEqual([0, 1, 2]);
    expect(members().structures).toEqual(ids);
    expect(members().records[1]?.properties).toEqual(record.properties);
    // (the frame as the page itself fits it round them: fitted again, nothing changes)
    const now = p.d.getState();
    expect(framesFitted(now, undefined, undefined).sets).toEqual(now.sets);
    expect(p.d.history().undoDepth).toBe(depth + 1);
    p.d.undo();
    expect(p.d.getState().model).toEqual(was.model);
    expect(p.d.getState().sets).toEqual(was.sets);
  });

  it("are every one of them drawn afresh in a set of twenty, each on its own atoms", async () => {
    const all = Array.from({ length: 20 }, (_, i) => crooked(["CCCO", "CC(C)CN", "C1CCCC1F"][i % 3], (i % 5) * 14, Math.floor(i / 5) * 14, 1 + 100 * i));
    const model = { atoms: all.flatMap((m) => m.atoms), bonds: all.flatMap((m) => m.bonds) };
    const d = createWorkspaceDocument();
    d.reset(framesFitted(addSet({ ...emptyWorkspaceDocument(), model, nextId: 5000 }, { x0: -8, y0: -8, x1: 66, y1: 52 }), undefined, undefined));
    const store = createEditorStore(d);
    connectStoreToDocument(store, d);
    const set = d.getState().sets![0].id;
    expect(new Set(structuresOfSet(store.getState(), set))).toEqual(new Set(model.atoms.map((a) => a.id)));
    await cleanUp(store, structuresOfSet(store.getState(), set), CLEAN_UP_DEFAULTS);
    const at = new Map(d.getState().model.atoms.map((a) => [a.id, a]));
    for (const b of model.bonds) expect(Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y)).toBeCloseTo(k, 3);
  });

  it("names the one it leaves as drawn by its own formula, the others cleaned", async () => {
    // (three selected in part, the first by a double bond's end alone)
    const p = page();
    const three = [crooked("CC=CC", 0, 0, 1), crooked("CCCCO", 0, 14, 101), crooked("CCCCN", 0, 28, 201)];
    p.d.reset({ ...emptyWorkspaceDocument(), model: { atoms: three.flatMap((m) => m.atoms), bonds: three.flatMap((m) => m.bonds) }, nextId: 1000 });
    p.selectAtoms([1, 2, 101, 102, 201, 202]);
    const before = p.st().model;
    const { around, asked } = askedByKey(p.st(), null);
    const said = await cleanUp(p.store, around, CLEAN_UP_DEFAULTS, asked).then(
      () => null,
      (e: Error) => e.message,
    );
    expect(said).toMatch(/^Clean-up left 1 of 3 structures as drawn - C4H8: /);
    expect(changed(before, p.st().model)).toEqual([1, 2]);
  });

  it("stopped, moves nothing, leaves no step, and says nothing", async () => {
    const p = page();
    const [was, depth] = [p.d.getState(), p.d.history().undoDepth];
    const stop = new AbortController();
    const run = cleanUp(p.store, structuresOfSet(p.st(), p.set), CLEAN_UP_DEFAULTS, { stop: stop.signal });
    stop.abort();
    const ended = await run.then(
      () => null,
      (e: unknown) => e,
    );
    expect(ended).toBeInstanceOf(CleanUpStopped);
    expect(failureSaid(ended)).toBeNull();
    expect(p.d.getState()).toBe(was);
    expect(p.d.history().undoDepth).toBe(depth);
  });
});
