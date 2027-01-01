import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import { readSmiles } from "./smiles";
import { hydrogensWritten } from "./testdata/hydrogensWritten";
import { smallestRings } from "../layout/rings";
import { factor, GAS_CONSTANT_HARTREE } from "../units";
import { canFlip, conformersSought, conformersSoughtOf, FEW_CONFORMERS, flatRingAtoms, MOST_CONFORMERS, RING_CONFORMERS, roundsAsked, soughtNumber, soughtOptions, soughtRefusal, turningBonds, WITHIN_3D, WITHIN_GUIDE, WITHIN_NEEDED, type SoughtAtom, type SoughtBond } from "./conformersSought";

/** A molecule as the count reads it, from SMILES written with its double bonds (a Kekulé structure, as Meno draws one). */
function mol(smiles: string): { atoms: SoughtAtom[]; bonds: SoughtBond[] } {
  // (read as written, as a file's structure is: some here have bonds marked aromatic outside a ring, or an atom of more bonds than it
  //  takes, which a typed SMILES is refused for - the count's own refusal is what is tested)
  const s = readSmiles(smiles, { aromatic: "lenient", overBonded: "read" });
  return { atoms: s.atoms.map((a) => ({ el: a.el, charge: a.charge ?? 0 })), bonds: s.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) };
}
const sought = (smiles: string) => {
  const m = mol(smiles);
  return conformersSought(m.atoms, m.bonds);
};
const turns = (smiles: string) => {
  const m = mol(smiles);
  return turningBonds(m.atoms, m.bonds).length;
};
const flips = (smiles: string) => {
  const m = mol(smiles);
  return canFlip(m.atoms, m.bonds);
};

describe("bonds marked aromatic outside a ring, counted in the core's Kekule form", () => {
  it("turn as the molecule's own Kekule structure does: acetic acid's OH, acetate's none, nitromethane's none - and a ring's as before", () => {
    // (acetic acid written with two aromatic C-O: one C=O and one C-OH, the OH's bond turning, as CC(=O)O's does)
    expect(turns("CC(:O):O")).toBe(turns("CC(=O)O"));
    expect(sought("CC(:O):O")).toBe(sought("CC(=O)O"));
    // (acetate with its charge: C=O and C-O-, no H to turn; nitromethane with its charges: nothing turns but the methyl, a top)
    expect(turns("CC(:O):[O-]")).toBe(turns("CC(=O)[O-]"));
    expect(turns("C[N+](:O):[O-]")).toBe(turns("C[N+](=O)[O-]"));
    // (a ring's aromatic bonds: unchanged - toluene, phenol, benzoic acid with its ring written aromatic)
    for (const [aromatic, kekule] of [["Cc1ccccc1", "CC1=CC=CC=C1"], ["Oc1ccccc1", "OC1=CC=CC=C1"], ["OC(=O)c1ccccc1", "OC(=O)C1=CC=CC=C1"]]) {
      expect(turns(aromatic), aromatic).toBe(turns(kekule));
    }
  });

  it("are refused, with the core's words and no count, where they have no form with single and double bonds - never counted on H nobody wrote", () => {
    // (methanesulfonic acid with three marked S-O, nitromethane with no charges, malonic acid's carboxyls with their C-OH marked too)
    for (const smiles of ["CS(:O)(:O):O", "CN(:O):O", "OC(:O)CC(:O)O"]) {
      const m = mol(smiles);
      expect(soughtRefusal(m.atoms, m.bonds), smiles).toMatch(/have no form with single and double bonds/);
      expect(conformersSought(m.atoms, m.bonds), smiles).toBeNull();
    }
    // (and those with a form, counted as their Kekule structure: no refusal)
    for (const smiles of ["CC(:O):O", "CC(:O):[O-]", "C[N+](:O):[O-]", "Cc1ccccc1"]) {
      const m = mol(smiles);
      expect(soughtRefusal(m.atoms, m.bonds), smiles).toBeNull();
    }
  });
});

