/**
 * A long chain with something on it is drawn as the same chain without: level, one zigzag, the branch on it, an acid at its right end
 * with its C=O straight up (docs/LAYOUT-2D.md, *Chains*). Known answers: the compounds below, whose chains and branches are what their
 * names say.
 */
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { layout2D } from "./engine";
import { layoutMetrics } from "./metrics";
import { fromSmiles } from "./testdata/fromSmiles";
import { drawsAlikeInAnyOrder } from "./testdata/inAnyOrder";

const GROUPS: [name: string, smiles: string, atoms: number][] = [
  ["methyl", "C", 1],
  ["OH", "O", 1],
  ["methoxy", "OC", 2],
  ["chloro", "Cl", 1],
  ["oxo", "=O", 1],
  ["ethyl", "CC", 2],
  ["isopropyl", "C(C)C", 3],
];

/** A drawing's places by its SMILES's atoms, its bonds' length, and the heights a list of atoms spans in it. */
function drawn(smiles: string) {
  const g = fromSmiles(smiles);
  const { x, y, wedges } = layout2D(g);
  const lengths = g.bonds.map(({ a, b }) => Math.hypot(x[a] - x[b], y[a] - y[b])).sort((p, q) => p - q);
  const L = lengths[lengths.length >> 1];
  const span = (atoms: readonly number[]) => (Math.max(...atoms.map((a) => y[a])) - Math.min(...atoms.map((a) => y[a]))) / L;
  return { x, y, wedges, L, span };
}

/** An acid's last three atoms, its C, its =O and its OH: the C=O straight up. */
const acidUp = ({ x, y, L }: ReturnType<typeof drawn>, c: number) => {
  expect(Math.abs(x[c + 1] - x[c])).toBeLessThan(0.02 * L);
  expect(y[c + 1] - y[c]).toBeGreaterThan(0.9 * L);
};

describe("a long chain with one branch lies level, whatever and wherever it is", () => {
  it.each([10, 13, 16, 20].flatMap((n) => GROUPS.map((group) => [n, ...group] as const)))("of %i carbons, with %s at each place", (n, _, group, atoms) => {
    for (let at = 3; at <= n - 1; at++) {
      const d = drawn(`${"C".repeat(n - at)}C(${group})${"C".repeat(at - 2)}C(=O)O`);
      // (atom 0 is C-n, the carbon of the branch n - at, C-1 the third from the end)
      const c1 = n - 1 + atoms;
      const chain = Array.from({ length: n }, (_, k) => (k <= n - at ? k : k + atoms));
      // (near its far end the branch may be as long as what the chain has left: either of the two carries the line on)
      const level = atoms >= n - at ? chain.slice(n - at) : chain;
      expect(d.span(level), `at ${at}`).toBeLessThan(0.55);
      expect(d.x[c1], `at ${at}`).toBeCloseTo(Math.max(...chain.map((a) => d.x[a])), 6);
      acidUp(d, c1);
    }
  }, measured(6000));
});

describe("an acid with something on the carbon next to it", () => {
  it.each(GROUPS)("a %s: the chain level from there on, the C=O straight up", (_, group, atoms) => {
    const d = drawn(`${"C".repeat(15)}C(${group})C(=O)O`);
    expect(d.span(Array.from({ length: 16 }, (_, k) => k))).toBeLessThan(0.55);
    acidUp(d, 16 + atoms);
  }, measured(3000));

  it("on a chain of fewer than eight it is drawn as it was: 2-ethylhexanoic acid's carboxyl straight up from its chain", () => {
    const { x, y, L } = drawn("CCCCC(CC)C(=O)O");
    expect(Math.abs(x[7] - x[4])).toBeLessThan(0.02 * L);
    expect(y[7] - y[4]).toBeGreaterThan(0.9 * L);
  }, measured(3000));
});

