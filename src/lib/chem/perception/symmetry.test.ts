import { describe, expect, it } from "vitest";
import { canonicalRanks, canonicalWritten, classesWritten, symmetryClasses, symmetryOrbits, type SymmetryInput } from "./symmetry";
import { symmetryOrbits as aromaticOrbits } from "../identity";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { shuffled, tiedCages } from "../../layout/testdata/shuffled";
import { cagesOnTwoSilicons } from "../testdata/likeArms";

// What perception/symmetry's header promises a caller, by known answers (the chemistry check's, measured on the code as it stood before the move):
// orbit sizes of the carbons, as drawn; classes coarser only in rare cages; the canonical text one for one structure and another for
// any other. Orbits are the homotopic sets: a map that turns every centre (a reflection) is none.

/** The sizes of the orbits (or classes) the carbons fall into, smallest first. */
function sizes(g: SymmetryInput, of: readonly number[]): number[] {
  const count = new Map<number, number>();
  g.atoms.forEach((a, i) => a.el === "C" && count.set(of[i], (count.get(of[i]) ?? 0) + 1));
  return [...count.values()].sort((p, q) => p - q);
}
const orbits = (smiles: string) => {
  const g = fromSmiles(smiles);
  const found = symmetryOrbits(g);
  expect(found.complete, smiles).toBe(true);
  return sizes(g, found.orbit);
};
const classes = (smiles: string) => {
  const g = fromSmiles(smiles);
  return sizes(g, symmetryClasses(g));
};
const text = (smiles: string) => {
  const w = canonicalWritten(fromSmiles(smiles));
  expect(w.complete, smiles).toBe(true);
  return w.text;
};

const TARTARIC = "OC(=O)[C@H](O)[C@@H](O)C(=O)O";
// (written backwards, a centre's neighbours come in an order one swap from its own: both centres written one way is both the other -
//  the mirror image is the same compound)
const MESO_TARTARIC = "OC(=O)[C@H](O)[C@H](O)C(=O)O";
const MESO_DIOL = "C[C@H](O)C[C@H](O)C";
const DIMETHYL = ["C[C@H]1CC[C@@H](C)CC1", "C[C@H]1CC[C@H](C)CC1"];

describe("symmetry: what the refinement tells, written with no search (`classesWritten`)", () => {
  const said = (g: SymmetryInput) => JSON.stringify(classesWritten(g));

  it("is the same for every order of the atoms", () => {
    for (const smiles of [TARTARIC, "C[C@H]1CC[C@@H](C)CC1", "F/C=C/C[C@H](O)Br", "C12C3C4C1C5C2C3C45"]) {
      const g = fromSmiles(smiles);
      expect([smiles, new Set([g, ...[1, 7919, 104729].map((seed) => shuffled(g, seed))].map(said)).size]).toEqual([smiles, 1]);
    }
  });

  it("tells mirror images apart, cis from trans on a double bond and across a ring, a cage from another whose atoms are all alike to it", () => {
    const pairs = [["F[C@H](Cl)Br", "F[C@@H](Cl)Br"], ["F/C=C/F", "F/C=C\\F"], DIMETHYL, [TARTARIC, MESO_TARTARIC], ["C12C3C4C1C5C2C3C45", "C12C3C1C4C2C5C3C45"]];
    for (const [one, other] of pairs) expect([one, said(fromSmiles(one)) === said(fromSmiles(other))]).toEqual([one, false]);
    // (across a ring by the texts with each atom taken for one of its own alone: neither centre's two ways round the ring are told apart else)
    const [cis, trans] = DIMETHYL.map((s) => classesWritten(fromSmiles(s)));
    expect(cis.whole).toBe(trans.whole);
  });
});

