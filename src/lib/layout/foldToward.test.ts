/**
 * A drawing folded toward a shape (docs/LAYOUT-2D.md, *A drawing folded toward a shape*): known answers for well-known compounds, and
 * for made-up chains and rings that nothing is worse than in the drawing as it came - read here by plain geometry besides
 * the engine's own measure.
 */
import { describe, expect, it } from "vitest";
import { acylsOf } from "../chem/perception/acyls";
import { factsOf } from "../chem/perception/facts";
import { layout2D, measureLaidOut, type Layout2D } from "./engine";
import { foldedToward, stayingPart, type ShapeAsked } from "./foldToward";
import { segmentsCross } from "./geometry";
import type { LayoutInput } from "./perceive";
import { notAsGiven } from "./readBack";
import { measured } from "../../testing/timeouts";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";

/** Linoleic and linoelaidic acid, methyl oleate and methyl linoleate. */
const OF_TWO_OR_ESTERS = ["CCCCC/C=C\\C/C=C\\CCCCCCCC(=O)O", "CCCCC/C=C/C/C=C/CCCCCCCC(=O)O", "CCCCCCCC/C=C\\CCCCCCCC(=O)OC", "CCCCC/C=C\\C/C=C\\CCCCCCCC(=O)OC"];
const SQUARE = { w: 1, h: 1 };
const WIDE = { w: 2, h: 1 };
const TALL = { w: 1, h: 2 };

const OLEIC = "CCCCCCCC/C=C\\CCCCCCCC(=O)O";
const CHOLESTEROL = "C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C";
const TRISTEARIN = `${"C".repeat(18)}(=O)OCC(COC(=O)${"C".repeat(17)})OC(=O)${"C".repeat(17)}`;
const DBET1 = "CC1=C(SC2=C1C(=N[C@H](C3=NN=C(N32)C)CC(=O)NCCCCNC(=O)COC4=CC=CC5=C4C(=O)N(C5=O)C6CCC(=O)NC6=O)C7=CC=C(C=C7)Cl)C";
/** Angiotensin (1-12), DRVYIHPFHLVI. */
const PEPTIDE = [
  "N[C@@H](CC(=O)O)C(=O)",
  "N[C@@H](CCCNC(=N)N)C(=O)",
  "N[C@@H](C(C)C)C(=O)",
  "N[C@@H](Cc1ccc(O)cc1)C(=O)",
  "N[C@@H]([C@@H](C)CC)C(=O)",
  "N[C@@H](Cc1c[nH]cn1)C(=O)",
  "N1CCC[C@H]1C(=O)",
  "N[C@@H](Cc1ccccc1)C(=O)",
  "N[C@@H](Cc1c[nH]cn1)C(=O)",
  "N[C@@H](CC(C)C)C(=O)",
  "N[C@@H](C(C)C)C(=O)",
  "N[C@@H]([C@@H](C)CC)C(=O)",
  "O",
].join("");

/** An amino acid's residue by its letter, for the made-up peptides below. */
const RESIDUES: Record<string, string> = {
  A: "N[C@@H](C)C(=O)",
  C: "N[C@@H](CS)C(=O)",
  D: "N[C@@H](CC(=O)O)C(=O)",
  E: "N[C@@H](CCC(=O)O)C(=O)",
  F: "N[C@@H](Cc1ccccc1)C(=O)",
  G: "NCC(=O)",
  H: "N[C@@H](Cc1c[nH]cn1)C(=O)",
  I: "N[C@@H]([C@@H](C)CC)C(=O)",
  K: "N[C@@H](CCCCN)C(=O)",
  L: "N[C@@H](CC(C)C)C(=O)",
  M: "N[C@@H](CCSC)C(=O)",
  N: "N[C@@H](CC(=O)N)C(=O)",
  P: "N1CCC[C@H]1C(=O)",
  Q: "N[C@@H](CCC(=O)N)C(=O)",
  R: "N[C@@H](CCCNC(=N)N)C(=O)",
  S: "N[C@@H](CO)C(=O)",
  T: "N[C@@H]([C@H](O)C)C(=O)",
  V: "N[C@@H](C(C)C)C(=O)",
  W: "N[C@@H](Cc1c[nH]c2ccccc12)C(=O)",
  Y: "N[C@@H](Cc1ccc(O)cc1)C(=O)",
};
const peptide = (letters: string) => `${[...letters].map((l) => RESIDUES[l]).join("")}O`;

