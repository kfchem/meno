import { describe, expect, it, vi } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import { measured } from "../../testing/timeouts";
import { askedWay, betterForCarbonyls, carbonylsAsked, deepestDent, groupsCost, mayBeBetter, ringRead, type Outlined, type RingRead } from "./carbonylsOut";
import { forgetLaidOut, layout2D, type Layout2D } from "./engine";
import type { Point } from "./geometry";
import { bondAngles } from "./outline";
import { orderOf, perceive, type LayoutInput, type Molecule } from "./perceive";
import { notAsGiven } from "./readBack";
import { carbonylsTurnedIn, carbonylsWantOut, cornersHeld, groupsTurnedIn } from "./ringClasses";
import { carbonylWaysOf } from "./ringSystem";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled } from "./testdata/shuffled";

// The C=O of a large ring, not a cyclic peptide's, point out of it where they mostly pointed in (carbonylsOut.ts, engine.ts
// `carbonylsLaidOut`; docs/LAYOUT-2D.md, *A large ring's C=O out*). The known answers are the rules' own: which rings are asked, what a
// new outline must keep, and, of drawings, which C=O lie in the ring, that it is no narrower and no deeper dented, and that every
// double bond and centre reads as given. A ring that is not asked, or whose outlines are all refused, is drawn to the coordinate as with
// the rule off. Atoms by their index in the SMILES; the page's y runs up.

/** Whether the rule is on: off, no ring is asked for another outline. How many outlines were laid out, and what is done to each drawing so made. */
const rule = vi.hoisted(() => ({ on: true, laidOut: 0, spoilt: null as ((out: unknown) => unknown) | null }));
vi.mock("./carbonylsOut", async (original) => {
  const own = await original<typeof import("./carbonylsOut")>();
  const askedWay = (...[ring, shape, run]: Parameters<typeof own.askedWay>) => {
    rule.laidOut++;
    const out = own.askedWay(ring, shape, run);
    return out && rule.spoilt ? rule.spoilt(out) : out;
  };
  return { ...own, askedWay: Object.assign(askedWay, own.askedWay), carbonylsAsked: (...of: Parameters<typeof own.carbonylsAsked>) => rule.on && own.carbonylsAsked(...of) };
});

const SMILES = {
  "Bafilomycin A1": "C[C@H]1C/C(=C/C=C/[C@@H]([C@H](OC(=O)/C(=C/C(=C/[C@H]([C@H]1O)C)/C)/OC)[C@@H](C)[C@H]([C@H](C)[C@]2(C[C@H]([C@@H]([C@H](O2)C(C)C)C)O)O)O)OC)/C",
  Tacrolimus: benchmark.molecules.find((m) => m.name === "Tacrolimus")!.smiles,
  Pimecrolimus: "CC[C@@H]1/C=C(/C[C@@H](C[C@@H]([C@@H]2[C@H](C[C@H]([C@@](O2)(C(=O)C(=O)N3CCCC[C@H]3C(=O)O[C@@H]([C@@H]([C@H](CC1=O)O)C)/C(=C/[C@@H]4CC[C@@H]([C@@H](C4)OC)Cl)/C)O)C)OC)OC)C)\\C",
  Ascomycin: "CC[C@@H]1/C=C(/C[C@@H](C[C@@H]([C@@H]2[C@H](C[C@H]([C@@](O2)(C(=O)C(=O)N3CCCC[C@H]3C(=O)O[C@@H]([C@@H]([C@H](CC1=O)O)C)/C(=C/[C@@H]4CC[C@H]([C@@H](C4)OC)O)/C)O)C)OC)OC)C)\\C",
  Griseoviridin: "C[C@@H]1C/C=C\\2/C(=O)NC/C=C/C=C/[C@H](C[C@H](CC3=NC(=CO3)C(=O)N[C@H](CS2)C(=O)O1)O)O",
  Laulimalide: "C[C@@H]1C[C@@H]2CC=C[C@H](O2)C/C=C\\C(=O)O[C@@H](C[C@H]3[C@@H](O3)[C@H](CC(=C)C1)O)[C@H](/C=C/[C@@H]4CC(=CCO4)C)O",
  Tylosin: benchmark.molecules.find((m) => m.name === "Tylosin")!.smiles,
  "Oligomycin A":
    "CC[C@@H]\\1CC[C@H]2[C@H]([C@H]([C@@H]([C@]3(O2)CC[C@@H]([C@@H](O3)C[C@@H](C)O)C)C)OC(=O)/C=C/[C@@H]([C@H]([C@@H](C(=O)[C@@H]([C@H]([C@@H](C(=O)[C@]([C@H]([C@@H](C/C=C/C=C1)C)O)(C)O)C)O)C)C)O)C)C",
  Sirolimus: benchmark.molecules.find((m) => m.name === "Sirolimus")!.smiles,
  Erythromycin: benchmark.molecules.find((m) => m.name === "Erythromycin")!.smiles,
  Meridamycin: "CC/C/1=C\\CC(OC(=O)C2CCCCN2C(=O)C(=O)C3(C(CCC(O3)CC(C(C(CC(CC(/C(=C/C(CC(C1O)C)C)/C)O)O)O)C)O)C)O)/C(=C/C(C)C(C)O)/C",
  Josamycin: "C[C@@H]1C/C=C/C=C/[C@@H]([C@@H](C[C@@H]([C@@H]([C@H]([C@@H](CC(=O)O1)OC(=O)C)OC)O[C@H]2[C@@H]([C@H]([C@@H]([C@H](O2)C)O[C@H]3C[C@@]([C@H]([C@@H](O3)C)OC(=O)CC(C)C)(C)O)N(C)C)O)CC=O)C)O",
} as const;
type Name = keyof typeof SMILES;

