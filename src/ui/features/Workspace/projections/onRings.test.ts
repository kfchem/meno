import { describe, expect, it } from "vitest";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import { cipMarksOf } from "../chem/cipMarks";
import { drawnWritten } from "../chem/drawnSmiles";
import { sameStereo } from "../chem/sameStereo";
import { identityOfDrawn, labelsDrawnOut } from "../chem/identityOf";
import { cleanUp } from "../chem/cleanUp";
import { partOf } from "../chem/structuresIn";
import { DRAWN_FLAT } from "../chem/cleanUpSaid";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { ringsOf } from "../utils/rings";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { implicitHydrogens } from "../../../../lib/chem/molecule";
import { chairFaults } from "../../../../lib/layout/chairTurns";
import { isName } from "../../../../lib/layout/names";
import { readAs } from "../chem/drawing";
import { chairDrawing, chairOf, chairsIn, placeHeld } from "./chair";
import { drawnFlatOn } from "./flatBeside";
import { flipBeside } from "./flip";
import { chairsOn, flatSplit, flipsOn, heldBeside, LINK_FOLDED, ranksOf, ringsAmongAtoms } from "./onRings";
import { onRingsOffered, projectionOffered } from "./ringMenu";

// *Draw as chair*, *Flip chair* and *Draw flat* on the rings a menu is on (docs/EDITOR-2D.md, *Projections*): a ring right-clicked inside,
// or the rings a selection holds whole - every other ring keeping its form, the compound the same, one step to undo, no R or S shown that
// was not asked for. Each drawing is made as the page makes it, through the store, as the menu's rows run; the known answers measured.

/** alpha(1->4), two units: Glc-alpha(1->4)-Glc - drawn flat by Clean-up, its chairs drawn by hand. */
const MALTOSE = "C([C@@H]1[C@H]([C@@H]([C@H]([C@H](O1)O[C@@H]2[C@H](OC([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
/** beta(1->4), two units: Gal-beta(1->4)-Glc - drawn as chairs by Clean-up. */
const LACTOSE = "C([C@@H]1[C@@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
/** beta(1->4), two units: Glc-beta(1->4)-Glc - drawn as chairs by Clean-up. */
const CELLOBIOSE = "C([C@@H]1[C@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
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

/**
 * Each link between two of `rings`, its two bonds as Meno reads them on their chairs (./chair `placeHeld`): the place each is on, axial or
 * equatorial, and its angle, in degrees, to that place - an axial place parallel to every other axial place of its chair.
 */
function linkBonds(m: Model, rings: readonly (readonly number[])[]): { kind: string; off: number }[][] {
  const at = atOf(m);
  const near = (id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
  const ringOf = (id: number) => rings.findIndex((r) => r.includes(id));
  return m.atoms
    .filter((o) => ringOf(o.id) < 0 && near(o.id).length === 2 && near(o.id).every((n) => ringOf(n) >= 0) && ringOf(near(o.id)[0]) !== ringOf(near(o.id)[1]))
    .map((o) =>
      near(o.id).map((n) => {
        const found = chairOf(m, rings[ringOf(n)]);
        if (!found) return { kind: "no chair", off: NaN };
        const d = chairDrawing({ at: found.at, form: found.form, flip: found.flip, firstId: 1, firstBondId: 1, length: found.scale });
        const k = found.index.get(n)!;
        const held = placeHeld(d, k, at.get(n)!, o);
        if (!held) return { kind: "off its places", off: NaN };
        const [u, v] = [{ x: o.x - at.get(n)!.x, y: o.y - at.get(n)!.y }, { x: held.place.x - d.atoms[k].x, y: held.place.y - d.atoms[k].y }];
        return { kind: held.free.kind, off: (Math.abs(Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y)) * 180) / Math.PI };
      }),
    );
}

/** Every axial bond at a link: its angle, in degrees, to its chair's axial bonds - none where no link bond is axial. */
const axialOff = (m: Model, rings: readonly (readonly number[])[]) =>
  linkBonds(m, rings)
    .flat()
    .filter((b) => b.kind === "axial")
    .map((b) => b.off);

