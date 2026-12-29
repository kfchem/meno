import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { GROUP_TURN, LABEL_CLEARANCE } from "../../../../lib/layout/chairTurns";
import { layout2D, measureLaidOut } from "../../../../lib/layout/engine";
import { hydrogenWritten } from "../../../../lib/layout/metrics";
import { bondsFromRight, hydrogenSpot, isName, nameBox, rowSideFree, type Box } from "../../../../lib/layout/names";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import { sameStereo } from "../chem/engineLayout";
import { identityOfDrawn } from "../chem/identityOf";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { chairDrawing, chairOf, chairsIn, placeHeld } from "./chair";
import { withChair } from "./fromFlat";
import { chairOffered } from "./ringMenu";

// On a sugar's chairs no two labels meet (docs/EDITOR-2D.md, *Projections*; docs/LAYOUT-2D.md, *Sugars and nucleosides*): every two
// labels at least the page's label clearance apart, measured on the boxes the page draws them in - as Clean-up draws the chairs (Chairs:
// Auto) and as *Draw as chair* draws them ring by ring, from either end of a chain. Each structure written as its SMILES, drawn flat as
// Clean-up draws it with its sugars flat, atom k of the SMILES with id k + 1; the known answers measured.

/** beta(1->4), two units: Gal-beta(1->4)-Glc. */
const LACTOSE = "C([C@@H]1[C@@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
/** beta(1->4), two units: Glc-beta(1->4)-Glc, the reducing end's C1 open. */
const CELLOBIOSE = "C([C@@H]1[C@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](OC([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
/** beta(1->4), four units, the reducing end's C1 open. */
const CELLOTETRAOSE =
  "OC[C@H]1O[C@@H](O8)[C@H](O)[C@@H](O)[C@@H]1O.OC[C@H]1O[C@@H](O7)[C@H](O)[C@@H](O)[C@@H]18.OC[C@H]1O[C@@H](O6)[C@H](O)[C@@H](O)[C@@H]17.OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]16";
/** alpha(1->4), two units: Glc-alpha(1->4)-Glc, the reducing end's C1 open. */
const MALTOSE = "C([C@@H]1[C@H]([C@@H]([C@H]([C@H](O1)O[C@@H]2[C@H](OC([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
/** alpha(1->4), three units, the reducing end's C1 open. */
const MALTOTRIOSE = "OC[C@H]1O[C@H](O8)[C@H](O)[C@@H](O)[C@@H]1O.OC[C@H]1O[C@H](O7)[C@H](O)[C@@H](O)[C@@H]18.OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]17";
/** alpha(1->4), four units, the reducing end's C1 open. */
const MALTOTETRAOSE =
  "OC[C@H]1O[C@H](O8)[C@H](O)[C@@H](O)[C@@H]1O.OC[C@H]1O[C@H](O7)[C@H](O)[C@@H](O)[C@@H]18.OC[C@H]1O[C@H](O6)[C@H](O)[C@@H](O)[C@@H]17.OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]16";
/** Glc-alpha(1->2)-beta-Fru: a pyranose and a furanose, which has no chair. */
const SUCROSE = "C([C@@H]1[C@H]([C@@H]([C@H]([C@H](O1)O[C@]2([C@H]([C@@H]([C@H](O2)CO)O)O)CO)O)O)O)O";

/** A gibberellin: a structure with no sugar whose OH on an upright bond the layout reads HO. */
const GIBBERELLIC_ACID = "C[C@@]12[C@H](C=C[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O";

const L = NOMINAL_BOND_LENGTH;
const all = (m: Model) => new Set(m.atoms.map((a) => a.id));

