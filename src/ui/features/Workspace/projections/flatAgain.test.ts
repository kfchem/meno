import { describe, expect, it } from "vitest";
import { menuWords } from "../../../../lib/doc/stepWords";
import { cleanUp } from "../chem/cleanUp";
import { DRAWN_FLAT } from "../chem/cleanUpSaid";
import { identityOfDrawn } from "../chem/identityOf";
import { laidOnFreeIds } from "../chem/meanwhile";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Drawn, Model } from "../store/types";
import { centredAt, partToCopy, readDrawn, readRecord, recordText } from "../utils/copyPaste";
import { ringsOf } from "../utils/rings";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { chairOf } from "./chair";
import { chairFrame, flatsGivenBack } from "./flatAgain";
import { drawnFlatOn } from "./flatBeside";
import { chairsOn, flatSplit, flipsOn } from "./onRings";

// *Draw flat* after *Draw as chair* gives back the chemist's own flat drawing (docs/EDITOR-2D.md, *Projections*): the same places, the same
// wedges, while the structure is the same - moved or turned whole as the chair was, through any *Flip chair*; else laid out as before. Each
// drawing is made as the page makes it, through the store, as the menu's rows run; the known answers measured.

/** trans-4-tert-butylcyclohexan-1-ol, its OH on a wedge. */
const BUTYL = "O[C@H]1CC[C@@H](CC1)C(C)(C)C";
/** alpha-D-glucopyranose. */
const GLUCOSE = "OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O";
/** beta(1->4), two units: Glc-beta(1->4)-Glc. */
const CELLOBIOSE = "C([C@@H]1[C@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
/** A 4,4'-bi(cyclohexanol), its two rings apart: each its own chair. */
const BICYCLOHEXYL = "O[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](O)CC1";
/** Three cyclohexane rings in a row, each 1,4-trans, an OH at each end: the middle ring drawn as a chair last lies between two. */
const TERCYCLOHEXYL = "O[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](O)CC1";

/** A drawing as a hand puts it down: turned 23 degrees, off where Clean-up would put it, and not quite even (each atom a little off). */
function byHand(m: Model): Model {
  const t = (23 * Math.PI) / 180;
  const [c, s] = [Math.cos(t), Math.sin(t)];
  return { ...m, atoms: m.atoms.map((a, i) => ({ ...a, x: 3 + c * a.x - s * a.y + ((i * 7) % 5) * 0.013, y: -2 + s * a.x + c * a.y - ((i * 3) % 4) * 0.011 })) };
}

/** A page holding the SMILES drawn flat by hand (`byHand`) - or as laid out, `hand` false - and as `tweak` changes it. */
function page(smiles: string, tweak: (m: Model) => Model = (m) => m, hand = true) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(tweak(hand ? byHand(drawnFromSmiles(smiles)) : drawnFromSmiles(smiles)));
  return { doc, store, st: () => store.getState(), model: () => doc.getState().model };
}
type Page = ReturnType<typeof page>;

/** The rings of six of the page, each as atom ids round it, the one through the lowest id first. */
const sixRings = (m: Model) => ringsOf(m).filter((r) => r.ids.length === 6).map((r) => r.ids).sort((p, q) => Math.min(...p) - Math.min(...q));

/** *Draw as chair* on the rings, as the menu's row runs it: one change. */
function asChairs(p: Page, rings: readonly (readonly number[])[]) {
  const made = chairsOn(p.model(), rings);
  if (!made || "refused" in made) throw new Error(made ? made.refused : "not offered");
  expect(p.st().drawAsChair(made)).toBeNull();
}

/** *Flip chair* on the rings, as the menu's row runs it: one change. */
function flip(p: Page, rings: readonly (readonly number[])[]) {
  const f = flipsOn(p.model(), rings);
  if (!f || "refused" in f) throw new Error(f ? f.refused : "not offered");
  p.st().placeSolid(f.moves, "flip chair");
}

