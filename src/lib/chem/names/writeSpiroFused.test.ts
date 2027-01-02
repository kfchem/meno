import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

/** Spiro names of ring systems written (P-24.3, P-24.5.1): the numbers of each ring, and what the whole needs of hydrogen, worked out by hand. */
const of = (s: string) => smilesInput(s) as never;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const WRITTEN: [rule: string, name: string, smiles: string, preferred?: boolean][] = [
  ["P-24.3.1", "9,9'-spirobi[fluorene]", "c1ccc2c(c1)-c1ccccc1C21c2ccccc2-c2ccccc12"],
  ["P-24.3.1", "9,9'-spirobi[fluoren]-2-amine", "Nc1ccc2c(c1)C1(c3ccccc3-2)c2ccccc2-c2ccccc12"],
  ["P-24.3.1", "2,2',7,7'-tetrabromo-9,9'-spirobi[fluorene]", "Brc1ccc2c(c1)C1(c3cc(Br)ccc3-2)c2cc(Br)ccc2-c2ccc(Br)cc12"],
  ["P-24.5.3", "spiro[[3,1]benzothiazine-7,6'-[2,3]benzothiazine]", "N1=CSC=C2C1=CC1(C=C2)C=CC=2C(C=NSC2)=C1"],
  ["P-24.3.2", "1,1'-spirobi[indene]", "C1=CC2(c3ccccc13)C=Cc1ccccc12"],
  ["P-24.3.2", "1H,1'H-2,2'-spirobi[naphthalene]", "C1c2ccccc2C=CC12C=Cc1ccccc1C2"],
  ["P-24.3.2", "3H,3'H-2,2'-spirobi[[1]benzothiophene]", "C1c2ccccc2SC12Cc1ccccc1S2"],
  ["P-24.3.3", "1'H,2H-1,2'-spirobi[azulene]", "C1C=C2C=CC=CC=C2C13CC4=CC=CC=CC4=C3"],
  ["P-31.2.3.3.3", "2,2',3,3'-tetrahydro-1,1'-spirobi[indene]-7,7'-diol", "Oc1cccc2CCC3(c12)CCc1cccc(O)c13"],
  ["P-93.5.3.2", "(1R)-2,2',3,3'-tetrahydro-1,1'-spirobi[indene]-7,7'-diol", "Oc1cccc2CC[C@]3(c12)CCc1cccc(O)c13"],
  ["P-24.5.1", "spiro[fluorene-9,9'-xanthene]", "c1ccc2c(c1)-c1ccccc1C21c2ccccc2Oc2ccccc12"],
  ["P-24.5.1", "spiro[cyclohexane-1,1'-indene]", "C1CCC2(CC1)C=Cc1ccccc12"],
  ["P-24.5.1", "1'H-spiro[cyclopentane-1,2'-quinoline]", "C1CCC2(C1)C=Cc1ccccc1N2"],
  ["P-24.5.1", "spiro[piperidine-4,9'-xanthene]", "C1CC2(CCN1)c1ccccc1Oc1ccccc12"],
  ["P-24.5.1", "1'H-spiro[imidazolidine-4,2'-quinoxaline]", "C1NCNC12C=Nc1ccccc1N2"],
  ["P-31.2.3.3.3", "4'a,5',6',7',8',8'a-hexahydro-1'H-spiro[imidazolidine-4,2'-quinoxaline]", "C1NCNC12C=NC3CCCCC3N2"],
  ["P-24.5.1", "3H-spiro[[2]benzofuran-1,9'-xanthen]-3-one", "O=C1OC2(c3ccccc31)c1ccccc1Oc1ccccc12"],
  ["P-24.5.1", "3',6'-dihydroxy-3H-spiro[[2]benzofuran-1,9'-xanthen]-3-one", "O=C1OC2(c3ccccc31)c1ccc(O)cc1Oc1cc(O)ccc12"],
  ["P-31.2.3.3.3", "1,2-dihydrospiro[indole-3,2'-oxirane]", "C1Nc2ccccc2C12CO2"],
  ["P-14.7.2", "spiro[indole-3,2'-oxiran]-2(1H)-one", "O=C1Nc2ccccc2C12CO2", false],
  ["P-14.7.2", "spiro[indole-3,3'-pyrrolidin]-2(1H)-one", "O=C1Nc2ccccc2C12CCNC2", false],
  ["P-24.5.1", "spiro[[1,2]benzodithiole-3,2'-[1,3]benzodithiole]", "c1ccc2c(c1)SSC21Sc2ccccc2S1"],
  ["P-24.5.1", "spiro[bicyclo[2.2.1]heptane-2,9'-fluorene]", "C1CC2CC1CC23c4ccccc4-c4ccccc34"],
  ["P-31.2.3.3.3", "2,2'-spirobi[bicyclo[2.2.1]heptan]-5-ene", "C1=CC2CC1CC23CC4CCC3C4"],
  ["P-31.2.3.3.3", "4,5-dihydro-3H-spiro[[1]benzofuran-2,1'-cyclohexan]-2'-ene", "C1C2=C(OC13CCCC=C3)C=CCC2"],
  // (what a suffix keeps in the other ring has no part in the hydrogen of this one)
  ["P-31.2.3.3.3", "3',4'-dihydro-2'H-spiro[imidazolidine-4,1'-naphthalene]-2,5-dione", "O=C1NC(=O)NC12CCCc1ccccc12"],
  // (griseofulvin: the places of its hands have primes too)
  ["P-31.1.4.1", "(2S,6'R)-7-chloro-2',4,6-trimethoxy-6'-methyl-3H-spiro[[1]benzofuran-2,1'-cyclohexan]-2'-ene-3,4'-dione", "COC1=CC(=O)C[C@@H](C)[C@]11Oc2c(Cl)c(OC)cc(OC)c2C1=O"],
  ["P-23.7", "spiro[adamantane-2,3'-dioxirane]", "O1OC12C1CC3CC(C1)CC2C3"],
  ["P-23.7", "spiro[adamantane-2,1'-cyclohexane]", "C1CCC2(CC1)C1CC3CC(C1)CC2C3"],
  // (a terpene's skeleton: no name of it is said to be preferred, P-100)
  ["P-24.5.1", "1,7,7-trimethylspiro[bicyclo[2.2.1]heptane-2,2'-[1,3]dioxolane]", "CC1(C)C2CCC1(C)C1(C2)OCCO1", false],
  ["P-31.2.3.3.3", "spiro[cyclohexane-1,9'-fluorene]-2,5-dien-4-one", "O=C1C=CC2(C=C1)c1ccccc1-c1ccccc12"],
  // (the indicated hydrogen has the lower place before the OH has, P-14.4: not 7H and 4-ol)
  ["P-14.4", "2H-spiro[anthracene-9,1'-cyclohexan]-5-ol", "C1C=CC2=Cc3c(O)cccc3C4(CCCCC4)C2=C1"],
  ["P-16.5.4.1.2", "4-(spiro[fluorene-9,9'-xanthen]-2-yl)pyridine", "c1cc(ccn1)-c1ccc2c(c1)C1(c3ccccc3-2)c2ccccc2Oc2ccccc12"],
];

describe("spiro names of ring systems written (P-24.3, P-24.5.1)", () => {
  it.each(WRITTEN)("%s: writes %s", (_, name, smiles, preferred = true) => {
    expect(writeName(of(smiles))).toEqual({ name, preferred });
    expect(read(name)).toEqual([identity(of(smiles)).text]);
  });
});
