import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

/** Spiro names of ring systems (P-24.3 to P-24.7), the structures worked out by hand from the numbers of each ring. */
const of = (s: string) => smilesInput(s) as never;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const SPIROBIFLUORENE = "c1ccc2c(c1)-c1ccccc1C21c2ccccc2-c2ccccc12";
const FLUORENE_XANTHENE = "c1ccc2c(c1)-c1ccccc1C21c2ccccc2Oc2ccccc12";
const FLUORAN = "O=C1OC2(c3ccccc31)c1ccccc1Oc1ccccc12";
const READ: [rule: string, name: string, smiles: string][] = [
  ["P-24.3.1", "9,9'-spirobi[fluorene]", SPIROBIFLUORENE],
  ["P-24.3.1", "9,9'-spirobifluorene", SPIROBIFLUORENE],
  ["P-24.3.1", "9,9'-spirobi[9H-fluorene]", SPIROBIFLUORENE],
  ["P-24.3.1, its places left out", "spirobifluorene", SPIROBIFLUORENE],
  ["P-24.3.1, its places left out", "spirobi[fluorene]", SPIROBIFLUORENE],
  ["P-24.3.1, its places left out", "spirobi[9H-fluorene]", SPIROBIFLUORENE],
  ["P-24.3.1, its places left out", "2,7-dibromospirobi[fluorene]", "Brc1ccc2c(c1)C1(c3ccccc3-c3ccccc13)c1cc(Br)ccc1-2"],
  ["P-24.3.1", "2,2',7,7'-tetrabromo-9,9'-spirobi[fluorene]", "Brc1ccc2c(c1)C1(c3cc(Br)ccc3-2)c2cc(Br)ccc2-c2ccc(Br)cc12"],
  ["P-24.3.1", "9,9'-spirobi[fluoren]-2-amine", "Nc1ccc2c(c1)C1(c3ccccc3-2)c2ccccc2-c2ccccc12"],
  ["P-24.3.1", "7,7'-spirobi[bicyclo[4.1.0]heptane]", "C1CCC2C(C1)C21C2CCCCC21"],
  ["P-24.3.2", "1,1'-spirobi[indene]", "C1=CC2(c3ccccc13)C=Cc1ccccc12"],
  ["P-24.3.2", "1H,1'H-2,2'-spirobi[naphthalene]", "C1c2ccccc2C=CC12C=Cc1ccccc1C2"],
  ["P-24.3.2", "3H,3'H-2,2'-spirobi[[1]benzothiophene]", "C1c2ccccc2SC12Cc1ccccc1S2"],
  ["P-24.3.3", "2,4'-spirobi[[1]benzopyran]", "C1=Cc2ccccc2OC12C=COc1ccccc12"],
  ["P-24.3.2", "2,2',3,3'-tetrahydro-1,1'-spirobi[indene]-7,7'-diol", "Oc1cccc2CCC3(c12)CCc1cccc(O)c13"],
  ["P-24.3.2", "2,2',3,3'-tetrahydro-1,1'-spirobi[1H-indene]-7,7'-diol", "Oc1cccc2CCC3(c12)CCc1cccc(O)c13"],
  ["P-24.3.1", "1,1'-spirobiindane", "C1Cc2ccccc2C12CCc1ccccc12"],
  ["P-93.5.3.2", "(1R)-2,2',3,3'-tetrahydro-1,1'-spirobi[indene]-7,7'-diol", "Oc1cccc2CC[C@]3(c12)CCc1cccc(O)c13"],
  ["P-24.5.1", "spiro[cyclohexane-1,1'-indene]", "C1CCC2(CC1)C=Cc1ccccc12"],
  ["P-24.5.1", "spiro[piperidine-4,9'-xanthene]", "C1CC2(CCN1)c1ccccc1Oc1ccccc12"],
  ["P-24.5.1", "1'H-spiro[imidazolidine-4,2'-quinoxaline]", "C1NCNC12C=Nc1ccccc1N2"],
  ["P-24.5.1", "spiro[fluorene-9,9'-xanthene]", FLUORENE_XANTHENE],
  ["P-24.5.1", "spiro[9H-fluorene-9,9'-[9H]xanthene]", FLUORENE_XANTHENE],
  ["P-24.5.1", "3H-spiro[2-benzofuran-1,9'-xanthen]-3-one", FLUORAN],
  ["P-24.5.1", "spiro[isobenzofuran-1(3H),9'-[9H]xanthen]-3-one", FLUORAN],
  ["P-24.5.1", "3',6'-dihydroxy-3H-spiro[2-benzofuran-1,9'-xanthen]-3-one", "O=C1OC2(c3ccccc31)c1ccc(O)cc1Oc1cc(O)ccc12"],
  ["P-24.5.1", "3',6'-dihydroxyspiro[isobenzofuran-1(3H),9'-[9H]xanthen]-3-one", "O=C1OC2(c3ccccc31)c1ccc(O)cc1Oc1cc(O)ccc12"],
  ["P-24.5.1", "spiro[indoline-3,2'-oxirane]", "C1Nc2ccccc2C12CO2"],
  ["P-24.5.1", "spiro[indoline-3,2'-oxiran]-2-one", "O=C1Nc2ccccc2C12CO2"],
  ["P-24.5.1", "spiro[indoline-3,3'-pyrrolidin]-2-one", "O=C1Nc2ccccc2C12CCNC2"],
  ["P-24.5.1", "spiro[indole-3,3'-pyrrolidin]-2(1H)-one", "O=C1Nc2ccccc2C12CCNC2"],
  ["P-24.5.1", "1,2-dihydrospiro[indole-3,4'-piperidine]", "C1Nc2ccccc2C12CCNCC2"],
  ["P-24.5.1", "spiro[cyclohexa-2,5-diene-1,9'-fluoren]-4-one", "O=C1C=CC2(C=C1)c1ccccc1-c1ccccc12"],
  ["P-24.5.3", "spiro[[1,2]benzodithiole-3,2'-[1,3]benzodithiole]", "c1ccc2c(c1)SSC21Sc2ccccc2S1"],
  ["P-24.6", "dispiro[[1,3]dioxolane-2,9'-anthracene-10',2''-[1,3]dioxolane]", "C1COC2(O1)c1ccccc1C1(OCCO1)c1ccccc12"],
];

