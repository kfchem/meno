import { describe, expect, it } from "vitest";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import { cipMarksOf } from "../chem/cipMarks";
import { drawnWritten } from "../chem/drawnSmiles";
import { sameStereo } from "../chem/engineLayout";
import { identityOfDrawn } from "../chem/identityOf";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { ringsOf } from "../utils/rings";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { chairOf, chairsIn } from "./chair";
import { drawnFlatOn } from "./flatBeside";
import { chairsOn, flatSplit, flipsOn, ringsAmongAtoms } from "./onRings";
import { onRingsOffered, projectionOffered } from "./ringMenu";

// *Draw as chair*, *Flip chair* and *Draw flat* on the rings a menu is on (docs/EDITOR-2D.md, *Projections*): a ring right-clicked inside,
// or the rings a selection holds whole - every other ring keeping its form, the compound the same, one step to undo, no R or S shown that
// was not asked for. Each drawing is made as the page makes it, through the store, as the menu's rows run; the known answers measured.

/** alpha(1->4), two units: Glc-alpha(1->4)-Glc - drawn flat by Clean-up, its chairs drawn by hand. */
const MALTOSE = "C([C@@H]1[C@H]([C@@H]([C@H]([C@H](O1)O[C@@H]2[C@H](OC([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
/** beta(1->4), two units: Gal-beta(1->4)-Glc - drawn as chairs by Clean-up. */
const LACTOSE = "C([C@@H]1[C@@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
/** alpha(1->4), three units: Glc-alpha(1->4)-Glc-alpha(1->4)-Glc, the reducing end's C1 open. */
const MALTOTRIOSE = "OC[C@H]1O[C@H](O8)[C@H](O)[C@@H](O)[C@@H]1O.OC[C@H]1O[C@H](O7)[C@H](O)[C@@H](O)[C@@H]18.OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]17";
/** beta(1->4), four units: Glc-beta(1->4)-Glc-beta(1->4)-Glc-beta(1->4)-Glc, the reducing end's C1 open. */
const CELLOTETRAOSE =
  "OC[C@H]1O[C@@H](O8)[C@H](O)[C@@H](O)[C@@H]1O.OC[C@H]1O[C@@H](O7)[C@H](O)[C@@H](O)[C@@H]18.OC[C@H]1O[C@@H](O6)[C@H](O)[C@@H](O)[C@@H]17.OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]16";

/** A page holding the SMILES drawn flat or as Clean-up's chairs; each sugar unit's ring as the page's atom ids, in the order the core reads the units. */
function page(smiles: string, how: "flat" | "chairs") {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(drawnFromSmiles(smiles, how));
  const model = () => doc.getState().model;
  // (atom k of the SMILES is the page's k-th atom)
  const idOf = (k: number) => model().atoms[k].id;
  const units = factsOf(smilesInput(smiles)).sugars.units.map((u) => new Set(u.atoms.map(idOf)));
  const rings = units.map((u) => ringsOf(model()).find((r) => r.ids.length === u.size && r.ids.every((id) => u.has(id)))!.ids);
  return { doc, store, st: () => store.getState(), model, rings };
}
type Page = ReturnType<typeof page>;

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

/** *Draw flat* on the rings, as the menu's row runs it where another ring keeps its depth: one change. */
async function flat(p: Page, rings: readonly (readonly number[])[]) {
  expect(await drawnFlatOn(p.store, rings)).toBeNull();
}

const atOf = (m: Model) => new Map(m.atoms.map((a) => [a.id, a]));
const all = (m: Model) => new Set(m.atoms.map((a) => a.id));
/** Each ring: "chair" where it is a chair of the tool's, "flat" where no atom of it has a depth. */
const forms = (m: Model, rings: readonly (readonly number[])[]) =>
  rings.map((r) => (chairOf(m, r) ? "chair" : r.every((id) => atOf(m).get(id)!.z == null) ? "flat" : "other"));