describe("symmetry: an atom alike told by its first order, whichever steps the search has (`alikeByFirst`)", () => {
  const SEEDS = [1, 7919, 104729, 1299709];
  const SOME = ["C1=CC=CC=C1", "C12C3C4C1C5C2C3C45", "C12C3C4C3C2C5C4C51", "CC(C)(C)C", TARTARIC, MESO_TARTARIC, "C1CCC2(CC1)CCCCC2", "CC(C)(C)C1=CC=C(C=C1)C(C)(C)C", "P(C1=CC=CC=C1)(C1=CC=CC=C1)C1=CC=CC=C1", "FC(F)(F)C(O)C(F)(F)F"];

  it("finds the order a whole search finds, the text and the orbits with it", () => {
    for (const smiles of SOME) {
      for (const g of [fromSmiles(smiles), ...SEEDS.map((seed) => shuffled(fromSmiles(smiles), seed))]) {
        const quick: SymmetryInput = { ...g, alikeByFirst: true };
        const [whole, short] = [symmetryOrbits(g), symmetryOrbits(quick)];
        expect([smiles, whole.complete, short.complete]).toEqual([smiles, true, true]);
        expect([smiles, canonicalRanks(quick), short.orbit]).toEqual([smiles, canonicalRanks(g), whole.orbit]);
      }
    }
  });

  it("finishes for four CF3 on one carbon, and writes one text for every order of the atoms", () => {
    const g = fromSmiles("FC(F)(F)C(C(F)(F)F)(C(F)(F)F)C(F)(F)F");
    const texts = [g, ...SEEDS.map((seed) => shuffled(g, seed))].flatMap((x) => [canonicalWritten(x), canonicalWritten({ ...x, alikeByFirst: true })]);
    expect(texts.map((t) => t.complete)).toEqual(texts.map(() => true));
    expect(new Set(texts.map((t) => t.text)).size).toBe(1);
  });

  it("finds in a drawing of several parts what the search part by part finds: two alike beside another, one text for every order of the atoms", () => {
    const one = "FC(F)(F)C(C(F)(F)F)(C(F)(F)F)C(F)(F)F";
    const g = fromSmiles([one, "CCO", one].join("."));
    const drawings = [g, ...SEEDS.map((seed) => shuffled(g, seed))];
    const texts = [...drawings, ...drawings.map((x): SymmetryInput => ({ ...x, alikeByFirst: true }))].map((x) => canonicalWritten(x));
    expect(texts.map((t) => t.complete)).toEqual(texts.map(() => true));
    expect(new Set(texts.map((t) => t.text)).size).toBe(1);
    // (the two alike are one orbit atom for atom: their middle carbons, and none of ethanol's with them)
    const { orbit, complete } = symmetryOrbits({ ...g, alikeByFirst: true });
    expect([complete, orbit]).toEqual([true, symmetryOrbits(g).orbit]);
    const middle = g.atoms.flatMap((a, i) => (a.el === "C" && g.bonds.filter((b) => b.a === i || b.b === i).length === 4 && g.bonds.every((b) => (b.a !== i && b.b !== i) || g.atoms[b.a === i ? b.b : b.a].el === "C") ? [i] : []));
    expect(middle).toHaveLength(2);
    expect(orbit.filter((o) => o === orbit[middle[0]])).toHaveLength(2);
    expect(orbit[middle[1]]).toBe(orbit[middle[0]]);
  });
});

describe("symmetry: orbits as drawn", () => {
  it("benzene, a Kekule structure: one orbit of six; cubane: one of eight", () => {
    expect(orbits("C1=CC=CC=C1")).toEqual([6]);
    expect(orbits("C12C3C4C1C5C2C3C45")).toEqual([8]);
  });

  it("cuneane: orbits 2, 2, 4, its classes coarser - one of eight (the tied cage)", () => {
    expect(tiedCages.map((c) => c.name)).toContain("cuneane");
    expect(orbits("C12C3C4C3C2C5C4C51")).toEqual([2, 2, 4]);
    expect(classes("C12C3C4C3C2C5C4C51")).toEqual([8]);
  });

  it("toluene, a Kekule structure, as drawn: seven orbits of one; of its aromatic form (identity's): ipso, ortho x2, meta x2, para, methyl", () => {
    expect(orbits("CC1=CC=CC=C1")).toEqual([1, 1, 1, 1, 1, 1, 1]);
    const g = fromSmiles("CC1=CC=CC=C1");
    expect(sizes(g, aromaticOrbits(g).orbit)).toEqual([1, 1, 1, 2, 2]);
  });

  it("tartaric acid: the chiral acid's two centres one orbit; meso-tartaric acid's apart - a reflection is no map here", () => {
    expect(orbits(TARTARIC)).toEqual([2, 2]);
    expect(orbits(MESO_TARTARIC)).toEqual([1, 1, 1, 1]);
    expect(orbits(MESO_DIOL)).toEqual([1, 1, 1, 1, 1]);
  });

  it("cis- and trans-1,4-dimethylcyclohexane: orbits 2, 2, 2, 2 each - the ring's CH2 either side of the mirror plane apart; classes 2, 2, 4", () => {
    for (const s of DIMETHYL) {
      expect(orbits(s), s).toEqual([2, 2, 2, 2]);
      expect(classes(s), s).toEqual([2, 2, 4]);
    }
  });

  it("(S)-3-methylbutan-2-ol: 1, 1, 1, 2 - the isopropyl's two methyls together, though diastereotopic", () => {
    expect(orbits("C[C@H](O)C(C)C")).toEqual([1, 1, 1, 2]);
  });
});