/** *Draw flat* on the rings, as the menu's row runs it (Workspace `runFlat`): what is kept given back, the rest laid out as before. */
async function drawFlat(p: Page, rings: readonly (readonly number[])[]) {
  const back = flatsGivenBack(p.model(), rings);
  if (back.made) p.st().giveFlatBack(back.made);
  if (!back.rest.length) return;
  const { whole, beside } = flatSplit(p.model(), back.rest);
  if (!beside.length) {
    if (whole.length) await cleanUp(p.store, whole.map((ids) => [...ids][0]), DRAWN_FLAT);
    return;
  }
  expect(await drawnFlatOn(p.store, back.rest)).toBeNull();
}

/** Whether a ring is drawn flat: none of its atoms with a depth. */
const isFlat = (m: Model, ring: readonly number[]) => ring.every((id) => m.atoms.find((a) => a.id === id)!.z == null);
/** Every atom and bond holding nothing of a drawing kept. */
const keepsNone = (m: Model) => m.atoms.every((a) => !a.flatKept) && m.bonds.every((b) => !b.flatKept);
/** A drawing with nothing of a drawing kept: what main's page holds. */
const withoutKept = (m: Model): Model => ({
  atoms: m.atoms.map(({ flatKept: _f, ...a }) => a as Atom),
  bonds: m.bonds.map(({ flatKept: _f, ...b }) => b as Bond),
});

/** The places of a drawing moved by `d` and turned by `deg` degrees about `about`, as a whole structure is turned on the page. */
function movedTurned(d: { x: number; y: number }, deg: number, about: { x: number; y: number }) {
  const t = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(t), Math.sin(t)];
  return (a: { x: number; y: number }) => ({ x: about.x + c * (a.x - about.x) - s * (a.y - about.y) + d.x, y: about.y + s * (a.x - about.x) + c * (a.y - about.y) + d.y });
}