/** A structure and its mirror image: every centre the other way round. */
const mirrored = (g: LayoutInput): LayoutInput => ({
  ...g,
  atoms: g.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, volume: a.tetra.volume === 1 ? -1 : 1 } } : a)),
});

type Drawn = { input: LayoutInput; mol: Molecule; out: Layout2D; ring: number[]; read: RingRead; carbonylsIn: number[]; pts: Point[] };

/** A structure drawn, and its large ring read in the drawing: the O of each C=O of it that lies in it. */
function drawnOf(input: LayoutInput, on = true): Drawn {
  rule.on = on;
  forgetLaidOut();
  const out = layout2D(input);
  rule.on = true;
  forgetLaidOut();
  const mol = perceive(input);
  const ring = mol.rings.reduce((b, r) => (r.length > b.length ? r : b));
  const at = (a: number) => ({ x: out.x[a], y: out.y[a] });
  const pts = ring.map(at);
  const carbonylsIn = ring.flatMap((c) => mol.neighbours[c].filter((o) => !ring.includes(o) && mol.el[o] === "O" && orderOf(mol, c, o) === 2 && inside(at(o), pts)));
  return { input, mol, out, ring, read: ringRead(mol, ring, at, notAsGiven(input, out).filter((said) => /cis|trans/.test(said)).length), carbonylsIn: carbonylsIn.sort((p, q) => p - q), pts };
}

const kept = new Map<string, Drawn>();
/** A compound drawn with the rule on or off, once. */
function drawn(name: Name, on = true): Drawn {
  const key = `${name}, ${on}`;
  if (!kept.has(key)) kept.set(key, drawnOf(fromSmiles(SMILES[name]), on));
  return kept.get(key)!;
}

/** Whether a point lies inside a polygon, by the angle its corners turn round it. */
function inside(p: Point, poly: readonly Point[]): boolean {
  let round = 0;
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
    round += Math.atan2((a.x - p.x) * (b.y - p.y) - (a.y - p.y) * (b.x - p.x), (a.x - p.x) * (b.x - p.x) + (a.y - p.y) * (b.y - p.y));
  }
  return Math.abs(round) > Math.PI;
}

