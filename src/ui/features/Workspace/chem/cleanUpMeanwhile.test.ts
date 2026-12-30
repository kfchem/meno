import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { layout2D } from "../../../../lib/layout/engine";
import { schemeOf } from "./testdata/reactionStep";
import { chairsOn } from "../projections/onRings";
import { drawnFlatOn } from "../projections/flatBeside";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { ringsOf } from "../utils/rings";
import { cleanUp, CleanUpStopped, CleanUpSuperseded } from "./cleanUp";
import { measured } from "../../../../testing/timeouts";

// A Clean-up goes on beside what the chemist does meanwhile (docs/EDITOR-2D.md): each structure as it was asked of is laid out and put on
// the page as it is by then, one edited stays as the chemist made it, and each is a step of its own.

const k = NOMINAL_BOND_LENGTH;

/** `smiles` drawn round (x, y), every other atom knocked off its place: its atoms' ids from `first`, its bonds' from 50 on. */
function crooked(smiles: string, x: number, y: number, first: number): Model {
  const input = fromSmiles(smiles);
  const out = layout2D(input);
  return {
    atoms: input.atoms.map((a, i) => ({ id: first + i, x: x + (out.x[i] + (i % 2 ? 0.3 : 0)) * k, y: y + (out.y[i] + (i % 3 ? 0 : 0.25)) * k, r: 0.9, el: a.el })),
    bonds: input.bonds.map((b, i) => ({ id: first + 50 + i, a: first + b.a, b: first + b.b, order: b.order as 1 | 2 | 3 })),
  };
}

/** A page of three crooked structures, their ids from 1, 101 and 201 on; `labelled`: the third's last atom an OTBS written as its label. */
function page(labelled = false) {
  const parts = [crooked("CCCO", 0, 0, 1), crooked("c1ccccc1C", 20, 0, 101), crooked("CC(C)CCO", 40, 0, 201)];
  if (labelled) parts[2].atoms[parts[2].atoms.length - 1].el = "OTBS";
  const doc = createWorkspaceDocument();
  doc.reset({ ...emptyWorkspaceDocument(), model: { atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) }, nextId: 1000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const changeAtom = (id: number, patch: Partial<Model["atoms"][number]>) => doc.edit("change atom", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === id ? { ...a, ...patch } : a)) } }));
  return { doc, store, st, changeAtom };
}
/** The atoms of the `n`th structure (its ids from n x 100 + 1), as they are on the page. */
const atomsOf = (m: Model, n: number) => m.atoms.filter((a) => Math.floor(a.id / 100) === n);
/** Each atom a structure holds and the bonds between them, told by what they are and where, none by its id. */
const drawnAs = (m: Model, from: number) => {
  const held = new Set([from]);
  for (let size = 0; size !== held.size; ) {
    size = held.size;
    for (const b of m.bonds) if (held.has(b.a) || held.has(b.b)) held.add(b.a).add(b.b);
  }
  const at = new Map(m.atoms.map((a) => [a.id, `${a.el} ${a.x} ${a.y}`]));
  return { atoms: [...held].map((id) => at.get(id)!).sort(), bonds: m.bonds.filter((b) => held.has(b.a)).map((b) => [[at.get(b.a)!, at.get(b.b)!].sort(), b.order].join(" | ")).sort() };
};
/** What each of the three is cleaned up to where nothing else is done. */
async function alone(labelled = false, options: CleanUpOptions = CLEAN_UP_DEFAULTS) {
  const p = page(labelled);
  await cleanUp(p.store, null, options);
  return p.st().model;
}