/** How far each atom of `ids` moved from `was` to `now`, less the move of the first: zero where they moved along together. */
function offShift(was: Model, now: Model, ids: readonly number[]): number {
  const [p, q] = [atOf(was), atOf(now)];
  const d = { x: q.get(ids[0])!.x - p.get(ids[0])!.x, y: q.get(ids[0])!.y - p.get(ids[0])!.y };
  return Math.max(...ids.map((i) => Math.hypot(q.get(i)!.x - p.get(i)!.x - d.x, q.get(i)!.y - p.get(i)!.y - d.y, (q.get(i)!.z ?? 0) - (p.get(i)!.z ?? 0))));
}
/** How far the distances between the atoms of `ids` changed from `was` to `now`, the most: zero where they moved as one, turned or not. */
function offRigid(was: Model, now: Model, ids: readonly number[]): number {
  const [p, q] = [atOf(was), atOf(now)];
  const d = (m: Map<number, Model["atoms"][number]>, i: number, j: number) => Math.hypot(m.get(i)!.x - m.get(j)!.x, m.get(i)!.y - m.get(j)!.y, (m.get(i)!.z ?? 0) - (m.get(j)!.z ?? 0));
  return Math.max(...ids.flatMap((i) => ids.map((j) => Math.abs(d(p, i, j) - d(q, i, j)))));
}
/** How far the farthest atom of `ids` moved from `was` to `now`. */
const moved = (was: Model, now: Model, ids: readonly number[]) => Math.max(...ids.map((i) => Math.hypot(atOf(now).get(i)!.x - atOf(was).get(i)!.x, atOf(now).get(i)!.y - atOf(was).get(i)!.y)));
/** The compound as drawn: its identity, configuration and all, and the SMILES Meno writes of it. */
const compound = (m: Model) => [identityOfDrawn(m).text, drawnWritten(m).smiles];
/** The atoms and bonds showing their R or S, E or Z. */
const shown = (m: Model) => [...m.atoms.filter((a) => a.stereoShown), ...m.bonds.filter((b) => b.stereoShown)].map((x) => x.id);
/** Each atom's place and depth, to compare a drawing put back with the one it was. */
const places = (m: Model) => m.atoms.map((a) => [a.id, a.x, a.y, a.z ?? null]);

/** A bond as drawn: the median drawn length of the drawing's bonds. */
function bondLength(m: Model): number {
  const at = atOf(m);
  const lengths = m.bonds.map((b) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y)).sort((x, y) => x - y);
  return lengths[lengths.length >> 1];
}

/** The angle, in degrees, at each link between two of `rings` - an atom of two bonds out of them, one bond to each of two of them. */
function linkAngles(m: Model, rings: readonly (readonly number[])[]): number[] {
  const at = atOf(m);
  const near = (id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
  const ringOf = (id: number) => rings.findIndex((r) => r.includes(id));
  return m.atoms
    .filter((o) => ringOf(o.id) < 0 && near(o.id).length === 2 && near(o.id).every((n) => ringOf(n) >= 0) && ringOf(near(o.id)[0]) !== ringOf(near(o.id)[1]))
    .map((o) => {
      const [p, q] = near(o.id).map((n) => at.get(n)!);
      const [u, v] = [{ x: p.x - o.x, y: p.y - o.y }, { x: q.x - o.x, y: q.y - o.y }];
      return (Math.abs(Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y)) * 180) / Math.PI;
    });
}

/** The least distance, in bonds, between two atoms of different rings among `rings`. */
function ringsApart(m: Model, rings: readonly (readonly number[])[]): number {
  const at = atOf(m);
  const gaps = rings.flatMap((r, i) => rings.slice(i + 1).flatMap((t) => r.flatMap((a) => t.map((b) => Math.hypot(at.get(a)!.x - at.get(b)!.x, at.get(a)!.y - at.get(b)!.y)))));
  return Math.min(...gaps) / bondLength(m);
}