/** The labels meeting a label, or a bond not their own, on the chairs among `rings`: Clean-up's own check (lib/layout/chairTurns). */
function labelFaults(m: Model, rings: readonly (readonly number[])[]): number {
  const index = new Map(m.atoms.map((a, i) => [a.id, i]));
  const neighbours = m.atoms.map((): number[] => []);
  const orders = m.atoms.map(() => 0);
  for (const b of m.bonds) {
    const [i, j] = [index.get(b.a)!, index.get(b.b)!];
    neighbours[i].push(j);
    neighbours[j].push(i);
    orders[i] += b.order;
    orders[j] += b.order;
  }
  const el = m.atoms.map((a) => readAs(a));
  return chairFaults({
    x: m.atoms.map((a) => a.x),
    y: m.atoms.map((a) => a.y),
    el,
    hs: m.atoms.map((a, i) => (isName(el[i]) ? 0 : implicitHydrogens(el[i], orders[i], a.charge ?? 0, a.radical))),
    neighbours,
    sides: m.atoms.map((a) => a.labelSide),
    L: bondLength(m),
    units: rings.filter((r) => chairOf(m, r)).map((r) => r.map((id) => index.get(id)!)),
  }).length;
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
    // (both link bonds axial: the galactose turned over, the two chairs one above the other - measured: the link straight at 180 degrees,
    //  each bond upright on its axial place, the rings 2.00 bonds apart, where left beside each other they met at 0)
    expect(linkAngles(p.model(), p.rings)[0]).toBeCloseTo(180, 6);
    expect(Math.max(...axialOff(p.model(), p.rings))).toBeLessThan(1e-6);
    expect(ringsApart(p.model(), p.rings)).toBeGreaterThan(1.99);
    p.doc.undo();
    expect(places(p.model())).toEqual(places(was));
  }, measured(8000));

  it("cellotetraose, every chair flipped at once: each link set straight, no two rings near, the compound the same", () => {
    const p = page(CELLOTETRAOSE, "chairs");
    const was = p.model();
    const offered = projectionOffered(was, { kind: "atom", id: p.rings[0][0], at: p.rings[0][0] });
    expect(offered?.flip && "moves" in offered.flip).toBe(true);
    flip(p, chairsIn(was, all(was)));
    expect(forms(p.model(), p.rings)).toEqual(["chair", "chair", "chair", "chair"]);
    for (const ring of p.rings) expect(moved(was, p.model(), ring)).toBeGreaterThan(0.5);
    expect(compound(p.model())).toEqual(compound(was));
    // (measured: three links, each straight at 180 degrees, its two bonds upright; the rings at least 2.00 bonds apart, a staircase)
    expect(linkAngles(p.model(), p.rings).map((a) => Math.round(a))).toEqual([180, 180, 180]);
    expect(axialOff(p.model(), p.rings)).toHaveLength(6);
    expect(Math.max(...axialOff(p.model(), p.rings))).toBeLessThan(1e-6);
    expect(ringsApart(p.model(), p.rings)).toBeGreaterThan(1.99);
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

describe("Flip chair at a link: an axial bond of it upright, parallel to its chair's other axial bonds", () => {
  /** Flip the rings `which` of `p`, one change; what Meno reads of the links then, and the compound and chairs checked unchanged. */
  function flipped(p: Page, which: readonly (readonly number[])[]) {
    const was = p.model();
    flip(p, which);
    const now = p.model();
    expect(forms(now, p.rings)).toEqual(p.rings.map(() => "chair"));
    expect(sameStereo(was, now)).toBe(true);
    expect(compound(now)).toEqual(compound(was));
    expect(shown(now)).toEqual([]);
    return {
      angles: linkAngles(now, p.rings).map((a) => Math.round(a * 10) / 10),
      kinds: linkBonds(now, p.rings).map((l) => l.map((b) => b.kind)),
      axialOff: Math.max(0, ...axialOff(now, p.rings)),
      apart: Math.round(ringsApart(now, p.rings) * 100) / 100,
      faults: labelFaults(now, p.rings),
    };
  }
  /** `m` with `moves` applied, as a flip's answer gives them. */
  const applied = (m: Model, moves: readonly { id: number; x: number; y: number; z?: number }[]): Model => {
    const mv = new Map(moves.map((q) => [q.id, q]));
    return { ...m, atoms: m.atoms.map((a) => (mv.has(a.id) ? { ...a, ...mv.get(a.id)! } : a)) };
  };
  /** The depths of the atoms of `ring` in `m`. */
  const depths = (m: Model, ring: readonly number[]) => ring.map((id) => atOf(m).get(id)!.z);

  it("lactose, both chairs flipped: the galactose turned over and set above, the link straight through its O; flipped back, side by side", () => {
    const p = page(LACTOSE, "chairs");
    const was = p.model();
    const f = flipped(p, p.rings);
    // (measured: both bonds axial, each 0 degrees off its chair's axial bonds - before, each was turned 30 degrees off them, the link at
    //  60 and the rings 1.00 bond apart; now the link at 180, the rings 2.00 apart, 4 labels meeting where 5 met)
    expect(f.kinds).toEqual([["axial", "axial"]]);
    expect(f.axialOff).toBeLessThan(1e-6);
    expect(f.angles).toEqual([180]);
    expect(f.apart).toBe(2);
    expect(f.faults).toBeLessThanOrEqual(4);
    // (one step back, the drawing it was; flipped again, the chairs side by side again: the link at 150, both bonds equatorial)
    p.doc.undo();
    expect(places(p.model())).toEqual(places(was));
    flip(p, p.rings);
    const back = flipped(p, p.rings);
    expect(back.kinds).toEqual([["equatorial", "equatorial"]]);
    expect(back.angles).toEqual([150]);
    expect(back.apart).toBe(1.93);
    expect(compound(p.model())).toEqual(compound(was));
  }, measured(15000));

  it("cellobiose, both chairs flipped: the same - each CH2OH at the link drawn on its other side where a label met another there", () => {
    const p = page(CELLOBIOSE, "chairs");
    const f = flipped(p, p.rings);
    // (measured: the link at 180, both bonds upright, the rings 2.00 apart; 4 labels meeting where 5 met before - left on the side it
    //  hung, the lower unit's CH2OH met the link's O)
    expect(f.kinds).toEqual([["axial", "axial"]]);
    expect(f.axialOff).toBeLessThan(1e-6);
    expect(f.angles).toEqual([180]);
    expect(f.apart).toBe(2);
    expect(f.faults).toBeLessThanOrEqual(4);
  }, measured(15000));

  it("cellobiose with a centre drawn on a wedge in a group at the link: that group left as it hangs, the compound the same", () => {
    // (the reducing unit's CH2OH made a CH(CH3)OH, its centre drawn by a wedge: mirrored across its bond, it would read the other way)
    const p = page("C([C@@H]1[C@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)[C@@H](C)O)O)O)O)O", "chairs");
    expect(p.model().bonds.some((b) => b.stereo === "up" || b.stereo === "down")).toBe(true);
    const f = flipped(p, p.rings);
    expect(f.angles).toEqual([180]);
    expect(f.axialOff).toBeLessThan(1e-6);
  }, measured(15000));

  it("lactose and cellobiose, one chair flipped: one bond axial and upright, the other equatorial turned on its place - as before", () => {
    for (const smiles of [LACTOSE, CELLOBIOSE]) {
      for (const k of [0, 1]) {
        const p = page(smiles, "chairs");
        const f = flipped(p, [p.rings[k]]);
        // (measured: the link at 75 degrees, the axial bond 0 off its place, the rings 1.22 bonds apart: nothing turned over)
        expect(f.kinds[0].filter((x) => x === "axial")).toHaveLength(1);
        expect(f.kinds[0].filter((x) => x === "equatorial")).toHaveLength(1);
        expect(f.axialOff).toBeLessThan(1e-6);
        expect(f.angles).toEqual([75]);
        expect(f.apart).toBe(1.22);
      }
    }
  }, measured(30000));

  it("maltose, its chairs drawn by hand (an alpha link: axial in the usual chair): each way of flipping, every axial link bond upright", () => {
    // (measured: both flipped, the link at 75; the non-reducing unit alone, both bonds equatorial at 150; the reducing unit alone, both
    //  axial - set straight at 180, the rings 2.00 apart - and flipped back, the chairs side by side as they were, at 75)
    const cases = [
      { which: [0, 1], angle: 75, axial: 1 },
      { which: [0], angle: 150, axial: 0 },
      { which: [1], angle: 180, axial: 2 },
    ];
    for (const c of cases) {
      const p = page(MALTOSE, "flat");
      asChairs(p, p.rings);
      const was = p.model();
      const f = flipped(
        p,
        c.which.map((k) => p.rings[k]),
      );
      expect(f.angles).toEqual([c.angle]);
      expect(f.kinds[0].filter((x) => x === "axial")).toHaveLength(c.axial);
      expect(f.axialOff).toBeLessThan(1e-6);
      expect(f.apart).toBeGreaterThan(1.2);
      if (c.angle !== 180) continue;
      expect(f.apart).toBe(2);
      const back = flipped(
        p,
        c.which.map((k) => p.rings[k]),
      );
      expect(back.angles).toEqual([75]);
      // (both rings where they were: measured 0 - only the reducing unit's CH2OH stays drawn on the side it was moved to)
      for (const ring of p.rings) expect(moved(was, p.model(), ring)).toBeLessThan(1e-9);
    }
  }, measured(30000));

  it("maltotriose, every chair flipped: no link both axial, each as before; its middle chair alone: that link set straight", () => {
    const p = page(MALTOTRIOSE, "flat");
    asChairs(p, p.rings);
    const f = flipped(p, p.rings);
    // (measured: the links at 75 and 75, each one bond axial and upright, the rings 1.22 apart)
    expect(f.angles).toEqual([75, 75]);
    expect(f.axialOff).toBeLessThan(1e-6);
    expect(f.apart).toBe(1.22);
    const q = page(MALTOTRIOSE, "flat");
    asChairs(q, q.rings);
    const g = flipped(q, [q.rings[1]]);
    // (measured: one link straight at 180, its bonds upright; the other at 150, both bonds equatorial; the rings 1.93 apart)
    expect([...g.angles].sort((x, y) => x - y)).toEqual([150, 180]);
    expect(g.axialOff).toBeLessThan(1e-6);
    expect(g.apart).toBe(1.93);
  }, measured(30000));

  it("cellotetraose, every chair flipped, Clean-up's chairs and chairs drawn by hand: each link straight, every axial link bond upright", () => {
    for (const how of ["chairs", "flat"] as const) {
      const p = page(CELLOTETRAOSE, how);
      if (how === "flat") asChairs(p, p.rings);
      const f = flipped(p, p.rings);
      // (measured: three links at 180, six bonds upright, the rings 2.00 apart; 8 labels meeting, where turned 30 degrees off their
      //  places 9 met on Clean-up's chairs and 10 on those drawn by hand)
      expect(f.angles).toEqual([180, 180, 180]);
      expect(f.kinds.flat().every((x) => x === "axial")).toBe(true);
      expect(f.axialOff).toBeLessThan(1e-6);
      expect(f.apart).toBe(2);
      expect(f.faults).toBeLessThanOrEqual(8);
    }
  }, measured(30000));

  it("two axial link bonds, one side marked so that it would not read the same turned over - a wedge, a bold bond or depth not a chair's: the other side turned over; both marked: nothing flipped, and why", () => {
    const p = page(LACTOSE, "chairs");
    const was = p.model();
    const near = (id: number) => was.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
    // (each unit's CH2OH: its C off the ring bound to a ring C, its O beyond)
    const [c6, o6] = [0, 1].map((k) => {
      const c = p.rings[k].flatMap(near).find((id) => !p.rings[k].includes(id) && atOf(was).get(id)!.el === "C")!;
      return [c, near(c).find((id) => !p.rings[k].includes(id))!];
    }).reduce<[number[], number[]]>(([cs, os], [c, o]) => [[...cs, c], [...os, o]], [[], []]);
    const on = (k: number, b: Model["bonds"][number]) => (b.a === c6[k] && b.b === o6[k]) || (b.a === o6[k] && b.b === c6[k]);
    const wedged = (ks: number[]): Model => ({ ...was, bonds: was.bonds.map((b) => (ks.some((k) => on(k, b)) ? { ...b, stereo: "up", narrow: c6[ks.find((k) => on(k, b))!] } : b)) });
    const bold = (ks: number[]): Model => ({ ...was, bonds: was.bonds.map((b) => (ks.some((k) => on(k, b)) ? { ...b, display: "bold" } : b)) });
    const deep = (ks: number[]): Model => ({ ...was, atoms: was.atoms.map((a) => (ks.some((k) => o6[k] === a.id) ? { ...a, z: 0.3 } : a)) });
    for (const marked of [wedged, bold, deep]) {
      for (const k of [0, 1]) {
        // (one unit marked: the link set straight all the same, the other unit turned over - the marked one as its own flip draws it)
        const m = marked([k]);
        const both = flipsOn(m, p.rings);
        if (!both || "refused" in both) throw new Error("refused");
        const now = applied(m, both.moves);
        expect(linkAngles(now, p.rings).map((a) => Math.round(a * 10) / 10)).toEqual([180]);
        expect(Math.max(...axialOff(now, p.rings))).toBeLessThan(1e-6);
        expect(compound(now)).toEqual(compound(m));
        // (each ring's depths: the marked one's as its flip alone gives them, the other's those of its flip alone negated - turned over)
        const alone = (j: number) => {
          const f = flipsOn(m, [p.rings[j]]);
          if (!f || "refused" in f) throw new Error("refused");
          return depths(applied(m, f.moves), p.rings[j]);
        };
        expect(depths(now, p.rings[k])).toEqual(alone(k));
        expect(depths(now, p.rings[1 - k])).toEqual(alone(1 - k).map((z) => -z!));
      }
      // (both marked: neither side reads the same turned over - nothing flipped, and Meno says why; each chair alone still flips)
      expect(flipsOn(marked([0, 1]), p.rings)).toEqual({ refused: LINK_FOLDED });
      for (const ring of p.rings) expect(flipsOn(marked([0, 1]), [ring])).toHaveProperty("moves");
    }
  }, measured(20000));

  it("one chair flipped, its link left within its bounds: the link and every group at it as the flip beside the rest draws them", () => {
    for (const smiles of [LACTOSE, CELLOBIOSE]) {
      const p = page(smiles, "chairs");
      const m = p.model();
      const part = partOf(m, new Set(m.atoms.map((a) => a.id)));
      for (const ring of p.rings) {
        const own = flipBeside(m, ring, heldBeside(part, [ring]), ranksOf(part));
        const f = flipsOn(m, [ring]);
        if (!own || !f || "refused" in f) throw new Error("not flipped");
        // (measured: the link at 75, within its bounds - nothing set again, no CH2OH at it mirrored)
        expect(linkAngles(applied(m, f.moves), p.rings).map((a) => Math.round(a * 10) / 10)).toEqual([75]);
        expect(f.moves.map((q) => q.id).sort((x, y) => x - y)).toEqual([...own.keys()].sort((x, y) => x - y));
        for (const q of f.moves) expect(Math.hypot(q.x - own.get(q.id)!.x, q.y - own.get(q.id)!.y)).toBeLessThan(1e-9);
      }
    }
  }, measured(20000));

  it("a group mirrored at a link holds no ring: two chairs each holding two CH2OH, both flipped twice, each ring still a chair", () => {
    const p = page("OCC1(CO)CCC(CC1)OC1CCC(CO)(CO)CC1", "flat");
    const rings = ringsOf(p.model()).map((r) => r.ids);
    asChairs(p, rings);
    expect(forms(p.model(), rings)).toEqual(["chair", "chair"]);
    const was = p.model();
    flip(p, rings);
    flip(p, rings);
    // (measured: the link at 105, the rings 1.00 bond apart, both chairs - a ring mirrored across a bond as a group would be read as none)
    expect(forms(p.model(), rings)).toEqual(["chair", "chair"]);
    expect(linkAngles(p.model(), rings).map((a) => Math.round(a))).toEqual([105]);
    expect(compound(p.model())).toEqual(compound(was));
  }, measured(15000));

  it("two chairs flipped together, their link set straight: the reducing end drawn as its own flip draws it, the unit beyond it turned over", () => {
    for (const smiles of [LACTOSE, CELLOBIOSE]) {
      const p = page(smiles, "chairs");
      const drawn = p.model();
      const at = atOf(drawn);
      const near = (id: number) => drawn.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
      // (the reducing unit: the one whose ring C beside the ring O holds an OH - an O bound to nothing else)
      const r = p.rings.findIndex((ring) =>
        ring.some(
          (id) =>
            at.get(id)!.el === "C" &&
            near(id).some((n) => ring.includes(n) && at.get(n)!.el === "O") &&
            near(id).some((n) => !ring.includes(n) && at.get(n)!.el === "O" && near(n).length === 1),
        ),
      );
      expect(r).toBeGreaterThanOrEqual(0);
      // (the same drawing with its bonds listed the other way round, so that which end of the link is read first does not decide)
      for (const m of [drawn, { ...drawn, bonds: [...drawn.bonds].reverse() }]) {
        const both = flipsOn(m, p.rings);
        if (!both || "refused" in both) throw new Error("refused");
        const now = applied(m, both.moves);
        expect(linkAngles(now, p.rings).map((a) => Math.round(a * 10) / 10)).toEqual([180]);
        const alone = (j: number) => {
          const f = flipsOn(m, [p.rings[j]]);
          if (!f || "refused" in f) throw new Error("refused");
          return depths(applied(m, f.moves), p.rings[j]);
        };
        expect(depths(now, p.rings[r])).toEqual(alone(r));
        expect(depths(now, p.rings[1 - r])).toEqual(alone(1 - r).map((z) => -z!));
      }
    }
  }, measured(20000));

  it("a chair linked to a ring drawn flat, the chair flipped: its bond upright, the flat ring's bond turned at most 30 degrees into the bounds", () => {
    // (1,4-bis(cyclohexyloxy)cyclohexane: its two end rings drawn as chairs, the middle one flat)
    const p = page("C1CCC(CC1)OC1CCC(CC1)OC1CCCCC1", "flat");
    const rings = ringsOf(p.model()).map((r) => r.ids);
    asChairs(p, rings);
    const ends = rings.filter((r) => chairOf(p.model(), r));
    expect(ends).toHaveLength(2);
    for (const [k, end] of ends.entries()) {
      const was = p.model();
      flip(p, [end]);
      const now = p.model();
      expect(compound(now)).toEqual(compound(was));
      // (measured: the flipped chair's link bond axial, upright; the link at 135 degrees, its flat ring's bond turned 30 degrees, where left
      //  on its place the link would stand at 165, out of its bounds; the other link as it was, at 90 or 120)
      const angles = linkAngles(now, rings).map((a) => Math.round(a));
      expect(angles).toEqual(k === 0 ? [135, 90] : [120, 135]);
      expect(axialOff(now, rings)).toHaveLength(1);
      expect(axialOff(now, rings)[0]).toBeLessThan(1e-6);
      p.doc.undo();
    }
    // (both end chairs flipped at once: the flat ring's bond at the second link turned too, the link's O moved with it - measured: both
    //  links at 135, where left on its place the second would stand at 165)
    flip(p, ends);
    expect(linkAngles(p.model(), rings).map((a) => Math.round(a))).toEqual([135, 135]);
    expect(axialOff(p.model(), rings)).toHaveLength(2);
    expect(Math.max(...axialOff(p.model(), rings))).toBeLessThan(1e-6);
  }, measured(15000));

  it("maltose, its chairs drawn by hand, one chair flipped after the other: as both flipped at once; both, then one: the link straight, its reducing end's open C1 never turned over", () => {
    // (measured: the reducing unit, then the other - the link at 75, as both flipped at once; both, then the non-reducing unit - both bonds
    //  axial, the link straight, the rings 2.00 apart: the reducing unit's C1, its configuration open and drawn on a wavy bond, does not read
    //  the same turned over, so the other unit is turned over in its stead)
    const atOnce = page(MALTOSE, "flat");
    asChairs(atOnce, atOnce.rings);
    const both = flipped(atOnce, atOnce.rings);
    const p = page(MALTOSE, "flat");
    asChairs(p, p.rings);
    flipped(p, [p.rings[1]]);
    const then = flipped(p, [p.rings[0]]);
    expect(then.angles).toEqual(both.angles);
    expect(then.angles).toEqual([75]);
    expect(then.kinds).toEqual(both.kinds);
    expect(then.axialOff).toBeLessThan(1e-6);
    expect(then.apart).toBe(1.22);
    const q = page(MALTOSE, "flat");
    asChairs(q, q.rings);
    flipped(q, q.rings);
    const back = flipped(q, [q.rings[0]]);
    expect(back.angles).toEqual([180]);
    expect(back.kinds[0]).toEqual(["axial", "axial"]);
    expect(back.axialOff).toBeLessThan(1e-6);
    expect(back.apart).toBe(2);
  }, measured(20000));

  it("two chairs flipped twice - an ether, and a link between two carbons each holding a CH2OH: no atom on another, the rings a bond apart at least", () => {
    for (const smiles of ["C1CCC(CC1)OC1CCCCC1", "C1CCC(CC1)(CO)OC1(CO)CCCCC1"]) {
      const p = page(smiles, "flat");
      const rings = ringsOf(p.model()).map((r) => r.ids);
      asChairs(p, rings);
      expect(forms(p.model(), rings)).toEqual(["chair", "chair"]);
      const was = p.model();
      const nearest = (m: Model) => {
        const at = m.atoms.map((a) => [a.x, a.y]);
        return Math.min(...at.flatMap(([x, y], i) => at.slice(i + 1).map(([u, v]) => Math.hypot(x - u, y - v)))) / bondLength(m);
      };
      // (measured: both flipped - the link straight, the rings 2.00 apart)
      flip(p, rings);
      expect(linkAngles(p.model(), rings).map((a) => Math.round(a))).toEqual([180]);
      expect(ringsApart(p.model(), rings)).toBeCloseTo(2, 9);
      // (both again: the link at 135 as drawn, the rings 1.00 apart - set otherwise, the far chair turned over, they would stand 0.61 apart)
      const twice = p.model();
      flip(p, rings);
      expect(linkAngles(p.model(), rings).map((a) => Math.round(a))).toEqual([135]);
      expect(ringsApart(p.model(), rings)).toBeGreaterThan(1 - 1e-9);
      expect(compound(p.model())).toEqual(compound(was));
      p.doc.undo();
      expect(places(p.model())).toEqual(places(twice));
      // (then one of them: as the other flipped alone from the drawing - measured: the ether at 150, the rings 1.67 apart; the CH2OH pair at
      //  105, 1.52 apart, no two atoms within half a bond, where turned over instead its two CH2OH carbons would lie on one point)
      flip(p, [rings[1]]);
      const one = page(smiles, "flat");
      asChairs(one, rings);
      flip(one, [rings[0]]);
      const angle = linkAngles(p.model(), rings).map((a) => Math.round(a));
      expect(angle).toEqual(linkAngles(one.model(), rings).map((a) => Math.round(a)));
      expect(angle).toEqual([smiles.includes("CO") ? 105 : 150]);
      expect(Math.round(ringsApart(p.model(), rings) * 100) / 100).toBe(Math.round(ringsApart(one.model(), rings) * 100) / 100);
      expect(nearest(p.model())).toBeGreaterThan(0.5);
      expect(compound(p.model())).toEqual(compound(was));
    }
  }, measured(20000));

  it("an atom drawn straight between two rings that are no chairs (an aryl-Hg-aryl, linear): left straight when a chair of its structure flips", () => {
    const p = page("C1CCC(CC1)c1ccc(cc1)[Hg]c1ccccc1", "flat");
    const rings = ringsOf(p.model()).map((r) => r.ids);
    const chair = rings.find((r) => {
      const made = chairsOn(p.model(), [r]);
      return made && !("refused" in made);
    })!;
    asChairs(p, [chair]);
    const m0 = p.model();
    expect(chairOf(m0, chair)).not.toBeNull();
    const hg = m0.atoms.find((a) => a.el === "Hg")!;
    const [r, f] = m0.bonds.filter((b) => b.a === hg.id || b.b === hg.id).map((b) => (b.a === hg.id ? b.b : b.a));
    const at = atOf(m0);
    // (the far phenyl turned about the Hg until its C-Hg-C stands at 180 degrees, as a linear Hg is drawn)
    const [ring] = rings.filter((x) => x.includes(f));
    const turn = Math.atan2(hg.y - at.get(r)!.y, hg.x - at.get(r)!.x) - Math.atan2(at.get(f)!.y - hg.y, at.get(f)!.x - hg.x);
    const [c, sn] = [Math.cos(turn), Math.sin(turn)];
    p.st().placeSolid(
      ring.map((id) => {
        const a = at.get(id)!;
        return { id, x: hg.x + (a.x - hg.x) * c - (a.y - hg.y) * sn, y: hg.y + (a.x - hg.x) * sn + (a.y - hg.y) * c };
      }),
      "turn",
    );
    const straight = p.model();
    expect(linkAngles(straight, rings).map((a) => Math.round(a * 1e6) / 1e6)).toEqual([180]);
    flip(p, [chair]);
    // (the aryl-Hg-aryl moved along as one with the chair's bond, its Hg straight as drawn)
    expect(linkAngles(p.model(), rings).map((a) => Math.round(a * 1e6) / 1e6)).toEqual([180]);
    expect(offRigid(straight, p.model(), [hg.id, ...rings.filter((x) => x !== chair).flat()])).toBeLessThan(1e-9);
    expect(compound(p.model())).toEqual(compound(straight));
  }, measured(15000));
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
  it("rings of two structures at once: one laid out flat whole beside one that keeps a chair has its label drawn out, as Draw flat on it alone", async () => {
    const withLabel = (smiles: string, label: string) => {
      const m = drawnFromSmiles(smiles);
      return { ...m, atoms: m.atoms.map((a, i) => (i === 0 ? { ...a, el: label } : a)) };
    };
    // (4'-X-bi(cyclohexan)-4-ol, X its label; 4-X-cyclohexane-1-carboxylic acid, out to its right; every ring a chair)
    for (const [label, drawn] of [["OMe", "O O O"], ["NHAc", "N O O O"], ["OTs", "O O OTs"]] as const) {
      const [two, alone] = [0, 1].map((k) => {
        const doc = createWorkspaceDocument();
        const store = createEditorStore(doc);
        connectStoreToDocument(store, doc);
        const acid = withLabel("C[C@H]1CC[C@@H](CC1)C(=O)O", label);
        const rest = withLabel("C[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](O)CC1", label);
        const right = { atoms: acid.atoms.map((a) => ({ ...a, id: a.id + 5000, x: a.x + 40 })), bonds: acid.bonds.map((b) => ({ ...b, id: b.id + 5000, a: b.a + 5000, b: b.b + 5000, ...(b.narrow != null ? { narrow: b.narrow + 5000 } : {}) })) };
        const model = k ? right : { atoms: [...rest.atoms, ...right.atoms], bonds: [...rest.bonds, ...right.bonds] };
        doc.reset({ ...doc.getState(), model, nextId: 20000 });
        const p = { doc, store, st: () => store.getState(), model: () => doc.getState().model, rings: ringsOf(model).map((r) => r.ids) };
        asChairs(p, p.rings);
        return p;
      });
      const acidOf = (m: Model) => partOf(m, new Set(m.atoms.filter((a) => a.x > 25).map((a) => a.id)));
      const compoundOf = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
      const was = two.model();
      const ring = (p: { rings: readonly (readonly number[])[] }) => p.rings.find((r) => Math.min(...r) > 5000)!;
      const other = two.rings.find((r) => Math.min(...r) < 5000)!;
      const split = flatSplit(was, [other, ring(two)]);
      expect([split.whole.length, split.beside.length], label).toEqual([1, 1]);
      await flat(two, [other, ring(two)]);
      await cleanUp(alone.store, Math.min(...ring(alone)), DRAWN_FLAT);
      const heavy = (m: Model) => m.atoms.map((a) => a.el).filter((el) => el !== "C" && el !== "H").sort().join(" ");
      expect(heavy(acidOf(two.model())), label).toBe(drawn);
      expect(acidOf(two.model()), label).toEqual(alone.model());
      expect(compoundOf(two.model()), label).toBe(compoundOf(was));
      two.doc.undo();
      expect(two.model(), label).toEqual(was);
    }
  }, measured(1_100));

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