describe("which large rings are drawn anew", () => {
  // (the O of each C=O of the ring that lies in it, without the rule and with it, as read from the two drawings; the ring's C=O
  // themselves by the SMILES: tacrolimus's four are 11, 13, 21 and 28, bafilomycin A1's one is 11)
  it.each<[Name, number[], number[]]>([
    ["Bafilomycin A1", [], []],
    ["Tacrolimus", [11, 13, 28], [13]],
    ["Pimecrolimus", [16, 18, 33], [18]],
    ["Ascomycin", [16, 18, 33], [18]],
    ["Griseoviridin", [6, 23], []],
    ["Laulimalide", [13], []],
  ])("%s: more than half of its ring's C=O in, or a double bond turned; laid out again they are out, and it is no narrower, no deeper dented and as even", (name, before, after) => {
    const [today, now] = [drawn(name, false), drawn(name)];
    expect(today.carbonylsIn).toEqual(before);
    expect(now.carbonylsIn).toEqual(after);
    expect(today.read.turned).toBe(name === "Bafilomycin A1" ? 1 : 0);
    expect(notAsGiven(now.input, now.out)).toEqual([]);
    expect(now.read.near).toBe(0);
    expect(now.read.area).toBeGreaterThan(today.read.area - 1e-6);
    expect(now.read.dent).toBeLessThan(today.read.dent + 1e-6);
    expect(now.read.inside).toBeLessThanOrEqual(today.read.inside);
    expect(now.read.uneven).toBeLessThanOrEqual(today.read.uneven + 0.05);
  }, measured(9_000));

  it.each<[Name, number, number]>([
    // (C=O in, of the ring's own: half, a third, a fifth, none)
    ["Tylosin", 1, 2],
    ["Oligomycin A", 1, 3],
    ["Sirolimus", 1, 5],
    ["Erythromycin", 0, 2],
  ])("%s: %i of its ring's %i C=O in, so it is not asked for another outline and is drawn to the coordinate as without the rule", (name, within, of) => {
    const { mol, ring, read, out, carbonylsIn } = drawn(name);
    expect(carbonylsIn).toHaveLength(within);
    expect(ring.filter((c) => mol.neighbours[c].some((o) => !ring.includes(o) && mol.el[o] === "O" && orderOf(mol, c, o) === 2))).toHaveLength(of);
    expect(read.turned).toBe(0);
    expect(carbonylsAsked(mol, ring, read)).toBe(false);
    expect(out).toEqual(drawn(name, false).out);
  }, measured(9_000));

  it("meridamycin: two of three in, but each outline with one fewer in is narrower than 95 % of the ring; josamycin: its one in, but each sets its CH2CHO in the ring", () => {
    for (const [name, why] of [
      ["Meridamycin", (way: Outlined, before: RingRead) => way.carbonyls >= before.carbonyls || areaOf(way.shape) < 0.95 * before.area],
      ["Josamycin", (way: Outlined, before: RingRead, d: Drawn) => way.carbonyls >= before.carbonyls || !way.convex[d.ring.findIndex((c) => aldehydeOn(d.mol, d.ring, c))]],
    ] as const) {
      const d = drawn(name);
      expect(carbonylsAsked(d.mol, d.ring, d.read), name).toBe(true);
      const { ring, ways } = d.mol.systems.map((sys) => carbonylWaysOf(d.mol, sys)).find((w) => w)!;
      expect(ring).toEqual(d.ring);
      const found = ways(false);
      expect(found.some((way) => way.carbonyls < d.read.carbonyls), name).toBe(true);
      for (const way of found) {
        expect(mayBeBetter(d.mol, ring, way, d.read), name).toBe(false);
        expect(why(way, d.read, d), name).toBe(true);
      }
      expect(d.out, name).toEqual(drawn(name, false).out);
    }
  }, measured(9_000));

  it("an outline is laid out only where it may come to something: none for a ring not asked, nor where each is refused by itself; one for a ring that takes the first", () => {
    const laidOut = (name: Name) => {
      rule.laidOut = 0;
      drawnOf(fromSmiles(SMILES[name]));
      return rule.laidOut;
    };
    expect((["Erythromycin", "Josamycin", "Meridamycin", "Laulimalide", "Griseoviridin"] as const).map(laidOut)).toEqual([0, 0, 0, 1, 1]);
  }, measured(6_000));

  it("laulimalide: its new drawing is asked again when finished, and not taken with an uneven bond, or with one fault more for a reader", () => {
    const [before, now] = [drawn("Laulimalide", false), drawn("Laulimalide")];
    const { mol } = now;
    // (the methyl on its dihydropyran, laid 1.2 from its carbon; or turned onto the ring atom beside, its bond as long as it was)
    const methyl = mol.el.findIndex((el, a) => el === "C" && mol.neighbours[a].length === 1 && mol.rings.some((r) => r.length === 6 && r.includes(mol.neighbours[a][0])) && mol.neighbours[mol.neighbours[a][0]].some((b) => orderOf(mol, mol.neighbours[a][0], b) === 2));
    const [on] = mol.neighbours[methyl];
    const beside = mol.neighbours[on].find((b) => b !== methyl)!;
    const at = (a: number) => ({ x: now.out.x[a], y: now.out.y[a] });
    // (the engine numbers the atoms its own way and sets the drawing about its middle last: the methyl is found by where it lies from the middle)
    const middle = ({ x, y }: Layout2D) => ({ x: Array.from(x).reduce((t, v) => t + v, 0) / x.length, y: Array.from(y).reduce((t, v) => t + v, 0) / y.length });
    const last = middle(now.out);
    // (the outline tried after it, the first refused, is given no drawing)
    let moved = 0;
    const laidAt = (place: Point) => (out: unknown) => {
      const { x, y } = out as Layout2D;
      const here = middle(out as Layout2D);
      const [dx, dy] = [here.x - last.x, here.y - last.y];
      const own = Array.from(x).findIndex((_, a) => Math.hypot(x[a] - dx - at(methyl).x, y[a] - dy - at(methyl).y) < 1e-6);
      if (own < 0) return null;
      moved++;
      const put = (of: ArrayLike<number>, v: number) => Array.from(of, (was, a) => (a === own ? v : was));
      return { ...(out as Layout2D), x: put(x, place.x + dx), y: put(y, place.y + dy) };
    };
    const longer = { x: at(on).x + 1.2 * (at(methyl).x - at(on).x), y: at(on).y + 1.2 * (at(methyl).y - at(on).y) };
    // (what each spoils, by the ring as read: the first its bonds, the second nothing of it - told by the reader's faults alone)
    const readWith = (p: Point) => ringRead(mol, now.ring, (a) => (a === methyl ? p : at(a)), 0);
    expect([longer, at(beside)].map((p) => betterForCarbonyls(readWith(p), before.read))).toEqual([false, true]);
    const spoilt = (by: typeof rule.spoilt) => {
      rule.spoilt = by;
      try {
        return drawnOf(now.input).out;
      } finally {
        rule.spoilt = null;
      }
    };
    expect(spoilt((out) => out)).toEqual(now.out);
    expect(spoilt(laidAt(longer))).toEqual(before.out);
    expect(spoilt(laidAt(at(beside)))).toEqual(before.out);
    expect(moved).toBe(2);
  }, measured(3_000));

  it("tacrolimus, ascomycin and pimecrolimus, one skeleton, one ring: the same corners out and the same way up, whatever stands on them", () => {
    // (from the lactone's C=O carbon, on to its ring O)
    const rings = (["Tacrolimus", "Ascomycin", "Pimecrolimus"] as const).map((name) => {
      const { mol, ring, pts, read } = drawn(name);
      const n = ring.length;
      const c1 = ring.findIndex((c, i) => mol.el[c] === "C" && [1, n - 1].some((k) => mol.el[ring[(i + k) % n]] === "O") && mol.neighbours[c].some((o) => !ring.includes(o) && orderOf(mol, c, o) === 2));
      const step = mol.el[ring[(c1 + 1) % n]] === "O" ? 1 : n - 1;
      const round = ring.map((_, k) => (c1 + k * step) % n);
      const mid = { x: pts.reduce((s, p) => s + p.x, 0) / n, y: pts.reduce((s, p) => s + p.y, 0) / n };
      // (its ester at the lower left)
      for (const k of [round[0], round[1]]) expect([pts[k].x < mid.x, pts[k].y < mid.y], name).toEqual([true, true]);
      expect(read.carbonyls, name).toBe(1);
      return round.map((k) => cornerOut(pts, k));
    });
    expect(rings[1]).toEqual(rings[0]);
    expect(rings[2]).toEqual(rings[0]);
  }, measured(9_000));

  it("bafilomycin A1: each of its four ring double bonds cis or trans as given, its ring bent at eight atoms at most, the rest at 120 degrees", () => {
    const { mol, ring, pts, input, out } = drawn("Bafilomycin A1");
    const doubles = input.bonds.filter((b) => b.order === 2 && b.stereo && ring.includes(b.a) && ring.includes(b.b));
    expect(doubles).toHaveLength(4);
    for (const { a, b, stereo } of doubles) {
      // (which side of the double bond each neighbour its cis or trans is given by lies on)
      const side = (c: number) => Math.sign((out.x[b] - out.x[a]) * (out.y[c] - out.y[a]) - (out.y[b] - out.y[a]) * (out.x[c] - out.x[a]));
      expect(side(stereo!.refs[0]) === side(stereo!.refs[1]), `${mol.el[a]}${a}=${mol.el[b]}${b}`).toBe(stereo!.cis);
    }
    // (an even ring opened at two gaps, each closed by bending four atoms: outline.ts `outlinesOpenedTwice`)
    expect(bondAngles(pts).filter((angle) => Math.abs(angle - 120) > 1e-3).length).toBeLessThanOrEqual(8);
  }, measured(9_000));

  it.each<[Name]>([["Bafilomycin A1"], ["Tacrolimus"], ["Pimecrolimus"], ["Ascomycin"], ["Griseoviridin"], ["Laulimalide"]])(
    "%s and its mirror image each read back as given, with as few C=O in; and so drawn whatever order its atoms come in",
    (name) => {
      const own = drawn(name);
      const other = drawnOf(mirrored(own.input));
      expect(notAsGiven(other.input, other.out)).toEqual([]);
      expect(other.carbonylsIn).toHaveLength(own.carbonylsIn.length);
      expect(other.out.wedges.length).toBeGreaterThan(0);
      // (laid out once, a structure is known by its own order, whatever order it comes in: twenty orders)
      const seen = asSeen(own.input, layout2D(own.input));
      for (let k = 1; k <= 20; k++) {
        const g = shuffled(own.input, 7919 * k);
        expect(asSeen(g, layout2D(g)), `order ${k}`).toBe(seen);
      }
      const far = shuffled(own.input, 104729);
      forgetLaidOut();
      expect(asSeen(far, layout2D(far))).toBe(seen);
    },
    measured(20_000),
  );
});

