import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import type { Grown } from "./assemble";
import { esterOnLeft, lactoneBreaches, lactonesCounterclockwise, lactonesIn, lactonesLaid, lactonesLow, numberedCounterclockwise, type LaidLactone } from "./lactoneFrame";
import { perceive } from "./perceive";
import { fromSmiles } from "./testdata/fromSmiles";
import { shuffled } from "./testdata/shuffled";

// A macrolide laid by its lactone (./lactoneFrame): which rings are laid so and from which ester, worked out by hand from the SMILES;
// where an ester lies and which way a numbering runs, on rings placed by hand. The page's y runs up; bond length 1. The drawings the
// engine makes are asserted in ./classesTodayRings.test.ts.

const root = fileURLToPath(new URL("../../../", import.meta.url));
const bench = ["molecules.json", "heldout.json"].flatMap((f) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string }[]);
const smilesOf = (name: string) => bench.find((m) => m.name === name)!.smiles!;

/** The macrolides of a structure laid by their lactone, each as [C-1, the ring O, C-2, the ring's size]. */
const laidIn = (smiles: string) => {
  const mol = perceive(fromSmiles(smiles));
  return lactonesIn(mol, mol.pieces[0]).map((l) => [l.carbonyl, l.oxygen, l.numbered[1], l.numbered.length]);
};

/** A regular ring of `n` atoms, 0 to n - 1 counterclockwise from the angle `from` (degrees), bond 1, its middle at the origin. */
function ring(n: number, from: number): Grown {
  const r = 1 / (2 * Math.sin(Math.PI / n));
  return new Map(Array.from({ length: n }, (_, i) => [i, { x: r * Math.cos(((from + (360 * i) / n) * Math.PI) / 180), y: r * Math.sin(((from + (360 * i) / n) * Math.PI) / 180) }]));
}

/** A ring of twelve's lactone: C-1 atom 0, numbered 0, 1, 2 ... 11 (`up` true) or 0, 11, 10 ... 1, its O the last. */
const twelve = (up: boolean): LaidLactone => {
  const numbered = Array.from({ length: 12 }, (_, i) => (up ? i : (12 - i) % 12));
  return { numbered, carbonyl: 0, oxygen: numbered[11] };
};

describe("the macrolides laid by their lactone, and the ester each is numbered from", () => {
  it("erythromycin and sirolimus (an amide in its ring as well): their one lactone", () => {
    expect(laidIn(smilesOf("Erythromycin"))).toEqual([[15, 17, 14, 14]]);
    expect(laidIn(smilesOf("Sirolimus"))).toEqual([[28, 27, 30, 29]]);
  }, measured(4500));

  it("not a ring that is a cyclic peptide's, a depsipeptide's with esters in it too: valinomycin, enniatin B, actinomycin D", () => {
    for (const name of ["Valinomycin", "Enniatin B", "Actinomycin D"]) expect(laidIn(smilesOf(name)), name).toEqual([]);
  }, measured(4500));

  it("not a ring that carries rings joined to one another, fused or spiro: ivermectin, avermectin B1a, halichondrin B", () => {
    for (const name of ["Ivermectin", "Avermectin B1a", "Halichondrin B"]) expect(laidIn(smilesOf(name)), name).toEqual([]);
  }, measured(4500));

  it("a ring of eleven is no macrolide's here; one fused to single rings is", () => {
    expect(laidIn("O=C1CCCCCCCCCO1")).toEqual([]);
    // (zearalenone's benzene, brefeldin A's cyclopentane, each a single ring on the big one)
    expect(laidIn(smilesOf("Zearalenone"))).toEqual([[20, 22, 13, 14]]);
    expect(laidIn(smilesOf("Brefeldin A"))).toEqual([[15, 17, 14, 13]]);
  }, measured(4500));

  it("a macrodiolide is numbered from the ester its name numbers from, or where the locants number neither so, from the first by the canonical ranks: in any order of its atoms", () => {
    // O=C1CCCCCOC(=O)CCCCCCCO1, 1,8-dioxacyclohexadecane-2,9-dione: two esters, five and seven CH2 on from each carbonyl carbon to the
    // other ring O - the name numbering from the first, the other ring O its 8, sixth on from C-1: told apart by where that O falls
    const smiles = "O=C1CCCCCOC(=O)CCCCCCCO1";
    const otherO = (input: ReturnType<typeof fromSmiles>) => {
      const mol = perceive(input);
      const [l] = lactonesIn(mol, mol.pieces[0]);
      return l.numbered.findIndex((a, i) => i > 0 && i < l.numbered.length - 1 && mol.el[a] === "O");
    };
    expect(otherO(fromSmiles(smiles))).toBe(6);
    for (let seed = 1; seed <= 8; seed++) expect(otherO(shuffled(fromSmiles(smiles), seed)), `seed ${seed}`).toBe(6);
    // (7-ethyl-14-methyl-1,8-dioxacyclotetradecane-2,9-dione, no centre given: the locants number neither ester from its ring O to its
    // carbonyl carbon here, and the ester is taken first by the canonical ranks - told apart by the group beside its ring O, an ethyl's
    // CH2 with two heavy neighbours or a methyl with one: the same in any order of the atoms)
    const unnamed = "CCC1CCCCC(=O)OC(C)CCCCC(=O)O1";
    const beside = (input: ReturnType<typeof fromSmiles>) => {
      const mol = perceive(input);
      const [l] = lactonesIn(mol, mol.pieces[0]);
      const ring = new Set(l.numbered);
      const next = l.numbered[l.numbered.length - 2];
      return mol.neighbours[mol.neighbours[next].find((a) => !ring.has(a))!].length;
    };
    const once = beside(fromSmiles(unnamed));
    for (let seed = 1; seed <= 8; seed++) expect(beside(shuffled(fromSmiles(unnamed), seed)), `seed ${seed}`).toBe(once);
  });
});

