import { describe, expect, it } from "vitest";
import { flip, flippable, sidesOf, type Grown } from "./assemble";
import { layout2D } from "./engine";
import { fattyChainsTurned, fattyLinksIn } from "./fattyChains";
import { perceive } from "./perceive";
import { fromSmiles } from "./testdata/fromSmiles";

// A fatty acyl's chain turned as a whole where it joins the rest (./fattyChains): which bonds are its links, worked out by hand from
// the SMILES, and the way round of them kept, on a measure set up so that only two of them turned together read best. The drawings the
// engine makes are asserted in ./classesTodayChains.test.ts.

/** A structure's links, for every bond that may be flipped. */
const linksOf = (smiles: string) => {
  const mol = perceive(fromSmiles(smiles));
  return fattyLinksIn(mol, mol.pieces[0], flippable(mol, sidesOf(mol)));
};

describe("a fatty acyl's links", () => {
  it("on an ester and on an amide: the bond to its O or N, that atom's bond to the carbonyl carbon, and the carbonyl carbon's bond to the chain", () => {
    // (cyclohexyl octanoate, CCCCCCCC(=O)OC1CCCCC1: 7 the carbonyl carbon, 6 the chain's next carbon, 9 the O, 10 the ring's carbon;
    //  N-cyclohexyloctanamide so, its N 9; cyclohexyl butanoate, CCCC(=O)OC1CCCCC1: 3 the carbonyl carbon, 5 the O, 6 the ring's carbon)
    expect(linksOf("CCCCCCCC(=O)OC1CCCCC1")).toEqual([
      [
        [10, 9],
        [9, 7],
        [7, 6],
      ],
    ]);
    expect(linksOf("CCCCCCCC(=O)NC1CCCCC1")).toEqual([
      [
        [10, 9],
        [9, 7],
        [7, 6],
      ],
    ]);
    expect(linksOf("CCCC(=O)OC1CCCCC1")).toEqual([
      [
        [6, 5],
        [5, 3],
        [3, 2],
      ],
    ]);
  });

  it("none for an acyl that is no fatty acyl's - a propanoyl, an acetyl, a branched chain, a ketone, a ring's - nor for one on no ester or amide: an acid, a thioester", () => {
    for (const smiles of ["CCC(=O)OC1CCCCC1", "CC(=O)OC1CCCCC1", "CC(C)CCCC(=O)OC1CCCCC1", "CCCCCCCC(=O)C1CCCCC1", "C1CCCCCCC(=O)OCCCC1", "CCCCCCCC(=O)O", "CCCCCCCC(=O)SC1CCCCC1"]) {
      expect(linksOf(smiles), smiles).toEqual([]);
    }
  });

  it("only those the search may flip, and only on the piece asked", () => {
    const mol = perceive(fromSmiles("CCCCCCCC(=O)OC1CCCCC1"));
    const flips = flippable(mol, sidesOf(mol)).filter(([a, b]) => !(Math.min(a, b) === 9 && Math.max(a, b) === 10));
    expect(fattyLinksIn(mol, mol.pieces[0], flips)).toEqual([
      [
        [9, 7],
        [7, 6],
      ],
    ]);
    expect(fattyLinksIn(mol, [10, 11, 12, 13, 14, 15], flippable(mol, sidesOf(mol)))).toEqual([]);
  });
});

describe("a fatty acyl's chain turned at its links", () => {
  const mol = perceive(fromSmiles("CCCCCCCC(=O)OC1CCCCC1"));
  const sides = sidesOf(mol);
  const links = fattyLinksIn(mol, mol.pieces[0], flippable(mol, sides));
  const laid = layout2D(mol.input);
  const start: Grown = new Map(laid.x.map((x, a) => [a, { x, y: laid.y[a] }]));
  const flipped = (bonds: number[]) => {
    const pos = new Map(start);
    for (const k of bonds) flip(mol, pos, ...links[0][k], sides);
    return pos;
  };
  // (a measure that reads best where the chain's end, atom 0, lies nearest the ring's atom 12: measured between the two, as a flip
  //  mirrors whichever side of its bond is the smaller - here the ring's, for the bonds to the O)
  const measure = (pos: Grown) => Math.hypot(pos.get(0)!.x - pos.get(12)!.x, pos.get(0)!.y - pos.get(12)!.y);
  const every = [[], [0], [1], [2], [0, 1], [0, 2], [1, 2], [0, 1, 2]].map((set) => measure(flipped(set)));

  it("every way round of the links tried together, the best kept: here two turned together, where each alone reads worse", () => {
    const turned = fattyChainsTurned(mol, start, measure(start), links, sides, measure);
    expect(turned.score).toBeCloseTo(Math.min(...every), 9);
    expect(measure(turned.pos)).toBeCloseTo(turned.score, 9);
    // (as this drawing lies: the O's bond to the carbonyl carbon and the carbonyl carbon's to the chain, together)
    expect(turned.score).toBeCloseTo(every[6], 9);
    for (const one of [1, 2, 3]) expect(every[one]).toBeGreaterThan(turned.score + 1);
  });

  it("the drawing as it was where no way round reads better", () => {
    const turned = fattyChainsTurned(mol, start, 0, links, sides, () => 0);
    expect(turned.pos).toBe(start);
    expect(turned.score).toBe(0);
  });
});
