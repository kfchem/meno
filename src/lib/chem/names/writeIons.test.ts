import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;

/** Worked by hand from the rule named, before the program was asked; each is said to be the preferred name. */
const PREFERRED: [name: string, smiles: string][] = [
  // (ions alone)
  ["heptanoate", "CCCCCCC(=O)[O-]"], // P-72.2.2.2.1
  ["4-carboxybutanoate", "OC(=O)CCCC(=O)[O-]"], // P-65.6.2.3.1
  ["4-chlorobenzene-1-sulfonate", "Clc1ccc(cc1)S(=O)(=O)[O-]"],
  ["N,N,N-triethylethanaminium", "CC[N+](CC)(CC)CC"], // P-73.1.2.1
  ["1-ethylpyridin-1-ium", "CC[n+]1ccccc1"], // P-73.1.1.2
  // (zwitterions: the anion is the parent, and "azaniumyl" the prefix for its cation, P-74.1.3, P-73.6)
  ["4-azaniumylpentanoate", "CC([NH3+])CCC(=O)[O-]"],
  ["3-azaniumylbenzoate", "[NH3+]c1cccc(c1)C(=O)[O-]"],
  ["3-azaniumylpropane-1-sulfonate", "[NH3+]CCCS(=O)(=O)[O-]"],
  // (both on one parent: the charge of the ring before the suffix, P-74.1.2)
  ["1-ethylpyridin-1-ium-3-carboxylate", "CC[n+]1cccc(c1)C(=O)[O-]"],
  ["1-ethylpyridin-1-ium-2-carboxylate", "CC[n+]1ccccc1C(=O)[O-]"],
  ["piperidin-1-ium-4-carboxylate", "[O-]C(=O)C1CC[NH2+]CC1"],
  ["4-(pyridin-1-ium-1-yl)butanoate", "[O-]C(=O)CCC[n+]1ccccc1"], // P-73.6
];

/** Names that are right, and not said to be preferred: the rule has another for a cation with groups (P-73.6), an amino acid has its own (P-103.1). */
const SAID: [name: string, smiles: string][] = [
  ["4-(trimethylazaniumyl)butanoate", "C[N+](C)(C)CCCC(=O)[O-]"],
  ["(trimethylazaniumyl)acetate", "C[N+](C)(C)CC(=O)[O-]"],
  ["3-(diethylsulfaniumyl)propanoate", "CC[S+](CC)CCC(=O)[O-]"],
  ["(2S)-2-azaniumylbutanoate", "CC[C@H]([NH3+])C(=O)[O-]"],
  ["(2S)-azetidin-1-ium-2-carboxylate", "[O-]C(=O)[C@@H]1CC[NH2+]1"],
  ["1-ethylpyridin-1-ium-3-olate", "CC[n+]1cccc(c1)[O-]"],
  ["ethyl 2-(trimethylazaniumyl)ethyl phosphate", "CCOP(=O)([O-])OCC[N+](C)(C)C"],
  ["ethyl phosphate(2-)", "CCOP(=O)([O-])[O-]"],
  ["diethyl phosphate(1-)", "CCOP(=O)([O-])OCC"],
];

describe("names of ions and zwitterions as they are written", () => {
  it.each(PREFERRED)("%s", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: true }));
  it.each(SAID)("%s, not said to be preferred", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));
  it.each([...PREFERRED, ...SAID])("%s is read back", (name, smiles) => {
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(input(smiles)).text]);
  });
  // (a charge and its opposite side by side are a neutral group)
  it("a nitro group is no ion", () => expect(writeName(input("CC[N+](=O)[O-]"))).toMatchObject({ name: "nitroethane" }));
  it.each(["[CH2-]C#N", "[O-][O-]", "C[S+2](C)([O-])[O-]", "Cl[Zn-2](Cl)([NH2+]CC)[NH2+]CC", "[NH3+]CCCC[C@H]([NH3+])C(=O)[O-]"])("%s has no name", (smiles) => expect(writeName(input(smiles))).toHaveProperty("none"));
});
