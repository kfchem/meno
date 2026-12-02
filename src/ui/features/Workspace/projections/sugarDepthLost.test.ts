import { describe, expect, it } from "vitest";
import { cleanUp } from "../chem/cleanUp";
import { sameStereo } from "../chem/engineLayout";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { flipOf } from "./flip";
import { haworthDrawing } from "./haworth";
import { chairFromFlat, withChair } from "./fromFlat";
import { projectionsIn } from "./rings";
import { sugarDepthLost } from "./projection";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";

// Clean-up of a whole structure and a sugar's ring in depth with an atom moved off its place (docs/EDITOR-2D.md, *Drawn in perspective*):
// such a ring reads as no projection any more, so the unit is drawn as the layout draws that sugar; a ring that still reads as a projection
// the chemist chose - a flipped chair, a Haworth ring - and any ring in depth that is no sugar's are kept as they lie.

const GLUCOSE = "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O";
const MANNOSE = "OC[C@H]1O[C@@H](O)[C@@H](O)[C@@H](O)[C@@H]1O";
const LACTOSE = "C([C@@H]1[C@@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
const L = NOMINAL_BOND_LENGTH;

/** The sugar units' rings of a SMILES, as the ids its drawing gives them (atom k of the SMILES has id k + 1), the ring O first. */
const unitRings = (smiles: string) => factsOf(smilesInput(smiles)).sugars.units.map((u) => u.atoms.map((i) => i + 1));

/** A page holding `model`. */
function pageOf(model: Model) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(model);
  return { doc, store };
}

/** A page holding the SMILES as the layout draws it: drawn flat with wedges, then cleaned up. */
async function laidOut(smiles: string) {
  const p = pageOf(drawnFromSmiles(smiles));
  await cleanUp(p.store);
  return p;
}

/** Atom `id` moved `by` bonds to the right, as a drag moves it: its depth as it was. */
function moved(p: ReturnType<typeof pageOf>, id: number, by: number) {
  const a = p.doc.getState().model.atoms.find((q) => q.id === id)!;
  p.store.getState().moveAtoms([{ id, x: a.x + by * L, y: a.y }], "drag");
}

const places = (m: Model) => m.atoms.map((a) => [a.id, a.x, a.y, a.z ?? null] as const);
const wedges = (m: Model) => m.bonds.map((b) => [b.id, b.stereo ?? null]);
const at = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;

/** Whether `m` is `ref` up to a shift on the page: the same atoms, each at the same place relative to the others, the same depth and wedges. */
function expectSameDrawing(m: Model, ref: Model) {
  expect(m.atoms.map((a) => a.id).sort()).toEqual(ref.atoms.map((a) => a.id).sort());
  const [dx, dy] = [m.atoms[0].x - at(ref, m.atoms[0].id).x, m.atoms[0].y - at(ref, m.atoms[0].id).y];
  for (const a of m.atoms) {
    const r = at(ref, a.id);
    expect(Math.hypot(a.x - dx - r.x, a.y - dy - r.y)).toBeLessThan(1e-6 * L);
    expect(a.z == null).toBe(r.z == null);
    if (a.z != null) expect(a.z).toBeCloseTo(r.z!, 6);
  }
  expect(wedges(m)).toEqual(wedges(ref));
}

describe("Clean-up of a sugar's chair with a ring atom off its place", () => {
  // (moved a tenth of a bond or half a bond, the ring is no chair of the tool's any more - it states no projection - so the unit is drawn as
  // the layout draws beta-D-glucose: Meno's chair, every atom at its place)
  it.each([0.1, 0.5])("a ring carbon moved %s bond: the layout's own chair again, the compound the same", async (by) => {
    const ref = (await laidOut(GLUCOSE)).doc.getState().model;
    const p = await laidOut(GLUCOSE);
    moved(p, 7, by);
    const was = p.doc.getState().model;
    expect(sugarDepthLost(was, new Set(was.atoms.map((a) => a.id))).size).toBe(6);
    await cleanUp(p.store);
    const now = p.doc.getState().model;
    expectSameDrawing(now, ref);
    expect(sameStereo(was, now)).toBe(true);
    // (one undo step puts back the drawing with the atom moved)
    p.doc.undo();
    expect(places(p.doc.getState().model)).toEqual(places(was));
  });

  it("untouched: the same drawing, and no depth taken as lost", async () => {
    const p = await laidOut(GLUCOSE);
    const was = p.doc.getState().model;
    expect(sugarDepthLost(was, new Set(was.atoms.map((a) => a.id))).size).toBe(0);
    await cleanUp(p.store);
    expectSameDrawing(p.doc.getState().model, was);
  });

  it("a chair flipped by Flip chair is kept, every ring atom where it was, depth and all", async () => {
    const p = await laidOut(GLUCOSE);
    const m = p.doc.getState().model;
    const flip = flipOf(m, new Set(m.atoms.map((a) => a.id)));
    if (!flip || !("moves" in flip)) throw new Error("no flip");
    p.store.getState().placeSolid(flip.moves, "flip chair");
    const flipped = p.doc.getState().model;
    await cleanUp(p.store);
    const now = p.doc.getState().model;
    for (const id of unitRings(GLUCOSE)[0]) expect([at(now, id).x, at(now, id).y, at(now, id).z]).toEqual([at(flipped, id).x, at(flipped, id).y, at(flipped, id).z]);
  });

  it("a flipped chair with a ring atom moved a tenth of a bond reads as no projection: the layout's own chair", async () => {
    // (the flip is a projection only while the ring is the tool's chair; moved off its place, the ring says nothing of a conformation)
    const ref = (await laidOut(GLUCOSE)).doc.getState().model;
    const p = await laidOut(GLUCOSE);
    const m = p.doc.getState().model;
    const flip = flipOf(m, new Set(m.atoms.map((a) => a.id)));
    if (!flip || !("moves" in flip)) throw new Error("no flip");
    p.store.getState().placeSolid(flip.moves, "flip chair");
    moved(p, 7, 0.1);
    await cleanUp(p.store);
    expectSameDrawing(p.doc.getState().model, ref);
  });

  it("a Haworth ring is kept exactly", async () => {
    const p = await laidOut(GLUCOSE);
    const m = p.doc.getState().model;
    // (the ring O first, then C1 and on round: the tool's Haworth ring laid on the ring's middle)
    const ring = [4, 5, 7, 9, 11, 3];
    const atoms = ring.map((id) => at(m, id));
    const h = haworthDrawing({ at: { x: atoms.reduce((s, a) => s + a.x, 0) / 6, y: atoms.reduce((s, a) => s + a.y, 0) / 6 }, size: 6, firstId: 1, firstBondId: 1 });
    p.store.getState().placeSolid(ring.map((id, k) => ({ id, x: h.atoms[k].x, y: h.atoms[k].y, z: h.atoms[k].z })), "haworth");
    const drawn = p.doc.getState().model;
    expect(projectionsIn(drawn).map((q) => q.kind)).toEqual(["haworth"]);
    await cleanUp(p.store);
    const now = p.doc.getState().model;
    for (const id of ring) expect([at(now, id).x, at(now, id).y, at(now, id).z]).toEqual([at(drawn, id).x, at(drawn, id).y, at(drawn, id).z]);
  });
});

