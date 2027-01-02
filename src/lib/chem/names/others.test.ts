import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { OTHERS } from "./table/others";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return { atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}) })), bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })) };
};
const key = (smiles: string) => identity(input(smiles)).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity).sort();
};

/** Reagents, ligands and protecting groups, each structure written by hand from the name's rule before the program was asked. */
const HYDRIDES: [name: string, smiles: string][] = [
  ["tetramethylsilane", "C[Si](C)(C)C"],
  ["trimethyl(phenyl)silane", "C[Si](C)(C)c1ccccc1"],
  ["tert-butyl(chloro)dimethylsilane", "CC(C)(C)[Si](C)(C)Cl"],
  ["trichloro(methyl)silane", "C[Si](Cl)(Cl)Cl"],
  ["triethylsilane", "CC[SiH](CC)CC"],
  ["trimethylsilanol", "C[Si](C)(C)O"],
  ["diphenylsilanediol", "O[Si](O)(c1ccccc1)c1ccccc1"],
  ["ethynyltri(propan-2-yl)silane", "C#C[Si](C(C)C)(C(C)C)C(C)C"],
  ["ethenyltrimethoxysilane", "C=C[Si](OC)(OC)OC"],
  ["3-(triethoxysilyl)propan-1-amine", "NCCC[Si](OCC)(OCC)OCC"],
  ["hexamethyldisiloxane", "C[Si](C)(C)O[Si](C)(C)C"],
  ["hexamethyldisilane", "C[Si](C)(C)[Si](C)(C)C"],
  ["1,1,3,3-tetramethyldisiloxane", "C[SiH](C)O[SiH](C)C"],
  ["1,1,1,3,3,3-hexamethyldisilazane", "C[Si](C)(C)N[Si](C)(C)C"],
  ["tributyl(phenyl)stannane", "CCCC[Sn](CCCC)(CCCC)c1ccccc1"],
  ["tributyl(ethenyl)stannane", "CCCC[Sn](CCCC)(CCCC)C=C"],
  ["tributyltin hydride", "CCCC[SnH](CCCC)CCCC"],
  ["dibutyltin dichloride", "CCCC[Sn](Cl)(Cl)CCCC"],
  ["triphenylphosphane", "c1ccc(cc1)P(c1ccccc1)c1ccccc1"],
  ["tricyclohexylphosphine", "C1CCCCC1P(C1CCCCC1)C1CCCCC1"],
  ["dicyclohexyl(phenyl)phosphane", "C1CCCCC1P(C1CCCCC1)c1ccccc1"],
  ["tris(4-methoxyphenyl)phosphane", "COc1ccc(cc1)P(c1ccc(OC)cc1)c1ccc(OC)cc1"],
  ["triphenyl-lambda5-phosphanone", "O=P(c1ccccc1)(c1ccccc1)c1ccccc1"],
  ["triphenylphosphane oxide", "O=P(c1ccccc1)(c1ccccc1)c1ccccc1"],
  ["pentachloro-lambda5-phosphane", "ClP(Cl)(Cl)(Cl)Cl"],
  ["methylidenetriphenyl-lambda5-phosphane", "C=P(c1ccccc1)(c1ccccc1)c1ccccc1"],
  ["triethylborane", "CCB(CC)CC"],
  ["phenylboronic acid", "OB(O)c1ccccc1"],
  ["diisobutylaluminium hydride", "CC(C)C[AlH]CC(C)C"],
  ["4-(trimethylsilyl)phenol", "C[Si](C)(C)c1ccc(O)cc1"],
];

