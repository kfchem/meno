/**
 * A long chain goes on through a cis double bond, a triple bond and a carbon with two ends on it (docs/LAYOUT-2D.md, *Chains*). Known
 * answers: the compounds below, whose chains are what their names say - a zigzag of 120 degrees, level; a triple bond's four atoms in one
 * line (GR-4.1.1); at a carbon of four bonds in a chain 120 degrees between the chain's two and 60 between its two ends (GR-4.1.3).
 */
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { layout2D } from "./engine";
import { layoutMetrics } from "./metrics";
import { fromSmiles } from "./testdata/fromSmiles";
import { drawsAlikeInAnyOrder } from "./testdata/inAnyOrder";
import { readsBackAsGiven } from "./testdata/readBack";

const from = (first: number, n: number) => Array.from({ length: n }, (_, k) => first + k);

function drawn(smiles: string) {
  const g = fromSmiles(smiles);
  const { x, y, wedges } = layout2D(g);
  /** The heights some atoms span, in bond lengths: half of one in a level zigzag. */
  const span = (atoms: readonly number[]) => Math.max(...atoms.map((a) => y[a])) - Math.min(...atoms.map((a) => y[a]));
  /** The angle at `a` between its bonds to `b` and `c`, in degrees. */
  const angle = (b: number, a: number, c: number) => {
    const t = Math.atan2(y[b] - y[a], x[b] - x[a]) - Math.atan2(y[c] - y[a], x[c] - x[a]);
    return Math.abs((Math.atan2(Math.sin(t), Math.cos(t)) * 180) / Math.PI);
  };
  /** Whether a chain runs one way across the page, no atom further back than the one before it. */
  const oneWay = (atoms: readonly number[]) => {
    const steps = atoms.slice(1).map((a, k) => x[a] - x[atoms[k]]);
    return steps.every((d) => d > -0.01) || steps.every((d) => d < 0.01);
  };
  return { x, y, wedges, span, angle, oneWay };
}

describe("a cis double bond in a long chain is a step in it, wherever it is and whatever the chain ends on", () => {
  /** Each with its chain's atoms in order, and the place in it of the double bond's first. */
  const CIS: [name: string, smiles: string, chain: number[], at: number][] = [
    ["(Z)-7-tetradecene", "CCCCCC/C=C\\CCCCCC", from(0, 14), 6],
    ["(Z)-9-octadecene", "CCCCCCCC/C=C\\CCCCCCCC", from(0, 18), 8],
    ["(Z)-11-docosene", "CCCCCCCCCC/C=C\\CCCCCCCCCC", from(0, 22), 10],
    ["(Z)-9-tricosene", "CCCCCCCCCCCCC/C=C\\CCCCCCCC", from(0, 23), 13],
    ["(Z)-9-octadecene-1,18-diol", "OCCCCCCCC/C=C\\CCCCCCCCO", from(1, 18), 8],
    ["oleyl alcohol", "OCCCCCCCC/C=C\\CCCCCCCC", from(1, 18), 8],
    ["oleonitrile", "N#CCCCCCCC/C=C\\CCCCCCCC", from(2, 17), 7],
    ["(Z)-11-octadecenyl acetate", "CC(=O)OCCCCCCCCCC/C=C\\CCCCCC", from(4, 18), 10],
  ];
  it.each(CIS)("%s: level either side of it, one bond upright", (_, smiles, chain, at) => {
    const d = drawn(smiles);
    const upright = chain.slice(1).filter((a, k) => Math.abs(d.x[a] - d.x[chain[k]]) < 0.01);
    expect(upright).toHaveLength(1);
    expect([chain[at], chain[at + 2]]).toContain(upright[0]);
    // (the step's bond is the one before the double bond, or the one after it)
    const cut = chain.indexOf(upright[0]);
    for (const part of [chain.slice(0, cut), chain.slice(cut)]) expect(d.span(part)).toBeLessThan(0.55);
    expect(d.oneWay(chain)).toBe(true);
  });
  readsBackAsGiven("chains that step", CIS.map(([name, smiles]) => ({ name, smiles })), 700);
});