describe("long chains with several things on them", () => {
  /** Each with its chain's atoms as its SMILES has them, and its acid's carbon (-1 for none). */
  const CASES: [name: string, smiles: string, chain: number[], acid: number][] = [
    ["phytanic acid", "CC(C)CCCC(C)CCCC(C)CCCC(C)CC(=O)O", [1, 3, 4, 5, 6, 8, 9, 10, 11, 13, 14, 15, 16, 18, 19], 19],
    ["pristane", "CC(C)CCCC(C)CCCC(C)CCCC(C)C", [1, 3, 4, 5, 6, 8, 9, 10, 11, 13, 14, 15, 16], -1],
    ["phytol", "CC(C)CCC[C@@H](C)CCC[C@@H](C)CCC/C(C)=C/CO", [1, 3, 4, 5, 6, 8, 9, 10, 11, 13, 14, 15, 16, 18, 19], -1],
    ["tuberculostearic acid", "CCCCCCCC[C@@H](C)CCCCCCCCC(=O)O", [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18], 18],
    ["12-hydroxystearic acid", "CCCCCC[C@@H](O)CCCCCCCCCCC(=O)O", [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18], 18],
    ["9,10-dihydroxystearic acid", "CCCCCCCCC(O)C(O)CCCCCCCC(=O)O", [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 14, 15, 16, 17, 18, 19], 19],
    ["lactobacillic acid", "CCCCCCC1CC1CCCCCCCCCC(=O)O", [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18], 18],
    ["9-heptadecanone", "CCCCCCCCC(=O)CCCCCCCC", [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17], -1],
    ["2-hexyldecanoic acid", "CCCCCCCCC(C(=O)O)CCCCCC", [0, 1, 2, 3, 4, 5, 6, 7, 8, 12, 13, 14, 15, 16, 17], -1],
    ["sphingosine", "CCCCCCCCCCCCC/C=C/[C@@H](O)[C@@H](N)CO", [...Array(16).keys(), 17, 19], -1],
    ["sorbitol", "OC[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO", [1, 2, 4, 6, 8, 10], -1],
  ];
  it.each(CASES)("%s: its chain level", (_, smiles, chain, acid) => {
    const d = drawn(smiles);
    expect(d.span(chain)).toBeLessThan(0.55);
    if (acid >= 0) {
      expect(d.x[acid]).toBeCloseTo(Math.max(...chain.map((a) => d.x[a])), 6);
      acidUp(d, acid);
    }
  }, measured(3000));

  it("a stereocentre on it has its wedge on the branch, the chain plain", () => {
    // (12-hydroxystearic acid's C-12 is atom 6, its OH atom 7)
    const { wedges } = drawn("CCCCCC[C@@H](O)CCCCCCCCCCC(=O)O");
    expect(wedges.map(({ from, to }) => [from, to])).toEqual([[6, 7]]);
  }, measured(3000));

  it.each([
    ["ricinoleic acid", "CCCCCC[C@@H](O)C/C=C\\CCCCCCCC(=O)O", [0, 1, 2, 3, 4, 5, 6, 8], [11, 12, 13, 14, 15, 16, 17, 18]],
    ["12-oxo-octadec-9-enoic acid", "CCCCCCC(=O)C/C=C\\CCCCCCCC(=O)O", [0, 1, 2, 3, 4, 5, 6, 8], [11, 12, 13, 14, 15, 16, 17, 18]],
    ["ricinoleic acid's acetate", "CCCCCC[C@@H](OC(C)=O)C/C=C\\CCCCCCCC(=O)O", [0, 1, 2, 3, 4, 5, 6, 11], [14, 15, 16, 17, 18, 19, 20, 21]],
    ["2-hydroxyoleic acid", "CCCCCCCC/C=C\\CCCCCCC(O)C(=O)O", [0, 1, 2, 3, 4, 5, 6, 7], [10, 11, 12, 13, 14, 15, 16]],
  ])("%s: one step at its cis double bond, level either side", (_, smiles, before, after) => {
    const d = drawn(smiles);
    expect(d.span(before)).toBeLessThan(0.55);
    expect(d.span(after)).toBeLessThan(0.55);
    const middle = (atoms: readonly number[]) => (Math.max(...atoms.map((a) => d.y[a])) + Math.min(...atoms.map((a) => d.y[a]))) / 2;
    expect(Math.abs(middle(after) - middle(before)) / d.L).toBeCloseTo(1.5, 2);
    acidUp(d, after[after.length - 1] === 16 ? 18 : after[after.length - 1]);
  }, measured(3000));

  it("9-phenylheptadecanoic acid's lies level too, its phenyl on it", () => {
    expect(drawn("CCCCCCCCC(c1ccccc1)CCCCCCCC(=O)O").span([0, 1, 2, 3, 4, 5, 6, 7, 8, 15, 16, 17, 18, 19, 20, 21, 22])).toBeLessThan(0.55);
  }, measured(3000));
});

