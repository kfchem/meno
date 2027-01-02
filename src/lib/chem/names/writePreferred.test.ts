import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

/** Names said to be the preferred ones, or not: four atoms other than carbon count in a chain only (P-51.4.1.1), rings in a row are a phane's (P-52.2.5.1). */
describe("what is said of a name with many atoms other than carbon", () => {
  it.each([
    ["1,4,7,10-tetraoxacyclododecane", "C1COCCOCCOCCO1"],
    ["1,4,7,10,13,16-hexaoxacyclooctadecane", "C1COCCOCCOCCOCCOCCO1"],
    ["1,4,8,11-tetraazacyclotetradecane", "C1CNCCNCCCNCCNC1"],
    ["4,7,13,16,21,24-hexaoxa-1,10-diazabicyclo[8.8.8]hexacosane", "C1COCCOCCN2CCOCCOCCN1CCOCCOCC2"],
    ["7H-purine", "c1ncc2[nH]cnc2n1"],
    ["9H-purin-6-amine", "Nc1ncnc2[nH]cnc12"],
    ["pteridine", "c1cnc2ncncc2n1"],
    // (caffeine: the rules on natural products have no name of a class for it)
    ["1,3,7-trimethyl-3,7-dihydro-1H-purine-2,6-dione", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"],
    ["2H,4H-[1,3]dioxolo[4,5-d]imidazole", "C1OC2=C(O1)N=CN2"],
    ["2H,5H-[1,3]dioxolo[4,5-d][1,3]oxathiole", "C1OC2=C(O1)OCS2"],
    ["[1,3]thiazolo[5,4-d][1,3]oxazole", "c1nc2ocnc2s1"],
    ["pyrido[3',2':4,5]thieno[3,2-d]pyrimidine", "c1ncc2sc3ncccc3c2n1"],
    ["2,2'-bipyrimidine", "c1cnc(nc1)-c1ncccn1"],
    ["tri(furan-2-yl)phosphane", "P(c1ccco1)(c1ccco1)c1ccco1"],
    ["11-(piperazin-1-yl)dibenzo[b,f][1,4]thiazepine", "C1CN(CCN1)C1=Nc2ccccc2Sc2ccccc12"],
  ])("in rings they ask for no other name: %s", (name, smiles) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: true }));

  it.each([
    ["four in a chain", "COCCOCCOCCOC"],
    ["four in a chain on a ring", "COCCOCCOCCOc1ccccc1"],
    ["four rings with an atom between each two", "c1ccccc1Oc1ccc(Oc2ccc(Oc3ccncc3)cc2)cc1"],
    ["four rings, two of them joined, with seven members", "c1ccccc1CCc1ccc(cc1)-c1ccc(CCc2ccncc2)cc1"],
  ])("not said to be preferred: %s", (_, smiles) => expect(writeName(smilesInput(smiles))).toMatchObject({ preferred: false }));

  // (rings of amino acids, with hydroxy acids between them or not, P-103.3.6; a beta-amino acid's ring and a lactide are plain rings)
  it.each([
    [false, "morpholine-2,5-dione", "O=C1COC(=O)CN1"],
    [false, "1,7-dioxa-4,10-diazacyclododecane-2,5,8,11-tetrone", "O=C1CNC(=O)COC(=O)CNC(=O)CO1"],
    [true, "1,4-dioxane-2,5-dione", "O=C1COC(=O)CO1"],
    [true, "1,5-diazocane-2,6-dione", "O=C1CCNC(=O)CCN1"],
    [true, "imidazolidine-2,4-dione", "O=C1CNC(=O)N1"],
  ])("a ring of residues: preferred %s, %s", (preferred, name, smiles) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred }));

  it("three rings in a row, and an assembly alone, are no phane", () => {
    expect(writeName(smilesInput("c1ccccc1Oc1ccc(Oc2ccncc2)cc1"))).toEqual({ name: "4-(4-phenoxyphenoxy)pyridine", preferred: true });
    expect(writeName(smilesInput("c1ccc(nc1)-c1cccc(n1)-c1cccc(n1)-c1cccc(n1)-c1ccccn1"))).toMatchObject({ preferred: true });
  });

  // (the rules show no assembly of a ring whose name begins with places)
  it.each([["2,2'-bi-1,3-thiazole", "c1csc(-c2nccs2)n1"], ["2,2'-bi-1,3-dioxolane", "C1COC(O1)C1OCCO1"]])("the form is not settled: %s", (name, smiles) =>
    expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: false }));

  // (8a has no hydrogen, so one place has the indicated hydrogen: 2 could have it too, and the lowest goes first, P-14.4 with P-14.7; with the hydrogen added at 5, "5(6H)-one", it has it)
  it.each([
    ["octahydro-5H-2,4a-epoxynaphthalen-5-one", "O=C1CCCC2CC3OC12CC3", false],
    ["2,3,4,4a,5,6,7,9-octahydro-8H-4,8a-epoxynaphtho[2,3-b]furan-8-one", "O=C1CCCC2C3OC12CC1=C3CCO1", false],
    ["hexahydro-1H-2,8a-epoxynaphthalen-5(6H)-one", "O=C1CCCC23CC(CCC12)O3", true],
    ["2,3-dihydro-1H-inden-1-one", "O=C1CCc2ccccc12", true],
  ])("the hydrogen a bridged ring has at the place of its ketone: %s", (name, smiles, preferred) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred }));

  // (one place of adamantane taken: that part is its own mirror image, and is the same with no descriptor; both names are right, one is preferred, and no name of the text says which, P-93.5)
  it.each([
    ["(3s,5s,7s)-adamantan-1-amine", "N[C@]12C[C@@H]3C[C@H](C1)C[C@@H](C3)C2", false],
    ["(1R)-1-[(3S,5S,7S)-adamantan-1-yl]ethan-1-amine", "C[C@@H](N)[C@]12C[C@@H]3C[C@H](C1)C[C@@H](C3)C2", false],
    ["adamantan-1-amine", "NC12CC3CC(C1)CC(C3)C2", true],
    ["(1R)-1-(adamantan-1-yl)ethan-1-amine", "C[C@@H](N)C12CC3CC(C1)CC(C3)C2", true],
  ])("descriptors of adamantane with one group: %s", (name, smiles, preferred) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred }));
});

/** The double bonds of a ring without a word for them stand after the bracket of the spiro name, also where that is its preferred name (P-31.1.5.2.1, P-31.2.3.3.3). */
describe("a spiro name with a bridged ring and a double bond", () => {
  it.each([
    ["spiro[bicyclo[2.2.1]heptane-2,1'-cyclopentan]-3'-ene", "C1CC2CC1CC23CC=CC3"],
    ["spiro[bicyclo[2.2.1]heptane-2,1'-cyclohexan]-3'-ene", "C1CC2CC1CC23CC=CCC3"],
    // (the ketone has the lower place before the double bond has, P-14.4 (c), (e))
    ["6-oxaspiro[bicyclo[3.2.1]octane-3,1'-cyclohexan]-4'-en-3'-one", "C12CC3(CC(C1)OC2)CC(=O)C=CC3"],
  ])("%s", (name, smiles) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: true }));
});