describe("Clean-up of lactose with a ring atom of one unit off its place", () => {
  it("both units come out as the layout's two chairs", async () => {
    const ref = (await laidOut(LACTOSE)).doc.getState().model;
    const p = await laidOut(LACTOSE);
    moved(p, unitRings(LACTOSE)[0][2], 0.3);
    await cleanUp(p.store);
    expectSameDrawing(p.doc.getState().model, ref);
  });

  it("one unit flipped by Flip chair, a ring atom of the other moved: refused as with the flipped unit alone, nothing moved", async () => {
    // (one kept projection lays the structure's sugars flat, as a ring in perspective always has; laid out so onto the flipped chair, lactose
    // would put one atom on another - as it would with no atom moved - so Clean-up leaves it as drawn and says so)
    const p = await laidOut(LACTOSE);
    const [one, other] = unitRings(LACTOSE);
    const m = p.doc.getState().model;
    const flip = flipOf(m, new Set(one));
    if (!flip || !("moves" in flip)) throw new Error("no flip");
    p.store.getState().placeSolid(flip.moves, "flip chair");
    const flipped = p.doc.getState().model;
    await expect(cleanUp(p.store)).rejects.toThrow(/could not be laid out without putting one atom on another/);
    expect(places(p.doc.getState().model)).toEqual(places(flipped));
    moved(p, other[2], 0.3);
    const was = p.doc.getState().model;
    await expect(cleanUp(p.store)).rejects.toThrow(/could not be laid out without putting one atom on another/);
    expect(places(p.doc.getState().model)).toEqual(places(was));
  });
});

describe("what is kept as it was", () => {
  it("beta-D-mannose, which the layout draws flat, put as a chair by Draw as chair: kept; with a ring atom moved: the layout's flat ring", async () => {
    const flat = drawnFromSmiles(MANNOSE);
    const made = chairFromFlat(flat, 5);
    if (!made || "refused" in made) throw new Error("no chair");
    const ring = unitRings(MANNOSE)[0];
    const kept = pageOf(withChair(flat, made));
    const chair = kept.doc.getState().model;
    await cleanUp(kept.store);
    const now = kept.doc.getState().model;
    for (const id of ring) expect([at(now, id).x, at(now, id).y, at(now, id).z]).toEqual([at(chair, id).x, at(chair, id).y, at(chair, id).z]);

    const ref = (await laidOut(MANNOSE)).doc.getState().model;
    const damaged = pageOf(withChair(flat, made));
    moved(damaged, ring[2], 0.1);
    await cleanUp(damaged.store);
    expectSameDrawing(damaged.doc.getState().model, ref);
  });

  it("a cyclohexanol chair put down by Draw as chair, a ring atom moved: kept as it lies - no sugar", async () => {
    const flat = drawnFromSmiles("OC1CCCCC1");
    const made = chairFromFlat(flat, 2);
    if (!made || "refused" in made) throw new Error("no chair");
    const p = pageOf(withChair(flat, made));
    moved(p, 4, 0.3);
    const was = p.doc.getState().model;
    expect(sugarDepthLost(was, new Set(was.atoms.map((a) => a.id))).size).toBe(0);
    await cleanUp(p.store);
    const now = p.doc.getState().model;
    for (const id of [2, 3, 4, 5, 6, 7]) expect([at(now, id).x, at(now, id).y, at(now, id).z]).toEqual([at(was, id).x, at(was, id).y, at(was, id).z]);
  });
});
