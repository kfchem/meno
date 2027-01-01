/** The main chain of an open carbon skeleton and the branch points it runs on through (./mainChain): known answers by the compounds' names. */
import { describe, expect, it } from "vitest";
import { hungFrom, mainChains, chainAtBranches } from "./mainChain";
import { smallestRings } from "./rings";
import { fromSmiles } from "./testdata/fromSmiles";

function read(smiles: string) {
  const g = fromSmiles(smiles);
  const neighbours: number[][] = g.atoms.map(() => []);
  const doubles = new Set<string>();
  for (const { a, b, order } of g.bonds) {
    neighbours[a].push(b);
    neighbours[b].push(a);
    if (order === 2) doubles.add(`${a},${b}`).add(`${b},${a}`);
  }
  const rings = smallestRings(g.atoms.length, g.bonds.map(({ a, b }) => [a, b] as const));
  const chains = mainChains({
    neighbours,
    carbon: (a) => g.atoms[a].el === "C",
    inRing: new Set(rings.flat()),
    rings,
    ringsAt: (a) => rings.filter((r) => r.includes(a)).length,
    double: (a, b) => doubles.has(`${a},${b}`),
  });
  // (each chain from its lower-numbered end, as the SMILES writes it)
  const longest = chains.map((c) => (c[0] < c[c.length - 1] ? c : [...c].reverse())).sort((p, q) => q.length - p.length);
  return { neighbours, longest, through: [...chainAtBranches(neighbours, chains).keys()].sort((p, q) => p - q) };
}

describe("the main chain of an open carbon skeleton", () => {
  it("runs from the methyl to the acid's carbon past a branch, whichever is written first", () => {
    // 5-methylnonanoic acid: C9 to C6 are 0 to 3, C5 4 with its methyl 5, C4 to C1 6 to 9
    const { longest, through } = read("CCCCC(C)CCCC(=O)O");
    expect(longest[0]).toEqual([0, 1, 2, 3, 4, 6, 7, 8, 9]);
    expect(through).toEqual([4]);
  });

  it("ends at the CH its two last methyls hang on, as good as each other: phytanic acid, 3,7,11,15-tetramethylhexadecanoic acid", () => {
    const { longest, through } = read("CC(C)CCCC(C)CCCC(C)CCCC(C)CC(=O)O");
    expect(longest[0]).toEqual([1, 3, 4, 5, 6, 8, 9, 10, 11, 13, 14, 15, 16, 18, 19]);
    expect(through).toEqual([6, 11, 16]);
  });

  it("is none where three chains as long meet at one carbon, and none on a ring", () => {
    expect(read("CCCCCCC(CCCCCC)CCCCCC").longest).toEqual([]);
    expect(read("CCCCCCC(O)(CCCCCC)CCCCCC").through).toEqual([]);
    expect(read("C1CCCCCCC1").longest).toEqual([]);
  });

  it("runs on through a cyclopropane on it, but not among double bonds, nor through a ring that is more", () => {
    // 7,8-methylenehexadecane as CCCCCC-C1-C(1)-CCCCCCCC: the ring's CH2 is atom 7
    const { longest, through } = read("CCCCCCC1CC1CCCCCCCC");
    expect(longest[0]).toEqual([0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    expect(through).toEqual([6, 8]);
    expect(read("CCCCC=CCC1CC1CCCCCCCC").longest[0]).toHaveLength(8);
    expect(read("CCCCCCC1CCC1CCCCCCCC").longest[0]).toHaveLength(8);
  });

  it("runs on past what is no more than the chain on its shorter side, and stops at more", () => {
    // a ceramide's sphingosine: its CH-NH, two chain atoms from its end with the other chain on the N, stops it; its CH-OH does not
    const ceramide = read("CCCCCCCCCC(=O)NC(CO)C(O)C=CCCCCCCCC");
    expect(ceramide.through).toEqual([15]);
    // an ethyl on the third carbon from the end, a propyl there
    expect(read("CCC(CC)CCCCCCCC").through).toEqual([]);
    expect(read("CCCC(CC)CCCCCCCC").through).toEqual([3]);
    // a chain of nine on the middle of one of nine
    expect(read("CCCCC(OCCCCCCCC)CCCC").through).toEqual([]);
  });

  it("counts what hangs from it without the chain itself, round a small ring too", () => {
    const { neighbours, longest } = read("CCCCCCC1CC1CCCCCCCC");
    expect(hungFrom(neighbours, new Set(longest[0]), 7)).toEqual([7]);
  });
});
