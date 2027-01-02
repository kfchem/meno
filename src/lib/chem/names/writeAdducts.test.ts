import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;

/** Worked by hand from the rule named, before the program was asked. */
const WRITTEN: [name: string, smiles: string][] = [
  // (acids of two kinds: the senior one is the ending, the others prefixes, P-72.6.1)
  ["3-sulfonatopropanoate", "[O-]C(=O)CCS(=O)(=O)[O-]"],
  ["4-(phosphonatooxy)butanoate", "[O-]C(=O)CCCOP(=O)([O-])[O-]"],
  ["4-(2-carboxylatoethyl)benzoate", "[O-]C(=O)CCc1ccc(cc1)C(=O)[O-]"],
  ["2-azaniumyl-4-sulfonatobutanoate", "[NH3+]C(CCS(=O)(=O)[O-])C(=O)[O-]"], // P-74.1.3
  ["3-sulfidopropanoate", "[O-]C(=O)CC[S-]"], // P-72.6.2
  // (hydrates)
  ["sodium acetate trihydrate", "[Na+].CC(=O)[O-].O.O.O"],
  ["pyridine-3-carboxamide monohydrate", "NC(=O)c1cccnc1.O"],
  // (adducts: the senior class first, what is not organic last, P-14.8.1)
  ["benzoic acid\u2014pyridine (1/1)", "c1ccncc1.OC(=O)c1ccccc1"],
  ["benzene-1,4-diol\u2014pyridine (1/2)", "c1ccncc1.c1ccncc1.Oc1ccc(O)cc1"],
  ["butan-1-amine\u2014sulfuric acid (2/1)", "CCCCN.CCCCN.OS(=O)(=O)O"],
  ["ethanol\u2014hydrogen chloride (1/1)", "CCO.Cl"],
  ["ethanamine\u2014hydrogen chloride (2/1)", "CCN.CCN.Cl"], // (and no "hydrochloride", which is one of each)
  // (salts without carbon)
  ["sodium chloride", "[Na+].[Cl-]"],
  ["disodium sulfate", "[Na+].[Na+].[O-]S(=O)(=O)[O-]"],
];

describe("names of anions with groups, hydrates and adducts as they are written", () => {
  it.each(WRITTEN)("%s", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));
  it.each(WRITTEN)("%s is read back", (name, smiles) => {
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(input(smiles)).text]);
  });
  it("a group that keeps its hydron is no ion's prefix", () => expect(writeName(input("[O-]C(=O)CCS(=O)(=O)O"))).not.toMatchObject({ name: "3-sulfonatopropanoate" }));
  it("the ion of a nucleotide has the name of its class", () => {
    const made = writeNames(input("Nc1ncnc2c1ncn2[C@@H]1O[C@H](COP(=O)([O-])[O-])[C@@H](O)[C@H]1O"));
    expect("names" in made && made.names.find((n) => n.kind === "class")).toMatchObject({ name: "5'-adenylate", preferred: false });
  });
  it("one hydron left of two keeps its prefix", () => expect(writeName(input("OC(=O)CCCC(=O)[O-]"))).toMatchObject({ name: "4-carboxybutanoate" }));
  it("as many numbers as parts are needed", () => expect(readName("benzoic acid\u2014pyridine (1/1/1)")).toHaveProperty("stopped"));
  it("a part that is not read is said", () => expect(readName("benzoic acid\u2014xyzzy (1/1)")).toMatchObject({ stopped: { at: 13 } }));
});