describe("how many conformers are tried of a molecule", () => {
  it("tries few of a molecule that has only the one shape", () => {
    // (benzene; caffeine; adamantane and norbornane, held by their bridges; neopentane, whose one turn gives the same shape)
    for (const smiles of ["C1=CC=CC=C1", "CN1C=NC2=C1C(=O)N(C)C(=O)N2C", "C1C2CC3CC1CC(C2)C3", "C1CC2CCC1C2", "CC(C)(C)C"]) expect(sought(smiles), smiles).toBe(FEW_CONFORMERS);
  });

  it("tries more of a ring that can flip than its turning bonds would ask", () => {
    for (const smiles of ["C1CCCCC1", "C1=CC=C(C=C1)C1CCCCC1", "C1CCNCC1", "OCC1OC(O)C(O)C(O)C1O"]) expect(sought(smiles), smiles).toBeGreaterThanOrEqual(RING_CONFORMERS);
    // (a six-ring lying on a thirteen-ring can flip: ten carbons round the back are no bridge; a bicyclo[2.2.2]octane's are)
    expect(sought("C1CCCCCCCCCC2CCCC1C2")).toBeGreaterThanOrEqual(RING_CONFORMERS);
    expect(sought("C1CC2CCC1CC2")).toBe(FEW_CONFORMERS);
  });

  it("tries by the bonds that turn where no ring can flip: Ebejer, Morris and Deane's rule", () => {
    expect(sought("CC(C)CC1=CC=C(C=C1)C(C)C(=O)O")).toBe(50); // (ibuprofen: four)
    expect(sought("CCCCCCCCCCC")).toBe(200); // (undecane: eight)
    expect(sought("CCCCCCCCCCCCCCCC")).toBe(300); // (hexadecane: thirteen)
  });

  it("asks the same whether or not the molecule carries its hydrogens", () => {
    for (const smiles of ["C1=CC=C(C=C1)C1CCCCC1", "CCCCCC", "CN1C=NC2=C1C(=O)N(C)C(=O)N2C"]) {
      const m = mol(smiles);
      const atoms = [...m.atoms];
      const bonds = [...m.bonds];
      // (a hydrogen on every carbon, as a molecule read back from 3D has them)
      m.atoms.forEach((a, i) => {
        if (a.el !== "C") return;
        atoms.push({ el: "H" });
        bonds.push({ a: i, b: atoms.length - 1, order: 1 });
      });
      expect(conformersSought(atoms, bonds), smiles).toBe(conformersSought(m.atoms, m.bonds));
    }
  });
});

