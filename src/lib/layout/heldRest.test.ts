import { describe, expect, it } from "vitest";
import { layoutAround, type Around, type FixedDrawing } from "./around";
import { layout2D } from "./engine";
import { angleOf, centroid, deg, dir, dist, segmentsCross, sub, wrap, type Point } from "./geometry";
import { type LayoutInput } from "./perceive";
import { notAsGiven } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";

/** Each atom of a drawing by its place, a bond as 1. */
type Drawn = Point[];
const whole = (g: LayoutInput) => {
  const out = layout2D(g);
  return { places: out.x.map((x, a) => ({ x, y: out.y[a] })), stereo: { wedges: out.wedges, hydrogens: out.hydrogens } };
};

/** `places` with the atoms `ids` each moved off its own way by up to `by`. */
const shaken = (places: Drawn, ids: readonly number[], by = 0.35): Drawn => places.map((p, a) => (ids.includes(a) ? { x: p.x + by * Math.cos(2.1 * a + 0.4), y: p.y + 0.9 * by * Math.sin(1.7 * a + 1) } : p));

/** `part` of `g`, drawn as `at`, cleaned up with the rest held; every atom's place after. */
function cleaned(g: LayoutInput, part: readonly number[], at: Drawn, more: Partial<FixedDrawing> = {}): Drawn {
  const r: Around = layoutAround(g, part, { at, unit: 1, held: true, ...more });
  if ("refused" in r) throw new Error(r.refused);
  const after = r.layout.x.map((x, a) => ({ x, y: r.layout.y[a] }));
  at.forEach((p, a) => {
    if (!r.part.includes(a)) expect([a, after[a]]).toEqual([a, p]);
  });
  expect(notAsGiven(g, r.layout)).toEqual([]);
  return after;
}

const neighbours = (g: LayoutInput, a: number) => g.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : []));
/** The angles between the bonds next to each other round `a`, whole degrees, the narrowest first. */
function gaps(g: LayoutInput, at: Drawn, a: number): number[] {
  const ways = neighbours(g, a).map((n) => deg(angleOf(sub(at[n], at[a])))).sort((p, q) => p - q);
  return ways.map((t, i) => Math.round((((ways[(i + 1) % ways.length] - t) % 360) + 360) % 360)).sort((p, q) => p - q);
}
/** The narrowest two atoms not bonded to each other lie apart, and how many bonds cross. */
function runsInto(g: LayoutInput, at: Drawn): { apart: number; crossings: number } {
  const bonded = new Set(g.bonds.flatMap((b) => [`${b.a},${b.b}`, `${b.b},${b.a}`]));
  let apart = Infinity;
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) if (!bonded.has(`${i},${j}`)) apart = Math.min(apart, dist(at[i], at[j]));
  const ends = (b: { a: number; b: number }) => [b.a, b.b];
  const crossings = g.bonds.reduce((t, b, i) => t + g.bonds.slice(i + 1).filter((c) => !ends(b).some((v) => ends(c).includes(v)) && segmentsCross(at[b.a], at[b.b], at[c.a], at[c.b])).length, 0);
  return { apart, crossings };
}
const furthest = (p: Drawn, q: Drawn) => Math.max(...p.map((x, a) => dist(x, q[a])));
/** The furthest any atom of `p` lies from the nearest of its element in `q`: alike ends may change places. */
const furthestAlike = (g: LayoutInput, p: Drawn, q: Drawn) => Math.max(...p.map((x, a) => Math.min(...q.filter((_, b) => g.atoms[b].el === g.atoms[a].el).map((y) => dist(x, y)))));
const lengths = (g: LayoutInput, at: Drawn, of: readonly number[]) => g.bonds.filter((b) => of.includes(b.a) || of.includes(b.b)).map((b) => dist(at[b.a], at[b.b]));

const TBS = "C[Si](C)(C(C)(C)C)OC1CCCCC1";