/** Rings on a fused system that is itself named from its parts: thieno[3,2-b]thiophene is S1, C2, C3, C3a, S4, C5, C6, C6a, so that b is C2-C3 and f C5-C6. */
const ON_FUSED: [name: string, smiles: string][] = [
  ["dinaphtho[2,3-b:2',3'-f]thieno[3,2-b]thiophene", "c1ccc2cc3c(cc2c1)sc1c3sc2cc3ccccc3cc12"],
  ["dibenzo[b,f]thieno[3,2-b]thiophene", "c1ccc2c(c1)sc1c2sc2ccccc12"],
  ["[1]benzothieno[3,2-b][1]benzothiophene", "c1ccc2c(c1)sc1c2sc2ccccc12"],
  ["benzo[b]thieno[3,2-b]thiophene", "c1ccc2c(c1)sc1ccsc12"],
  // (both on the one thiophene where their letters can be: its C4 is the other thiophene's C2, or its C3)
  ["benzo[b]thieno[2,3-d]thiophene", "c1ccc2c(c1)sc1ccsc12"],
  ["furo[3,2-b]thieno[2,3-e]pyridine", "n1c2ccoc2cc2sccc12"],
  ["benzo[b]thieno[3,2-d]thiophene", "c1ccc2c(c1)sc1sccc12"],
];

describe("a fused name as the last part of another (P-25.3.1.3)", () => {
  it.each(ON_FUSED)("reads %s", (name, smiles) => {
    expect(read(name)).toEqual([identity(of(smiles)).text]);
  });
});

describe("spiro names of ring systems (P-24.3 to P-24.7)", () => {
  it.each(READ)("%s: reads %s", (_, name, smiles) => {
    expect(read(name)).toEqual([identity(of(smiles)).text]);
  });
  // (each could be joined at more places than one)
  it.each(["spirobi[indene]", "spirobi[1H-indene]", "spirobi[cyclohexane]", "spirobi[anthracene]", "spirobi[acridine]", "spirobi[benzo[b]fluorene]", "spirobi[1H-fluorene]"])("does not read %s, which says no place", (name) => expect(typeof read(name)).toBe("string"));

  it.each([
    ["spiro[fluorene-4a,9'-xanthene]", /"4a,9'" does not say an atom/],
    ["spiro[pyridine-1,9'-fluorene]", /does not say an atom/],
    ["10,9'-spirobi[fluorene]", /does not say an atom/],
  ])("does not read %s", (name, why) => {
    expect(read(name)).toMatch(why);
  });
});
