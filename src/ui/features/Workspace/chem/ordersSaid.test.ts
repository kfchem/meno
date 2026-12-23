import { describe, expect, it } from "vitest";
import { ordersFromSmiles } from "../../../../lib/chem/ordersFromSmiles";
import { byLengths } from "../../../../testing/byLengths";
import { ordersSaid } from "./ordersSaid";

const name = (k: number) => `C${k}`;

describe("what the card says of orders given from a SMILES", () => {
  it("what is said of several places at once, each kind in its own sentence", () => {
    const said = ordersSaid(
      { unclear: [
        { kind: "centre", atoms: [1], leans: "written" },
        { kind: "centre", atoms: [2], leans: "opposite" },
        { kind: "double", atoms: [3, 4], leans: "opposite" },
        { kind: "allene", atoms: [5], leans: "opposite" },
        { kind: "centre", atoms: [6], leans: "written" },
        { kind: "double", atoms: [7, 8], leans: "written" },
        { kind: "double", atoms: [9, 10], leans: "neither" },
        { kind: "centre", atoms: [11], leans: "neither" },
        { kind: "centre", atoms: [12], leans: "written" },
      ] },
      name,
      "the molecule",
    );
    expect(said!.split(/(?<=\.) /)).toEqual([
      "The bond orders are given.",
      "C2 and C5 are nearly flat in the coordinates, and lean to the opposite configuration from the SMILES's: the molecule in 3D may be another stereoisomer.",
      "The double bond C3=C4 is turned about half way between cis and trans in the coordinates, and leans to the opposite configuration from the SMILES's: the molecule in 3D may be another stereoisomer.",
      "C1, C6 and C12 are nearly flat in the coordinates, which do not show their configurations clearly: they are taken as the SMILES writes them.",
      "The double bond C7=C8 is turned about half way between cis and trans in the coordinates: it is taken as the SMILES writes it.",
      "The coordinates do not show the configurations of the double bond C9=C10 and C11: they are taken as the SMILES writes them.",
    ]);
    expect(ordersSaid({ unclear: [] }, name, "the molecule")).toBeNull();
  });

  /** What is said of a structure written by its bonds' lengths (testing/byLengths), given a SMILES: its atoms called by element and number, or why it is refused. `out`, its bonds to a residue: the atom's number, and the residue's atom. */
  const given = (atoms: string, bonds: string, smiles: string, out: [number, string][] = []): string | null => {
    const f = byLengths(atoms, bonds);
    const its = (i: number) => `${f.atoms[i].el}${i + 1}`;
    const [called, to] = [out.length ? "the ligand" : "the molecule", out.map(([n, to]) => ({ atom: n - 1, to }))];
    try {
      return ordersSaid(ordersFromSmiles(f.atoms, f.bonds, smiles, called, out.length ? { out: to, name: its } : undefined), its, called, to)?.replace(/^The bond orders are given\. /, "") ?? null;
    } catch (e) {
      return `refused: ${(e as Error).message}`;
    }
  };
  const another = " The molecule may be another compound than the SMILES's, or its coordinates may be rough there.";
  const ring = (d: number) => `1-2:${d} 2-3:${d} 3-4:${d} 4-5:${d} 5-6:${d} 6-1:${d}`;

  it("a SMILES of another compound of the same skeleton: which bonds have other lengths, and nothing for the molecule's own", () => {
    const [cyclohexane, benzene] = [ring(1.53), ring(1.39)];
    expect(given("C C C C C C", cyclohexane, "C1CCCCC1")).toBeNull();
    expect(given("C C C C C C", cyclohexane, "c1ccccc1")).toBe(`The ring of C1, C2, C3, C4, C5 and C6 has the bond lengths of single bonds, where the SMILES has aromatic bonds.${another}`);
    expect(given("C C C C C C", benzene, "c1ccccc1")).toBeNull();
    expect(given("C C C C C C", benzene, "C1CCCCC1")).toBe(`The ring of C1, C2, C3, C4, C5 and C6 has the bond lengths of aromatic bonds, where the SMILES has single bonds.${another}`);

    const [ethylamine, acetonitrile] = ["1-2:1.52 2-3:1.47", "1-2:1.46 2-3:1.14"];
    expect(given("C C N", ethylamine, "CCN")).toBeNull();
    expect(given("C C N", ethylamine, "CC#N")).toBe(`C2-N3 is 1.47 Å long, the length of a single bond, where the SMILES has a triple one.${another}`);
    expect(given("C C N", acetonitrile, "CC#N")).toBeNull();
    expect(given("C C N", acetonitrile, "CCN")).toBe(`C2-N3 is 1.14 Å long, the length of a triple bond, where the SMILES has a single one.${another}`);

    const acid = (cc: number, middle: number) => `1-2:1.31 2-3:1.21 2-4:${cc} 4-5:${middle} 5-6:${cc} 6-7:1.21 6-8:1.31`;
    expect(given("O C O C C C O O", acid(1.51, 1.52), "OC(=O)CCC(=O)O")).toBeNull();
    expect(given("O C O C C C O O", acid(1.51, 1.52), "OC(=O)C=CC(=O)O")).toBe(`C4-C5 is 1.52 Å long, the length of a single bond, where the SMILES has a double one.${another}`);
    expect(given("O C O C C C O O", acid(1.48, 1.33), "OC(=O)C=CC(=O)O")).toBeNull();
    expect(given("O C O C C C O O", acid(1.48, 1.33), "OC(=O)CCC(=O)O")).toBe(`C4-C5 is 1.33 Å long, the length of a double bond, where the SMILES has a single one.${another}`);
  });

  it("several of them by the one farthest off, the rest counted; a ring and what is beside it apart", () => {
    // (hexane, given 2,4-hexadiene's; cyclohexanone, given phenol's; benzonitrile, given cyclohexylmethylamine's)
    expect(given("C C C C C C", "1-2:1.53 2-3:1.54 3-4:1.53 4-5:1.53 5-6:1.53", "CC=CC=CC")).toBe(`The lengths of 2 bonds do not fit the SMILES, C2-C3 most of all: 1.54 Å, the length of a single bond, where the SMILES has a double one.${another}`);
    expect(given("C C C C C C O", `${ring(1.53)} 1-7:1.21`, "Oc1ccccc1")).toBe(`The ring of C1, C2, C3, C4, C5 and C6 has the bond lengths of single bonds, where the SMILES has aromatic bonds.${another}`);
    expect(given("C C C C C C C N", `${ring(1.39)} 1-7:1.44 7-8:1.14`, "NCC1CCCCC1")).toBe(`Most bond lengths do not fit the SMILES, C7-N8 most of all: 1.14 Å, the length of a triple bond, where the SMILES has a single one.${another}`);
  });

  it("a ring, and two bonds beside it that are not most of the molecule's", () => {
    // (undecylcyclohexane, given a phenyl and two double bonds in the chain)
    const chain = Array.from({ length: 11 }, (_, k) => `${6 + k}-${7 + k}:1.53`).join(" ");
    expect(given(Array.from({ length: 17 }, () => "C").join(" "), `${ring(1.53)} ${chain}`, "c1ccccc1CC=CC=CCCCCCC")).toBe(`The ring of C1, C2, C3, C4, C5 and C6 has the bond lengths of single bonds, where the SMILES has aromatic bonds. The lengths of 2 other bonds do not fit the SMILES, C8-C9 most of all: 1.53 Å, the length of a single bond, where the SMILES has a double one.${another}`);
  });

  it("a ligand bonded to a residue, given the SMILES of what it was before: that bond first", () => {
    // (an acrylamide a cysteine has added to; and a vinyl's carbon that is bonded to one and keeps its double bond)
    const amide = (cc: number) => `1-2:${cc} 2-3:1.52 3-4:1.23 3-5:1.34 5-6:1.46`;
    const cys: [number, string][] = [[1, "SG of CYS 797 (A)"]];
    expect(given("C C C O N C", amide(1.53), "C=CC(=O)NC", cys)).toBe("C1 is bonded to SG of CYS 797 (A), and C1-C2 is 1.53 Å long, the length of a single bond, where the SMILES has a double one: write the SMILES as it is bonded.");
    expect(given("C C C O N C", amide(1.53), "CCC(=O)NC", cys)).toBeNull();
    expect(given("C C C O N C", amide(1.53), "[CH2]CC(=O)NC", cys)).toBeNull();
    expect(given("C C C O N C", amide(1.33), "C=CC(=O)NC", cys)).toBeNull();
    // (a double bond there that the SMILES has as a single one is none the residue was added to)
    expect(given("C C C O N C", amide(1.33), "CCC(=O)NC", cys)).toBe("C1-C2 is 1.33 Å long, the length of a double bond, where the SMILES has a single one. The ligand may be another compound than the SMILES's, or its coordinates may be rough there.");
    // (with its hydrogens the SMILES is refused, by that bond too)
    const hydrogens = " 1-7:1.09 1-8:1.09 2-9:1.09 2-10:1.09 5-11:1.01 6-12:1.09 6-13:1.09 6-14:1.09";
    const all = "C C C O N C H H H H H H H H";
    expect(given(all, amide(1.53) + hydrogens, "C=CC(=O)NC", cys)).toBe("refused: C1 is bonded to SG of CYS 797 (A): write the SMILES as it is bonded. Its 2nd atom, C, has 1 H there and 2 H in the ligand");
    expect(given(all, amide(1.53) + hydrogens, "CCC(=O)NC", cys)).toBeNull();
  });

  it("hydrogens on N, O, S and P that the file lacks: every such atom, in one sentence", () => {
    const [it, them] = [" The file may leave it out, or the molecule be another tautomer or protonated another way.", " The file may leave them out, or the molecule be another tautomer or protonated another way."];
    // (glycine as its zwitterion, its hydrogens on N alone in the file)
    const glycine = ["N C C O O H H H", "1-2:1.48 2-3:1.52 3-4:1.25 3-5:1.26 1-6:1.02 1-7:1.02 1-8:1.02"] as const;
    expect(given(...glycine, "[NH3+]CC(=O)[O-]")).toBeNull();
    expect(given(...glycine, "[NH3+]CC(=O)O")).toBe(`O5 has no hydrogen in the file, and the SMILES gives it one.${it}`);
    // (acetoacetamide: its NH2's in the file; as its enol, the O that would have the H)
    const amide = "C C O C C O N H H";
    expect(given(amide, "1-2:1.50 2-3:1.21 2-4:1.51 4-5:1.52 5-6:1.23 5-7:1.33 7-8:1.01 7-9:1.01", "CC(=O)CC(=O)N")).toBeNull();
    expect(given(amide, "1-2:1.49 2-3:1.34 2-4:1.36 4-5:1.44 5-6:1.25 5-7:1.34 7-8:1.01 7-9:1.01", "CC(O)=CC(=O)N")).toBe(`O3 has no hydrogen in the file, and the SMILES gives it one.${it}`);
    // (several; one that has some; 1,2-ethanediamine with one NH2 of two; aminoacetonitrile beside it, whose N has none to show)
    expect(given("O C C N C O H H", "1-2:1.42 2-3:1.52 3-4:1.47 3-5:1.52 5-6:1.42 4-7:1.02 4-8:1.02", "OCC(N)CO")).toBe(`O1 and O6 have no hydrogen in the file, and the SMILES gives them one each.${them}`);
    expect(given("N C C O H", "1-2:1.47 2-3:1.52 3-4:1.42 1-5:1.02", "NCCO")).toBe(`N1 and O4 have fewer hydrogens in the file than the SMILES gives them: N1 1 of 2 and O4 none of 1.${them}`);
    expect(given("N C C N C C O H", "1-2:1.47 2-3:1.52 3-4:1.47 4-5:1.47 5-6:1.52 6-7:1.42 4-8:1.02", "NCCNCCO")).toBe(`N1 and O7 have fewer hydrogens in the file than the SMILES gives them: N1 none of 2 and O7 none of 1.${them}`);
    expect(given("N C C N H H", "1-2:1.47 2-3:1.52 3-4:1.47 1-5:1.02 1-6:1.02", "NCCN")).toBe(`N4 has no hydrogen in the file, and the SMILES gives it 2.${them}`);
    expect(given("N C C N H H", "1-2:1.47 2-3:1.47 3-4:1.14 1-5:1.02 1-6:1.02", "NCC#N")).toBeNull();
    // (a file with none shows none: the SMILES's word, nothing to say; nor of a crystal's water, whose compound has its own)
    expect(given("N C C O", "1-2:1.47 2-3:1.52 3-4:1.42", "NCCO")).toBeNull();
    expect(given("N C H H O", "1-2:1.47 1-3:1.02 1-4:1.02", "CN.O")).toBeNull();
  });

  it("like metals written as ions apart: the higher charge by the anions bonded to each, whatever the order of the text", () => {
    const orders = ["[Fe+2].[Fe+3].[Cl-].[Cl-].[Cl-].[Cl-].[Cl-]", "[Cl-].[Cl-].[Fe+3].[Fe+2].[Cl-].[Cl-].[Cl-]"];
    // (FeCl2 beside FeCl3; and the two with one chloride between them and two each of their own)
    for (const smiles of orders) expect(given("Fe Cl Cl Fe Cl Cl Cl", "1-2:2.2 1-3:2.2 4-5:2.2 4-6:2.2 4-7:2.2", smiles)).toBe("The SMILES writes Fe1 and Fe4 apart from their ligands, and does not say which has which charge: Fe1 is given 2+ and Fe4 3+, by the charges of the anions bonded to each.");
    for (const smiles of orders) expect(given("Fe Cl Cl Cl Fe Cl Cl", "1-2:2.2 1-3:2.2 1-4:2.4 4-5:2.4 5-6:2.2 5-7:2.2", smiles)).toBe("The SMILES writes Fe1 and Fe5 apart from their ligands, and does not say which has which charge: Fe1 is given 3+ and Fe5 2+.");
  });

  it("atoms near a metal by distance alone, and two metals near each other", () => {
    expect(given("C C O O Na", "1-2:1.51 2-3:1.25 2-4:1.26 3-5:2.35 4-5:2.36 2-5:2.69", "CC(=O)[O-].[Na+]")).toBe("C2 lies near Na5, and has no electron pair to lend it: the two are not bonded.");
    expect(given("C C O O Na", "1-2:1.51 2-3:1.25 2-4:1.26 3-5:2.35 4-5:2.36", "CC(=O)[O-].[Na+]")).toBeNull();
    expect(given("Fe Fe S S", "1-2:2.7 1-3:2.2 2-3:2.2 1-4:2.2 2-4:2.2", "[Fe+2].[Fe+2].[S-2].[S-2]")).toBe("Fe1 and Fe2 lie as near each other as bonded metals, and the SMILES writes them apart: they stay bonded, by a single bond.");
  });

  it("two electrons in no bond, of which the SMILES does not say whether they are paired", () => {
    expect(given("C N C C N C C", "1-2:1.36 2-3:1.39 3-4:1.34 4-5:1.39 5-1:1.36 2-6:1.46 5-7:1.46", "[C]1N(C)C=CN1C")).toBe("C1 has two electrons in no bond, and the SMILES does not say whether they are paired: it is taken as a triplet.");
    // (the same carbene on silver: its two are the pair it lends, and its C-N as short as before)
    expect(given("C N C C N C C Ag", "1-2:1.36 2-3:1.39 3-4:1.34 4-5:1.39 5-1:1.36 2-6:1.46 5-7:1.46 1-8:2.08", "[C]1N(C)C=CN1C.[Ag+]")).toBeNull();
    // (one unpaired electron leaves nothing to say: nitric oxide, a nitroxide)
    expect(given("N O", "1-2:1.15", "[N]=O")).toBeNull();
    expect(given("C N C O", "1-2:1.47 2-3:1.47 2-4:1.28", "CN(C)[O]")).toBeNull();
  });

  it("a charge that a group alike could as well have", () => {
    const by = "alike in the SMILES, and the file shows no hydrogen to tell them by.";
    const citrate = ["C O O C C O C O O C C O O", "1-2:1.24 1-3:1.28 1-4:1.52 4-5:1.53 5-6:1.43 5-7:1.54 7-8:1.24 7-9:1.28 5-10:1.53 10-11:1.52 11-12:1.24 11-13:1.28"] as const;
    expect(given(...citrate, "OC(=O)CC(O)(CC(=O)[O-])C(=O)O")).toBe(`The minus charge on O3 could as well be on O13: these groups are ${by}`);
    // (all three; and the middle one alone, which is like no other)
    expect(given(...citrate, "[O-]C(=O)CC(O)(CC(=O)[O-])C(=O)[O-]")).toBeNull();
    expect(given(...citrate, "OC(=O)CC(O)(CC(=O)O)C(=O)[O-]")).toBeNull();
    expect(given("C O P O O O", "1-2:1.43 2-3:1.60 3-4:1.48 3-5:1.52 3-6:1.57", "COP(=O)(O)[O-]")).toBe(`The minus charge on O5 could as well be on O6: these groups are ${by}`);
    expect(given("N C C N", "1-2:1.49 2-3:1.52 3-4:1.47", "[NH3+]CCN")).toBe(`The plus charge on N1 could as well be on N4: these groups are ${by}`);
    // (methyl isocyanide, its two carbons on one nitrogen)
    expect(given("C N C", "1-2:1.43 2-3:1.16", "C[N+]#[C-]")).toBeNull();
    // (the diamine's hydrogens in the file; oxalic acid's anion with its one; an acetate's own two oxygens)
    expect(given("N C C N H H H H H", "1-2:1.47 2-3:1.52 3-4:1.49 1-5:1.01 1-6:1.01 4-7:1.02 4-8:1.02 4-9:1.02", "[NH3+]CCN")).toBeNull();
    expect(given("O C O C O O H", "1-2:1.31 2-3:1.21 2-4:1.54 4-5:1.25 4-6:1.25 1-7:0.98", "OC(=O)C(=O)[O-]")).toBeNull();
    expect(given("C C O O", "1-2:1.51 2-3:1.25 2-4:1.26", "CC(=O)[O-]")).toBeNull();
    // (a carbanion and a carbocation; a charge of two; two nitrogens of a triamine)
    expect(given("C C C C", "1-2:1.53 2-3:1.53 3-4:1.53", "[CH2-]CCC")).toBe(`The minus charge on C1 could as well be on C4: these groups are ${by}`);
    expect(given("C C C C", "1-2:1.53 2-3:1.53 3-4:1.53", "[CH2+]CCC")).toBe(`The plus charge on C1 could as well be on C4: these groups are ${by}`);
    expect(given("O O Na Na", "", "O.[O-2].[Na+].[Na+]")).toBe(`The 2− charge on O2 could as well be on O1: these groups are ${by}`);
    // (of an oxide and a hydroxide at bonds alike; at vanadyl's two lengths they are told)
    expect(given("V O O", "1-2:1.85 1-3:1.85", "[V+4].[O-2].[OH-]")).toBe(`The 2− charge on O2 could as well be on O3: these groups are ${by}`);
    for (const smiles of ["[V+4].[O-2].[OH-]", "[V+4].[OH-].[O-2]", "[V+4].[O-2].O"]) expect(given("V O O", "1-2:1.98 1-3:1.60", smiles), smiles).toBeNull();
    // (two charges on three acids alike: only the third is another place)
    const three = ["C C C C C C C O O C O O C O O", "1-2:1.39 2-3:1.39 3-4:1.39 4-5:1.39 5-6:1.39 6-1:1.39 1-7:1.50 7-8:1.25 7-9:1.27 3-10:1.50 10-11:1.25 10-12:1.27 5-13:1.50 13-14:1.25 13-15:1.27"] as const;
    expect(given(`${three[0]} Zn`, `${three[1]} 9-16:1.95`, "OC(=O)c1cc(C(=O)[O-])cc(C(=O)[O-])c1.[Zn+2]")).toMatch(/^The minus charge on (O12 could as well be on O15|O15 could as well be on O12): these groups are /);
    expect(given(...three, "OC(=O)c1cc(C(=O)[O-])cc(C(=O)[O-])c1")).toMatch(/^The minus charges on (O9 and O12 could as well be on O15|O9 and O15 could as well be on O12|O12 and O15 could as well be on O9): these groups are /);
    expect(given("N C C N C C N", "1-2:1.48 2-3:1.52 3-4:1.47 4-5:1.47 5-6:1.52 6-7:1.48", "[NH3+]CCNCCN")).toBe(`The plus charge on N1 could as well be on N7: these groups are ${by}`);
    // (the bonds beside them say where it is: an allyl anion's end from its methyl, a phenolate's oxygen from a phenol's, an ylide's carbon from its P's methyls)
    expect(given("C C C C", "1-2:1.38 2-3:1.40 3-4:1.51", "[CH2-]C=CC")).toBeNull();
    const phenolate = ["C C C C C C O O", "1-2:1.42 2-3:1.38 3-4:1.40 4-5:1.40 5-6:1.38 6-1:1.42 1-7:1.27 4-8:1.38"] as const;
    expect(given(...phenolate, "[O-]c1ccc(O)cc1")).toBeNull();
    expect(given(...phenolate, "Oc1ccc([O-])cc1")).toBeNull();
    for (const smiles of ["[CH2-][P+](C)(C)C", "C[P+](C)(C)[CH2-]"]) expect(given("P C C C C", "1-2:1.80 1-3:1.66 1-4:1.80 1-5:1.80", smiles), smiles).toBeNull();
    // (the metal it is on does, where the other is on none; and does not, where both are on it alike)
    expect(given("O C C O Zn", "1-2:1.42 2-3:1.52 3-4:1.42 4-5:1.95", "[O-]CCO.[Zn+2]")).toBeNull();
    expect(given("O C C O Zn", "1-2:1.42 2-3:1.52 3-4:1.42 1-5:2.05 4-5:2.05", "[O-]CCO.[Zn+2]")).toBe(`The minus charge on O1 could as well be on O4: these groups are ${by}`);
  });

  it("an unpaired electron that a group alike could as well have", () => {
    const by = "alike in the SMILES, and the file shows no hydrogen to tell them by.";
    expect(given("C C C C", "1-2:1.53 2-3:1.53 3-4:1.53", "[CH2]CCC")).toBe(`The unpaired electron on C1 could as well be on C4: these groups are ${by}`);
    expect(given("N C C N", "1-2:1.47 2-3:1.52 3-4:1.47", "[NH]CCN")).toBe(`The unpaired electron on N1 could as well be on N4: these groups are ${by}`);
    // (a nitroxide's oxygen, by the shorter of the two bonds, which are too near each other to say it plainly)
    for (const smiles of ["CN([O])CCCCN(O)C", "CN(O)CCCCN([O])C"]) expect(given("C N O C C C C N O C", "1-2:1.46 2-3:1.28 2-4:1.47 4-5:1.52 5-6:1.52 6-7:1.52 7-8:1.46 8-9:1.45 8-10:1.46", smiles)).toBe(`The unpaired electron on O3 could as well be on O9: these groups are ${by}`);
    // (two of a 1,3-diradical, one kind each)
    expect(given("C C C C", "1-2:1.5 2-3:1.5 3-4:1.5", "[CH2]C[CH]C")).toBe(`The unpaired electron on C1 could as well be on C4: these groups are ${by} The unpaired electron on C3 could as well be on C2: these groups are ${by}`);
    // (a semiquinone's, by bonds that do; an ethyl radical's hydrogens in the file)
    expect(given("C C C C C C O O", "1-2:1.44 2-3:1.37 3-4:1.41 4-5:1.41 5-6:1.37 6-1:1.44 1-7:1.26 4-8:1.37", "[O]c1ccc(O)cc1")).toBeNull();
    expect(given("C C H H H H H", "1-2:1.49 1-3:1.08 1-4:1.08 2-5:1.09 2-6:1.09 2-7:1.09", "[CH2]C")).toBeNull();
  });

  it("a double bond that is as long as a triple one", () => {
    expect(given("Fe C O", "1-2:1.8 2-3:1.14", "[Fe+2].[C]=O")).toBe("C2-O3 is 1.14 Å long, the length of a triple bond, where the SMILES has a double one. The molecule may be another compound than the SMILES's, or its coordinates may be rough there.");
    expect(given("Fe C O", "1-2:1.8 2-3:1.14", "[Fe+2].[C-]#[O+]")).toBeNull();
  });

  it("a bond to a metal that the SMILES has no electrons for: it stays", () => {
    const said = (atom: string) => `${atom} is as near Fe1 as a bonded atom, and has no electrons in the SMILES for a bond to it: the SMILES and the molecule do not agree there. The two stay bonded.`;
    expect(given("Fe C O", "1-2:1.8 2-3:1.21", "[Fe+2].C=O")).toBe(said("C2"));
    expect(given("Fe C N", "1-2:1.9 2-3:1.15", "[Fe+2].C#N")).toBe(said("C2"));
    expect(given("Fe C N", "1-2:1.9 2-3:1.15", "[Fe+2].[C-]#N")).toBeNull();
  });

  it("a ring some of whose bonds alone disagree: how many", () => {
    const others = "The molecule may be another compound than the SMILES's, or its coordinates may be rough there.";
    // (cyclohexene as benzene: its C=C and the two beside it are none of them as long as those of its three CH2)
    expect(given("C C C C C C", "1-2:1.34 2-3:1.50 3-4:1.53 4-5:1.53 5-6:1.53 6-1:1.50", "c1ccccc1")).toBe(`3 of the 6 bonds of the ring of C1, C2, C3, C4, C5 and C6 have the length of a single bond, where the SMILES has aromatic bonds. ${others}`);
  });

  it("what of the SMILES is not compared: a metal's arrangement, isotopes", () => {
    expect(given("Pt Cl Cl N N", "1-2:2.3 1-3:2.3 1-4:2.05 1-5:2.05", "[Cl-][Pt@SP1+2]([Cl-])(<-N)<-N")).toBe("How the ligands stand round Pt1 is not compared with the SMILES.");
    expect(given("C C O", "1-2:1.52 2-3:1.43", "[13CH3]CO")).toBe("The isotopes of the SMILES are left out.");
  });
});