describe("Draw as chair on some rings: those alone drawn as chairs, every other ring keeping its form", () => {
  it("maltose, one ring of two: that ring a chair, the other flat and moved as one - the compound the same, one step back", () => {
    const p = page(MALTOSE, "flat");
    const [a, b] = p.rings;
    const was = p.model();
    expect(forms(was, p.rings)).toEqual(["flat", "flat"]);
    asChairs(p, [a]);
    const now = p.model();
    expect(forms(now, p.rings)).toEqual(["chair", "flat"]);
    // (the flat unit moved as one - turned about the link as a group is, its shape as it was: measured 0)
    expect(offRigid(was, now, b)).toBeLessThan(1e-9);
    expect(compound(now)).toEqual(compound(was));
    expect(shown(now)).toEqual([]);
    p.doc.undo();
    expect(places(p.model())).toEqual(places(was));
    // (and the other alone: one chair again, the first flat)
    asChairs(p, [b]);
    expect(forms(p.model(), p.rings)).toEqual(["flat", "chair"]);
    expect(compound(p.model())).toEqual(compound(was));
  }, measured(8000));

  it("maltotriose, the middle ring only: a chair between two flat units, each moved as one", () => {
    const p = page(MALTOTRIOSE, "flat");
    const was = p.model();
    asChairs(p, [p.rings[1]]);
    const now = p.model();
    expect(forms(now, p.rings)).toEqual(["flat", "chair", "flat"]);
    expect(offRigid(was, now, p.rings[0])).toBeLessThan(1e-9);
    expect(offRigid(was, now, p.rings[2])).toBeLessThan(1e-9);
    expect(compound(now)).toEqual(compound(was));
    expect(shown(now)).toEqual([]);
  }, measured(8000));

  it("cellotetraose, all four rings at once: drawn one by one from the reducing end outward, as Clean-up's own chairs are drawn", () => {
    const all = page(CELLOTETRAOSE, "flat");
    asChairs(all, all.rings);
    // (the units in the SMILES's order: the last is the reducing end)
    const one = page(CELLOTETRAOSE, "flat");
    for (const k of [3, 2, 1, 0]) asChairs(one, [one.rings[k]]);
    // (measured: the same drawing, 0 apart; from the other end it lies 5.37 out of shape)
    expect(offShift(one.model(), all.model(), all.model().atoms.map((a) => a.id))).toBe(0);
  }, measured(15000));

  it("a selection crossing two rings: only the ring it holds whole is drawn as a chair", () => {
    const p = page(MALTOSE, "flat");
    const [a, b] = p.rings;
    // (ring a whole, the link and half of ring b: the rings among the atoms are a alone)
    const chosen = new Set([...a, ...b.slice(0, 3)]);
    for (const x of p.model().atoms) if (x.el === "O" && p.model().bonds.some((bd) => (bd.a === x.id && a.includes(bd.b)) || (bd.b === x.id && a.includes(bd.a))) && p.model().bonds.some((bd) => (bd.a === x.id && b.includes(bd.b)) || (bd.b === x.id && b.includes(bd.a)))) chosen.add(x.id);
    const among = ringsAmongAtoms(p.model(), chosen);
    expect(among.map((r) => [...r].sort((x, y) => x - y))).toEqual([[...a].sort((x, y) => x - y)]);
    asChairs(p, among);
    expect(forms(p.model(), p.rings)).toEqual(["chair", "flat"]);
    // (both whole: both chairs, in one step)
    const before = p.model();
    asChairs(p, ringsAmongAtoms(p.model(), all(p.model())));
    expect(forms(p.model(), p.rings)).toEqual(["chair", "chair"]);
    p.doc.undo();
    expect(places(p.model())).toEqual(places(before));
  }, measured(8000));
});