/** Acids of phosphorus and sulfur, their esters, halides and amides. */
const ACIDS: [name: string, smiles: string][] = [
  ["diethyl [(4-methylphenyl)methyl]phosphonate", "CCOP(=O)(OCC)Cc1ccc(C)cc1"],
  ["dimethyl methylphosphonate", "COP(C)(=O)OC"],
  ["diisopropyl methylphosphonate", "CC(C)OP(C)(=O)OC(C)C"],
  ["phenylphosphonic acid", "OP(O)(=O)c1ccccc1"],
  ["diphenylphosphinic acid", "OP(=O)(c1ccccc1)c1ccccc1"],
  ["ethyl diphenylphosphinate", "CCOP(=O)(c1ccccc1)c1ccccc1"],
  ["diphenylphosphinous acid", "OP(c1ccccc1)c1ccccc1"],
  ["phenylphosphonous acid", "OP(O)c1ccccc1"],
  ["dimethyl phenylphosphonite", "COP(OC)c1ccccc1"],
  ["methyl diphenylphosphinite", "COP(c1ccccc1)c1ccccc1"],
  ["diethyl phosphonate", "CCO[PH](=O)OCC"],
  ["dimethyl sulfate", "COS(=O)(=O)OC"],
  ["triphenyl phosphate", "O=P(Oc1ccccc1)(Oc1ccccc1)Oc1ccccc1"],
  ["triethyl phosphite", "CCOP(OCC)OCC"],
  ["dibenzyl hydrogen phosphate", "OP(=O)(OCc1ccccc1)OCc1ccccc1"],
  ["phenyl dihydrogen phosphate", "OP(O)(=O)Oc1ccccc1"],
  ["dodecyl hydrogen sulfate", "CCCCCCCCCCCCOS(O)(=O)=O"],
  ["phosphoric acid", "OP(O)(O)=O"],
  ["sulfuric acid", "OS(O)(=O)=O"],
  ["diethyl phosphorochloridate", "CCOP(Cl)(=O)OCC"],
  ["diphenyl phosphorazidate", "O=P(Oc1ccccc1)(Oc1ccccc1)N=[N+]=[N-]"],
  ["diphenylphosphinic chloride", "O=P(Cl)(c1ccccc1)c1ccccc1"],
  ["phenylphosphonic dichloride", "O=P(Cl)(Cl)c1ccccc1"],
  ["phosphoryl trichloride", "O=P(Cl)(Cl)Cl"],
  ["hexamethylphosphoric triamide", "CN(C)P(=O)(N(C)C)N(C)C"],
  ["P,P-diphenylphosphinic amide", "NP(=O)(c1ccccc1)c1ccccc1"],
  ["dimethyl phosphoramidate", "COP(N)(=O)OC"],
  ["O,O,O-triethyl phosphorothioate", "CCOP(=S)(OCC)OCC"],
  ["(diethoxyphosphoryl)acetic acid", "CCOP(=O)(OCC)CC(=O)O"],
  ["3-phosphonopropanoic acid", "OC(=O)CCP(O)(O)=O"],
];

describe("parents whose atom is not carbon", () => {
  it.each(HYDRIDES)("%s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it("gives a bonding number in each way it is written", () => {
    for (const l of ["\u03bb5-", "\u03bb^5-", "\u03bb\u2075-", "lambda5-", "lambda^5-"]) expect(read(`pentafluoro-${l}phosphane`), l).toEqual([key("FP(F)(F)(F)F")]);
  });

  it("asks a metal's older name for as many groups as the metal has left", () => {
    expect(read("butyltin hydride")).toBe('1 group is named for 3 places on "tin hydride".');
    expect(read("ethylaluminium dichloride")).toEqual([key("CC[Al](Cl)Cl")]);
  });
});

describe("acids of phosphorus, sulfur and boron", () => {
  it.each(ACIDS)("%s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it("gives each ester a group on every hydroxy oxygen (P-67.1.3.2)", () => {
    for (const row of OTHERS.filter((r) => r.ester && !r.swapped && !r.locants?.includes("S"))) {
      const { atoms, bonds } = input(row.structure!);
      const on = atoms.flatMap((a, i) => (a.el === "O" && a.hs === 1 ? [i] : []));
      const made = { atoms: [...atoms.map((a, i) => (on.includes(i) ? { ...a, hs: 0 } : a)), ...on.map(() => ({ el: "C", hs: 3 }))], bonds: [...bonds, ...on.map((o, k) => ({ a: o, b: atoms.length + k, order: 1 }))] } as IdentityInput;
      const places = row.locants?.includes("O") ? `${on.map(() => "O").join(",")}-` : "";
      expect(read(`${places}${["", "", "di", "tri", "tetra", "penta"][on.length]}methyl ${row.word.replace(/[()]/g, "")}`), row.word).toEqual([identity(made).text]);
    }
  });

  it("puts groups on the atom itself or on nitrogen by their letters", () => {
    expect(read("dimethyl N,N-diethylphosphoramidate")).toEqual([key("COP(=O)(OC)N(CC)CC")]);
    expect(read("dimethyl (4-methoxyphenyl)boronate")).toEqual([key("COB(OC)c1ccc(OC)cc1")]);
  });

  it("does not choose between O and S", () => {
    expect(read("triethyl phosphorothioate")).toBe('There is no place for "triethyl" on "phosphorothioate".');
    expect(read("O,O-diethyl O-phenyl phosphorothioate")).toEqual([key("CCOP(=S)(OCC)Oc1ccccc1")]);
  });

  it("asks phosphoryl for its two groups", () => {
    expect(read("diphenylphosphorylbenzene")).toEqual([key("O=P(c1ccccc1)(c1ccccc1)c1ccccc1")]);
    expect(read("phosphorylbenzene")).toBe('0 groups are named for 2 places on "phosphoryl".');
  });
});
