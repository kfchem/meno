import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { layout2D, layout2DWithoutTurningApart, type Layout2D } from "./engine";
import { keptApart, turnedApart, type JoinedSide, type Seen } from "./joinedCages";
import { perceive } from "./perceive";
import { fromSmiles } from "./testdata/fromSmiles";

// Two systems drawn in perspective and joined by one bond, each turned about the bond until its own atoms lie on its own side
// (joinedCages.ts). Each SMILES written by hand from the compound's name.

/** [2]staffane: 1,1'-bi(bicyclo[1.1.1]pentane). */
const STAFFANE_2 = "C1C2CC1(C2)C12CC(C1)C2";
/** [2]staffane's diacid: [1,1'-bi(bicyclo[1.1.1]pentane)]-3,3'-dicarboxylic acid. */
const STAFFANE_2_DIACID = "OC(=O)C12CC(C1)(C2)C12CC(C1)(C2)C(=O)O";
/** [3]staffane: three bicyclo[1.1.1]pentanes end to end. */
const STAFFANE_3 = "C1C2CC1(C2)C12CC(C1)(C2)C12CC(C1)C2";
/** 1,1'-bi(bicyclo[2.2.2]octane). */
const BI_OCTANE = "C1CC2(CCC1CC2)C12CCC(CC1)CC2";

/** The distance between atoms `i` and `j` as drawn. */
const apart = (out: Layout2D, i: number, j: number) => Math.hypot(out.x[i] - out.x[j], out.y[i] - out.y[j]);

/** The least distance between two atoms as drawn. */
function nearest(out: Layout2D): number {
  let least = Infinity;
  for (let i = 0; i < out.x.length; i++) for (let j = i + 1; j < out.x.length; j++) least = Math.min(least, apart(out, i, j));
  return least;
}

describe("two cages joined by one bond, as Clean-up draws them", () => {
  it.each([
    ["[2]staffane", STAFFANE_2, "C1C2CC1C2", true],
    ["[2]staffane's 3,3'-dicarboxylic acid", STAFFANE_2_DIACID, "C1C2CC1C2", true],
    ["[3]staffane", STAFFANE_3, "C1C2CC1C2", true],
    // (two cages one above the other, the bond between them steep: each clear of the other's outline, not of the line square to it)
    ["1,1'-bi(bicyclo[2.2.2]octane)", BI_OCTANE, "C1CC2CCC1CC2", false],
  ] as const)("draws %s cage by cage: no atom on another, each cage as it is drawn alone and out of the other's outline", (_name, smiles, alone, endToEnd) => {
    const g = fromSmiles(smiles);
    const out = layout2D(g);
    const systems = perceive(g).systems.map((s) => s.atoms);
    const systemOf = (a: number) => systems.findIndex((s) => s.includes(a));
    expect(nearest(out)).toBeGreaterThanOrEqual(0.45);
    // (each cage drawn from a view of its own: its bonds as long, one by one, as the cage alone is drawn with - bicyclo[1.1.1]pentane's
    //  bridge behind foreshortened to under 0.75 of a bond, as it always is)
    const lone = fromSmiles(alone);
    const loneOut = layout2D(lone);
    const lengths = (o: Layout2D, bonds: readonly { a: number; b: number }[]) => bonds.map((b) => apart(o, b.a, b.b)).sort((p, q) => p - q);
    const own = lengths(loneOut, lone.bonds);
    for (const s of systems) {
      const drawn = lengths(out, g.bonds.filter((b) => s.includes(b.a) && s.includes(b.b)));
      drawn.forEach((l, k) => expect(l).toBeCloseTo(own[k], 6));
    }
    // (every bond outside the cages one long)
    for (const { a, b } of g.bonds.filter((x) => systemOf(x.a) < 0 || systemOf(x.a) !== systemOf(x.b))) {
      expect(apart(out, a, b)).toBeGreaterThanOrEqual(0.85);
      expect(apart(out, a, b)).toBeLessThanOrEqual(1.15);
    }
    // (each bond joining two: neither cage's atoms in the other's outline - and, end to end, every atom of either on its own side of
    //  the line square to that bond at its middle)
    const joins = g.bonds.filter((x) => systemOf(x.a) >= 0 && systemOf(x.b) >= 0 && systemOf(x.a) !== systemOf(x.b));
    expect(joins).toHaveLength(systems.length - 1);
    for (const { a, b } of joins) {
      const [sa, sb] = [systems[systemOf(a)], systems[systemOf(b)]];
      const at = (i: number) => ({ x: out.x[i], y: out.y[i] });
      expect(keptApart(sa.map(at), sb.map(at))).toBe(true);
      if (!endToEnd) continue;
      const along = { x: out.x[b] - out.x[a], y: out.y[b] - out.y[a] };
      const past = (i: number) => (out.x[i] - (out.x[a] + out.x[b]) / 2) * along.x + (out.y[i] - (out.y[a] + out.y[b]) / 2) * along.y;
      expect(sa.every((i) => past(i) < 0) && sb.every((i) => past(i) > 0)).toBe(true);
    }
  });

  it("drew [2]staffane's second cage over its first before: the far bridgehead of one within a quarter of a bond of the other's", () => {
    expect(nearest(layout2DWithoutTurningApart(fromSmiles(STAFFANE_2)))).toBeLessThan(0.25);
  });

  it.each([
    // (1,1'-biadamantane: two cages on one bond, apart already as drawn)
    ["1,1'-biadamantane", "C1C2CC3CC1CC(C2)(C3)C12CC3CC(CC(C3)C1)C2"],
    // (1,7,7-trimethylbicyclo[2.2.1]heptan-2-one, either hand)
    ["camphor", "CC1(C2CCC1(C(=O)C2)C)C"],
    // (3,5-dimethyladamantan-1-amine)
    ["memantine", "CC12CC3CC(C)(C1)CC(N)(C3)C2"],
    // (methyl (1R,2R,3S,5S)-3-(benzoyloxy)-8-methyl-8-azabicyclo[3.2.1]octane-2-carboxylate)
    ["cocaine", "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC"],
    ["spiro[adamantane-2,1'-cyclohexane]", "C1CCC2(CC1)C1CC3CC(C1)CC2C3"],
  ])("draws %s exactly as before: a cage with groups on it, a spiro ring, or two cages apart as drawn, are never turned", (_name, smiles) => {
    const g = fromSmiles(smiles);
    expect(layout2D(g)).toEqual(layout2DWithoutTurningApart(g));
  }, measured(6000));
});

