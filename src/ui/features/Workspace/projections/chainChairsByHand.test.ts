import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { GROUP_TURN, LINK_ANGLE } from "../../../../lib/layout/chairTurns";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import { sameStereo } from "../chem/engineLayout";
import { identityOfDrawn } from "../chem/identityOf";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { chairsIn } from "./chair";
import { withChair } from "./fromFlat";
import { isProjection } from "./projection";
import { chairOffered } from "./ringMenu";

// *Draw as chair* on every ring of a sugar chain, one after another (docs/EDITOR-2D.md, *Projections*): each chain a SMILES drawn as
// Clean-up draws it with its sugars flat, atom k of the SMILES with id k + 1; the known answers measured.

/** beta(1->4), two units: Gal-beta(1->4)-Glc. */
const LACTOSE = "C([C@@H]1[C@@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)CO)O)O)O)O";
/** alpha(1->4), three units: Glc-alpha(1->4)-Glc-alpha(1->4)-Glc, the reducing end's C1 open. */
const MALTOTRIOSE = "OC[C@H]1O[C@H](O8)[C@H](O)[C@@H](O)[C@@H]1O.OC[C@H]1O[C@H](O7)[C@H](O)[C@@H](O)[C@@H]18.OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]17";
/** beta(1->4), four units: Glc-beta(1->4)-Glc-beta(1->4)-Glc-beta(1->4)-Glc, the reducing end's C1 open. */
const CELLOTETRAOSE =
  "OC[C@H]1O[C@@H](O8)[C@H](O)[C@@H](O)[C@@H]1O.OC[C@H]1O[C@@H](O7)[C@H](O)[C@@H](O)[C@@H]18.OC[C@H]1O[C@@H](O6)[C@H](O)[C@@H](O)[C@@H]17.OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]16";

/** A chain's units (each ring by id, C1 first and the ring O last), its links (by unit and id) and its reducing end, as the core reads it. */
function chainOf(smiles: string) {
  const s = factsOf(smilesInput(smiles)).sugars;
  const id = (i: number) => i + 1;
  return {
    units: s.units.map((u) => ({ ring: u.atoms.map(id), c1: id(u.c1), o: id(u.o) })),
    links: s.chains[0].links.map((l) => ({ from: l.from, to: l.to, via: id(l.via), at: id(l.at) })),
    reducing: s.chains[0].reducing,
  };
}

/** What *Draw as chair* offers on the ring of unit `k`, right-clicked at its second atom (C2). */
const offeredOn = (m: Model, ring: readonly number[]) => chairOffered(m, { kind: "atom", id: ring[1], at: ring[1] });

/** `m` with each unit's ring of `order` drawn as a chair by hand, in turn, and the drawing after each. */
function byHand(m: Model, rings: readonly (readonly number[])[], order: readonly number[]): Model[] {
  const steps = [m];
  for (const k of order) {
    const made = offeredOn(steps[steps.length - 1], rings[k]);
    if (!made || "refused" in made) throw new Error(`ring ${k}: ${made ? made.refused : "not offered"}`);
    steps.push(withChair(steps[steps.length - 1], made));
  }
  return steps;
}

/** The last drawing of a run of steps. */
const lastOf = (steps: readonly Model[]) => steps[steps.length - 1];
const atOf = (m: Model) => new Map(m.atoms.map((a) => [a.id, a]));
const all = (m: Model) => new Set(m.atoms.map((a) => a.id));

/** The angle at `o` between its bonds to `a` and `b`, in degrees. */
function angleAt(m: Model, o: number, a: number, b: number): number {
  const at = atOf(m);
  const [p, q, r] = [at.get(o)!, at.get(a)!, at.get(b)!];
  const [u, v] = [
    { x: q.x - p.x, y: q.y - p.y },
    { x: r.x - p.x, y: r.y - p.y },
  ];
  return (Math.acos((u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y))) * 180) / Math.PI;
}
const lengthOf = (m: Model, a: number, b: number) => {
  const at = atOf(m);
  return Math.hypot(at.get(a)!.x - at.get(b)!.x, at.get(a)!.y - at.get(b)!.y);
};

