/**
 * MMFF94's atom types: small molecules, one or more for each branch of ./types, their types as the field's own table describes them
 * (T. A. Halgren, J. Comput. Chem. 1996, 17, 490, table 3). The symbols of the atoms as written, then, after a bar, of their hydrogens.
 */
import { describe, expect, it } from "vitest";
import type { FieldMolecule } from "../field";
import { moleculeOf, reordered } from "./molecules.fixtures";
import { mmffTypes, type Typed } from "./types";

const typed = (m: FieldMolecule): Typed => {
  const t = mmffTypes(m);
  if ("refused" in t) throw new Error(t.refused.join(" "));
  return t;
};
const refused = (m: FieldMolecule) => {
  const t = mmffTypes(m);
  return "refused" in t ? { refused: t.refused, atoms: t.atoms } : null;
};
const symbolsOf = (m: FieldMolecule): string => {
  const { symbols } = typed(m);
  const of = (h: boolean) => symbols.filter((_, i) => (m.atoms[i].el === "H") === h);
  return `${of(false).join(" ")} | ${[...new Set(of(true))].sort().join(" ")}`.trim();
};

const TYPES: Record<string, readonly (readonly [smiles: string, symbols: string])[]> = {
  "carbon by its rings": [
    ["CC1CC1C1CCC1", "CR CR3R CR3R CR3R CR4R CR4R CR4R CR4R | HC"],
    ["C=CC1=CCC1", "C=C C=C CE4R CE4R CR4R CR4R | HC"],
    ["O=C1CCN1", "O=CN C=ON CR4R CR4R NC=O | HC HNCO"],
  ],
  "carbon of two and of one neighbour": [
    ["C=C=C", "C=C =C= C=C | HC"],
    ["CC#C", "CR CSP CSP | HC"],
    ["CC#N", "CR CSP NSP | HC"],
    ["C[N+]#[C-]", "CR NR% C% | HC"],
  ],
  "carbonyls and their like": [
    ["CC=O", "CR C=OR O=CR | HC"],
    ["CC(=O)Cl", "CR C=O O=C CL | HC"],
    ["CC(=O)O", "CR COO O=CO OC=O | HC HOCO"],
    ["COC(=O)OC", "CR OC=O COOO O=CO OC=O CR | HC"],
    ["CC(=O)NC", "CR C=ON O=CN NC=O CR | HC HNCO"],
    ["COC(=O)N", "CR OC=O C=ON O=CN NC=O | HC HNCO"],
    ["NC(=O)N", "NC=O CONN O=CN NC=O | HNCO"],
    ["CC(=O)SC", "CR C=OS O=C S CR | HC"],
    ["CC(C)=S", "CR C=S CR S=C | HC"],
    ["CC(N)=S", "CR C=SN NC=S S=C | HC HNCS"],
    ["CC(=S)SC", "CR CSS S=C S CR | HC"],
    ["CC(=S)OC", "CR C=S S=C OC=S CR | HC"],
    ["CC(=O)[O-]", "CR CO2M O2CM O2CM | HC"],
    ["CC(=S)[S-]", "CR CS2M S2CM S2CM | HC"],
    ["CC=NC", "CR C=N N=C CR | HC"],
    ["NC(N)=N", "NC=N CGD NC=N N=C | HN=C HNCN"],
    ["CP=C", "CR -P=C C=P | HC"],
  ],
  "cations that share their charge": [
    ["NC(N)=[NH2+]", "NGD+ CGD+ NGD+ NGD+ | HGD+"],
    ["CC(N)=[NH2+]", "CR CNN+ NCN+ NCN+ | HC HNN+"],
    ["CC(NC(C)=O)=[NH2+]", "CR CNN+ NCN+ C=ON CR O=CN NCN+ | HC HNN+"],
    ["CC=[NH2+]", "CR C=N N+=C | HC HNC+"],
    ["CN=[N+](C)C", "CR N=N N+=N CR CR | HC"],
  ],
  "nitrogen with oxygens": [
    ["C[N+](=O)[O-]", "CR NO2 O2N O2N | HC"],
    ["CO[N+](=O)[O-]", "CR ONO2 NO3 O2NO O2NO | HC"],
    ["[O-][N+](=O)[O-]", "O3N NO3 O3N O3N |"],
    ["C[N+](C)(C)[O-]", "CR N3OX CR CR OXN | HC"],
    ["C=[N+](C)[O-]", "C=N N2OX CR OXN | HC"],
    ["CC(N)=[N+](C)[O-]", "CR C=N NC=N N2OX CR OXN | HC HNCN"],
    ["CN=O", "CR N=O O=N | HC"],
    ["CON=O", "CR ON=O N=O O=N | HC"],
    ["CC=NO", "CR C=N N=C -O- | HC HO"],
    ["CC=N[O-]", "CR C=N N=C OM2 | HC"],
    ["CC(=O)N(C)[O-]", "CR C=ON O=CN NC=O CR OM | HC"],
  ],
  "nitrogen in a row": [
    ["CN=[N+]=[N-]", "CR N=N =N= NAZT | HC"],
    ["C=[N+]=[N-]", "C=N =N= NAZT | HC"],
    ["CC[N+]#N", "CR CR NR% NSP | HC"],
    ["CN=NC", "CR N=N N=N CR | HC"],
    ["CN(C)N=NC", "CR NN=N CR N=N N=N CR | HC"],
    ["CC=NN", "CR C=N N=C NR | HC HNR"],
  ],
  "a nitrogen's lone pair beside something": [
    ["CN", "CR NR | HC HNR"],
    ["C[NH3+]", "CR NR+ | HC HNR+"],
    ["C=CN", "C=C C=C NC=C | HC HNCC"],
    ["C=PN", "C=P -P=C NR | HC HNR"],
    ["CN(C)C=PC", "CR NC=P CR C=P -P=C CR | HC"],
    ["CC#CN", "CR CSP CSP NC%C | HC HNC%"],
    ["N#CN", "NSP CSP NC%N | HNC%"],
    ["CS(=O)(=O)N", "CR SO2N O2S O2S NSO2 | HC HNSO"],
    ["NS(=O)(=O)O", "NSO3 SO3 O2S O2S OSO2 | HNSO HOS"],
    ["CP(=O)([O-])NC", "CR PO2 O2P O2P NPO2 CR | HC HNPO"],
    ["COP(=O)([O-])NC", "CR OPO2 PO3 O2P O2P NPO3 CR | HC HNPO"],
    ["CP(=O)(OC)N", "CR PO2 OP OPO CR NR | HC HNR"],
  ],
  "a nitrogen beside two such things takes the first of the order": [
    ["CS(=O)(=O)NC(C)=O", "CR SO2N O2S O2S NSO2 C=ON CR O=CN | HC HNSO"],
    ["C=CNC(C)=O", "C=C C=C NC=O C=ON CR O=CN | HC HNCO"],
    ["CC(=O)NN=CC", "CR C=ON O=CN NC=O N=C C=N CR | HC HNCO"],
    ["C=CNN=CC", "C=C C=C NC=C N=C C=N CR | HC HNCC"],
  ],
  "a nitrogen of two neighbours on sulfur": [
    ["CS(=O)(=O)[N-]C", "CR SO2N O2S O2S NM CR | HC"],
    ["CC(=O)[N-]C", "CR C=ON O=CN NM CR | HC"],
    ["CS(C)(=O)=N", "CR SNO CR O-S NSO | HC HNSO"],
    ["CS(C)=NS(C)(=O)=O", "CR >S=N CR NSO2 SO2N CR O2S O2S | HC"],
  ],
  oxygen: [
    ["O", "OH2 | HOH"],
    ["CO", "CR OR | HC HOR"],
    ["C=CO", "C=C C=C OC=C | HC HOCC"],
    ["CC(=N)O", "CR C=N N=C OC=N | HC HN=C HOCN"],
    ["OO", "-O- -O- | HO"],
    ["CON", "CR OR NR | HC HNR"],
    ["C[O-]", "CR OM | HC"],
    ["C=C[O-]", "C=C C=C OM2 | HC"],
    ["[OH-]", "OM | HOM"],
    ["C[OH2+]", "CR O+ | HC HO+"],
    ["CC(C)=[OH+]", "CR C=OR CR O=+ | HC HO=+"],
  ],
  sulfur: [
    ["CS", "CR S | HC HS"],
    ["C[S-]", "CR SM | HC"],
    ["CS(C)=O", "CR S=O CR O=S | HC"],
    ["CS(C)(=O)=O", "CR SO2 CR O2S O2S | HC"],
    ["CS(=O)(=O)[O-]", "CR SO3 O3S O3S O3S | HC"],
    ["COS(=O)(=O)OC", "CR OSO3 SO4 O2S O2S OSO3 CR | HC"],
    ["[O-]S(=O)(=O)[O-]", "O4S SO4 O4S O4S O4S |"],
    ["COS(=O)OC", "CR OS=O S=O O=S OS=O CR | HC"],
    ["CSOSC", "CR S -OS S CR | HC"],
    ["COSOC", "CR OSO S OSO CR | HC"],
    ["CS(=O)[O-]", "CR SO2M O2S O2S | HC"],
    ["CS(=O)[S-]", "CR SSOM OSMS SSMO | HC"],
    ["C=S(=O)=O", "CSO2 =SO2 O2S O2S | HC"],
    ["C=S=O", "CS=O =S=O O=S= | HC"],
  ],
  phosphorus: [
    ["CP", "CR P | HC HP"],
    ["CP(C)(C)=O", "CR PO CR CR OP | HC"],
    ["CP(C)(C)=S", "CR PTET CR CR S-P | HC"],
    ["CP(C)OC", "CR P CR -OP CR | HC"],
    ["COP(=O)(OC)OC", "CR OPO3 PO4 OP OPO3 CR OPO3 CR | HC"],
    ["COP(=O)([O-])[O-]", "CR OPO3 PO4 O3P O3P O3P | HC"],
    ["[O-]P(=O)([O-])[O-]", "O4P PO4 O4P O4P O4P |"],
  ],
  "halogens, silicon and ions": [
    ["FC(Cl)(Br)I", "F CR CL BR I |"],
    ["C[SiH2]O", "CR SI -O- | HC HO HSI"],
    ["[O-]Cl(=O)(=O)=O", "O4CL CLO4 O4CL O4CL O4CL |"],
    ["[Na+].[Cl-].[Zn+2].[Fe+3].[Cu+]", "NA+ CL- ZN+2 FE+3 CU+1 |"],
  ],
  "aromatic rings of six": [
    ["c1ccccc1", "CB CB CB CB CB CB | HC"],
    ["c1ccncc1", "CB CB CB NPYD CB CB | HC"],
    ["c1cc[nH+]cc1", "CB CB CB NPD+ CB CB | HC HPD+"],
    ["c1cc[n+]([O-])cc1", "CB CB CB NPOX OXN CB CB | HC"],
    ["Cc1ccc2ccccc2c1", "CR CB CB CB CB CB CB CB CB CB CB | HC"],
    ["Nc1cccc[nH+]1", "NC=C CB CB CB CB CB NPD+ | HC HNCC HPD+"],
    ["NC1=[NH+]C=CC=C1", "NC=N CB NPD+ CB CB CB CB | HC HNCN HPD+"],
  ],
  "aromatic rings of five, by the place from the one lone pair": [
    ["c1cc[nH]c1", "C5B C5B C5A NPYL C5A | HC HPYL"],
    ["c1ccoc1", "C5B C5B C5A OFUR C5A | HC"],
    ["c1ccsc1", "C5B C5B C5A STHI C5A | HC"],
    ["c1cnc[nH]1", "C5A C5B N5B C5A NPYL | HC HPYL"],
    ["c1cn[nH]c1", "C5B C5B N5A NPYL C5A | HC HPYL"],
    ["c1cc2ccccc2[nH]1", "C5A C5B C5B CB CB CB CB C5A NPYL | HC HPYL"],
    ["c1c[nH+]cs1", "C5A C5B N5B+ C5A STHI | HC HN5+"],
    ["c1cc[nH+]s1", "C5A C5B C5B N5A+ STHI | HC HN5+"],
    ["c1cc[n+]([O-])s1", "C5A C5B C5B N5AX OXN STHI | HC"],
    ["c1c[n+]([O-])cs1", "C5A C5B N5BX OXN C5A STHI | HC"],
  ],
  "aromatic rings of five without one such atom": [
    ["c1c[nH+]c[nH]1", "C5 C5 NIM+ CIM+ NIM+ | HC HIM+"],
    ["Nc1[nH]cc[nH+]1", "NGD+ CIM+ NIM+ C5 C5 NIM+ | HC HGD+ HIM+"],
    ["Nc1scc[nH+]1", "NCN+ CIM+ STHI C5A C5B NIM+ | HC HIM+ HNN+"],
    ["c1c[n-]cn1", "C5 C5 N5M C5 N5M | HC"],
    ["c1nn[n-]n1", "C5 N5M N5M N5M N5M | HC"],
    ["c1cc2sccc2s1", "C5A C5B C5 STHI C5A C5B C5 STHI | HC"],
  ],
  "rings that are not": [
    ["O=c1cc[nH]cc1", "O=CR C=OR C=C C=C NC=C C=C C=C | HC HNCC"],
    ["C1=CC=CC=CC=C1", "C=C C=C C=C C=C C=C C=C C=C C=C | HC"],
    ["C1=CC=CC1", "C=C C=C C=C C=C CR | HC"],
    ["c1cc[o+]cc1", "C=C C=C C=OR O=+ C=C C=C | HC"],
  ],
};

