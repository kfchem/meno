import { describe, expect, it } from "vitest";
import { levelChainOf, type Grown } from "./assemble";
import { forgetLaidOut, layout2D, measureLaidOut, type Layout2D } from "./engine";
import { landingOf } from "./labelsRead";
import { longSideChains, longSideChainsLaid } from "./longSideChain";
import { perceive } from "./perceive";
import { misreadCentres, notAsGiven, turnedDoubleBonds } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";
import { measured } from "../../testing/timeouts";

// A long side chain of a peptide - a lipidated lysine's - run level beside the main chain: away from it as a slanted zigzag until it is
// clear of what stands beside it, then a plain level zigzag to its last atom, what hangs from it on the zigzag's own corners. Made-up
// peptides, one letter a residue; the page's y runs up.

const ACYL16 = "C(=O)CCCCCCCCCCCCCCC";
const lys = (acyl: string) => `N[C@@H](CCCCN${acyl})C(=O)`;
const RESIDUES: Record<string, string> = {
  A: "N[C@@H](C)C(=O)",
  F: "N[C@@H](Cc1ccccc1)C(=O)",
  R: "N[C@@H](CCCNC(=N)N)C(=O)",
  Q: "N[C@@H](CCC(N)=O)C(=O)",
  E: "N[C@@H](CCC(O)=O)C(=O)",
  G: "NCC(=O)",
  H: "N[C@@H](Cc1c[nH]cn1)C(=O)",
  T: "N[C@@H]([C@H](O)C)C(=O)",
  V: "N[C@@H](C(C)C)C(=O)",
  S: "N[C@@H](CO)C(=O)",
  // (alpha-aminoisobutyric acid, two methyls on its alpha carbon)
  U: "NC(C)(C)C(=O)",
  // (a CH2NH2)
  N: "N[C@@H](CN)C(=O)",
  // (a six-membered ring on the main chain)
  Z: "N1CCCC[C@H]1C(=O)",
  // the long ones: a lysine's palmitoyl; the same through a gamma-glutamyl; and with a spacer before that; an octadecanedioyl; a serine's octanoyl
  k: lys(ACYL16),
  g: lys(`C(=O)CC[C@H](N${ACYL16})C(=O)O`),
  i: lys(`C(=O)CCOCCNC(=O)CC[C@H](N${ACYL16})C(=O)O`),
  d: lys("C(=O)CCCCCCCCCCCCCCCCC(=O)O"),
  o: "N[C@@H](COC(=O)CCCCCCC)C(=O)",
  // (a phenyl hung half way along)
  p: lys("C(=O)CCCC(c1ccccc1)CCCCCCCCC"),
  // not long, or not a line: an acetyl; a Z double bond in the middle; a ring along the way, its seventh atom on; a chain in two from its
  // eighth atom on, each of them ten atoms or more
  c: lys("C(=O)C"),
  z: lys("C(=O)CCCCCCC/C=C\\CCCCCCCC"),
  e: lys("C(=O)CCCCCCC/C=C/CCCCCCCC"),
  y: lys("C(=O)c1ccc(cc1)CCCCCCCCCCCC"),
  w: lys("C(=O)C(CCCCCCCCCCCC)CCCCCCCCCCCCCC"),
};

const heavy = (smiles: string) => (smiles.match(/\[[^\]]*\]|[BCNOSPFI]|[cnos]/g) ?? []).length;

type Peptide = { smiles: string; main: number[]; at: number[] };

/** A peptide of these residues, its N end acetylated and its C end an amide: its SMILES, its main chain's atoms, each residue's first atom. */
function peptide(residues: string): Peptide {
  let smiles = "CC(=O)";
  const main: number[] = [];
  const at: number[] = [];
  for (const r of residues) {
    const from = heavy(smiles);
    at.push(from);
    main.push(from, from + (r === "Z" ? 5 : 1), from + heavy(RESIDUES[r]) - 2);
    smiles += RESIDUES[r];
  }
  return { smiles: `${smiles}N`, main, at };
}

/** The atoms along a side chain of residue `k` (from 0) as its SMILES lists them after its N and alpha carbon, by their places there. */
const along = (p: Peptide, k: number, places: readonly number[]) => [1, ...places].map((i) => p.at[k] + i);
const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** The palmitoyl lysine's: its CH2's and N (2 to 6), the C=O's carbon (7), the acyl's CH2's and CH3 (9 to 23). */
const PALM = [...upTo(2, 7), ...upTo(9, 23)];