describe("a triple bond in a long chain lies along the zigzag, the chain going on level past it", () => {
  /** Each with its chain's atoms in order, and the places in it of the straight run's first and last. */
  const STRAIGHT: [name: string, smiles: string, chain: number[], first: number, last: number][] = [
    ["4-octyne", "CCCC#CCCC", from(0, 8), 3, 4],
    ["7-tetradecyne", "CCCCCCC#CCCCCCC", from(0, 14), 6, 7],
    ["9-octadecyne", "CCCCCCCCC#CCCCCCCCC", from(0, 18), 8, 9],
    ["7-octadecyne", "CCCCCCC#CCCCCCCCCCC", from(0, 18), 6, 7],
    ["7,9-hexadecadiyne", "CCCCCCC#CC#CCCCCCC", from(0, 16), 6, 9],
    ["9-tetradecyn-1-ol", "OCCCCCCCCC#CCCCC", from(1, 14), 8, 9],
    ["9-octadecynoic acid", "OC(=O)CCCCCCCC#CCCCCCCCC", [1, ...from(3, 17)], 8, 9],
    ["6-octadecynoic acid", "OC(=O)CCCCC#CCCCCCCCCCCC", [1, ...from(3, 17)], 5, 6],
  ];
  it.each(STRAIGHT)("%s", (_, smiles, chain, first, last) => {
    const d = drawn(smiles);
    for (let k = first; k <= last; k++) expect(d.angle(chain[k - 1], chain[k], chain[k + 1])).toBeCloseTo(180, 3);
    // (the run is one long bond of the zigzag, 30 degrees off the level; the chain level from its next atom on, on either side)
    const [p, q] = [chain[first - 1], chain[last + 1]];
    expect(Math.abs((d.y[q] - d.y[p]) / (d.x[q] - d.x[p]))).toBeCloseTo(Math.tan(Math.PI / 6), 4);
    for (const part of [chain.slice(0, first), chain.slice(last + 1)]) expect(d.span(part)).toBeLessThan(0.55);
    expect(d.oneWay(chain)).toBe(true);
  });

  it("an acid's C=O at its end stands straight up, as with no triple bond", () => {
    const d = drawn("OC(=O)CCCCC#CCCCCCCCCCCC");
    expect(d.x[2] - d.x[1]).toBeCloseTo(0, 3);
    expect(d.y[2] - d.y[1]).toBeCloseTo(1, 3);
  });

  it("where no such chain goes on past it the run stays level: 3-hexyne, a silylated diyne, two ethers of butynediol, a diol with a cross either side", () => {
    for (const [smiles, a, b] of [
      ["CCC#CCC", 2, 3],
      ["C[Si](C)(C)C#CC#C[Si](C)(C)C", 4, 7],
      ["CCCCOCC#CCOCCCC", 6, 7],
      ["CC(C)CC(C)(O)C#CC(C)(O)CC(C)C", 7, 8],
    ] as const) {
      const d = drawn(smiles);
      expect(d.y[a] - d.y[b], smiles).toBeCloseTo(0, 3);
    }
  });
});