/** Semaglutide: thirty-one residues, an aminoisobutyric acid the second, a lysine with its linker and a C18 diacid. */
const SEMAGLUTIDE = [
  RESIDUES.H,
  "NC(C)(C)C(=O)",
  ...[..."EGTFTSDVSSYLEGQAA"].map((l) => RESIDUES[l]),
  `N[C@@H](CCCCNC(=O)COCCOCCNC(=O)COCCOCCNC(=O)CC[C@@H](C(=O)O)NC(=O)${"C".repeat(16)}C(=O)O)C(=O)`,
  ...[..."EFIAWLVRGRG"].map((l) => RESIDUES[l]),
  "O",
].join("");
const CYCLOSPORIN = "CC[C@H]1C(=O)N(CC(=O)N([C@H](C(=O)N[C@H](C(=O)N([C@H](C(=O)N[C@H](C(=O)N[C@@H](C(=O)N([C@H](C(=O)N([C@H](C(=O)N([C@H](C(=O)N([C@H](C(=O)N1)[C@@H]([C@H](C)C/C=C/C)O)C)C(C)C)C)CC(C)C)C)CC(C)C)C)C)C)CC(C)C)C)C(C)C)CC(C)C)C)C";

const drawn = (smiles: string) => {
  const input = fromSmiles(smiles);
  return { input, plain: layout2D(input) };
};
const folded = (smiles: string, shape: ShapeAsked) => {
  const { input, plain } = drawn(smiles);
  return { input, plain, out: foldedToward(input, plain, shape) };
};
/** The width of a drawing over its height, by its atoms. */
const ratio = (d: Layout2D) => (Math.max(...d.x) - Math.min(...d.x)) / (Math.max(...d.y) - Math.min(...d.y));
const lengths = (input: LayoutInput, d: Layout2D) => input.bonds.map((b) => Math.hypot(d.x[b.a] - d.x[b.b], d.y[b.a] - d.y[b.b]));
/** How far apart, at most, a bond's length in one drawing and in the other are. */
const longerBy = (input: LayoutInput, p: Layout2D, q: Layout2D) => {
  const [a, b] = [lengths(input, p), lengths(input, q)];
  return Math.max(...a.map((l, i) => Math.abs(l - b[i])));
};
/** Pairs of bonds with no atom in common that cross. */
const crossings = (input: LayoutInput, d: Layout2D) => {
  const at = (i: number) => ({ x: d.x[i], y: d.y[i] });
  let n = 0;
  input.bonds.forEach((p, i) =>
    input.bonds.slice(i + 1).forEach((q) => {
      if (new Set([p.a, p.b, q.a, q.b]).size === 4 && segmentsCross(at(p.a), at(p.b), at(q.a), at(q.b))) n++;
    }),
  );
  return n;
};
/** The least distance between two atoms not bonded to each other. */
const nearest = (input: LayoutInput, d: Layout2D) => {
  const bonded = new Set(input.bonds.flatMap((b) => [`${b.a},${b.b}`, `${b.b},${b.a}`]));
  let least = Infinity;
  for (let i = 0; i < d.x.length; i++) for (let j = i + 1; j < d.x.length; j++) if (!bonded.has(`${i},${j}`)) least = Math.min(least, Math.hypot(d.x[i] - d.x[j], d.y[i] - d.y[j]));
  return least;
};
const FAULTS = ["overlaps", "crossings", "wrongDoubles", "clashes", "misshapenRings", "hydrogensInTheWay", "crowdedLabels"] as const;
/** What `out` has worse than `plain`, said. */
const worse = (input: LayoutInput, plain: Layout2D, out: Layout2D): string[] => {
  const [was, is] = [measureLaidOut(input, plain), measureLaidOut(input, out)];
  const said: string[] = FAULTS.filter((f) => is[f] > was[f] + 1e-9);
  if (crossings(input, out) > crossings(input, plain)) said.push("bonds cross");
  if (nearest(input, out) < Math.min(nearest(input, plain), 1) - 1e-6) said.push("atoms near");
  if (longerBy(input, plain, out) > 1e-9) said.push("a bond's length");
  return [...said, ...(notAsGiven(input, plain).length ? [] : notAsGiven(input, out))];
};
/** Whether `out` is `plain` turned a quarter, its left end to the top, and nothing else. */
const quarterOf = (plain: Layout2D, out: Layout2D) => {
  const [dx, dy] = [out.x[0] - plain.y[0], out.y[0] + plain.x[0]];
  return Math.max(...plain.x.map((x, i) => Math.max(Math.abs(out.x[i] - plain.y[i] - dx), Math.abs(out.y[i] + x - dy))));
};
/** At how many single bonds outside the rings one drawing is folded against the other: what stood across the bond stands on one side of it, or the other way about. */
const foldsIn = (input: LayoutInput, p: Layout2D, q: Layout2D) => {
  const { rings, around } = factsOf(input);
  const side = (d: Layout2D, a: number, b: number, t: number) => Math.sign((d.x[b] - d.x[a]) * (d.y[t] - d.y[a]) - (d.y[b] - d.y[a]) * (d.x[t] - d.x[a]));
  return input.bonds.filter(({ a, b, order }) => {
    const [u, v] = [around[a].find((w) => w !== b), around[b].find((w) => w !== a)];
    if (order !== 1 || u == null || v == null || rings.some((r) => r.includes(a) && r.includes(b))) return false;
    return side(p, a, b, u) * side(p, a, b, v) !== side(q, a, b, u) * side(q, a, b, v);
  }).length;
};
const by = (input: LayoutInput, from: number, to: number) => {
  const round = input.atoms.map(() => [] as number[]);
  for (const b of input.bonds) {
    round[b.a].push(b.b);
    round[b.b].push(b.a);
  }
  const back = new Map([[from, from]]);
  for (const todo = [from]; todo.length; ) for (const w of round[todo[0]].filter((v) => !back.has(v)).map((v) => (back.set(v, todo[0]), v)).concat(todo.shift()! < 0 ? [] : [])) todo.push(w);
  const path = [to];
  while (path[path.length - 1] !== from) path.push(back.get(path[path.length - 1])!);
  return path.reverse();
};

