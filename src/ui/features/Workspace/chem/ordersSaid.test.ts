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

  it("H2 at a metal by its bond: that is what it lends, and nothing is said", () => {
    for (const smiles of ["[W].[H][H]", "[H][H].[W]"]) expect(given("W H H", "1-2:1.89 1-3:1.89 2-3:0.82", smiles), smiles).toBeNull();
  });

  it("two electrons in no bond, of which the SMILES does not say whether they are paired", () => {
    expect(given("C C C", "1-2:1.50 2-3:1.50", "C[C]C")).toBe("C2 has two electrons in no bond, and the SMILES does not say whether they are paired: it is taken as a triplet.");
    // (a carbene between two nitrogens is a singlet, as it is drawn: nothing to say)
    expect(given("C N C C N C C", "1-2:1.36 2-3:1.39 3-4:1.34 4-5:1.39 5-1:1.36 2-6:1.46 5-7:1.46", "[C]1N(C)C=CN1C")).toBeNull();
    // (one such ring and its dihydro ring, alike in every length: the pair is the one's or the other's, and no electron is unpaired)
    const two = given("C N C C C N C C N C C N C C", "1-2:1.40 2-3:1.46 2-4:1.40 4-5:1.34 5-6:1.40 6-1:1.40 6-7:1.46 7-8:1.53 8-9:1.46 9-10:1.40 10-11:1.34 11-12:1.40 12-13:1.46 12-14:1.40 14-9:1.40", "[C]1N(C)C=CN1CCN2C=CN(C)C2");
    expect(two).toMatch(/electron pair on C1 could as well be on C14/);
    expect(two).not.toMatch(/unpaired|triplet/);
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
    // (of an oxide and a hydroxide at bonds alike)
    expect(given("V O O", "1-2:1.85 1-3:1.85", "[V+4].[O-2].[OH-]")).toBe(`The 2− charge on O2 could as well be on O3: these groups are ${by}`);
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

  const by = "alike in the SMILES, and the file shows no hydrogen to tell them by.";
  const could = (on: string, or: string) => `The minus charge on ${on} could as well be on ${or}: these groups are ${by}`;
  const decided = (on: string, metal: string, or: string, what = "minus charge") => `The ${what} is given to ${on} for its bond to ${metal}, and could be on ${or} as well: these groups are ${by}`;

  it("a charge that a metal decides for: a group alike is said where a metal holds it as well, by whichever of its atoms", () => {
    /** Either of the two charged: whichever bond to a metal is the shorter by a hair. */
    const either = (a: string, b: string) => [could(a, b), could(b, a)];
    // (hydrogen malonate on one copper by an oxygen of each end; hydrogen terephthalate and the hydroquinone's anion, a metal at each end)
    expect(either("O2", "O5")).toContain(given("C O O C O O C Cu", "1-2:1.26 1-3:1.26 4-5:1.26 4-6:1.26 1-7:1.52 4-7:1.52 2-8:1.95 5-8:1.95", "[Cu+2].OC(=O)CC(=O)[O-]"));
    const benzene = "1-2:1.39 2-3:1.39 3-4:1.39 4-5:1.39 5-6:1.39 6-1:1.39";
    expect(either("O8", "O11")).toContain(given("C C C C C C C O O C O O Zn Zn", `${benzene} 1-7:1.50 7-8:1.26 7-9:1.26 4-10:1.50 10-11:1.26 10-12:1.26 8-13:1.96 11-14:1.96`, "[Zn+2].[Zn+2].OC(=O)c1ccc(cc1)C(=O)[O-]"));
    expect(either("O7", "O8")).toContain(given("C C C C C C O O Na Na", `${benzene} 1-7:1.34 4-8:1.34 7-9:2.35 8-10:2.35`, "[Na+].[Na+].Oc1ccc([O-])cc1"));
    // (benzene-1,3,5-tricarboxylic acid's anion with a sodium at one, two and three of its ends)
    const trimesate = (sodiums: string, n: number) =>
      given(`C C C C C C C O O C O O C O O${" Na".repeat(n)}`, `${benzene} 1-7:1.50 7-8:1.26 7-9:1.26 3-10:1.50 10-11:1.26 10-12:1.26 5-13:1.50 13-14:1.26 13-15:1.26 ${sodiums}`, `${"[Na+].".repeat(n)}OC(=O)c1cc(cc(c1)C(=O)O)C(=O)[O-]`);
    expect(trimesate("8-16:2.35", 1)).toBeNull();
    expect(either("O8", "O11")).toContain(trimesate("8-16:2.35 11-17:2.35", 2));
    expect([could("O8", "O11 or O14"), could("O11", "O8 or O14"), could("O14", "O8 or O11")]).toContain(trimesate("8-16:2.35 11-17:2.35 14-18:2.35", 3));
    // (hydrogen citrate, a sodium on each of its two arms)
    const citrate = ["C O C O O C C O O C C O O Na Na", "1-2:1.43 1-3:1.54 3-4:1.25 3-5:1.25 1-6:1.53 6-7:1.52 7-8:1.25 7-9:1.25 1-10:1.53 10-11:1.52 11-12:1.25 11-13:1.25 8-14:2.3 12-15:2.3"] as const;
    expect(either("O8", "O12")).toContain(given(...citrate, "[Na+].[Na+].OC(=O)CC(O)(CC(=O)[O-])C(=O)[O-]"));
    // (hydrogen succinate, a potassium at each end: by the shorter of two bonds where they are plainly not alike, and that is said)
    const succinate = (a: number, b: number) => given("O C O C C C O O K K", `1-2:1.25 2-3:1.25 2-4:1.51 4-5:1.52 5-6:1.51 6-7:1.25 6-8:1.25 1-9:${a} 7-10:${b}`, "[K+].[K+].OC(=O)CCC(=O)[O-]");
    expect(either("O1", "O7")).toContain(succinate(2.75, 2.75));
    expect(succinate(2.75, 2.8)).toBe(could("O1", "O7"));
    for (const longer of [2.9, 3.2]) expect(succinate(2.75, longer), `${longer}`).toBe(decided("O1", "K9", "O7"));
    expect(succinate(2.95, 2.75)).toBe(decided("O7", "K10", "O1"));
  });

  it("a charge that metals decide for where they hold both groups: the other is said, whatever the metals and however long their bonds", () => {
    // (a hydroxide and a water: at a potassium or caesium and at a zinc or iron, on that; at two of one metal, by the shorter bond; at one)
    const water = (m1: string, d1: number, m2: string, d2: number, smiles: string) => given(`${m1} O ${m2} O`, `1-2:${d1} 3-4:${d2}`, smiles);
    for (const [m1, q1, d1, m2, q2, d2] of [["K", "+", 2.65, "Fe", "+3", 2.0], ["Cs", "+", 3.0, "Fe", "+3", 2.0], ["K", "+", 2.65, "Zn", "+2", 1.95], ["K", "+", 2.65, "Zn", "+2", 2.1], ["Ca", "+2", 2.3, "Zn", "+2", 2.1], ["Na", "+", 2.3, "Mg", "+2", 2.2]] as const)
      for (const smiles of [`[${m1}${q1}].[${m2}${q2}].[OH-].O`, `O.[OH-].[${m2}${q2}].[${m1}${q1}]`]) expect(water(m1, d1, m2, d2, smiles), smiles).toBe(decided("O4", `${m2}3`, "O2"));
    for (const [m, q, d1, d2] of [["K", "+", 2.75, 2.9], ["Na", "+", 2.35, 2.5], ["Mg", "+2", 2.05, 2.2], ["Zn", "+2", 1.9, 2.1]] as const) expect(water(m, d1, m, d2, `[${m}${q}].[${m}${q}].[OH-].O`), m).toBe(decided("O2", `${m}1`, "O4"));
    for (const smiles of ["[V+4].[O-2].[OH-]", "[V+4].[OH-].[O-2]"]) expect(given("V O O", "1-2:1.98 1-3:1.60", smiles), smiles).toBe(decided("O3", "V1", "O2", "2− charge"));
    // (an ethyl's CH3 that lies near the metal and is not bonded to it is no other place)
    expect(given("Ti C C", "1-2:2.1 2-3:1.52 1-3:2.5", "[Ti+4].[CH2-]C")).toBe("C3 lies near Ti1, and has no electron pair to lend it: the two are not bonded.");
    // (a zinc and a copper, of one charge: neither before the other but by its bond, each measured by its own single bond; a hydroxide between the two before a water at one)
    expect(water("Zn", 2.0, "Cu", 1.95, "[Zn+2].[Cu+2].[OH-].O")).toBe(could("O2", "O4"));
    expect(water("Zn", 2.0, "Cu", 1.95, "O.[OH-].[Cu+2].[Zn+2]")).toBe(could("O2", "O4"));
    expect(water("Zn", 2.1, "Cu", 1.9, "[Zn+2].[Cu+2].[OH-].O")).toBe(decided("O4", "Cu3", "O2"));
    expect(given("Zn O Cu O", "1-2:1.95 2-3:1.95 1-4:2.0", "[Zn+2].[Cu+2].[OH-].O")).toBe(`The minus charge is given to O2 for its bonds to Zn1 and Cu3, and could be on O4 as well: these groups are ${by}`);
    // (irons of two charges, taken together, before a copper of the lower)
    for (const smiles of ["[Fe+2].[Fe+3].[Cu+2].[OH-].O.O.[Cl-].[Cl-].[Cl-]", "[Fe+3].[Fe+2].[Cu+2].[OH-].O.O.[Cl-].[Cl-].[Cl-]"]) expect(given("Cu O Fe O Fe O Cl Cl Cl", "1-2:1.9 3-4:2.1 5-6:2.4 3-7:2.2 3-8:2.2 3-9:2.2", smiles)).toContain(`The minus charge is given to O4 for its bond to Fe3, and could be on O2 or O6 as well: `);
    // (acetate and acetic acid, hydrogen succinate and two phosphoric acids' groups, one of each at a potassium and the other at a zinc: C-O and P-O alike, on the zinc's; told by them, on those they tell, with nothing said)
    const acids = (a: string, b: string) => given("K O C O C Zn O C O C", `1-2:2.65 2-3:${a.split(" ")[0]} 3-4:${a.split(" ")[1]} 3-5:1.51 6-7:2.1 7-8:${b.split(" ")[0]} 8-9:${b.split(" ")[1]} 8-10:1.51`, "[K+].[Zn+2].CC(=O)O.CC(=O)[O-]");
    expect(acids("1.25 1.25", "1.25 1.25")).toBe(decided("O7", "Zn6", "O2"));
    expect(acids("1.21 1.32", "1.25 1.25")).toBeNull();
    expect(acids("1.25 1.25", "1.21 1.32")).toBeNull();
    expect(given("O C O C C C O O K Zn", "1-2:1.25 2-3:1.25 2-4:1.51 4-5:1.52 5-6:1.51 6-7:1.25 6-8:1.25 1-9:2.65 7-10:2.1", "[K+].[Zn+2].OC(=O)CCC(=O)[O-]")).toBe(decided("O7", "Zn10", "O1"));
    const phosphonates = (a: string, b: string) => {
      const [p, q] = [a.split(" "), b.split(" ")];
      return given("C P O O O C P O O O K Zn", `1-2:1.80 2-3:${p[0]} 2-4:${p[1]} 2-5:${p[2]} 6-7:1.80 7-8:${q[0]} 7-9:${q[1]} 7-10:${q[2]} 3-11:2.7 8-12:2.0`, "[K+].[Zn+2].CP(=O)(O)O.CP(=O)(O)[O-]");
    };
    expect(phosphonates("1.53 1.53 1.53", "1.53 1.53 1.53")).toBe(decided("O8", "Zn12", "O3"));
    expect(phosphonates("1.48 1.56 1.56", "1.50 1.50 1.58")).toBeNull();
    // (two of three charged: the two at zincs, however long a bond, before the one at a potassium)
    expect(given("K O Zn O Zn O", "1-2:2.6 3-4:2.4 5-6:1.9", "[K+].[Zn+2].[Zn+2].[OH-].[OH-].O")).toBe(`The minus charges are given to O4 and O6 for their bonds to Zn3 and Zn5, and could be on O2 as well: these groups are ${by}`);
  });

  it("a charge where metals hold both groups, by however many atoms each: the other is said, and of the atoms with the charges only one bonded to a metal is given as bonded", () => {
    const metals = (n: number, d: number, at: readonly number[]) => at.map((o, k) => `${o}-${n + k}:${d}`).join(" ");
    // (a carbonate by two of its oxygens and a hydrogencarbonate by one; at three zincs, the one's bond much the shorter or not, and at two potassiums and a zinc)
    const carbonates = (m: string, two: number, one: number, smiles: string) => given(`C O O O C O O O ${m}`, `1-2:1.28 1-3:1.28 1-4:1.28 5-6:1.28 5-7:1.28 5-8:1.28 ${metals(9, two, [2, 3])} 6-11:${one}`, `${smiles}.[O-]C(=O)[O-].OC(=O)[O-]`);
    const oneOf = (on: string, metal: string, or: string) => new RegExp(`^The minus charge is given to O${on} for its bond to ${metal}, and could be on O${or} as well: these groups are alike`);
    for (const [two, one] of [[2.0, 2.0], [2.3, 1.85]] as const) expect(carbonates("Zn Zn Zn", two, one, "[Zn+2].[Zn+2].[Zn+2]")).toMatch(oneOf("[23]", "Zn(9|10)", "[78]"));
    expect(carbonates("K K Zn", 2.7, 1.95, "[K+].[K+].[Zn+2]")).toMatch(oneOf("[23]", "K(9|10)", "[78]"));
    // (a phosphate of two charges beside one of one, a sulfate beside a hydrogensulfate)
    const fours = (el: string, d: number, m: string, two: number, one: number, smiles: string) =>
      given(`${el} O O O O ${el} O O O O ${m}`, `${[2, 3, 4, 5].map((o) => `1-${o}:${d} 6-${o + 5}:${d}`).join(" ")} ${metals(11, two, [2, 3])} 7-13:${one}`, smiles);
    expect(fours("P", 1.53, "Zn Zn Zn", 2.0, 1.95, "[Zn+2].[Zn+2].[Zn+2].OP(=O)([O-])[O-].OP(=O)(O)[O-]")).toMatch(oneOf("[23]", "Zn1[12]", "([89]|10)"));
    expect(fours("P", 1.53, "K K Zn", 2.75, 1.95, "[K+].[K+].[Zn+2].OP(=O)([O-])[O-].OP(=O)(O)[O-]")).toMatch(oneOf("[23]", "K1[12]", "([89]|10)"));
    expect(fours("S", 1.48, "Cu Cu Cu", 2.0, 1.95, "[Cu+2].[Cu+2].[Cu+2].[O-]S(=O)(=O)[O-].OS(=O)(=O)[O-]")).toMatch(oneOf("[23]", "Cu1[12]", "([89]|10)"));
    // (a phosphonate's two charges, one oxygen at a zinc, beside its acid at another; the same with the other at none, and the lengths for it)
    const phosphonates = (a: string, b: string, more: string, smiles: string) => {
      const [p, q] = [a.split(" "), b.split(" ")];
      return given(`C P O O O C P O O O Zn${more ? " Zn" : ""}`, `1-2:1.80 2-3:${p[0]} 2-4:${p[1]} 2-5:${p[2]} 6-7:1.80 7-8:${q[0]} 7-9:${q[1]} 7-10:${q[2]} 3-11:1.95${more}`, `${smiles}.CP(=O)([O-])[O-].CP(=O)(O)O`);
    };
    expect(phosphonates("1.53 1.53 1.53", "1.53 1.53 1.53", " 8-12:2.15", "[Zn+2].[Zn+2]")).toMatch(/^The minus charge is given to O3 for its bond to Zn11, and could be on O8 or O(9|10) as well: /);
    expect(phosphonates("1.50 1.57 1.57", "1.52 1.52 1.52", "", "[Zn+2]")).toMatch(/^The minus charge is given to O3, which is bonded to Zn11, but the bond lengths speak for O([89]|10) or O([89]|10): /);
    const three = "1-2:1.28 1-3:1.28 1-4:1.28 5-6:1.28 5-7:1.28 5-8:1.28 9-10:1.28 9-11:1.28 9-12:1.28";
    // (carbonic acid, a hydrogencarbonate and a carbonate, each at one or two metals: the charge that the acid could have is taken from where one is lost)
    expect(given("C O O O C O O O C O O O Fe Zn K K V", `${three} 2-13:2.1 6-14:2.1 8-15:2.8 10-16:2.8 12-17:1.9`, "[Fe+3].[Zn+2].[K+].[K+].[V+4].OC(=O)O.OC(=O)[O-].[O-]C(=O)[O-]")).toMatch(/ on O\d+.*could.* on O2/);
    // (a potassium at one of them alone, which has no say in the charges of the others)
    expect(given("C O O O C O O O C O O O K", `${three} 8-13:2.74`, "[K+].OC(=O)[O-].[O-]C(=O)[O-].OC(=O)O")).toMatch(/^The minus charges on O\d+ and O\d+ could as well be on O\d+, O\d+ or O\d+: these groups/);
    // (the charge that no metal has a say in: a carbonate and a hydrogencarbonate, each by one oxygen)
    expect(given("C O O O C O O O Zn Zn", "1-2:1.28 1-3:1.28 1-4:1.28 5-6:1.28 5-7:1.28 5-8:1.28 2-9:2.0 6-10:2.0", "[Zn+2].[Zn+2].[O-]C(=O)[O-].OC(=O)[O-]")).toMatch(/^The minus charge on O[34] could as well be on O[78]: /);
  });

  it("an oxide's bond: at one metal so much shorter than a water's that nothing is said; otherwise said, and first whatever the metals' charges", () => {
    const vanadyl = (o: number, w: number) => given("V O O", `1-2:${w} 1-3:${o}`, "[V+4].[O-2].O");
    for (const w of [1.97, 2.05]) expect(vanadyl(1.6, w), `${w}`).toBeNull();
    expect(vanadyl(1.6, 1.93)).toBe(decided("O3", "V1", "O2", "2− charge"));
    // (an oxide between two irons, each with a water; a hydroxide, by however much the shorter; a sulfide)
    expect(given("Fe O Fe O O", "1-2:1.79 2-3:1.79 1-4:2.10 3-5:2.10 1-3:3.4", "[Fe+3].[Fe+3].[O-2].O.O")).toContain("The 2− charge is given to O2 for its bonds to Fe1 and Fe3, and could be on O4 or O5 as well: ");
    expect(given("Fe O O", "1-2:1.80 1-3:2.20", "[Fe+3].[OH-].O")).toBe(decided("O2", "Fe1", "O3"));
    expect(given("Mo S S", "1-2:2.10 1-3:2.55", "[Mo+4].[S-2].S")).toBe(decided("S2", "Mo1", "S3", "2− charge"));
    // (beside a water and a hydroxide: the hydroxide's place alone)
    expect(given("V O O O", "1-2:1.60 1-3:1.90 1-4:2.05", "[V+4].[O-2].[OH-].O")).toContain(decided("O2", "V1", "O3", "2− charge"));
    // (vanadyl beside a zirconium of the same charge and a tungsten of a higher, each with waters, in several orders: on vanadyl's, and theirs are said)
    for (const [m, q, d] of [["Zr", "+4", 2.2], ["W", "+6", 2.2]] as const)
      for (const smiles of [`[V+4].[${m}${q}].[O-2].O.O.O`, `O.O.[${m}${q}].O.[O-2].[V+4]`]) {
        expect(given(`${m} O O V O O`, `1-2:${d} 1-3:${d} 4-5:2.02 4-6:1.60`, smiles), smiles).toMatch(/^The 2− charge is given to O6 for its bond to V4, and could be on O[23] or O[23] as well: /);
        expect(given(`V O O ${m} O O`, `1-2:2.02 1-3:1.60 4-5:${d} 4-6:${d}`, smiles), smiles).toMatch(/^The 2− charge is given to O3 for its bond to V1, and could be on O[56] or O[56] as well: /);
      }
    // (a methanolate on the vanadium is no water, nor any oxygen that the oxide could be)
    expect(given("V O O C W O", "1-2:1.80 1-3:1.60 2-4:1.41 5-6:2.2", "[V+4].[W+6].C[O-].[O-2].O")).toBe(decided("O3", "V1", "O6", "2− charge"));
    // (a hydroxide written as a radical is one)
    expect(given("V O O", "1-2:2.05 1-3:1.60", "[V+4].[O-2].[OH]")).toContain("The 2− charge is given to O3 for its bond to V1, and could be on O2 as well: ");
    // (a hydroxide on the tungsten: that stays there)
    expect(given("V O O W O O", "1-2:2.02 1-3:1.60 4-5:1.90 4-6:2.2", "[V+4].[W+6].[O-2].[OH-].O.O")).toMatch(/^The 2− charge is given to O3 for its bond to V1, .* The minus charge is given to O5 for its bond to W4, /);
  });

  it("a charge that a metal decides for against the bond lengths", () => {
    const but = (on: string, metal: string, or: string) => `The minus charge is given to ${on}, which is bonded to ${metal}, but the bond lengths speak for ${or}: these groups are alike in the SMILES, and the file shows no hydrogen to tell them by.`;
    // (hydrogen succinate: an acid's C=O and C-OH at one end, a carboxylate's two alike at the other; the metal at the acid's C=O, or at the carboxylate)
    const succinate = (metal: string, q: string, d: number, at: number, acid = [1.21, 1.32]) =>
      given(`O C O C C C O O ${metal}`, `1-2:${acid[0]} 2-3:${acid[1]} 2-4:1.51 4-5:1.52 5-6:1.51 6-7:1.25 6-8:1.26 ${at}-9:${d}`, `[${metal}${q}].OC(=O)CCC(=O)[O-]`);
    for (const [metal, q, d] of [["K", "+", 2.75], ["Na", "+", 2.4], ["Ca", "+2", 2.4], ["Zn", "+2", 2.05]] as const) {
      expect(succinate(metal, q, d, 1), metal).toBe(but("O1", `${metal}9`, "O8"));
      expect(succinate(metal, q, d, 7), metal).toBeNull();
      expect(succinate(metal, q, d, 1, [1.25, 1.26]), metal).toBeNull();
    }
    // (a potassium at each end, the nearer at the acid)
    expect(given("O C O C C C O O K K", "1-2:1.21 2-3:1.32 2-4:1.51 4-5:1.52 5-6:1.51 6-7:1.25 6-8:1.26 1-9:2.65 7-10:3.2", "[K+].[K+].OC(=O)CCC(=O)[O-]")).toMatch(/^The minus charge is given to O1, which is bonded to K9, but the bond lengths speak for O[78]: /);
    // (hydroquinone's anion, the sodium at the longer C-O)
    const quinol = (a: number, b: number) => given("C C C C C C O O Na", `1-2:1.39 2-3:1.39 3-4:1.39 4-5:1.39 5-6:1.39 6-1:1.39 1-7:${a} 4-8:${b} 7-9:2.45`, "[Na+].[O-]c1ccc(O)cc1");
    expect(quinol(1.37, 1.3)).toBe(but("O7", "Na9", "O8"));
    expect(quinol(1.3, 1.37)).toBeNull();
  });

  it("unpaired electrons shared with a metal", () => {
    expect(given("Li C", "1-2:2.1", "[Li].[CH3]")).toBe("The unpaired electron of C2 is taken as shared with Li1, in a single bond.");
    expect(given("Zn C C", "1-2:1.95 1-3:1.95", "[Zn].[CH3].[CH3]")).toBe("The unpaired electrons of C2 and C3 are taken as shared with Zn1, in single bonds.");
    expect(given("Li C Li C", "1-2:2.1 3-4:2.1", "[Li].[CH3].[Li].[CH3]")).toBe("The unpaired electrons of these atoms are taken as shared with their metals: C2 with Li1 and C4 with Li3, in single bonds.");
    // (one that a group alike could as well have, in one sentence with where it is: a hydroxyl radical beside a water; two methyls of three; and what lengths speak for)
    const alike = "these groups are alike in the SMILES, and the file shows no hydrogen to tell them by.";
    expect(given("Zn O O", "1-2:1.85 1-3:2.10", "[Zn+].[OH].O")).toBe(`The unpaired electron of O2 is taken as shared with Zn1, in a single bond, and could as well be on O3: ${alike}`);
    expect(given("Zn C Zn C C", "1-2:1.95 3-4:1.95", "[Zn+].[Zn+].[CH3].[CH3].C")).toBe("The unpaired electrons of these atoms are taken as shared with their metals: C2 with Zn1 and C4 with Zn3, in single bonds.");
    expect(ordersSaid({ shared: [{ atom: 0, metal: 5 }, { atom: 1, metal: 5 }], elsewhere: [{ has: "doublet", on: [0, 2], or: [3] }] }, (i) => `C${i + 1}`, "the molecule")).toBe(
      `The bond orders are given. The unpaired electron of C2 is taken as shared with C6, in a single bond. The unpaired electron of C1 is taken as shared with C6, in a single bond, and could as well be on C4: ${alike} The unpaired electron on C3 could as well be on C4: ${alike}`,
    );
    expect(ordersSaid({ shared: [{ atom: 0, metal: 5 }], elsewhere: [{ has: "doublet", on: [0], or: [3], metals: [5], against: true }] }, (i) => `C${i + 1}`, "the molecule")).toBe(`The bond orders are given. The unpaired electron of C1 is taken as shared with C6, in a single bond, but the bond lengths speak for C4: ${alike}`);
    // (a charge on the same atom is said by itself)
    expect(ordersSaid({ shared: [{ atom: 0, metal: 5 }], elsewhere: [{ has: -1, on: [0], or: [3] }] }, (i) => `C${i + 1}`, "the molecule")).toBe(`The bond orders are given. The unpaired electron of C1 is taken as shared with C6, in a single bond. The minus charge on C1 could as well be on C4: ${alike}`);
    // (a carbene's two, the pair it lends, beside a methyl's carbon alike)
    expect(ordersSaid({ radicals: [], elsewhere: [{ has: "triplet", on: [0], or: [1, 2] }] }, (i) => `C${i + 1}`, "the molecule")).toBe(`The bond orders are given. The electron pair that C1 lends could as well be that of C2 or C3: ${alike}`);
    expect(ordersSaid({ radicals: ["triplet"], elsewhere: [{ has: "triplet", on: [0], or: [1] }] }, (i) => `C${i + 1}`, "the molecule")).toContain(`The two unpaired electrons on C1 could as well be on C2: ${alike}`);
    // (a methylene beside a methyl, an imide beside an amide, an oxide beside a hydroxide, written with no charges: either is the one with two electrons)
    for (const [el, two, one] of [["C", "[CH2]", "[CH3]"], ["N", "[NH]", "[NH2]"], ["O", "[O]", "[OH]"]] as const)
      for (const [a, b] of [[2.0, 2.0], [1.85, 2.1]] as const)
        expect(given(`Ru ${el} ${el}`, `1-2:${a} 1-3:${b}`, `[Ru].${two}.${one}`)).toMatch(new RegExp(`^The unpaired electron of ${el}([23]) is taken as shared with Ru1, in a single bond\\. The electron pair that ${el}(?!\\1)[23] lends could as well be that of ${el}\\1: `));
    // (as charges, or bonded, nothing is taken)
    expect(given("Zn C C", "1-2:1.95 1-3:1.95", "[Zn+2].[CH3-].[CH3-]")).toBeNull();
    expect(given("Zn C C", "1-2:1.95 1-3:1.95", "C[Zn]C")).toBeNull();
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
