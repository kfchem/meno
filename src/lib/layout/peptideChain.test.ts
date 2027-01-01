import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import { forgetLaidOut, layout2D, measureLaidOut, OPENED_TO, type Layout2D } from "./engine";
import { landingOf } from "./labelsRead";
import { bisectorMisses, trigonalBends } from "./metrics";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";

// A peptide's main chain laid as a regular zigzag, level, its N end on the left - every bond along it 30 degrees above or below level
// in turn, 120 degrees at every atom, each C=O and each side chain's first bond straight up or down on its atom's bisector, from its N
// end's N to its C end's carbonyl carbon - and its stereocentres marked off it: on the bond that leaves the chain, a side chain's
// first, else on a drawn H. An amino acid alone is drawn as ruled: its backbone level, its NH2 down, its C=O up. Atoms by their index
// in the SMILES; the page's y runs up.

function laid(smiles: string): { input: ReturnType<typeof fromSmiles>; out: Layout2D } {
  forgetLaidOut();
  const input = fromSmiles(smiles);
  return { input, out: layout2D(input) };
}

const smilesOf = (name: string) => benchmark.molecules.find((m) => m.name === name)!.smiles;

/** The direction of the bond from `a` to `b`, in degrees anticlockwise from the page's right. */
const direction = (out: Layout2D, a: number, b: number) => (Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]) * 180) / Math.PI;

/** The bisector instrument's readings on a drawing. */
const misses = (input: ReturnType<typeof fromSmiles>, out: Layout2D) =>
  bisectorMisses({
    x: out.x,
    y: out.y,
    edges: input.bonds.map((b) => [b.a, b.b] as [number, number]),
    orders: input.bonds.map((b) => b.order),
    elements: input.atoms.map((a) => a.el),
  }).atoms;

/** The trigonal instrument's readings on a drawing. */
const bends = (input: ReturnType<typeof fromSmiles>, out: Layout2D) =>
  trigonalBends({
    x: out.x,
    y: out.y,
    edges: input.bonds.map((b) => [b.a, b.b] as [number, number]),
    orders: input.bonds.map((b) => b.order),
    elements: input.atoms.map((a) => a.el),
  }).atoms;

/** The angle at `a` between its bonds to `p` and `q`, in degrees, 0 to 180. */
const angleAt = (out: Layout2D, a: number, p: number, q: number) => Math.abs(((direction(out, a, p) - direction(out, a, q) + 540) % 360) - 180);

/** Where the labels land as the page draws the drawing, its drawn H's and wedges with it (`labelsLanding`). */
const landing = (input: ReturnType<typeof fromSmiles>, out: Layout2D) => [...landingOf(input.atoms, input.bonds, (i) => ({ x: out.x[i], y: out.y[i] }), out, out.reads)];

/** The atoms each centre's marks go to, as [centre, atom] (-1 for a drawn H). */
const marked = (out: Layout2D) => out.wedges.map((w) => [w.from, w.to]);

