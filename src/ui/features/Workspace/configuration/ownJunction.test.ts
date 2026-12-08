import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { fusedOn } from "../projections/fuse";
import { seenPlaces } from "../projections/chair";
import { projectionsIn } from "../projections/rings";
import { dropOutcome } from "../utils/dropOutcome";
import { chairDrawing } from "../projections/chair";
import { watchConfiguration } from "./watch";

// The chemist's own drop of a chair pair's junction group onto the other ring's bond turns the configuration at that junction on purpose:
// the step after the change says nothing of it (docs/EDITOR-2D.md, *When an edit changes a configuration*).

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** A page with a chair fused trans on its first bond, and a group led out of the first ring-fusion atom: the group's id, the atom, and the atom across. */
async function pairPage() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const stop = watchConfiguration(store, doc, async () => ({ centres: new Map(), doubleBonds: new Map() }) as never);
  const st = () => store.getState();
  st().putChair({ x: 0, y: 0 });
  const chair = doc.getState().model;
  const made = fusedOn(chair, new Set(chair.atoms.map((a) => a.id)), chair.bonds[0].id, "trans");
  if (!made || "refused" in made) throw new Error("not fused");
  st().addSolid(made.atoms, made.bonds, "fuse chair");
  await vi.runAllTimersAsync();
  const at = chair.bonds[0].a;
  const pair = doc.getState().model;
  const found = projectionsIn(pair).find((p) => p.ring.includes(at))!;
  const k = found.index.get(at)!;
  const here = pair.atoms.find((a) => a.id === at)!;
  const p = seenPlaces(found.drawing, k)[0];
  const group = st().bondOut(at, { x: here.x + p.place.x - found.drawing.atoms[k].x, y: here.y + p.place.y - found.drawing.atoms[k].y })!;
  await vi.runAllTimersAsync();
  const was = doc.getState().model;
  const across = was.bonds.map((b) => (b.a === at ? b.b : b.b === at ? b.a : null)).find((x) => x != null && !chair.atoms.some((a) => a.id === x))!;
  return { doc, store, st, stop, group, at, across, was };
}

describe("the chemist's own drop of a junction group", () => {
  it("says nothing of the configuration it turned, and names its step as it did before", async () => {
    const { doc, store, st, stop, group, across } = await pairPage();
    // (notes of the setup's earlier steps set aside: only what the drop says is looked at)
    store.setState({ configurationNotes: [] });
    const was = doc.getState().model;
    const out = dropOutcome(was, group, was.atoms.find((a) => a.id === across)!, { x: 0, y: 0 }, false);
    if (!("junction" in out)) throw new Error(JSON.stringify(out));
    st().placeSolid(out.junction, "change ring junction");
    await vi.runAllTimersAsync();
    expect(doc.getState().model).not.toEqual(was);
    expect(st().configurationNotes.map((n) => n.text)).toEqual([]);
    expect(doc.history().undoLabel).toBe("change ring junction");
    stop();
  });

  it("still says it where the same places are given by any other edit", async () => {
    const { doc, store, st, stop, group, across } = await pairPage();
    store.setState({ configurationNotes: [] });
    const was = doc.getState().model;
    const out = dropOutcome(was, group, was.atoms.find((a) => a.id === across)!, { x: 0, y: 0 }, false);
    if (!("junction" in out)) throw new Error(JSON.stringify(out));
    st().placeSolid(out.junction, "move atoms");
    await vi.runAllTimersAsync();
    expect(st().configurationNotes.map((n) => n.text)).toContain("C4a: inverted");
    stop();
  });
});

describe("the chemist's own swap of a chair's two groups", () => {
  /** A chair with a methyl axial and an ethyl equatorial on its first ring atom and a methyl axial on the next: ids 50-53 for the groups. */
  async function chairPage() {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const stop = watchConfiguration(store, doc, async () => ({ centres: new Map(), doubleBonds: new Map() }) as never);
    const d = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 });
    const at = d.atoms[0];
    const axial = { x: at.x, y: at.y + L };
    const eq = { x: at.x + L * Math.cos((-165 * Math.PI) / 180), y: at.y + L * Math.sin((-165 * Math.PI) / 180) };
    const atom = (id: number, p: { x: number; y: number }) => ({ id, el: "C", r: 0.9, ...p });
    const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 as const });
    const model = {
      atoms: [...d.atoms, atom(50, axial), atom(51, eq), atom(52, { x: eq.x - L, y: eq.y }), atom(53, { x: d.atoms[1].x + (axial.x - at.x), y: d.atoms[1].y + (axial.y - at.y) })],
      bonds: [...d.bonds, bond(150, 1, 50), bond(151, 1, 51), bond(152, 51, 52), bond(153, 2, 53)],
    };
    doc.reset({ ...doc.getState(), model: model as never, nextId: 100 });
    await vi.runAllTimersAsync();
    store.setState({ configurationNotes: [] });
    return { doc, store, stop, model: doc.getState().model };
  }

  it("says nothing of what it turned, and still says it under another step's name", async () => {
    for (const [name, said] of [["swap groups", false], ["move atoms", true]] as const) {
      const { doc, store, stop, model } = await chairPage();
      const out = dropOutcome(model, 50, { x: model.atoms[0].x + Math.cos((-150 * Math.PI) / 180) * 1.5 * L, y: model.atoms[0].y + Math.sin((-150 * Math.PI) / 180) * 1.5 * L }, { x: 0, y: 0 }, false);
      if (!("swap" in out)) throw new Error(JSON.stringify(out));
      store.getState().placeSolid(out.swap, name);
      await vi.runAllTimersAsync();
      expect(doc.getState().model).not.toEqual(model);
      expect(store.getState().configurationNotes.length > 0, name).toBe(said);
      stop();
    }
  });
});