/** The area in a closed line of points. */
const areaOf = (pts: readonly Point[]) => Math.abs(pts.reduce((s, p, i) => s + p.x * pts[(i + 1) % pts.length].y - pts[(i + 1) % pts.length].x * p.y, 0)) / 2;

/** Whether ring atom `c` carries a CH2CHO. */
const aldehydeOn = (mol: Molecule, ring: readonly number[], c: number) =>
  mol.neighbours[c].some((a) => !ring.includes(a) && mol.el[a] === "C" && mol.neighbours[a].some((b) => b !== c && mol.el[b] === "C" && mol.neighbours[b].some((o) => mol.el[o] === "O" && orderOf(mol, b, o) === 2)));

/** Whether a ring's corner `k` points out of it. */
function cornerOut(pts: readonly Point[], k: number): boolean {
  const n = pts.length;
  const signed = pts.reduce((s, p, i) => s + p.x * pts[(i + 1) % n].y - pts[(i + 1) % n].x * p.y, 0);
  const [p, q, r] = [pts[(k + n - 1) % n], pts[k], pts[(k + 1) % n]];
  return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) > 0 === signed > 0;
}

// The rules by themselves, on rings placed by hand: a ring of `n` atoms regular, bond 1, its groups straight out of it or in.

/** A molecule's largest ring laid regular, each atom off it straight out from the ring atom it hangs from, or in where that is one of `within`, a bond a step. */
function placed(input: LayoutInput, within: readonly number[] = []) {
  const mol = perceive(input);
  const ring = mol.rings.reduce((b, r) => (r.length > b.length ? r : b));
  const radius = 0.5 / Math.sin(Math.PI / ring.length);
  const at = new Map<number, Point>();
  ring.forEach((a, i) => at.set(a, { x: radius * Math.cos((2 * Math.PI * i) / ring.length), y: radius * Math.sin((2 * Math.PI * i) / ring.length) }));
  for (const a of ring) {
    const { x, y } = at.get(a)!;
    const way = within.includes(a) ? -1 : 1;
    const hang = (b: number, from: number, depth: number) => {
      at.set(b, { x: x * (1 + (way * depth) / radius), y: y * (1 + (way * depth) / radius) });
      for (const c of mol.neighbours[b]) if (c !== from && !at.has(c)) hang(c, b, depth + 1);
    };
    for (const b of mol.neighbours[a]) if (!at.has(b)) hang(b, a, 1);
  }
  return { mol, ring, at: (a: number) => at.get(a)! };
}