describe("Draw flat gives back the flat drawing a chair was drawn from", () => {
  it("round trip: every place and every wedge exactly as drawn, and nothing kept after", async () => {
    // (its OH written HO, reading leftward)
    const p = page(BUTYL, (m) => ({ ...m, atoms: m.atoms.map((a) => (a.el === "O" ? { ...a, reads: "left" as const } : a)) }));
    const before = p.model();
    expect(before.atoms.filter((a) => a.reads === "left").length).toBe(1);
    // (the drawing: its OH on a wedge, its ring C-4's tBu on a hash - two wedges in all)
    expect(before.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => b.stereo)).toEqual(["up", "down"]);
    const [ring] = sixRings(before);
    asChairs(p, [ring]);
    expect(chairOf(p.model(), ring)).toBeTruthy();
    // (measured: all 11 atoms moved, its two wedges taken off - each keeps what it was)
    expect(p.model().atoms.filter((a) => a.flatKept).length).toBe(11);
    expect(p.model().bonds.filter((b) => b.flatKept).length).toBe(2);
    await drawFlat(p, [ring]);
    expect(p.model()).toEqual(before);
    expect(keepsNone(p.model())).toBe(true);
  });

  it("round trip through Flip chair, once and twice", async () => {
    for (const flips of [1, 2]) {
      const p = page(BUTYL);
      const before = p.model();
      const [ring] = sixRings(before);
      asChairs(p, [ring]);
      const chair = p.model();
      for (let i = 0; i < flips; i++) flip(p, [ring]);
      // (flipped: the ring atoms elsewhere - the ring's first atom 1.02 bonds from where it was, measured - and still a chair)
      if (flips === 1) expect(p.model().atoms.find((a) => a.id === ring[0])!.y).not.toBeCloseTo(chair.atoms.find((a) => a.id === ring[0])!.y, 3);
      expect(chairOf(p.model(), ring)).toBeTruthy();
      await drawFlat(p, [ring]);
      expect(p.model()).toEqual(before);
    }
  });

  it("moved and turned whole in between: the drawing comes back moved and turned the same way, its wedges as drawn", async () => {
    const p = page(BUTYL);
    const before = p.model();
    const [ring] = sixRings(before);
    asChairs(p, [ring]);
    const about = { x: 1, y: 2 };
    const d = { x: 4.5, y: -3.25 };
    const to = movedTurned(d, 37, about);
    p.st().placeSolid(p.model().atoms.map((a) => ({ id: a.id, ...to(a), ...(a.z != null ? { z: a.z } : {}) })), "turn");
    // (turned 37 degrees: no longer a level chair - Flip chair is not offered - but a ring with depth, Draw flat offered)
    expect(chairOf(p.model(), ring)).toBeNull();
    expect(chairFrame(ring.map((id) => p.model().atoms.find((a) => a.id === id)!))!.turn).toBeCloseTo((37 * Math.PI) / 180, 9);
    await drawFlat(p, [ring]);
    const now = new Map(p.model().atoms.map((a) => [a.id, a]));
    for (const a of before.atoms) {
      const want = to(a);
      expect(now.get(a.id)!.x).toBeCloseTo(want.x, 9);
      expect(now.get(a.id)!.y).toBeCloseTo(want.y, 9);
      expect(now.get(a.id)!.z).toBeUndefined();
    }
    expect(p.model().bonds).toEqual(before.bonds);
  });

  it("a colour put on in between is no change: the drawing comes back, the colour with it", async () => {
    const p = page(BUTYL);
    const before = p.model();
    const [ring] = sixRings(before);
    asChairs(p, [ring]);
    p.st().colourParts({ atoms: [ring[0]], bonds: [] }, "color", "#cc0000");
    await drawFlat(p, [ring]);
    const now = p.model().atoms.find((a) => a.id === ring[0])!;
    expect(now.color).toBe("#cc0000");
    expect({ x: now.x, y: now.y }).toEqual({ x: before.atoms.find((a) => a.id === ring[0])!.x, y: before.atoms.find((a) => a.id === ring[0])!.y });
    expect(withoutColour(p.model())).toEqual(before);
  });

  it("changed in between: Draw flat lays it out as before - as Clean-up's Draw flat does - and lets the drawing kept go", async () => {
    const p = page(BUTYL);
    const [ring] = sixRings(p.model());
    asChairs(p, [ring]);
    // (a methyl of the tBu taken away: an isopropyl now - another compound)
    const methyl = p.model().atoms.find((a) => a.el === "C" && p.model().bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1)!;
    p.st().deleteAtom(methyl.id);
    expect(flatsGivenBack(p.model(), [ring])).toEqual({ made: null, rest: [ring] });
    // (the same drawing with nothing kept, as main's page holds it, laid out flat as main lays it out)
    const q = page(BUTYL);
    q.doc.reset({ ...p.doc.getState(), model: withoutKept(p.model()) });
    await cleanUp(q.store, ring[0], DRAWN_FLAT);
    await drawFlat(p, [ring]);
    expect(isFlat(p.model(), ring)).toBe(true);
    expect(keepsNone(p.model())).toBe(true);
    expect(p.model()).toEqual(q.model());
  });

  it("a charge put on in between is another compound, every atom still there: laid out as before", async () => {
    const p = page(BUTYL);
    const [ring] = sixRings(p.model());
    asChairs(p, [ring]);
    p.st().stepCharge(p.model().atoms.find((a) => a.el === "O")!.id, 1);
    expect(p.model().atoms.find((a) => a.el === "O")!.charge).toBe(1);
    expect(flatsGivenBack(p.model(), [ring])).toEqual({ made: null, rest: [ring] });
  });

  it("an atom taken off and drawn again, the compound the same: not the atom that kept the drawing, laid out as before", async () => {
    const p = page(BUTYL);
    const [ring] = sixRings(p.model());
    asChairs(p, [ring]);
    const compound = identityOfDrawn(p.model()).text;
    const methyl = p.model().atoms.find((a) => a.el === "C" && p.model().bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1)!;
    const bond = p.model().bonds.find((b) => b.a === methyl.id || b.b === methyl.id)!;
    const tBu = bond.a === methyl.id ? bond.b : bond.a;
    p.st().deleteAtom(methyl.id);
    expect(p.st().bondOut(tBu, { x: methyl.x, y: methyl.y })).not.toBeNull();
    expect(identityOfDrawn(p.model()).text).toBe(compound);
    expect(flatsGivenBack(p.model(), [ring])).toEqual({ made: null, rest: [ring] });
  });

  it("two rings of one structure, only one drawn as a chair and back: the whole drawing as it was", async () => {
    for (const which of [0, 1]) {
      const p = page(BICYCLOHEXYL);
      const before = p.model();
      const rings = sixRings(before);
      asChairs(p, [rings[which]]);
      expect(isFlat(p.model(), rings[1 - which])).toBe(true);
      await drawFlat(p, [rings[which]]);
      expect(p.model()).toEqual(before);
    }
  });

  it("two rings each drawn as a chair, one after the other: Draw flat on both, or the last first, gives back the drawing as it was", async () => {
    for (const how of ["both", "last first"] as const) {
      const p = page(BICYCLOHEXYL);
      const before = p.model();
      const rings = sixRings(before);
      asChairs(p, [rings[0]]);
      asChairs(p, [rings[1]]);
      expect(rings.every((r) => chairOf(p.model(), r))).toBe(true);
      if (how === "both") await drawFlat(p, rings);
      else {
        await drawFlat(p, [rings[1]]);
        expect(isFlat(p.model(), rings[1])).toBe(true);
        expect(chairOf(p.model(), rings[0])).toBeTruthy();
        await drawFlat(p, [rings[0]]);
      }
      expect(p.model()).toEqual(before);
    }
  });

  it("a sugar drawn flat by hand through Draw as chair, Flip chair and Draw flat: its own drawing back, labels and all", async () => {
    const p = page(GLUCOSE);
    const before = p.model();
    const [ring] = sixRings(before);
    asChairs(p, [ring]);
    flip(p, [ring]);
    await drawFlat(p, [ring]);
    expect(p.model()).toEqual(before);
  });

  it("a sugar chain, each ring drawn as a chair in turn and the last flipped beside the first: Draw flat on both gives back the drawing as it was", async () => {
    for (const order of [
      [0, 1],
      [1, 0],
    ]) {
      const p = page(CELLOBIOSE);
      const before = p.model();
      const rings = sixRings(before);
      for (const i of order) asChairs(p, [rings[i]]);
      flip(p, [rings[order[1]]]);
      await drawFlat(p, rings);
      expect(p.model()).toEqual(before);
    }
  });

  it("the second chair flipped beside the first: Draw flat on it alone gives back its flat drawing beside the first, where it was", async () => {
    const p = page(CELLOBIOSE);
    const rings = sixRings(p.model());
    asChairs(p, [rings[0]]);
    const first = p.model();
    asChairs(p, [rings[1]]);
    const chair = p.model().atoms.find((a) => a.id === rings[1][0])!;
    flip(p, [rings[1]]);
    // (flipped beside the first chair: set beside it again, more than a bond from where it was drawn)
    const flipped = p.model().atoms.find((a) => a.id === rings[1][0])!;
    expect(Math.hypot(flipped.x - chair.x, flipped.y - chair.y)).toBeGreaterThan(1);
    await drawFlat(p, [rings[1]]);
    expect(chairOf(p.model(), rings[0])).toBeTruthy();
    expect(roundedPlaces(p.model())).toEqual(roundedPlaces(first));
  });

  it("an atom that must lie still moved alone in between: not given back, laid out as before", async () => {
    const p = page(CELLOBIOSE);
    const rings = sixRings(p.model());
    asChairs(p, [rings[0]]);
    asChairs(p, [rings[1]]);
    // (the second chair's drawing: two atoms of the first lie still beside it, measured - one dragged a little)
    const still = p.model().atoms.filter((a) => a.flatKept?.some((e) => e.still && !e.was && e.of === 2));
    expect(still.length).toBe(2);
    const a = still[0];
    p.st().placeSolid([{ id: a.id, x: a.x + 0.4, y: a.y + 0.3, ...(a.z != null ? { z: a.z } : {}) }], "drag");
    expect(flatsGivenBack(p.model(), [rings[1]]).made).toBeNull();
  });

  it("the middle of three chairs, drawn last, moved one beside it along: given back with it, moved and turned or scaled whole", async () => {
    const p = page(TERCYCLOHEXYL);
    const rings = sixRings(p.model());
    asChairs(p, [rings[0]]);
    asChairs(p, [rings[2]]);
    const ends = p.model();
    asChairs(p, [rings[1]]);
    // (measured: the first ring's chair moved along whole to make room - its six atoms keep where they were, with their depth)
    const along = p.model().atoms.filter((a) => a.flatKept?.some((e) => e.was?.z != null));
    expect(along.map((a) => a.id).sort((x, y) => x - y)).toEqual([...rings[0]].sort((x, y) => x - y));
    // (all of it half as large again about a point and turned 20 degrees, as a whole structure could be)
    const k = 1.5;
    const t = (20 * Math.PI) / 180;
    const [c, s] = [Math.cos(t) * k, Math.sin(t) * k];
    const to = (a: Atom) => ({ x: 2 + c * (a.x - 2) - s * (a.y + 1), y: -1 + s * (a.x - 2) + c * (a.y + 1), ...(a.z != null ? { z: a.z * k } : {}) });
    p.st().placeSolid(p.model().atoms.map((a) => ({ id: a.id, ...to(a) })), "scale");
    await drawFlat(p, [rings[1]]);
    const want: Model = { ...ends, atoms: ends.atoms.map((a) => ({ ...a, ...to(a) })) };
    expect(roundedPlaces(p.model())).toEqual(roundedPlaces(want));
  });

  it("the middle of three chairs, and the chair it moved along flipped since: not given back, that chair keeping its flip", async () => {
    // (as laid out: drawn by hand, the end chair's Flip chair is refused on main - a find of its own, recorded apart)
    const p = page(TERCYCLOHEXYL, undefined, false);
    const rings = sixRings(p.model());
    asChairs(p, [rings[0]]);
    asChairs(p, [rings[2]]);
    asChairs(p, [rings[1]]);
    flip(p, [rings[0]]);
    const depth = rings[0].map((id) => p.model().atoms.find((a) => a.id === id)!.z);
    expect(flatsGivenBack(p.model(), [rings[1]]).made).toBeNull();
    await drawFlat(p, [rings[1]]);
    expect(isFlat(p.model(), rings[1])).toBe(false);
    expect(rings[0].map((id) => p.model().atoms.find((a) => a.id === id)!.z)).toEqual(depth);
  });

  it("two rings asked together, one of them no longer a chair: neither given back, both laid out as before in one step", async () => {
    const p = page(BICYCLOHEXYL);
    const rings = sixRings(p.model());
    asChairs(p, [rings[0]]);
    asChairs(p, [rings[1]]);
    // (an atom of the first ring, bonded to no atom of the second, dragged a little: the first ring no chair)
    const second = new Set(rings[1]);
    const a = p.model().atoms.find((x) => rings[0].includes(x.id) && !p.model().bonds.some((b) => (b.a === x.id && second.has(b.b)) || (b.b === x.id && second.has(b.a))))!;
    p.st().placeSolid([{ id: a.id, x: a.x + 0.3, y: a.y + 0.2, z: a.z! }], "drag");
    expect(chairOf(p.model(), rings[0])).toBeNull();
    // (the second alone would come back; asked with the first, neither does)
    expect(flatsGivenBack(p.model(), [rings[1]]).made).not.toBeNull();
    expect(flatsGivenBack(p.model(), rings)).toEqual({ made: null, rest: rings });
  });

  it("a drawing kept whose ring has lost the part that names its chair, as a file could hold: laid out as before, nothing thrown", async () => {
    const p = page(BUTYL);
    const [ring] = sixRings(p.model());
    asChairs(p, [ring]);
    const m = p.model();
    const lost: Model = { ...m, atoms: m.atoms.map((a) => (a.flatKept ? { ...a, flatKept: a.flatKept.map(({ chair: _c, ...e }) => e) } : a)) };
    expect(flatsGivenBack(lost, [ring])).toEqual({ made: null, rest: [ring] });
  });

  it("saved and opened: Draw flat gives the drawing back", async () => {
    const p = page(BUTYL);
    const before = p.model();
    const [ring] = sixRings(before);
    asChairs(p, [ring]);
    const chair = p.model();
    const q = page(BUTYL);
    q.st().openWorkspace(readWorkspace(workspaceText(p.st()))!, true);
    expect(q.model()).toEqual(chair);
    await drawFlat(q, [ring]);
    expect(q.model()).toEqual(before);
  });

  it("copied and pasted elsewhere: Draw flat on the copy gives the drawing back where the copy is", async () => {
    const p = page(BUTYL);
    const before = p.model();
    const [ring] = sixRings(before);
    asChairs(p, [ring]);
    const copy = readRecord(recordText(partToCopy({ ...p.st(), atoms: p.model().atoms, bonds: p.model().bonds } as unknown as Drawn, { atoms: new Set(), bonds: new Set() }, ring[0])!))!;
    p.st().pasteModel(centredAt(copy, { x: 20, y: 10 }));
    const pasted = p.model().atoms.filter((a) => !before.atoms.some((b) => b.id === a.id));
    expect(pasted.length).toBe(11);
    const pastedRing = sixRings(p.model()).find((r) => r.every((id) => pasted.some((a) => a.id === id)))!;
    // (the copy's shift: where its first ring atom is from the chair's)
    const shift = { x: pasted.find((a) => a.id === pastedRing[0])!.x - p.model().atoms.find((a) => a.id === ring[0])!.x, y: pasted.find((a) => a.id === pastedRing[0])!.y - p.model().atoms.find((a) => a.id === ring[0])!.y };
    await drawFlat(p, [pastedRing]);
    const now = new Map(p.model().atoms.map((a) => [a.id, a]));
    // (each pasted atom where its original was in the flat drawing, shifted as the copy is: the copy's atoms are in the original's order)
    pasted.forEach((a, i) => {
      expect(now.get(a.id)!.x).toBeCloseTo(before.atoms[i].x + shift.x, 9);
      expect(now.get(a.id)!.y).toBeCloseTo(before.atoms[i].y + shift.y, 9);
    });
    // (its wedges as drawn; the original still the chair)
    expect(p.model().bonds.filter((b) => pasted.some((a) => a.id === b.a)).map((b) => b.stereo ?? "none")).toEqual(before.bonds.map((b) => b.stereo ?? "none"));
    expect(chairOf(p.model(), ring)).toBeTruthy();
  });

  it("undo and redo: Undo of Draw flat gives the chair back with its drawing kept; Redo the drawing again", async () => {
    const p = page(BUTYL);
    const before = p.model();
    const [ring] = sixRings(before);
    asChairs(p, [ring]);
    const chair = p.model();
    await drawFlat(p, [ring]);
    expect(p.model()).toEqual(before);
    p.doc.undo();
    expect(p.model()).toEqual(chair);
    p.doc.redo();
    expect(p.model()).toEqual(before);
    p.doc.undo();
    await drawFlat(p, [ring]);
    expect(p.model()).toEqual(before);
    // (and Undo of Draw as chair gives back the flat drawing with nothing kept)
    p.doc.undo();
    p.doc.undo();
    expect(p.model()).toEqual(before);
  });
});