describe("a row of double bonds in a chain", () => {
  /**
   * Three double bonds in a row with their configuration given, by the row's four atoms between the two groups the configuration is said
   * of: those on the same side of the row (1), or on either side (-1).
   */
  const GIVEN: [name: string, smiles: string, atoms: number[], side: number][] = [
    ["(6Z)-6,7,8-tetradecatriene", "CCCCC/C=C=C=C\\CCCCC", from(4, 6), 1],
    ["(6E)-6,7,8-tetradecatriene", "CCCCC/C=C=C=C/CCCCC", from(4, 6), -1],
    ["3,6-dimethyl-3,4,5-octatriene, its ethyls on one side", "CC/C(C)=C=C=C(C)\\CC", [1, 2, 4, 5, 6, 8], 1],
    ["3,6-dimethyl-3,4,5-octatriene, its ethyls on either side", "CC/C(C)=C=C=C(C)/CC", [1, 2, 4, 5, 6, 8], -1],
    ["5,8-dimethyl-5,6,7-dodecatriene, its butyls on one side", "CCCC/C(C)=C=C=C(C)\\CCCC", [3, 4, 6, 7, 8, 10], 1],
    ["5,8-dimethyl-5,6,7-dodecatriene, its butyls on either side", "CCCC/C(C)=C=C=C(C)/CCCC", [3, 4, 6, 7, 8, 10], -1],
  ];
  it.each(GIVEN)("%s: as given, the row in one line", (_, smiles, [p, a, m, n, b, q], side) => {
    const { x, y, angle } = drawn(smiles);
    const off = (c: number) => (x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a]);
    expect(Math.sign(off(p)) * Math.sign(off(q))).toBe(side);
    expect(angle(a, m, n)).toBeCloseTo(180, 3);
    expect(angle(m, n, b)).toBeCloseTo(180, 3);
  });
  readsBackAsGiven("chains with three double bonds in a row", GIVEN.map(([name, smiles]) => ({ name, smiles })), 700);

  it("lies along the zigzag where the chain alone goes on past it, and level where another group is on its end", () => {
    const level: [smiles: string, first: number, last: number, off: number][] = [
      ["CCCCCC=C=CCCCCC", 5, 7, 30],
      ["CCCCC/C=C=C=C/CCCCC", 5, 8, 30],
      ["CCCCC(C)=C=C(C)CCCC", 4, 7, 0],
      ["CCCCCC(C)=C=CCCCCC", 5, 8, 0],
      ["CCC(C)=C=C=C(C)CC", 2, 6, 0],
      ["CC/C(C)=C=C=C(C)\\CC", 2, 6, 0],
      ["CCCCC(C)=C=C=C(C)CCCC", 4, 8, 0],
    ];
    for (const [smiles, first, last, off] of level) {
      const { x, y } = drawn(smiles);
      expect([smiles, Math.round((Math.atan2(Math.abs(y[last] - y[first]), Math.abs(x[last] - x[first])) * 180) / Math.PI)]).toEqual([smiles, off]);
    }
  });
});

