import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

// The names are worked out by hand, by the rule at each.
const written = (smiles: string) => writeName(smilesInput(smiles));

describe("a name said to be the preferred one", () => {
  it.each([
    ["P-14.3.4.4, a group on a triple bond of two atoms", "4-(phenylethynyl)pyridine", "c1ccccc1C#Cc1ccncc1"],
    ["P-14.3.4.4, a halogen there", "3-(chloroethynyl)benzoic acid", "OC(=O)c1cccc(C#CCl)c1"],
    ["P-14.3.4.4, held by a double bond", "4-(oxoethenyl)benzoic acid", "OC(=O)c1ccc(C=C=O)cc1"],
    ["P-14.3.4.4, where it could stand elsewhere", "4-(2-chloroethen-1-yl)benzoic acid", "OC(=O)c1ccc(C=CCl)cc1"],
    ["P-65.1.2.2.3, oxalic acid on a carbon", "3-oxalobenzoic acid", "OC(=O)C(=O)c1cccc(C(=O)O)c1"],
    ["P-65.1.2.2.3, on an oxygen", "3-(oxalooxy)benzoic acid", "OC(=O)C(=O)Oc1cccc(C(=O)O)c1"],
    ["P-65.1.2.2.3, on a nitrogen", "3-(oxaloamino)benzoic acid", "OC(=O)C(=O)Nc1cccc(C(=O)O)c1"],
    ["P-65.1.2.2.3, on a nitrogen with a group", "3-[methyl(oxalo)amino]benzoic acid", "OC(=O)C(=O)N(C)c1cccc(C(=O)O)c1"],
    ["P-66.1.1.4.5.1, its amide on a nitrogen", "3-(oxamoylamino)benzoic acid", "NC(=O)C(=O)Nc1cccc(C(=O)O)c1"],
    ["P-66.1.1.4.3, an amide of a longer acid", "3-(3-amino-3-oxopropanamido)benzoic acid", "NC(=O)CC(=O)Nc1cccc(C(=O)O)c1"],
    ["P-15.2.1.2, two esters in like places", "ethyl methyl benzene-1,2-dicarboxylate", "CCOC(=O)c1ccccc1C(=O)OC"],
    ["P-15.2.1.2, with a group between them", "ethyl methyl 5-bromobenzene-1,3-dicarboxylate", "CCOC(=O)c1cc(Br)cc(C(=O)OC)c1"],
    ["P-65.6.3.3.2.1, in places that differ", "1-ethyl 3-methyl 4-bromobenzene-1,3-dicarboxylate", "CCOC(=O)c1ccc(Br)c(C(=O)OC)c1"],
    ["P-16.5.1, a word with places of its own after a place", "1-methyl 3-(2-methylpropyl) 4-bromobenzene-1,3-dicarboxylate", "COC(=O)c1ccc(Br)c(C(=O)OCC(C)C)c1"],
  ])("%s: %s", (_, name, smiles) => expect(written(smiles)).toEqual({ name, preferred: true }));

  it.each([
    ["a sugar's alcohol (P-102.5.6.5)", "butane-1,2,3,4-tetrol", "OCC(O)C(O)CO"],
    ["a sugar's acid (P-102.5.6.6)", "2,3,4,5-tetrahydroxypentanoic acid", "OCC(O)C(O)C(O)C(=O)O"],
    ["an acid of a ketose without one OH", "4,5,6-trihydroxy-2-oxohexanoic acid", "OCC(O)C(O)CC(=O)C(=O)O"],
    ["a phospholipid (P-107.3)", "3-(butanoyloxy)-2-hydroxypropyl 2-(methylamino)ethyl hydrogen phosphate", "CCCC(=O)OCC(O)COP(=O)(O)OCCNC"],
    ["the ion of an oxalic group, by its two parts", "3-[(carboxylatocarbonyl)amino]benzoate", "[O-]C(=O)C(=O)Nc1cccc(C(=O)[O-])c1"],
    ["the same behind a group", "4-bromo-2-[(carboxylatocarbonyl)amino]benzoate", "[O-]C(=O)C(=O)Nc1cc(Br)ccc1C(=O)[O-]"],
    ["two esters in places alike but for their hands", "1-ethyl 2-methyl (1S,2S)-cyclohexane-1,2-dicarboxylate", "COC(=O)[C@H]1CCCC[C@@H]1C(=O)OCC"],
  ])("is not one of %s: %s", (_, name, smiles) => expect(written(smiles)).toEqual({ name, preferred: false }));

  it.each([
    ["hydrogen beside hydro prefixes, which stands at the ending's place (P-58.2.3.1.1)", "2,3-dihydro-1H-inden-2-ol", "OC1Cc2ccccc2C1"],
    ["the same in a row of like rings", "3,4,5,6-tetrahydro-2H-[1,2'-bipyridin]-4-amine", "NC1CCN(CC1)c1ncccc1"],
    ["and at no atom of two rings (P-58.2.1.2)", "4,7-dihydro-3aH-indene", "C1=CC2CC=CCC2=C1"],
    ["the number raised on the N of a carboximidic acid (P-65.1.3.3.1)", "N-methyl-1H-pyrrole-3-carboximidic acid", "CN=C(O)c1cc[nH]c1"],
  ])("leaves open %s: %s", (_, name, smiles) => expect(written(smiles)).toEqual({ name, preferred: false }));

  it.each([
    ["1-methyl-2,3-dihydro-1H-inden-1-ol", "CC1(O)CCc2ccccc12"],
    ["1,1-dimethyl-2,3-dihydro-1H-indene", "CC1(C)CCc2ccccc12"],
    ["2,3-dihydro-1H-inden-5-ol", "Oc1ccc2CCCc2c1"],
    ["N-methylcyclohexanecarboximidic acid", "CN=C(O)C1CCCCC1"],
  ])("stays one where the place is the rule's: %s", (name, smiles) => expect(written(smiles)).toEqual({ name, preferred: true }));

  it.each([
    ["propane-1,2,3-triol", "OCC(O)CO"],
    ["2,3-dihydroxybutanedioic acid", "OC(=O)C(O)C(O)C(=O)O"],
    ["diethyl 2-methoxyethyl phosphate", "CCOP(=O)(OCC)OCCOC"],
  ])("stays one where there is no sugar or lipid: %s", (name, smiles) => expect(written(smiles)).toEqual({ name, preferred: true }));
});