/** Each atom's neighbours by id, and its H as the SMILES gives them (atom k of the SMILES with id k + 1). */
function bondsOf(m: Model, smiles: string) {
  const near = new Map<number, number[]>();
  for (const b of m.bonds) {
    near.set(b.a, [...(near.get(b.a) ?? []), b.b]);
    near.set(b.b, [...(near.get(b.b) ?? []), b.a]);
  }
  const hs = new Map(smilesInput(smiles).atoms.map((a, i) => [i + 1, a.hs ?? 0]));
  return { near, hs };
}

/**
 * The boxes the page draws an atom's label in, in bonds: its symbol, and its H with its count where the page writes it - on its row on the
 * side it is put to read where that side is free (`Atom.reads`, names `rowSideFree`), else where its bonds and the chemist's side put it.
 */
function labelBoxes(m: Model, smiles: string, id: number): Box[] {
  const { near, hs } = bondsOf(m, smiles);
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const a = at.get(id)!;
  const ways = (near.get(id) ?? []).map((b) => {
    const q = at.get(b)!;
    const d = Math.hypot(q.x - a.x, q.y - a.y) || 1;
    return { x: (q.x - a.x) / d, y: (q.y - a.y) / d };
  });
  const abs = (b: Box, o = { x: 0, y: 0 }): Box => ({ x0: a.x / L + o.x + b.x0, x1: a.x / L + o.x + b.x1, y0: a.y / L + o.y + b.y0, y1: a.y / L + o.y + b.y1 });
  if (isName(a.el)) return [abs(nameBox(a.el, bondsFromRight(ways)))];
  const out = [abs(nameBox(a.el, false))];
  const h = hs.get(id) ?? 0;
  if (h > 0 && ways.length) {
    const read = a.reads;
    const spot = !a.labelSide && read && rowSideFree(ways, read) ? { x: read === "left" ? -0.5 : 0.5, y: 0 } : hydrogenSpot(ways, a.labelSide);
    const hb = nameBox("H", false);
    out.push(abs({ ...hb, x1: hb.x1 + (h > 1 ? 0.28 : 0) }, hydrogenWritten(spot, h)));
  }
  return out;
}

/** The least gap, in bonds, between the labels of any two atoms of the drawing not bonded to each other: the two that come nearest. */
function leastLabelGap(m: Model, smiles: string): { gap: number; pair: string } {
  const { near } = bondsOf(m, smiles);
  const labelled = m.atoms.filter((a) => a.el !== "C" && a.el !== "H");
  const boxes = new Map(labelled.map((a) => [a.id, labelBoxes(m, smiles, a.id)]));
  let least = { gap: Infinity, pair: "" };
  for (const [i, a] of labelled.entries()) {
    for (const b of labelled.slice(i + 1)) {
      if (near.get(a.id)?.includes(b.id)) continue;
      for (const u of boxes.get(a.id)!)
        for (const v of boxes.get(b.id)!) {
          const gap = Math.max(v.x0 - u.x1, u.x0 - v.x1, v.y0 - u.y1, u.y0 - v.y1);
          if (gap < least.gap) least = { gap, pair: `${a.el}${a.id}-${b.el}${b.id}` };
        }
    }
  }
  return least;
}

/** Each sugar unit's ring by id, and the order Draw as chair takes them in from the chain's reducing end outward. */
function unitsOf(smiles: string) {
  const s = factsOf(smilesInput(smiles)).sugars;
  const rings = s.units.map((u) => u.atoms.map((i) => i + 1));
  const six = s.units.flatMap((u, k) => (u.atoms.length === 6 ? [k] : []));
  if (!s.chains.length || six.length < s.units.length) return { rings, fromReducing: six };
  const c = s.chains[0];
  const order = [c.reducing];
  while (order.length < s.units.length) for (const l of c.links) if (order.includes(l.to) && !order.includes(l.from)) order.push(l.from);
  return { rings, fromReducing: order };
}

