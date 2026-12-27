import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";
import { symmetryOrbits } from "./canonical";
import { layout2D, partsAlike } from "./engine";
import { perceive } from "./perceive";
import { notAsGiven } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { drawsAlikeInAnyOrder } from "./testdata/inAnyOrder";

const laid = (smiles: string) => {
  const input = fromSmiles(smiles);
  return { input, out: layout2D(input) };
};

/** How far each heavy atom's image lands from the nearest heavy atom of its own element, at most, under `map`. */
function offUnder(input: ReturnType<typeof fromSmiles>, out: ReturnType<typeof layout2D>, map: (x: number, y: number) => [number, number]): number {
  const heavy = input.atoms.map((a, i) => ({ el: a.el, i })).filter((a) => a.el !== "H");
  let worst = 0;
  for (const { el, i } of heavy) {
    const [x, y] = map(out.x[i], out.y[i]);
    const nearest = Math.min(...heavy.filter((b) => b.el === el).map(({ i: j }) => Math.hypot(out.x[j] - x, out.y[j] - y)));
    worst = Math.max(worst, nearest);
  }
  return worst;
}

/** The drawing's mirror in the line through the middle of `a` and `b`, square to the line between them. */
function mirrorBetween(out: ReturnType<typeof layout2D>, a: number, b: number): (x: number, y: number) => [number, number] {
  const [mx, my] = [(out.x[a] + out.x[b]) / 2, (out.y[a] + out.y[b]) / 2];
  const len = Math.hypot(out.x[b] - out.x[a], out.y[b] - out.y[a]);
  const [ux, uy] = [(out.x[b] - out.x[a]) / len, (out.y[b] - out.y[a]) / len];
  return (x, y) => {
    const t = (x - mx) * ux + (y - my) * uy;
    return [x - 2 * t * ux, y - 2 * t * uy];
  };
}

// two L-valine methyl esters on a dibenzofuran's 4 and 6 by their amides: two parts alike, configurations and all; and one of
// them D
const ALIKE = "CC(C)[C@H](NC(=O)c1cccc2c1oc1c(C(=O)N[C@@H](C(C)C)C(=O)OC)cccc12)C(=O)OC";
const UNALIKE = "CC(C)[C@H](NC(=O)c1cccc2c1oc1c(C(=O)N[C@H](C(C)C)C(=O)OC)cccc12)C(=O)OC";
// (the two amide carbons: each with a double bond and a bond to an N)
const amideCarbons = (smiles: string) => {
  const input = fromSmiles(smiles);
  const carbonyls = input.atoms.map((_, i) => i).filter((i) => input.atoms[i].el === "C" && input.bonds.some((b) => (b.a === i || b.b === i) && b.order === 2) && input.bonds.some((b) => (b.a === i || b.b === i) && input.atoms[b.a === i ? b.b : b.a].el === "N"));
  return carbonyls;
};

describe("a molecule of two parts alike, drawn so its symmetry is plain", () => {
  it("draws the two parts as each other's mirror image, the mirror the ring's own", () => {
    const { input, out } = laid(ALIKE);
    const [a, b] = amideCarbons(ALIKE);
    expect(offUnder(input, out, mirrorBetween(out, a, b))).toBeLessThan(0.05);
  });

  it("states every configuration as given on the mirrored part: its wedges chosen from the configuration, not copied", () => {
    for (const s of [ALIKE, UNALIKE]) {
      const { input, out } = laid(s);
      expect(notAsGiven(input, out), s).toEqual([]);
    }
  });

  it("takes two parts that differ only in a configuration as unlike, and leaves them as drawn", () => {
    const alike = perceive(fromSmiles(ALIKE));
    const unalike = perceive(fromSmiles(UNALIKE));
    const all = (n: number) => Array.from({ length: n }, (_, i) => i);
    expect(partsAlike(alike, all(alike.n))?.atoms.map((p) => p.filter((a) => alike.el[a] !== "H").length)).toEqual([11, 11]);
    expect(partsAlike(unalike, all(unalike.n))).toBeNull();
  });
});