describe("Flip chair on some rings: those alone flipped, every other chair as it lies", () => {
  it("lactose, Clean-up's two chairs: one flipped, the other unmoved; flipped back, the drawing it was", () => {
    const p = page(LACTOSE, "chairs");
    const [a, b] = p.rings;
    const was = p.model();
    expect(forms(was, p.rings)).toEqual(["chair", "chair"]);
    flip(p, [a]);
    const now = p.model();
    expect(forms(now, p.rings)).toEqual(["chair", "chair"]);
    // (the other chair, the side most held: not moved at all - measured 0)
    expect(moved(was, now, b)).toBeLessThan(1e-9);
    // (the flipped ring's axial and equatorial places traded: its atoms moved)
    expect(moved(was, now, a)).toBeGreaterThan(0.5);
    expect(sameStereo(was, now)).toBe(true);
    expect(compound(now)).toEqual(compound(was));
    expect(shown(now)).toEqual([]);
    p.doc.undo();
    expect(places(p.model())).toEqual(places(was));
  }, measured(8000));

  it("lactose, its galactose flipped: no atom of it nearer than a bond to the link or the glucose, but the one bound to the link", () => {
    const p = page(LACTOSE, "chairs");
    const [a] = p.rings;
    flip(p, [a]);
    const m = p.model();
    const near = (id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
    // (the link O: the atom outside ring a bound to it whose other neighbour is in the glucose ring)
    const link = m.atoms.find((x) => x.el === "O" && near(x.id).some((n) => a.includes(n)) && near(x.id).some((n) => p.rings[1].includes(n)))!.id;
    const gal = new Set([a[0]]);
    for (const q = [a[0]]; q.length; ) {
      for (const n of near(q.pop()!)) {
        if (n === link || gal.has(n)) continue;
        gal.add(n);
        q.push(n);
      }
    }
    const at = atOf(m);
    // (a bond: the median drawn length of the structure's bonds)
    const lengths = m.bonds.map((b) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y)).sort((x, y) => x - y);
    const length = lengths[lengths.length >> 1];
    const gaps = [...gal].flatMap((i) => m.atoms.filter((x) => !gal.has(x.id) && !near(i).includes(x.id)).map((x) => Math.hypot(at.get(i)!.x - x.x, at.get(i)!.y - x.y) / length));
    // (measured: 1.22 bonds; a CH2OH turned with its bond alone, not mirrored, put its O 0.94 of a bond from the link O)
    expect(Math.min(...gaps)).toBeGreaterThan(1);
  }, measured(8000));

  it("a structure of two chairs offers Flip chair on its own menu: both flipped in one step", () => {
    const p = page(LACTOSE, "chairs");
    const was = p.model();
    const offered = projectionOffered(was, { kind: "atom", id: p.rings[0][0], at: p.rings[0][0] });
    expect(offered?.flip && "moves" in offered.flip).toBe(true);
    flip(p, chairsIn(was, all(was)));
    expect(moved(was, p.model(), p.rings[0])).toBeGreaterThan(0.5);
    expect(compound(p.model())).toEqual(compound(was));
    // (both link bonds axial: drawn straight, they would put the two rings on one point - each turned by 30 degrees, the turn a bond is
    //  still read on its place by; measured: the link at 60 degrees, the rings 1.00 bond apart, where unturned they met at 0)
    expect(linkAngles(p.model(), p.rings)[0]).toBeCloseTo(60, 6);
    expect(ringsApart(p.model(), p.rings)).toBeGreaterThan(0.99);
    p.doc.undo();
    expect(places(p.model())).toEqual(places(was));
  }, measured(8000));

  it("cellotetraose, every chair flipped at once: each link opened, no two rings near, the compound the same", () => {
    const p = page(CELLOTETRAOSE, "chairs");
    const was = p.model();
    const offered = projectionOffered(was, { kind: "atom", id: p.rings[0][0], at: p.rings[0][0] });
    expect(offered?.flip && "moves" in offered.flip).toBe(true);
    flip(p, chairsIn(was, all(was)));
    expect(forms(p.model(), p.rings)).toEqual(["chair", "chair", "chair", "chair"]);
    for (const ring of p.rings) expect(moved(was, p.model(), ring)).toBeGreaterThan(0.5);
    expect(compound(p.model())).toEqual(compound(was));
    // (measured: three links, each at 60 degrees; the rings at least 1.00 bond apart)
    expect(linkAngles(p.model(), p.rings).map((a) => Math.round(a))).toEqual([60, 60, 60]);
    expect(ringsApart(p.model(), p.rings)).toBeGreaterThan(0.99);
    p.doc.undo();
    expect(places(p.model())).toEqual(places(was));
  }, measured(8000));

  it("maltose, its chairs drawn by hand: either flipped alone, the compound the same", () => {
    const p = page(MALTOSE, "flat");
    asChairs(p, p.rings);
    for (const ring of p.rings) {
      const was = p.model();
      flip(p, [ring]);
      expect(forms(p.model(), p.rings)).toEqual(["chair", "chair"]);
      expect(compound(p.model())).toEqual(compound(was));
    }
  }, measured(8000));
});