describe("chains that are not one chain with something on it lie as they did", () => {
  it("a prostaglandin's two chains leave its ring to the right, the acid's level from it, above the other", () => {
    // PGE2: the acid's chain from the ring 11 to 17 (C-1), the other C-15 at 5 to C-20 at 0
    const { x, y, L } = drawn("CCCCC[C@@H](/C=C/[C@H]1[C@@H](CC(=O)[C@@H]1C/C=C\\CCCC(=O)O)O)O");
    const acid = 20;
    expect(x[acid] - x[13]).toBeGreaterThan(5 * L);
    expect(Math.abs(y[acid] - y[14])).toBeLessThan(0.6 * L);
    expect(y[acid]).toBeGreaterThan(Math.max(...[0, 1, 2, 3, 4, 5].map((a) => y[a])));
  }, measured(3000));

  it("a ceramide's two chains lie side by side, both running the same way", () => {
    const { x, span } = drawn("CCCCCCCCCCCCCCCC(=O)N[C@@H](CO)[C@H](O)/C=C/CCCCCCCCCCCCC");
    const [acyl, base] = [Array.from({ length: 16 }, (_, k) => 15 - k), Array.from({ length: 15 }, (_, k) => 23 + k)];
    for (const chain of [acyl, base]) expect(span(chain)).toBeLessThan(0.55);
    expect(Math.sign(x[acyl[15]] - x[acyl[0]])).toBe(Math.sign(x[base[14]] - x[base[0]]));
  }, measured(3000));
});

