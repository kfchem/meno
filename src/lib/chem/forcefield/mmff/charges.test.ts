/** MMFF94's charges: worked by hand from the field's tables, and as its papers print them (T. A. Halgren, J. Comput. Chem. 1996, 17, 520 and 616). */
import { describe, expect, it } from "vitest";
import { bondClass, mmffCharges, sharedFormal } from "./charges";
import { moleculeOf, reordered } from "./molecules.fixtures";
import { mmffTypes, type Typed } from "./types";

const typed = (smiles: string): Typed => {
  const t = mmffTypes(moleculeOf(smiles));
  if ("refused" in t) throw new Error(t.refused.join(" "));
  return t;
};
/** The charges of the first atoms, as many as `expected`. */
const charges = (smiles: string, expected: readonly number[]) => {
  const { charges: q } = mmffCharges(typed(smiles));
  expected.forEach((e, i) => expect(q[i], `${smiles} atom ${i}`).toBeCloseTo(e, 5));
};
const formal = (smiles: string, atoms: number) => sharedFormal(typed(smiles)).slice(0, atoms);

describe("charges worked by hand", () => {
  it("has none on a hydrocarbon's atoms, and a benzene hydrogen's 0.15", () => {
    charges("C", [0, 0, 0, 0, 0]);
    charges("c1ccccc1", [...Array(6).fill(-0.15), ...Array(6).fill(0.15)]);
  });
  it("adds what each bond gives: water, ethanol, methylammonium", () => {
    charges("O", [-0.86, 0.43, 0.43]);
    // (C-O 0.28, O-H 0.40)
    charges("CCO", [0, 0.28, -0.68, 0, 0, 0, 0, 0, 0.4]);
    // (+1 on the nitrogen, less 0.503 to the carbon and 0.45 to each hydrogen)
    charges("C[NH3+]", [0.503, -0.853, 0, 0, 0, 0.45, 0.45, 0.45]);
  });
  it("shares acetate's charge between its oxygens, and gives the carbon half of it", () => {
    // (each oxygen -1/2, a half of that kept, and -0.65 by its bond; the carbon -1/4 twice, 0.65 twice and 0.106)
    charges("CC(=O)[O-]", [-0.106, 0.906, -0.9, -0.9, 0, 0, 0]);
  });
  it("takes a bond that no table lists by the rule for it, and says which", () => {
    // (hydroxide: -1, a half of it given on; the parts of its two types -0.456 and 0.157)
    charges("[OH-]", [-0.5 - 0.613, -0.5 + 0.613]);
    expect(mmffCharges(typed("[OH-]")).byRule).toEqual([{ a: 0, b: 1 }]);
    expect(mmffCharges(typed("CCO")).byRule).toEqual([]);
  });
});

describe("charges the papers print", () => {
  it("gives imidazole's N-H nitrogen 0.033 and its hydrogen 0.27", () => {
    const t = typed("c1cnc[nH]1");
    const { charges: q } = mmffCharges(t);
    expect(q[4]).toBeCloseTo(0.033, 3);
    expect(q[t.symbols.indexOf("HPYL")]).toBeCloseTo(0.27, 5);
  });
  it("gives a phosphate's end oxygens -3/4, -2/3, -1/2 or none, and half of it to the phosphorus", () => {
    const ACIDS: readonly (readonly [string, number, number, number])[] = [
      ["[O-]P(=O)([O-])[O-]", -0.75, -0.375, -1.5],
      ["OP(=O)([O-])[O-]", -2 / 3, -1 / 3, -1],
      ["OP(=O)(O)[O-]", -0.5, -0.25, -0.5],
      ["OP(=O)(O)O", 0, 0, 0],
    ];
    for (const [smiles, first, kept, given] of ACIDS) {
      const t = typed(smiles);
      expect(sharedFormal(t)[2], smiles).toBeCloseTo(first, 10);
      // the bonds give an end oxygen -0.7 whatever its charge
      expect(mmffCharges(t).charges[2] + 0.7, smiles).toBeCloseTo(kept, 5);
      const ends = t.symbols.flatMap((s, i) => (/^O\d?P$/.test(s) ? [i] : []));
      expect(ends.reduce((s, i) => s + sharedFormal(t)[i], 0) / 2, smiles).toBeCloseTo(given, 10);
    }
  });
});