describe("a long chain goes on in its zigzag through a carbon with two ends on it", () => {
  /** Each with its chain's atoms in order, the carbon and its two ends. */
  const FOUR: [name: string, smiles: string, chain: number[], at: number, ends: [number, number]][] = [
    ["9,9-dimethylheptadecane", "CCCCCCCCC(C)(C)CCCCCCCC", [...from(0, 9), ...from(11, 8)], 8, [9, 10]],
    ["6,6-dimethyloctadecane", "CCCCCC(C)(C)CCCCCCCCCCCC", [...from(0, 6), ...from(8, 12)], 5, [6, 7]],
    ["9-methylheptadecan-9-ol", "CCCCCCCCC(C)(O)CCCCCCCC", [...from(0, 9), ...from(11, 8)], 8, [9, 10]],
    ["9,9-difluorooctadecanoic acid", "CCCCCCCCCC(F)(F)CCCCCCCC(=O)O", [...from(0, 10), ...from(12, 8)], 9, [10, 11]],
    // (through an N or a Si with two methyls as through a carbon)
    ["didodecyldimethylammonium", "CCCCCCCCCCCC[N+](C)(C)CCCCCCCCCCCC", [...from(0, 13), ...from(15, 12)], 12, [13, 14]],
    ["dimethyldioctylsilane", "CCCCCCCC[Si](C)(C)CCCCCCCC", [...from(0, 9), ...from(11, 8)], 8, [9, 10]],
    // (one methyl, and a small group beside it)
    ["2-methyl-2-octyldecan-1-ol", "CCCCCCCCC(C)(CO)CCCCCCCC", [...from(0, 9), ...from(12, 8)], 8, [9, 10]],
    ["2-hexyl-2-methylnonanoic acid", "CCCCCCCC(C)(C(=O)O)CCCCCC", [...from(0, 8), ...from(12, 6)], 7, [8, 9]],
    ["2-butyl-2-methyldecanenitrile", "CCCCCCCCC(C)(C#N)CCCC", [...from(0, 9), ...from(12, 4)], 8, [9, 10]],
    ["7-ethyltetradecan-7-ol", "CCCCCCCC(O)(CC)CCCCCC", [...from(0, 8), ...from(11, 6)], 7, [8, 9]],
  ];
  it.each(FOUR)("%s: 120 degrees between the chain's bonds, 60 between its ends, the chain level", (_, smiles, chain, at, [e, f]) => {
    const d = drawn(smiles);
    const k = chain.indexOf(at);
    expect(d.angle(chain[k - 1], at, chain[k + 1])).toBeCloseTo(120, 3);
    expect(d.angle(e, at, f)).toBeCloseTo(60, 3);
    expect(Math.min(d.angle(chain[k - 1], at, e), d.angle(chain[k - 1], at, f))).toBeCloseTo(90, 3);
    expect(d.span(chain)).toBeLessThan(0.55);
    expect(d.oneWay(chain)).toBe(true);
  });

  it("is drawn alike with its configuration given and without: 9-methyloctadecan-9-ol", () => {
    const [open, given] = ["CCCCCCCCCC(C)(O)CCCCCCCC", "CCCCCCCCC[C@](C)(O)CCCCCCCC"].map(drawn);
    open.x.forEach((x, a) => expect(Math.hypot(x - given.x[a], open.y[a] - given.y[a])).toBeLessThan(1e-6));
    expect(open.wedges).toHaveLength(0);
    expect(given.wedges.length).toBeGreaterThan(0);
  });

  it("not on a shorter chain, on one a ring carries, or beside a triple bond: a cross there, as ever", () => {
    for (const [smiles, at, ends] of [
      ["CCCC(C)(C)CCC", 3, [4, 5]],
      ["CCCCC(C)(O)C/C=C/[C@H]1[C@H](O)CC(=O)[C@@H]1CCCCCCC(=O)OC", 4, [5, 6]],
      ["CC(C)CC(C)(O)C#CC(C)(O)CC(C)C", 4, [5, 6]],
      ["CCCC(C)(CO)CCC", 3, [4, 5]],
      ["CCCCCCCCCCCC[N+](C)(C)Cc1ccccc1", 12, [13, 14]],
    ] as const) {
      const d = drawn(smiles);
      expect(Math.min(d.angle(ends[0], at, ends[1]), 90), smiles).toBeCloseTo(90, 1);
    }
  }, measured(1_350));
  readsBackAsGiven("tertiary alcohols on a chain", [{ name: "9-methyloctadecan-9-ol", smiles: "CCCCCCCCC[C@](C)(O)CCCCCCCC" }, { name: "cicutoxin", smiles: "CCC[C@@H](O)/C=C/C=C/C=C/C#CC#CCCCO" }], 700);
});

