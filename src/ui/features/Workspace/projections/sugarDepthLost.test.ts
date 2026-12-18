import { describe, expect, it } from "vitest";
import { cleanUp } from "../chem/cleanUp";
import { sameStereo } from "../chem/engineLayout";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { chairsIn } from "./chair";
import { flipOf } from "./flip";
import { haworthDrawing } from "./haworth";
import { chairFromFlat, withChair } from "./fromFlat";
import { projectionsIn } from "./rings";
import { sugarDepthLost } from "./projection";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { drawnWritten } from "../chem/drawnSmiles";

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

/** What *Clean up with options* asks with *Chairs* set to *Flat*. */
const CHAIRS_FLAT = { ...CLEAN_UP_DEFAULTS, chairs: "flat" } as const;

/**
 * Ring atom `id` put across the line through its two ring neighbours, its depth as it was - a pull so far that the drawing states the
 * other configuration at the centres beside it, as the page says when it happens.
 */
function pulledAcross(p: ReturnType<typeof pageOf>, id: number) {
  const m = p.doc.getState().model;
  const [u, v] = m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : [])).map((n) => at(m, n)).filter((a) => a.z != null);
  const a = at(m, id);
  const [dx, dy] = [v.x - u.x, v.y - u.y];
  const t = ((a.x - u.x) * dx + (a.y - u.y) * dy) / (dx * dx + dy * dy);
  p.store.getState().moveAtoms([{ id, x: 2 * (u.x + t * dx) - a.x, y: 2 * (u.y + t * dy) - a.y }], "drag");
}