describe("Clean-up gives its own best flat drawing, a drawing kept or not", () => {
  it("Clean-up's Draw flat lays a chair out exactly as main does, and lets the drawing kept go", async () => {
    const p = page(BUTYL);
    const [ring] = sixRings(p.model());
    asChairs(p, [ring]);
    const q = page(BUTYL);
    q.doc.reset({ ...p.doc.getState(), model: withoutKept(p.model()) });
    await cleanUp(p.store, ring[0], DRAWN_FLAT);
    await cleanUp(q.store, ring[0], DRAWN_FLAT);
    expect(isFlat(p.model(), ring)).toBe(true);
    expect(keepsNone(p.model())).toBe(true);
    expect(p.model()).toEqual(q.model());
  });

  it("Clean-up that keeps the chair as drawn keeps the drawing too: Draw flat then gives it back", async () => {
    const p = page(BUTYL);
    const before = p.model();
    const [ring] = sixRings(before);
    asChairs(p, [ring]);
    await cleanUp(p.store, ring[0]);
    expect(chairOf(p.model(), ring)).toBeTruthy();
    await drawFlat(p, [ring]);
    expect(p.model()).toEqual(before);
  });

  it("Draw flat on a ring where nothing can be given back, beside another chair, lets the drawing go as it lays the ring flat", async () => {
    const p = page(BICYCLOHEXYL);
    const rings = sixRings(p.model());
    asChairs(p, [rings[0]]);
    asChairs(p, [rings[1]]);
    // (the first ring's drawing holds the second ring's atoms flat: a chair now, so not given back)
    expect(flatsGivenBack(p.model(), [rings[0]]).made).toBeNull();
    await drawFlat(p, [rings[0]]);
    // (laid flat beside the chair as before: five of its atoms flat, the one bonded to the chair keeping the depth of its place there, measured)
    expect(rings[0].filter((id) => p.model().atoms.find((a) => a.id === id)!.z == null).length).toBe(5);
    expect(chairOf(p.model(), rings[0])).toBeNull();
    expect(chairOf(p.model(), rings[1])).toBeTruthy();
    // (only the second ring's drawing kept: the first's let go on every atom)
    const kept = new Set(p.model().atoms.flatMap((a) => (a.flatKept ?? []).map((e) => e.of)));
    expect(kept.size).toBe(1);
    expect(identityOfDrawn(p.model()).text).toBe(identityOfDrawn(page(BICYCLOHEXYL).model()).text);
  });
});

