/**
 * Acyl and sulfonyl groups on the oxygen of N-O. On the N of a ring they make an ester; on any other N the compound is a pseudoketone by the
 * preferred name (P-65.6.3.4.1), and the names here are those for general use: on hydroxylamine, on an oxime, or as a group on a senior class.
 */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

const named = (smiles: string) => writeName(smilesInput(smiles)!);
const readsAs = (name: string) => { const read = readName(name); return "readings" in read ? read.readings[0].identity : null; };
const ROWS: [string, string, boolean, string][] = [
  ["CC(=O)ON(C)C", "O-acetyl-N,N-dimethylhydroxylamine", false, "P-65.6.3.4.1"],
  ["CNOC(=O)CC", "N-methyl-O-propanoylhydroxylamine", false, "P-65.6.3.4.1"],
  ["CS(=O)(=O)ONC", "O-(methanesulfonyl)-N-methylhydroxylamine", false, "P-68.3.1.1.1.2"],
  // (with any other group on the O an amine)
  ["CCON(C)C", "N-ethoxy-N-methylmethanamine", true, "P-68.3.1.1.1.3"],
  ["CC(C)=NOC(C)=O", "propan-2-one O-acetyloxime", false, "P-68.3.1.1.2"],
  ["CC(C)=NOS(C)(=O)=O", "propan-2-one O-(methanesulfonyl)oxime", false, "P-68.3.1.1.2"],
  ["CC/C=N/OC(C)=O", "(E)-propanal O-acetyloxime", false, "P-68.3.1.1.2"],
  ["CC/C=N\\OC(C)=O", "(Z)-propanal O-acetyloxime", false, "P-68.3.1.1.2"],
  ["CC(=O)NOC(=O)CC", "N-(propanoyloxy)acetamide", false, "P-41"],
  ["COC(=O)NOC(C)=O", "methyl (acetyloxy)carbamate", false, "P-41"],
  ["CC(=O)NOS(C)(=O)=O", "N-[(methanesulfonyl)oxy]acetamide", false, "P-41"],
  ["CC(=O)ON=C(C)CC(=O)O", "3-[(acetyloxy)imino]butanoic acid", false, "P-41"],
  ["CS(=O)(=O)ON1C(=O)CCC1=O", "2,5-dioxopyrrolidin-1-yl methanesulfonate", true, "P-65.6.3.4.1"],
];

describe("acyl groups on the oxygen of N-O", () => {
  it.each(ROWS)("%s is %s (preferred: %s, %s)", (smiles, name, preferred) => {
    expect(named(smiles)).toMatchObject({ name, preferred });
    expect(readsAs(name)).toBe(identity(smilesInput(smiles)!).text);
  });

  it("has no name of this kind beside a ketone, an alcohol or a second such group", () => {
    for (const smiles of ["CC(=NOC(C)=O)C(C)=O", "CC(=O)ON(C)CCO", "CC(=NOC(C)=O)C(C)=NOC(C)=O", "CC(=O)ON(C)OC(C)=O"]) expect(named(smiles)).toHaveProperty("none");
  });

  it("reads the letter of an oxime's double bond with a group on its oxygen", () => {
    expect(readsAs("(E)-butanal O-methyloxime")).toBe(identity(smilesInput("CCC/C=N/OC")!).text);
    expect(readsAs("(Z)-butanal O-methyloxime")).toBe(identity(smilesInput("CCC/C=N\\OC")!).text);
  });
});
