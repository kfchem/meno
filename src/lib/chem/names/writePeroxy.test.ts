import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const identity = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

/** Hydroperoxides by their own ending, and peroxy acids and their esters (P-63.4, P-65.1.4, P-65.6.3.3.7). */
describe("names of hydroperoxides and peroxy acids read", () => {
  it.each([
    ["P-63.4.1", "ethaneperoxol", "ethyl hydroperoxide"],
    ["P-63.4.1", "ethane-1-peroxol", "ethyl hydroperoxide"],
    ["P-63.4.1", "2-phenylpropane-2-peroxol", "2-phenylpropan-2-yl hydroperoxide"],
    ["P-63.4.1", "3-methylcyclohex-2-ene-1-peroxol", "3-methylcyclohex-2-en-1-yl hydroperoxide"],
    ["P-63.4.1", "piperidine-1-peroxol", "1-hydroperoxypiperidine"],
    ["P-63.4.1", "pentane-1,5-diperoxol", "1,5-dihydroperoxypentane"],
    ["P-65.1.4.2", "3-carbonoperoxoylbenzoic acid", "3-(hydroperoxycarbonyl)benzoic acid"],
    ["P-65.1.4.1", "performic acid", "methaneperoxoic acid"],
    ["P-65.1.4.1", "peroxyformic acid", "methaneperoxoic acid"],
    ["P-65.1.4.2", "monoperoxyphthalic acid", "2-(hydroperoxycarbonyl)benzoic acid"],
    ["P-65.6.3.3.7.1", "tert-butyl ethaneperoxoate", "tert-butyl peracetate"],
    ["P-65.6.3.3.7.1", "tert-butyl benzenecarboperoxoate", "tert-butyl perbenzoate"],
  ])("%s: %s is %s", (_, name, same) => {
    const got = identity(name);
    expect(got).toHaveLength(1);
    expect(got).toEqual(identity(same));
  });
});

const WRITTEN: [rule: string, smiles: string, name: string, preferred: boolean][] = [
  ["P-63.4.1", "CCOO", "ethaneperoxol", true],
  ["P-63.4.1", "CCC(C)OO", "butane-2-peroxol", true],
  ["P-63.4.1", "OOC1CCC=CC1", "cyclohex-3-ene-1-peroxol", true],
  ["P-63.4.1", "OOC1Cc2ccccc2C1", "2,3-dihydro-1H-indene-2-peroxol", true],
  ["P-63.4.1", "OOCCCCCOO", "pentane-1,5-diperoxol", true],
  ["P-63.4.1", "OON1CCCCC1", "piperidine-1-peroxol", true],
  // (after a hydroxy group and its kin with sulfur, before an amine: P-41)
  ["P-41", "NCCCOO", "3-aminopropane-1-peroxol", true],
  ["P-41", "OCCCOO", "3-hydroperoxypropan-1-ol", true],
  ["P-41", "SCCCOO", "3-hydroperoxypropane-1-thiol", true],
  ["P-65.1.4.1", "CCCC(=O)OO", "butaneperoxoic acid", true],
  ["P-65.1.4.1", "OOC=O", "methaneperoxoic acid", true],
  ["P-65.1.4.1", "OOC(=O)C1CCCC1", "cyclopentanecarboperoxoic acid", true],
  ["P-65.1.4.1", "OOC(=O)c1cccc(F)c1", "3-fluorobenzene-1-carboperoxoic acid", true],
  ["P-65.1.4.1", "OOC(=O)CCCC(=O)OO", "pentanediperoxoic acid", true],
  ["P-65.1.4.1", "OOC(=O)c1ccc(cc1)C(=O)OO", "benzene-1,4-dicarboperoxoic acid", true],
  ["P-65.1.4.1", "OOC(=O)N1CCCCC1", "piperidine-1-carboperoxoic acid", true],
  // (after the acid with one oxygen less, before one with sulfur, a sulfonic acid and an ester: P-41, P-43)
  ["P-65.1.4.2", "OC(=O)CCC(=O)OO", "4-hydroperoxy-4-oxobutanoic acid", true],
  ["P-65.1.4.2", "OC(=O)c1cccc(c1)C(=O)OO", "3-carbonoperoxoylbenzoic acid", true],
  ["P-43", "OOC(=O)CCC(=O)S", "4-oxo-4-sulfanylbutaneperoxoic acid", true],
  ["P-41", "OOC(=O)CCS(=O)(=O)O", "3-sulfopropaneperoxoic acid", true],
  ["P-41", "OOC(=O)CCC(=O)OC", "4-methoxy-4-oxobutaneperoxoic acid", true],
  ["P-65.6.3.3.7.1", "CCC(=O)OOC(C)(C)C", "tert-butyl propaneperoxoate", true],
  ["P-65.6.3.3.7.1", "CCOOC(=O)C1CCCC1", "ethyl cyclopentanecarboperoxoate", true],
  ["P-65.6.3.3.2.1", "CC(C)(C)OOC(=O)CCCC(=O)OOC(C)(C)C", "di-tert-butyl pentanediperoxoate", true],
  ["P-65.6.3.3.7.1", "COOC(=O)CCC(=O)OC", "methyl 4-(methylperoxy)-4-oxobutanoate", true],
  ["P-65.6.3.3.7.1", "COOC(=O)c1cccc(c1)C(=O)O", "3-[(methylperoxy)carbonyl]benzoic acid", true],
];

describe("names of hydroperoxides, peroxy acids and their esters written", () => {
  it.each(WRITTEN)("%s: %s is %s", (_, smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name, preferred });
  });

  // (the group on an amino acid's oxygen is no ester's group where it is held by oxygen: not "hydroxy glycinate")
  it.each([
    ["NCC(=O)OO", ["aminoethaneperoxoic acid"]],
    ["NCC(=O)OOC(C)(C)C", ["tert-butyl aminoethaneperoxoate"]],
  ])("P-65.1.4.1: %s has no name on the amino acid", (smiles, names) => {
    const got = writeNames(smilesInput(smiles));
    expect("names" in got && got.names.map((n) => n.name)).toEqual(names);
  });

  // (an acyl group at each end is an anhydride's, P-65.7.4, and -OOH on a C=O that holds a second O is a carbonic acid's, P-65.2.1)
  it.each(["CCC(=O)OOC(=O)CC", "COC(=O)OO"])("%s has no name yet", (smiles) => {
    expect(writeName(smilesInput(smiles))).toHaveProperty("none");
  });
});