/** A structure with one atom written as a name. */
const named = (smiles: string, a: number, name: string): LayoutInput => {
  const g = fromSmiles(smiles);
  return { ...g, atoms: g.atoms.map((atom, i) => (i === a ? { ...atom, el: name } : atom)) };
};

/** A ring as drawn with nothing wrong and three of its C=O in, and one with a C=O fewer in, all else the same. */
const before: RingRead = { turned: 0, near: 1, carbonyls: 3, dent: 1, inside: 4, long: [7], area: 20, uneven: 0.1 };
const fewer: RingRead = { ...before, carbonyls: 2 };

describe("the rules a large ring's new outline is taken by", () => {
  it("costs a methyl, an OH or a C=O's O one pointing in, and three where more hangs from the first atom, written out or as a name", () => {
    // (ring atoms 0 and on; the group on atom 0)
    const on = (g: LayoutInput) => {
      const mol = perceive(g);
      return groupsCost(mol, mol.rings[0], 0);
    };
    const ring = "CCCCCCCCCCC1";
    expect(on(fromSmiles(`C1${ring}`))).toBe(0);
    expect(on(fromSmiles(`C1(C)${ring}`))).toBe(1);
    expect(on(fromSmiles(`C1(O)${ring}`))).toBe(1);
    expect(on(fromSmiles(`C1(=O)${ring}`))).toBe(1);
    expect(on(fromSmiles(`C1(CC)${ring}`))).toBe(3);
    expect(on(fromSmiles(`C1(CC=C)${ring}`))).toBe(3);
    expect(on(fromSmiles(`C1(OC)${ring}`))).toBe(3);
    expect(on(fromSmiles(`C1(C)(OC)${ring}`))).toBe(4);
    expect(on(named(`C1(C)${ring}`, 1, "Me"))).toBe(1);
    expect(on(named(`C1(C)${ring}`, 1, "OAc"))).toBe(3);
  });

  it("asks for a new outline where more than half of a ring's own C=O lie in it, or a double bond is turned", () => {
    const { mol, ring } = placed(fromSmiles("O=C1CC(=O)CC(=O)CC(=O)CCCC1"));
    for (const [carbonyls, asked] of [
      [0, false],
      [1, false],
      [2, false],
      [3, true],
      [4, true],
    ] as const) {
      expect(carbonylsAsked(mol, ring, { ...before, carbonyls }), `${carbonyls} of 4`).toBe(asked);
    }
    expect(carbonylsAsked(mol, ring, { ...before, carbonyls: 0, turned: 1 })).toBe(true);
  });

  it("takes a drawing for one C=O fewer in, and only with the rest kept: nearness, 95 % of the room, the dents, what lies in, no long group newly in, the bonds as even", () => {
    const better = (now: Partial<RingRead>) => betterForCarbonyls({ ...fewer, ...now }, before);
    expect(better({})).toBe(true);
    expect(better({ carbonyls: 3 })).toBe(false);
    expect([better({ near: 1 }), better({ near: 2 })]).toEqual([true, false]);
    expect([better({ area: 19.01 }), better({ area: 18.99 })]).toEqual([true, false]);
    expect([better({ dent: 1.09 }), better({ dent: 1.11 })]).toEqual([true, false]);
    expect([better({ inside: 4 }), better({ inside: 5 })]).toEqual([true, false]);
    expect([better({ long: [7] }), better({ long: [] }), better({ long: [8] })]).toEqual([true, true, false]);
    expect([better({ uneven: 0.149 }), better({ uneven: 0.151 })]).toEqual([true, false]);
    expect(better({ turned: 1 })).toBe(false);
  });

  it("takes a drawing with a double bond set right whatever its C=O, but no less even", () => {
    const wrong = { ...before, turned: 1 };
    expect(betterForCarbonyls({ ...before, area: 10, dent: 2 }, wrong)).toBe(true);
    expect(betterForCarbonyls({ ...before, uneven: 0.2 }, wrong)).toBe(false);
    expect(betterForCarbonyls({ ...fewer, turned: 2 }, wrong)).toBe(false);
  });

  it("refuses an outline by itself where its drawing could not be taken", () => {
    // (oxacyclododecane-2,5-dione with a methyl and an OAc: the C=O on 1 and 4, the methyl on 7, the OAc on 10)
    const input = fromSmiles("O=C1CCC(=O)CC(C)CC(OC(C)=O)CCCO1");
    const { mol, ring, at } = placed(input);
    const n = ring.length;
    const way = (corners: readonly number[], also: Partial<Outlined> = {}): Outlined => {
      const convex = ring.map((a) => !corners.includes(a));
      const carbonyls = [1, 4].filter((a) => corners.includes(a)).length;
      return { shape: ring.map(at), convex, turned: 0, missed: 0, near: 0, carbonyls, dent: 0, opened: false, ...also };
    };
    expect(n).toBe(12);
    const drawnIn = ringRead(mol, ring, placed(input, [1, 4]).at, 0);
    expect(drawnIn.carbonyls).toBe(2);
    const may = (w: Outlined, was = drawnIn) => mayBeBetter(mol, ring, w, was);
    expect(may(way([1]))).toBe(true);
    expect(may(way([]))).toBe(true);
    expect(may(way([1, 4]))).toBe(false);
    expect(may(way([1], { missed: 1 }))).toBe(false);
    expect(may(way([1], { near: 1 }))).toBe(false);
    expect(may(way([1], { dent: 0.2 }))).toBe(false);
    expect(may(way([1], { opened: true }))).toBe(false);
    expect(may(way([1], { shape: ring.map((a) => ({ x: at(a).x, y: 0.9 * at(a).y })) }))).toBe(false);
    // (a methyl costs nothing in the ring; an OAc is a long group newly in)
    expect(may(way([1, 7]))).toBe(true);
    expect(may(way([1, 10]), { ...drawnIn, inside: 9 })).toBe(false);
    expect(may(way([1, 10]), { ...drawnIn, inside: 9, long: [10] })).toBe(true);
    // (a double bond turned: an outline that sets it right, opened off the lattice or not, and none that leaves it)
    const turned = { ...drawnIn, turned: 1 };
    expect(may(way([1, 4], { opened: true }), turned)).toBe(true);
    expect(may(way([1, 4], { opened: true, missed: 1 }), turned)).toBe(false);
    expect(may(way([1], { turned: 2 }), turned)).toBe(false);
    expect(may(way([1], { turned: 1 }), turned)).toBe(true);
  });

  it("reads a ring as drawn: the C=O in it, an O on a ring atom, what lies in it, its room and its dents", () => {
    // (a regular 12-ring, 1.93 from its middle to an atom: area 3 / tan 15 degrees = 11.196)
    const input = fromSmiles("O=C1CCC(=O)CC(C)CC(OC(C)=O)CCCO1");
    const all = placed(input);
    const read = (within: readonly number[], turned = 0) => ringRead(all.mol, all.ring, placed(input, within).at, turned);
    const oac = all.ring.find((c) => all.mol.neighbours[c].some((o) => !all.ring.includes(o) && all.mol.el[o] === "O" && all.mol.neighbours[o].length === 2))!;
    const methyl = all.ring.find((c) => all.mol.neighbours[c].some((b) => !all.ring.includes(b) && all.mol.el[b] === "C" && all.mol.neighbours[b].length === 1))!;
    expect(read([])).toMatchObject({ turned: 0, near: 0, carbonyls: 0, inside: 0, long: [] });
    expect(read([]).area).toBeCloseTo(3 / Math.tan(Math.PI / 12), 6);
    expect(read([]).dent).toBeCloseTo(0, 6);
    expect(read([]).uneven).toBeCloseTo(0, 6);
    expect(read([1], 1)).toMatchObject({ turned: 1, near: 0, carbonyls: 1, inside: 1 });
    expect(read([methyl])).toMatchObject({ carbonyls: 0, inside: 0, long: [] });
    expect(read([oac])).toMatchObject({ carbonyls: 0, inside: 2, long: [oac] });
    // (a pyran fused on a ring of eleven: its O in the large ring is one, a carbon of it none; the rest of it laid well away)
    const fusedOn = perceive(fromSmiles("O=C1CCC2OCCCC2CCCCCC1"));
    const large = [1, 2, 3, 4, 9, 10, 11, 12, 13, 14, 15];
    const withIn = (inside: number) => (a: number) => {
      const k = large.indexOf(a);
      const r = 0.5 / Math.sin(Math.PI / 11);
      return k >= 0 ? { x: r * Math.cos((2 * Math.PI * k) / 11), y: r * Math.sin((2 * Math.PI * k) / 11) } : a === inside ? { x: 0, y: 0 } : { x: 10 + a, y: 0 };
    };
    expect([5, 6].map((a) => ringRead(fusedOn, large, withIn(a), 0).inside)).toEqual([1, 0]);
    // (the O of a C=O in laid 0.9 of a bond from the ring atom across, then 0.96)
    for (const [far, near] of [
      [0.9, 1],
      [0.96, 0],
    ]) {
      const { at } = placed(input, [1]);
      const across = at(all.ring[(all.ring.indexOf(1) + 3) % 12]);
      const o = { x: across.x * (1 - far / Math.hypot(across.x, across.y)), y: across.y * (1 - far / Math.hypot(across.x, across.y)) };
      expect(ringRead(all.mol, all.ring, (a) => (a === 0 ? o : at(a)), 0).near, `${far}`).toBe(near);
    }
  });

  it("measures the deepest dent of a ring from the straight line across it", () => {
    const hexagon = Array.from({ length: 6 }, (_, k) => ({ x: Math.cos((k * Math.PI) / 3), y: Math.sin((k * Math.PI) / 3) }));
    expect(deepestDent(hexagon)).toBeCloseTo(0, 9);
    // (a square of side 2 with a point 0.75 in from the middle of one side, and one 0.25 in from another's)
    const dented = [
      { x: 0, y: 0 },
      { x: 1, y: 0.75 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 1, y: 1.75 },
      { x: 0, y: 2 },
    ];
    expect(deepestDent(dented)).toBeCloseTo(0.75, 9);
    expect(deepestDent([...dented].reverse())).toBeCloseTo(0.75, 9);
  });

  it("gives a ring its one outline while it is laid out in it, and only then", () => {
    const ring = [4, 5, 6];
    const shape = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ];
    expect(askedWay.of(ring)).toBeNull();
    askedWay(ring, shape, () => {
      // (by atom, whichever way round the ring is listed; no other ring)
      expect(askedWay.of([6, 4, 5])).toEqual([shape[2], shape[0], shape[1]]);
      expect(askedWay.of([4, 5, 7])).toBeNull();
      expect(askedWay.of([4, 5])).toBeNull();
      askedWay([7, 8, 9], shape, () => expect(askedWay.of(ring)).toBeNull());
      expect(askedWay.of(ring)).toEqual(shape);
    });
    expect(() =>
      askedWay(ring, shape, () => {
        throw new Error("not laid out");
      }),
    ).toThrow("not laid out");
    expect(askedWay.of(ring)).toBeNull();
  });
});