describe("a large ring the same all round, drawn so", () => {
  it("draws a cyclic hexapeptide of three alike repeats the same at each third of a turn", () => {
    const s = "O=C1N[C@@H](Cc2ccccc2)C(=O)NCC(=O)N[C@@H](Cc2ccccc2)C(=O)NCC(=O)N[C@@H](Cc2ccccc2)C(=O)NC1";
    const { input, out } = laid(s);
    // (the middle of all its heavy atoms: where a turn that takes the drawing onto itself turns it about)
    const heavy = input.atoms.map((_, i) => i).filter((i) => input.atoms[i].el !== "H");
    const cx = heavy.reduce((t, i) => t + out.x[i], 0) / heavy.length;
    const cy = heavy.reduce((t, i) => t + out.y[i], 0) / heavy.length;
    const turn = (x: number, y: number): [number, number] => {
      const [c, sn] = [Math.cos((2 * Math.PI) / 3), Math.sin((2 * Math.PI) / 3)];
      return [cx + (x - cx) * c - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * c];
    };
    expect(offUnder(input, out, turn)).toBeLessThan(0.05);
    expect(notAsGiven(input, out)).toEqual([]);
  }, 30_000);
});

const smilesOf = (name: string) => [...benchmark.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles;

type Pt = { x: number; y: number };

/** How far, as an RMS in bond lengths, `b` is from `a` taken by the best turn and shift - or, `mirrored`, mirror, turn and shift. */
function fitOff(a0: readonly Pt[], b: readonly Pt[], mirrored: boolean): number {
  const n = a0.length;
  const a = a0.map((p) => (mirrored ? { x: p.x, y: -p.y } : p));
  const mean = (ps: readonly Pt[]) => ps.reduce((t, p) => ({ x: t.x + p.x / n, y: t.y + p.y / n }), { x: 0, y: 0 });
  const [ca, cb] = [mean(a), mean(b)];
  let [dot, cross] = [0, 0];
  for (let i = 0; i < n; i++) {
    const [px, py, qx, qy] = [a[i].x - ca.x, a[i].y - ca.y, b[i].x - cb.x, b[i].y - cb.y];
    dot += px * qx + py * qy;
    cross += px * qy - py * qx;
  }
  const t = Math.atan2(cross, dot);
  const [c, s] = [Math.cos(t), Math.sin(t)];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const [px, py] = [a[i].x - ca.x, a[i].y - ca.y];
    sum += (px * c - py * s + cb.x - b[i].x) ** 2 + (px * s + py * c + cb.y - b[i].y) ** 2;
  }
  return Math.sqrt(sum / n);
}

/** A drawing's heavy atoms' places, in bond lengths (the middle bond's). */
function placesOf(input: ReturnType<typeof fromSmiles>, out: ReturnType<typeof layout2D>): Map<number, Pt> {
  const heavy = new Set(input.atoms.map((_, i) => i).filter((i) => input.atoms[i].el !== "H"));
  const lengths = input.bonds
    .filter((b) => heavy.has(b.a) && heavy.has(b.b))
    .map((b) => Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b]))
    .sort((u, v) => u - v);
  const unit = lengths[lengths.length >> 1];
  return new Map([...heavy].map((i) => [i, { x: out.x[i] / unit, y: out.y[i] / unit }]));
}

/** How far a drawing is from its own image under the molecule's symmetry that moves a quarter or more of its heavy atoms, by the best such symmetry, turned or mirrored. */
function symmetryOff(input: ReturnType<typeof fromSmiles>, out: ReturnType<typeof layout2D>): number {
  const at = placesOf(input, out);
  const heavy = [...at.keys()];
  let best = Infinity;
  for (const s of symmetryOrbits(input).automorphisms) {
    if (heavy.filter((a) => s[a] !== a).length < heavy.length / 4) continue;
    for (const mirrored of [false, true]) best = Math.min(best, fitOff(heavy.map((a) => at.get(a)!), heavy.map((a) => at.get(s[a])!), mirrored));
  }
  return best;
}

