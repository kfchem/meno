import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return { atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}) })), bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })) };
};
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

/** Each name with its structure, worked by hand from its rule. */
const NAMES: [name: string, smiles: string][] = [
  // (groups with a charge, P-73.6 and P-72.6, in zwitterions, P-74.2)
  ["3-azaniumylbutanoate", "CC([NH3+])CC(=O)[O-]"],
  ["3-ammoniobutanoate", "CC([NH3+])CC(=O)[O-]"],
  ["5-(trimethylazaniumyl)pentanoate", "C[N+](C)(C)CCCCC(=O)[O-]"],
  ["5-(trimethylammonio)pentanoate", "C[N+](C)(C)CCCCC(=O)[O-]"],
  ["3-(dimethylsulfaniumyl)propanoate", "C[S+](C)CCC(=O)[O-]"],
  ["3-(triphenylphosphaniumyl)propanoate", "c1ccccc1[P+](c1ccccc1)(c1ccccc1)CCC(=O)[O-]"],
  ["3-azaniumylpropane-1-sulfonate", "[NH3+]CCCS(=O)(=O)[O-]"],
  ["4-(dimethylazaniumylidene)cyclohexa-2,5-dien-1-one", "C[N+](C)=C1C=CC(=O)C=C1"],
  ["4-carboxylatobutan-1-aminium", "[NH3+]CCCCC(=O)[O-]"],
  ["3-sulfonatopropanoate", "[O-]S(=O)(=O)CCC(=O)[O-]"],
  ["3-(sulfonatooxy)propanoate", "[O-]S(=O)(=O)OCCC(=O)[O-]"],
  ["3-(phosphonatooxy)propanoate", "[O-]P(=O)([O-])OCCC(=O)[O-]"],
  ["4-oxidobenzoate", "[O-]c1ccc(cc1)C(=O)[O-]"],
  ["4-sulfidobenzoate", "[S-]c1ccc(cc1)C(=O)[O-]"],
  // (an ester of phosphoric acid with one place left has the acid's own charge, P-65.6.3.3.2)
  ["ethyl 2-(trimethylazaniumyl)ethyl phosphate", "CCOP(=O)([O-])OCC[N+](C)(C)C"],
  ["2-azaniumylethyl propyl phosphate", "CCCOP(=O)([O-])OCC[NH3+]"],
  // (an ion alone)
  ["hexanoate", "CCCCCC(=O)[O-]"],
  ["4-carboxybutanoate", "OC(=O)CCCC(=O)[O-]"],
  ["hydrogen pentanedioate", "OC(=O)CCCC(=O)[O-]"],
  ["1-ethylpyridin-1-ium", "CC[n+]1ccccc1"],
  ["quinolinium", "c1ccc2[nH+]cccc2c1"],
  ["N,N,N-triethylethanaminium", "CC[N+](CC)(CC)CC"],
  ["4-methylbenzenediazonium", "Cc1ccc(cc1)[N+]#N"], // P-73.2.2.3
  ["cyclohexanolate", "[O-]C1CCCCC1"],
  // (a hydron gone, P-72.2.2.1, and a hydride, P-73.2.2.1)
  ["1H-indol-1-ide", "c1ccc2[n-]ccc2c1"],
  ["ethan-1-ide", "C[CH2-]"],
  ["triphenylmethylium", "c1ccccc1[C+](c1ccccc1)c1ccccc1"],
  // (cations of rings with a kept name, P-73.3.2)
  ["2,4,6-triphenylpyrylium", "c1ccccc1-c1cc(-c2ccccc2)[o+]c(c1)-c1ccccc1"],
  ["7-hydroxy-2-phenylchromenylium", "Oc1ccc2ccc([o+]c2c1)-c1ccccc1"],
  ["7-hydroxyflavylium", "Oc1ccc2ccc([o+]c2c1)-c1ccccc1"],
  ["3,6-diaminoxanthylium", "Nc1ccc2cc3ccc(N)cc3[o+]c2c1"],
  // (a hydron on the parent, then its suffix or free valence, P-73.5.3.1, P-73.6 and P-74.1.2)
  ["1-ethylpyridin-1-ium-3-carboxylate", "CC[n+]1cccc(c1)C(=O)[O-]"],
  ["azetidinium-2-carboxylate", "[O-]C(=O)C1CC[NH2+]1"],
  ["1,1,1-triethylhydrazin-1-ium-2-sulfonate", "CC[N+](CC)(CC)NS(=O)(=O)[O-]"],
  ["3-(pyridinium-1-yl)propanoate", "[O-]C(=O)CC[n+]1ccccc1"],
  ["3-(4-methylpyridin-1-ium-1-yl)propane-1-sulfonate", "Cc1cc[n+](cc1)CCCS(=O)(=O)[O-]"],
  ["N,N,N,1-tetraethylpyridin-1-ium-3-aminium", "CC[n+]1cccc(c1)[N+](CC)(CC)CC"],
  ["1-benzylpyridin-1-ium-3-olate", "[O-]c1ccc[n+](c1)Cc1ccccc1"],
  ["(1-methylpiperidin-1-ium-1-yl)acetate", "C[N+]1(CCCCC1)CC(=O)[O-]"],
  // (an atom with a bond more than it has in the neutral ring, P-73.3.1: no hydrogen on it, by its own name and by the shorter one in use)
  ["5lambda5-quinolizin-5-ylium", "c1cc[n+]2ccccc2c1"],
  ["quinolizinium", "c1cc[n+]2ccccc2c1"],
  ["quinolizin-5-ium", "c1cc[n+]2ccccc2c1"],
  ["3-methylquinolizin-5-ium", "Cc1ccc2cccc[n+]2c1"],
  ["2,3-dihydro-1H-indolizin-4-ium", "C1CC2=CC=CC=[N+]2C1"],
  ["3,7-diaminophenothiazin-5-ium", "Nc1ccc2nc3ccc(N)cc3[s+]c2c1"],
  ["3-aminophenoxazin-5-ium", "Nc1ccc2nc3ccccc3[o+]c2c1"],
  ["2-phenyl-1lambda4-benzopyran-1-ylium", "c1ccc2[o+]c(ccc2c1)-c1ccccc1"],
  ["1,3-dithiol-1-ium", "C1=C[S+]=CS1"],
  // (but where its hydrogens leave it out of the double bonds, or there is no way without one, it is hydronated, P-73.1.1.2)
  ["octahydro-2H-quinolizin-5-ium", "C1CC[NH+]2CCCCC2C1"],
  ["5-ethyloctahydro-2H-quinolizinium", "CC[N+]12CCCCC1CCCC2"],
  ["1-ethylthiolan-1-ium", "CC[S+]1CCCC1"],
  // (older words of such rings)
  ["7-hydroxy-2-phenylchromenium", "Oc1ccc2ccc([o+]c2c1)-c1ccccc1"],
  ["7-hydroxy-2-phenyl-1-benzopyrylium", "Oc1ccc2ccc([o+]c2c1)-c1ccccc1"],
  ["3,6-diaminoxanthenium", "Nc1ccc2cc3ccc(N)cc3[o+]c2c1"],
  ["3,6-diaminothioxanthylium", "Nc1ccc2cc3ccc(N)cc3[s+]c2c1"],
  ["10-ethylacridinium", "CC[n+]1c2ccccc2cc2ccccc12"],
  // (the suffixes of table 7.4, and the parents of guanidine and urea, P-73.1.2.2)
  ["propan-2-iminium", "CC(C)=[NH2+]"],
  ["N,N-diethylmethaniminium", "CC[N+](CC)=C"],
  ["butanimidamidium", "CCCC(N)=[NH2+]"],
  ["pyridine-3-carboximidamidium", "NC(=[NH2+])c1cccnc1"],
  ["N,N,N-triethylpropanamidium", "CC[N+](CC)(CC)C(=O)CC"],
  ["guanidinium", "NC(N)=[NH2+]"],
  ["1,1-diethylguanidinium", "CCN(CC)C(N)=[NH2+]"],
  ["N,N,N',N'-tetraethyl-O-phenyluronium", "CCN(CC)C(Oc1ccccc1)=[N+](CC)CC"],
  ["S-benzylthiouronium", "NC(=[NH2+])SCc1ccccc1"],
  // (like ions about one centre, P-73.5.1)
  ["N,N,N,N',N',N'-hexaethylbutane-1,4-bis(aminium)", "CC[N+](CC)(CC)CCCC[N+](CC)(CC)CC"],
  ["butane-1,4-diylbis(triethylammonium)", "CC[N+](CC)(CC)CCCC[N+](CC)(CC)CC"],
  ["1,1'-(butane-1,4-diyl)bis(1-methylpiperidinium)", "C[N+]1(CCCCC1)CCCC[N+]1(C)CCCCC1"],
  ["3,3'-oxydibenzoate", "[O-]C(=O)c1cccc(c1)Oc1cccc(c1)C(=O)[O-]"],
  // (the charge of the whole in brackets)
  ["ethyl phosphate(2-)", "CCOP(=O)([O-])[O-]"],
  ["ethyl phosphate(1-)", "CCOP(=O)(O)[O-]"],
  ["hexanedioate(1-)", "OC(=O)CCCCC(=O)[O-]"],
  // (a prefix that says its charge, P-72.6.1: the number behind the name repeats them all)
  ["4-carboxylatobutanoate(2-)", "[O-]C(=O)CCCC(=O)[O-]"],
  ["4-carboxybutanoate(1-)", "OC(=O)CCCC(=O)[O-]"],
];