/** `smiles` drawn flat, then each unit's ring of `order` drawn as a chair by hand in turn (Draw as chair, right-clicked at its C2). */
function byHand(smiles: string, order: readonly number[]): Model {
  const { rings } = unitsOf(smiles);
  let m = drawnFromSmiles(smiles);
  for (const k of order) {
    const made = chairOffered(m, { kind: "atom", id: rings[k][1], at: rings[k][1] });
    if (!made || "refused" in made) throw new Error(`ring ${k}: ${made ? made.refused : "not offered"}`);
    m = withChair(m, made);
  }
  return m;
}

/** `smiles` drawn flat, then its one ring, a carbocycle, drawn as a chair by hand (Draw as chair) at its atom `asked`. */
function carbocycleByHand(smiles: string, asked = 0): Model {
  const m = drawnFromSmiles(smiles);
  const ring = factsOf(smilesInput(smiles)).rings[0].map((i) => i + 1);
  const made = chairOffered(m, { kind: "atom", id: ring[asked], at: ring[asked] });
  if (!made || "refused" in made) throw new Error(made ? made.refused : "not offered");
  return withChair(m, made);
}

/** How far, in degrees, each group's bond on each chair of `m` stands off its place, as the tools read it (`placeHeld`); NaN where on none. */
function turnsOffPlace(m: Model): number[] {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const near = (x: number) => m.bonds.flatMap((b) => (b.a === x ? [b.b] : b.b === x ? [b.a] : []));
  return chairsIn(m, all(m)).flatMap((ring) => {
    const found = chairOf(m, ring)!;
    const d = chairDrawing({ at: found.at, form: found.form, flip: found.flip, firstId: 1, firstBondId: 1, length: found.scale });
    return ring.flatMap((r) =>
      near(r)
        .filter((x) => !ring.includes(x))
        .map((x) => {
          const place = placeHeld(d, found.index.get(r)!, at.get(r)!, at.get(x)!);
          if (!place) return NaN;
          const [w, v] = [place.direction, { x: at.get(x)!.x - at.get(r)!.x, y: at.get(x)!.y - at.get(r)!.y }];
          return (Math.atan2(w.x * v.y - w.y * v.x, w.x * v.x + w.y * v.y) * 180) / Math.PI;
        }),
    );
  });
}

/** What a drawing states, as the page's guard reads it: the same compound, every centre as the flat drawing of the SMILES states it. */
function statesAsGiven(m: Model, smiles: string) {
  const flat = drawnFromSmiles(smiles);
  expect(identityOfDrawn(m).text).toBe(identityOfDrawn(flat).text);
  expect(sameStereo(flat, m)).toBe(true);
}