/** Every distance between two atoms of the drawing other than H, in bonds, in order: the same picture, wherever it stands and whatever its atoms' ids. */
const shape = (m: Model) => {
  const heavy = m.atoms.filter((a) => a.el !== "H");
  return heavy.flatMap((a, i) => heavy.slice(i + 1).map((b) => Math.round((Math.hypot(a.x - b.x, a.y - b.y) / L) * 1e4) / 1e4)).sort((p, q) => p - q);
};
const inDepth = (m: Model) => m.atoms.filter((a) => a.z != null).length;
const wedged = (m: Model) => m.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").length;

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
    expect(sugarDepthLost(was, new Set(was.atoms.map((a) => a.id))).lost.size).toBe(6);
    await cleanUp(p.store);
    const now = p.doc.getState().model;
    expectSameDrawing(now, ref);
    expect(sameStereo(was, now)).toBe(true);
    // (one undo step puts back the drawing with the atom moved)
    p.doc.undo();
    expect(places(p.doc.getState().model)).toEqual(places(was));
  });

  it("untouched: Meno's own chair, no projection the chemist chose, drawn again the same", async () => {
    const p = await laidOut(GLUCOSE);
    const was = p.doc.getState().model;
    expect(sugarDepthLost(was, new Set(was.atoms.map((a) => a.id))).own.size).toBe(6);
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
  it.each([
    ["lactose", LACTOSE],
    ["cellobiose", "C([C@@H]1[C@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](OC([C@@H]([C@H]2O)O)O)CO)O)O)O)O"],
  ])("%s laid out, its outer unit turned over: read with every depth lost, every centre as given - a chair's lower edge is its front edge in both pictures", async (_, smiles) => {
    const m = (await laidOut(smiles)).doc.getState().model;
    // (the unit further out turned over: its ring O in front of its C-2)
    const s = factsOf(smilesInput(smiles)).sugars;
    const outer = s.units[s.chains[0].links[0].from];
    expect(at(m, outer.o + 1).z!).toBeGreaterThan(at(m, outer.atoms[1] + 1).z!);
    const lost: Model = { ...m, atoms: m.atoms.map(({ z: _z, ...a }) => a) };
    expect(sameStereo(m, lost)).toBe(true);
    expect(drawnWritten(lost).smiles).toBe(drawnWritten(m).smiles);
  });

  it("both units come out as the layout's two chairs", async () => {
    const ref = (await laidOut(LACTOSE)).doc.getState().model;
    const p = await laidOut(LACTOSE);
    moved(p, unitRings(LACTOSE)[0][2], 0.3);
    await cleanUp(p.store);
    expectSameDrawing(p.doc.getState().model, ref);
  });

  it("one unit flipped by Flip chair: that chair kept as it lies, the other unit laid out flat with wedges around it, the compound the same; so again with a ring atom of the other moved", async () => {
    // (a chair flipped is a projection the chemist chose and is kept; one kept projection lays the structure's sugars flat, as a ring in
    // perspective always has. The menu offers *Flip chair* only on a structure holding one chair, so no chain is flipped from it today:
    // the flip's moves are placed here as the tool makes them, to pin the rule for a chain that holds a chemist's projection)
    for (const k of [0, 1]) {
      const p = await laidOut(LACTOSE);
      const units = unitRings(LACTOSE);
      const [one, other] = [units[k], units[1 - k]];
      const m = p.doc.getState().model;
      const flip = flipOf(m, new Set(one));
      if (!flip || !("moves" in flip)) throw new Error("no flip");
      p.store.getState().placeSolid(flip.moves, "flip chair");
      const flipped = p.doc.getState().model;
      const check = async () => {
        const before = p.doc.getState().model;
        await cleanUp(p.store);
        const now = p.doc.getState().model;
        expect(sameStereo(before, now)).toBe(true);
        // (the flipped chair exactly as it lies, depth and all, up to a shift; nothing else in depth)
        const [dx, dy] = [at(now, one[0]).x - at(flipped, one[0]).x, at(now, one[0]).y - at(flipped, one[0]).y];
        for (const id of one) {
          expect(Math.hypot(at(now, id).x - dx - at(flipped, id).x, at(now, id).y - dy - at(flipped, id).y)).toBeLessThan(1e-6 * L);
          expect(at(now, id).z).toBeCloseTo(at(flipped, id).z!, 9);
        }
        expect(inDepth(now)).toBe(one.length);
        expect(wedged(now)).toBeGreaterThan(0);
        // (no atom of the rest on another: at least half a bond from every other atom)
        const rest = now.atoms.filter((a) => a.el !== "H" && !one.includes(a.id));
        for (const a of rest) for (const b of now.atoms) if (b.id !== a.id && b.el !== "H") expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.5 * L);
      };
      await check();
      moved(p, other[2], 0.3);
      await check();
    }
  });
});

describe("a pull that changes the configuration the drawing states", () => {
  // (pulled across its neighbours, a ring atom makes the drawing state another compound; Clean-up draws the compound now stated as the
  // layout draws it - every unit alike, nothing of the old chairs kept - the same picture as that compound's SMILES laid out afresh)
  it("lactose, the galactose unit's C1 pulled across: the compound now stated, as the layout draws it, both units chairs and nothing on anything", async () => {
    // (C1 of the galactose unit turned over: the alpha-galactoside, whose two units the layout draws as chairs, the alpha link's O clear
    // of the C2 hydroxyl - neither of the old chairs kept: before this, the glucose unit's chair stayed in depth and the other unit was
    // laid flat on top of it)
    const p = await laidOut(LACTOSE);
    pulledAcross(p, 6);
    const stated = drawnWritten(p.doc.getState().model).smiles;
    expect(stated).not.toBe(drawnWritten((await laidOut(LACTOSE)).doc.getState().model).smiles);
    await cleanUp(p.store);
    const now = p.doc.getState().model;
    const fresh = (await laidOut(stated)).doc.getState().model;
    expect(chairsIn(now, new Set(now.atoms.map((a) => a.id)))).toHaveLength(2);
    expect(inDepth(now)).toBe(inDepth(fresh));
    expect(wedged(now)).toBe(wedged(fresh));
    expect(shape(now)).toEqual(shape(fresh));
  });

  it("beta-D-glucose, C5 pulled across: the compound now stated, whose chair is not known, flat with wedges - as its SMILES laid out", async () => {
    // (C5 turned over makes the L-idopyranose; the layout knows no chair of it - its CH2OH would be axial - and draws it flat)
    const p = await laidOut(GLUCOSE);
    pulledAcross(p, 3);
    const stated = drawnWritten(p.doc.getState().model).smiles;
    await cleanUp(p.store);
    const now = p.doc.getState().model;
    const fresh = (await laidOut(stated)).doc.getState().model;
    expect(inDepth(now)).toBe(0);
    expect(wedged(now)).toBeGreaterThan(0);
    expect(shape(now)).toEqual(shape(fresh));
  });
});