describe("the bonds that turn", () => {
  it("are single bonds outside rings with more beyond each end", () => {
    expect(turns("CCCC")).toBe(1);
    expect(turns("CC")).toBe(0);
    expect(turns("C1=CC=C(C=C1)C1=CC=CC=C1")).toBe(1); // (biphenyl)
  });

  it("count a bond held flat whose two flat forms are two shapes - an amide's cis and trans, an ester's Z and E - and not one whose forms are one", () => {
    expect(turns("CC(=O)NC")).toBe(1);
    expect(turns("CCOC(=O)C")).toBe(2); // (its C(=O)-O, and its O-ethyl)
    expect(turns("CSC(=O)C")).toBe(1);
    // (an N,N-dimethylamide's two forms are one shape, its methyls alike; an N-ethyl-N-methyl's are two)
    expect(turns("CC(=O)N(C)C")).toBe(0);
    expect(sought("CC(=O)N(C)C")).toBe(FEW_CONFORMERS);
    expect(turns("CC(=O)N(C)CC")).toBe(2);
  });

  it("count the same with every hydrogen written as an atom: an amide of two alike groups does not turn there, however many hydrogens they have", () => {
    // (azocane's N-acetyl, N,N-di-tert-butylacetamide, N,N-dicyclohexylacetamide: the two N-C of the last turn, its C-N held flat does not)
    for (const smiles of ["CC(=O)N1CCCCCCC1", "CC(=O)N(C(C)(C)C)C(C)(C)C", "CC(=O)N(C1CCCCC1)C1CCCCC1"]) {
      const { atoms, bonds } = hydrogensWritten(smilesInput(smiles));
      expect([smiles, turningBonds(atoms, bonds).length]).toEqual([smiles, turns(smiles)]);
    }
    expect(turns("CC(=O)N1CCCCCCC1")).toBe(0);
    expect(turns("CC(=O)N(C1CCCCC1)C1CCCCC1")).toBe(2);
  });

  it("count a bond to an end N, O or S with hydrogens - an OH's, an amine's, a C=N's NH - but not an amide's NH2 nor an NH3", () => {
    // (the same conformer keeps OH and NH rotamers apart: their turns are conformers of their own)
    expect(turns("CCO")).toBe(1);
    expect(turns("CCN")).toBe(1);
    expect(turns("ClC(Cl)(Cl)CO")).toBe(1);
    expect(turns("CN(C)C(=N)N")).toBe(1); // (1,1-dimethylguanidine: its =NH, on either side)
    expect(turns("CC(=O)N")).toBe(0); // (acetamide: its NH2's two flat forms one shape)
    expect(turns("CC[NH3+]")).toBe(0); // (an NH3, a top)
    expect(turns("CO")).toBe(0); // (methanol: nothing beyond its carbon to turn against)
  });

  it("leave out a symmetric top, whose turn by a third gives the same shape", () => {
    expect(turns("FC(F)(F)C1=CC=CC=C1")).toBe(0);
    expect(turns("CC(C)(C)C1=CC=CC=C1")).toBe(0);
    expect(turns("C[Si](C)(C)OCC")).toBe(1); // (the O-ethyl, not the trimethylsilyl)
  });

  it("count a straight line once, and not at all where an end has nothing beyond it", () => {
    expect(turns("C1=CC=C(C=C1)C#CC1=CC=CC=C1")).toBe(1); // (diphenylacetylene: its rings turn against each other)
    expect(turns("CC#CCC")).toBe(0); // (2-pentyne)
    expect(turns("CCCC#N")).toBe(1); // (butyronitrile: the C-C, not the C-CN)
    // (an allene's end is on no line - its ethyl turns - nor is a sulfonyl's S, of two double bonds)
    expect(turns("CC=C=CCC")).toBe(1);
    expect(turns("C1=CC=C(C=C1)S(=O)(=O)NC")).toBe(2);
  });
});

describe("a ring on a metal, held flat (foundation part 3, B4)", () => {
  const flat = (smiles: string) => {
    const m = mol(smiles);
    return flatRingAtoms(m.atoms, m.bonds, smallestRings(m.atoms.length, m.bonds.map((b) => [b.a, b.b] as const))).size;
  };
  it("takes a metal as the core says one is: a ring each of whose atoms is bonded to one Ge or Te is not on a metal, one on Al is", () => {
    // (a carbon three-ring capped by Ge or Te, each ring carbon bonded to it - before, Ge and Te were metals here and the ring held flat;
    //  capped by Al, a main-group metal, it is still)
    expect(flat("C12C3C1[Ge]23")).toBe(0);
    expect(flat("C12C3C1[Te]23")).toBe(0);
    expect(flat("C12C3C1[Al]23")).toBe(3);
    // (each of the thirteen a heavy atom with no most bonds made a metal before: none is one now)
    for (const el of ["Ge", "As", "Sb", "Te", "At", "Ts", "He", "Ne", "Ar", "Kr", "Xe", "Rn", "Og"]) expect(flat(`C12C3C1[${el}]23`), el).toBe(0);
  });
  it("judges arsole's and tellurophene's rings by the aromatic rule alone, as any ring's", () => {
    expect(flat("[AsH]1C=CC=C1")).toBe(flat("N1C=CC=C1") ? 5 : 0);
    expect(flat("[Te]1C=CC=C1")).toBe(flat("S1C=CC=C1") ? 5 : 0);
  });
});