describe("Clean-up, Chairs: Auto", () => {
  it.each([
    ["lactose", LACTOSE],
    ["cellobiose", CELLOBIOSE],
    ["cellotetraose", CELLOTETRAOSE],
    ["maltose", MALTOSE],
    ["maltotriose", MALTOTRIOSE],
    ["maltotetraose", MALTOTETRAOSE],
  ])(
    "%s: every unit a chair, every two labels at least the page's label clearance apart, the compound as given",
    (_, smiles) => {
      const m = drawnFromSmiles(smiles, "chairs");
      expect(chairsIn(m, all(m))).toHaveLength(unitsOf(smiles).rings.length);
      // (measured: 0.112 of a bond, the link's O and the next unit's C3 hydroxyl - each pair turned apart only as far as it must be)
      expect(leastLabelGap(m, smiles).gap).toBeGreaterThanOrEqual(LABEL_CLEARANCE - 1e-9);
      for (const t of turnsOffPlace(m)) expect(Math.abs(t)).toBeLessThanOrEqual(GROUP_TURN + 1e-6);
      statesAsGiven(m, smiles);
    },
    measured(2000),
  );

  it.each([
    ["maltose", MALTOSE, 1],
    ["maltotriose", MALTOTRIOSE, 2],
    ["maltotetraose", MALTOTETRAOSE, 3],
  ])(
    "%s: each alpha link's O, upright at C1, clear of the C2 hydroxyl beside it - that hydroxyl read HO, its H on the side away from the link",
    (_, smiles, links) => {
      const m = drawnFromSmiles(smiles, "chairs");
      const s = factsOf(smilesInput(smiles)).sugars;
      const at = new Map(m.atoms.map((a) => [a.id, a]));
      const o2s = s.chains[0].links.map((l) => {
        const u = s.units[l.from];
        const c2 = u.atoms[1] + 1;
        const o2 = factsOf(smilesInput(smiles)).around[u.atoms[1]].find((x) => !u.atoms.includes(x))! + 1;
        return { c2, o2, via: l.via + 1 };
      });
      expect(o2s).toHaveLength(links);
      for (const { o2, via } of o2s) {
        expect(at.get(o2)!.reads).toBe("left");
        // (the link's O to the right of the HO)
        expect(at.get(via)!.x).toBeGreaterThan(at.get(o2)!.x);
      }
      // (no other label read otherwise than its bonds give it)
      expect(m.atoms.filter((a) => a.reads).map((a) => a.id).sort((p, q) => p - q)).toEqual(o2s.map((o) => o.o2).sort((p, q) => p - q));
    },
    measured(2000),
  );

  it.each([
    ["maltose", MALTOSE],
    ["maltotriose", MALTOTRIOSE],
  ])("%s: the drawing measured as the page draws it, its HO read so - no label crowded, no H in the way", (_, smiles) => {
    const g = smilesInput(smiles);
    const m = measureLaidOut(g, layout2D(g));
    // (measured: 0 and 0 - read as OH, the measure would find each alpha link's C2 hydroxyl crowded, its H in the way)
    expect(m.crowdedLabels).toBe(0);
    expect(m.hydrogensInTheWay).toBe(0);
    expect(m.overlaps + m.crossings + m.clashes).toBe(0);
  }, measured(1000));

  it("maltose beside another structure whose own label the layout reads HO: both read so", () => {
    // (a gibberellin's OH, upright on its ring, read HO by the layout as ever: atom 48 here; maltose's C2 hydroxyl beside its link, 20)
    const smiles = `${MALTOSE}.${GIBBERELLIC_ACID}`;
    const at = new Map(drawnFromSmiles(smiles, "chairs").atoms.map((a) => [a.id, a]));
    expect(at.get(20)!.reads).toBe("left");
    expect(at.get(48)!.reads).toBe("left");
  }, measured(1000));

  it("sucrose: flat, as before - its furanose has no chair, and one structure is drawn one way - every two labels clear", () => {
    const m = drawnFromSmiles(SUCROSE, "chairs");
    expect(chairsIn(m, all(m))).toHaveLength(0);
    expect(leastLabelGap(m, SUCROSE).gap).toBeGreaterThanOrEqual(LABEL_CLEARANCE - 1e-9);
  }, measured(1000));
});