describe("Draw flat on some rings: those alone laid flat, every other ring keeping its form", () => {
  it("lactose, one unit of Clean-up's two chairs: that ring flat, the other chair as it lies - one step back", async () => {
    for (const k of [0, 1]) {
      const p = page(LACTOSE, "chairs");
      const was = p.model();
      expect(flatSplit(was, [p.rings[k]]).beside).toHaveLength(1);
      await flat(p, [p.rings[k]]);
      const now = p.model();
      expect(forms(now, p.rings)).toEqual(k === 0 ? ["flat", "chair"] : ["chair", "flat"]);
      // (the chair kept, and every atom with a depth on its side, moved along whole - measured 0)
      expect(offShift(was, now, p.rings[1 - k])).toBeLessThan(1e-9);
      expect(compound(now)).toEqual(compound(was));
      expect(shown(now)).toEqual([]);
      p.doc.undo();
      expect(places(p.model())).toEqual(places(was));
    }
  }, measured(15000));

  it("cellotetraose, two of four chairs: laid flat and drawn as chairs again, the two others as they lie, the compound the same throughout", async () => {
    const p = page(CELLOTETRAOSE, "flat");
    asChairs(p, p.rings);
    const start = p.model();
    expect(forms(start, p.rings)).toEqual(["chair", "chair", "chair", "chair"]);
    const two = [p.rings[1], p.rings[2]];
    await flat(p, two);
    const laid = p.model();
    expect(forms(laid, p.rings)).toEqual(["chair", "flat", "flat", "chair"]);
    expect(offShift(start, laid, p.rings[0])).toBeLessThan(1e-9);
    expect(offShift(start, laid, p.rings[3])).toBeLessThan(1e-9);
    expect(compound(laid)).toEqual(compound(start));
    asChairs(p, two);
    const back = p.model();
    expect(forms(back, p.rings)).toEqual(["chair", "chair", "chair", "chair"]);
    expect(offShift(laid, back, p.rings[0])).toBeLessThan(1e-9);
    expect(offShift(laid, back, p.rings[3])).toBeLessThan(1e-9);
    expect(compound(back)).toEqual(compound(start));
    expect(shown(back)).toEqual([]);
  }, measured(20000));

  it("cellotetraose, its second unit laid flat: the side holding two chairs stays where it is, the one holding one moved along whole", async () => {
    const p = page(CELLOTETRAOSE, "chairs");
    const was = p.model();
    await flat(p, [p.rings[1]]);
    const now = p.model();
    expect(forms(now, p.rings)).toEqual(["chair", "flat", "chair", "chair"]);
    // (measured: rings 3 and 4 not moved at all, ring 1 moved 8.71 and as one)
    expect(moved(was, now, [...p.rings[2], ...p.rings[3]])).toBe(0);
    expect(moved(was, now, p.rings[0])).toBeGreaterThan(1);
    expect(offShift(was, now, p.rings[0])).toBeLessThan(1e-9);
    expect(compound(now)).toEqual(compound(was));
  }, measured(15000));

  it("maltotriose, its rings drawn as chairs and the middle one laid flat: turned until its links hold and the rings stand apart", async () => {
    const p = page(MALTOTRIOSE, "flat");
    asChairs(p, p.rings);
    const was = p.model();
    await flat(p, [p.rings[1]]);
    const now = p.model();
    expect(forms(now, p.rings)).toEqual(["chair", "flat", "chair"]);
    // (measured: links at 150 and 105 degrees, the rings 1.59 bonds apart; laid as the door lays it, unturned, a link at 15 degrees and
    //  the rings 0.20 apart)
    for (const angle of linkAngles(now, p.rings)) {
      expect(angle).toBeGreaterThanOrEqual(75 - 1e-6);
      expect(angle).toBeLessThanOrEqual(150 + 1e-6);
    }
    expect(ringsApart(now, p.rings)).toBeGreaterThan(1.5);
    expect(compound(now)).toEqual(compound(was));
  }, measured(15000));

  it("the last ring in depth of a structure: laid out flat whole, as Clean-up's Draw flat lays it out", async () => {
    const p = page(MALTOSE, "flat");
    asChairs(p, [p.rings[0]]);
    const split = flatSplit(p.model(), [p.rings[0]]);
    expect([split.whole.length, split.beside.length]).toEqual([1, 0]);
    const was = p.model();
    await flat(p, [p.rings[0]]);
    expect(forms(p.model(), p.rings)).toEqual(["flat", "flat"]);
    expect(p.model().atoms.filter((a) => a.z != null)).toEqual([]);
    expect(compound(p.model())).toEqual(compound(was));
  }, measured(8000));
});