describe("the outlines found for a large ring with its C=O out", () => {
  const ofRing = (smiles: string) => {
    const mol = perceive(fromSmiles(smiles));
    return { mol, ring: mol.rings.reduce((b, r) => (r.length > b.length ? r : b)) };
  };

  it("are looked for only for a ring with a C=O on it that is no cyclic peptide's: two residues or more on it make it one", () => {
    const wants = (smiles: string) => {
      const { mol, ring } = ofRing(smiles);
      return carbonylsWantOut(mol, ring);
    };
    expect(wants("O=C1CCCCCCCCCCCO1")).toBe(true);
    // (one residue in a ring of carbons; five glycines; a crown; a ring whose C=O stands on a side chain)
    expect(wants("O=C1CNC(=O)CCCCCCCCCCO1")).toBe(true);
    expect(wants("O=C1CNC(=O)CNC(=O)CNC(=O)CNC(=O)CN1")).toBe(false);
    expect(wants("C1COCCOCCOCCOCCO1")).toBe(false);
    expect(wants("CC(=O)C1CCCCCCCCCCC1")).toBe(false);
  });

  it("are none for a cyclic peptide or a ring of its own class, and for a macrolide its own ring, listed atom by atom", () => {
    const asked = (smiles: string) => {
      const mol = perceive(fromSmiles(smiles));
      return mol.systems.map((sys) => carbonylWaysOf(mol, sys)?.ring.length ?? null);
    };
    expect(asked("O=C1CNC(=O)CNC(=O)CNC(=O)CNC(=O)CN1")).toEqual([null]);
    expect(asked("C1CCCCCCCCCCC1")).toEqual([null]);
    expect(asked("O=C1CCCCCCCCCCCCO1")).toEqual([14]);
    // (a six-ring beside it, and one alone)
    expect(asked("O=C1CCCCCCCCCCCC(O1)C1CCCCC1")).toEqual(expect.arrayContaining([14, null]));
  });

  it("count the C=O and the other groups their corners turn in, what is fused on the ring apart", () => {
    // (a 14-ring with two C=O, a methyl, an ethyl and a benzene fused on)
    const { mol, ring } = ofRing("O=C1CC(C)CC(CC)CC(=O)CCc2ccccc2CO1");
    const on = (want: (a: number) => boolean) => ring.map((a) => !want(a));
    const none = ring.map(() => true);
    const c = (el: string) => (a: number) => mol.neighbours[a].some((b) => !ring.includes(b) && mol.el[b] === el);
    expect([carbonylsTurnedIn(mol, ring, none), groupsTurnedIn(mol, ring, mol.rings, none)]).toEqual([0, 0]);
    expect(carbonylsTurnedIn(mol, ring, on(c("O")))).toBe(2);
    expect(groupsTurnedIn(mol, ring, mol.rings, on(c("O")))).toBe(0);
    expect(groupsTurnedIn(mol, ring, mol.rings, on(() => true))).toBe(1 + 3);
    expect(carbonylsTurnedIn(mol, ring, on(() => true))).toBe(2);
  });

  it("keep every double bond as given and every corner a small ring holds, the fewest C=O in first", () => {
    // (a 16-ring with two C=O and two trans double bonds; one of 18 through a tetrahydropyran, with three)
    for (const smiles of ["O=C1/C=C/CCC(=O)CCC/C=C/CCCCO1", "O=C1CCC(=O)CC2CCCC(O2)CCCC(=O)CCCO1"]) {
      const { mol, ring } = ofRing(smiles);
      const asked = mol.systems.map((sys) => carbonylWaysOf(mol, sys)).find((w) => w)!;
      expect(asked.ring).toEqual(ring);
      const found = asked.ways(false);
      expect(found.length, smiles).toBeGreaterThan(0);
      expect(found[0].carbonyls, smiles).toBe(0);
      const held = cornersHeld(ring, mol.rings);
      for (const [k, way] of found.entries()) {
        expect([way.turned, way.missed, way.opened], smiles).toEqual([0, 0, false]);
        expect(way.convex).toEqual(way.shape.map((_, i) => cornerOut(way.shape, i)));
        held?.forEach((out, i) => out !== undefined && expect(way.convex[i], `${smiles}, corner ${i}`).toBe(out));
        way.shape.forEach((p, i) => expect(Math.hypot(p.x - way.shape[(i + 1) % ring.length].x, p.y - way.shape[(i + 1) % ring.length].y)).toBeCloseTo(1, 6));
        if (k) expect([way.near, way.carbonyls] >= [found[k - 1].near, found[k - 1].carbonyls], smiles).toBe(true);
      }
      // (each arrangement of corners once)
      expect(new Set(found.map((way) => way.convex.join())).size).toBe(found.length);
    }
  });

  it("come the best first, each arrangement of corners once: double bonds turned, corners missed, O on a ring atom, C=O in, dent, other groups in", () => {
    for (const name of ["Griseoviridin", "Tacrolimus"] as const) {
      const mol = perceive(fromSmiles(SMILES[name]));
      const [sys, asked] = mol.systems.map((each) => [each, carbonylWaysOf(mol, each)] as const).find(([, w]) => w)!;
      const { ring, ways } = asked!;
      const found = ways(false);
      const rings = sys.rings.map((i) => mol.rings[i]);
      const orders = found.map((o) => [o.turned, o.missed, o.near, o.carbonyls, Math.round(o.dent * 4), groupsTurnedIn(mol, ring, rings, o.convex)]);
      expect(orders.length, name).toBeGreaterThan(5);
      expect(orders, name).toEqual([...orders].sort((p, q) => p.map((c, k) => c - q[k]).find((c) => c) ?? 0));
      expect(new Set(found.map((o) => o.convex.join())).size, name).toBe(found.length);
    }
  }, measured(1_500));

  it("open an even ring off the lattice only where a double bond of it is drawn turned: bafilomycin A1's, which none on the lattice keeps", () => {
    const { mol } = ofRing(SMILES["Bafilomycin A1"]);
    const asked = mol.systems.map((sys) => carbonylWaysOf(mol, sys)).find((w) => w)!;
    expect(asked.ways(false)).toEqual([]);
    const found = asked.ways(true);
    expect(found.length).toBeGreaterThan(0);
    for (const way of found) expect([way.turned, way.missed, way.opened]).toEqual([0, 0, true]);
  }, measured(1_000));
});
