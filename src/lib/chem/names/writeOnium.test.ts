import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;
const written = (smiles: string) => { const w = writeName(input(smiles)); return "name" in w ? [w.name, w.preferred] : w; };

/** Worked by hand from the rule named; `preferred` as it is said. */
const ONIUM: [name: string, smiles: string, preferred: boolean][] = [
  // (a cation of one atom is the parent, and senior to every other class: P-73.1.1.2, P-41)
  ["trimethylsulfanium", "C[S+](C)C", true],
  ["ethyl(methyl)(phenyl)sulfanium", "CC[S+](C)c1ccccc1", true],
  ["(2-carboxyethyl)di(methyl)sulfanium", "OC(=O)CC[S+](C)C", true],
  ["tetrabutylphosphanium", "CCCC[P+](CCCC)(CCCC)CCCC", true],
  ["trimethyl[3-(piperidin-4-yl)propyl]phosphanium", "C[P+](C)(C)CCCC1CCNCC1", true],
  ["trimethyloxidanium", "C[O+](C)C", true],
  // (the same in a ring is an ending on the ring, P-73.1.1.2)
  ["1-methylthiolan-1-ium", "C[S+]1CCCC1", true],
  ["1,1-dimethylphospholan-1-ium", "C[P+]1(C)CCCC1", true],
];
const SUFFIX: typeof ONIUM = [
  // (P-73.2.2.3)
  ["methanediazonium", "C[N+]#N", true],
  ["4-methoxybenzene-1-diazonium", "N#[N+]c1ccc(cc1)OC", true],
  ["4-sulfobenzene-1-diazonium", "N#[N+]c1ccc(cc1)S(=O)(=O)O", true],
  ["benzene-1,4-bis(diazonium)", "N#[N+]c1ccc(cc1)[N+]#N", true],
  // (P-73.1.2.1, table 7.4; a charge that another N shares can be drawn on either)
  ["N,N-dimethylpropan-2-iminium", "CC(C)=[N+](C)C", true],
  // (drawn with its charge on a carbon it would have one benzene ring more: which of the two is named is a rule of Meno's own)
  ["4-benzylidene-N,N-diethylcyclohexa-2,5-dien-1-iminium", "CC[N+](CC)=C1C=CC(=Cc2ccccc2)C=C1", false],
  ["4-(dimethylamino)-N,N-dimethylcyclohexa-2,5-dien-1-iminium", "CN(C)C1C=CC(=[N+](C)C)C=C1", false],
];
const SEVERAL: typeof ONIUM = [
  // (P-73.5.1.2)
  ["N1,N1,N1,N6,N6,N6-hexamethylhexane-1,6-bis(aminium)", "C[N+](C)(C)CCCCCC[N+](C)(C)C", true],
  // (P-72.2.2.2.2)
  ["ethane-1,2-bis(thiolate)", "[S-]CC[S-]", false],
  // (on one parent, the charges before the ending: P-73.1.1.2, P-73.5.1.3, P-73.5.3.1)
  ["piperazine-1,4-diium", "C1C[NH2+]CC[NH2+]1", false],
  ["1,1'-dimethyl[4,4'-bipyridine]-1,1'-diium", "C[n+]1ccc(cc1)-c1cc[n+](C)cc1", false],
  ["N,N,N,1-tetramethylpyridin-1-ium-3-aminium", "C[N+](C)(C)c1ccc[n+](C)c1", false],
  // (on several parents: the most on the parent, P-73.7 (a), the others as prefixes, P-73.6)
  ["N1-(3-azaniumylpropyl)butane-1,4-bis(aminium)", "[NH3+]CCCC[NH2+]CCC[NH3+]", false],
  ["3-methyl-2-(pyridin-1-ium-3-yl)butane-1,3-bis(aminium)", "CC(C)([NH3+])C(C[NH3+])c1ccc[nH+]c1", false],
  ["1-methyl-3-(1-methylpyrrolidin-1-ium-2-yl)pyridin-1-ium", "C[n+]1cccc(c1)C1CCC[NH+]1C", false],
];
const RINGS: typeof ONIUM = [
  // (fused, bridged, spiro and joined rings with four bonds on an N, P-73.1.1.2)
  ["5-methylphenazin-5-ium", "C[n+]1c2ccccc2nc2ccccc21", false],
  ["2,2-dimethyl-1,2,3,4-tetrahydroisoquinolin-2-ium", "C[N+]1(C)CCc2ccccc2C1", true],
  ["1-methyl-1-azabicyclo[2.2.2]octan-1-ium", "C[N+]12CCC(CC1)CC2", true],
  ["8,8-dimethyl-8-azaspiro[4.5]decan-8-ium", "C[N+]1(C)CCC2(CC1)CCCC2", true],
  ["1-methyl[4,4'-bipyridin]-1-ium", "C[n+]1ccc(cc1)-c1ccncc1", false],
];

describe("names written of cations", () => {
  for (const [what, rows] of Object.entries({ "one charged atom as the parent": ONIUM, "a charge in the ending": SUFFIX, "several charges": SEVERAL, "rings with a charge": RINGS })) {
    it.each(rows)(`${what}: %s`, (name, smiles, preferred) => {
      expect(written(smiles)).toEqual([name, preferred]);
      const read = readName(name);
      expect("readings" in read && read.readings.map((r) => r.identity)).toEqual([identity(input(smiles)).text]);
    });
  }

  it("gives no name where the words for it are not built", () => {
    // ("diamino" has no charged word; an S+ with a group on oxygen is another class)
    expect(written("[NH3+]CC([NH3+])c1ccc[nH+]c1")).toEqual(["1-(pyridin-1-ium-3-yl)ethane-1,2-bis(aminium)", false]);
    expect(written("CO[S+](C)C")).toHaveProperty("none");
  });

  it("names a salt by them", () => {
    expect(written("CC[S+](C)C.[I-]")).toEqual(["ethyldi(methyl)sulfanium iodide", true]);
    expect(written("C[N+](C)(C)CCCC[N+](C)(C)C.[Br-].[Br-]")).toEqual(["N1,N1,N1,N4,N4,N4-hexamethylbutane-1,4-bis(aminium) dibromide", true]);
  });
});