describe("symmetry made plain on the benchmark's molecules", () => {
  it("draws actinomycin D's two lactones as each other's mirror image", () => {
    const smiles = smilesOf("Actinomycin D");
    const { input, out } = laid(smiles);
    const mol = perceive(input);
    const parts = partsAlike(mol, Array.from({ length: mol.n }, (_, i) => i))!;
    expect(parts.atoms.map((p) => p.length)).toEqual([36, 36]);
    const at = placesOf(input, out);
    const [a, b] = parts.atoms.map((p) => p.map((v) => at.get(v)!));
    expect(Math.min(fitOff(a, b, false), fitOff(a, b, true))).toBeLessThan(0.05);
    expect(notAsGiven(input, out)).toEqual([]);
  }, 30_000);

  // (the cyclic peptides and depsipeptides the same all round: gramicidin S's two halves, valinomycin's three repeats, enniatin B's
  // and beauvericin's three; and the crowns drawn the same all round now - the bare crown ethers are a ring's outline's to draw)
  const sameAllRound = ["Gramicidin S", "Valinomycin", "Enniatin B", "Beauvericin"].map((name) => [name, smilesOf(name)] as const);
  const crowns = [
    ["dibenzo-18-crown-6", "C1COCCOc2ccccc2OCCOCCOc2ccccc2O1"],
    ["1-aza-18-crown-6", "C1CNCCOCCOCCOCCOCCO1"],
    ["1,10-diaza-18-crown-6", "C1CNCCOCCOCCNCCOCCO1"],
  ] as const;
  it.each([...sameAllRound, ...crowns])("draws %s the same at each of its repeats", (_, smiles) => {
    const { input, out } = laid(smiles);
    expect(symmetryOff(input, out)).toBeLessThan(0.05);
    expect(notAsGiven(input, out)).toEqual([]);
  }, 30_000);
});

/**
 * A long chain lies level, and what is symmetric so already is left so: a zigzag of an even number of carbons is its own copy turned half
 * round, not its own mirror image. Known answers: the chains are what the compounds' names say.
 */