describe("symmetry: the canonical text", () => {
  it("tells apart cis- and trans-1,4-dimethylcyclohexane, (R)- and (S)-alanine, meso and chiral tartaric acid and its two hands, (E)- and (Z)-but-2-ene", () => {
    expect(text(DIMETHYL[0])).not.toBe(text(DIMETHYL[1]));
    expect(text("C[C@H](N)C(=O)O")).not.toBe(text("C[C@@H](N)C(=O)O"));
    expect(text(MESO_TARTARIC)).not.toBe(text(TARTARIC));
    expect(text(TARTARIC)).not.toBe(text("OC(=O)[C@@H](O)[C@H](O)C(=O)O"));
    expect(text("C/C=C/C")).not.toBe(text("C/C=C\\C"));
  });

  it("writes one structure one way: meso-tartaric acid with both centres one way and both the other; each dimethylcyclohexane both ways and in any atom order", () => {
    expect(text(MESO_TARTARIC)).toBe(text("OC(=O)[C@@H](O)[C@@H](O)C(=O)O"));
    for (const s of DIMETHYL) {
      const own = text(s);
      expect(text(s.replace(/@@/g, "!").replace(/@/g, "@@").replace(/!/g, "@")), s).toBe(own);
      for (const seed of [1, 7919, 104729]) expect(canonicalWritten(shuffled(fromSmiles(s), seed)).text, `${s} seed ${seed}`).toBe(own);
    }
  });

  it("writes a double bond one way whichever neighbour each end's cis or trans was given against: (E)-3-methylpent-2-ene", () => {
    const g = fromSmiles("C/C=C(/C)CC");
    const k = g.bonds.findIndex((b) => b.stereo);
    const b = g.bonds[k];
    const [p, q] = b.stereo!.refs;
    const other = g.bonds.flatMap((x) => (x.a === b.b && x.b !== b.a ? [x.b] : x.b === b.b && x.a !== b.a ? [x.a] : [])).find((m) => m !== q)!;
    const given = (refs: [number, number], cis: boolean): SymmetryInput => ({ ...g, bonds: g.bonds.map((x, i) => (i === k ? { ...x, stereo: { refs, cis } } : x)) });
    const own = canonicalWritten(given([p, q], b.stereo!.cis)).text;
    expect(canonicalWritten(given([p, other], !b.stereo!.cis)).text).toBe(own);
    expect(canonicalWritten(given([p, q], !b.stereo!.cis)).text).not.toBe(own);
  });

  it("ranks and writes a double bond one way with its atoms listed the other way round, its refs as they were: beta-carotene", () => {
    // (each ref is found by the end it is bonded to, not by its place in the refs; read by place, two of beta-carotene's bonds
    //  turned so rank its atoms otherwise)
    const g = fromSmiles("CC1=C(C(CCC1)(C)C)/C=C/C(=C/C=C/C(=C/C=C/C=C(/C=C/C=C(/C=C/C2=C(CCCC2(C)C)C)\\C)\\C)/C)/C");
    g.bonds.forEach((b, k) => {
      if (!b.stereo) return;
      const turned: SymmetryInput = { ...g, bonds: g.bonds.map((x, j) => (j === k ? { ...x, a: x.b, b: x.a } : x)) };
      expect(canonicalRanks(turned), `bond ${k}`).toEqual(canonicalRanks(g));
      expect(canonicalWritten(turned).text, `bond ${k}`).toBe(canonicalWritten(g).text);
    });
  });

  it("writes a double bond with an end of two alike groups one way, given cis or trans: 2-methylbut-2-ene has no configuration to write", () => {
    const g = fromSmiles("CC=C(C)C");
    const k = g.bonds.findIndex((b) => b.order === 2);
    const b = g.bonds[k];
    const [ref1] = g.bonds.flatMap((x) => (x !== b && (x.a === b.a || x.b === b.a) ? [x.a === b.a ? x.b : x.a] : []));
    const [ref2] = g.bonds.flatMap((x) => (x !== b && (x.a === b.b || x.b === b.b) ? [x.a === b.b ? x.b : x.a] : []));
    const given = (cis: boolean): SymmetryInput => ({ ...g, bonds: g.bonds.map((x, i) => (i === k ? { ...x, stereo: { refs: [ref1, ref2] as [number, number], cis } } : x)) });
    expect(canonicalWritten(given(true)).text).toBe(canonicalWritten(given(false)).text);
  });
});