describe("a peptide's main chain", () => {
  it("lays a tripeptide's as a regular zigzag, level, N end left, each C=O and side chain straight up or down", () => {
    // (Ala-Ala-Ala: C-alphas 1, 6, 11, their methyls 0, 7, 12; C=O carbons 3, 8, 13, their =O 4, 9, 14; amide N's 5, 10; NH2 2)
    const { out } = laid("C[C@H](N)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)O");
    const chain = [2, 1, 3, 5, 6, 8, 10, 11, 13];
    chain.slice(1).forEach((b, i) => expect(direction(out, chain[i], b)).toBeCloseTo(i % 2 ? 30 : -30, 6));
    // (up from a carbon at a peak of the zigzag, down from one in a trough: on its bisector, 120 degrees from both chain bonds)
    expect(direction(out, 3, 4)).toBeCloseTo(90, 6);
    expect(direction(out, 8, 9)).toBeCloseTo(-90, 6);
    expect(direction(out, 6, 7)).toBeCloseTo(90, 6);
    expect(direction(out, 11, 12)).toBeCloseTo(-90, 6);
    // (the N end's NH2 is the chain's left end, its C-alpha low, its methyl hanging down from it as each side chain hangs)
    expect(direction(out, 1, 0)).toBeCloseTo(-90, 6);
  });

  it("grows one with no ring from its main chain, never from an alpha carbon of four bonds to heavy atoms", () => {
    // (Ala-Aib-Ala, Gly-Aib-Gly, Lys-Aib-Lys: the middle one's alpha carbon is the chain's middle; the chain runs straight on through it
    // and steps down by a bond's rise there)
    const AIB = "NC(C)(C)C(=O)";
    for (const [side, chain] of [["[C@@H](C)", [0, 1, 3, 5, 6, 9, 11, 12, 14]], ["C", [0, 1, 2, 4, 5, 8, 10, 11, 12]], ["[C@@H](CCCCN)", [0, 1, 7, 9, 10, 13, 15, 16, 22]]] as const) {
      const { input, out } = laid(`N${side}C(=O)${AIB}N${side}C(=O)O`);
      const ways = chain.slice(1).map((b, i) => direction(out, chain[i], b));
      ways.forEach((w, i) => expect(w).toBeCloseTo((i < 4 ? 1 : -1) * (i % 2 ? 30 : -30), 6));
      const m = measureLaidOut(input, out);
      expect([m.overlaps, m.crossings, m.clashes]).toEqual([0, 0, 0]);
    }
  });

  it("runs straight on to the N end's NH2 through a first residue of four bonds to heavy atoms, its two methyls square to the chain", () => {
    // (Aib-Ala, Aib-Aib-Ala, and Aib before a phenylalanine: the NH2, one atom as each methyl is, carries the chain on all the same)
    for (const [smiles, chain] of [
      ["NC(C)(C)C(=O)N[C@@H](C)C(=O)O", [0, 1, 4, 6, 7, 9]],
      ["NC(C)(C)C(=O)NC(C)(C)C(=O)N[C@@H](C)C(=O)O", [0, 1, 4, 6, 7, 10, 12, 13, 15]],
      ["NC(C)(C)C(=O)N[C@@H](Cc1ccccc1)C(=O)O", [0, 1, 4, 6, 7, 15]],
    ] as const) {
      const { input, out } = laid(smiles);
      const ways = chain.slice(1).map((b, i) => direction(out, chain[i], b));
      for (const w of ways) expect(Math.abs(w)).toBeCloseTo(30, 6);
      expect(ways[0]).toBeCloseTo(ways[1], 6);
      for (const methyl of [2, 3]) expect(angleAt(out, 1, 0, methyl)).toBeCloseTo(90, 6);
      const m = measureLaidOut(input, out);
      expect([m.overlaps, m.crossings, m.clashes]).toEqual([0, 0, 0]);
    }
  });

  it("grows one bound on through a glutamate's side chain from its main chain too, a palmitoyl on its lysine", () => {
    // (gamma-Glu-Lys(palmitoyl)-Ala: H2N 0-CH 1-CH2 2-CH2 3-C(=O) 4-NH 6-CH 7(side chain 8 to 29)-C(=O) 30-NH 32-CH 33-C(=O) 35)
    const { input, out } = laid("N[C@@H](CCC(=O)N[C@@H](CCCCNC(=O)CCCCCCCCCCCCCCC)C(=O)N[C@@H](C)C(=O)O)C(=O)O");
    const chain = [0, 1, 2, 3, 4, 6, 7, 30, 32, 33, 35];
    chain.slice(1).forEach((b, i) => expect(direction(out, chain[i], b)).toBeCloseTo(i % 2 ? -30 : 30, 6));
    const m = measureLaidOut(input, out);
    expect([m.overlaps, m.crossings, m.clashes]).toEqual([0, 0, 0]);
  });

  it("lays aspartame's level from its NH2, its aspartate's side chain hanging below, the C=O of the acid on it up", () => {
    // (COC(=O)[C@H](CC1=CC=CC=C1)NC(=O)[C@H](CC(=O)O)N: H2N 20-CH 15(CH2 16-COOH 17)-C(=O) 13-NH 12-CH 4(CH2Ph 5)-C(=O) 2-OMe)
    const { out } = laid(smilesOf("Aspartame"));
    const chain = [20, 15, 13, 12, 4, 2];
    chain.slice(1).forEach((b, i) => expect(direction(out, chain[i], b)).toBeCloseTo(i % 2 ? 30 : -30, 6));
    expect(direction(out, 15, 16)).toBeCloseTo(-90, 6);
    expect(direction(out, 4, 5)).toBeCloseTo(90, 6);
    expect(out.y[18]).toBeGreaterThan(out.y[17]);
  });

  it("lays glutathione's level from its glutamate's N through that residue's side chain, its acid standing up, its C=O held up", () => {
    // (C(CC(=O)N[C@@H](CS)C(=O)NCC(=O)O)[C@@H](C(=O)O)N: H2N 19-CH 15(COOH 16)-CH2 0-CH2 1-C(=O) 2-NH 4-CH 5(CH2SH 6)-C(=O) 8-NH 10-
    // CH2 11-COOH 12)
    const { out } = laid(smilesOf("Glutathione"));
    const chain = [19, 15, 0, 1, 2, 4, 5, 8, 10, 11, 12];
    chain.slice(1).forEach((b, i) => expect(direction(out, chain[i], b)).toBeCloseTo(i % 2 ? -30 : 30, 6));
    // (the glutamate's acid straight up from its alpha carbon, its C=O 17 above its carbon; the cysteine's CH2SH down)
    expect(direction(out, 15, 16)).toBeCloseTo(90, 6);
    expect(out.y[17]).toBeGreaterThan(out.y[16] + 0.25);
    // (and its SH on toward the C end)
    expect(direction(out, 5, 6)).toBeCloseTo(-90, 6);
    expect(direction(out, 6, 7)).toBeCloseTo(-30, 6);
    // (the C end's acid in a trough of the zigzag, its C=O down, as the C end's is laid)
    expect(direction(out, 12, 13)).toBeCloseTo(-90, 6);
  });

  it("lays a chain through proline level on both sides, its N-to-alpha-carbon bond along the line, its ring away from the C=O's", () => {
    // (Ala-Pro-Gly: the alanine's methyl 0, C-alpha 1, NH2 16, C=O carbon 2 and =O 3; the proline's N 4, ring 5-6-7, C-alpha 8, C=O
    // carbon 9 and =O 10; the glycine's N 11, C-alpha 12, C=O carbon 13)
    const { out } = laid("C[C@@H](C(=O)N1CCC[C@H]1C(=O)NCC(=O)O)N");
    const path = [16, 1, 2, 4, 8, 9, 11, 12, 13];
    const sense = Math.sign(-direction(out, 16, 1));
    const ways = [-30, 30, -30, 0, 30, -30, 30, -30];
    path.slice(1).forEach((b, i) => expect(direction(out, path[i], b)).toBeCloseTo(sense * ways[i], 6));
    // (150 degrees at the proline's N and C-alpha; its pentagon regular)
    const ring = [4, 5, 6, 7, 8];
    const side = Math.hypot(out.x[8] - out.x[4], out.y[8] - out.y[4]);
    ring.forEach((a, i) => {
      const [p, q] = [ring[(i + 4) % 5], ring[(i + 1) % 5]];
      expect(Math.hypot(out.x[q] - out.x[a], out.y[q] - out.y[a])).toBeCloseTo(side, 6);
      expect(Math.abs((((direction(out, a, p) - direction(out, a, q) + 540) % 360) - 180))).toBeCloseTo(108, 6);
    });
    // (the ring on one side of its N-to-alpha-carbon bond, both C=O's either side of it on the other)
    const across = (v: number) => Math.sign((out.x[8] - out.x[4]) * (out.y[v] - out.y[4]) - (out.y[8] - out.y[4]) * (out.x[v] - out.x[4]));
    const ringSide = across(6);
    [5, 7].forEach((v) => expect(across(v)).toBe(ringSide));
    [3, 10].forEach((v) => expect(across(v)).toBe(-ringSide));
    // (the alanine's methyl hanging down, the proline marked on a drawn H)
    expect(direction(out, 1, 0)).toBeCloseTo(-90, 6);
    expect(marked(out)).toContainEqual([8, -1]);
  });

  it("lays a chain that ends on a proline level up to it, the bond out of its C-alpha on the pentagon's bisector", () => {
    // (Pro-Gly-Gly, C end first: the proline's C-alpha 11, N 15; the chain on from it 11-9-8-7-5-4-3-1)
    const { input, out } = laid("OC(=O)CNC(=O)CNC(=O)[C@@H]1CCCN1");
    const path = [11, 9, 8, 7, 5, 4, 3, 1];
    const sense = Math.sign(-direction(out, 11, 9));
    path.slice(1).forEach((b, i) => expect(direction(out, path[i], b)).toBeCloseTo(sense * (i % 2 ? 30 : -30), 6));
    const off = misses(input, out).find((t) => t.atom === 11);
    expect(off?.by).toBeLessThan(0.5);
  });

  it("leaves the proline's N and C-alpha on the chain unread by the bisector instrument, and nothing else", () => {
    // (their bonds along the chain 24 degrees off the pentagon's bisectors by rule; a lone proline's carboxyl is read as ever, and so
    // is a penicillin's, its C bearing it on the thiazolidine with the N shared with the lactam)
    const read = (smiles: string) => {
      const { input, out } = laid(smiles);
      return misses(input, out).map((t) => t.atom);
    };
    expect(read("C[C@@H](C(=O)N1CCC[C@H]1C(=O)NCC(=O)O)N")).not.toContain(4);
    expect(read("C[C@@H](C(=O)N1CCC[C@H]1C(=O)NCC(=O)O)N")).not.toContain(8);
    expect(read(smilesOf("L-Proline"))).toContain(2);
    expect(read(smilesOf("Benzylpenicillin"))).toContain(2);
  }, measured(400));

  it("ends on its C end's zigzag: what is bonded on carries it on, the C=O on the carbon's bisector, up or down by the phase", () => {
    // (each as [SMILES, its last alpha carbon, the C(=O) carbon, its =O, what is bonded on, the C=O up]: Ala-Pro-Gly's and
    // Gly-Ala-Pro-Ala-Gly's acids end in a trough of the zigzag, their C=O down; Ala-Ala-Ala's on a peak, its C=O up; aspartame's
    // ester and Ala-Ala-NH2's amide by their phase as well)
    const ends: [string, number, number, number, number, boolean][] = [
      ["C[C@@H](C(=O)N1CCC[C@H]1C(=O)NCC(=O)O)N", 12, 13, 14, 15, false],
      ["NCC(=O)N[C@@H](C)C(=O)N1CCC[C@H]1C(=O)N[C@@H](C)C(=O)NCC(=O)O", 22, 23, 24, 25, false],
      ["C[C@H](N)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)O", 11, 13, 14, 15, true],
      [smilesOf("Aspartame"), 4, 2, 3, 1, false],
      ["C[C@H](N)C(=O)N[C@@H](C)C(N)=O", 6, 8, 10, 9, false],
    ];
    for (const [smiles, alpha, c, o, on, up] of ends) {
      const { out } = laid(smiles);
      const way = direction(out, alpha, c);
      expect(Math.abs(Math.abs(way) - 30), smiles).toBeLessThan(1e-6);
      expect(direction(out, c, on), smiles).toBeCloseTo(-way, 6);
      expect(direction(out, c, o), smiles).toBeCloseTo(up ? 90 : -90, 6);
    }
  });

  it("ends a last proline so too, the chain running through its ring", () => {
    // (each as [SMILES, its last alpha carbon, the C(=O) carbon, its =O, what is bonded on, the C=O up]: Ala-Ala-Pro's and its
    // amide's and the Pro hexamer's C=O down, Ala-Pro-Pro's, Pro-Pro's and enalaprilat's up)
    const ends: [string, number, number, number, number, boolean][] = [
      ["N[C@@H](C)C(=O)N[C@@H](C)C(=O)N1CCC[C@H]1C(=O)O", 14, 15, 16, 17, false],
      ["N[C@@H](C)C(=O)N[C@@H](C)C(=O)N1CCC[C@H]1C(=O)N", 14, 15, 16, 17, false],
      ["N1CCC[C@H]1C(=O)".repeat(6) + "O", 39, 40, 41, 42, false],
      ["N[C@@H](C)C(=O)N1CCC[C@H]1C(=O)N1CCC[C@H]1C(=O)O", 16, 17, 18, 19, true],
      ["N1CCC[C@H]1C(=O)N1CCC[C@H]1C(=O)O", 11, 12, 13, 14, true],
      ["OC(=O)[C@H](CCc1ccccc1)N[C@@H](C)C(=O)N1CCC[C@H]1C(=O)O", 21, 22, 23, 24, true],
    ];
    for (const [smiles, alpha, c, o, on, up] of ends) {
      const { input, out } = laid(smiles);
      expect([input.atoms[c].el, input.atoms[o].el, input.atoms[on].el === "C"], smiles).toEqual(["C", "O", false]);
      const way = direction(out, alpha, c);
      expect(Math.abs(Math.abs(way) - 30), smiles).toBeLessThan(1e-6);
      expect(direction(out, c, on), smiles).toBeCloseTo(-way, 6);
      expect(direction(out, c, o), smiles).toBeCloseTo(up ? 90 : -90, 6);
      expect(measureLaidOut(input, out), smiles).toMatchObject({ overlaps: 0, crossings: 0, clashes: 0 });
    }
  }, measured(500));

  it("leaves a lone amino acid's C=O and any other acid's up", () => {
    // (L-alanine's carboxyl C 2 and =O 3; acetic acid's C 1 and =O 2)
    const alanine = laid(smilesOf("L-Alanine")).out;
    expect(alanine.y[3]).toBeGreaterThan(alanine.y[2]);
    const acetic = laid("CC(=O)O").out;
    expect(acetic.y[2]).toBeGreaterThan(acetic.y[1]);
  });

  it("carries the zigzag on past a proline in the same phase", () => {
    // (Gly-Ala-Pro-Ala-Gly: C-alphas 1, 5, 13, 17, 22; C=O carbons 2, 7, 14, 19, 23; N's 4, 9 (the proline's), 16, 21; methyls 6, 18)
    const { out } = laid("NCC(=O)N[C@@H](C)C(=O)N1CCC[C@H]1C(=O)N[C@@H](C)C(=O)NCC(=O)O");
    const path = [1, 2, 4, 5, 7, 9, 13, 14, 16, 17, 19, 21, 22, 23];
    const sense = Math.sign(direction(out, 1, 2));
    const ways = [30, -30, 30, -30, 30, 0, -30, 30, -30, 30, -30, 30, -30];
    path.slice(1).forEach((b, i) => expect(direction(out, path[i], b)).toBeCloseTo(sense * ways[i], 6));
    [6, 18].forEach((m) => expect(Math.abs(direction(out, m === 6 ? 5 : 17, m))).toBeCloseTo(90, 6));
  });
});