describe("the types of MMFF94", () => {
  for (const [what, list] of Object.entries(TYPES))
    describe(what, () => {
      for (const [smiles, symbols] of list) it(smiles, () => expect(symbolsOf(moleculeOf(smiles))).toBe(symbols));
    });

  it("gives an atom one numeric type for all the symbols that share it", () => {
    expect(typed(moleculeOf("CC(=O)N")).types).toEqual([1, 3, 7, 10, 5, 5, 5, 28, 28]);
    expect(typed(moleculeOf("c1cc[nH]c1")).types).toEqual([64, 64, 63, 39, 63, 5, 5, 5, 23, 5]);
  });
});

describe("one structure drawn in two ways", () => {
  /** The molecule with every bond between an atom of `plus` and a charged one beside it drawn with one line more and no charges, or the other way. */
  const redrawn = (m: FieldMolecule, plus: string, minus: string, more: boolean): FieldMolecule => {
    const charge = m.atoms.map((a) => a.charge ?? 0);
    const bonds = m.bonds.map((b) => {
      const [p, q] = m.atoms[b.a].el === plus && m.atoms[b.b].el === minus && charge[b.a] >= charge[b.b] ? [b.a, b.b] : [b.b, b.a];
      if (m.atoms[p].el !== plus || m.atoms[q].el !== minus || (more ? charge[p] < 1 || charge[q] !== -1 : b.order !== 2 || charge[q] !== 0)) return b;
      charge[p] += more ? -1 : 1;
      charge[q] += more ? 1 : -1;
      return { ...b, order: b.order + (more ? 1 : -1) };
    });
    expect(bonds).not.toEqual(m.bonds);
    return { atoms: m.atoms.map((a, i) => ({ ...a, charge: charge[i] })), bonds };
  };
  it("gives a nitrogen of five bonds the types of one with a charge", () => {
    for (const smiles of ["C[N+](=O)[O-]", "CO[N+](=O)[O-]", "C[N+](C)(C)[O-]", "C=[N+](C)[O-]", "c1cc[n+]([O-])cc1"]) expect(typed(redrawn(moleculeOf(smiles), "N", "O", true)).symbols, smiles).toEqual(typed(moleculeOf(smiles)).symbols);
    for (const smiles of ["CN=[N+]=[N-]", "C=[N+]=[N-]"]) expect(typed(redrawn(moleculeOf(smiles), "N", "N", true)).symbols, smiles).toEqual(typed(moleculeOf(smiles)).symbols);
  });
  it("gives a sulfur or phosphorus its types with its ends drawn single or double", () => {
    for (const smiles of ["CS(C)=O", "CS(C)(=O)=O", "CS(=O)(=O)[O-]", "CS(=O)(=O)NC", "CS(=O)(=O)[N-]C", "C=S(=O)=O", "COP(=O)(OC)OC", "COP(=O)([O-])[O-]"]) {
      const m = moleculeOf(smiles);
      expect(typed(redrawn(m, m.atoms.some((a) => a.el === "P") ? "P" : "S", "O", false)).symbols, smiles).toEqual(typed(m).symbols);
    }
    for (const smiles of ["CS(C)=NS(C)(=O)=O", "CS(=O)(=O)N=S(C)C", "CS(C)(=O)=N"]) expect(typed(redrawn(moleculeOf(smiles), "S", "N", false)).symbols, smiles).toEqual(typed(moleculeOf(smiles)).symbols);
  });

  // (each pair one structure, its atoms written in one order)
  const PAIRS: readonly (readonly [string, string])[] = [
    ["CN(=O)=O", "C[N+](=O)[O-]"],
    ["C=N(C)=O", "C=[N+](C)[O-]"],
    ["c1ccn(=O)cc1", "c1cc[n+]([O-])cc1"],
    ["C[N-][N+]#N", "CN=[N+]=[N-]"],
    ["CN=N#N", "CN=[N+]=[N-]"],
    ["[CH2-][N+]#N", "C=[N+]=[N-]"],
    ["C[S+](C)[O-]", "CS(C)=O"],
    ["C[S+2](C)([O-])[O-]", "CS(C)(=O)=O"],
    ["C[S+](C)[N-]S(C)(=O)=O", "CS(C)=NS(C)(=O)=O"],
    ["CS(=O)([O-])=NC", "CS(=O)(=O)[N-]C"],
    ["CO[P+]([O-])(OC)OC", "COP(=O)(OC)OC"],
    ["COP([O-])(=O)[O-]", "COP(=O)([O-])[O-]"],
    ["CC([O-])=O", "CC(=O)[O-]"],
    ["[NH2+]=C(N)N", "NC(N)=[NH2+]"],
    ["Cc1[nH+]cc[nH]1", "Cc1[nH]cc[nH+]1"],
    ["C1=CC=CC2=C1C1=CC=CC=C12", "C1=CC=CC2=C1C1=C2C=CC=C1"],
  ];
  for (const [a, b] of PAIRS)
    it(`${a} as ${b}`, () => {
      expect([...typed(moleculeOf(a)).types].sort()).toEqual([...typed(moleculeOf(b)).types].sort());
    });

  it("gives biphenylene's twelve carbons one type wherever its double bonds are", () => {
    for (const smiles of ["C1=CC2=C3C=CC=CC3=C2C=C1", "c1ccc2c(c1)-c1ccccc1-2"]) expect(new Set(typed(moleculeOf(smiles)).types)).toEqual(new Set([37, 5]));
  });
});