describe("a Clean-up with something else edited meanwhile", () => {
  it("lays out every structure as ever, where an atom is drawn beside them: a step of its own over that one's", async () => {
    const p = page();
    const asked = cleanUp(p.store);
    p.st().addAtom(50 * k, 50 * k);
    const edited = p.st().model;
    await asked;
    const ever = await alone();
    for (const n of [0, 1, 2]) expect(atomsOf(p.st().model, n), String(n)).toEqual(atomsOf(ever, n));
    expect(p.st().model.atoms.some((a) => a.id >= 1000)).toBe(true);
    expect(p.doc.history().undoLabel).toBe("clean up");
    p.doc.undo();
    expect(p.st().model).toEqual(edited);
    p.doc.undo();
    expect(p.st().model.atoms.some((a) => a.id >= 1000)).toBe(false);
  });

  it("leaves the one edited as the chemist made it, whatever was done to it, and lays out the others as ever", async () => {
    const ever = await alone();
    const edits: Record<string, (p: ReturnType<typeof page>) => void> = {
      "an atom's element": (p) => p.changeAtom(104, { el: "N" }),
      "an atom taken away": (p) => p.st().deleteAtom(107),
      "a bond's order": (p) => p.st().updateBond(157, { order: 2 }),
      "a bond drawn out of it": (p) => p.doc.edit("draw bond", (d) => ({ ...d, nextId: d.nextId + 2, model: { atoms: [...d.model.atoms, { id: d.nextId, x: 25, y: 9, r: 0.9, el: "C" }], bonds: [...d.model.bonds, { id: d.nextId + 1, a: 107, b: d.nextId, order: 1 as const }] } })),
      "all of it deleted": (p) => p.doc.edit("delete", (d) => ({ ...d, model: { atoms: d.model.atoms.filter((a) => Math.floor(a.id / 100) !== 1), bonds: d.model.bonds.filter((b) => Math.floor(b.id / 100) !== 1) } })),
    };
    for (const [what, edit] of Object.entries(edits)) {
      const p = page();
      const asked = cleanUp(p.store);
      edit(p);
      const made = p.st().model;
      expect(made, what).not.toEqual(page().st().model);
      await asked;
      const now = p.st().model;
      expect(atomsOf(now, 1), what).toEqual(atomsOf(made, 1));
      expect(now.bonds.filter((b) => b.id >= 150 && b.id < 200), what).toEqual(made.bonds.filter((b) => b.id >= 150 && b.id < 200));
      for (const n of [0, 2]) expect(atomsOf(now, n), `${what}: ${n}`).toEqual(atomsOf(ever, n));
      p.doc.undo();
      expect(p.st().model, what).toEqual(made);
    }
  });

  it("puts what it draws out of a label on ids of its own, where the chemist's new atoms have taken the next ones", async () => {
    const drawnOut: CleanUpOptions = { ...CLEAN_UP_DEFAULTS, labels: "drawnOut" };
    const ever = await alone(true, drawnOut);
    expect(ever.atoms.length).toBeGreaterThan(20);
    const p = page(true);
    const asked = cleanUp(p.store, null, drawnOut);
    for (const x of [50, 60, 70]) p.st().addAtom(x * k, 50 * k);
    const drawn = p.st().model.atoms.filter((a) => a.id >= 1000);
    await asked;
    const now = p.st().model;
    expect(new Set([...now.atoms, ...now.bonds].map((x) => x.id)).size).toBe(now.atoms.length + now.bonds.length);
    for (const a of drawn) expect(now.atoms.find((x) => x.id === a.id)).toEqual(a);
    expect(drawnAs(now, 201)).toEqual(drawnAs(ever, 201));
    expect(p.st().nextId).toBeGreaterThan(Math.max(...[...now.atoms, ...now.bonds].map((x) => x.id)));
  });

  it("goes on the page between two of the chemist's steps, never into one: a drag under way ends first", async () => {
    const p = page();
    const asked = cleanUp(p.store, [201]);
    p.store.setState({ moveDrag: { ...p.st().moveDrag, active: true } });
    const was = p.st().model;
    const early = await Promise.race([asked.then(() => "done"), new Promise((go) => setTimeout(() => go("waits"), 1500))]);
    expect(early).toBe("waits");
    expect(p.st().model).toBe(was);
    p.store.setState({ moveDrag: { ...p.st().moveDrag, active: false } });
    await asked;
    expect(atomsOf(p.st().model, 2)).toEqual(atomsOf(await alone(), 2));
  }, measured(1_550));

  it("ends quietly where every structure it was asked of was edited; and stopped, moves nothing, whatever was edited", async () => {
    const p = page();
    const asked = cleanUp(p.store, [101]);
    p.changeAtom(104, { el: "N" });
    const made = p.st().model;
    await expect(asked).rejects.toBeInstanceOf(CleanUpSuperseded);
    expect(p.st().model).toBe(made);
    const stop = new AbortController();
    const second = cleanUp(p.store, null, CLEAN_UP_DEFAULTS, { stop: stop.signal });
    p.changeAtom(2, { el: "O" });
    const now = p.st().model;
    stop.abort();
    await expect(second).rejects.toBeInstanceOf(CleanUpStopped);
    expect(p.st().model).toBe(now);
  });

  it("alike across an arrow, lays the product as the starting material lies by then, one turned meanwhile as the chemist turned it", async () => {
    // (1-methylnaphthalene brominated at its 4-position; the first eleven atoms of the product the starting material's)
    const { model, arrows, ids } = schemeOf(["Cc1cccc2ccccc12", "Cc1ccc(c2ccccc12)Br"], [11]);
    for (const late of [false, true]) {
      const doc = createWorkspaceDocument();
      doc.reset({ ...doc.getState(), model, arrows, nextId: 9999 });
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const held = (active: boolean) => store.setState({ moveDrag: { ...store.getState().moveDrag, active } });
      if (late) held(true);
      const asked = cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, reaction: "alike" });
      // (turned a quarter turn, or - all laid out and only waiting for the drag to end - at the last)
      if (late) await new Promise((go) => setTimeout(go, 1500));
      const own = new Set(ids[0]);
      doc.edit("turn", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (own.has(a.id) ? { ...a, x: -a.y, y: a.x } : a)) } }));
      const turned = store.getState().model.atoms.filter((a) => own.has(a.id));
      if (late) held(false);
      await asked;
      const now = new Map(store.getState().model.atoms.map((a) => [a.id, a]));
      expect(turned.map((a) => now.get(a.id))).toEqual(turned);
      const moves = ids[1].slice(0, 11).map((id, j) => ({ x: now.get(id)!.x - now.get(ids[0][j])!.x, y: now.get(id)!.y - now.get(ids[0][j])!.y }));
      for (const d of moves) expect(Math.hypot(d.x - moves[0].x, d.y - moves[0].y) / k, String(late)).toBeLessThan(0.05);
    }
  }, measured(1_600));

  it("so *Draw flat* on several chairs: one edited meanwhile stays as it is made, the others are laid flat", async () => {
    const doc = createWorkspaceDocument();
    const model = drawnFromSmiles("O[C@H]1CC[C@@H](O)CC1.C[C@H]1CC[C@@H](C)CC1");
    doc.reset({ ...doc.getState(), model, nextId: 9000 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const rings = ringsOf(model).map((r) => r.ids);
    expect(rings).toHaveLength(2);
    expect(store.getState().drawAsChair(chairsOn(model, rings) as Model)).toBeNull();
    const chairs = store.getState().model;
    // (all laid out, and only waiting for a drag to end)
    store.setState({ moveDrag: { ...store.getState().moveDrag, active: true } });
    const asked = drawnFlatOn(store, rings);
    await new Promise((go) => setTimeout(go, 1000));
    const methyl = chairs.bonds.find((b) => rings[1].includes(b.a) !== rings[1].includes(b.b))!;
    const end = rings[1].includes(methyl.a) ? methyl.b : methyl.a;
    doc.edit("change atom", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === end ? { ...a, el: "F" } : a)) } }));
    const made = store.getState().model;
    store.setState({ moveDrag: { ...store.getState().moveDrag, active: false } });
    expect(await asked).toBeNull();
    const now = store.getState().model;
    const on = (m: Model, ids: readonly number[]) => ids.map((id) => m.atoms.find((a) => a.id === id));
    expect(on(now, [...rings[1], end])).toEqual(on(made, [...rings[1], end]));
    expect(on(now, rings[0])).not.toEqual(on(made, rings[0]));
  }, measured(1_100));
});

