import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings[0].identity : r.stopped.said;
};
/** Names made here by the rules, each with its structure worked by hand. */
const NAMES: readonly (readonly [rule: string, name: string, smiles: string])[] = [
  ["P-16.5.1.1", "3,4-diacetyloxypentanoic acid", "CC(OC(C)=O)C(OC(C)=O)CC(=O)O"],
  ["P-16.5.1.1", "2,3,4-tribenzoyloxybutanenitrile", "N#CC(OC(=O)c1ccccc1)C(OC(=O)c1ccccc1)COC(=O)c1ccccc1"],
  ["P-31.1.4.3.4", "nona-2E,6Z-dien-1-ol", "OC/C=C/CC/C=C\\CC"],
  ["P-31.1.4.3.4", "undec-5Z-en-1-ol", "OCCCC/C=C\\CCCCC"],
  ["P-29.6.2.3", "1-(4-tolyl)propan-2-ol", "CC(O)Cc1ccc(C)cc1"],
  ["P-63.1.1.2", "4-ethyl-m-cresol", "Oc1cc(C)c(CC)cc1"],
  ["P-63.1.1.2", "alpha,alpha,alpha-trifluoro-o-cresol", "Oc1ccccc1C(F)(F)F"],
  ["P-22.1.3", "2,4-xylidine", "Nc1ccc(C)cc1C"],
  ["P-29.6", "3-t-butylcyclohexan-1-one", "O=C1CCCC(C1)C(C)(C)C"],
  ["P-14.2.1", "monochlorocyclopentane", "ClC1CCCC1"],
  ["P-66.4.1.2.1.3", "5-guanidinopentan-1-ol", "OCCCCCNC(N)=N"],
  ["P-68.3.1.1.1", "4-hydroxylaminobutanoic acid", "OC(=O)CCCNO"],
  ["P-65.2.1.5", "N-carbamothioylpropanamide", "CCC(=O)NC(N)=S"],
  ["P-65.6.3.2.3", "4-carbomethoxybutanoic acid", "COC(=O)CCCC(=O)O"],
  ["P-66.6.1.1.1", "undecanaldehyde", "CCCCCCCCCCC=O"],
  ["P-66.6.1.1.1", "heptaldehyde", "CCCCCCC=O"],
  ["P-66.6.1.1.3", "3-chlorobenzeneacetaldehyde", "O=CCc1cccc(Cl)c1"],
  ["P-66.6.1.2", "propylglyoxal", "CCCC(=O)C=O"],
  ["P-65.1.2.2.2", "cyclobutylcarboxylic acid", "OC(=O)C1CCC1"],
  ["P-62.2.1.1.1", "3-ethyl-phenylamine", "Nc1cccc(CC)c1"],
  ["P-66.1.1.3.4", "3-methylthiophene-2-carboxanilide", "Cc1ccsc1C(=O)Nc1ccccc1"],
  ["P-66.1.1.3.4", "3-ethylbenzanilide", "CCc1cccc(c1)C(=O)Nc1ccccc1"],
  ["P-73.1.2.1", "heptylaminium", "CCCCCCC[NH3+]"],
  ["P-52.2.8", "3,3'-dimethylbibenzyl", "Cc1cccc(c1)CCc1cccc(C)c1"],
  ["P-63.1.1.1", "3-phenanthrol", "Oc1ccc2ccc3ccccc3c2c1"],
  ["P-31.1.4.2.4", "5-bromoacenaphthene", "Brc1ccc2CCc3cccc1c32"],
  ["P-63.1.1.1", "2-ethylphloroglucinol", "CCc1c(O)cc(O)cc1O"],
  ["P-64.3.1", "3-ethyl-2-quinolone", "O=C1Nc2ccccc2C=C1CC"],
  ["P-25.2.2.4", "3-ethyl-1,2-benzisoxazole", "CCc1noc2ccccc12"],
  ["P-25.2.2.4", "1,2-benzisothiazolin-3-one", "O=C1NSc2ccccc12"],
  ["P-25.2.1", "2-ethyl-1H-1,3-benzodiazole", "CCc1nc2ccccc2[nH]1"],
  ["P-103.1", "3,5-diiodo-DL-thyronine", "NC(Cc1cc(I)c(c(I)c1)Oc1ccc(O)cc1)C(=O)O"],
];

describe("words of the older rules and of laboratory use", () => {
  it.each(NAMES)("%s: %s", (_, name, smiles) => {
    const said = read(name);
    // (DL is the two hands together, and the SMILES here says none)
    if (/DL-/.test(name)) return expect(said).toBe(read("O-(4-hydroxyphenyl)-3,5-diiodo-DL-tyrosine"));
    expect(said).toBe(key(smiles));
  });
  it("leaves \"mono\" where it says what is left of an acid", () => {
    expect(read("monosodium phosphate")).not.toBe(read("sodium phosphate"));
  });
  it("does not read a word that could be about other atoms", () => {
    for (const name of ["ethylphenylglyoxal", "mononitrogen"]) expect("stopped" in readName(name)).toBe(true);
  });
});