describe("Draw as chair, ring by ring", () => {
  it.each([
    ["lactose", LACTOSE],
    ["cellobiose", CELLOBIOSE],
    ["cellotetraose", CELLOTETRAOSE],
    ["maltose", MALTOSE],
    ["maltotriose", MALTOTRIOSE],
    ["maltotetraose", MALTOTETRAOSE],
  ])(
    "%s, from the reducing end and from the other end: every two labels at least the page's label clearance apart, every group within GROUP_TURN of its place, the compound as given",
    (_, smiles) => {
      const { fromReducing } = unitsOf(smiles);
      for (const order of [fromReducing, [...fromReducing].reverse()]) {
        const m = byHand(smiles, order);
        expect(chairsIn(m, all(m))).toHaveLength(order.length);
        // (measured on main, before: the link's O on the next unit's C3 hydroxyl, 0.61 of a bond between their centres, the boxes 0.25
        //  of a bond into each other; a galactose's O4 on its O6, 0.22 apart)
        const least = leastLabelGap(m, smiles);
        expect(least.gap, `${order.join(",")}: ${least.pair}`).toBeGreaterThanOrEqual(LABEL_CLEARANCE - 1e-9);
        for (const t of turnsOffPlace(m)) expect(Math.abs(t), order.join(",")).toBeLessThanOrEqual(GROUP_TURN + 1e-6);
        statesAsGiven(m, smiles);
      }
    },
    measured(6000),
  );

  it("sucrose, its glucose drawn as a chair: the link's O and the C2 hydroxyl clear, the furanose left flat", () => {
    const { fromReducing } = unitsOf(SUCROSE);
    const m = byHand(SUCROSE, fromReducing);
    expect(chairsIn(m, all(m))).toHaveLength(1);
    expect(leastLabelGap(m, SUCROSE).gap).toBeGreaterThanOrEqual(LABEL_CLEARANCE - 1e-9);
    for (const t of turnsOffPlace(m)) expect(Math.abs(t)).toBeLessThanOrEqual(GROUP_TURN + 1e-6);
    statesAsGiven(m, SUCROSE);
  }, measured(1500));

  it.each([
    ["lactose", LACTOSE],
    ["cellobiose", CELLOBIOSE],
    ["maltose", MALTOSE],
  ])("%s, its reducing end alone drawn as a chair beside the other unit still flat: every two labels clear", (_, smiles) => {
    // (the link's O there leads on to a ring drawn flat, never turned, as a link's O is: the C3 hydroxyl takes the whole opening from it
    //  alone; measured before: the two 0.252 of a bond into each other)
    const { fromReducing } = unitsOf(smiles);
    const m = byHand(smiles, [fromReducing[0]]);
    expect(chairsIn(m, all(m))).toHaveLength(1);
    expect(leastLabelGap(m, smiles).gap).toBeGreaterThanOrEqual(LABEL_CLEARANCE - 1e-9);
    for (const t of turnsOffPlace(m)) if (!Number.isNaN(t)) expect(Math.abs(t)).toBeLessThanOrEqual(GROUP_TURN + 1e-6);
    statesAsGiven(m, smiles);
  }, measured(1500));

  it("maltotriose, a link between two chairs drawn by hand left longer than a bond: the next chair drawn leaves it so, the chairs as they stand", () => {
    // (ids: the link's O between the middle unit and the reducing end, 18; the middle unit's C1, 17; the reducing end's C1, 28)
    const { rings } = unitsOf(MALTOTRIOSE);
    let m = byHand(MALTOTRIOSE, [2, 1]);
    m = pulledFrom(m, 18, 17, 0.15);
    const made = chairOffered(m, { kind: "atom", id: rings[0][1], at: rings[0][1] });
    if (!made || "refused" in made) throw new Error("not offered");
    const after = withChair(m, made);
    const at = (d: Model, id: number) => d.atoms.find((a) => a.id === id)!;
    for (const id of [...rings[1], 18]) {
      expect(at(after, id).x - at(after, 28).x).toBeCloseTo(at(m, id).x - at(m, 28).x, 6);
      expect(at(after, id).y - at(after, 28).y).toBeCloseTo(at(m, id).y - at(m, 28).y, 6);
    }
    expect(chairsIn(after, all(after))).toHaveLength(3);
  }, measured(1500));

  it("lactose, its galactose alone drawn as a chair beside the flat glucose: O4 and O6, which meet there, come no closer than before", () => {
    // (a chair beside a flat unit: the turns that clear its labels against the flat unit's leave its O4 and O6 meeting, as before - 0.322
    //  of a bond into each other, measured - and nothing that clears another fault may bring them closer: 0.315 now, measured)
    const m = byHand(LACTOSE, [0]);
    expect(chairsIn(m, all(m))).toHaveLength(1);
    const least = leastLabelGap(m, LACTOSE);
    expect(least.pair).toBe("O22-O23");
    expect(least.gap).toBeGreaterThan(-0.322);
    statesAsGiven(m, LACTOSE);
  }, measured(1500));

  it.each([
    ["lactose", LACTOSE],
    ["cellobiose", CELLOBIOSE],
    ["cellotetraose", CELLOTETRAOSE],
    ["maltose", MALTOSE],
    // (not maltotriose: its far unit's C2 hydroxyl, read HO in the flat drawing already, keeps that reading and so turns less by hand -
    //  9 degrees off its place, measured - than Clean-up turns it before it reads it so, 24)
  ])("%s drawn from the reducing end: the same chairs, ring atoms and groups' first atoms, as Clean-up's, up to a shift", (_, smiles) => {
    const { fromReducing } = unitsOf(smiles);
    const hand = new Map(byHand(smiles, fromReducing).atoms.map((a) => [a.id, a]));
    const auto = new Map(drawnFromSmiles(smiles, "chairs").atoms.map((a) => [a.id, a]));
    const s = factsOf(smilesInput(smiles));
    const shown = s.sugars.units.flatMap((u) => [...u.atoms, ...u.atoms.flatMap((r) => s.around[r])]).map((i) => i + 1);
    const c1 = s.sugars.units[s.sugars.chains[0].reducing].c1 + 1;
    const [dx, dy] = [hand.get(c1)!.x - auto.get(c1)!.x, hand.get(c1)!.y - auto.get(c1)!.y];
    for (const id of shown) {
      expect(hand.get(id)!.x - dx, `${id}`).toBeCloseTo(auto.get(id)!.x, 6);
      expect(hand.get(id)!.y - dy, `${id}`).toBeCloseTo(auto.get(id)!.y, 6);
    }
    // (every label Clean-up reads HO read so by hand too - and the hand keeps any reading the flat drawing had)
    for (const a of auto.values()) if (a.reads) expect(hand.get(a.id)!.reads, `${a.id}`).toBe(a.reads);
  }, measured(4000));

  it.each([
    // (the rest of the chain turned about the first chair's link, before the next is drawn: so that its groups stand otherwise than
    //  Clean-up stands them, and are turned again)
    //  (atom ids: C4 of the reducing unit and the link's O to it; C1 of the unit at the other end and its link's O)
    ["cellotetraose", "its reducing end", CELLOTETRAOSE, [3, 2, 1, 0], 45, 29, 20],
    ["maltotriose", "its other end", MALTOTRIOSE, [0, 1, 2], 5, 6, -28],
  ])(
    "%s drawn from %s, the rest of the chain turned about the first chair's link first: every group of every chair still on its place, the compound as given",
    (_, __, smiles, order, r, x, deg) => {
      const { rings } = unitsOf(smiles);
      let m = byHand(smiles, order.slice(0, 1));
      m = turnedAbout(m, r, x, deg);
      for (const t of turnsOffPlace(m)) expect(Math.abs(t)).toBeLessThanOrEqual(GROUP_TURN + 1e-6);
      for (const k of order.slice(1)) {
        const made = chairOffered(m, { kind: "atom", id: rings[k][1], at: rings[k][1] });
        if (!made || "refused" in made) throw new Error(`ring ${k}: ${made ? made.refused : "not offered"}`);
        m = withChair(m, made);
      }
      for (const t of turnsOffPlace(m)) expect(Math.abs(t)).toBeLessThanOrEqual(GROUP_TURN + 1e-6);
      statesAsGiven(m, smiles);
    },
    measured(3000),
  );
});