describe("what a Clean-up of many structures puts on the page", () => {
  /** Thirteen crooked chains, three across, their ids from 1, 101, 201... on; each time it is made ready, `during` called in the middle of it. */
  function many(during: (time: number, change: (id: number, el: string) => void) => void) {
    const parts = Array.from({ length: 13 }, (_, n) => crooked("CCCCCCCCCCCCO", 40 * (n % 3), 15 * Math.floor(n / 3), 100 * n + 1));
    const doc = createWorkspaceDocument();
    doc.reset({ ...emptyWorkspaceDocument(), model: { atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) }, nextId: 5000 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const own = store.getState().relayoutAhead;
    let made = 0;
    store.setState({
      relayoutAhead: function* (laid) {
        const time = ++made;
        const steps = own(laid);
        steps.next();
        during(time, (id, el) => void doc.edit("change atom", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === id ? { ...a, el } : a)) } })));
        yield* steps;
      },
    });
    return { doc, store, made: () => made };
  }

  it("is made ready first, once, and is one step", async () => {
    const p = many(() => undefined);
    const depth = p.doc.history().undoDepth;
    await cleanUp(p.store, null);
    expect(p.made()).toBe(1);
    expect(p.doc.history().undoDepth).toBe(depth + 1);
  });

  it("is made anew for the page as it is then where a structure is edited as it is made ready: that one stays the chemist's", async () => {
    const [p, plain] = [many((time, change) => time === 1 && change(213, "S")), many(() => undefined)];
    const was = atomsOf(p.store.getState().model, 2);
    await Promise.all([cleanUp(p.store, null), cleanUp(plain.store, null)]);
    expect(p.made()).toBe(2);
    expect(atomsOf(p.store.getState().model, 2)).toEqual(was.map((a) => (a.id === 213 ? { ...a, el: "S" } : a)));
    for (const n of [0, 1, 3, 11]) expect(atomsOf(p.store.getState().model, n)).toEqual(atomsOf(plain.store.getState().model, n));
  });

  it("is not waited for for ever by one who edits it each time it is made ready", async () => {
    const p = many((time, change) => change(213, time % 2 ? "S" : "O"));
    await cleanUp(p.store, null);
    expect(p.made()).toBe(2);
    expect(p.store.getState().model.atoms.find((a) => a.id === 213)?.el).toBe("O");
    expect(p.doc.history().undoLabel).toBe("clean up");
  });
});