describe("a drawing folded toward a shape", { timeout: measured(3000) }, () => {
  it("bends oleic acid, asked square, into one U: both ends on one side, the carboxyl above the tail, the double bond cis, no bond longer or shorter", () => {
    const { input, plain, out } = folded(OLEIC, SQUARE);
    // (17 bonds level but for one step)
    expect(ratio(plain)).toBeGreaterThan(4.5);
    expect(ratio(out!)).toBeGreaterThan(2 / 3);
    expect(ratio(out!)).toBeLessThan(3 / 2);
    expect(worse(input, plain, out!)).toEqual([]);
    // (the tail's end 0, the carboxyl 17, the double bond 8=9)
    const middle = (out!.x[8] + out!.x[9]) / 2;
    expect(Math.sign(out!.x[0] - middle)).toBe(Math.sign(out!.x[17] - middle));
    expect(out!.y[17]).toBeGreaterThan(out!.y[0] + 2);
    // (one turn: each row runs one way from its end to the turn)
    for (const row of [[0, 2, 4, 6], [17, 15, 13, 11]]) {
      const way = row.slice(1).map((a, i) => Math.sign(out!.x[a] - out!.x[row[i]]));
      expect(new Set(way).size).toBe(1);
    }
  });

  it("has a fatty acid with one double bond or two, and its methyl ester, folded back on itself, read from its carboxyl: above the tail, its C=O up; an upright U either way", () => {
    let turned = 0;
    for (const smiles of [OLEIC, "CCCCCC/C=C\\CCCCCCCC(=O)O", "CCCCCCCC/C=C\\CCCCCCCCCCCC(=O)O", "CCCCCC/C=C\\CCCCCCCCCC(=O)O", "CCCCCCCC/C=C/CCCCCCCC(=O)O", ...OF_TWO_OR_ESTERS]) {
      for (const shape of [SQUARE, WIDE, TALL]) {
        const { input, plain, out } = folded(smiles, shape);
        expect(worse(input, plain, out!)).toEqual([]);
        const acyl = [...factsOf(input).acyls.values()].find((a) => a.chain)!;
        const chain = acyl.chain!;
        const [head, tail] = [chain[0], chain[chain.length - 1]];
        const xs = chain.map((i) => out!.x[i]);
        const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
        if ((out!.x[head] - middle) * (out!.x[tail] - middle) <= 0) continue;
        turned++;
        expect(out!.y[head], `${smiles} ${shape.w}:${shape.h}`).toBeGreaterThan(out!.y[tail] - 1);
        expect(out!.y[acyl.double], `${smiles} ${shape.w}:${shape.h}`).toBeGreaterThan(out!.y[head]);
      }
    }
    expect(turned).toBeGreaterThanOrEqual(14);
    // (each of these folded so asked square)
    for (const smiles of OF_TWO_OR_ESTERS) {
      const { input, out } = folded(smiles, SQUARE);
      const { chain } = [...factsOf(input).acyls.values()].find((a) => a.chain)!;
      expect(out!.y[chain![0]], smiles).toBeGreaterThan(out!.y[chain![chain!.length - 1]] + 1);
    }
    // (asked for as it lies besides: not turned over)
    const { out } = folded(OLEIC, { ...SQUARE, way: { turn: 0 } });
    expect(out!.y[17]).toBeLessThan(out!.y[0] - 1);
  });

  it("turns cholesterol a quarter, asked tall, and bends no bond; naphthalene too", () => {
    for (const smiles of [CHOLESTEROL, "c1ccc2ccccc2c1"]) {
      const { input, plain, out } = folded(smiles, TALL);
      expect(quarterOf(plain, out!)).toBeLessThan(1e-9);
      expect(ratio(out!)).toBeLessThan(0.7);
      expect(worse(input, plain, out!)).toEqual([]);
      // (every wedge as it was)
      expect(out!.wedges).toEqual(plain.wedges);
    }
  });

  it("folds cholesterol's side chain, asked square: its rings as they stand, C20 turned over with its wedge and hash exchanged", () => {
    const { input, plain, out } = folded(CHOLESTEROL, SQUARE);
    const rings = input.atoms.flatMap((_, i) => (factsOf(input).rings.some((r) => r.includes(i)) ? [i] : []));
    for (const i of rings) expect([out!.x[i] - out!.x[rings[0]], out!.y[i] - out!.y[rings[0]]]).toEqual([expect.closeTo(plain.x[i] - plain.x[rings[0]], 9), expect.closeTo(plain.y[i] - plain.y[rings[0]], 9)]);
    expect(ratio(out!)).toBeLessThan(1.5);
    const c20 = (d: Layout2D) => d.wedges.find((w) => w.from === 1)?.stereo;
    expect([c20(plain), c20(out!)].sort()).toEqual(["down", "up"]);
    expect(worse(input, plain, out!)).toEqual([]);
  });

  it("leaves as it is what lies the way asked already, and folds no nearer: gramicidin S, a third wider than high, and tetracene, more than three times", () => {
    const half = "N[C@@H](C(C)C)C(=O)N[C@@H](CCCN)C(=O)N[C@@H](CC(C)C)C(=O)N[C@H](Cc2ccccc2)C(=O)N2CCC[C@H]2C(=O)";
    const gramicidin = `N1${half.slice(1)}${half}`.replace(/C\(=O\)$/, "C1=O");
    for (const [smiles, from, to] of [[gramicidin, 1.25, 1.4], ["c1ccc2cc3cc4ccccc4cc3cc2c1", 3, 4]] as const) {
      const { plain, out } = folded(smiles, WIDE);
      expect(ratio(plain)).toBeGreaterThan(from);
      expect(ratio(plain)).toBeLessThan(to);
      expect([...out!.x, ...out!.y]).toEqual([...plain.x, ...plain.y]);
      expect(out!.wedges).toEqual(plain.wedges);
      // (and asked for the other way round it is not taken for that)
      const tall = folded(smiles, { w: 1, h: 2 }).out;
      expect(tall === null || ratio(tall) < 1).toBe(true);
    }
    expect(folded("c1ccc2cc3cc4ccccc4cc3cc2c1", SQUARE).out).toBeNull();
  });

  it("refuses benzene asked wide: neither a turn nor a fold comes nearer; and draws it as it comes, asked square", () => {
    expect(folded("c1ccccc1", WIDE).out).toBeNull();
    const { plain, out } = folded("c1ccccc1", SQUARE);
    expect(out).toEqual(plain);
  });

  it("leaves a drawing that has the shape as it is: cholesterol asked wide, atorvastatin asked wide", () => {
    for (const smiles of [CHOLESTEROL, "CC(C)c1c(C(=O)Nc2ccccc2)c(-c2ccccc2)c(-c2ccc(F)cc2)n1CC[C@@H](O)C[C@@H](O)CC(=O)O"]) {
      const { plain, out } = folded(smiles, WIDE);
      expect(out!.x).toEqual(plain.x);
      expect(out!.y).toEqual(plain.y);
    }
  });

  it("folds a peptide of twelve residues, asked square, to be read as lines of text: its N end top left, its first row to the right, its C end below; every amide drawn trans", () => {
    const { input, plain, out } = folded(PEPTIDE, SQUARE);
    expect(ratio(plain)).toBeGreaterThan(3);
    expect(ratio(out!)).toBeGreaterThan(2 / 3);
    expect(ratio(out!)).toBeLessThan(3 / 2);
    expect(worse(input, plain, out!)).toEqual([]);
    const chain = by(input, 0, input.atoms.length - 1);
    expect(out!.x[chain[9]] - out!.x[0]).toBeGreaterThan(6);
    expect(out!.y[chain[chain.length - 1]]).toBeLessThan(out!.y[0]);
    // (each amide's two alpha carbons on opposite sides of its C-N bond, as before)
    const across = (d: Layout2D, [a, b, c, e]: number[]) => {
      const side = (p: number) => Math.sign((d.x[c] - d.x[b]) * (d.y[p] - d.y[b]) - (d.y[c] - d.y[b]) * (d.x[p] - d.x[b]));
      return side(a) !== side(e);
    };
    const amides = chain.flatMap((a, i) => (i > 0 && i + 2 < chain.length && input.atoms[a].el === "C" && input.atoms[chain[i + 1]].el === "N" && acylsOf(input, factsOf(input)).has(a) ? [[chain[i - 1], a, chain[i + 1], chain[i + 2]]] : []));
    expect(amides).toHaveLength(11);
    for (const q of amides) expect(across(out!, q)).toBe(true);
  });

  it("folds a short peptide so too, from four residues on, asked square, wide or tall: its N end at the top left of its backbone, whichever way round the fold came", () => {
    for (const [letters, shape] of [["LAPQ", SQUARE], ["STKPD", SQUARE], ["MYYCNN", SQUARE], ["HVVINVN", SQUARE], ["HAIMRAP", SQUARE], ["RWWYLLQL", SQUARE], ["EDMYTSPDF", WIDE], ["AVRFWDSKIL", WIDE], ["QIRQDTDTGRM", TALL], ["QLRQDTDTGRM", TALL], ["FKSPPNGFCMGDAQR", SQUARE]] as const) {
      const { input, plain, out } = folded(peptide(letters), shape);
      expect(worse(input, plain, out!), letters).toEqual([]);
      // (and the shape is kept to: within half as wide again)
      expect(Math.abs(Math.log((ratio(out!) * shape.h) / shape.w)), letters).toBeLessThan(0.4);
      const chain = by(input, 0, input.atoms.length - 1);
      const [x, y] = [chain.map((a) => out!.x[a]), chain.map((a) => out!.y[a])];
      // (no further in than a bond and a half; four are one line down; of the two asked tall, one is turned a quarter - its first residues run down
      //  and the rest stands to the right -, the other folded as it lay, its first row to the right and the rest under it)
      const quarter = letters === "QLRQDTDTGRM";
      expect(x[0] - Math.min(...x), letters).toBeLessThan(1.51);
      expect(Math.max(...y) - y[0], letters).toBeLessThan(1.51);
      const [dx, dy] = [x[9] - x[0], y[9] - y[0]];
      expect((quarter || letters.length === 4 ? -dy : dx) / Math.hypot(dx, dy), letters).toBeGreaterThan(0.8);
      if (quarter) expect(x[x.length - 1], letters).toBeGreaterThan(x[0]);
      else expect(y[y.length - 1], letters).toBeLessThan(y[0]);
    }
  });

  it("folds a long peptide tall and square too, where the first folds put a label's H on another label: semaglutide, and two of twenty-five residues", () => {
    // (turned a quarter, an amide's H and a side chain's OH that stood one over the other stand side by side; or an amide's H beside an H drawn at a centre)
    for (const [smiles, shape] of [[SEMAGLUTIDE, TALL], [peptide("IGQYFVWGGFIHQRKRVDICNGTAV"), SQUARE], [peptide("CIKYCLEGHCTMDWWVGANKKRWRFKT"), TALL]] as const) {
      const { input, plain, out } = folded(smiles, shape);
      expect(ratio(plain)).toBeGreaterThan(4);
      expect(out).not.toBeNull();
      expect(Math.abs(Math.log((ratio(out!) * shape.h) / shape.w))).toBeLessThan(0.4);
      expect(worse(input, plain, out!)).toEqual([]);
    }
  }, measured(20_000));

  it("refuses cyclosporin A asked wide or tall: its ring is as wide as high, and what hangs from it does not change that", () => {
    for (const shape of [WIDE, TALL]) {
      const { plain, out } = folded(CYCLOSPORIN, shape);
      expect(ratio(plain)).toBeGreaterThan(0.8);
      expect(ratio(plain)).toBeLessThan(1.25);
      expect(out).toBeNull();
    }
  });

  it("turns such a peptide neither over nor round where the way round is asked for", () => {
    const { input, plain } = drawn(peptide("HVVINVN"));
    const [first, last] = [stayingPart(input, plain)[0], stayingPart(input, plain)[2]];
    const out = foldedToward(input, plain, { ...SQUARE, way: { turn: 0 } })!;
    expect(Math.sign(out.x[last] - out.x[first])).toBe(Math.sign(plain.x[last] - plain.x[first]));
    expect(out.y[last] - out.y[first]).toBeCloseTo(plain.y[last] - plain.y[first], 9);
  });

  it("folds a triglyceride and a degrader with its linker, asked square, with nothing worse", () => {
    for (const smiles of [TRISTEARIN, DBET1]) {
      const { input, plain, out } = folded(smiles, SQUARE);
      expect(Math.abs(Math.log(ratio(out!)))).toBeLessThan(0.41);
      expect(worse(input, plain, out!)).toEqual([]);
    }
  });

  it("never folds at an ester's or an amide's own bond: trans as drawn, whatever outline a fold there would give", () => {
    for (const smiles of ["CCCCCC(=O)OCCC", "CCCCCCC(=O)NCCCC", "CCCCCC(=O)OCCCCC"]) {
      const { input, plain, out } = folded(smiles, SQUARE);
      const c = input.bonds.find((b) => b.order === 2)!.a;
      const side = (d: Layout2D, a: number) => Math.sign((d.x[c + 2] - d.x[c]) * (d.y[a] - d.y[c]) - (d.y[c + 2] - d.y[c]) * (d.x[a] - d.x[c]));
      for (const d of [plain, out!]) expect(side(d, c - 1), smiles).toBe(-side(d, c + 3));
      expect(worse(input, plain, out!)).toEqual([]);
    }
  });

  it("makes the fewest folds that bring it there: four bonds at most to turn one chain back, and for a triglyceride's three", () => {
    for (const [smiles, most] of [[OLEIC, 4], ["CCCCCCCCCCCCCCCCCC", 4], [TRISTEARIN, 4]] as const) {
      const { input, plain, out } = folded(smiles, SQUARE);
      expect(foldsIn(input, plain, out!), smiles).toBeGreaterThan(0);
      expect(foldsIn(input, plain, out!), smiles).toBeLessThanOrEqual(most);
    }
  });

  it("takes any width by a height, its size saying nothing", () => {
    const { input, plain } = drawn(OLEIC);
    const three = foldedToward(input, plain, { w: 3, h: 1 })!;
    expect(ratio(three)).toBeGreaterThan(2);
    expect(ratio(three)).toBeLessThan(4.5);
    expect(foldedToward(input, plain, { w: 300, h: 100 })).toEqual(three);
  });

  it("never turns over nor turns to fit what stands in perspective, or a metal's surroundings", () => {
    // (a glycolipid's sugar, a chair: each of its atoms where it stood, to each other, its chains folded)
    const { input, plain, out } = folded("CCCCCCCCCCCCCCCCO[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O", SQUARE);
    const deep = plain.depth.flatMap((z, i) => (z != null ? [i] : []));
    expect(deep.length).toBeGreaterThanOrEqual(6);
    for (const i of deep) expect([out!.x[i] - out!.x[deep[0]], out!.y[i] - out!.y[deep[0]], out!.depth[i]]).toEqual([expect.closeTo(plain.x[i] - plain.x[deep[0]], 9), expect.closeTo(plain.y[i] - plain.y[deep[0]], 9), plain.depth[i]]);
    expect(worse(input, plain, out!)).toEqual([]);
    // (a glucose alone has no chain to fold, and is not turned)
    expect(folded("OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O", { w: 1, h: 3 }).out).toBeNull();
    // (cocaine, its cage in perspective, would be three times as high as wide on its side; two adamantanes on one chain, were one turned over)
    for (const smiles of ["COC(=O)[C@H]1[C@@H](OC(=O)c2ccccc2)C[C@@H]2CC[C@H]1N2C", "C1C2CC3CC1CC(C2)(C3)CCCCCCCCCC45CC6CC(CC(C6)C4)C5"]) {
      const cage = folded(smiles, { w: 1, h: 3 });
      expect(cage.plain.depth.filter((z) => z != null).length).toBeGreaterThan(9);
      expect(cage.out).toBeNull();
    }
    // (nor for a peptide on such a cage to be read from its top left: the cage as it stood)
    const capped = folded(`C1C2CC3CC1CC(C2)(C3)C(=O)${peptide("STKPD")}`, SQUARE);
    const caged = capped.plain.depth.flatMap((z, i) => (z != null ? [i] : []));
    expect(caged.length).toBeGreaterThan(9);
    for (const i of caged) for (const at of ["x", "y"] as const) expect(capped.out![at][i] - capped.out![at][caged[0]]).toBeCloseTo(capped.plain[at][i] - capped.plain[at][caged[0]], 9);
    // (a square-planar platinum: its four neighbours where they stood round it, the chains beyond them folded)
    const metal = folded("CCCCCCCC[P](C)(C)->[Pt](Cl)(Cl)<-[P](C)(C)CCCCCCCC", TALL);
    const pt = metal.input.atoms.findIndex((a) => a.el === "Pt");
    const about = factsOf(metal.input).around[pt];
    expect(about).toHaveLength(4);
    expect(ratio(metal.out!)).toBeLessThan(ratio(metal.plain) - 0.2);
    for (const i of about) for (const at of ["x", "y"] as const) expect(metal.out![at][i] - metal.out![at][pt]).toBeCloseTo(metal.plain[at][i] - metal.plain[at][pt], 9);
  });

  it("measures the shape in the way round asked for, and does not turn the whole out of it to fit", () => {
    const { input, plain } = drawn(CHOLESTEROL);
    // (turned a half: the largest ring system half a turn round, and no quarter on, however tall is asked for)
    const stays = stayingPart(input, plain);
    const half = foldedToward(input, plain, { ...WIDE, way: { turn: Math.PI } })!;
    const vec = (d: Layout2D) => [d.x[stays[5]] - d.x[stays[0]], d.y[stays[5]] - d.y[stays[0]]];
    expect(vec(half)).toEqual(vec(plain).map((v) => expect.closeTo(-v, 9)));
    const tall = foldedToward(input, plain, { ...TALL, way: { turn: 0 } });
    if (tall) expect(vec(tall)).toEqual(vec(plain).map((v) => expect.closeTo(v, 9)));
    // (a bond asked level is level, whatever is folded)
    const chain = drawn(OLEIC);
    const level = foldedToward(chain.input, chain.plain, { ...SQUARE, way: { bond: [8, 9], lies: "level" } })!;
    expect(level.y[8]).toBeCloseTo(level.y[9], 9);
    expect(worse(chain.input, chain.plain, level)).toEqual([]);
  });

  it("folds the same from every order of the atoms", () => {
    for (const [smiles, shape] of [[OLEIC, SQUARE], [CHOLESTEROL, SQUARE], [DBET1, SQUARE], ["CCCCCC(CCCCC)CCCCCCCCO", TALL], ["CCCCCCCCN(CCCCCCCC)CCCCCCCC", SQUARE], [peptide("HVVINVN"), SQUARE]] as const) {
      const { input, out } = folded(smiles, shape);
      for (const seed of SHUFFLE_SEEDS.slice(0, 3)) {
        const other = shuffled(input, seed);
        expect(asSeen(other, foldedToward(other, layout2D(other), shape)!)).toBe(asSeen(input, out!));
      }
    }
  });
});