describe("where a chair lies", () => {
  it("one frame, from whichever atom and either way round its ring is read: never the picture turned over, half a turn off", () => {
    const p = page(BUTYL);
    const [ring] = sixRings(p.model());
    asChairs(p, [ring]);
    const atoms = ring.map((id) => p.model().atoms.find((a) => a.id === id)!);
    const frame = chairFrame(atoms)!;
    expect(frame).not.toBeNull();
    for (let from = 0; from < 6; from++) {
      for (const way of [1, -1]) {
        const read = chairFrame(atoms.map((_, i) => atoms[(from + way * i + 6) % 6]))!;
        expect(Math.cos(read.turn - frame.turn)).toBeCloseTo(1, 9);
        expect(read.scale).toBeCloseTo(frame.scale, 9);
      }
    }
  });
});

describe("what a file or a copy gives of a drawing kept", () => {
  it("reads each part that is whole and lets go of one that is not", () => {
    const drawn = readDrawn({
      atoms: [
        { id: 1, x: 0, y: 0, el: "C", flatKept: [{ of: 1, was: { x: 1, y: 2, reads: "left" }, ring: 0, chair: { structure: "k", atoms: 7, bonds: 1, x: 0, y: 0, scale: 1.5, turn: 0 } }, { of: 2, was: { x: "far" } }] },
        { id: 2, x: 1, y: 0, el: "C", flatKept: "none" },
        { id: 3, x: 2, y: 0, el: "C", flatKept: [{ of: 1, still: { x: 3, y: 4 } }] },
      ],
      bonds: [
        { id: 4, a: 1, b: 2, order: 1, flatKept: [{ of: 1, stereo: "up", narrow: "a" }] },
        { id: 5, a: 2, b: 3, order: 1, flatKept: [{ of: 1, narrow: "c" }] },
      ],
    })!;
    expect(drawn.atoms.map((a) => a.flatKept)).toEqual([
      [{ of: 1, was: { x: 1, y: 2, reads: "left" }, ring: 0, chair: { structure: "k", atoms: 7, bonds: 1, x: 0, y: 0, scale: 1.5, turn: 0 } }],
      undefined,
      [{ of: 1, still: { x: 3, y: 4 } }],
    ]);
    expect(drawn.bonds.map((b) => b.flatKept)).toEqual([[{ of: 1, stereo: "up", narrow: "a" }], undefined]);
  });
});

