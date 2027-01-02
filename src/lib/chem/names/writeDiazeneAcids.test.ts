import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identityText } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

/** Acids, esters and amides on the nitrogens of a diazene, which is their parent as hydrazine is (P-65.1.2.2, P-68.3.1.3.1), each N having one place. */
const WRITTEN: [rule: string, smiles: string, name: string, preferred: boolean][] = [
  ["P-68.3.1.3.1", "CCCOC(=O)N=NC(=O)OCCC", "dipropyl diazenedicarboxylate", true],
  ["P-68.3.1.3.1", "CC(C)OC(=O)/N=N/C(=O)OC(C)C", "di(propan-2-yl) (E)-diazenedicarboxylate", true],
  ["P-65.6.3.3", "CCCOC(=O)N=NC(=O)OC", "methyl propyl diazenedicarboxylate", true],
  ["P-68.3.1.3.1", "NC(=O)N=NC(N)=O", "diazenedicarboxamide", true],
  ["P-65.1.2.2", "OC(=O)N=Nc1ccc(C)cc1", "(4-methylphenyl)diazenecarboxylic acid", true],
  ["P-65.1.2.2", "CCOC(=O)N=Nc1cccnc1", "ethyl (pyridin-3-yl)diazenecarboxylate", true],
  ["P-68.3.1.3.1", "NC(=S)N=Nc1ccccc1C", "(2-methylphenyl)diazenecarbothioamide", true],
  ["P-68.3.1.3.4", "CCNC(=O)N=Nc1ccccc1", "N-ethyl-2-phenyldiazenecarboxamide", false],
  ["P-66.1.1.3.1.1", "CCN(CC)C(=O)N=NC(=O)N(CC)CC", "N1,N1,N2,N2-tetraethyldiazene-1,2-dicarboxamide", false],
  // (an acid on carbon is before an ester on nitrogen)
  ["P-41", "CCOC(=O)N=Nc1cccc(c1)C(=O)O", "3-[(ethoxycarbonyl)diazenyl]benzoic acid", false],
  // (the number before an ester's group is the group's own where another group has none)
  ["P-65.6.3.3", "ClCCOC(=O)N=NC(=O)OCC", "2-chloroethyl ethyl diazenedicarboxylate", true],
  ["P-65.6.3.3", "ClCCOC(=O)c1ccccc1C(=O)OCC", "2-chloroethyl ethyl benzene-1,2-dicarboxylate", true],
];

describe("acids on a diazene", () => {
  it.each(WRITTEN)("%s: %s is %s", (_, smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toEqual({ name, preferred });
  });

  it("the places of an ester's groups are still read before groups with numbers of their own", () => {
    const read = (name: string) => { const r = readName(name); return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped; };
    expect(read("1-(2-chloroethyl) 2-ethyl 4-methylbenzene-1,2-dicarboxylate")).toEqual([identityText(smilesInput("ClCCOC(=O)c1ccc(C)cc1C(=O)OCC"))]);
    expect(read("2-methyl hydrogen 4-methylbenzene-1,2-dicarboxylate")).toEqual([identityText(smilesInput("OC(=O)c1ccc(C)cc1C(=O)OC"))]);
  });
});
