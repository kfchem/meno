import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { writeName } from "./write";

const written = (smiles: string) => {
  const w = writeName(fromSmiles(smiles) as never);
  return "name" in w ? w.name : w.none;
};

/** Names put together by hand from the 2013 rules: a group that is there several times. */
describe("bis where di would say something else (P-16.3.6)", () => {
  it.each([
    // (a) the group of one atom, whose chains are named by their number
    ["Pc1cncc(P)c1", "3,5-bis(phosphanyl)pyridine"],
    ["OC(=O)CC(B)CB", "3,4-bis(boranyl)butanoic acid"],
    ["OC(=O)c1cc([SeH])cc([SeH])c1", "3,5-bis(selanyl)benzoic acid"],
    // (chains of these are disilanyl and digermanyl: no doubt here)
    ["OC(=O)c1cc([SiH3])cc([SiH3])c1", "3,5-disilylbenzoic acid"],
    // (e) a word that begins with di
    ["OC(=O)CC(SS)CSS", "3,4-bis(disulfanyl)butanoic acid"],
    ["OC(=O)c1cc(N=N)cc(N=N)c1", "3,5-bis(diazenyl)benzoic acid"],
    // (c) an atom in place of carbon at the head
    ["OC(=O)C(c1cnco1)c1cnco1", "bis(1,3-oxazol-5-yl)acetic acid"],
    ["OC(=O)CC(N1CCC1)N1CCC1", "3,3-bis(azetidin-1-yl)propanoic acid"],
    ["OC(=O)CC(C1CO1)C1CO1", "3,3-bis(oxiranyl)propanoic acid"],
    ["OC(=O)CC(N1CC2CCC1CC2)N1CC2CCC1CC2", "3,3-bis(2-azabicyclo[2.2.2]octan-2-yl)propanoic acid"],
    ["C1=NC(=CO1)CC1=COC=N1", "4,4'-methylenebis(1,3-oxazole)"],
    // (none at the head, or one that is counted already)
    ["OC(=O)CC(c1ccncc1)c1ccncc1", "3,3-di(pyridin-4-yl)propanoic acid"],
    ["OC(=O)CC(c1ncncn1)c1ncncn1", "3,3-di(1,3,5-triazin-2-yl)propanoic acid"],
    ["OC(=O)CC(c1ccc2cccccc12)c1ccc2cccccc12", "3,3-di(azulen-1-yl)propanoic acid"],
    // (d) a ring fused to the one named after it
    ["OC(=O)CC(c1cc2ncccc2o1)c1cc2ncccc2o1", "3,3-bis(furo[3,2-b]pyridin-2-yl)propanoic acid"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
});

describe("bis for a ring with hydro, a group on it as the others are (P-16.3.5 (a), P-68.2.6.1)", () => {
  it.each([
    ["OC(=O)CC(C1=CCCS1)C1=CCCS1", "3,3-bis(4,5-dihydrothiophen-2-yl)propanoic acid"],
    ["OC(=O)CC(C1CCc2ccccc2C1)C1CCc2ccccc2C1", "3,3-bis(1,2,3,4-tetrahydronaphthalen-2-yl)propanoic acid"],
    ["OC(=O)c1cc(OO)cc(OO)c1", "3,5-dihydroperoxybenzoic acid"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
});

describe("di and brackets before a word that begins with a number (P-16.3.4 (c), (d))", () => {
  it.each([
    ["CCCCCCCCCCc1cccc(CCCCCCCCCC)c1", "1,3-di(decyl)benzene"],
    ["CCCCCCCCCCCCc1cccc(CCCCCCCCCCCC)c1", "1,3-di(dodecyl)benzene"],
    ["CCCCCCCCCCCCCCCCN(CCCCCCCCCCCCCCCC)c1ccccc1", "N,N-di(hexadecyl)aniline"],
    ["CCCCCCCCCCCOC(=O)c1cccc(c1)C(=O)OCCCCCCCCCCC", "di(undecyl) benzene-1,3-dicarboxylate"],
    ["CCCCCCCCCCOC(=O)C=C", "decyl prop-2-enoate"],
    ["CCCCCCCCCc1cccc(CCCCCCCCC)c1", "1,3-dinonylbenzene"],
    ["CCCCCOC(=O)C(=O)OCCCCC", "dipentyl oxalate"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
});