function laid(smiles: string): { input: ReturnType<typeof fromSmiles>; out: Layout2D } {
  forgetLaidOut();
  const input = fromSmiles(smiles);
  return { input, out: layout2D(input) };
}

const direction = (out: Layout2D, a: number, b: number) => (Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]) * 180) / Math.PI;

/** The ways of the bonds along `atoms`, in whole degrees; each lies within a thousandth of a degree of it. */
function ways(out: Layout2D, atoms: readonly number[]): number[] {
  return atoms.slice(1).map((b, i) => {
    const way = direction(out, atoms[i], b);
    expect(Math.abs(way - Math.round(way))).toBeLessThan(1e-3);
    return Math.round(way) + 0;
  });
}

/** The ways of a chain that leaves straight `up` (1 or -1), has `drops` bonds straight away in all, and runs level toward `toward`. */
function expectedWays(bonds: number, up: 1 | -1, drops: number, toward: 1 | -1): number[] {
  const slant = toward > 0 ? 30 * up : 150 * up;
  return Array.from({ length: bonds }, (_, i) => (i % 2 ? slant : i / 2 < drops ? 90 * up : -slant));
}

/** Nothing on anything: no atom, bond or letter, and every configuration as given. */
function expectClean(input: ReturnType<typeof fromSmiles>, out: Layout2D) {
  const m = measureLaidOut(input, out);
  expect([m.overlaps, m.crossings, m.clashes]).toEqual([0, 0, 0]);
  expect([...landingOf(input.atoms, input.bonds, (i) => ({ x: out.x[i], y: out.y[i] }), out, out.reads)]).toEqual([]);
  expect([...notAsGiven(input, out), ...misreadCentres(input, out), ...turnedDoubleBonds(input, out)]).toEqual([]);
}

/** The main chain a level zigzag, N end left. */
const expectLevel = (out: Layout2D, main: readonly number[]) => {
  const got = ways(out, main);
  expect(got).toEqual(got.map((_, i) => (i % 2 ? -got[0] : got[0])));
  expect(Math.abs(got[0])).toBe(30);
};