describe("a ring that can flip", () => {
  it("is none held flat by 4n + 2 pi electrons - pyrrole's, a pyridone's, tropone's, azulene's five-ring, an ion's", () => {
    for (const smiles of ["C1=CNC=C1", "C1=COC=C1", "C1=CSC=C1", "C1=CC=C2C(=C1)C=CN2", "O=C1C=CC=CN1", "O=C1C=CC=CC=C1", "C1=CC2=CC=CC=CC2=C1", "[CH-]1C=CC=C1", "[CH+]1C=CC=CC=C1"])
      expect(flips(smiles), smiles).toBe(false);
  });

  it("is none of a ring aromatic only with the ring fused to it (lib/chem/aromaticity): indolizine's six-ring, through its N's lone pair, 10 with its five-ring", () => {
    // (held free to flip until the rule took rings in pairs: its six-ring alone counts 7)
    expect(flips("C1=CC=CN2C=CC=C12")).toBe(false);
  });

  it("is one with an atom out of the pi system, or of 4n pi electrons: cyclopentadiene's CH2, cyclooctatetraene's tub", () => {
    for (const smiles of ["C1C=CC=C1", "C1=CC=CC=CC=C1", "C1CC2=CC=CC=C2C1", "C=C1C=CC=C1"]) expect(flips(smiles), smiles).toBe(true);
  });

  it("is none whose atoms are bound to a metal through a star at their centre: a metallocene's", () => {
    // (ferrocene as Meno writes it from a drawing: two rings drawn neutral, a CH2 in each, a star at each centre)
    const rows = ["M  V30 1 Fe 0 0 0 0"];
    const bonds: string[] = [];
    for (const [base, y] of [[2, 1.5], [7, -1.5]]) {
      for (let i = 0; i < 5; i++) rows.push(`M  V30 ${base + i} C ${Math.cos((2 * Math.PI * i) / 5).toFixed(4)} ${(y + 0.3 * Math.sin((2 * Math.PI * i) / 5)).toFixed(4)} 0 0`);
      for (let i = 0; i < 5; i++) bonds.push(`${i === 0 || i === 2 ? 2 : 1} ${base + i} ${base + ((i + 1) % 5)}`);
    }
    rows.push("M  V30 12 * 0 1.5 0 0", "M  V30 13 * 0 -1.5 0 0");
    const lines = bonds.map((b, n) => `M  V30 ${n + 1} ${b}`);
    const block = (centres: boolean) =>
      [
        "",
        "  Meno",
        "",
        "  0  0  0     0  0            999 V3000",
        "M  V30 BEGIN CTAB",
        `M  V30 COUNTS 13 ${centres ? 12 : 10} 0 0 0`,
        "M  V30 BEGIN ATOM",
        ...rows,
        "M  V30 END ATOM",
        "M  V30 BEGIN BOND",
        ...lines,
        ...(centres ? ["M  V30 11 9 1 12 ENDPTS=(5 2 3 4 5 6) ATTACH=ALL", "M  V30 12 9 1 13 ENDPTS=(5 7 8 9 10 11) ATTACH=ALL"] : []),
        "M  V30 END BOND",
        "M  V30 END CTAB",
        "M  END",
      ].join("\n");
    expect(conformersSoughtOf(block(true))).toBe(FEW_CONFORMERS);
    // (the same rings unbound: a CH2 in each, and they pucker)
    expect(conformersSoughtOf(block(false))).toBe(RING_CONFORMERS);
    expect(conformersSoughtOf("not a block")).toBeNull();
  });
});