/** The bonds of a chain from its N end to its C end, in degrees above level, the first bond's way counted as down. */
function along(out: Layout2D, chain: readonly number[]): number[] {
  const ways = chain.slice(1).map((b, i) => direction(out, chain[i], b));
  const sense = -Math.sign(ways[0]) || 1;
  return ways.map((w) => sense * w);
}

/** The zigzag a chain of `n` atoms is laid as: 30 degrees below and above level in turn, a proline's bond from its N (`prolines`, by place along the chain) level. */
function zigzag(n: number, prolines: readonly number[]): number[] {
  let way = 30;
  return Array.from({ length: n - 1 }, (_, i) => (prolines.includes(i) ? 0 : (way = -way)));
}

/** How far `p` lies from the bond between `a` and `b`, in the drawing's units. */
function toBond(out: Layout2D, p: number, a: number, b: number): number {
  const [dx, dy] = [out.x[b] - out.x[a], out.y[b] - out.y[a]];
  const t = Math.min(1, Math.max(0, ((out.x[p] - out.x[a]) * dx + (out.y[p] - out.y[a]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(out.x[p] - out.x[a] - t * dx, out.y[p] - out.y[a] - t * dy);
}

describe("a linear peptide with prolines", () => {
  // (each as [name, SMILES, its main chain, the places along it of its prolines' N's])
  const ANGIOTENSIN_II =
    "N[C@@H](CC(=O)O)C(=O)N[C@@H](CCCNC(=N)N)C(=O)N[C@@H](C(C)C)C(=O)N[C@@H](Cc1ccc(O)cc1)C(=O)N[C@@H]([C@@H](C)CC)C(=O)N[C@@H](Cc1c[nH]cn1)C(=O)N1CCC[C@H]1C(=O)N[C@@H](Cc1ccccc1)C(=O)O";
  const BRADYKININ =
    "N[C@@H](CCCNC(=N)N)C(=O)N1CCC[C@H]1C(=O)N1CCC[C@H]1C(=O)NCC(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CO)C(=O)N1CCC[C@H]1C(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CCCNC(=N)N)C(=O)O";
  const LINEAR: [string, string, number[], number[]][] = [
    ["angiotensin II", ANGIOTENSIN_II, [0, 1, 6, 8, 9, 17, 19, 20, 24, 26, 27, 36, 38, 39, 44, 46, 47, 54, 56, 60, 61, 63, 64, 72], [18]],
    ["bradykinin", BRADYKININ, [0, 1, 9, 11, 15, 16, 18, 22, 23, 25, 26, 27, 29, 30, 38, 40, 41, 44, 46, 50, 51, 53, 54, 62, 64, 65, 73], [3, 6, 18]],
    // (Ala-His-Pro-Phe; and Ala-Hyp-Gly, a hydroxyproline's ring a proline's)
    ["Ala-His-Pro-Phe", "N[C@@H](C)C(=O)N[C@@H](Cc1c[nH]cn1)C(=O)N1CCC[C@H]1C(=O)N[C@@H](Cc1ccccc1)C(=O)O", [0, 1, 3, 5, 6, 13, 15, 19, 20, 22, 23, 31], [6]],
    ["Ala-Hyp-Gly", "N[C@@H](C)C(=O)N1C[C@H](O)C[C@H]1C(=O)NCC(=O)O", [0, 1, 3, 5, 10, 11, 13, 14, 15], [3]],
  ];

  it.each(LINEAR)("lays %s along one level zigzag from its N end to its C end, no atom on another and no bond across one", { timeout: 60_000 }, (_, smiles, chain, prolines) => {
    const { input, out } = laid(smiles);
    const wanted = zigzag(chain.length, prolines);
    along(out, chain).forEach((way, i) => expect(way, `bond ${chain[i]}-${chain[i + 1]}`).toBeCloseTo(wanted[i], 6));
    const m = measureLaidOut(input, out);
    expect([m.overlaps, m.crossings, m.clashes]).toEqual([0, 0, 0]);
  });

  it.each([
    ["angiotensin II's histidine", ANGIOTENSIN_II, [[56, 57, 58, 59, 60]], [48, 49, 50, 51, 52, 53]],
    ["bradykinin's serine", BRADYKININ, [[46, 47, 48, 49, 50]], [43]],
  ] as [string, string, number[][], number[]][])("turns %s, the residue before a proline, clear of the proline's ring by 0.8 of a bond or more", { timeout: 60_000 }, (_, smiles, rings, ends) => {
    // (the side chain's ring atoms, or its OH, from every bond of the proline's ring; drawn on toward it they lay about half a bond off)
    const { out } = laid(smiles);
    const L = Math.hypot(out.x[1] - out.x[0], out.y[1] - out.y[0]);
    for (const ring of rings) for (const p of ends) ring.forEach((a, i) => expect(toBond(out, p, a, ring[(i + 1) % ring.length]) / L, `atom ${p}`).toBeGreaterThan(0.8));
  });

  it("lays prolines alone, Pro-Pro and a hexamer, along one level line, every ring a regular pentagon", () => {
    // (each proline's N, its ring's three CH2's, its C-alpha, its C(=O) and =O: seven atoms a residue)
    for (const n of [2, 6]) {
      const { input, out } = laid(`${"N1CCC[C@H]1C(=O)".repeat(n)}O`);
      // (the chain leaves the first ring on its pentagon's bisector: level from its C-alpha on)
      const chain = Array.from({ length: n }, (_, k) => [7 * k, 7 * k + 4, 7 * k + 5]).flat().slice(1);
      const wanted = zigzag(chain.length, Array.from({ length: n - 1 }, (_, k) => 3 * k + 2));
      along(out, chain).forEach((way, i) => expect(way, `Pro${n} bond ${chain[i]}-${chain[i + 1]}`).toBeCloseTo(wanted[i], 6));
      for (let k = 0; k < n; k++)
        for (let i = 0; i < 5; i++) expect(angleAt(out, 7 * k + i, 7 * k + ((i + 1) % 5), 7 * k + ((i + 4) % 5)), `Pro${n} ring ${k + 1}`).toBeCloseTo(108, 6);
      const m = measureLaidOut(input, out);
      expect([m.overlaps, m.crossings, m.clashes]).toEqual([0, 0, 0]);
    }
  });

  it("leaves a peptide through a ring of another size to be grown from a ring: azetidine-2-carboxylic acid's four-ring turns the chain", () => {
    // (Ala-Ala-Aze-Ala-Ala: grown from its main chain, the chain ran back over itself, four atoms on others and five bonds crossed)
    const { input, out } = laid("N[C@@H](C)C(=O)N[C@@H](C)C(=O)N1CC[C@H]1C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)O");
    const m = measureLaidOut(input, out);
    expect([m.overlaps, m.crossings, m.clashes]).toEqual([0, 0, 0]);
  });
});

describe("a peptide's stereocentres, marked off its main chain", () => {
  it("marks aspartame's phenylalanine on its CH2Ph and its aspartate on its CH2COOH, not on its NH2 at the chain's end", () => {
    const { out } = laid(smilesOf("Aspartame"));
    expect(marked(out).sort()).toEqual([
      [15, 16],
      [4, 5],
    ].sort());
  });

  it("marks glutathione's cysteine on its CH2SH and its glutamate on its acid, not on its NH2 nor on its side chain, the chain's", () => {
    // (C(CC(=O)N[C@@H](CS)C(=O)NCC(=O)O)[C@@H](C(=O)O)N: the cysteine's C-alpha 5, its CH2 6; the glutamate's C-alpha 15, its NH2 19,
    // its acid's carbon 16)
    const { out } = laid(smilesOf("Glutathione"));
    expect(marked(out).sort()).toEqual([
      [15, 16],
      [5, 6],
    ].sort());
  });

  it("marks a cephalosporin's aminoadipyl as before: its main chain runs through its ring, not laid level", () => {
    // (cephalosporin C: the aminoadipyl's C-alpha 18, bound by its side chain to the N 12 on the beta-lactam; its NH2 22)
    expect(marked(laid("CC(=O)OCC1=C(N2[C@@H]([C@@H](C2=O)NC(=O)CCC[C@H](C(=O)O)N)SC1)C(=O)O").out)).toContainEqual([18, 22]);
  });

  it("marks oxytocin's cysteine 6 on its CH2S and its proline on a drawn H, none on a bond along the chain", { timeout: 60_000 }, () => {
    // (the cysteine 6's C-alpha 16, its CH2 17; the proline's C-alpha 44)
    const { input, out } = laid(smilesOf("Oxytocin"));
    const marks = marked(out);
    expect(marks).toContainEqual([16, 17]);
    expect(marks).toContainEqual([44, -1]);
    // (no mark from a C-alpha to its own N or C=O carbon, the bonds along the chain - but at the N end, a hanging NH2's)
    const along: Record<number, number[]> = {};
    for (const b of input.bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) (along[p] ??= []).push(q);
    for (const [c, n] of marks) {
      if (n < 0 || input.atoms[c].el !== "C") continue;
      const isCarbonylC = input.atoms[n].el === "C" && (along[n] ?? []).some((o) => input.atoms[o].el === "O" && input.bonds.some((b) => b.order === 2 && [b.a, b.b].includes(n) && [b.a, b.b].includes(o)));
      const isAmideN = input.atoms[n].el === "N" && (along[n] ?? []).filter((v) => input.atoms[v].el !== "H").length > 1;
      expect(isCarbonylC || isAmideN, `mark ${c}-${n}`).toBe(false);
    }
  });
});

describe("an amino acid alone", () => {
  it("is drawn as ruled: side chain left, COOH right with its C=O up, NH2 down, the mark on the NH2", () => {
    // (L-alanine, C[C@@H](C(=O)O)N: methyl 0, C-alpha 1, carboxyl C 2 and its =O 3, N 5)
    const { out } = laid(smilesOf("L-Alanine"));
    expect(out.x[0]).toBeLessThan(out.x[1]);
    expect(out.x[2]).toBeGreaterThan(out.x[1]);
    expect(out.y[3]).toBeGreaterThan(out.y[2]);
    expect(out.y[5]).toBeLessThan(out.y[1]);
    // (as phenylalanine's, whose side chain is no single atom: the methyl ends the carbon chain and stays plain)
    expect(marked(out)).toEqual([[1, 5]]);
    expect(marked(laid("C1=CC=C(C=C1)C[C@@H](C(=O)O)N").out)).toEqual([[7, 11]]);
  });

  it("marks L-proline on its drawn H, the bond off its ring to its carboxyl plain", () => {
    // (C1C[C@H](NC1)C(=O)O: C-alpha 2, carboxyl C 5; -1 the H drawn on the alpha carbon - docs/LAYOUT-2D.md, section 6: a ring
    //  atom whose one open bond out of its rings goes to an acyl carbon has its H drawn to carry the mark, the maintainer's ruling)
    expect(marked(laid(smilesOf("L-Proline")).out)).toEqual([[2, -1]]);
  });

  it("lays tryptophan's backbone level as phenylalanine's, its C=O straight up, its NH2 straight down, the indole turned to fit", () => {
    // (L-phenylalanine, C1=CC=C(C=C1)C[C@@H](C(=O)O)N: ring atom 3, CH2 6, C-alpha 7, carboxyl C 8 and =O 9, N 11; L-tryptophan,
    // C1=CC=C2C(=C1)C(=CN2)C[C@@H](C(=O)O)N: ring atom 6, CH2 9, C-alpha 10, carboxyl C 11 and =O 12, N 14)
    const phe = laid("C1=CC=C(C=C1)C[C@@H](C(=O)O)N").out;
    const trp = laid(smilesOf("L-Tryptophan")).out;
    const pheBonds: [number, number][] = [[3, 6], [6, 7], [7, 8], [8, 9], [7, 11]];
    const trpBonds: [number, number][] = [[6, 9], [9, 10], [10, 11], [11, 12], [10, 14]];
    pheBonds.forEach(([a, b], i) => expect(direction(trp, ...trpBonds[i])).toBeCloseTo(direction(phe, a, b), 6));
    expect(direction(trp, 11, 12)).toBeCloseTo(90, 6);
    expect(direction(trp, 10, 14)).toBeCloseTo(-90, 6);
    expect(direction(trp, 9, 10)).toBeCloseTo(-30, 6);
    expect(direction(trp, 10, 11)).toBeCloseTo(30, 6);
  });

  it("lays proline's carboxyl on the right, 30 degrees up from its C-alpha, its C=O up, its ring on the left with its NH low", () => {
    // (C1C[C@H](NC1)C(=O)O: C-alpha 2, N 3, carboxyl C 5 and =O 6; the bond out of the C-alpha on its pentagon's bisector)
    const { input, out } = laid(smilesOf("L-Proline"));
    expect(direction(out, 2, 5)).toBeCloseTo(30, 6);
    expect(direction(out, 5, 6)).toBeCloseTo(90, 6);
    expect(out.y[3]).toBeLessThan(out.y[2]);
    expect(out.x[3]).toBeLessThan(out.x[5]);
    expect(misses(input, out).find((t) => t.atom === 2)?.by ?? 0).toBeLessThan(0.5);
    // (so too a pipecolic acid and a hydroxyproline: OC(=O)[C@@H]1CCCCN1 - C-alpha 3, N 8, carboxyl C 1 and =O 2; O[C@H]1CN[C@@H](C1)
    // C(=O)O - C-alpha 4, N 3, carboxyl C 6 and =O 7)
    for (const [smiles, alpha, n, c, o] of [
      ["OC(=O)[C@@H]1CCCCN1", 3, 8, 1, 2],
      ["O[C@H]1CN[C@@H](C1)C(=O)O", 4, 3, 6, 7],
    ] as const) {
      const ring = laid(smiles).out;
      expect(direction(ring, alpha, c), smiles).toBeCloseTo(30, 6);
      expect(direction(ring, c, o), smiles).toBeCloseTo(90, 6);
      expect(ring.y[n], smiles).toBeLessThan(ring.y[alpha]);
    }
  });

  it("leaves an amino acid alone on a ring with side chains on it to the ring's own rule: kainic acid's ring N not set low by this", () => {
    // (CC(=C)[C@H]1CN[C@@H]([C@H]1CC(=O)O)C(=O)O: the ring N 5, C-alpha 6, carboxyl C 12 - as main draws it, its N to the left)
    const out = laid("CC(=C)[C@H]1CN[C@@H]([C@H]1CC(=O)O)C(=O)O").out;
    expect(Math.abs(direction(out, 6, 12) - 30)).toBeGreaterThan(1);
  });
});

describe("a cyclic peptide's angles and labels", () => {
  it("sets gramicidin S's phenylalanines' bonds out on their bisectors, each square on its CH2, 120 degrees there", { timeout: 60_000 }, () => {
    // (the right-hand phenylalanine: CH2 57, its phenyl's ipso carbon 58, ring 59 and 63, alpha carbon 31; the left-hand one: alpha
    // carbon 8 on the ring, its ring bonds to 7 and 9, CH2 75, ipso carbon 76. The ring drawn by its class has room for both as
    // drawn by rule, none opened)
    const { input, out } = laid(smilesOf("Gramicidin S"));
    const off = misses(input, out).filter((m) => m.by > 0.5).map((m) => m.atom);
    expect(off).not.toContain(58);
    expect(off).not.toContain(8);
    expect(off).not.toContain(76);
    expect(angleAt(out, 57, 31, 58)).toBeCloseTo(120, 6);
    expect(angleAt(out, 75, 8, 76)).toBeCloseTo(120, 6);
    expect(angleAt(out, 58, 57, 59)).toBeCloseTo(120, 6);
    expect(angleAt(out, 58, 57, 63)).toBeCloseTo(120, 6);
  });

  it("moves no gramicidin S label for an H that meets another's where a glyph would land on a bond: its H2N left as it was", { timeout: 60_000 }, () => {
    // (the ornithine H2N at 53 reads into the H of the H2N at 71; cleared of it, it would put its 2 on the hashed bond 23-68, and is
    // left where it was; the one glyph that does land, the count of 71 on the bond 51-52, lands there without the move as well)
    const { input, out } = laid(smilesOf("Gramicidin S"));
    expect(landing(input, out).filter((k) => k !== "71/51-52")).toEqual([]);
  });

  it("lays teixobactin's and polymyxin B1's main chains level, every bond along them 30 degrees above or below", { timeout: 60_000 }, () => {
    // (each main chain from its N end, by `levelChainOf`: teixobactin's from its N-methylphenylalanine's N, polymyxin's from its
    // acylated diaminobutyrate's N)
    const teixobactin = [85, 77, 75, 74, 69, 67, 66, 63, 61, 60, 54, 52, 51, 46, 44, 43, 38, 36, 35, 32, 30, 29];
    const polymyxin = [10, 11, 15, 17, 18, 22, 24, 25, 29, 31];
    for (const [name, chain] of [["Teixobactin", teixobactin], ["Polymyxin B1", polymyxin]] as const) {
      const { out } = laid(smilesOf(name));
      const ways = chain.slice(1).map((b, i) => direction(out, chain[i], b));
      // (to the tenth of a degree the piece is turned by in setting it square: nearly 3 degrees off before)
      ways.forEach((w, i) => expect(Math.abs(Math.abs(w) - 30), `${name} bond ${i}`).toBeLessThan(0.15));
      ways.slice(1).forEach((w, i) => expect(Math.sign(w), `${name} bond ${i + 1}`).toBe(-Math.sign(ways[i])));
    }
  });

  it("writes no H of bacitracin A's labels into another label or its H: its imidazole turned over, square on its CH2", { timeout: 60_000 }, () => {
    // (the peptide N 15 and the histidine's imidazole NH 92 read NHHN side by side; the imidazole - 88 on its CH2 87, 89, 90, 91, 92 -
    // is turned over about its bond in, its NH on the far side, and laid square on its CH2, 120 degrees there; the aspartate beside
    // it - its CH2 83, its acid's carbon 84 - opened no further than `OPENED_TO`, its acid drawn by rule)
    const { input, out } = laid(smilesOf("Bacitracin A"));
    expect(measureLaidOut(input, out).hydrogensInTheWay).toBe(0);
    // (and, as the page draws it, no glyph of any label on a bond or on another label)
    expect(landing(input, out)).toEqual([]);
    expect(out.x[92]).toBeGreaterThan(out.x[88]);
    expect(angleAt(out, 87, 12, 88)).toBeCloseTo(120, 6);
    expect(bends(input, out).filter((b) => b.by > 0.5).map((b) => b.atom)).not.toContain(84);
    expect(angleAt(out, 83, 16, 84)).toBeLessThanOrEqual((OPENED_TO * 180) / Math.PI + 1e-6);
  });

  it("gives romidepsin's labels room with no move that bends less but leaves a label on a bond the best move clears", { timeout: 60_000 }, () => {
    // (its stacked amide NH, N 29: the best move clears it of the side chain's bond 33-34; one that bent only a chain atom's angle
    // left it there. Its two other landings, on the bonds 22-23 and 23-24 of its rings drawn tangled, went with the tangle: the two
    // are one ring and a bridge)
    const { input, out } = laid(smilesOf("Romidepsin"));
    const landed = landing(input, out);
    expect(landed).not.toContain("29/33-34");
    expect(landed).toEqual([]);
  });

  it("gives alpha-amanitin's labels room with no move that bends less but puts a drawn H on a bond", { timeout: 60_000 }, () => {
    // (the best move that bent no angle drawn by rule left the H drawn on its centre 12 a third of a bond from the bond 23-24: one
    // clash more than the drawing had; the faults are counted with the H's drawn on its centres, and that move is not taken)
    const { input, out } = laid(smilesOf("alpha-Amanitin"));
    const m = measureLaidOut(input, out);
    expect(m.clashes).toBeLessThanOrEqual(6);
    expect(m.overlaps + m.crossings + m.clashes + m.hydrogensInTheWay).toBeLessThanOrEqual(11);
  });
});