describe("where the ester lies and which way the numbering runs", () => {
  it("C-1 and the ring O both left of the middle by a quarter of a bond: on the left, at the upper or the lower left alike", () => {
    // (a ring of twelve, atom i at from + 30i degrees, C-1 its atom 0. From 165, numbered up: C-1 at 165, its O (11) at 135 - the upper
    // left; numbered down, its O (1) at 195 - left too. From 240, numbered down: the O at 270, under the middle - not on the left;
    // numbered up, its O at 210, both are - the lower left. From 15: the right)
    const at = (from: number) => (a: number) => ring(12, from).get(a)!;
    expect(esterOnLeft(twelve(true), at(165))).toBe(true);
    expect(esterOnLeft(twelve(false), at(165))).toBe(true);
    expect(esterOnLeft(twelve(true), at(240))).toBe(true);
    expect(esterOnLeft(twelve(false), at(240))).toBe(false);
    expect(esterOnLeft(twelve(true), at(15))).toBe(false);
    // (the bond length taken as given: the same ring at twice the size, still on the left by the same quarter of a bond)
    const twice = (a: number) => ({ x: 2 * ring(12, 165).get(a)!.x, y: 2 * ring(12, 165).get(a)!.y });
    expect(esterOnLeft(twelve(true), twice, 2)).toBe(true);
  });

  it("numbered up round a ring placed counterclockwise runs counterclockwise; numbered down, clockwise; mirrored top to bottom, the other way", () => {
    expect(numberedCounterclockwise(twelve(true), (a) => ring(12, 0).get(a)!)).toBe(true);
    expect(numberedCounterclockwise(twelve(false), (a) => ring(12, 0).get(a)!)).toBe(false);
    const over = (a: number) => ({ x: ring(12, 0).get(a)!.x, y: -ring(12, 0).get(a)!.y });
    expect(numberedCounterclockwise(twelve(true), over)).toBe(false);
  });

  it("the rings that run counterclockwise counted, each by its own numbering", () => {
    const pos = ring(12, 165);
    expect(lactonesCounterclockwise([twelve(true)], pos)).toBe(1);
    expect(lactonesCounterclockwise([twelve(false)], pos)).toBe(0);
    expect(lactonesCounterclockwise([twelve(true), twelve(false), twelve(true)], pos)).toBe(2);
    expect(lactonesCounterclockwise([], pos)).toBe(0);
  });

  it("how low the esters lie: two where C-1 and the ring O are both below the middle, one more where the C=O points left there, not down", () => {
    // (numbered down, C-1 at `from` and its ring O, atom 1, 30 degrees on: at 190 and 220 both below, the C=O - straight out from C-1 -
    // near level; at 225 and 255 both below, it points down as much as left; at 165 and 195 C-1 is above, at 150 and 180 both)
    const low = (from: number) => lactonesLow([twelve(false)], (a) => ring(12, from).get(a)!);
    expect([190, 225, 165, 150, 15].map(low)).toEqual([3, 2, 0, 0, 0]);
    // (each ring by its own ester: the second's ring O, numbered up, at 160, above)
    expect(lactonesLow([twelve(false), twelve(false)], (a) => ring(12, 190).get(a)!)).toBe(6);
    expect(lactonesLow([twelve(false), twelve(true)], (a) => ring(12, 190).get(a)!)).toBe(3);
    expect(lactonesLow([], (a) => ring(12, 190).get(a)!)).toBe(0);
  });

  it("the breaches counted, and of drawings those with the fewest kept in their order - all of them where they are alike", () => {
    // (atom 0 at 165 degrees numbered up: on the left; at 15, on the right; numbered down at 15, its O at 45 - on the right too)
    const left = ring(12, 165);
    const right = ring(12, 15);
    const up = [twelve(true)];
    expect(lactoneBreaches(up, left)).toBe(0);
    expect(lactoneBreaches(up, right)).toBe(1);
    expect(lactoneBreaches([twelve(true), twelve(false)], right)).toBe(2);
    const drawings = [{ pos: right, k: 0 }, { pos: left, k: 1 }, { pos: right, k: 2 }, { pos: left, k: 3 }];
    expect(lactonesLaid(up, drawings).map((d) => d.k)).toEqual([1, 3]);
    expect(lactonesLaid(up, [drawings[0], drawings[2]]).map((d) => d.k)).toEqual([0, 2]);
    expect(lactonesLaid([], drawings)).toBe(drawings);
  });
});