/** `m` with what lies beyond atom `x` from atom `r` - `x` and all bound on past it - moved by `by` bond lengths along the bond from `r` to `x`. */
function pulledFrom(m: Model, r: number, x: number, by: number): Model {
  const near = (v: number) => m.bonds.flatMap((b) => (b.a === v ? [b.b] : b.b === v ? [b.a] : []));
  const side = new Set([x]);
  const todo = [x];
  while (todo.length) {
    for (const n of near(todo.pop()!)) {
      if (n === r || side.has(n)) continue;
      side.add(n);
      todo.push(n);
    }
  }
  const [p, q] = [m.atoms.find((a) => a.id === r)!, m.atoms.find((a) => a.id === x)!];
  const d = Math.hypot(q.x - p.x, q.y - p.y);
  const [dx, dy] = [((q.x - p.x) / d) * by * L, ((q.y - p.y) / d) * by * L];
  return { ...m, atoms: m.atoms.map((a) => (side.has(a.id) ? { ...a, x: a.x + dx, y: a.y + dy } : a)) };
}

/** `m` with what lies beyond atom `x` from atom `r` - `x` and all bound on past it - turned about `r` by `deg` degrees. */
function turnedAbout(m: Model, r: number, x: number, deg: number): Model {
  const near = (v: number) => m.bonds.flatMap((b) => (b.a === v ? [b.b] : b.b === v ? [b.a] : []));
  const side = new Set([x]);
  const todo = [x];
  while (todo.length) {
    for (const n of near(todo.pop()!)) {
      if (n === r || side.has(n)) continue;
      side.add(n);
      todo.push(n);
    }
  }
  const c = m.atoms.find((a) => a.id === r)!;
  const [co, si] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return { ...m, atoms: m.atoms.map((a) => (side.has(a.id) ? { ...a, x: c.x + co * (a.x - c.x) - si * (a.y - c.y), y: c.y + si * (a.x - c.x) + co * (a.y - c.y) } : a)) };
}