describe("symmetry: a double bond with an end of two alike groups", () => {
  it("parts no classes, given cis or trans: 2,7-dimethylocta-2,6-diene's two halves alike, one given cis and the other trans", () => {
    const g = fromSmiles("CC(C)=CCCC=C(C)C");
    const ends = (b: (typeof g.bonds)[number]) =>
      [b.a, b.b].map((e) => g.bonds.flatMap((x) => (x !== b && (x.a === e || x.b === e) ? [x.a === e ? x.b : x.a] : []))[0]) as [number, number];
    let n = 0;
    const set: SymmetryInput = { ...g, bonds: g.bonds.map((b) => (b.order === 2 ? { ...b, stereo: { refs: ends(b), cis: n++ === 0 } } : b)) };
    expect(n).toBe(2);
    expect(symmetryClasses(set)).toEqual(symmetryClasses(g));
    expect(sizes(set, symmetryClasses(set))).toEqual([2, 2, 2, 4]);
  });
});

describe("symmetry: a search that runs out of steps", () => {
  it("says so - seven cages each of whose alike atoms are of three kinds, all on two silicons - and its orbits are still never joined across classes", () => {
    const g = cagesOnTwoSilicons();
    expect(canonicalWritten(g).complete).toBe(false);
    const found = symmetryOrbits(g);
    expect(found.complete).toBe(false);
    const cls = symmetryClasses(g);
    for (let a = 0; a < g.atoms.length; a++) for (let b = 0; b < g.atoms.length; b++) if (found.orbit[a] === found.orbit[b]) expect(cls[a]).toBe(cls[b]);
  });
});

describe("a double bond's cis or trans, as the canonical text writes it", () => {
  // (3-methylpent-2-ene: C1 0 - C2 1 = C3 2, C3's methyl 3 and ethyl 4-5. The text says "c" where the ends' lower-ranked other
  //  neighbours - C1, and the ethyl's CH2 before the methyl (two H before three) - are cis, "t" where trans, whichever
  //  neighbour each end was given against: an end of one other neighbour (C2's) is set against it, one of two by which of the
  //  two its reference is)
  const g = fromSmiles("CC=C(C)CC");
  const given = (ref: number, cis: boolean): SymmetryInput => ({ ...g, bonds: g.bonds.map((b, k) => (k === 1 ? { ...b, stereo: { refs: [0, ref] as [number, number], cis } } : b)) });
  const letter = (h: SymmetryInput) => canonicalWritten(h).text.match(/:2:([ct])/)?.[1];

  it("writes C1 and the ethyl cis as c, and trans as t", () => {
    expect(letter(given(4, true))).toBe("c");
    expect(letter(given(4, false))).toBe("t");
  });

  it("writes the same configuration given against the methyl the same way: the ethyl cis to C1 is the methyl trans to it", () => {
    expect(letter(given(3, false))).toBe("c");
    expect(letter(given(3, true))).toBe("t");
  });
});