describe("turnedApart", () => {
  // (two drawings alike: a diamond, its atom of the bond at its right corner, its bond out pointing right - hung on the first's bond
  //  out, the second's far corner falls inside the first)
  const diamond = (at: number, to: number, out: number): Seen => ({
    pos: new Map([
      [at, { x: 0, y: 0 }],
      [at + 1, { x: -1, y: 0.6 }],
      [at + 2, { x: -1, y: -0.6 }],
      [at + 3, { x: -2, y: 0 }],
    ]),
    hints: new Map([[at, new Map([[to, { x: out, y: 0 }]])]]),
    depth: new Map([
      [at, 0],
      [at + 1, 0.5],
      [at + 2, -0.5],
      [at + 3, 0.2],
    ]),
  });
  const side = (seen: Seen, at: number, more: Partial<JoinedSide> = {}): JoinedSide => ({ at, views: [seen], turns: true, halfTurns: true, weight: 4, ...more });

  it("turns the second of two alike in the page about its atom of the bond, its bond out back along the first's, its depth as it was", () => {
    const turned = turnedApart(side(diamond(0, 10, 1), 0), side(diamond(10, 0, 1), 10))!;
    expect(turned.one.seen.pos).toEqual(diamond(0, 10, 1).pos);
    const two = turned.two.seen;
    expect(two.pos.get(10)!.x).toBeCloseTo(0, 9);
    expect(two.pos.get(13)!.x).toBeCloseTo(2, 9);
    expect(two.hints.get(10)!.get(0)!.x).toBeCloseTo(-1, 9);
    expect(two.depth).toEqual(diamond(10, 0, 1).depth);
  });

  it("turns the one that may be turned where the other is held as it is", () => {
    const turned = turnedApart(side(diamond(0, 10, 1), 0), side(diamond(10, 0, 1), 10, { turns: false, halfTurns: false }))!;
    expect(turned.two.seen.pos).toEqual(diamond(10, 0, 1).pos);
    expect(turned.one.seen.pos.get(3)!.x).toBeCloseTo(2, 9);
  });

  it("leaves two that some pair of their views keeps apart as drawn to the engine's choice", () => {
    // (the second's bond out pointing left: hung on the first's, it lies to the right of it)
    const back: Seen = { ...diamond(10, 0, 1), pos: new Map([...diamond(10, 0, 1).pos].map(([a, p]) => [a, { x: -p.x, y: p.y }])), hints: new Map([[10, new Map([[0, { x: -1, y: 0 }]])]]) };
    expect(turnedApart(side(diamond(0, 10, 1), 0), side(diamond(10, 0, 1), 10, { views: [diamond(10, 0, 1), back] }))).toBeNull();
  });
});