describe("a chair that is no sugar's, drawn by hand", () => {
  /** Rings of carbon with labels on neighbouring atoms, which lay on each other. */
  const CROWDED: [name: string, smiles: string][] = [
    ["scyllo-inositol", "O[C@H]1[C@H](O)[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],
    ["myo-inositol", "O[C@H]1[C@H](O)[C@@H](O)[C@H](O)[C@H](O)[C@@H]1O"],
    ["an inositol with three neighbouring OH up", "O[C@H]1[C@H](O)[C@@H](O)[C@H](O)[C@H](O)[C@H]1O"],
    ["cis-2-methoxycyclohexanol", "O[C@H]1CCCC[C@H]1OC"],
    ["a hexachlorocyclohexane, all equatorial", "Cl[C@H]1[C@H](Cl)[C@@H](Cl)[C@H](Cl)[C@@H](Cl)[C@@H]1Cl"],
  ];
  it.each(CROWDED)("%s: no two labels meet, each group on its place still, the compound as given", (_, smiles) => {
    const m = carbocycleByHand(smiles);
    expect(leastLabelGap(m, smiles).gap).toBeGreaterThanOrEqual(LABEL_CLEARANCE - 1e-6);
    const turns = turnsOffPlace(m);
    expect(turns.every(Number.isFinite)).toBe(true);
    expect(Math.max(...turns.map(Math.abs))).toBeLessThanOrEqual(GROUP_TURN + 1e-6);
    statesAsGiven(m, smiles);
  }, measured(1000));

  it("one whose labels lie on nothing keeps every group on its place: the cyclohexanediols", () => {
    for (const smiles of ["O[C@@H]1CCCC[C@H]1O", "O[C@@H]1CCCC[C@@H]1O", "O[C@@H]1CCC[C@H](O)C1"])
      for (const t of turnsOffPlace(carbocycleByHand(smiles))) expect(Math.abs(t), smiles).toBeLessThan(1e-4);
  }, measured(1000));

  it.each(CROWDED)("%s: one drawing whichever atom of the ring it is asked at", (_, smiles) => {
    const places = [0, 1, 2, 3, 4, 5].map((k) => carbocycleByHand(smiles, k).atoms.map((a) => [a.id, Math.round(a.x * 1e4) + 0, Math.round(a.y * 1e4) + 0]));
    for (const place of places.slice(1)) expect(place).toEqual(places[0]);
  }, measured(3000));
});
