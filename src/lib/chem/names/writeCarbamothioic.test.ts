import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

/** The acids of carbonic and carbamic acid with sulfur, their letters (P-65.2.1.2), and the ions and salts of those on nitrogen (P-65.6.2.1). */
const BOTH: [rule: string, smiles: string, name: string, preferred: boolean][] = [
  ["P-65.2.1.2", "OC(=O)S", "carbonothioic S-acid", true],
  ["P-65.2.1.5", "OC(=S)O", "carbonothioic O,O-acid", true],
  ["P-65.2.1.2", "SC(=S)S", "carbonotrithioic acid", true],
  ["P-65.2.1.2", "SC(=O)S", "carbonodithioic S,S-acid", true],
  ["P-65.2.1.2", "NC(O)=S", "carbamothioic O-acid", false],
  ["P-65.2.1.4", "NC(=O)S", "carbamothioic S-acid", true],
  ["P-65.2.1.4", "CCCN(C)C(=O)S", "methyl(propyl)carbamothioic S-acid", true],
  ["P-65.6.2.1", "[Na+].CCCN(C)C(=S)[S-]", "sodium methyl(propyl)carbamodithioate", false],
  ["P-65.6.2.1", "[NH4+].[S-]C(=S)Nc1ccccc1", "ammonium phenylcarbamodithioate", false],
  ["P-72.2.2.2.1.1", "CCCNC(=S)[S-]", "propylcarbamodithioate", false],
  ["P-72.2.2.2.1.1", "[K+].CCCN(C)C(=O)[S-]", "potassium methyl(propyl)carbamothioate", true],
  ["P-72.2.2.2.1.1", "[K+].CCCN(C)C(=S)[O-]", "potassium methyl(propyl)carbamothioate", false],
];

describe("carbonic and carbamic acid with sulfur", () => {
  it.each(BOTH)("%s: %s is %s", (_rule, smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toEqual({ name, preferred });
  });

  // (without its letter the hydrogen can be on either: P-65.1.5.1)
  it.each([
    ["carbamothioic acid", "NC(=O)S", "NC(O)=S"],
    ["carbonothioic acid", "OC(=O)S", "OC(=S)O"],
    ["carbonodithioic acid", "SC(=O)S", "OC(=S)S"],
  ])("reads %s both ways", (name, ...smiles) => {
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual(smiles.map((s) => identity(smilesInput(s)).text));
  });

  // (HO-CS-SH: the text shows no letters for it; a half ester whose hydrogen could be on the other element)
  it.each(["OC(=S)S", "CCCOC(=O)S"])("%s has no name yet", (smiles) => expect(writeName(smilesInput(smiles))).toHaveProperty("none"));
});
