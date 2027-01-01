// The gap Clean-up gives the bond behind where two bonds cross outside a cage (chem/crossings, lib/chem/perception/projection/crossed; docs/
// LAYOUT-2D.md, *Crossings*): on the page, in every writer, beside what the chemist says of the same crossing, and as the drawing is edited.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { relayoutTurnedOver } from "./chem/alikeAcross";
import { cleanUp, drawnAfresh, freeIdsOf } from "./chem/cleanUp";
import { DRAWN_FLAT } from "./chem/cleanUpSaid";
import { structureFromSmiles } from "./chem/fromSmiles";
import { withoutStereoOpen } from "./chem/openSaid";
import { structureOnClipboard } from "./chem/fromClipboard";
import { crossingMenu, orderBetween } from "./chem/crossings";
import { identityOfDrawn } from "./chem/identityOf";
import { watchConfiguration } from "./configuration/watch";
import { createWorkspaceDocument, relayout } from "./document";
import { layoutAtomOf, layoutBonds } from "./layoutOptions";
import { connectStoreToDocument, createEditorStore } from "./store";
import type { Bond, Model } from "./store/types";
import { chairsOn } from "./projections/onRings";
import { drawnFlatOn, flatBeside } from "./projections/flatBeside";
import { readRecord, recordText } from "./utils/copyPaste";
import { ringsOf } from "./utils/rings";
import { drawnFromSmiles } from "./utils/smilesDrawn";
import { laidOut as pictureLaid } from "./picture";
import { putDownSmiles } from "./utils/quickAddSmiles";
import { makeStructure, planStructure } from "./conversation/change";
import { readWorkspace, workspaceText } from "./utils/workspace";
import { acsWorldOptions } from "../../../lib/chem/acs";
import { emfRecords, layoutEmf } from "../../../lib/chem/emf";
import { createSVG, layoutMolecule } from "../../../lib/chem/layout2d";
import { ACS_1996 } from "../../../lib/chem/style";
import { writeClipboard } from "../../../lib/clipboard";
import "../../../testing/cleaningThere";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const smilesOf = (name: string) => bench.find((m) => m.name === name)!.smiles;
const bench = (JSON.parse(readFileSync(resolve(root, "scripts/layout/heldout.json"), "utf8")).molecules as { name: string; smiles: string }[])
  .concat(JSON.parse(readFileSync(resolve(root, "scripts/layout/molecules.json"), "utf8")).molecules);

/** Ginkgolide B as it is placed from its SMILES: its atoms' ids one more than their places in it. */
let placed: Model;
beforeAll(() => {
  placed = drawnFromSmiles(smilesOf("Ginkgolide B"));
}, 60000);
/** What watches each page made for an edit that changes a configuration, as the page's own does (Workspace.tsx): a gap goes, or not, by it. */
const watched: (() => void)[] = [];
afterEach(() => {
  watched.splice(0).forEach((stop) => stop());
  vi.useRealTimers();
});

function page(model: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 5000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  watched.push(watchConfiguration(store, doc));
  return { doc, store, model: () => store.getState().model };
}
/** The bond between the atoms at places `a` and `b` of the SMILES. */
const bondAt = (m: Model, a: number, b: number): Bond => m.bonds.find((x) => (x.a === a + 1 && x.b === b + 1) || (x.a === b + 1 && x.b === a + 1))!;
const gaps = (m: Model) => m.bonds.flatMap((b) => (b.behind ?? []).map((id) => [b, m.bonds.find((o) => o.id === id)!].map((o) => [o.a - 1, o.b - 1].sort((p, q) => p - q).join("-")).join(" behind "))).sort();
const TWO = ["12-15 behind 8-10", "15-26 behind 8-9"];
/** PubChem's structure. */
const PINNATOXIN_A = "C[C@H]1C[C@]23CCC(=C[C@@H]2[C@H]4[C@H]5[C@@H]([C@@H](C[C@@](O4)(O5)C[C@H]6CCC[C@]7(O6)CC[C@@]8(O7)[C@](CC[C@H](O8)CC(=C)CCCC3=NC[C@@H]1C)(C)O)C)O)C(=O)O";