describe("any order of the atoms", () => {
  it("gives each atom the same type", () => {
    for (const smiles of Object.values(TYPES).flat().map(([s]) => s)) {
      const m = moleculeOf(smiles);
      const last = m.atoms.map((_, i) => m.atoms.length - 1 - i);
      const apart = m.atoms.map((_, i) => i).sort((i, j) => ((i * 7) % 11) - ((j * 7) % 11) || i - j);
      const { symbols } = typed(m);
      for (const order of [last, apart]) expect(typed(reordered(m, order)).symbols, smiles).toEqual(order.map((i) => symbols[i]));
    }
  });
});

describe("what has no type", () => {
  it("is told in words, with its atoms, and nothing else of the molecule", () => {
    expect(refused(moleculeOf("CB(C)C"))).toEqual({ refused: ["MMFF94 has no atom type for boron with a bond."], atoms: [1] });
    expect(refused(moleculeOf("C[S+](C)C"))).toEqual({ refused: ["MMFF94 has no atom type for a sulfur with a charge of +1 bonded to C, to C and to C."], atoms: [1] });
    expect(refused(moleculeOf("CS(C)=N"))).toEqual({ refused: ["MMFF94 has no atom type for a nitrogen bonded doubly to S and to H."], atoms: [3] });
    expect(refused(moleculeOf("CC(O)=S"))).toEqual({ refused: ["MMFF94 has no atom type for a hydrogen on an oxygen bonded to C."], atoms: [7] });
    expect(refused(moleculeOf("[He]"))).toEqual({ refused: ["MMFF94 has no atom type for a helium atom alone."], atoms: [0] });
    expect(refused({ atoms: [{ el: "H" }, { el: "H" }], bonds: [{ a: 0, b: 1, order: 1 }] })?.refused).toEqual(["MMFF94 as published does not say which type the atoms of molecular hydrogen have."]);
  });

  it("says which atoms each reason is for", () => {
    const said = (m: FieldMolecule) => {
      const t = mmffTypes(m);
      return "refused" in t ? t.refused.map((why, k) => [why, t.each![k]]) : null;
    };
    expect(said(moleculeOf("CB(C)CC[Sn](C)(C)CB(C)C"))).toEqual([["MMFF94 has no atom type for boron with a bond.", [1, 9]], ["MMFF94 has no atom type for tin with a bond.", [5]]]);
    expect(said({ atoms: ["N", "Pt", "N", "*"].map((el) => ({ el })), bonds: [{ a: 2, b: 1, order: 1, dative: true }, { a: 0, b: 1, order: 1, dative: true }, { a: 1, b: 3, order: 1, endpoints: [0, 2] }] })).toEqual([
      ["MMFF94 has nothing for a bond made by a lone pair, as N to Pt here.", [0, 1, 2]],
      ["MMFF94 has nothing for a ring or chain bound through all its atoms.", [1]],
    ]);
  });

  it("holds for an atom with more or fewer bonds than it can have", () => {
    for (const smiles of ["[CH3+]", "[CH3-]", "CC#[N+][O-]", "O=S=O"]) expect(refused(moleculeOf(smiles)), smiles).not.toBeNull();
    const [five, two] = [{ atoms: "CHHHHH", n: 5 }, { atoms: "CHH", n: 2 }].map(({ atoms, n }) => ({ atoms: [...atoms].map((el) => ({ el })), bonds: Array.from({ length: n }, (_, k) => ({ a: 0, b: k + 1, order: 1 })) }));
    for (const m of [five, two]) expect(refused(m)?.atoms).toEqual([0]);
    const ammonium = (charge: number) => ({ atoms: [..."NHHHH"].map((el, i) => ({ el, charge: i ? 0 : charge })), bonds: [1, 2, 3, 4].map((b) => ({ a: 0, b, order: 1 })) });
    expect([refused(ammonium(0))?.atoms, refused(ammonium(1))]).toEqual([[0], null]);
    // a carbon of four neighbours, one by a double bond
    expect(refused({ atoms: [..."CHHHO"].map((el) => ({ el })), bonds: [1, 2, 3, 4].map((b) => ({ a: 0, b, order: b === 4 ? 2 : 1 })) })?.atoms).toEqual([0]);
  });

  it("holds for what the field has no words for: a lent pair, a face, an open shell, an aromatic bond", () => {
    const pair = (bond: object, atom: object = {}) => refused({ atoms: [{ el: "N", ...atom }, { el: "C" }], bonds: [{ a: 0, b: 1, order: 1, ...bond }] })?.refused;
    expect(pair({ dative: true })).toEqual(["MMFF94 has nothing for a bond made by a lone pair, as N to C here."]);
    expect(pair({ endpoints: [0, 1] })).toEqual(["MMFF94 has nothing for a ring or chain bound through all its atoms."]);
    expect(pair({ order: 4 })).toEqual(["MMFF94 has no bond of order 4: a ring is asked with its single and double bonds."]);
    expect(pair({}, { radical: "doublet" })).toEqual(["MMFF94 has nothing for an atom with an unpaired electron or an open shell."]);
  });
});