/** How far each atom of `ids` moved from `was` to `now`, less the move of the first: zero where they moved along together. */
function offShift(was: Model, now: Model, ids: readonly number[]): number {
  const [p, q] = [atOf(was), atOf(now)];
  const d = { x: q.get(ids[0])!.x - p.get(ids[0])!.x, y: q.get(ids[0])!.y - p.get(ids[0])!.y };
  return Math.max(...ids.map((i) => Math.hypot(q.get(i)!.x - p.get(i)!.x - d.x, q.get(i)!.y - p.get(i)!.y - d.y)));
}

/** Whether unit `u`'s ring O lies behind C2, its C1's other ring neighbour: the ring numbered clockwise as seen, its standard face. */
const oBehind = (m: Model, u: { ring: readonly number[]; o: number }) => atOf(m).get(u.o)!.z! < atOf(m).get(u.ring[1])!.z!;

const CHAINS: [string, string, number[][]][] = [
  ["lactose", LACTOSE, [[0, 1], [1, 0]]],
  ["maltotriose", MALTOTRIOSE, [[0, 1, 2], [2, 1, 0], [0, 2, 1]]],
  ["cellotetraose", CELLOTETRAOSE, [[0, 1, 2, 3], [3, 2, 1, 0], [1, 3, 0, 2]]],
];

/** Each chain in each order of its rings, as a row: its name, its SMILES and the order. */
const ORDERS = CHAINS.flatMap(([name, smiles, orders]) => orders.map((order) => ({ name, smiles, order })));

