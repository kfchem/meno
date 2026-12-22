// The gap Clean-up gives the bond behind where two bonds cross outside a cage (chem/crossings, lib/chem/perception/projection/crossed; docs/
// LAYOUT-2D.md, *Crossings*): on the page, in every writer, beside what the chemist says of the same crossing, and as the drawing is edited.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanUp } from "./chem/cleanUp";
import { crossingMenu, orderBetween } from "./chem/crossings";
import { identityOfDrawn } from "./chem/identityOf";
import { watchConfiguration } from "./configuration/watch";
import { createWorkspaceDocument } from "./document";
import { layoutAtomOf, layoutBonds } from "./layoutOptions";
import { connectStoreToDocument, createEditorStore } from "./store";
import type { Bond, Model } from "./store/types";
import { readRecord, recordText } from "./utils/copyPaste";
import { drawnFromSmiles } from "./utils/smilesDrawn";
import { readWorkspace, workspaceText } from "./utils/workspace";
import { acsWorldOptions } from "../../../lib/chem/acs";
import { emfRecords, layoutEmf } from "../../../lib/chem/emf";
import { createSVG, layoutMolecule } from "../../../lib/chem/layout2d";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const smiles = (JSON.parse(readFileSync(resolve(root, "scripts/layout/heldout.json"), "utf8")).molecules as { name: string; smiles: string }[])
  .concat(JSON.parse(readFileSync(resolve(root, "scripts/layout/molecules.json"), "utf8")).molecules)
  .find((m) => m.name === "Ginkgolide B")!.smiles;

/** Ginkgolide B as it is placed from its SMILES: its atoms' ids one more than their places in it. */
let placed: Model;
beforeAll(() => {
  placed = drawnFromSmiles(smiles);
}, 60000);
afterEach(() => vi.useRealTimers());

function page(model: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 5000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, model: () => store.getState().model };
}
/** The bond between the atoms at places `a` and `b` of the SMILES. */
const bondAt = (m: Model, a: number, b: number): Bond => m.bonds.find((x) => (x.a === a + 1 && x.b === b + 1) || (x.a === b + 1 && x.b === a + 1))!;
const gaps = (m: Model) => m.bonds.flatMap((b) => (b.behind ?? []).map((id) => [b, m.bonds.find((o) => o.id === id)!].map((o) => [o.a - 1, o.b - 1].sort((p, q) => p - q).join("-")).join(" behind "))).sort();
const TWO = ["12-15 behind 8-10", "15-26 behind 8-9"];

describe("the gaps Clean-up lays in ginkgolide B", () => {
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
    const stop = watchConfiguration(store, doc);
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
    // (its methyl's centre, away from both crossings, turned: the gaps stay)
    const methyl = model().bonds.find((b) => b.stereo && [b.a, b.b].includes(2))!;
    store.getState().updateBond(methyl.id, { stereo: methyl.stereo === "up" ? "down" : "up" });
    await vi.runAllTimersAsync();
    expect(identityOfDrawn(model()).text).not.toBe(was);
    expect(gaps(model())).toEqual(TWO);
    stop();
  }, 60000);

  it("is saved, opened, copied and pasted as it is, Clean-up's own still", () => {
    const { store, model } = page(placed);
    const marks = (bonds: readonly Bond[]) => bonds.map((b) => [b.behind, b.behindLaid]);
    expect(marks(readWorkspace(workspaceText(store.getState()))!.drawn.bonds)).toEqual(marks(placed.bonds));
    const record = readRecord(recordText({ atoms: placed.atoms, bonds: placed.bonds }))!;
    expect(marks(record.bonds)).toEqual(marks(placed.bonds));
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