describe("a peptide's long side chain", () => {
  it.each([
    // (the peptide, the lipidated residue's place, up or down, bonds straight away, toward the C or the N end)
    ["kAAAAAAAA", 0, -1, 2, 1],
    ["AAAAkAAAA", 4, -1, 2, 1],
    ["AAAkAAAAA", 3, 1, 2, 1],
    ["AAAAAAAAk", 8, -1, 2, -1],
  ] as const)("runs level beside %s, away from it by as few bonds as clear it", (residues, k, up, drops, toward) => {
    const p = peptide(residues);
    const { input, out } = laid(p.smiles);
    expectLevel(out, p.main);
    const chain = along(p, k, PALM);
    expect(ways(out, chain)).toEqual(expectedWays(chain.length - 1, up, drops, toward));
    // (the acyl's C=O on its corner, straight up or down)
    expect(Math.abs(ways(out, [p.at[k] + 7, p.at[k] + 8])[0])).toBe(90);
    expectClean(input, out);
  });

  it("drops past the side chains beside it, on either side of the main chain", () => {
    // (a phenyl; a valine's methyls, further off than its bonds would need; a CH2NH2, where the turn one bond sooner would lay the
    // amide cis)
    for (const [residues, k, up] of [["AAAAkAFAA", 4, -1], ["AAAkAFAAA", 3, 1], ["AAAkAVAAA", 3, 1], ["AANAkANAA", 4, -1]] as const) {
      const p = peptide(residues);
      const { input, out } = laid(p.smiles);
      expectLevel(out, p.main);
      const chain = along(p, k, PALM);
      expect(ways(out, chain)).toEqual(expectedWays(chain.length - 1, up, 4, 1));
      expectClean(input, out);
    }
  });

  it("goes toward the C end though a side chain beside it was drawn on into its way, that one turned over", () => {
    const p = peptide("RRRRkRRRR");
    const { input, out } = laid(p.smiles);
    expectLevel(out, p.main);
    const chain = along(p, 4, PALM);
    expect(ways(out, chain)).toEqual(expectedWays(chain.length - 1, -1, 4, 1));
    expectClean(input, out);
  });

  it("carries a gamma-glutamyl's acid on a corner of the zigzag, drawn as an acid is, clear of the C=O before it", () => {
    // (the lysine's 2 to 7 with the glutamyl's C(=O) 7, CH2's 9 and 10, alpha carbon 11, N 12, acyl 13 and 15 to 29, acid 30, its O's 31
    // and 32; a bond sooner to level and the acid would reach for the place of the glutamyl's own O, 8)
    const p = peptide("AAAAgAAAA");
    const near = laid(p.smiles);
    const chain = along(p, 4, [...upTo(2, 7), 9, 10, 11, 12, 13, ...upTo(15, 29)]);
    expect(ways(near.out, chain)).toEqual(expectedWays(chain.length - 1, -1, 5, 1));
    // (and further along, past a spacer: on the level part, the glutamyl's C(=O) 15, alpha carbon 19, acid 38)
    const q = peptide("AAiAAAAAAFAA");
    const far = laid(q.smiles);
    const on = along(q, 2, [...upTo(2, 7), ...upTo(9, 15), ...upTo(17, 21), ...upTo(23, 37)]);
    expect(ways(far.out, on)).toEqual(expectedWays(on.length - 1, 1, 4, 1));
    expect(ways(far.out, [q.at[2] + 19, q.at[2] + 38])).toEqual([90]);
    for (const [{ input, out }, alpha, acid] of [[near, p.at[4] + 11, p.at[4] + 30], [far, q.at[2] + 19, q.at[2] + 38]] as const) {
      expect([1, 2].map((k) => input.atoms[acid + k].el)).toEqual(["O", "O"]);
      for (const v of [alpha, acid + 1, acid + 2]) expect(Math.hypot(out.x[v] - out.x[acid], out.y[v] - out.y[acid])).toBeCloseTo(1, 6);
      expectClean(input, out);
    }
    const [r, o, h] = [11, 31, 32].map((v) => ways(near.out, [p.at[4] + 30, p.at[4] + v])[0]);
    expect([o, h].map((w) => (w - r + 720) % 360).sort((m, n) => m - n)).toEqual([120, 240]);
  });

  it("ends in an acid with its C=O up, on either side of the main chain", () => {
    for (const [residues, k, up] of [["AAAAdAAAA", 4, -1], ["AAAdAAAAA", 3, 1]] as const) {
      const p = peptide(residues);
      const { input, out } = laid(p.smiles);
      // (the main chain's own phase kept: the acid does not turn the whole drawing over)
      expect(ways(out, [p.at[k] + 1, p.at[k] + 2])).toEqual([90 * up]);
      // (the diacid's far carbon 25, its =O 26 and OH 27)
      expect(input.atoms[p.at[k] + 26].el).toBe("O");
      expect(out.y[p.at[k] + 26]).toBeGreaterThan(out.y[p.at[k] + 25] + 0.25);
      expectClean(input, out);
    }
  });

  it("lays a peptide with no ring by its main chain, though its longest line runs out through the side chain", () => {
    // (between arginines, a gamma-glutamyl palmitoyl lysine: 42 atoms from the last arginine's side chain's end to the acyl's, only 10 of
    // the 18 of the main chain on that line; and a short one, a palmitoyl lysine between two alanines)
    for (const [residues, k, line, drops] of [
      ["RRgRRR", 2, [...upTo(2, 7), 9, 10, 11, 12, 13, ...upTo(15, 29)], 5],
      ["AkA", 1, PALM, 2],
    ] as const) {
      const p = peptide(residues);
      const { input, out } = laid(p.smiles);
      expectLevel(out, p.main);
      const chain = along(p, k, line);
      const up = Math.sign(out.y[chain[1]] - out.y[chain[0]]) as 1 | -1;
      expect(ways(out, chain)).toEqual(expectedWays(chain.length - 1, up, drops, 1));
      expectClean(input, out);
    }
  });

  it("lays two on one side both level, the one nearer the C end nearer the main chain", () => {
    const p = peptide("AAkAAAkAA");
    const { input, out } = laid(p.smiles);
    expectLevel(out, p.main);
    const [first, second] = [along(p, 2, PALM), along(p, 6, PALM)];
    expect(ways(out, second)).toEqual(expectedWays(second.length - 1, -1, 2, 1));
    expect(ways(out, first)).toEqual(expectedWays(first.length - 1, -1, 4, 1));
    const near = Math.min(...first.flatMap((a) => second.map((b) => Math.hypot(out.x[a] - out.x[b], out.y[a] - out.y[b]))));
    expect(near).toBeGreaterThan(1.25);
    expectClean(input, out);
  });

  it("lays the one nearer the C end first, so that the other passes below it and not across its way out", () => {
    // (a palmitoyl lysine two residues before one with its palmitoyl on a gamma-glutamyl)
    const p = peptide("AAkAgAAAA");
    const { input, out } = laid(p.smiles);
    const first = along(p, 2, PALM);
    const second = along(p, 4, [...upTo(2, 7), 9, 10, 11, 12, 13, ...upTo(15, 29)]);
    for (const chain of [first, second]) expect(ways(out, chain).slice(-6).map(Math.abs)).toEqual([30, 30, 30, 30, 30, 30]);
    expect(Math.max(...first.slice(-6).map((a) => out.y[a]))).toBeLessThan(Math.min(...second.map((a) => out.y[a])));
    expectClean(input, out);
  });

  it("parts several that no one end takes: as few as will do of those nearest the N end run toward it, the rest toward the C end", () => {
    // (each lysine palmitoylated, between arginines or alanines: toward one end the last would have too few bonds left to run level)
    const parted = (residues: string, lysines: readonly number[]) => {
      const p = peptide(residues);
      const { input, out } = laid(p.smiles);
      expectLevel(out, p.main);
      expectClean(input, out);
      const up = Math.sign(out.y[along(p, lysines[0], PALM)[1]] - out.y[along(p, lysines[0], PALM)[0]]) as 1 | -1;
      return lysines.map((k) => {
        const got = ways(out, along(p, k, PALM));
        const toward = out.x[along(p, k, PALM)[21]] > out.x[along(p, k, PALM)[0]] ? 1 : -1;
        const drops = got.filter((w) => Math.abs(w) === 90).length;
        expect(got).toEqual(expectedWays(got.length, up, drops, toward));
        return toward * drops;
      });
    };
    // (how many bonds straight away each has, below nought for one that runs toward the N end)
    expect(parted("RRkRkRkRR", [2, 4, 6])).toEqual([-5, 6, 4]);
    expect(parted("AkAkAkAkAkAkA", [1, 3, 5, 7, 9, 11])).toEqual([-2, -4, 8, 6, 4, 2]);
  }, measured(1_100));

  it("lays the one nearest the N end first where they run toward it, the others passing further from the main chain", () => {
    // (a palmitoyl lysine before two with their palmitoyls on gamma-glutamyls)
    const p = peptide("AAAkAgAgR");
    const { input, out } = laid(p.smiles);
    const got = ways(out, along(p, 3, PALM));
    expect(got).toEqual(expectedWays(got.length, Math.sign(got[0]) as 1 | -1, 2, -1));
    expectClean(input, out);
  });

  it("lays as many level as any way of growing the peptide allows", () => {
    // (between arginines, an octanoyl serine on either side of a palmitoyl lysine)
    const p = peptide("RoRkRoR");
    const { input, out } = laid(p.smiles);
    expect(ways(out, along(p, 3, PALM)).slice(-12).map(Math.abs).every((w) => w === 30 || w === 150)).toBe(true);
    expectClean(input, out);
  });

  it("runs past the C end where it would run past the N end as far, and toward the N end where it need not", () => {
    // (the same chain on the same peptide, with three residues after it and with one)
    const toward = (residues: string, k: number) => {
      const p = peptide(residues);
      const { out } = laid(p.smiles);
      const chain = along(p, k, PALM);
      return Math.sign(out.x[chain[chain.length - 1]] - out.x[chain[0]]);
    };
    expect(toward("AAAAAkAAA", 5)).toBe(1);
    expect(toward("AAAAAAAkA", 7)).toBe(-1);
    // (on a short peptide it runs past either end)
    expect(toward("AFkFA", 2)).toBe(1);
  });

  it("is laid beside a main chain with a residue of two methyls on its alpha carbon, both level", () => {
    const p = peptide("HUEGTFTSkA");
    const { input, out } = laid(p.smiles);
    const got = ways(out, p.main);
    expect(new Set(got.map(Math.abs))).toEqual(new Set([30]));
    expect(ways(out, along(p, 8, PALM)).slice(-12).map(Math.abs).every((w) => w === 30 || w === 150)).toBe(true);
    expectClean(input, out);
  });

  it("comes out the same whatever order its atoms are listed in", () => {
    for (const residues of ["AAAAkAFAA", "AAkAAAkAA"]) {
      const { input, out } = laid(peptide(residues).smiles);
      for (const seed of SHUFFLE_SEEDS.slice(0, 2)) {
        const other = shuffled(input, seed);
        forgetLaidOut();
        expect(asSeen(other, layout2D(other))).toBe(asSeen(input, out));
      }
    }
  });
});