/** A drawing's atoms and bonds, each place to 9 places and the drawings kept left out: the same drawing, read to the page's precision. */
function roundedPlaces(m: Model) {
  const r = (v: number) => Math.round(v * 1e9) / 1e9 + 0;
  return {
    atoms: m.atoms.map(({ flatKept: _f, ...a }) => ({ ...a, x: r(a.x), y: r(a.y), ...(a.z != null ? { z: r(a.z) } : {}) })),
    bonds: m.bonds.map(({ flatKept: _f, ...b }) => b),
  };
}

/** A drawing with each colour taken off. */
function withoutColour(m: Model): Model {
  return { atoms: m.atoms.map(({ color: _c, ...a }) => a as Atom), bonds: m.bonds.map(({ color: _c, ...b }) => b as Bond) };
}

describe("what Edit, Undo says after Draw flat", () => {
  const undoSays = (p: Page) => menuWords(p.doc.history().undoLabel);

  it("Draw flat, whichever way the ring is laid flat: its drawing given back, laid out afresh, or laid flat beside another chair", async () => {
    const back = page(BUTYL);
    const [ring] = sixRings(back.model());
    asChairs(back, [ring]);
    await drawFlat(back, [ring]);
    expect(undoSays(back)).toBe("Draw flat");

    const afresh = page(GLUCOSE);
    await cleanUp(afresh.store, null);
    expect(undoSays(afresh)).toBe("Clean-up");
    const [chair] = sixRings(afresh.model());
    expect(isFlat(afresh.model(), chair)).toBe(false);
    await drawFlat(afresh, [chair]);
    expect(isFlat(afresh.model(), chair)).toBe(true);
    expect(undoSays(afresh)).toBe("Draw flat");

    const beside = page(CELLOBIOSE);
    await cleanUp(beside.store, null);
    const [one, other] = sixRings(beside.model());
    await drawFlat(beside, [one]);
    expect([isFlat(beside.model(), one), isFlat(beside.model(), other)]).toEqual([true, false]);
    expect(undoSays(beside)).toBe("Draw flat");
  });

  it("Clean-up with its chairs drawn flat is a Clean-up still; and what was drawn meanwhile leaves the step its name", async () => {
    const p = page(GLUCOSE);
    await cleanUp(p.store, null, { ...DRAWN_FLAT });
    expect(undoSays(p)).toBe("Clean-up");
    const laid = { change: { atoms: [], bonds: [] }, labels: [], drawnOut: [], step: "draw flat" as const };
    expect(laidOnFreeIds(laid, 10, 3).step).toBe("draw flat");
  });
});