/** Pieces a chain is made up of, each standing between two others whatever they are; and what a branch and an end may be. */
const PIECES = ["C", "CC", "CCCC", "O", "N", "S", "C(=O)O", "C(=O)N", "C/C=C/C", "C/C=C\\C", "CC#CC", "c1ccc(cc1)", "c1cc(ccc1)", "C1CCC(CC1)", "c1nc(sc1)", "c1cc2cc(ccc2cc1)", "[C@H](?)", "[C@@H](?)", "C(C)(C)", "S(=O)(=O)N", "CN1CCN(CC1)C"];
const BRANCHES = ["C", "O", "N", "CC", "C(=O)O", "c1ccccc1", "CC(C)C", "CO", "OC(C)=O", "C1CC1"];
const ENDS = ["C", "O", "N", "F", "C(=O)O", "c1ccccc1", "C#N", "[N+](=O)[O-]", "C(F)(F)F", "C1CCCCC1", "OC"];
/** The made-up molecule of a seed: a chain of 3 to 14 pieces, its branches and its ends taken at random. */
const madeUp = (seed: number): string => {
  let z = (seed * 7919 + 11) % 2147483648;
  const of = <T>(from: readonly T[]) => from[Math.floor(((z = (z * 1103515245 + 12345) % 2147483648) / 2147483648) * from.length)];
  const count = of([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  const chain = Array.from({ length: count }, () => of(PIECES).replace("?", () => of(BRANCHES)));
  return `C${chain.join("")}${of(ENDS)}`;
};

/** How many are folded: the first of a thousand, all of which were when the rules were set (`MENO_FOLDS=1000` folds them all again). */
const MADE = Number(process.env.MENO_FOLDS ?? 60);

describe("made-up chains and rings folded", () => {
  it(
    "have nothing worse than as they came: no bond crossed, no two atoms nearer, no bond longer or shorter, each configuration as given - and each is nearer the shape asked for, or as it was",
    () => {
      const nearer = { [String(SQUARE.w / SQUARE.h)]: 0, [String(WIDE.w / WIDE.h)]: 0, [String(TALL.w / TALL.h)]: 0 };
      const wrong: string[] = [];
      for (let seed = 1; seed <= MADE; seed++) {
        const smiles = madeUp(seed);
        const shape = [SQUARE, WIDE, TALL][seed % 3];
        const { input, plain, out } = folded(smiles, shape);
        if (!out) continue;
        const off = (d: Layout2D) => Math.abs(Math.log((ratio(d) * shape.h) / shape.w));
        if (out !== plain && out.x.some((v, i) => v !== plain.x[i])) {
          nearer[String(shape.w / shape.h)]++;
          if (off(out) > off(plain)) wrong.push(`${smiles} ${shape.w}:${shape.h}: farther from it`);
        }
        wrong.push(...worse(input, plain, out).map((w) => `${smiles} ${shape.w}:${shape.h}: ${w}`));
      }
      expect(wrong).toEqual([]);
      // (most are folded or turned: a check of drawings left as they came would check nothing)
      for (const count of Object.values(nearer)) expect(count).toBeGreaterThan(MADE / 5);
    },
    measured(MADE * 200),
  );
});

// (a bound on the clock, which a busy machine misses: run with MENO_PERF=1, docs/TESTING.md)
describe.runIf(process.env.MENO_PERF === "1")("a fold of 100 atoms, on the clock", () => {
  it("takes less than a second beside the layout it folds: a chain, a peptide, a linker between two rings", () => {
    const linker = `CC(=O)Nc1ccc(cc1)${"OCC".repeat(26)}NC(=O)c1ccc(cc1)C`;
    for (const smiles of ["C".repeat(100), PEPTIDE, linker]) {
      const { input, plain } = drawn(smiles);
      const took = Array.from({ length: 5 }, () => {
        const from = performance.now();
        foldedToward(input, plain, SQUARE);
        return performance.now() - from;
      });
      expect(Math.min(...took), smiles).toBeLessThan(1000);
    }
  }, 60_000);
});
