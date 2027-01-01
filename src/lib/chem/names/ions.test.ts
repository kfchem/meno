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
];

describe("ions and zwitterions, read", () => {
  it.each(NAMES)("%s", (name, smiles) => expect(read(name)).toEqual([identity(input(smiles)).text]));
  it("keeps the hand of an amino acid's zwitterion", () => {
    const said = (name: string) => {
      const r = readName(name);
      return "stopped" in r ? r.stopped.said : r.readings[0].smiles.replace("[NH3+]", "N").replace("[O-]", "O");
    };
    expect(said("(2S)-2-azaniumylpropanoate")).toMatch(/@/);
    expect(said("(2S)-2-azaniumylpropanoate")).toBe(said("(2S)-2-aminopropanoic acid"));
  });
  it.each(["sodium", "chloride", "methyl", "hexan-1-id", "benzen-7-ide", "quinolizinium"])("%s is no ion's whole name", (name) => expect("stopped" in readName(name)).toBe(true));
});