describe("ions and zwitterions, read", () => {
  it.each(NAMES)("%s", (name, smiles) => expect(read(name)).toEqual([identity(input(smiles)).text]));
  it("keeps the hand of an amino acid's zwitterion", () => {
    const said = (name: string) => {
      const r = readName(name);
      return "stopped" in r ? r.stopped.said : r.readings[0].smiles.replace("[NH3+]", "N").replace("[O-]", "O");
    };
    expect(said("(2S)-azetidinium-2-carboxylate").replace("[NH2+]", "N")).toBe(said("(2S)-azetidine-2-carboxylic acid"));
    expect(said("(2S)-2-azaniumylpropanoate")).toMatch(/@/);
    expect(said("(2S)-2-azaniumylpropanoate")).toBe(said("(2S)-2-aminopropanoic acid"));
  });
  // (1H- or 4H-: with its hydrogen named, the nitrogen is out of the double bonds)
  it("keeps to the hydrogen named on a ring with a shared nitrogen", () => expect(read("4H-quinolizin-5-ium")).toEqual([identity(input("C1C=CC=C2C=CC=C[NH+]12")).text]));
  // ("chloride" and "sodium" are: writeLoneIons.test.ts)
  it.each(["methyl", "hexan-1-id", "benzen-7-ide", "ethyl phosphate(3-)", "4-carboxylatobutanoate(1-)", "3-sulfonatopropanoate(1-)"])("%s is no ion's whole name", (name) => expect("stopped" in readName(name)).toBe(true));
});