describe("which side chains are long", () => {
  const found = (residues: string, still: (atoms: readonly number[]) => boolean = () => false) => {
    const p = peptide(residues);
    const mol = perceive(fromSmiles(p.smiles));
    return longSideChains(mol, levelChainOf(mol, mol.pieces[0])?.chain ?? p.main, still);
  };

  it("takes ten atoms or more along an open line", () => {
    expect(found("AAkAA").map((c) => c.path.length)).toEqual([21]);
    expect(found("AAoAA").map((c) => c.path.length)).toEqual([10]);
    expect(found("AAeAA")).toHaveLength(1);
    expect(found("AApAA")).toHaveLength(1);
  });

  it("takes no amino acid's own side chain, no short acyl, none a Z double bond turns off its line, none through a ring, none in two", () => {
    for (const r of ["R", "E", "Q", "c", "z", "y", "w"]) expect(found(`AA${r}AA`)).toEqual([]);
  });

  it("takes none on a main chain with a ring on it other than a proline's, and none that may not be moved", () => {
    expect(found("AZkAA")).toEqual([]);
    const p = peptide("AAkAA");
    expect(found("AAkAA", (atoms) => atoms.includes(p.at[2] + 20))).toEqual([]);
  });

  it("lays none beside a main chain that is not level", () => {
    const p = peptide("AAAAkAAAA");
    const { input, out } = laid(p.smiles);
    const mol = perceive(input);
    const long = longSideChains(mol, p.main, () => false);
    const at = (by: number): Grown => new Map(out.x.map((x, i) => [i, { x: x * Math.cos(by) - out.y[i] * Math.sin(by), y: x * Math.sin(by) + out.y[i] * Math.cos(by) }]));
    expect(longSideChainsLaid(mol, p.main, long, at(0), () => false)).toHaveLength(1);
    const turned = at(Math.PI / 6);
    const before = new Map(turned);
    expect(longSideChainsLaid(mol, p.main, long, turned, () => false)).toEqual([]);
    expect(turned).toEqual(before);
    // (nor where it bends past the side chain: the last two residues turned 60 degrees round the C=O's carbon before them)
    const bent = at(0);
    const hub = bent.get(p.main[20])!;
    for (const [v, q] of bent) {
      if (v < p.at[7]) continue;
      const [dx, dy] = [q.x - hub.x, q.y - hub.y];
      bent.set(v, { x: hub.x + dx / 2 - (dy * Math.sqrt(3)) / 2, y: hub.y + (dx * Math.sqrt(3)) / 2 + dy / 2 });
    }
    expect(longSideChainsLaid(mol, p.main, long, bent, () => false)).toEqual([]);
  });

  it("is clear of letters, not only of the atoms they are written at", () => {
    // (the last residue's CH2NH2 put by hand past the last atom of the chain, level with it, its H2 written toward it: its N 1.6 bonds
    // off, then 1.4, both further than an atom need be)
    const p = peptide("AAAAkAAAAAAAN");
    const { input, out } = laid(p.smiles);
    const mol = perceive(input);
    const long = longSideChains(mol, p.main, () => false);
    const tip = p.at[4] + 23;
    const [cb, n] = [p.at[12] + 2, p.at[12] + 3];
    const drop = (off: number) => {
      const pos: Grown = new Map(out.x.map((x, i) => [i, { x, y: out.y[i] }]));
      pos.set(n, { x: out.x[tip] + off, y: out.y[tip] });
      pos.set(cb, { x: out.x[tip] + off + 1, y: out.y[tip] });
      const still = (atoms: readonly number[]) => atoms.includes(n);
      expect(longSideChainsLaid(mol, p.main, long, pos, still)).toHaveLength(1);
      return out.y[p.at[4] + 1] - pos.get(tip)!.y;
    };
    const clear = drop(1.6);
    expect(clear).toBeCloseTo(out.y[p.at[4] + 1] - out.y[tip], 6);
    expect(drop(1.4)).toBeCloseTo(clear + 3, 6);
  });
});