describe("how a chain with a branch is weighed", () => {
  const h = Math.sqrt(3) / 2;
  // 9-heptadecanone level, and its halves folded down from the C=O at 60 degrees below level either way
  const level = { x: [...Array.from({ length: 17 }, (_, i) => i * h), 8 * h], y: [...Array.from({ length: 17 }, (_, i) => (i % 2 ? -0.5 : 0)), 1] };
  const folded = (() => {
    const half = Array.from({ length: 9 }, (_, i) => ({ x: Math.ceil(i / 2) * h, y: -(Math.ceil(i / 2) * 0.5 + Math.floor(i / 2)) }));
    const places = [...half.slice(1).reverse().map((p) => ({ x: -p.x, y: p.y })), ...half, { x: 0, y: 1 }];
    return { x: places.map((p) => p.x), y: places.map((p) => p.y) };
  })();
  const graph = {
    edges: [...Array.from({ length: 16 }, (_, i) => [i, i + 1] as [number, number]), [8, 17] as [number, number]],
    orders: [...Array<number>(16).fill(1), 2],
    elements: [...Array<string>(17).fill("C"), "O"],
    hydrogens: [3, ...Array<number>(7).fill(2), 0, ...Array<number>(7).fill(2), 3, 0],
  };

  it("level it is neither folded nor splayed; folded at the branch it is folded", () => {
    const l = layoutMetrics({ ...graph, ...level });
    expect(l.chainFold).toBeCloseTo(0, 9);
    expect(l.chainSplay).toBe(0);
    // (its ends 8h apart, four bonds of the zigzag along either half, of the 16h it would reach)
    const f = layoutMetrics({ ...graph, ...folded });
    expect(f.chainFold).toBeCloseTo(0.5, 6);
    expect(f.score).toBeGreaterThan(l.score + 4);
  });

  it("its long axis is read with a cis double bond's step taken out, what hangs from it past the step moved with it", () => {
    // 11,13,15-trihydroxyoctadec-8-enoic acid as drawn: C-18 to C-9 atoms 0 to 12, each OH after its carbon; C-8 to C-1 13 to 20
    const smiles = "CCCC(O)CC(O)CC(O)C/C=C\\CCCCCCC(=O)O";
    const g = fromSmiles(smiles);
    const { x, y, span } = drawn(smiles);
    const [past, before] = [[0, 1, 2, 3, 5, 6, 8, 9], [14, 15, 16, 17, 18, 19, 20]];
    expect([span(past), span(before)].every((s) => s < 0.55)).toBe(true);
    const middle = (atoms: readonly number[]) => (Math.max(...atoms.map((a) => y[a])) + Math.min(...atoms.map((a) => y[a]))) / 2;
    const graphOf = (ys: readonly number[]) => ({
      x,
      y: ys,
      edges: g.bonds.map(({ a, b }) => [a, b] as [number, number]),
      orders: g.bonds.map((b) => b.order),
      elements: g.atoms.map((a) => a.el),
      hydrogens: g.atoms.map((a) => a.hs ?? 0),
    });
    const straight = y.map((v, a) => (a <= 12 ? v + middle(before) - middle(past) : v));
    expect(Math.abs(middle(before) - middle(past))).toBeGreaterThan(1);
    expect(layoutMetrics(graphOf(y)).axisTilt).toBeCloseTo(layoutMetrics(graphOf(straight)).axisTilt, 6);
  }, measured(3000));

  it("a third chain on its middle is measured against its line, which points neither way", () => {
    // 9-heptylheptadecane, the heptyl straight up from C-9 (8) and then level to the right: 6h along by its ends, 1 up and a half
    const at = { x: [...level.x.slice(0, 17), ...Array.from({ length: 7 }, (_, i) => (8 + i) * h)], y: [...level.y.slice(0, 17), ...Array.from({ length: 7 }, (_, i) => (i % 2 ? 1.5 : 1))] };
    const m = layoutMetrics({
      ...at,
      edges: [...graph.edges.slice(0, 16), [8, 17], ...Array.from({ length: 6 }, (_, i) => [17 + i, 18 + i] as [number, number])],
      elements: Array<string>(24).fill("C"),
      hydrogens: [3, ...Array<number>(7).fill(2), 1, ...Array<number>(7).fill(2), 3, ...Array<number>(6).fill(2), 3],
    });
    expect(m.chainSplay).toBeCloseTo((Math.atan2(1, 6 * h) * 180) / Math.PI, 6);
  });
});

drawsAlikeInAnyOrder(
  "long chains with something on them",
  [
    { name: "9-methylheptadecanoic acid", smiles: "CCCCCCCCC(C)CCCCCCCC(=O)O" },
    { name: "phytanic acid", smiles: "CC(C)CCCC(C)CCCC(C)CCCC(C)CC(=O)O" },
    { name: "ricinoleic acid", smiles: "CCCCCC[C@@H](O)C/C=C\\CCCCCCCC(=O)O" },
    { name: "lactobacillic acid", smiles: "CCCCCCC1CC1CCCCCCCCCC(=O)O" },
    { name: "2-hexyldecanoic acid", smiles: "CCCCCCCCC(CCCCCC)C(=O)O" },
  ],
  3000,
);