describe("Clean up with options, Chairs: Flat", () => {
  it("Meno's own chair of glucose, cleaned up with Chairs Flat: flat with wedges", async () => {
    // (Meno's own chair is no projection the chemist chose: asked flat, the layout draws glucose flat, so Clean-up does)
    const p = await laidOut(GLUCOSE);
    const was = p.doc.getState().model;
    await cleanUp(p.store, null, CHAIRS_FLAT);
    const now = p.doc.getState().model;
    expect(inDepth(now)).toBe(0);
    expect(wedged(now)).toBeGreaterThan(0);
    expect(sameStereo(was, now)).toBe(true);
  });
});

describe("Draw as chair, and a ring that is no sugar's", () => {
  it("beta-D-mannose, which the layout draws flat, put as a chair by Draw as chair: kept exactly; with a ring atom moved, or cleaned up with Chairs Flat: the layout's flat drawing", async () => {
    // (the layout never draws mannose as a chair - a label it cannot clear - so a mannose chair on the page is the chemist's choice, kept;
    // pulled off its places it states no projection any more, and asked flat the standard drawing is flat)
    const flat = drawnFromSmiles(MANNOSE);
    const made = chairFromFlat(flat, 5);
    if (!made || "refused" in made) throw new Error("no chair");
    const ring = unitRings(MANNOSE)[0];
    const ref = (await laidOut(MANNOSE)).doc.getState().model;
    const kept = pageOf(withChair(flat, made));
    const chair = kept.doc.getState().model;
    await cleanUp(kept.store);
    const now = kept.doc.getState().model;
    for (const id of ring) expect([at(now, id).x, at(now, id).y, at(now, id).z]).toEqual([at(chair, id).x, at(chair, id).y, at(chair, id).z]);
    const damaged = pageOf(withChair(flat, made));
    moved(damaged, ring[2], 0.1);
    await cleanUp(damaged.store);
    expectSameDrawing(damaged.doc.getState().model, ref);
    const styled = pageOf(withChair(flat, made));
    await cleanUp(styled.store, null, CHAIRS_FLAT);
    expect(inDepth(styled.doc.getState().model)).toBe(0);
    expectSameDrawing(styled.doc.getState().model, ref);
  });

  it("a cyclohexanol chair put down by Draw as chair, a ring atom moved: kept as it lies - no sugar", async () => {
    const flat = drawnFromSmiles("OC1CCCCC1");
    const made = chairFromFlat(flat, 2);
    if (!made || "refused" in made) throw new Error("no chair");
    const p = pageOf(withChair(flat, made));
    moved(p, 4, 0.3);
    const was = p.doc.getState().model;
    expect(sugarDepthLost(was, new Set(was.atoms.map((a) => a.id))).lost.size).toBe(0);
    await cleanUp(p.store);
    const now = p.doc.getState().model;
    for (const id of [2, 3, 4, 5, 6, 7]) expect([at(now, id).x, at(now, id).y, at(now, id).z]).toEqual([at(was, id).x, at(was, id).y, at(was, id).z]);
  });
});