describe("the gaps Clean-up lays in ginkgolide B", () => {
  it("are there as soon as it is typed into Quick Add, pasted as a SMILES or placed by a conversation, the page watched; a copy of it keeps them", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "requestIdleCallback"] });
    const smiles = smilesOf("Ginkgolide B");
    // (the atoms of a structure put down numbered on from the page's next, in the SMILES's order)
    const newGaps = (m: Model, had: Model) => {
      const before = new Set(had.atoms.map((a) => a.id));
      const added = m.atoms.filter((a) => !before.has(a.id));
      const from = Math.min(...added.map((a) => a.id)) - 1;
      const bonds = m.bonds.filter((b) => !before.has(b.a)).map((b) => ({ ...b, a: b.a - from, b: b.b - from }));
      return gaps({ atoms: added, bonds });
    };
    const empty: Model = { atoms: [], bonds: [] };
    // Quick Add's SMILES field, and the field Space twice opens (the same): Workspace.tsx `onSmiles`
    const typed = page(empty);
    typed.store.getState().setQuickAdd({ at: { x: 0, y: 0 } } as never);
    const asked = typed.store.getState().quickAdd;
    const read = withoutStereoOpen(await structureFromSmiles(smiles));
    expect(putDownSmiles(typed.store, asked, read)).toBe(true);
    expect(newGaps(typed.model(), empty)).toEqual(TWO);
    // (and it is one step: undone and redone, as it was)
    typed.doc.undo();
    typed.doc.redo();
    expect(newGaps(typed.model(), empty)).toEqual(TWO);
    // pasted: clipboardActions `paste`
    const pasted = page(empty);
    await writeClipboard([{ flavor: "smiles", text: smiles }]);
    pasted.store.getState().pasteModel((await structureOnClipboard())!);
    expect(newGaps(pasted.model(), empty)).toEqual(TWO);
    // the conversation's placing: conversation/table `make`
    const talked = page(empty);
    const plan = await planStructure(talked.doc.getState(), { page: true }, smiles);
    if (!plan.ok) throw new Error(plan.why);
    expect(makeStructure(() => talked.doc.getState(), talked.store.getState(), plan.plan).ok).toBe(true);
    expect(newGaps(talked.model(), empty)).toEqual(TWO);
    // a copy of a drawing with gaps, put down beside it (a paste, a duplicate, a drag's copy, a library item: all `pasteModel`)
    const had = typed.model();
    typed.store.getState().pasteModel({ atoms: had.atoms.map((a) => ({ ...a, x: a.x + 30 })), bonds: had.bonds });
    expect(newGaps(typed.model(), had)).toEqual(TWO);
    expect(typed.model().bonds.slice(0, had.bonds.length).map((b) => b.behind)).toEqual(had.bonds.map((b) => b.behind));
  }, 60000);

  it("are in the picture and the drawing a copy of it puts on the clipboard for Office", async () => {
    const { store, model } = page({ atoms: [], bonds: [] });
    store.getState().pasteModel(withoutStereoOpen(await structureFromSmiles(smilesOf("Ginkgolide B"))));
    // (what `structurePicture` and `pictureItems` draw the EMF, the Office clip and the PNG from)
    const drawn = (m: Model) => pictureLaid({ atoms: m.atoms, bonds: m.bonds }, store.getState(), ACS_1996).layout;
    const none: Model = { ...model(), bonds: model().bonds.map(({ behind: _b, behindLaid: _l, ...b }) => b) };
    expect(drawn(model()).polys.length).toBe(drawn(none).polys.length + 4);
    expect(drawn(model()).lines.length).toBe(drawn(none).lines.length - 2);
  }, 60000);

  it("placed from its SMILES and after Clean-up: the ring's two bonds behind the lactone's, Clean-up's own; cleaned up again, nothing changes", async () => {
    expect(gaps(placed)).toEqual(TWO);
    const { store, model } = page(placed);
    await cleanUp(store);
    expect(gaps(model())).toEqual(TWO);
    expect(model().bonds.every((b) => (b.behind ?? []).every((id) => b.behindLaid?.includes(id)))).toBe(true);
    const once = model();
    await cleanUp(store);
    expect(gaps(model())).toEqual(TWO);
    expect(Math.max(...model().atoms.map((a, i) => Math.hypot(a.x - once.atoms[i].x, a.y - once.atoms[i].y)))).toBeLessThan(1e-9);
  }, 60000);

  it("the chemist's own word on a crossing - the other bond in front, or no gap - stays after the next Clean-up, the other crossing's gap laid as before", async () => {
    const { store, model } = page(placed);
    const [ring, lactone] = [bondAt(placed, 15, 26), bondAt(placed, 8, 9)];
    const menu = (id: number) => crossingMenu(model(), id, { x: 0, y: 0 }, store.getState().orderCrossing)!;
    const said = () => orderBetween(model(), ring.id, lactone.id);
    expect(said()).toBe("behind");
    store.getState().orderCrossing(ring.id, lactone.id, "front");
    await cleanUp(store);
    expect(said()).toBe("front");
    expect(gaps(model())).toEqual(["12-15 behind 8-10", "8-9 behind 15-26"]);
    // (the order that holds, chosen again: no gap - and none laid by the next Clean-up)
    menu(lactone.id).onBehind();
    expect(said()).toBeNull();
    await cleanUp(store);
    expect(said()).toBeNull();
    expect(gaps(model())).toEqual(["12-15 behind 8-10"]);
  }, 60000);

  it("goes, with the step, where a centre at the crossing is turned by hand - and not where one far from it is - and comes back with its undo", async () => {
    vi.useFakeTimers();
    const { doc, store, model } = page(placed);
    const was = identityOfDrawn(model()).text;
    // (the hash on 12-13, exchanged for a wedge: atom 12 the other way round)
    const wedge = bondAt(placed, 12, 13);
    expect(wedge.stereo).toBe("down");
    store.getState().updateBond(wedge.id, { stereo: "up" });
    await vi.runAllTimersAsync();
    expect(identityOfDrawn(model()).text).not.toBe(was);
    expect(gaps(model())).toEqual([]);
    doc.undo();
    await vi.runAllTimersAsync();
    expect(gaps(model())).toEqual(TWO);
    // (every wedge exchanged for a hash and every hash for a wedge: its mirror image, in the same places)
    const exchanged = (b: Bond): Bond => (b.stereo === "up" ? { ...b, stereo: "down" } : b.stereo === "down" ? { ...b, stereo: "up" } : b);
    doc.edit("exchange wedges", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map(exchanged) } }));
    await vi.runAllTimersAsync();
    expect(gaps(model())).toEqual([]);
    doc.undo();
    await vi.runAllTimersAsync();
    expect(gaps(model())).toEqual(TWO);
    // (its methyl's centre, away from both crossings, turned: the gaps stay)
    const methyl = model().bonds.find((b) => b.stereo && [b.a, b.b].includes(2))!;
    store.getState().updateBond(methyl.id, { stereo: methyl.stereo === "up" ? "down" : "up" });
    await vi.runAllTimersAsync();
    expect(identityOfDrawn(model()).text).not.toBe(was);
    expect(gaps(model())).toEqual(TWO);
  }, 60000);

  it("where a part alone is cleaned up, away from a crossing of the rest: left as it is drawn, with its gap or without", async () => {
    // (pinnatoxin A: a crossing where its large ring meets the six beside it, nothing in it drawn in perspective)
    const whole = drawnFromSmiles(PINNATOXIN_A);
    const gap = ["4-5 behind 1-2"];
    expect(gaps(whole)).toEqual(gap);
    // (its acid, CO2H, pulled out of place)
    const on = (id: number) => whole.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
    const o = whole.atoms.find((a) => a.el === "O" && on(a.id).length === 1 && on(on(a.id)[0]).filter((id) => whole.atoms.find((x) => x.id === id)!.el === "O").length === 2)!.id;
    const [c] = on(o);
    const part = [c, ...on(c).filter((id) => whole.atoms.find((x) => x.id === id)!.el === "O")];
    const bonds = whole.bonds.filter((b) => part.includes(b.a) && part.includes(b.b)).map((b) => b.id);
    const pulled = { ...whole, atoms: whole.atoms.map((a) => (a.id === o || a.id === c ? { ...a, x: a.x + 0.5, y: a.y + 0.7 } : a)) };
    for (const [drawn, now] of [[pulled, gap], [{ ...pulled, bonds: pulled.bonds.map(({ behind: _b, behindLaid: _l, ...b }) => b) }, []]] as const) {
      const { store, model } = page(drawn);
      await cleanUp(store, part, undefined, { part: { atoms: part, bonds } });
      const moved = model().atoms.filter((a, i) => Math.hypot(a.x - drawn.atoms[i].x, a.y - drawn.atoms[i].y) > 1e-6).map((a) => a.id);
      expect(moved.length).toBeGreaterThan(0);
      expect(moved.every((id) => part.includes(id))).toBe(true);
      expect(gaps(model())).toEqual(now);
    }
  }, 60000);

  it("Draw flat: laid with the flat drawing; of rings laid flat beside a chair that stays, only between two bonds put down together", async () => {
    // (the middle lactone's ring said to have depth, its gaps not there: drawn flat, the whole laid out)
    const ring = [8, 9, 11, 12, 13];
    const { store, model } = page({ atoms: placed.atoms.map((a) => (ring.includes(a.id) ? { ...a, z: 0 } : a)), bonds: placed.bonds.map(({ behind: _b, behindLaid: _l, ...b }) => b) });
    expect(await drawnFlatOn(store, [ring])).toBeNull();
    expect(gaps(model())).toEqual(TWO);
    // (three cyclohexanes in a row, each a chair: the two at the ends laid flat, each by itself)
    const chairs = page(drawnFromSmiles("O[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](O)CC1"));
    const rings = ringsOf(chairs.model()).map((r) => r.ids).sort((p, q) => Math.min(...p) - Math.min(...q));
    const made = chairsOn(chairs.model(), rings)!;
    if ("refused" in made) throw new Error(made.refused);
    chairs.store.getState().drawAsChair(made);
    const part = chairs.model();
    const { change } = await drawnAfresh(part, { kind: "drawn", ids: freeIdsOf(chairs.store.getState()) }, { ...DRAWN_FLAT, labels: "drawnOut" });
    const of = (r: readonly number[]) => part.bonds.filter((b) => r.includes(b.a) && r.includes(b.b)).map((b) => b.id);
    const [first, last] = [of(rings[0]), of(rings[2])];
    const within = { back: first[0], front: first[3] };
    const laid = flatBeside(part, [rings[0], rings[2]], { ...change, gaps: { among: part.bonds.map((b) => b.id), behind: [within, { back: first[1], front: last[1] }] } });
    if ("refused" in laid) throw new Error(laid.refused);
    expect(laid.gaps!.behind).toEqual([within]);
  }, 60000);

  it("turned over by a Clean-up that draws alike across an arrow: what passed behind passes in front, as in Turn over", () => {
    const laid = { back: bondAt(placed, 15, 26).id, front: bondAt(placed, 8, 9).id };
    const change = { atoms: placed.atoms.map(({ id, x, y }) => ({ id, x, y })), bonds: [], gaps: { among: placed.bonds.map((b) => b.id), behind: [laid] } };
    const doc = { ...createWorkspaceDocument().getState(), model: placed, nextId: 5000 };
    const over = relayout(doc, relayoutTurnedOver(placed, change)).model;
    expect(identityOfDrawn(over).text).toBe(identityOfDrawn(placed).text);
    expect(gaps(over)).toEqual(["8-9 behind 15-26"]);
  });

  it("is saved, opened, copied and pasted as it is, Clean-up's own still", () => {
    const { store, model } = page(placed);
    const marks = (bonds: readonly Bond[]) => bonds.map((b) => [b.behind, b.behindLaid]);
    expect(marks(readWorkspace(workspaceText(store.getState()))!.drawn.bonds)).toEqual(marks(placed.bonds));
    const record = readRecord(recordText({ atoms: placed.atoms, bonds: placed.bonds }))!;
    expect(marks(record.bonds)).toEqual(marks(placed.bonds));
    // (a record naming bonds it does not hold, or with no list at all: those dropped)
    const odd = placed.bonds.map((b) => (b.behindLaid ? { ...b, behindLaid: [...b.behindLaid, 4999, "8"], noGap: [4999] } : { ...b, behindLaid: 7 })) as unknown as Bond[];
    const read = readRecord(recordText({ atoms: placed.atoms, bonds: odd }))!.bonds;
    expect(marks(read)).toEqual(marks(placed.bonds));
    expect(read.some((b) => "noGap" in b)).toBe(false);
    const before = new Set(placed.bonds.map((b) => b.id));
    store.getState().pasteModel({ atoms: record.atoms.map((a) => ({ ...a, x: a.x + 30 })), bonds: record.bonds });
    const added = model().bonds.filter((b) => !before.has(b.id));
    expect(added.filter((b) => b.behindLaid?.length)).toHaveLength(2);
    expect(added.flatMap((b) => [...(b.behind ?? []), ...(b.behindLaid ?? [])]).every((id) => !before.has(id))).toBe(true);
  });

  it("breaks each bond behind in two in the layout the page and every writer draw from, and in nothing else", () => {
    const layout = (m: Model) => {
      const atoms = m.atoms.map((a) => layoutAtomOf(a));
      const bonds = layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i])));
      const opts = acsWorldOptions(atoms, bonds, { units: "world" });
      const laid = layoutMolecule(atoms, bonds, opts, 40);
      return { laid, svg: createSVG(laid, opts), emf: emfRecords(layoutEmf(laid, opts).emf)!.map((r) => r.type) };
    };
    const none: Model = { ...placed, bonds: placed.bonds.map(({ behind: _b, behindLaid: _l, ...b }) => b) };
    const [cut, whole] = [layout(placed), layout(none)];
    const count = (l: typeof cut) => ({ lines: l.laid.lines.length, svg: [...l.svg.matchAll(/<line /g)].length, emf: l.emf.filter((t) => t === 4).length });
    // (a plain bond whole is a line; broken, the two shapes it fills)
    expect(count(cut)).toEqual({ lines: count(whole).lines - 2, svg: count(whole).svg - 2, emf: count(whole).emf - 2 });
    expect(cut.laid.polys.length).toBe(whole.laid.polys.length + 4);
    expect(cut.emf.filter((t) => t === 3).length).toBe(whole.emf.filter((t) => t === 3).length + 4);
  });
});