describe("a part cleaned up with the rest held where it is", () => {
  for (const [what, smiles, part, centre] of [
    ["a tert-butyl on a ring", "CC(C)(C)c1ccccc1", [0, 1, 2, 3], 1],
    ["a CF3 on a ring", "FC(F)(F)c1ccccc1", [0, 1, 2, 3], 1],
    ["a tert-butyl on a silyl ether's Si, the silyl group whole", TBS, [0, 1, 2, 3, 4, 5, 6], 3],
    ["a tert-butyl on an ester", "CC(C)(C)OC(=O)CCC", [0, 1, 2, 3], 1],
  ] as const) {
    it(`draws ${what} as a fan, as in the whole structure's drawing, never a cross`, () => {
      const g = fromSmiles(smiles);
      const before = whole(g).places;
      expect(gaps(g, before, centre)).toEqual([60, 60, 120, 120]);
      const after = cleaned(g, part, shaken(before, part));
      expect(gaps(g, after, centre)).toEqual([60, 60, 120, 120]);
      for (const l of lengths(g, after, part)) expect(l).toBeCloseTo(1, 6);
    });
  }

  it("draws a chain's C(CH3)2, and a silyl ether's Si, at four right angles, the chain through it as the rest has its ends: turned there, or straight on", () => {
    // (a chain straight on through a C(CH3)2: its ends two bonds apart)
    const straight: Drawn = [{ x: -1.5, y: -Math.sqrt(3) / 2 }, { x: -1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 1.5, y: Math.sqrt(3) / 2 }];
    for (const [smiles, part, centre, ends, places, turned] of [
      ["CCCCC(C)(C)CCCC", [4, 5, 6], 4, [3, 7], undefined, 90],
      [TBS, [0, 1, 2], 1, [3, 7], undefined, 180],
      ["CCC(C)(C)CC", [2, 3, 4], 2, [1, 5], straight, 180],
    ] as const) {
      const g = fromSmiles(smiles);
      const at = places ?? whole(g).places;
      const through = (p: Drawn) => Math.abs(deg(wrap(angleOf(sub(p[ends[0]], p[centre])) - angleOf(sub(p[ends[1]], p[centre])))));
      expect(through(at)).toBeCloseTo(turned, 4);
      const after = cleaned(g, part, shaken(at, part));
      expect(gaps(g, after, centre)).toEqual([90, 90, 90, 90]);
      expect(through(after)).toBeCloseTo(turned, 4);
    }
  });

  it("keeps the part off the rest where a way round it is free: an OH off the phenyl beside it, a silyl methyl off the ring, a chain turned to its other side", () => {
    for (const [smiles, part] of [
      ["O[C@@H](c1ccccc1)C(=O)OC", [0, 1]],
      [TBS, [0, 1, 2]],
      [TBS, [0, 1, 2, 3, 4, 5, 6]],
      // (a chain ortho to an ester's: of its ways, some lie across the ester)
      ["CCCCc1ccccc1C(=O)OC", [0, 1, 2, 3]],
      ["CC(C)CCc1ccccc1OCc1ccccc1", [0, 1, 2, 3, 4]],
    ] as const) {
      const g = fromSmiles(smiles);
      const { places, stereo } = whole(g);
      // (however it lay: each atom of it put near the middle of the rest, where the rest's atoms are)
      const rest = places.filter((_, a) => !(part as readonly number[]).includes(a));
      const over = centroid(rest);
      const lay = places.map((p, a) => ((part as readonly number[]).includes(a) ? { x: over.x + 0.3 * Math.cos(a), y: over.y + 0.3 * Math.sin(a) } : p));
      for (const at of [shaken(places, part), lay]) {
        const after = cleaned(g, part, at, { stereo });
        expect([smiles, runsInto(g, after).crossings]).toEqual([smiles, 0]);
        expect(runsInto(g, after).apart).toBeGreaterThan(0.8);
      }
    }
  });

  it("carries a chain on as a zigzag, however it lay", () => {
    const g = fromSmiles("CCCCCCCc1ccccc1");
    const chain = [0, 1, 2, 3, 4, 5];
    const before = whole(g).places;
    // (curled up: each atom a sixth of a turn on from the last)
    const curl: Drawn = before.map((p) => ({ ...p }));
    let way = angleOf(sub(before[6], before[7])) + Math.PI / 3;
    for (let a = 5; a >= 0; a--) {
      curl[a] = { x: curl[a + 1].x + Math.cos(way), y: curl[a + 1].y + Math.sin(way) };
      way += Math.PI / 3.5;
    }
    const after = cleaned(g, chain, curl);
    for (let a = 1; a < 7; a++) expect(dist(after[a - 1], after[a + 1])).toBeCloseTo(Math.sqrt(3), 6);
    // (every other atom on one line)
    for (let a = 0; a < 4; a++) expect(dist(after[a], after[a + 4])).toBeCloseTo(2 * Math.sqrt(3), 6);
  });

  it("fits the rest's own directions, drawn by hand at odd angles: a bond straight out of a ring by the ring's bonds as they are, one on a chain in the gap its two leave", () => {
    const ring = fromSmiles("CCCc1ccccc1");
    const askew = shaken(whole(ring).places, [4, 5, 6, 7, 8], 0.08).map((p) => ({ x: p.x * Math.cos(0.3) - p.y * Math.sin(0.3), y: p.x * Math.sin(0.3) + p.y * Math.cos(0.3) }));
    const out = cleaned(ring, [0, 1, 2], shaken(askew, [0, 1, 2]));
    const [p, q] = neighbours(ring, 3).filter((n) => n !== 2).map((n) => angleOf(sub(out[n], out[3])));
    const between = angleOf({ x: dir(p).x + dir(q).x, y: dir(p).y + dir(q).y });
    expect(Math.abs(deg(wrap(angleOf(sub(out[2], out[3])) - between)))).toBeCloseTo(180, 4);
    // (an ethyl on the middle of a chain drawn 104 degrees wide there)
    const branch = fromSmiles("CCC(CC)CC");
    const at: Drawn = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, dir(0), { x: 1.5, y: 0.8 }, dir((104 * Math.PI) / 180), { x: -0.9, y: 1.7 }];
    const after = cleaned(branch, [0, 1], shaken(at, [0, 1], 1));
    expect(deg(angleOf(sub(after[1], after[2])))).toBeCloseTo(52 - 180, 4);
  });

  it("cleans two groups selected at once, each as it is alone", () => {
    const g = fromSmiles("CC(C)(C)c1ccc(C(F)(F)F)cc1");
    const parts = [[0, 1, 2, 3], [8, 9, 10, 11]];
    const before = shaken(whole(g).places, parts.flat());
    const both = cleaned(g, parts.flat(), before);
    for (const part of parts) {
      const alone = cleaned(g, part, before);
      for (const a of part) expect(dist(both[a], alone[a])).toBeLessThan(1e-6);
    }
    expect([gaps(g, both, 1), gaps(g, both, 8)]).toEqual([[60, 60, 120, 120], [60, 60, 120, 120]]);
  });

  it("the second of two groups selected at once is kept off the first as it now lies", () => {
    // (two chains ortho to each other, both to be drawn)
    const g = fromSmiles("CCCCc1ccccc1CCCC");
    const part = [0, 1, 2, 3, 10, 11, 12, 13];
    const { places } = whole(g);
    const after = cleaned(g, part, shaken(places, part, 0.6));
    expect(runsInto(g, after)).toMatchObject({ crossings: 0 });
    expect(runsInto(g, after).apart).toBeGreaterThan(0.8);
  });

  const several = [
    ["CC(C)(C)c1ccccc1", [0, 1, 2, 3]],
    [TBS, [0, 1, 2]],
    [TBS, [0, 1, 2, 3, 4, 5, 6]],
    ["CC(C)(C)C(=O)OCCc1ccccc1", [0, 1, 2, 3, 4, 5]],
    ["CCOC(=O)C(C)(C)CCCC", [5, 6, 7]],
    ["O[C@@H](c1ccccc1)C(=O)OC", [0, 1]],
    ["CCCC(CC)CCCc1ccccc1", [3, 4, 5, 6, 7]],
    ["CS(=O)(=O)c1ccc(CP(=O)(OCC)OCC)cc1", [8, 9, 10, 11, 12, 13, 14, 15, 16]],
  ] as const;
  it("puts a part back where the whole structure's drawing had it, and cleaned a second time changes nothing", () => {
    for (const [smiles, part] of several) {
      const g = fromSmiles(smiles);
      const { places, stereo } = whole(g);
      expect([smiles, furthest(cleaned(g, part, places, { stereo }), places) < 1e-3]).toEqual([smiles, true]);
      const once = cleaned(g, part, shaken(places, part), { stereo });
      expect([smiles, furthestAlike(g, cleaned(g, part, once, { stereo }), once) < 1e-6]).toEqual([smiles, true]);
    }
  });

  it("where no way is free, clears the rest by its bond turned a little or drawn longer, the rest where it is", () => {
    // (a propyl's last two atoms on a CH2, a chloride ion where each of the two ways puts the first)
    const g = fromSmiles("CCC.[Cl-].[Cl-]");
    const on = (t: number, r = 1): Point => ({ x: r * Math.cos((t * Math.PI) / 180), y: r * Math.sin((t * Math.PI) / 180) });
    const at: Drawn = [on(150), { x: 0, y: 0 }, on(30), on(150, 1.2), on(-90, 1.2)];
    const after = cleaned(g, [0], at);
    for (const ion of [3, 4]) expect(dist(after[0], after[ion])).toBeGreaterThan(0.5);
    expect(dist(after[0], after[1])).toBeLessThan(1.51);
  });

  it("between two atoms a little nearer each other than its drawing has them, gives a little at every angle, its ring regular", () => {
    const g = fromSmiles("CCCc1ccc(CCC)cc1");
    const ring = [3, 4, 5, 6, 10, 11];
    const { places } = whole(g);
    // (one propyl moved a fifth of a bond toward the other, and aside)
    const [p, q] = [places[2], places[7]];
    const along = dir(angleOf(sub(q, p)));
    const at = places.map((x, a) => (a > 2 ? (a >= 7 && a <= 9 ? { x: x.x - 0.15 * along.x + 0.2 * along.y, y: x.y - 0.15 * along.y - 0.2 * along.x } : x) : x));
    const after = cleaned(g, ring, shaken(at, ring));
    const middle = centroid(ring.map((a) => after[a]));
    for (const a of ring) expect(dist(after[a], middle)).toBeCloseTo(1, 6);
    // (both bonds to the rest share what is short, neither left to take it all)
    for (const [a, b] of [[2, 3], [6, 7]]) expect(Math.abs(dist(after[a], after[b]) - 1)).toBeLessThan(0.1);
  });

  it("is refused, and says why, where the part is bound to a metal by its double bond", () => {
    // (but-1-ene on platinum: the metal's bond ends at the middle of the double bond, which the part would take along)
    const g: LayoutInput = {
      atoms: [{ el: "C" }, { el: "C" }, { el: "C" }, { el: "C" }, { el: "*", pi: [0, 1] }, { el: "Pt" }, { el: "Cl" }],
      bonds: [{ a: 0, b: 1, order: 2 }, { a: 1, b: 2, order: 1 }, { a: 2, b: 3, order: 1 }, { a: 4, b: 5, order: 1 }, { a: 5, b: 6, order: 1 }],
    };
    const r = layoutAround(g, [0, 1], { at: whole(g).places, unit: 1, held: true });
    expect(r).toEqual({ refused: "it is bound to a metal, whose surroundings are drawn as a whole" });
    // (its ethyl, beside it, is not)
    expect(layoutAround(g, [2, 3], { at: whole(g).places, unit: 1, held: true })).not.toHaveProperty("refused");
  });

  it("leaves an atom drawn in perspective the way it was drawn from it, which says where its group stands", () => {
    const g = fromSmiles("CCC1CCCCC1");
    const { places } = whole(g);
    const from = angleOf(sub(places[1], places[2])) + 0.6;
    const at = places.map((p, a) => (a === 1 ? { x: places[2].x + 1.2 * Math.cos(from), y: places[2].y + 1.2 * Math.sin(from) } : p));
    const ring = [2, 3, 4, 5, 6, 7];
    const after = cleaned(g, [0, 1], at, { deep: ring });
    expect(wrap(angleOf(sub(after[1], after[2])) - from)).toBeCloseTo(0, 6);
    expect(dist(after[1], after[2])).toBeCloseTo(1, 6);
    // (and flat, straight out of the ring)
    expect(wrap(angleOf(sub(cleaned(g, [0, 1], at)[1], after[2])) - angleOf(sub(places[1], places[2])))).toBeCloseTo(0, 6);
  });
});