describe("a long chain's symmetry shown with the chain level", () => {
  type Drawn = ReturnType<typeof laid>;
  const bondLength = ({ input, out }: Drawn) => Math.hypot(out.x[input.bonds[0].a] - out.x[input.bonds[0].b], out.y[input.bonds[0].a] - out.y[input.bonds[0].b]);
  /** The heights `atoms` span, in bond lengths: half of one in a level zigzag. */
  const span = (d: Drawn, atoms: readonly number[]) => (Math.max(...atoms.map((a) => d.out.y[a])) - Math.min(...atoms.map((a) => d.out.y[a]))) / bondLength(d);
  const from = (first: number, n: number) => Array.from({ length: n }, (_, k) => first + k);
  /** How far the drawing is, in bond lengths, from itself turned half round the middle of `a` and `b`. */
  const offHalfTurn = (d: Drawn, a: number, b: number) => offUnder(d.input, d.out, (x, y) => [d.out.x[a] + d.out.x[b] - x, d.out.y[a] + d.out.y[b] - y]) / bondLength(d);
  const offMirror = (d: Drawn, a: number, b: number) => offUnder(d.input, d.out, mirrorBetween(d.out, a, b)) / bondLength(d);

  const ends = [
    ["alkane", "", ""],
    ["diol", "O", "O"],
    ["diamine", "N", "N"],
    ["dibromide", "Br", "Br"],
    ["dinitrile", "N#C", "C#N"],
  ] as const;
  it.each(ends.flatMap(([kind, left, right]) => [14, 16, 18, 20, 30].map((n) => [n, kind, left, right] as const)))("%i carbons, the %s: level, its own copy turned half round", (n, _, left, right) => {
    const d = laid(`${left}${"C".repeat(n)}${right}`);
    const first = [...left].filter((c) => /[A-Z]/.test(c)).length;
    expect(span(d, from(first, n))).toBeLessThan(0.55);
    expect(offHalfTurn(d, first + n / 2 - 1, first + n / 2)).toBeLessThan(0.05);
  });

  it.each([12, 14, 16, 18, 22])("the diacid of %i carbons: level, both C=O above their carbons", (n) => {
    // (atoms: HO, C-1, its =O, the chain, C-n, its =O, OH)
    const d = laid(`OC(=O)${"C".repeat(n - 2)}C(=O)O`);
    const chain = [1, ...from(3, n - 1)];
    expect(span(d, chain)).toBeLessThan(0.55);
    for (const [c, o] of [
      [1, 2],
      [n + 1, n + 2],
    ])
      expect(d.out.y[o], `atom ${o}`).toBeGreaterThan(d.out.y[c] + 0.4 * bondLength(d));
  });

  /** Each with its chain's atoms as its SMILES has them, and the two its middle lies between. */
  const LEVEL: [name: string, smiles: string, chain: number[], middle: [number, number]][] = [
    ["squalane", "CC(C)CCCC(C)CCCC(C)CCCCC(C)CCCC(C)CCCC(C)C", [1, 3, 4, 5, 6, 8, 9, 10, 11, 13, 14, 15, 16, 17, 19, 20, 21, 22, 24, 25, 26, 27], [14, 15]],
    ["7,12-dimethyloctadecane", "CCCCCCC(C)CCCCC(C)CCCCCC", [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19], [9, 10]],
    ["dioctyl disulfide", "CCCCCCCCSSCCCCCCCC", from(0, 18), [8, 9]],
    ["nonaethylene glycol", "OCCOCCOCCOCCOCCOCCOCCOCCOCCO", from(0, 28), [13, 14]],
    // (not drawn so before this step, the phenyls or the silyl groups turned otherwise: the half turn taken, the chain going on through its middle)
    ["1,20-diphenylicosane", "c1ccccc1CCCCCCCCCCCCCCCCCCCCc1ccccc1", from(6, 20), [15, 16]],
    ["1,8-diphenyloctane", "c1ccccc1CCCCCCCCc1ccccc1", from(6, 8), [9, 10]],
    ["2,19-dimethylicosane-10,11-diol's two benzyl ethers", "CC(C)CCCCCCC(OCc1ccccc1)C(OCc1ccccc1)CCCCCCC(C)C", [1, 3, 4, 5, 6, 7, 8, 9, 18, 27, 28, 29, 30, 31, 32, 33], [9, 18]],
    ["1,2:15,16-diepoxyhexadecane, each O where the other's image has it", "C1OC1CCCCCCCCCCCCC1CO1", from(2, 14), [8, 9]],
    ["1,12-dodecanediol's two silyl ethers", "CC(C)(C)[Si](C)(C)OCCCCCCCCCCCCO[Si](C)(C)C(C)(C)C", from(8, 12), [13, 14]],
  ];
  it.each(LEVEL)("%s: level, its own copy turned half round", (_, smiles, chain, middle) => {
    const d = laid(smiles);
    expect(span(d, chain)).toBeLessThan(0.55);
    expect(offHalfTurn(d, ...middle)).toBeLessThan(0.05);
  });

  drawsAlikeInAnyOrder("long chains of two halves alike", [...LEVEL.map(([name, smiles]) => ({ name, smiles })), { name: "hexadecane", smiles: "CCCCCCCCCCCCCCCC" }, { name: "hexadecanedioic acid", smiles: "OC(=O)CCCCCCCCCCCCCCC(=O)O" }], 700);

  it("leaves two long chains side by side level, as they were laid, the mirror line between them level too: 1,2-didodecylbenzene", () => {
    const d = laid("CCCCCCCCCCCCc1ccccc1CCCCCCCCCCCC");
    // (each but for its last bond to the ring)
    for (const chain of [from(1, 11), from(18, 11)]) expect(span(d, chain)).toBeLessThan(0.55);
    expect(offMirror(d, 12, 17)).toBeLessThan(0.05);
  });

  it("folds at the middle, a mirror image, what is not level turned half round: squalene, a cis double bond's two halves, 1,6-diphenylhexane", () => {
    for (const [smiles, a, b] of [
      ["CC(C)=CCC/C(C)=C/CC/C(C)=C/CC/C=C(C)/CC/C=C(C)/CCC=C(C)C", 14, 15],
      ["CCCCCCCC/C=C\\CCCCCCCC", 8, 9],
      // (and a chain of fewer than eight carbons is no long one)
      ["c1ccccc1CCCCCCc1ccccc1", 8, 9],
    ] as const) {
      const d = laid(smiles);
      expect(offMirror(d, a, b), smiles).toBeLessThan(0.05);
      expect(Math.abs(d.out.y[a] - d.out.y[b]) / bondLength(d), smiles).toBeLessThan(0.02);
    }
  });

  it("turns a drawing with no long chain in it upright on its mirror line, as ever: a pyridine with two oxazolines, two aryls on an NHC", () => {
    // (the pyridine's N, atom 13, on the line, above the ring; the roots of the two parts level)
    const pybox = laid("CC(C)[C@H]1COC(=N1)c1cccc(n1)C1=N[C@H](CO1)C(C)C");
    expect(pybox.input.atoms[13].el).toBe("N");
    expect(offMirror(pybox, 8, 12)).toBeLessThan(0.05);
    expect(Math.abs(pybox.out.y[8] - pybox.out.y[12]) / bondLength(pybox)).toBeLessThan(0.02);
    expect(pybox.out.y[13]).toBeGreaterThan(pybox.out.y[10]);
    const sipr = laid("CC(C)c1cccc(C(C)C)c1N1CCN([C]1)c1c(C(C)C)cccc1C(C)C");
    expect(Math.abs(sipr.out.y[12] - sipr.out.y[15]) / bondLength(sipr)).toBeLessThan(0.02);
  });
});
