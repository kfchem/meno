import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";

const key = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity).sort() : r.stopped.said;
};

/** Rule, name, and the structures it is the name of: made by the rule, the SMILES worked out by hand. */
const KNOWN: [string, string, ...string[]][] = [
  // rings with heteroatoms by size (table 2.5)
  ["P-22.2.2.1.5.2", "2-methyloxirane", "CC1CO1"],
  ["P-22.2.2.1.5.2", "aziridine", "C1CN1"],
  ["P-22.2.2.1.5.1", "thiirene", "C1=CS1"],
  ["P-22.2.2.1.5.2", "thietane", "C1CCS1"],
  ["P-22.2.2.1.5.2", "1,3-diazetidine", "C1NCN1"],
  ["P-22.2.2.1.6", "1,4-oxathiane", "C1COCCS1"],
  ["P-22.2.2.1.6", "1,3-diazinane", "C1CNCNC1"],
  ["P-22.2.2.1.6", "phosphinine", "C1=CC=PC=C1"],
  ["P-22.2.2.1.2", "1,4-dithiepane", "C1CSCCSC1"],
  ["P-22.2.2.1.3", "1,3,4-thiadiazole", "C1=NN=CS1"],
  ["P-22.2.2.1.3", "1,2,4-oxadiazole", "C1=NC=NO1"],
  ["P-22.2.2.1.7", "1H-tetrazole", "C1=NN=NN1"],
  // indicated hydrogen, and where it is not said
  ["P-14.7.1", "4H-pyran", "C1C=COC=C1"],
  ["P-14.7.1", "2H-pyrrole", "C1C=CC=N1"],
  ["P-14.7.1", "2-methylpyrrole", "CC1=CC=CN1"],
  ["P-14.7.1", "4H-1,2,4-triazole", "C1=NN=CN1"],
  ["P-22.2.2.1.4", "1,3-dioxole", "C1OC=CO1"],
  ["P-14.7.1", "phosphole", "P1C=CC=C1", "C1C=CC=P1", "C1C=CP=C1"],
  ["P-22.2.2.1.7", "dioxane", "C1CCOOC1", "C1COCOC1", "C1COCCO1"],
  ["P-22.2.2.1.3", "2-methyldioxolane", "CC1OCCO1"],
  ["P-22.2.1", "4-methyloxazole", "CC1=COC=N1"],
  ["P-22.2.2.1.7", "triazine", "C1=CN=NN=C1", "C1=CN=CN=N1", "C1=NC=NC=N1"],
  // added hydrogen with a suffix (P-14.7.2)
  ["P-14.7.2", "pyridin-2(1H)-one", "O=C1C=CC=CN1"],
  ["P-14.7.2", "pyrimidine-2,4(1H,3H)-dione", "O=C1C=CNC(=O)N1"],
  ["P-14.7.2", "pyran-4-one", "O=C1C=COC=C1"],
  ["P-14.7.2", "pyridin-4-one", "O=C1C=CNC=C1", "O=C1CC=NC=C1"],
  ["P-29.3.3", "1-(pyrrol-1-yl)butane", "CCCCN1C=CC=C1"],
  // hydro prefixes (P-31.2)
  ["P-31.2.3.1", "1,4-dihydropyridine", "C1C=CNC=C1"],
  ["P-31.2.3.1", "3,4-dihydro-2H-pyran", "C1CC=COC1"],
  ["P-31.2.3.2", "2-methyltetrahydrofuran", "CC1CCCO1"],
  ["P-31.2.2", "4,5-dihydro-1,3-thiazol-2-amine", "NC1=NCCS1"],
  ["P-31.2.2", "dihydrofuran", "C1CC=CO1", "C1C=CCO1"],
  // kept rings with what is on them
  ["P-22.2.1", "4-(morpholin-4-yl)pyridine", "C1COCCN1C2=CC=NC=C2"],
  ["P-22.2.1", "5-bromopyrimidine-2-carboxylic acid", "OC(=O)C1=NC=C(Br)C=N1"],
  ["P-22.2.1", "3,5-dimethylisoxazole", "CC1=NOC(C)=C1"],
  ["P-22.2.1", "2-chloro-1,3-oxazole", "ClC1=NC=CO1"],
  ["P-29.6.2.3", "3-(2-thienyl)propanoic acid", "OC(=O)CCC1=CC=CS1"],
  ["P-14.3.4", "pyridinecarbonitrile", "N#CC1=NC=CC=C1", "N#CC1=CN=CC=C1", "N#CC1=CC=NC=C1"],
  // atoms in place of carbon (P-22.2.3, P-15.4)
  ["P-22.2.3.2.2", "1,4,7-trioxacyclododecane", "O1CCOCCOCCCCC1"],
  ["P-22.2.3.2.3", "1-oxa-4-azacyclododecane", "O1CCNCCCCCCCC1"],
  ["P-22.2.3.2.1", "azacyclotridecane", "C1CCCCCCCCCCCN1"],
  ["P-31.1.3.2", "1-thiacycloundec-3-ene", "S1CC=CCCCCCCC1"],
  ["P-15.4", "2,5,8-trioxanonane", "COCCOCCOC"],
  // parents that keep their name
  ["P-63.1.1.1", "4-nitrophenol", "OC1=CC=C([N+](=O)[O-])C=C1"],
  ["P-62.2.1.1.1", "N,N-dimethyl-3-bromoaniline", "CN(C)C1=CC(Br)=CC=C1"],
  ["P-22.1.3", "2,4-dichlorotoluene", "CC1=C(Cl)C=C(Cl)C=C1"],
  ["P-22.1.3", "m-xylene", "CC1=CC(C)=CC=C1"],
  ["P-34.1.1.4", "3-bromoanisole", "COC1=CC(Br)=CC=C1"],
  ["P-14.3.4", "chloroaniline", "NC1=C(Cl)C=CC=C1", "NC1=CC(Cl)=CC=C1", "NC1=CC=C(Cl)C=C1"],
  ["P-64.2.1.2", "4'-bromoacetophenone", "CC(=O)C1=CC=C(Br)C=C1"],
  // kept acids, esters and acyl groups
  ["P-65.1.1.1", "trichloroacetic acid", "OC(=O)C(Cl)(Cl)Cl"],
  ["P-65.1.1.1", "3,5-dinitrobenzoic acid", "OC(=O)C1=CC([N+](=O)[O-])=CC([N+](=O)[O-])=C1"],
  ["P-65.6.3.2.1", "propyl 4-aminobenzoate", "CCCOC(=O)C1=CC=C(N)C=C1"],
  ["P-65.6.3.3.2.1", "diethyl malonate", "CCOC(=O)CC(=O)OCC"],
  ["P-65.6.3.3.5", "methyl hydrogen succinate", "COC(=O)CCC(=O)O"],
  ["P-65.6.3.3.5", "1-methyl hydrogen 4-nitrophthalate", "COC(=O)C1=C(C(=O)O)C=C([N+](=O)[O-])C=C1"],
  ["P-65.6.3.3.5", "methyl dihydrogen citrate", "COC(=O)CC(O)(C(=O)O)CC(=O)O", "OC(=O)CC(O)(C(=O)OC)CC(=O)O"],
  ["P-65.1.1.2.2", "maleic acid", "OC(=O)/C=C\\C(=O)O"],
  ["P-65.1.7.2", "4-acetylphenol", "CC(=O)C1=CC=C(O)C=C1"],
  ["P-65.6.3.2.3", "4-(acetyloxy)benzoic acid", "CC(=O)OC1=CC=C(C(=O)O)C=C1"],
  ["P-65.1.7.4.1", "1-butanoylpiperidine", "CCCC(=O)N1CCCCC1"],
  ["P-65.1.7.4.1", "4-(cyclobutanecarbonyl)phenol", "O=C(C1CCC1)C2=CC=C(O)C=C2"],
  ["P-65.3.2.2.2", "1-(methanesulfonyl)piperidine", "CS(=O)(=O)N1CCCCC1"],
  ["P-33.2.1", "4-chlorobenzenesulfonic acid", "OS(=O)(=O)C1=CC=C(Cl)C=C1"],
  ["P-65.6.3.2.1", "ethyl methanesulfonate", "CCOS(=O)(=O)C"],
  // kept groups
  ["P-29.6.1", "benzyl acetate", "CC(=O)OCC1=CC=CC=C1"],
  ["P-62.2.1.1.1", "4-anilinophenol", "OC1=CC=C(NC2=CC=CC=C2)C=C1"],
  ["P-29.6.2.3", "p-tolyl benzoate", "O=C(OC1=CC=C(C)C=C1)C2=CC=CC=C2"],
  // class names
  ["P-63.2.4.1", "ethyl propyl ether", "CCOCCC"],
  ["P-63.2.4.1", "dibutyl ether", "CCCCOCCCC"],
  ["P-64.2.2.1", "methyl propyl ketone", "CC(=O)CCC"],
  ["P-63.6", "dimethyl sulfoxide", "CS(C)=O"],
  ["P-63.6", "diethyl sulfone", "CCS(=O)(=O)CC"],
  ["P-63.1.2", "benzyl alcohol", "OCC1=CC=CC=C1"],
  ["P-15.2", "4-nitrobenzoyl chloride", "ClC(=O)C1=CC=C([N+](=O)[O-])C=C1"],
  ["P-14.3.4.2", "2-chloroethanol", "OCCCl"],
];

describe("kept names and rings with heteroatoms read by the rules", () => {
  it.each(KNOWN)("%s: %s", (_rule, name, ...smiles) => {
    expect(read(name)).toEqual(smiles.map(key).sort());
  });

  it.each([
    ["2H-furan", 'The hydrogen given does not fit the double bonds of "2H-furan".'],
    ["2,3-dihydropiperidine", 'There is no place for "2,3-dihydro" on "piperidine".'],
    ["3-nitromesitylene", 'Locant 3 is not on "mesitylene".'],
    ["1,7-dioxane", 'Locant 7 is not on "1,7-dioxane".'],
    ["1,4-dioxinane", 'Not read after "1,4-dioxin": "ane" is no part of a name Meno knows.'],
    ["azine", 'Not read after "az": "ine" is no part of a name Meno knows.'],
    ["methyl ethane-1,2-diyl ether", '"ethane-1,2-diyl" is attached at more than one place, which Meno does not read yet.'],
  ])("says where it stopped: %s", (name, said) => {
    expect(read(name)).toBe(said);
  });
});