describe("how a chain that is the whole drawing is weighed", () => {
  const measureOf = (g: ReturnType<typeof fromSmiles>, places: readonly { x: number; y: number }[]) =>
    layoutMetrics({ x: places.map((p) => p.x), y: places.map((p) => p.y), edges: g.bonds.map(({ a, b }) => [a, b] as [number, number]), orders: g.bonds.map((b) => b.order), elements: g.atoms.map((a) => a.el), hydrogens: g.atoms.map((a) => a.hs ?? 0) });

  it("9,9-dimethylheptadecane: no angle off with its methyls 60 degrees apart on the chain's wider side, and off as a cross", () => {
    const g = fromSmiles("CCCCCCCCC(C)(C)CCCCCCCC");
    const h = Math.sqrt(3) / 2;
    const chain = from(0, 17).map((k) => ({ x: k * h, y: k % 2 ? -0.5 : 0 }));
    const withEnds = (ways: readonly number[]) => [...chain.slice(0, 9), ...ways.map((w) => ({ x: 8 * h + Math.cos((w * Math.PI) / 180), y: Math.sin((w * Math.PI) / 180) })), ...chain.slice(9)];
    expect(measureOf(g, withEnds([120, 60])).angleError).toBeCloseTo(0, 6);
    expect(measureOf(g, withEnds([150, 30])).angleError).toBeGreaterThan(1);
  });

  it("the same carbon of a part laid out alone, two atoms standing for the chain either side of it: by what the whole structure says of the chain", () => {
    // (atom 0 the carbon, 1 and 2 its methyls, 3 and 4 the chain's atoms next to it)
    const at = (ways: readonly number[]) => [{ x: 0, y: 0 }, ...ways.map((w) => ({ x: Math.cos((w * Math.PI) / 180), y: Math.sin((w * Math.PI) / 180) }))];
    const angleError = (longChain: boolean, places: readonly { x: number; y: number }[]) =>
      layoutMetrics({
        x: places.map((p) => p.x), y: places.map((p) => p.y),
        edges: [[0, 1], [0, 2], [0, 3], [0, 4]], orders: [1, 1, 1, 1],
        elements: ["C", "C", "C", "C", "C"], hydrogens: [0, 3, 3, 2, 2],
        onward: [false, false, false, true, true], longChain: [longChain, undefined, undefined, undefined, undefined],
      }).angleError;
    const zigzag = at([120, 60, 210, -30]);
    const cross = at([90, 0, 180, -90]);
    expect(angleError(true, zigzag)).toBeCloseTo(0, 6);
    expect(angleError(true, cross)).toBeGreaterThan(1);
    expect(angleError(false, zigzag)).toBeGreaterThan(1);
    expect(angleError(false, cross)).toBeCloseTo(0, 6);
  });

  it("9-octadecyne: level either side of the triple bond before a V with it level", () => {
    const g = fromSmiles("CCCCCCCCC#CCCCCCCCC");
    const walk = (ways: readonly number[]) => ways.reduce<{ x: number; y: number }[]>((p, w) => [...p, { x: p[p.length - 1].x + Math.cos((w * Math.PI) / 180), y: p[p.length - 1].y + Math.sin((w * Math.PI) / 180) }], [{ x: 0, y: 0 }]);
    const zigzag = (n: number, one: number, two: number) => from(0, n).map((k) => (k % 2 ? two : one));
    const level = measureOf(g, walk([...zigzag(7, 30, -30), -30, -30, -30, ...zigzag(7, 30, -30)]));
    const bent = measureOf(g, walk([...zigzag(7, -60, 0), 0, 0, 0, ...zigzag(7, 60, 0)]));
    expect(level.chainTilt).toBeCloseTo(0, 6);
    expect(bent.chainTilt).toBeCloseTo(30, 6);
    expect(bent.score).toBeGreaterThan(level.score + 1);
  });
});

drawsAlikeInAnyOrder(
  "long chains that go on",
  [
    { name: "(Z)-9-octadecene", smiles: "CCCCCCCC/C=C\\CCCCCCCC" },
    { name: "(Z)-9-tricosene", smiles: "CCCCCCCCCCCCC/C=C\\CCCCCCCC" },
    { name: "9-octadecyne", smiles: "CCCCCCCCC#CCCCCCCCC" },
    { name: "7-octadecyne", smiles: "CCCCCCC#CCCCCCCCCCC" },
    { name: "9,9-dimethylheptadecane", smiles: "CCCCCCCCC(C)(C)CCCCCCCC" },
    { name: "9-methylheptadecan-9-ol", smiles: "CCCCCCCCC(C)(O)CCCCCCCC" },
    { name: "8-hydroxy-2,2,14,14-tetramethylpentadecanedioic acid", smiles: "OC(=O)C(C)(C)CCCCCC(O)CCCCCC(C)(C)C(=O)O" },
  ],
  measured(700),
);
