import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { fusedOn } from "../projections/fuse";
import { seenPlaces } from "../projections/chair";
import { projectionsIn } from "../projections/rings";
import { dropOutcome } from "../utils/dropOutcome";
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