describe("the chemist's choice", () => {
  it("is a number of their own, kept to what may be asked, or as many as the molecule needs", () => {
    expect(soughtNumber({ sought: "fixed", count: 12 }, () => 999)).toBe(12);
    expect(soughtNumber({ sought: "fixed", count: 9000 }, () => 999)).toBe(MOST_CONFORMERS);
    expect(soughtNumber({ sought: "fixed", count: 0 }, () => 999)).toBe(1);
    expect(soughtNumber({ sought: "needed", count: 12 }, () => 50)).toBe(50);
    expect(soughtNumber({}, () => null)).toBeNull();
    expect(soughtOptions().map((o) => o.id)).toEqual(["sought", "count"]);
    expect(soughtOptions("fixed", 40).map((o) => o.default)).toEqual(["fixed", 40]);
    expect(MOST_CONFORMERS).toBe(5000);
  });
});

describe("as many as the molecule needs, asked in rounds", () => {
  it("is offered its window, its first round and the most it tries only where the search takes draws - the window Meno's until given", () => {
    expect(soughtOptions("needed", 200, {}).map((o) => [o.id, o.when?.in ?? null])).toEqual([
      ["sought", null],
      ["count", ["fixed"]],
      ["within", ["needed"]],
      ["first", ["needed"]],
      ["most", ["needed"]],
    ]);
    const [, , within, first, most] = soughtOptions("needed", 200, {});
    expect([WITHIN_3D, within.default]).toEqual([5, 5]);
    expect(within.note).toBe(WITHIN_GUIDE);
    expect([first.default, first.type === "number" && first.unset, most.default]).toEqual([0, 0, MOST_CONFORMERS]);
    // (Settings' own, where the chemist set them)
    expect(soughtOptions("needed", 200, { within: 2, first: 100, most: 1000 }).slice(2).map((o) => o.default)).toEqual([2, 100, 1000]);
  });

  it("says in its guide that the window is Meno's, the chemist's to change, then what it does", () => {
    expect(WITHIN_GUIDE).toMatch(/^Meno's is 5\u00a0kcal\/mol; yours to change\. A round that brings no new conformer within this of the lowest is the last\. As a guide/);
  });

  it("says its guide's numbers one with the other, and that its energies are the force field's", () => {
    const [, kelvin, kcal, ratio, logOf] = /at ([\d.]+) K one ([\d.]+)\skcal\/mol above the lowest weighs 1\/(\d+) as much \(RT\sln\s(\d+)\)/.exec(WITHIN_GUIDE)!;
    // (its number and unit, and RT ln 100, each one unbroken: no-break spaces, as the Energy window's guide has them)
    expect(WITHIN_GUIDE).toContain("2.73\u00a0kcal/mol");
    expect(WITHIN_GUIDE).toContain("(RT\u00a0ln\u00a0100)");
    expect(logOf).toBe(ratio);
    expect((GAS_CONSTANT_HARTREE * Number(kelvin) * Math.log(Number(ratio)) * factor("Eh", "kcal/mol")).toFixed(2)).toBe(kcal);
    expect(WITHIN_GUIDE).toContain("force field");
  });

  it("is asked with the chemist's window, the first round theirs else the molecule's own, kept to the most - or needs a window", () => {
    const of = (v: Record<string, string | number | boolean>) => roundsAsked(v, () => 50);
    expect(of({ sought: "needed", within: 2.5, first: 0, most: 5000 })).toEqual({ window: 2.5, first: 50, most: 5000 });
    expect(of({ sought: "needed", within: 2.5, first: 120, most: 5000 })).toEqual({ window: 2.5, first: 120, most: 5000 });
    expect(of({ sought: "needed", within: 0, first: 900, most: 300 })).toEqual({ window: 0, first: 300, most: 300 });
    expect(of({ sought: "needed", within: 2.5, first: 0, most: 9000 })).toEqual({ window: 2.5, first: 50, most: MOST_CONFORMERS });
    for (const within of [Number.NaN, -1, Number.POSITIVE_INFINITY, ""]) expect(of({ sought: "needed", within, first: 0, most: 5000 })).toEqual({ needs: WITHIN_NEEDED });
    // (a number of the chemist's own, or a search offered no rounds: not asked in rounds)
    expect(of({ sought: "fixed", within: 2.5, count: 40 })).toBeNull();
    expect(of({ sought: "needed", count: 40 })).toBeNull();
  });
});