describe("a formal charge", () => {
  it("is shared among the atoms alike but for how they are drawn", () => {
    const third = 1 / 3;
    expect(formal("CC(=S)[S-]", 4)).toEqual([0, 0, -0.5, -0.5]);
    expect(formal("CS(=O)[S-]", 4)).toEqual([0, 0, -0.5, -0.5]);
    expect(formal("CS(=O)(=O)[O-]", 5)[2]).toBeCloseTo(-third, 10);
    expect(formal("[O-][N+](=O)[O-]", 4)).toEqual([-third, 0, -third, -third]);
    expect(formal("[O-]Cl(=O)(=O)=O", 5)).toEqual([-0.25, 0, -0.25, -0.25, -0.25]);
    expect(formal("CC(N)=[NH2+]", 4)).toEqual([0, 0, 0.5, 0.5]);
    expect(formal("NC(N)=[NH2+]", 4)).toEqual([third, 0, third, third]);
    expect(formal("Nc1[nH]cc[nH+]1", 6)).toEqual([third, 0, third, 0, 0, third]);
    expect(formal("c1nn[n-]n1", 5)).toEqual([0, -0.25, -0.25, -0.25, -0.25]);
  });
  it("stays where one atom has it", () => {
    expect(formal("c1cc[nH+]cc1", 6)).toEqual([0, 0, 0, 1, 0, 0]);
    expect(formal("CC[N+]#N", 4)).toEqual([0, 0, 1, 0]);
    expect(formal("C[N+]#[C-]", 3)).toEqual([0, 0, 0]);
    expect(formal("CS(=O)(=O)[N-]C", 6)).toEqual([0, 0, 0, 0, -1, 0]);
    expect(formal("CC=N[O-]", 4)).toEqual([0, 0, 0, -1]);
    expect(formal("[Ca+2].[Cl-].[Cl-]", 3)).toEqual([2, -1, -1]);
  });
});

describe("a bond's class", () => {
  const between = (smiles: string, i: number, j: number) => {
    const t = typed(smiles);
    return bondClass(t, i, j, t.drawn.links[i].find((l) => l.to === j)!.order);
  };
  it("is 1 for a single bond between two doubles or two aromatic rings, and 0 else", () => {
    expect([between("C=CC=C", 0, 1), between("C=CC=C", 1, 2)]).toEqual([0, 1]);
    expect(between("c1ccccc1-c1ccccc1", 5, 6)).toBe(1);
    expect(between("CC(=O)N", 1, 3)).toBe(0);
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]]) expect(between("c1c[nH+]c[nH]1", i, j)).toBe(0);
  });
});

describe("the whole", () => {
  const SOME = ["CC(=O)Nc1ccc(O)cc1", "NC(=[NH2+])NCCCC([NH3+])C(=O)[O-]", "COP(=O)([O-])OP(=O)([O-])OC", "CS(=O)(=O)[N-]c1nccs1", "Nc1ncnc2c1ncn2C", "C[n+]1cc[nH]c1", "CC(=O)[S-]"];
  it("adds up to the molecule's charge", () => {
    for (const smiles of SOME) {
      const drawn = moleculeOf(smiles).atoms.reduce((s, a) => s + (a.charge ?? 0), 0);
      expect(mmffCharges(typed(smiles)).charges.reduce((s, q) => s + q, 0), smiles).toBeCloseTo(drawn, 10);
    }
  });
  it("is the same in any order of the atoms", () => {
    for (const smiles of SOME) {
      const m = moleculeOf(smiles);
      const order = m.atoms.map((_, i) => m.atoms.length - 1 - i);
      const [t, u] = [typed(smiles), mmffTypes(reordered(m, order))];
      if ("refused" in u) throw new Error(u.refused.join(" "));
      const [q, r] = [mmffCharges(t).charges, mmffCharges(u).charges];
      order.forEach((i, k) => expect(r[k], `${smiles} ${i}`).toBeCloseTo(q[i], 10));
    }
  });
});
