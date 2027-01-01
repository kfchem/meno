import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

/** Esters of carbonic and carbamic acid, sulfur for oxygen in them or not: a letter says on which element a group is where the acid has both (P-65.2.1.2, P-65.6.3.3.7.2.1); the one nitrogen of carbamic acid has no letter (P-65.2.1.1). */
const WRITTEN: [rule: string, smiles: string, name: string][] = [
  ["P-65.6.3.3.2.1", "CCCOC(=O)OCCC", "dipropyl carbonate"],
  ["P-65.6.3.3.2.1", "CCOC(=O)OCCCl", "2-chloroethyl ethyl carbonate"],
  ["P-65.6.3.3.7.2.1", "CCOC(=S)OCC", "O,O-diethyl carbonothioate"],
  ["P-65.6.3.3.7.2.1", "CCSC(=O)OC", "S-ethyl O-methyl carbonothioate"],
  ["P-65.6.3.3.7.2.1", "CCSC(=S)OCC", "O,S-diethyl carbonodithioate"],
  ["P-65.6.3.3.7.2.1", "CCSC(=O)SCC", "S,S-diethyl carbonodithioate"],
  ["P-65.6.3.3.7.2.1", "CCSC(=S)SC", "ethyl methyl carbonotrithioate"],
  ["P-65.6.3.3.7.2.1", "CCCSC(N)=O", "S-propyl carbamothioate"],
  ["P-65.6.3.3.7.2.1", "CCCOC(N)=S", "O-propyl carbamothioate"],
  ["P-65.6.3.3.7.2.1", "CC(C)SC(=O)N(C)C", "S-(propan-2-yl) dimethylcarbamothioate"],
  ["P-65.6.3.3.7.2.1", "CSC(=S)N(CC)CC", "methyl diethylcarbamodithioate"],
  ["P-65.6.3.3.7.2.1", "CCOC(=S)Nc1ccccc1", "O-ethyl phenylcarbamothioate"],
  // (beside a senior ester a group: P-65.6.3.3.4.2)
  ["P-65.2.1.5", "COC(=O)OCCC(=O)OC", "methyl 3-[(methoxycarbonyl)oxy]propanoate"],
];

describe("esters of carbonic and carbamic acid", () => {
  it.each(WRITTEN)("%s: %s is %s", (_, smiles, name) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name });
  });

  // (an acyl group beside it makes an anhydride of it, another element on its nitrogen another compound)
  it.each(["COC(=O)OC(C)=O", "CSC(=O)N(C)N=O"])("%s has no name of an ester", (smiles) => {
    expect((writeName(smilesInput(smiles)) as { name?: string }).name ?? "").not.toMatch(/carbon\w*ate$|carbam\w*ate$/);
  });
});