describe("R and S asked for stay through each, and none shows that was not", () => {
  it("lactose: the letters asked for on both units stay through Flip chair, Draw flat and Draw as chair on one", async () => {
    const p = page(LACTOSE, "chairs");
    const centres = p.model().atoms.filter((a) => a.stereoCentre).map((a) => a.id);
    expect(centres.length).toBeGreaterThan(0);
    p.st().setStereoShown({ atoms: centres }, true);
    const asked = cipMarksOf(p.model()).centres;
    const letters = () => centres.map((id) => cipMarksOf(p.model()).centres.get(id) ?? null);
    const want = centres.map((id) => asked.get(id) ?? null);
    flip(p, [p.rings[0]]);
    expect(letters()).toEqual(want);
    await flat(p, [p.rings[0]]);
    expect(letters()).toEqual(want);
    expect(shown(p.model()).sort((x, y) => x - y)).toEqual([...centres].sort((x, y) => x - y));
    asChairs(p, [p.rings[0]]);
    expect(letters()).toEqual(want);
  }, measured(15000));
});

describe("what a menu on some rings offers, read as it opens", () => {
  it("a flat ring: Draw as chair; a chair: Flip chair and Draw flat; a ring with its configuration not drawn: why not; none on a ring it cannot draw", () => {
    const p = page(LACTOSE, "chairs");
    const onChair = onRingsOffered(p.model(), [p.rings[0]]);
    expect([onChair?.asChair, onChair?.flip, onChair?.deep.length]).toEqual([null, true, 1]);
    const q = page(MALTOSE, "flat");
    const onFlat = onRingsOffered(q.model(), [q.rings[0]]);
    expect([onFlat?.asChair, onFlat?.flip, onFlat?.deep.length]).toEqual([true, false, 0]);
    // (what is offered is what the row then draws)
    expect(chairsOn(q.model(), [q.rings[0]])).toHaveProperty("atoms");
    expect(flipsOn(p.model(), [p.rings[0]])).toHaveProperty("moves");
    // (glucose drawn with no wedges: its centres left open)
    const open = page("OCC1OC(O)C(O)C(O)C1O", "flat");
    const asked = onRingsOffered(open.model(), open.rings)?.asChair;
    expect(asked).toHaveProperty("refused");
    expect(chairsOn(open.model(), open.rings)).toEqual(asked);
    const benzene = page("c1ccccc1", "flat");
    expect(onRingsOffered(benzene.model(), ringsOf(benzene.model()).map((r) => r.ids))).toBeNull();
  }, measured(8000));
});