describe("Draw as chair on a chain, ring by ring", () => {
  it.each(CHAINS)("%s: offered on each ring still flat, never on one drawn as a chair", (_, smiles, [order]) => {
    const { units } = chainOf(smiles);
    const rings = units.map((u) => u.ring);
    const steps = byHand(drawnFromSmiles(smiles), rings, order);
    steps.forEach((m, i) => {
      const done = new Set(order.slice(0, i));
      units.forEach((u, k) => {
        const made = offeredOn(m, u.ring);
        if (done.has(k)) expect(made).toBeNull();
        else expect(made && !("refused" in made)).toBe(true);
      });
    });
  }, measured(2300));

  it.each(ORDERS)(
    "$name, the rings in the order $order: as many chairs as units, the compound the same at every step",
    ({ smiles, order }) => {
      const { units } = chainOf(smiles);
      const steps = byHand(drawnFromSmiles(smiles), units.map((u) => u.ring), order);
      const said = identityOfDrawn(steps[0]).text;
      steps.forEach((m, i) => {
        expect(chairsIn(m, all(m))).toHaveLength(i);
        expect(identityOfDrawn(m).text).toBe(said);
        expect(sameStereo(steps[0], m)).toBe(true);
      });
    },
    measured(2300),
  );

  it.each(ORDERS)(
    "$name, the rings in the order $order: every chair drawn before moved along whole - never turned, its depth kept",
    ({ smiles, order }) => {
      const { units } = chainOf(smiles);
      const steps = byHand(drawnFromSmiles(smiles), units.map((u) => u.ring), order);
      for (let i = 2; i < steps.length; i++) {
        for (const k of order.slice(0, i - 1)) {
          const ring = units[k].ring;
          expect(offShift(steps[i - 1], steps[i], ring)).toBeLessThan(1e-9);
          for (const r of ring) expect(atOf(steps[i]).get(r)!.z).toBe(atOf(steps[i - 1]).get(r)!.z);
        }
      }
    },
    measured(2300),
  );

  it("cellotetraose, the third unit drawn last between two chairs: the side holding two chairs stays where it was, the side holding one moves along", () => {
    // (order 1, 3, 0, 2: unit 2's ring has unit 1 - with unit 0 beyond it - on one side and unit 3 on the other)
    const { units } = chainOf(CELLOTETRAOSE);
    const steps = byHand(drawnFromSmiles(CELLOTETRAOSE), units.map((u) => u.ring), [1, 3, 0, 2]);
    const [was, now] = [atOf(steps[3]), atOf(steps[4])];
    for (const r of [...units[0].ring, ...units[1].ring]) {
      expect(now.get(r)!.x).toBe(was.get(r)!.x);
      expect(now.get(r)!.y).toBe(was.get(r)!.y);
    }
    expect(offShift(steps[3], steps[4], units[3].ring)).toBeLessThan(1e-9);
    expect(Math.hypot(now.get(units[3].c1)!.x - was.get(units[3].c1)!.x, now.get(units[3].c1)!.y - was.get(units[3].c1)!.y)).toBeGreaterThan(0.1);
  }, measured(2300));

  it.each(ORDERS)(
    "$name, the rings in the order $order: each unit's C1 at its ring's right-hand end, each link one bond from each unit, its angle within a link's",
    ({ smiles, order }) => {
      const { units, links } = chainOf(smiles);
      const m = lastOf(byHand(drawnFromSmiles(smiles), units.map((u) => u.ring), order));
      const at = atOf(m);
      for (const u of units) expect(Math.max(...u.ring.map((r) => at.get(r)!.x))).toBe(at.get(u.c1)!.x);
      for (const l of links) {
        expect(lengthOf(m, l.via, units[l.from].c1)).toBeCloseTo(NOMINAL_BOND_LENGTH, 9);
        expect(lengthOf(m, l.via, l.at)).toBeCloseTo(NOMINAL_BOND_LENGTH, 9);
        const angle = angleAt(m, l.via, units[l.from].c1, l.at);
        expect(angle).toBeGreaterThanOrEqual(LINK_ANGLE.least - 1e-6);
        expect(angle).toBeLessThanOrEqual(LINK_ANGLE.most + 1e-6);
      }
    },
    measured(2300),
  );

  it.each([
    // (beta(1->4): the angle the two places give, 150 degrees, each unit after the first the same chair seen from its other side - as
    //  Clean-up turns a unit over on its link - so the faces alternate from the first chair drawn)
    { name: "lactose", smiles: LACTOSE, order: [0, 1], angle: 150, behind: [true, false] },
    { name: "lactose", smiles: LACTOSE, order: [1, 0], angle: 150, behind: [false, true] },
    { name: "cellotetraose", smiles: CELLOTETRAOSE, order: [0, 1, 2, 3], angle: 150, behind: [true, false, true, false] },
    { name: "cellotetraose", smiles: CELLOTETRAOSE, order: [3, 2, 1, 0], angle: 150, behind: [false, true, false, true] },
    // (alpha(1->4): 75 degrees with every unit on its standard face, the ring O behind)
    { name: "maltotriose", smiles: MALTOTRIOSE, order: [0, 1, 2], angle: 75, behind: [true, true, true] },
    { name: "maltotriose", smiles: MALTOTRIOSE, order: [2, 1, 0], angle: 75, behind: [true, true, true] },
  ])("$name, the rings in the order $order: every link at $angle degrees, the ring O behind on the units $behind", ({ smiles, order, angle, behind }) => {
    const { units, links } = chainOf(smiles);
    const m = lastOf(byHand(drawnFromSmiles(smiles), units.map((u) => u.ring), order));
    for (const l of links) expect(angleAt(m, l.via, units[l.from].c1, l.at)).toBeCloseTo(angle, 6);
    expect(units.map((u) => oBehind(m, u))).toEqual(behind);
  }, measured(2300));

  it.each([
    ["lactose", LACTOSE],
    ["cellotetraose", CELLOTETRAOSE],
  ])("%s, drawn from the reducing end outward: Clean-up's chairs, up to a shift - every ring atom, its depth and every link's atom", (_, smiles) => {
    const { units, links, reducing } = chainOf(smiles);
    const order = [reducing];
    while (order.length < units.length) for (const l of links) if (order.includes(l.to) && !order.includes(l.from)) order.push(l.from);
    const hand = atOf(lastOf(byHand(drawnFromSmiles(smiles), units.map((u) => u.ring), order)));
    const auto = atOf(drawnFromSmiles(smiles, "chairs"));
    const first = units[0].c1;
    const d = { x: hand.get(first)!.x - auto.get(first)!.x, y: hand.get(first)!.y - auto.get(first)!.y };
    for (const a of [...units.flatMap((u) => u.ring), ...links.map((l) => l.via)]) {
      expect(hand.get(a)!.x - d.x).toBeCloseTo(auto.get(a)!.x, 6);
      expect(hand.get(a)!.y - d.y).toBeCloseTo(auto.get(a)!.y, 6);
    }
    for (const a of units.flatMap((u) => u.ring)) expect(hand.get(a)!.z!).toBeCloseTo(auto.get(a)!.z!, 6);
  }, measured(8200));
});

describe("Draw as chair beside a chair drawn by hand", () => {
  it("lactose, its glucose a chair with its depth lost: read as a chair, kept as it lies, the galactose's chair set beside it", () => {
    const { units, links } = chainOf(LACTOSE);
    const [chair] = byHand(drawnFromSmiles(LACTOSE), units.map((u) => u.ring), [1]).slice(1);
    // (the glucose's chair as a chemist draws one: the same lines, no depth)
    const drawn: Model = { ...chair, atoms: chair.atoms.map(({ z: _z, ...a }) => a) };
    expect(isProjection(drawn, all(drawn))).toBe(true);
    expect(offeredOn(drawn, units[1].ring)).toBeNull();
    const made = offeredOn(drawn, units[0].ring);
    if (!made || "refused" in made) throw new Error("not offered");
    const m = withChair(drawn, made);
    expect(offShift(drawn, m, units[1].ring)).toBeLessThan(1e-9);
    const [link] = links;
    expect(lengthOf(m, link.via, units[0].c1)).toBeCloseTo(NOMINAL_BOND_LENGTH, 9);
    expect(lengthOf(m, link.via, link.at)).toBeCloseTo(NOMINAL_BOND_LENGTH, 9);
    expect(identityOfDrawn(m).text).toBe(identityOfDrawn(drawn).text);
  }, measured(400));
});

describe("Draw as chair beside a chair joined at a ring atom", () => {
  // (4-methyl-4'-tert-butylbicyclohexyl, C-4' either way: atoms 2 to 7 the first ring, 5 its atom joined to atom 8 of the second - 8 to 11,
  //  16 and 17 - 12 the tert-butyl's carbon on 11)
  const rings = [
    [2, 3, 4, 5, 6, 7],
    [8, 9, 10, 11, 16, 17],
  ];
  const first = new Set([1, 2, 3, 4, 5, 6, 7]);
  it.each([
    { name: "C-4' as [C@H]", smiles: "C[C@H]1CC[C@@H](CC1)[C@H]1CC[C@H](C(C)(C)C)CC1", order: [0, 1] },
    { name: "C-4' as [C@H]", smiles: "C[C@H]1CC[C@@H](CC1)[C@H]1CC[C@H](C(C)(C)C)CC1", order: [1, 0] },
    { name: "C-4' as [C@@H]", smiles: "C[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](C(C)(C)C)CC1", order: [0, 1] },
    { name: "C-4' as [C@@H]", smiles: "C[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](C(C)(C)C)CC1", order: [1, 0] },
  ])(
    "4-methyl-4'-tert-butylbicyclohexyl, $name, the rings in the order $order: two chairs, the bond between them one bond long and turned no more than a group is read on its place by, no atom of one ring's side on one of the other's",
    ({ smiles, order }) => {
      const steps = byHand(drawnFromSmiles(smiles), rings, order);
      const m = steps[2];
      expect(chairsIn(m, all(m))).toHaveLength(2);
      expect(identityOfDrawn(m).text).toBe(identityOfDrawn(steps[0]).text);
      expect(offShift(steps[1], m, rings[order[0]])).toBeLessThan(1e-9);
      expect(lengthOf(m, 5, 8)).toBeCloseTo(NOMINAL_BOND_LENGTH, 9);
      // (the bond between the rings runs as the first chair drew it, to within the turn Meno reads a bond on its place by)
      const [was, now] = [atOf(steps[1]), atOf(m)];
      const turn = Math.atan2(now.get(8)!.y - now.get(5)!.y, now.get(8)!.x - now.get(5)!.x) - Math.atan2(was.get(8)!.y - was.get(5)!.y, was.get(8)!.x - was.get(5)!.x);
      expect((Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * 180) / Math.PI).toBeLessThanOrEqual(GROUP_TURN + 1e-6);
      // (and no atom of the first ring's side - its ring, its methyl - within a quarter bond of an atom of the second's, the bond between them aside)
      let closest = Infinity;
      for (const [i, p] of now) for (const [j, q] of now) if (first.has(i) && !first.has(j) && !(i === 5 && j === 8)) closest = Math.min(closest, Math.hypot(p.x - q.x, p.y - q.y));
      expect(closest).toBeGreaterThan(NOMINAL_BOND_LENGTH / 4);
    },
    measured(700),
  );
});
